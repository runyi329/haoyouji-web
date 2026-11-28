import { createRequire } from "node:module";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
/** Fictional relational SQLite fixture, not a replacement authorization guard or MySQL concurrency proof. */
export class D40Fixture {
  sql: any; inTransaction = false; trace: Array<{ sql: string; values: any[]; inTransaction: boolean }> = []; lifecycle: string[] = []; failOn = ""; failCommit = false;
  constructor() {
    this.sql = new DatabaseSync(":memory:");
    this.sql.exec(`
      CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);
      CREATE TABLE miban_suppliers(id TEXT PRIMARY KEY,active INTEGER);
      CREATE TABLE miban_d10_exit_plans(supplier_id TEXT,version INTEGER,plan_json TEXT,stopped_at_ms INTEGER,updated_at_ms INTEGER);
      CREATE TABLE miban_supplier_members(id TEXT PRIMARY KEY,supplier_id TEXT,user_id TEXT,active INTEGER,UNIQUE(supplier_id,user_id));
      CREATE TABLE miban_d11_member_capabilities(supplier_id TEXT,user_id TEXT,member_id TEXT,version TEXT,responsibility TEXT,job_title TEXT,capabilities_json TEXT,updated_at_ms INTEGER,PRIMARY KEY(supplier_id,user_id));
      CREATE TABLE miban_orders(id TEXT PRIMARY KEY,userId TEXT,orderNo TEXT,status TEXT,receiverName TEXT,receiverPhone TEXT,receiverAddress TEXT,confirmedAt INTEGER);
      CREATE TABLE miban_supplier_order_scope(order_id TEXT PRIMARY KEY,supplier_id TEXT);
      CREATE TABLE miban_d40_privacy_policies(supplier_id TEXT PRIMARY KEY,version TEXT,necessary_window_ms INTEGER,reason TEXT,operator_id INTEGER,updated_at_ms INTEGER);
      CREATE TABLE miban_d40_rights_tickets(id TEXT PRIMARY KEY,user_id TEXT,order_id TEXT,supplier_id TEXT,version TEXT,data_json TEXT,updated_at_ms INTEGER);
      CREATE TABLE miban_d40_privacy_requests(operator_id INTEGER,request_id TEXT,input_hash TEXT,response_json TEXT,created_at_ms INTEGER,PRIMARY KEY(operator_id,request_id));
      CREATE TABLE miban_d40_rights_events(id TEXT PRIMARY KEY,ticket_id TEXT,operator_id INTEGER,action TEXT,evidence_json TEXT,created_at_ms INTEGER);
      CREATE TABLE miban_d40_disclosure_logs(id TEXT PRIMARY KEY,operator_id INTEGER,supplier_id TEXT,order_id TEXT,access_kind TEXT,purpose TEXT,reason TEXT,created_at_ms INTEGER);
      INSERT INTO users VALUES(2,'parent'),(5,'parent'),(6,'parent'),(9,'super_admin');
      INSERT INTO miban_suppliers VALUES('3',1),('4',1);
      INSERT INTO miban_supplier_members VALUES('21','3','2',1);
      INSERT INTO miban_orders VALUES('100','5','FIXTURE-100','packing','虚构收货人','=PHONE-FIXTURE','虚构测试地址，不是真实收货资料',NULL),('101','6','FIXTURE-101','packing','其他虚构收货人','00000000000','其他虚构测试地址',NULL),('9007199254740993','5','FIXTURE-LONG','packing','虚构长编号','00000000000','仅隔离测试',NULL);
      INSERT INTO miban_supplier_order_scope VALUES('100','3'),('101','4'),('9007199254740993','3');
    `);
    this.sql.exec("ALTER TABLE miban_suppliers ADD COLUMN name TEXT DEFAULT '虚构隐私核对商家'");
    this.grant();
  }
  grant(overrides: Record<string, boolean> = {}) { const capabilities = { fulfillment: true, aftersale: true, fullAddress: true, export: true, inventory: false, editBasics: false, financeConfirm: false, ...overrides }; this.sql.prepare("INSERT OR REPLACE INTO miban_d11_member_capabilities VALUES('3','2','21','1','employee','虚构测试履约人员',?,1795858200000)").run(JSON.stringify(capabilities)); }
  async execute(sql: string, values: any[] = []) {
    this.trace.push({ sql, values, inTransaction: this.inTransaction }); if (this.failOn && sql.includes(this.failOn)) throw new Error("D40 fictional SQL failure");
    let query = sql.replace(/ FOR (UPDATE|SHARE)/g, "").replace(/ AS CHAR/g, " AS TEXT").replace(/UNIX_TIMESTAMP\(confirmedAt\)\*1000/g, "confirmedAt");
    if (query.includes(" ON DUPLICATE KEY UPDATE ")) query = query.replace(" ON DUPLICATE KEY UPDATE ", " ON CONFLICT(supplier_id) DO UPDATE SET ").replace(/VALUES\((\w+)\)/g, "excluded.$1");
    if (/^CREATE TABLE IF NOT EXISTS/.test(query)) return [{ affectedRows: 0 }, []];
    const bindings = values.map(v => typeof v === "number" && Number.isSafeInteger(v) ? BigInt(v) : v);
    const stmt = this.sql.prepare(query);
    return /^SELECT /.test(query) ? [stmt.all(...bindings), []] : [stmt.run(...bindings), []];
  }
  async beginTransaction() { this.sql.exec("BEGIN"); this.inTransaction = true; this.lifecycle.push("BEGIN"); }
  async commit() { this.lifecycle.push("COMMIT"); if (this.failCommit) throw new Error("D40 fictional commit unknown"); this.sql.exec("COMMIT"); this.inTransaction = false; }
  async rollback() { this.sql.exec("ROLLBACK"); this.inTransaction = false; this.lifecycle.push("ROLLBACK"); }
  release() { this.lifecycle.push("RELEASE"); }
  all(sql: string) { return this.sql.prepare(sql).all(); }
  run(sql: string) { this.sql.exec(sql); }
  close() { this.sql.close(); }
}
