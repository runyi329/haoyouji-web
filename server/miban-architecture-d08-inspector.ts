import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { is, SQL } from "drizzle-orm";
import { getTableConfig, MySqlDialect, MySqlTable } from "drizzle-orm/mysql-core";
import * as originalSchema from "../drizzle/schema";
import type { D08Check } from "../shared/miban-architecture-d08";
export type D08Executor = { execute(sql: string, values?: any[]): Promise<any> };
export type D08Column = { name: string; type: string; nullable: boolean; defaultValue: string | null; auto: boolean; update: string | null; collation: string | null };
export type D08Index = { name: string; columns: string[]; unique: boolean };
export type D08Table = { name: string; columns: D08Column[]; indexes: D08Index[]; engine: string; source: string; ddl: string | null };
export type D08Manifest = { format: 1; hash: string; tables: D08Table[]; sourceHashes: Record<string, string>; unresolved: string[] };
export const d08Hash = (v: unknown): string => createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex");
export function d08NormalizeType(value: string): string { return value.toLowerCase().replace(/\b(integer|boolean|bool)\b/g, m => m === "integer" ? "int" : "tinyint(1)").replace(/\b(int|bigint|smallint|mediumint)\(\d+\)/g, "$1").replace(/\s*,\s*/g, ",").replace(/\s+/g, " ").trim(); }
const normalizeDefault = (v: unknown, type?: string): string | null => {
  if (v == null) return null;
  // Native Drizzle JSON defaults must not become String([])=="". Preserve
  // JSON case and property order: no canonicalization that could hide drift.
  if (type?.toLowerCase() === "json") {
    if (typeof v !== "string") return JSON.stringify(v);
    // MySQL8 COLUMN_DEFAULT exposes literal JSON expressions with a charset
    // introducer and escaped delimiters. Decode only a complete utf8mb4 literal
    // without internal SQL escapes; never evaluate expressions or reorder JSON.
    const literal = v.match(/^_utf8mb4(?:\\'([^'\\]*)\\'|'([^'\\]*)')$/);
    if (literal) { const json = literal[1] ?? literal[2]; try { JSON.parse(json); return json; } catch { return v; } }
    return v;
  }
  // MySQL8 requires expression defaults for TEXT/BLOB too, and exposes the
  // same complete literal wrapper. Do not interpret functions or SQL escapes.
  if (/^(?:tiny|medium|long)?(?:text|blob)$/i.test(type ?? "") && typeof v === "string") {
    const literal = v.match(/^_utf8mb4(?:\\'([^'\\]*)\\'|'([^'\\]*)')$/);
    if (literal) return literal[1] ?? literal[2];
  }
  const value = String(v).replace(/^'(.*)'$/, "$1");
  // MySQL pads DECIMAL defaults to the declared scale. Normalize their exact
  // numeric spelling, not the column precision or any text/JSON default.
  if (/^decimal\(\d+,\d+\)(?: unsigned)?$/i.test(type ?? "") && /^-?\d+(?:\.\d+)?$/.test(value)) {
    const unsigned = value.replace(/^-/, "");
    const parts = unsigned.split(".");
    const integer = parts[0].replace(/^0+(?=\d)/, "");
    const fraction = (parts[1] ?? "").replace(/0+$/, "");
    const magnitude = integer + (fraction ? "." + fraction : "");
    return (value.startsWith("-") && magnitude !== "0" ? "-" : "") + magnitude;
  }
  if (/^(?:boolean|bool|tinyint\(1\))$/i.test(type ?? "") && /^(?:true|false)$/i.test(value)) return value.toLowerCase() === "true" ? "1" : "0";
  // Drizzle defaultNow() emits `(now())`; MySQL reports CURRENT_TIMESTAMP.
  // Do not reinterpret text defaults, arbitrary expressions or differing FSP.
  if (/^(?:timestamp|datetime)(?:\([0-6]\))?$/i.test(type ?? "")) {
    const expression = value.trim().replace(/^\((.*)\)$/, "$1").trim();
    const m = expression.match(/^(?:now\(([0-6]?)\)|current_timestamp(?:\(([0-6]?)\))?)$/i);
    if (m) { const precision = m[1] ?? m[2]; return "current_timestamp" + (precision && precision !== "0" ? `(${precision})` : ""); }
  }
  return value;
};
export function d08SplitSql(s: string): string[] { const out: string[] = []; let depth = 0, quote = "", start = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (quote) { if (c === quote && s[i - 1] !== "\\") { if (s[i + 1] === quote) i++; else quote = ""; } } else if (c === "'" || c === '"' || c === "`") quote = c; else if (c === "(") depth++; else if (c === ")") depth--; else if (c === "," && depth === 0) { out.push(s.slice(start, i).trim()); start = i + 1; } } if (depth || quote) throw new Error("D08_SQL_PARSE_UNRESOLVED"); out.push(s.slice(start).trim()); return out; }
export function d08ParseColumn(s: string): D08Column { const m = s.match(/^`?(\w+)`?\s+([a-z]+(?:\((?:[^']|'(?:[^']|'')*')*?\))?(?:\s+UNSIGNED)?)(.*)$/i); if (!m) throw new Error("D08_COLUMN_PARSE_UNRESOLVED"); const [, name, type, rest] = m; const def = rest.match(/\bDEFAULT\s+('(?:[^']|'')*'|[\w.+-]+(?:\(\d*\))?)/i)?.[1]; return { name, type: d08NormalizeType(type), nullable: !/\bNOT NULL\b|\bPRIMARY KEY\b/i.test(rest), defaultValue: normalizeDefault(def?.toUpperCase() === "NULL" ? null : def, type), auto: /\bAUTO_INCREMENT\b/i.test(rest), update: normalizeDefault(rest.match(/ON UPDATE\s+([\w]+(?:\(\d*\))?)/i)?.[1], type), collation: rest.match(/\bCOLLATE\s+(\w+)/i)?.[1] ?? null }; }
export function d08ParseDdl(ddl: string, source: string): D08Table { const m = ddl.trim().match(/^CREATE TABLE(?: IF NOT EXISTS)?\s+`?(\w+)`?\s*\(([\s\S]*)\)\s*ENGINE\s*=\s*(\w+)([\s\S]*)$/i); if (!m || /\$\{/.test(ddl)) throw new Error("D08_DDL_PARSE_UNRESOLVED"); const columns: D08Column[] = [], indexes: D08Index[] = []; for (const part of d08SplitSql(m[2])) { const ix = part.match(/^(PRIMARY KEY|UNIQUE(?: KEY| INDEX)?|KEY|INDEX)\s*(?:`?(\w+)`?\s*)?\(([^)]+)\)$/i); if (ix) { const names = ix[3].split(",").map(n => n.trim().replace(/`/g, "")); if (names.some(n => !/^\w+$/.test(n))) throw new Error("D08_INDEX_PARSE_UNRESOLVED"); indexes.push({ name: ix[1].toUpperCase() === "PRIMARY KEY" ? "PRIMARY" : ix[2], columns: names, unique: /PRIMARY|UNIQUE/i.test(ix[1]) }); } else { const col = d08ParseColumn(part); columns.push(col); if (/\bPRIMARY KEY\b/i.test(part)) indexes.push({ name: "PRIMARY", columns: [col.name], unique: true }); } } return { name: m[1], columns, indexes, engine: m[3], source, ddl: ddl.trim().replace(/;\s*$/, "") }; }
/** Source-derived build artifact, not a second hand-maintained schema. Run again after ALL integration patches. No DB or env reads. */
export async function buildD08Manifest(root: string): Promise<D08Manifest> { const tables = new Map<string, D08Table>(), sourceHashes: Record<string, string> = {}, unresolved: string[] = []; const paths: string[] = [];
  for (const dir of ["server", "drizzle", "scripts"]) { const walk = async (base: string): Promise<void> => { for (const e of await readdir(base, { withFileTypes: true })) { const p = join(base, e.name); if (e.isDirectory() && dir === "drizzle") await walk(p); else if (e.isFile() && /\.(ts|sql|cjs)$/.test(e.name) && (dir === "scripts" ? e.name === "prepare-miban-supplier-deploy.cjs" : /miban/.test(e.name) || e.name === "db-multi-asset-wallet.ts") && !/test|fixture|inspector|manifest/.test(e.name)) paths.push(p); } }; await walk(join(root, dir)); }
  // Prefer canonical runtime DDL; copies in migrations are coverage assertions, not override sources.
  paths.sort((a, b) => Number(a.includes("/drizzle/")) - Number(b.includes("/drizzle/")) || a.localeCompare(b));
  for (const p of paths) { const text = await readFile(p, "utf8"), src = relative(root, p); sourceHashes[src] = d08Hash(text); const ddls = text.match(/CREATE TABLE(?: IF NOT EXISTS)?\s+`?(?:miban_|ai_wallet_asset_)\w+`?\s*\([\s\S]*?\)\s*ENGINE\s*=\s*\w+(?:[^`\n;]*)/gi) ?? []; for (const raw of ddls) { const ddl = raw.replace(/\s+COMMENT\s*=[\s\S]*$/i, "").replace(/['"]?\s*\)?\s*,?\s*$/, ""); try { const t = d08ParseDdl(ddl, src); if (!tables.has(t.name)) tables.set(t.name, t); } catch { unresolved.push(`${src}:ddl_parse`); } }
    // Canonical add-column compatibility changes must appear in expectations, not silently ignored.
    if (src === "server/db-multi-asset-wallet.ts") { const table = tables.get("ai_wallet_asset_balances"); const add = text.match(/ALTER TABLE ai_wallet_asset_balances ADD COLUMN ([^`]+)`/); if (table && add) { const definition = add[1].replace(/\s+AFTER\s+\w+$/i, ""); table.columns.push(d08ParseColumn(definition)); if (table.ddl) table.ddl = table.ddl.replace(/\)\s*ENGINE/i, `, ${definition}) ENGINE`); } }
  }
  const dialect = new MySqlDialect();
  const schemaValues: unknown[] = Object.values(originalSchema);
  for (const p of paths.filter(p => /schema\.ts$/.test(p))) {
    const source = await readFile(p, "utf8");
    if (/from\s+["'][^"']*(?:\/db|\/env|\/routers|\/service)["']|dotenv|process\.env|createConnection|createPool/.test(source)) { unresolved.push(`${relative(root, p)}:unsafe_schema_import`); continue; }
    try { schemaValues.push(...Object.values(await import(pathToFileURL(p).href))); } catch { unresolved.push(`${relative(root, p)}:schema_import_unresolved`); }
  }
  for (const value of schemaValues) { if (!is(value, MySqlTable)) continue; const cfg = getTableConfig(value); if (!cfg.name.startsWith("miban_") || tables.has(cfg.name)) continue;
    const cols: D08Column[] = cfg.columns.map(c => ({ name: c.name, type: d08NormalizeType(c.getSQLType()), nullable: !c.notNull && !c.primary, defaultValue: c.default instanceof SQL ? normalizeDefault(dialect.sqlToQuery(c.default).sql, c.getSQLType()) : normalizeDefault(c.default, c.getSQLType()), auto: "autoIncrement" in c && c.autoIncrement === true, update: "hasOnUpdateNow" in c && c.hasOnUpdateNow ? "current_timestamp" : null, collation: null }));
    const indexes: D08Index[] = cfg.indexes.map(i => ({ name: i.config.name, columns: i.config.columns.map(c => "name" in c ? c.name : "UNRESOLVED_EXPRESSION"), unique: !!i.config.unique }));
    const primary = cfg.primaryKeys[0]?.columns ?? cfg.columns.filter(c => c.primary); if (primary.length) indexes.push({ name: "PRIMARY", columns: primary.map(c => c.name), unique: true });
    for (const c of cfg.columns.filter(c => c.isUnique)) indexes.push({ name: c.uniqueName ?? `${cfg.name}_${c.name}_unique`, columns: [c.name], unique: true });
    for (const u of cfg.uniqueConstraints) indexes.push({ name: u.getName() ?? "UNRESOLVED_UNIQUE", columns: u.columns.map(c => c.name), unique: true });
    tables.set(cfg.name, { name: cfg.name, columns: cols, indexes, engine: "InnoDB", source: "drizzle/schema.ts", ddl: null });
  }
  for (const p of paths) { const text = await readFile(p, "utf8"); for (const match of Array.from(text.matchAll(/(?:CREATE TABLE(?: IF NOT EXISTS)?\s+`?|mysqlTable\s*\(\s*["'])(miban_\w+)/g))) if (!tables.has(match[1])) unresolved.push(`${match[1]}:canonical_structure_unresolved`); }
  if (!tables.has("miban_aftersale_requests")) unresolved.push("miban_aftersale_requests:legacy_schema_not_in_canonical_sources");
  const sorted = Array.from(tables.values()).sort((a, b) => a.name.localeCompare(b.name)); const body = { format: 1 as const, tables: sorted, sourceHashes, unresolved }; return { ...body, hash: d08Hash(body) };
}
export async function d08Rows(db: D08Executor, sql: string, values: any[] = []): Promise<any[]> { const [rows] = await db.execute(sql, values); if (!Array.isArray(rows)) throw new Error("D08_UNREADABLE_ROWS"); return rows; }
/** SELECT metadata only: no DDL, locks, seed, network provider, runtime config or business writes. */
export async function inspectD08Schema(db: D08Executor, manifest: D08Manifest, now = Date.now()): Promise<D08Check[]> {
  const result: D08Check[] = []; const check = (key: string, state: D08Check["state"], expected: string, actual: string | null, source = "information_schema") => result.push({ key, state, expected, actual, observedAtMs: now, source });
  let columns: any[], indexes: any[], engines: any[];
  try { columns = await d08Rows(db, "SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()"); indexes = await d08Rows(db, "SELECT TABLE_NAME,INDEX_NAME,COLUMN_NAME,SEQ_IN_INDEX,NON_UNIQUE,SUB_PART,INDEX_TYPE,IS_VISIBLE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()"); engines = await d08Rows(db, "SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'"); } catch { check("metadata_read", "unknown", "readable complete metadata", null); return result; }
  for (const t of manifest.tables) { const engine = engines.find(e => e.TABLE_NAME === t.name)?.ENGINE; check(`${t.name}:engine`, engine === t.engine ? "passed" : "blocked", t.engine, engine ?? null);
    for (const col of t.columns) { const actual = columns.find(c => c.TABLE_NAME === t.name && c.COLUMN_NAME === col.name); const expected = JSON.stringify(col); if (!actual) { check(`${t.name}.${col.name}`, "blocked", expected, null); continue; } const observed: D08Column = { name: actual.COLUMN_NAME, type: d08NormalizeType(String(actual.COLUMN_TYPE)), nullable: actual.IS_NULLABLE === "YES", defaultValue: normalizeDefault(actual.COLUMN_DEFAULT, String(actual.COLUMN_TYPE)), auto: /auto_increment/i.test(actual.EXTRA), update: normalizeDefault(String(actual.EXTRA).match(/on update\s+([\w]+(?:\(\d*\))?)/i)?.[1], String(actual.COLUMN_TYPE)), collation: col.collation === null ? null : actual.COLLATION_NAME };
      const equal = JSON.stringify(observed) === expected && !/generated/i.test(String(actual.EXTRA).replace(/DEFAULT_GENERATED/gi, "")); check(`${t.name}.${col.name}`, equal ? "passed" : "blocked", expected, JSON.stringify(observed)); }
    for (const ix of t.indexes) { const found = indexes.filter(i => i.TABLE_NAME === t.name && i.INDEX_NAME === ix.name).sort((a, b) => Number(a.SEQ_IN_INDEX) - Number(b.SEQ_IN_INDEX)); const ok = found.length === ix.columns.length && found.every((f, i) => f.COLUMN_NAME === ix.columns[i] && f.SUB_PART == null && Number(f.NON_UNIQUE) === (ix.unique ? 0 : 1) && f.IS_VISIBLE !== "NO" && f.INDEX_TYPE === "BTREE"); check(`${t.name}:index:${ix.name}`, ok ? "passed" : "blocked", JSON.stringify(ix), found.length ? JSON.stringify(found.map(f => ({ column: f.COLUMN_NAME, unique: Number(f.NON_UNIQUE) === 0, prefix: f.SUB_PART, visible: f.IS_VISIBLE }))) : null); }
  }
  // Precision protection is independent of old declaration: never relax raw-coin storage to legacy DECIMAL(18,2).
  for (const [t, c] of [["af_manual_balances", "amount"], ["ai_wallet_asset_entries", "amount"], ["ai_wallet_asset_balances", "available_balance"]]) { const col = columns.find(x => x.TABLE_NAME === t && x.COLUMN_NAME === c); const m = String(col?.COLUMN_TYPE).match(/^decimal\((\d+),(\d+)\)$/i); check(`${t}.${c}:native_precision`, m && Number(m[1]) >= 36 && Number(m[2]) === 18 ? "passed" : "blocked", "DECIMAL precision>=36 scale=18", col?.COLUMN_TYPE ?? null); }
  for (const key of manifest.unresolved) { const name = key.split(":")[0]; const observed = name === "miban_aftersale_requests" ? { engine: engines.find(e => e.TABLE_NAME === name)?.ENGINE ?? null, columns: columns.filter(c => c.TABLE_NAME === name).map(c => ({ name: c.COLUMN_NAME, type: c.COLUMN_TYPE, nullable: c.IS_NULLABLE })), indexes: indexes.filter(i => i.TABLE_NAME === name).map(i => ({ name: i.INDEX_NAME, column: i.COLUMN_NAME, sequence: i.SEQ_IN_INDEX, nonUnique: i.NON_UNIQUE })) } : null; check(`manifest:${key}`, "unknown", "canonical reviewed structure", observed ? JSON.stringify(observed) : null, "source_manifest"); }
  try { const [r] = await d08Rows(db, "SELECT CURRENT_USER() AS identity,@@session.time_zone AS session_timezone,@@global.time_zone AS global_timezone,@@system_time_zone AS system_timezone"); check("request_database_identity", r?.identity ? "passed" : "unknown", "actual authenticated database identity", r?.identity ?? null, "CURRENT_USER"); check("observed_session_timezone", r?.session_timezone ? "passed" : "unknown", "observed only; historical interpretation requires evidence", r ? JSON.stringify({ session: r.session_timezone, global: r.global_timezone, system: r.system_timezone }) : null, "mysql_session"); } catch { check("request_database_identity", "unknown", "actual authenticated identity and session timezone", null); }
  return result;
}
export function d08PreMigrationPlan(manifest: D08Manifest, checks: D08Check[]) { return manifest.tables.map(t => { const issues = checks.filter(c => c.key.startsWith(t.name + ":") || c.key.startsWith(t.name + ".")).filter(c => c.state !== "passed"); return { table: t.name, source: t.source, state: issues.length ? "blocked" : checks.length ? "passed" : "unknown", issues, createMissingTable: t.ddl, existingDriftPolicy: "reviewed ALTER outside transactions; never CREATE IF NOT EXISTS as drift repair; no automatic data rewrite or DROP" }; }); }
