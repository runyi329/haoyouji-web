#!/usr/bin/env -S node --import tsx
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { chmod, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import mysql from "mysql2/promise";
import { buildMibanRootManifest } from "./miban-root-manifest";
import { MIBAN_D34_EXISTING_TABLE_MIGRATION } from "../drizzle/miban-architecture-d34-schema";
import { buildD08Manifest, d08Hash, d08Rows, d08PreMigrationPlan, inspectD08Schema, type D08Executor, type D08Manifest } from "../server/miban-architecture-d08-inspector";
export const D08_DDL_LOCK = "miban.d08.schema-backup.v1";
export function d08BackupArgs(database: string, output: string, defaultsFile: string): string[] { if (!/^\w+$/.test(database)) throw new Error("D08_DATABASE_NAME"); return [`--defaults-extra-file=${defaultsFile}`, "--single-transaction", "--quick", "--skip-lock-tables", "--no-tablespaces", "--routines", "--triggers", "--events", "--hex-blob", "--set-gtid-purged=OFF", "--skip-add-drop-table", `--result-file=${output}`, database]; }
export async function withD08DdlMutex<T>(db: D08Executor, work: () => Promise<T>): Promise<T> { const [r] = await d08Rows(db, "SELECT GET_LOCK(?,0) AS acquired", [D08_DDL_LOCK]); if (Number(r?.acquired) !== 1) throw new Error("D08_DDL_BACKUP_BUSY"); try { return await work(); } finally { const [r] = await d08Rows(db, "SELECT RELEASE_LOCK(?) AS released", [D08_DDL_LOCK]); if (Number(r?.released) !== 1) throw new Error("D08_MUTEX_RELEASE_UNKNOWN"); } }
export function d08AssertRestoreTarget(url: string): string { const u = new URL(url), name = u.pathname.slice(1); if (!["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) || !/^d08_restore_[a-z0-9_]{8,80}$/.test(name)) throw new Error("D08_RESTORE_ONLY_EXPLICIT_ISOLATED_LOCAL_TARGET"); return name; }
export function d08ValidateRestoreDump(sql: string): void { if (/\b(?:USE\s+|CREATE\s+DATABASE|DROP\s+DATABASE|DROP\s+TABLE|INTO\s+(?:OUTFILE|DUMPFILE)|CHANGE\s+(?:MASTER|REPLICATION)|INSTALL\s+PLUGIN|LOAD\s+DATA|SET\s+(?:@@)?GLOBAL)\b/i.test(sql)) throw new Error("D08_UNSAFE_RESTORE_DUMP"); }
export function d08AssertRestoreGrants(grants: string[], database: string): void {
  if (!grants.length) throw new Error("D08_RESTORE_GRANTS_UNKNOWN");
  for (const grant of grants) {
    if (/WITH GRANT OPTION|PROXY|ROLE|SUPER|SYSTEM_USER|FILE|EVENT|CREATE ROUTINE|ALTER ROUTINE|EXECUTE|TRIGGER/i.test(grant)) throw new Error("D08_RESTORE_PRIVILEGES_TOO_BROAD");
    if (/^GRANT USAGE ON \*\.\* TO /i.test(grant)) continue;
    const match = grant.match(/^GRANT ([A-Z_,\s]+) ON `([^`]+)`\.\* TO /i);
    if (!match || match[2] !== database || match[1].split(",").some(p => !["SELECT", "INSERT", "UPDATE", "DELETE", "CREATE", "ALTER", "INDEX", "REFERENCES", "LOCK TABLES"].includes(p.trim().toUpperCase()))) throw new Error("D08_RESTORE_ONLY_OWN_SCHEMA_GRANTS");
  }
}
async function run(program: string, args: string[], input?: string): Promise<void> { await new Promise<void>((done, reject) => { const child = spawn(program, args, { stdio: [input ? "pipe" : "ignore", "ignore", "pipe"] }); let bytes = 0; child.stderr.on("data", b => { bytes += b.length; }); child.on("error", () => reject(new Error("D08_CLIENT_UNAVAILABLE"))); child.on("exit", code => code === 0 ? done() : reject(new Error(`D08_CLIENT_FAILED_${code}_stderr_bytes_${bytes}`))); if (input) createReadStream(input).pipe(child.stdin); }); }
async function defaultsFile(url: string, work: (path: string, database: string) => Promise<void>): Promise<void> { const u = new URL(url); const escape = (s: string) => '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r") + '"'; const dir = await mkdtemp(join(tmpdir(), "miban-d08-client-")), p = join(dir, "client.cnf"); try { await chmod(dir, 0o700); await writeFile(p, `[client]\nhost=${escape(u.hostname)}\nport=${u.port || "3306"}\nuser=${escape(decodeURIComponent(u.username))}\npassword=${escape(decodeURIComponent(u.password))}\ndefault-character-set=utf8mb4\n`, { mode: 0o600 }); await work(p, u.pathname.slice(1)); } finally { await rm(dir, { recursive: true, force: true }); } }
async function fileHash(p: string): Promise<string> { const h = createHash("sha256"); for await (const chunk of createReadStream(p)) h.update(chunk); return h.digest("hex"); }
export async function d08VerifyRestore(db: D08Executor, manifest: D08Manifest) { const checks = await inspectD08Schema(db, manifest); const relations = [
  ["payment_order", "SELECT CAST(COUNT(*) AS CHAR) AS violations FROM miban_order_wallet_payments p LEFT JOIN miban_orders o ON o.id=p.order_id WHERE o.id IS NULL OR o.userId<>p.user_id"],
  ["seller_scope", "SELECT CAST(COUNT(*) AS CHAR) AS violations FROM miban_order_sellers s LEFT JOIN miban_supplier_order_scope c ON c.order_id=s.order_id WHERE c.order_id IS NULL OR NOT (s.supplier_id <=> c.supplier_id)"],
  ["settlement_order", "SELECT CAST(COUNT(*) AS CHAR) AS violations FROM miban_settlement_ledgers s LEFT JOIN miban_orders o ON o.id=s.order_id WHERE o.id IS NULL"],
  ["refund_order", "SELECT CAST(COUNT(*) AS CHAR) AS violations FROM miban_aftersale_item_refund_executions r LEFT JOIN miban_orders o ON o.id=r.order_id WHERE o.id IS NULL OR o.userId<>r.user_id"],
  ["inventory_case", "SELECT CAST(COUNT(*) AS CHAR) AS violations FROM miban_inventory_aftersale_movements m LEFT JOIN miban_aftersale_item_cases c ON c.id=m.case_id WHERE c.id IS NULL OR c.order_id<>m.order_id OR c.supplier_id<>m.supplier_id"],
  ["frozen_finance_order", "SELECT CAST(COUNT(*) AS CHAR) AS violations FROM miban_order_financial_evidence e LEFT JOIN miban_orders o ON o.id=e.order_id WHERE o.id IS NULL"],
] as const;
  for (const [key, query] of relations) { try { const [r] = await d08Rows(db, query); const exact = typeof r?.violations === "string" && /^\d+$/.test(r.violations); checks.push({ key: `restore:${key}`, state: exact && r.violations === "0" ? "passed" : "blocked", expected: "0 relationship violations", actual: exact ? r.violations : null, observedAtMs: Date.now(), source: "isolated_restore_database" }); } catch { checks.push({ key: `restore:${key}`, state: "unknown", expected: "readable full relationship check", actual: null, observedAtMs: Date.now(), source: "isolated_restore_database" }); } }
  // Counts are string IDs and amounts remain server DECIMAL/string. Never merge currencies.
  const amounts = await d08Rows(db, "SELECT asset_code,CAST(COUNT(*) AS CHAR) AS payment_count,CAST(SUM(amount) AS CHAR) AS native_amount FROM miban_order_wallet_payments GROUP BY asset_code ORDER BY asset_code");
  return { state: checks.some(c => c.state === "blocked") ? "blocked" : checks.some(c => c.state !== "passed") ? "unknown" : "passed", checks, originalCurrencyInventory: amounts, scope: "structural and relationship verification only; real anchors/digests/root calls still require their responsible acceptance suites" };
}
async function requireClosed(db: D08Executor) {
  const existing = await d08Rows(db, "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='miban_d08_release_head'");
  if (!existing.length) { if (process.env.D08_INITIAL_WRITES_DISABLED_APPROVAL !== "confirmed") throw new Error("D08_INITIAL_OFFLINE_WRITE_DISABLE_APPROVAL_REQUIRED"); return; }
  const [h] = await d08Rows(db, "SELECT write_state FROM miban_d08_release_head WHERE head_key='miban'"); if (h && h.write_state !== "closed") throw new Error("D08_CLOSE_WRITES_BEFORE_DDL");
}
export async function d08ToolMain(args = process.argv.slice(2)): Promise<void> {
  const mode = args[0] ?? "plan", root = process.cwd(), manifestPath = join(root, "scripts/miban-architecture-d08-manifest.json");
  if (mode === "manifest") { const manifest = await buildMibanRootManifest(root); await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n"); console.log(JSON.stringify({ mode, tables: manifest.tables.length, hash: manifest.hash, unresolved: manifest.unresolved })); return; }
  const manifest: D08Manifest = JSON.parse(await readFile(manifestPath, "utf8")); const { hash, ...body } = manifest; if (hash !== d08Hash(body)) throw new Error("D08_MANIFEST_HASH");
  if (mode === "plan") { console.log(JSON.stringify({ mode, readonly: true, manifestHash: hash, tables: manifest.tables.length, unresolved: manifest.unresolved, operations: d08PreMigrationPlan(manifest, []), pending: "No connection, migration, backup, restore or production proof executed" }, null, 2)); return; }
  if (!args.includes("--connect")) throw new Error("D08_EXPLICIT_CONNECT_REQUIRED");
  if (process.env.NETWORK_FAIL_CLOSED) throw new Error("D08_NETWORK_FAIL_CLOSED");
  const migration = ["migrate", "backup", "restore"].includes(mode); const url = process.env[migration ? "D08_MIGRATION_DB_URL" : "D08_REQUEST_DB_URL"]; if (!url) throw new Error("D08_EXPLICIT_IDENTITY_URL_REQUIRED");
  if (migration && !args.includes("--execute-approved")) throw new Error("D08_EXPLICIT_EXECUTION_APPROVAL_REQUIRED");
  const restoreTarget = mode === "restore" || mode === "verify-restore" ? d08AssertRestoreTarget(url) : null;
  const db = await mysql.createConnection({ uri: url, supportBigNumbers: true, bigNumberStrings: true, decimalNumbers: false, multipleStatements: false, connectTimeout: 10000 });
  try {
    if (mode === "restore") { const grants = await d08Rows(db, "SHOW GRANTS FOR CURRENT_USER()"); d08AssertRestoreGrants(grants.map(row => String(Object.values(row)[0])), restoreTarget!); }
    if (mode === "check" || mode === "verify-restore") { console.log(JSON.stringify(mode === "check" ? { readonly: true, manifestHash: hash, checks: await inspectD08Schema(db, manifest) } : await d08VerifyRestore(db, manifest))); return; }
    if (mode === "migrate") { const requestUrl = process.env.D08_REQUEST_DB_URL; if (!requestUrl) throw new Error("D08_REQUEST_IDENTITY_NEEDED"); const rq = await mysql.createConnection(requestUrl); try { const [a] = await d08Rows(db, "SELECT CURRENT_USER() AS identity,DATABASE() AS db"); const [b] = await d08Rows(rq, "SELECT CURRENT_USER() AS identity,DATABASE() AS db"); if (a.identity === b.identity || a.db !== b.db || new URL(url).host !== new URL(requestUrl).host) throw new Error("D08_MIGRATION_REQUEST_IDENTITY_NOT_SEPARATED"); } finally { await rq.end(); }
      if (!process.env.D08_APPROVAL_REFERENCE || !process.env.D08_BACKUP_VERIFIED_HASH || !/^[a-f0-9]{64}$/.test(process.env.D08_BACKUP_VERIFIED_HASH)) throw new Error("D08_ROLLBACK_BACKUP_APPROVAL_REQUIRED");
      await withD08DdlMutex(db, async () => { await requireClosed(db); const checks = await inspectD08Schema(db, manifest); if (checks.some(check => check.key === "metadata_read")) throw new Error("D08_METADATA_UNKNOWN_NO_DDL"); const existing = new Set((await d08Rows(db, "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()")).map(r => r.TABLE_NAME)); const drift = checks.filter(c => c.state === "blocked" && manifest.tables.some(t => existing.has(t.name) && (c.key.startsWith(t.name + ":") || c.key.startsWith(t.name + ".")))); const nullableKeys = new Set(["miban_operation_outbox.order_id", "miban_operation_inbox.order_id"]);
        const nullableDrift = drift.filter(check => nullableKeys.has(check.key) && (() => {
          try {
            const expected = JSON.parse(check.expected ?? "null"), actual = JSON.parse(check.actual ?? "null");
            if (!expected || !actual || expected.nullable !== true || actual.nullable !== false) return false;
            return JSON.stringify({ ...actual, nullable: true }) === JSON.stringify(expected);
          } catch { return false; }
        })());
        if (drift.some(check => !nullableDrift.includes(check))) throw new Error("D08_EXISTING_DRIFT_REQUIRES_REVIEWED_ALTER");
        if (nullableDrift.length) {
          if (!args.includes("--execute-d34-nullable-approved")) throw new Error("D08_D34_NULLABLE_APPROVAL_REQUIRED");
          for (const statement of MIBAN_D34_EXISTING_TABLE_MIGRATION) {
            const name = statement.split(" ")[2];
            if (nullableDrift.some(check => check.key === `${name}.order_id`)) await db.execute(statement);
          }
          const rechecks = await inspectD08Schema(db, manifest);
          if (rechecks.some(check => nullableKeys.has(check.key) && check.state !== "passed")) throw new Error("D08_D34_NULLABLE_NOT_VERIFIED");
        }
        for (const t of manifest.tables) if (!existing.has(t.name) && t.ddl) await db.execute(t.ddl); console.log(JSON.stringify({ mode, checks: await inspectD08Schema(db, manifest), notReleased: true })); }); return; }
    if (mode === "backup") { const i = args.indexOf("--output"), output = i >= 0 ? resolve(args[i + 1]) : ""; if (!output) throw new Error("D08_BACKUP_OUTPUT_REQUIRED"); try { await stat(output); throw new Error("D08_NO_OVERWRITE_BACKUP"); } catch (e: any) { if (e.code !== "ENOENT") throw e; }
      await withD08DdlMutex(db, async () => { const engines = await d08Rows(db, "SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'"); if (!engines.length || engines.some(e => e.ENGINE !== "InnoDB")) throw new Error("D08_NONTRANSACTIONAL_SNAPSHOT_UNSUPPORTED"); await defaultsFile(url, async (defaults, database) => { await run("mysqldump", d08BackupArgs(database, output, defaults)); await chmod(output, 0o600); const sha256 = await fileHash(output); await writeFile(output + ".d08-evidence.json", JSON.stringify({ format: 1, manifestHash: hash, sha256, bytes: (await stat(output)).size, createdAtMs: Date.now(), snapshotMode: "single-transaction", ddlMutex: D08_DDL_LOCK, coverage: engines.map(e => e.TABLE_NAME), restoreVerified: false, externalDDLExclusion: "all DDL actors must respect mutex; DBA attestation still required" }, null, 2) + "\n", { mode: 0o600 }); console.log(JSON.stringify({ mode, sha256, restoreVerified: false })); }); }); return; }
    if (mode === "restore") { const i = args.indexOf("--input"), input = i >= 0 ? resolve(args[i + 1]) : ""; if (!input || !restoreTarget || !process.env.D08_EXPECTED_BACKUP_HASH || await fileHash(input) !== process.env.D08_EXPECTED_BACKUP_HASH) throw new Error("D08_VERIFIED_BACKUP_HASH_REQUIRED"); d08ValidateRestoreDump(await readFile(input, "utf8")); await withD08DdlMutex(db, async () => { const [count] = await d08Rows(db, "SELECT CAST(COUNT(*) AS CHAR) AS count FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()"); if (count.count !== "0") throw new Error("D08_RESTORE_REQUIRES_EMPTY_ISOLATED_SCHEMA"); await defaultsFile(url, async defaults => run("mysql", [`--defaults-extra-file=${defaults}`, restoreTarget], input)); console.log(JSON.stringify(await d08VerifyRestore(db, manifest))); }); return; }
    throw new Error("D08_UNKNOWN_MODE");
  } finally { await db.end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) d08ToolMain().catch(() => { console.error("D08 tool failed closed; no release granted (private details suppressed)"); process.exitCode = 1; });
