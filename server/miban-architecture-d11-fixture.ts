import { createRequire } from "node:module";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
/** Fictional SQLite SQL/rollback tests only. Records exact MySQL lock SQL; not a concurrency simulation. */
export class D11Fixture {
  sql: any;
  trace: Array<{ sql: string; values: any[]; inTransaction: boolean }> = [];
  lifecycle: string[] = [];
  inTransaction = false;
  failOn = "";
  failCommit = false;
  constructor() {
    this.sql = new DatabaseSync(":memory:");
    this.sql.exec(`
      CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT,name TEXT,username TEXT);
      CREATE TABLE miban_suppliers(id TEXT PRIMARY KEY,active INTEGER);
      CREATE TABLE miban_supplier_members(id TEXT PRIMARY KEY,supplier_id TEXT,user_id TEXT,active INTEGER,UNIQUE(supplier_id,user_id));
      CREATE TABLE miban_d11_member_capabilities(supplier_id TEXT,user_id TEXT,member_id TEXT,version TEXT,responsibility TEXT,job_title TEXT,capabilities_json TEXT,operator_id TEXT,updated_at_ms INTEGER,PRIMARY KEY(supplier_id,user_id));
      CREATE TABLE miban_d11_capability_requests(operator_id TEXT,request_id TEXT,supplier_id TEXT,input_hash TEXT,response_json TEXT,created_at_ms INTEGER,PRIMARY KEY(operator_id,request_id));
      CREATE TABLE miban_d11_capability_audits(id TEXT PRIMARY KEY,supplier_id TEXT,user_id TEXT,operator_id TEXT,request_id TEXT,event_type TEXT,before_json TEXT,after_json TEXT,note TEXT,created_at_ms INTEGER);
      INSERT INTO users(id,role,name,username) VALUES(2,'parent','虚构员工','fixture-employee'),(9,'super_admin','虚构管理员','fixture-admin');
      INSERT INTO miban_suppliers VALUES('3',1),('4',1);
      INSERT INTO miban_supplier_members VALUES('21','3','2',1);
    `);
  }
  async execute(sql: string, values: any[] = []) {
    this.trace.push({ sql, values, inTransaction: this.inTransaction });
    if (this.failOn && sql.includes(this.failOn)) throw new Error("fictional SQL injected late failure");
    let query = sql.replace(/ FOR (?:UPDATE|SHARE)/g, "").replace(/ AS CHAR/g, " AS TEXT");
    if (query.includes(" ON DUPLICATE KEY UPDATE ")) query = query.replace(" ON DUPLICATE KEY UPDATE ", " ON CONFLICT(supplier_id,user_id) DO UPDATE SET ").replace(/VALUES\((\w+)\)/g, "excluded.$1");
    const stmt = this.sql.prepare(query);
    // node:sqlite binds JS numbers as REAL; integer parameters must retain integer
    // affinity when compared to CHAR ID columns (2 must not become text '2.0').
    const bindings = values.map(v => typeof v === "number" && Number.isSafeInteger(v) ? BigInt(v) : v);
    if (/^SELECT /i.test(query)) return [stmt.all(...bindings), []];
    return [stmt.run(...bindings), []];
  }
  async beginTransaction() { this.lifecycle.push("BEGIN"); this.sql.exec("BEGIN"); this.inTransaction = true; }
  async commit() { this.lifecycle.push("COMMIT"); if (this.failCommit) throw new Error("fictional commit response unknown"); this.sql.exec("COMMIT"); this.inTransaction = false; }
  async rollback() { this.lifecycle.push("ROLLBACK"); this.sql.exec("ROLLBACK"); this.inTransaction = false; }
  release() { this.lifecycle.push("RELEASE"); }
  close() { this.sql.close(); }
  all(sql: string) { return this.sql.prepare(sql).all(); }
  run(sql: string) { this.sql.exec(sql); }
}
