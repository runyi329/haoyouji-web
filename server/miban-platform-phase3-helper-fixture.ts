import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { captureMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";
import { inventoryFixtureProduct, inventoryFixtureSeries } from "./miban-inventory-fixture";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
export const helperProduct = inventoryFixtureProduct;
export const helperSeries = inventoryFixtureSeries;
export const helperNow = 1795824000000;
export const helperUuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const helperHash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
/** Fictional, in-memory SQL only. No connector, socket, file DB or production service.
 * MySQL lock syntax is recorded before SQLite syntax translation; this is not a
 * lock/concurrency simulation and does not claim actual MySQL verification.
 */
export class Phase3HelperFixture {
  sql: any;
  orderId: string;
  caseId = "20";
  productKey = helperProduct.key;
  skuId = helperProduct.skus[0].id;
  lineKey = `0000:${this.productKey}:${this.skuId}`;
  trace: Array<{ sql: string; values: any[]; executor: Phase3HelperFixture; inTransaction: boolean }> = [];
  lifecycle: string[] = [];
  inTransaction = false;
  failSource = "";
  failCode = "ER_TEST_FAILURE";
  tamperDurable = false;
  casFailure = false;
  constructor(orderId = "10") {
    this.orderId = orderId;
    this.sql = new DatabaseSync(":memory:");
    this.sql.function("UNIX_TIMESTAMP", (v: string) => Date.parse(v) / 1000);
    this.sql.exec(`
      CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);
      CREATE TABLE miban_orders(id TEXT PRIMARY KEY,userId INTEGER,orderNo TEXT,status TEXT,trackingNo TEXT,trackingCompany TEXT,totalPrice TEXT,createdAt TEXT,updatedAt TEXT,ingredients TEXT,order_created_at_ms INTEGER);
      CREATE TABLE miban_order_sellers(order_id TEXT PRIMARY KEY,supplier_id TEXT,seller_json TEXT);
      CREATE TABLE miban_supplier_order_scope(order_id TEXT PRIMARY KEY,supplier_id TEXT,source TEXT);
      CREATE TABLE miban_order_wallet_payments(id TEXT,order_id TEXT,user_id INTEGER,asset_code TEXT,amount TEXT,price_cny TEXT,price_usdt TEXT,quoted_at TEXT,cny_value TEXT,payment_entry_id TEXT,refunded INTEGER,refund_entry_id TEXT);
      CREATE TABLE ai_wallet_asset_entries(id TEXT PRIMARY KEY,user_id INTEGER,asset_code TEXT,amount TEXT,event_type TEXT,request_id TEXT,created_at TEXT);
      CREATE TABLE af_manual_balances(id TEXT PRIMARY KEY,user_id INTEGER,amount TEXT,note TEXT,created_at TEXT);
      CREATE TABLE miban_order_financial_evidence(order_id TEXT PRIMARY KEY,source_hash TEXT,snapshot_json TEXT,actor_id INTEGER,created_at_ms INTEGER);
      CREATE TABLE miban_aftersale_item_refund_executions(execution_id TEXT,asset_code TEXT,case_id TEXT,order_id TEXT,user_id INTEGER,amount TEXT,payment_entry_id TEXT,refund_entry_id TEXT,items_json TEXT,actor_id INTEGER,created_at_ms INTEGER,PRIMARY KEY(execution_id,asset_code));
      CREATE TABLE miban_aftersale_item_cases(id TEXT PRIMARY KEY,order_id TEXT,user_id INTEGER,supplier_id TEXT,kind TEXT,status TEXT,version INTEGER,escalated INTEGER,data_json TEXT,created_at_ms INTEGER,updated_at_ms INTEGER);
      CREATE TABLE miban_suppliers(id TEXT PRIMARY KEY,active INTEGER);
      CREATE TABLE miban_supplier_members(supplier_id TEXT,user_id INTEGER,active INTEGER);
      CREATE TABLE miban_supplier_series(supplier_id TEXT,series_key TEXT);
      CREATE TABLE miban_limited_stock_movements(id INTEGER PRIMARY KEY AUTOINCREMENT,event_type TEXT,order_id TEXT,product_key TEXT,sku_id TEXT,delta_qty INTEGER,stock_before INTEGER,stock_after INTEGER,operator_user_id INTEGER,note TEXT);
      CREATE TABLE miban_limited_sku_state(product_key TEXT,sku_id TEXT,stock_qty INTEGER,is_active INTEGER,PRIMARY KEY(product_key,sku_id));
      CREATE TABLE miban_inventory_versions(product_key TEXT,sku_id TEXT,version TEXT,PRIMARY KEY(product_key,sku_id));
      CREATE TABLE miban_inventory_aftersale_movements(case_id TEXT,execution_id TEXT,order_id TEXT,supplier_id TEXT,product_key TEXT,sku_id TEXT,direction TEXT,quantity INTEGER,input_hash TEXT,evidence_hash TEXT,response_json TEXT,PRIMARY KEY(execution_id,product_key,sku_id,direction));
      CREATE TABLE miban_inventory_audits(id INTEGER PRIMARY KEY AUTOINCREMENT,supplier_id TEXT,product_key TEXT,sku_id TEXT,event_type TEXT,operator_id INTEGER,request_id TEXT,before_json TEXT,after_json TEXT,note TEXT,observed_at_ms INTEGER);
      CREATE TABLE miban_inventory_rules(supplier_id TEXT,product_key TEXT,sku_id TEXT,threshold_qty INTEGER);
      CREATE TABLE miban_product_basics(storefront TEXT,product_key TEXT,version INTEGER,override_json TEXT);
      INSERT INTO users VALUES(1,'parent'),(2,'parent'),(9,'super_admin');
      INSERT INTO miban_suppliers VALUES('3',1);
      INSERT INTO miban_supplier_members VALUES('3',2,1);
    `);
    this.run("INSERT INTO miban_orders VALUES(?,?,?,?,?,?,?,?,?,?,?)", [orderId, 1, `MB${orderId}`, "shipped", "OLDTRACK", "fixture-carrier", "9", "2026-11-28T00:00:00Z", "2026-11-28T00:00:00Z", JSON.stringify([{ kind: "limited_product", productKey: this.productKey, skuId: this.skuId, quantity: 3, lineTotalCny: "9", commissionEligible: false }]), helperNow]);
    this.run("INSERT INTO miban_order_sellers VALUES(?,?,?)", [orderId, "3", JSON.stringify({ source: "order_snapshot", status: "verified", supplierId: 3, legalName: "fiction-only supplier" })]);
    this.run("INSERT INTO miban_supplier_order_scope VALUES(?,?,?)", [orderId, "3", "new_order"]);
    this.run("INSERT INTO miban_order_wallet_payments VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", ["1", orderId, 1, "ETH", "0.000000000000000010", "9", "1", "2026-11-28T00:00:00Z", "0.000000000000000090", "9007199254741993", 0, null]);
    this.run("INSERT INTO ai_wallet_asset_entries VALUES(?,?,?,?,?,?,?)", ["9007199254741993", 1, "ETH", "-0.000000000000000010", "miban_payment", `miban_payment_${orderId}_ETH`, "2026-11-28T00:00:00Z"]);
    this.addSku(this.productKey, this.skuId, 5, 3);
    this.run("INSERT INTO miban_supplier_series VALUES(?,?)", ["3", helperSeries]);
  }
  run(sql: string, values: any[] = []) { return this.sql.prepare(sql).run(...values); }
  all(sql: string, values: any[] = []) {
    const statement = this.sql.prepare(sql); statement.setReadBigInts(true);
    return statement.all(...values).map((row: any) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k,
      typeof v === "bigint" ? v <= BigInt(Number.MAX_SAFE_INTEGER) && v >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(v) : v.toString() : v])));
  }
  close() { this.sql.close(); }
  async beginTransaction() { this.lifecycle.push("BEGIN"); this.sql.exec("BEGIN"); this.inTransaction = true; }
  async commit() { this.lifecycle.push("COMMIT"); this.sql.exec("COMMIT"); this.inTransaction = false; }
  async rollback() { this.lifecycle.push("ROLLBACK"); this.sql.exec("ROLLBACK"); this.inTransaction = false; }
  release() { this.lifecycle.push("RELEASE"); }
  async execute(raw: string, values: any[] = []): Promise<any> {
    const sql = raw.replace(/\s+/g, " ").trim();
    this.trace.push({ sql, values: [...values], executor: this, inTransaction: this.inTransaction });
    if (!/^(SELECT|INSERT|UPDATE)\s/.test(sql) || /;|\b(?:OUTFILE|GET_LOCK|SLEEP)\b/i.test(sql)) throw new Error(`UNHANDLED_HELPER_SQL:${sql}`);
    if (this.failSource && sql.includes(this.failSource)) throw Object.assign(new Error("fiction-only SQL failure"), { code: this.failCode });
    if (this.casFailure && sql.startsWith("UPDATE miban_limited_sku_state")) return [{ affectedRows: 0 }, []];
    const translated = sql.replace(/\s+FOR (?:SHARE|UPDATE)\b/g, "").replace(/AS CHAR/g, "AS TEXT").replace(/^INSERT IGNORE INTO /, "INSERT OR IGNORE INTO ");
    // node:sqlite binds JS numbers as REAL; bind safe integers as INTEGER so a
    // MySQL-style numeric orderId matches a durable decimal TEXT ID exactly.
    const bindings = values.map(v => typeof v === "number" && Number.isSafeInteger(v) ? BigInt(v) : v);
    try {
      if (sql.startsWith("SELECT")) {
        const found = this.all(translated, bindings);
        if (this.tamperDurable && sql.startsWith("SELECT case_id,execution_id")) return [found.map((r: any) => ({ ...r, evidence_hash: "f".repeat(64) })), []];
        return [found, []];
      }
      if (!this.inTransaction) throw new Error("HELPER_WRITE_OUTSIDE_BORROWED_TRANSACTION");
      const r = this.run(translated, bindings);
      return [{ affectedRows: Number(r.changes), insertId: String(r.lastInsertRowid) }, []];
    } catch (e: any) { if (/no such table/.test(e.message)) e.code = "ER_NO_SUCH_TABLE"; throw e; }
  }
  async transaction<T>(work: () => Promise<T>): Promise<T> { await this.beginTransaction(); try { const r = await work(); await this.commit(); return r; } catch (e) { await this.rollback(); throw e; } }
  capture() { return this.transaction(() => captureMibanOrderFinancialEvidenceInTransaction(this, this.orderId, 1)); }
  addSku(productKey: string, skuId: string, stock: number, deduction: number) {
    this.run("INSERT INTO miban_limited_sku_state VALUES(?,?,?,1)", [productKey, skuId, stock]);
    this.run("INSERT INTO miban_limited_stock_movements (event_type,order_id,product_key,sku_id,delta_qty,stock_before,stock_after,operator_user_id,note) VALUES('order_deduct',?,?,?,?,?,?,1,'fiction-only actual deduction')", [this.orderId, productKey, skuId, -deduction, stock + deduction, stock]);
  }
  setCase(change: any = {}, dataChange: any = {}) {
    const kind = change.kind ?? "return_refund";
    const data = { kind, items: [{ lineKey: this.lineKey, quantity: 3 }], returnTracking: { company: "fixture-carrier", number: "RETURNTRACK" }, returnAddress: "fiction-only address", ...dataChange };
    this.run("INSERT OR REPLACE INTO miban_aftersale_item_cases VALUES(?,?,?,?,?,?,?,?,?,?,?)", [change.id ?? this.caseId, this.orderId, change.user_id ?? 1, change.supplier_id ?? "3", kind, change.status ?? "returning", change.version ?? 4, change.escalated ?? 0, JSON.stringify(data), change.created_at_ms ?? helperNow, helperNow + 1]);
    return data;
  }
  context(change: any = {}) {
    const acceptance = [{ lineKey: this.lineKey, receivedQuantity: 3, acceptedQuantity: 3, saleableQuantity: 2 }];
    const context = { caseId: this.caseId, executionId: helperUuid(1), orderId: this.orderId, supplierId: 3, productKey: this.productKey, skuId: this.skuId, quantity: 2, direction: "return", evidence: "fiction-only complete receipt", actorId: 2, requestId: helperUuid(1), caseVersion: 4, acceptance, maximumQuantity: 999999, verified: true, ...change };
    context.evidenceHash = change.evidenceHash ?? helperHash(context.direction === "replacement" ? { caseId: context.caseId, version: context.caseVersion, action: "ship", items: JSON.parse(this.all("SELECT data_json FROM miban_aftersale_item_cases WHERE id=?", [context.caseId])[0].data_json).items, tracking: context.tracking, evidence: context.evidence } : { caseId: context.caseId, version: context.caseVersion, action: "accept", acceptance: context.acceptance, evidence: context.evidence });
    return context;
  }
  addRefund({ quantity = 3, start = 0, amount = "0.000000000000000010", executionId = helperUuid(8), caseId = this.caseId, entryId = "9007199254742993", withEntry = true }: any = {}) {
    this.run("INSERT INTO miban_aftersale_item_refund_executions VALUES(?,?,?,?,?,?,?,?,?,?,?)", [executionId, "ETH", caseId, this.orderId, 1, amount, "9007199254741993", entryId, JSON.stringify([{ lineKey: this.lineKey, quantity, start }]), 2, helperNow + 2]);
    if (withEntry) this.run("INSERT INTO ai_wallet_asset_entries VALUES(?,?,?,?,?,?,?)", [entryId, 1, "ETH", amount, "miban_refund", `miban_item_refund_${executionId}_ETH`, "2026-11-28T00:00:02Z"]);
    return executionId;
  }
}
