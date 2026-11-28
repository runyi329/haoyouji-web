import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { MySqlDialect, getTableConfig } from "drizzle-orm/mysql-core";
import { mibanCartItems, mibanReviews } from "../drizzle/schema";

// Offline source-function regressions only. No DB import, connection, pool,
// environment loader, global mock, server lifecycle or real-SQL success claim.
const OUT = "/home/ubuntu/miban-platform-architecture-implementation-20261128";
const REPO = "/home/ubuntu/haoyouji-web-miban-supplier-release-20261123";
function sourceFunctions(path: string, names: string[]) {
  const text = readFileSync(path, "utf8");
  const tree = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  if (tree.parseDiagnostics.length) throw new Error("FOCUSED_SOURCE_PARSE_ERROR");
  const declarations = names.map(name => {
    const node = tree.statements.find(n => ts.isFunctionDeclaration(n) ? n.name?.text === name : ts.isVariableStatement(n) && n.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name));
    if (!node) throw new Error(`FOCUSED_FUNCTION_MISSING:${name}`);
    return node.getText(tree).replace(/^export\s+/, "");
  }).join("\n");
  const js = ts.transpileModule(`${declarations}\n globalThis.focused = {${names.join(",")}};`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const scope: any = {};
  runInNewContext(js, scope, { timeout: 2000 });
  return scope.focused;
}
const fixture = sourceFunctions(process.env.FIX_DB_RENDERER_SOURCE ?? `${OUT}/DB-architecture.test.ts`, ["renderDrizzleTable"]);
const inspector = sourceFunctions(process.env.FIX_D08_INSPECTOR_SOURCE ?? `${REPO}/server/miban-architecture-d08-inspector.ts`, ["d08NormalizeType", "normalizeDefault", "d08ParseColumn", "d08Rows", "inspectD08Schema"]);
const column = (value: string | null, type = "timestamp", update: string | null = null) => ({ name: "createdAt", type, nullable: false, defaultValue: value, auto: false, update, collation: null });
const table = (c: any) => ({ name: "miban_focused_time", columns: [c], indexes: [{ name: "PRIMARY", columns: [c.name], unique: true }], engine: "InnoDB", source: "FOCUSED_ONLY", ddl: null });
async function inspect(expected: any, actual: Record<string, unknown> = {}, drift?: string) {
  const t = table(expected);
  const columns: any[] = [{ TABLE_NAME: t.name, COLUMN_NAME: expected.name, COLUMN_TYPE: expected.type, IS_NULLABLE: "NO", COLUMN_DEFAULT: "CURRENT_TIMESTAMP", EXTRA: "DEFAULT_GENERATED", COLLATION_NAME: null, ...actual }];
  for (const [name, col] of [["af_manual_balances", "amount"], ["ai_wallet_asset_entries", "amount"], ["ai_wallet_asset_balances", "available_balance"]]) columns.push({ TABLE_NAME: name, COLUMN_NAME: col, COLUMN_TYPE: "decimal(36,18)" });
  const indexes: any[] = [{ TABLE_NAME: t.name, INDEX_NAME: "PRIMARY", COLUMN_NAME: expected.name, SEQ_IN_INDEX: 1, NON_UNIQUE: 0, SUB_PART: null, INDEX_TYPE: "BTREE", IS_VISIBLE: "YES" }];
  const engines = [{ TABLE_NAME: t.name, ENGINE: "InnoDB" }];
  if (drift === "index-prefix") indexes[0].SUB_PART = 1;
  if (drift === "index-hidden") indexes[0].IS_VISIBLE = "NO";
  if (drift === "engine") engines[0].ENGINE = "MyISAM";
  const calls: string[] = [];
  const db = { async execute(sql: string) {
    calls.push(sql);
    if (!sql.startsWith("SELECT")) throw new Error("FOCUSED_SELECT_ONLY");
    if (sql.includes("information_schema.COLUMNS")) return [columns, []];
    if (sql.includes("information_schema.STATISTICS")) return [indexes, []];
    if (sql.includes("information_schema.TABLES")) return [engines, []];
    if (sql.includes("CURRENT_USER")) return [[{ identity: "focused@offline", session_timezone: "+00:00", global_timezone: "SYSTEM", system_timezone: "UTC" }], []];
    throw new Error("FOCUSED_UNEXPECTED_SELECT");
  } };
  const manifest = { format: 1, hash: "f".repeat(64), tables: [t], sourceHashes: {}, unresolved: ["miban_aftersale_requests:legacy_schema_not_in_canonical_sources"] };
  return { checks: await inspector.inspectD08Schema(db, manifest, 123), calls };
}

describe("D08 and architecture fixture offline temporal-expression regression", () => {
  it("renders the real Drizzle defaultNow() expression unquoted", () => {
    const c = getTableConfig(mibanCartItems).columns.find(c => c.name === "createdAt")!;
    const raw = new MySqlDialect().sqlToQuery(c.default as any).sql;
    expect(raw).toBe("(now())");
    const sql = fixture.renderDrizzleTable(table(column(raw)));
    expect(sql).toContain("`createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP");
    expect(sql).not.toContain("'(now())'");
    expect(inspector.normalizeDefault(raw, c.getSQLType())).toBe("current_timestamp");
  });
  it.each(["now()", "(now())", "NOW(0)", "(NOW(0))", "CURRENT_TIMESTAMP", "CURRENT_TIMESTAMP()", "(CURRENT_TIMESTAMP())", "CURRENT_TIMESTAMP(0)"])("normalizes complete zero-FSP temporal synonym %s", value => {
    expect(fixture.renderDrizzleTable(table(column(value)))).toContain("DEFAULT CURRENT_TIMESTAMP,");
    expect(inspector.normalizeDefault(value, "timestamp")).toBe("current_timestamp");
    expect(inspector.normalizeDefault(value, "datetime")).toBe("current_timestamp");
  });
  it.each([1, 2, 3, 4, 5, 6])("preserves fractional precision %s", precision => {
    expect(fixture.renderDrizzleTable(table(column(`(now(${precision}))`, `timestamp(${precision})`, `current_timestamp(${precision})`)))).toContain(`DEFAULT CURRENT_TIMESTAMP(${precision}) ON UPDATE CURRENT_TIMESTAMP(${precision})`);
    expect(inspector.normalizeDefault(`(now(${precision}))`, `timestamp(${precision})`)).toBe(`current_timestamp(${precision})`);
  });
  it("text values are literals, not executable time expressions", () => {
    expect(fixture.renderDrizzleTable(table(column("(now())", "varchar(32)")))).toContain("DEFAULT '(now())'");
    expect(fixture.renderDrizzleTable(table(column("x'); DROP TABLE users; --", "varchar(64)")))).toContain("DEFAULT 'x''); DROP TABLE users; --'");
    expect(inspector.normalizeDefault("(now())", "varchar(32)")).toBe("(now())");
    expect(inspector.normalizeDefault("now()", "varchar(32)")).toBe("now()");
  });
  it.each(["(now()); DROP TABLE users", "now(7)", "current_timestamp(8)", "now()+1", "(uuid())", "((now()))"])("rejects unsupported temporal expression %s rather than executing it", value => {
    expect(() => fixture.renderDrizzleTable(table(column(value)))).toThrow("FIXTURE_UNPARSED_TEMPORAL_DEFAULT");
    expect(inspector.normalizeDefault(value, "timestamp")).not.toBe("current_timestamp");
  });
  it.each(["uuid()", "now(); DROP TABLE users", "current_timestamp(7)"])("rejects unsupported ON UPDATE %s", value => {
    expect(() => fixture.renderDrizzleTable(table(column(null, "timestamp", value)))).toThrow("FIXTURE_UNPARSED_ON_UPDATE");
  });
  it("preserves null, numeric, boolean and escaped literal rendering", () => {
    expect(fixture.renderDrizzleTable(table(column(null)))).toContain("`createdAt` timestamp NOT NULL,PRIMARY KEY");
    for (const [value, sql] of [["1.2500", "1.2500"], ["-1", "-1"], ["true", "1"], ["false", "0"], ["pending", "'pending'"]]) expect(fixture.renderDrizzleTable(table(column(value, "varchar(32)")))).toContain(`DEFAULT ${sql}`);
  });
  it("matches native metadata without weakening legacy UNKNOWN or adding writes", async () => {
    const c = column(inspector.normalizeDefault("(now())", "timestamp"));
    const { checks, calls } = await inspect(c);
    expect(checks.filter((c: any) => c.state === "blocked")).toEqual([]);
    expect(checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("passed");
    expect(checks.find((c: any) => c.key.includes("legacy_schema_not_in_canonical_sources"))?.state).toBe("unknown");
    expect(calls).toHaveLength(4);
    expect(calls.every(q => q.startsWith("SELECT"))).toBe(true);
  });
  it("DDL parsing and metadata accept exact precision, never a precision mismatch", async () => {
    const c = inspector.d08ParseColumn("createdAt TIMESTAMP(6) NOT NULL DEFAULT NOW(6) ON UPDATE CURRENT_TIMESTAMP(6)");
    expect(c.defaultValue).toBe("current_timestamp(6)");
    expect((await inspect(c, { COLUMN_DEFAULT: "CURRENT_TIMESTAMP(6)", EXTRA: "DEFAULT_GENERATED on update CURRENT_TIMESTAMP(6)" })).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("passed");
    expect((await inspect(c, { COLUMN_DEFAULT: "CURRENT_TIMESTAMP(3)", EXTRA: "DEFAULT_GENERATED on update CURRENT_TIMESTAMP(6)" })).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("blocked");
  });
  it.each(["null-default", "precision-type", "nullable", "generated", "on-update", "index-prefix", "index-hidden", "engine"])("still blocks structural drift %s", async drift => {
    const actual: Record<string, unknown> = {};
    if (drift === "null-default") actual.COLUMN_DEFAULT = null;
    if (drift === "precision-type") actual.COLUMN_TYPE = "timestamp(6)";
    if (drift === "nullable") actual.IS_NULLABLE = "YES";
    if (drift === "generated") actual.EXTRA = "STORED GENERATED";
    if (drift === "on-update") actual.EXTRA = "DEFAULT_GENERATED on update CURRENT_TIMESTAMP";
    const { checks } = await inspect(column("current_timestamp"), actual, drift);
    expect(checks.some((c: any) => c.state === "blocked")).toBe(true);
    expect(checks.find((c: any) => c.key.includes("legacy_schema_not_in_canonical_sources"))?.state).toBe("unknown");
  });
  it("preserves the real Drizzle review image array default and renders a MySQL8 JSON expression", () => {
    const c = getTableConfig(mibanReviews).columns.find(c => c.name === "images")!;
    expect(c.default).toEqual([]);
    const value = inspector.normalizeDefault(c.default, c.getSQLType());
    expect(value).toBe("[]");
    expect(fixture.renderDrizzleTable(table(column(value, "json")))).toContain("json NOT NULL DEFAULT ('[]')");
  });
  it("does not lowercase or reorder native JSON default objects", () => {
    const value = inspector.normalizeDefault({ Z: "CaseSensitive", A: 1 }, "json");
    expect(value).toBe('{"Z":"CaseSensitive","A":1}');
    expect(inspector.normalizeDefault('{"Z":"CaseSensitive","A":1}', "json")).toBe(value);
    expect(inspector.normalizeDefault({ A: 1, Z: "CaseSensitive" }, "json")).not.toBe(value);
    expect(fixture.renderDrizzleTable(table(column(value, "json")))).toContain("DEFAULT ('{\"Z\":\"CaseSensitive\",\"A\":1}')");
  });
  it.each(["", "(json_array())", "[]); DROP TABLE users", "undefined"]) ("rejects invalid or executable JSON default %s", value => {
    expect(() => fixture.renderDrizzleTable(table(column(value, "json")))).toThrow("FIXTURE_INVALID_JSON_DEFAULT");
  });
  it.each(["text", "tinytext", "mediumtext", "longtext", "blob", "longblob"])("renders %s literal defaults as MySQL8 expressions", type => {
    expect(fixture.renderDrizzleTable(table(column("[]", type)))).toContain("DEFAULT ('[]')");
    expect(fixture.renderDrizzleTable(table(column("x'); DROP TABLE users; --", type)))).toContain("DEFAULT ('x''); DROP TABLE users; --')");
    expect(fixture.renderDrizzleTable(table(column("0", type)))).toContain("DEFAULT ('0')");
  });
  it.each(["0.000000000000000000", "0.00", "-0.0000", "000.000"])("matches exact numeric DECIMAL default %s without floating point", async value => {
    const c = column(inspector.normalizeDefault("0", "decimal(36,18)"), "decimal(36,18)");
    expect(inspector.normalizeDefault(value, c.type)).toBe("0");
    expect((await inspect(c, { COLUMN_DEFAULT: value, EXTRA: "" })).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("passed");
    expect(inspector.normalizeDefault("1.1234567891234567890", c.type)).toBe("1.123456789123456789");
    expect(inspector.normalizeDefault("9007199254741003.000", c.type)).toBe("9007199254741003");
    expect(inspector.normalizeDefault(value, "varchar(64)")).toBe(value);
  });
  it.each([[true, "1"], [false, "0"]])("matches Drizzle boolean %s only for a boolean SQL type", async (value, native) => {
    const c = column(inspector.normalizeDefault(value, "tinyint(1)"), "tinyint(1)");
    expect(c.defaultValue).toBe(native);
    expect((await inspect(c, { COLUMN_DEFAULT: native, EXTRA: "" })).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("passed");
    expect(inspector.normalizeDefault(String(value), "varchar(32)")).toBe(String(value));
  });
  it.each(["_utf8mb4\\'[]\\'", "_utf8mb4'[]'"])("matches complete native JSON literal expression %s without object reordering", async native => {
    const c = column("[]", "json");
    expect((await inspect(c, { COLUMN_DEFAULT: native, EXTRA: "DEFAULT_GENERATED" })).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("passed");
    expect(inspector.normalizeDefault("_utf8mb4\\'{\"Z\":\"CaseSensitive\",\"A\":1}\\'", "json")).toBe('{"Z":"CaseSensitive","A":1}');
  });
  it.each(["_utf16\\'[]\\'", "_utf8mb4\\'not-json\\'", "_utf8mb4\\'[]\\' + 1", "json_array()", "_utf8mb4\\'[]\\'; DROP TABLE users"])("does not interpret unsupported JSON expression %s", value => {
    expect(inspector.normalizeDefault(value, "json")).toBe(value);
    expect(inspector.normalizeDefault(value, "json")).not.toBe("[]");
  });
  it("still blocks unequal numeric defaults, precision, native JSON payload and text case", async () => {
    for (const actual of [{ COLUMN_DEFAULT: "0.000000000000000001", EXTRA: "" }, { COLUMN_DEFAULT: "0.00", COLUMN_TYPE: "decimal(36,2)", EXTRA: "" }]) {
      expect((await inspect(column("0", "decimal(36,18)"), actual)).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("blocked");
    }
    expect((await inspect(column("[]", "json"), { COLUMN_DEFAULT: "_utf8mb4\\'[1]\\'" })).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("blocked");
    expect((await inspect(column("CaseSensitive", "varchar(32)"), { COLUMN_DEFAULT: "casesensitive", EXTRA: "" })).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("blocked");
    expect(inspector.normalizeDefault("CURRENT_TIMESTAMP()", "varchar(32)")).toBe("CURRENT_TIMESTAMP()");
  });
  it.each(["text", "tinytext", "mediumtext", "longtext", "blob", "longblob"])("matches a complete native %s literal default without evaluating SQL", async type => {
    expect((await inspect(column("[]", type), { COLUMN_DEFAULT: "_utf8mb4\\'[]\\'", EXTRA: "DEFAULT_GENERATED" })).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("passed");
    expect(inspector.normalizeDefault("_utf8mb4'CaseSensitive'", type)).toBe("CaseSensitive");
    expect((await inspect(column("CaseSensitive", type), { COLUMN_DEFAULT: "_utf8mb4\\'casesensitive\\'", EXTRA: "DEFAULT_GENERATED" })).checks.find((c: any) => c.key === "miban_focused_time.createdAt")?.state).toBe("blocked");
    for (const expression of ["_utf16\\'[]\\'", "_utf8mb4\\'[]\\' + 1", "concat('a','b')", "_utf8mb4\\'x\\\\n\\'"]) expect(inspector.normalizeDefault(expression, type)).toBe(expression);
  });
});
