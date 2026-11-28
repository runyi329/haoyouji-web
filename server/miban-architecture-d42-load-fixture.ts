import { Phase3HelperFixture, helperNow } from "./miban-platform-phase3-helper-fixture";
import { captureMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";

/** Synthetic SQLite only. MySQL locking SQL is recorded, not emulated. No sockets or files. */
export class D42LoadFixture extends Phase3HelperFixture {
  constructor() {
    super("10");
    this.sql.exec(`
      ALTER TABLE miban_suppliers ADD COLUMN name TEXT;
      ALTER TABLE miban_supplier_members ADD COLUMN id TEXT;
      UPDATE miban_supplier_members SET id='31' WHERE supplier_id='3' AND user_id=2;
      CREATE TABLE miban_d10_exit_plans(supplier_id TEXT,version INTEGER,plan_json TEXT,stopped_at_ms INTEGER,updated_at_ms INTEGER);
      CREATE TABLE miban_d11_member_capabilities(supplier_id TEXT,user_id TEXT,member_id TEXT,version TEXT,responsibility TEXT,job_title TEXT,capabilities_json TEXT,updated_at_ms INTEGER);
      ALTER TABLE miban_orders ADD COLUMN scheduledShipDate TEXT;
      ALTER TABLE miban_aftersale_item_cases ADD COLUMN active_order_id TEXT;
      CREATE TABLE miban_aftersale_cases(id TEXT,order_id TEXT,user_id INTEGER,supplier_id TEXT,status TEXT,refund_status TEXT);
      CREATE TABLE miban_aftersale_requests(id TEXT,order_id TEXT,status TEXT);
      CREATE TABLE miban_operation_refund_failures(order_id TEXT,failure_key TEXT,failure_code TEXT);
      CREATE TABLE miban_settlement_ledgers(order_id TEXT,supplier_id TEXT,snapshot_json TEXT);
      DELETE FROM miban_orders; DELETE FROM miban_order_sellers; DELETE FROM miban_supplier_order_scope;
      DELETE FROM miban_order_wallet_payments; DELETE FROM ai_wallet_asset_entries;
      CREATE INDEX d42_scope_supplier ON miban_supplier_order_scope(supplier_id,order_id);
    `);
    this.run("INSERT INTO miban_d11_member_capabilities VALUES('3','2','31','1','employee','虚构隔离财务岗',?,?)", [JSON.stringify({fulfillment:false,aftersale:false,editBasics:false,inventory:false,export:false,financeConfirm:true,fullAddress:false}), helperNow]);
  }
  /** Fresh fictional complete payment chain per order. No injected evidence reader or new guard. */
  async seedOrders(count: number) {
    if (!Number.isSafeInteger(count) || count < 0 || count > 501) throw new Error("D42 finite fixture: 0..501 orders only");
    await this.transaction(async () => {
      for (let i = 0; i < count; i++) {
        const id = String(1000 + i), entry = (BigInt("9007199254741993") + BigInt(i)).toString();
        this.run("INSERT INTO miban_orders(id,userId,orderNo,status,totalPrice,createdAt,updatedAt,ingredients,order_created_at_ms) VALUES(?,1,?,'shipped','9',?,?,?,?)", [id, `D42-FICTION-${id}`, "2026-11-28T00:00:00Z", "2026-11-28T00:00:00Z", JSON.stringify([{ kind: "limited_product", productKey: this.productKey, skuId: this.skuId, quantity: 3, lineTotalCny: "9", commissionEligible: false }]), helperNow]);
        this.run("INSERT INTO miban_order_sellers VALUES(?,?,?)", [id, "3", JSON.stringify({ source: "order_snapshot", status: "verified", supplierId: 3, legalName: "D42 FICTION ONLY" })]);
        this.run("INSERT INTO miban_supplier_order_scope VALUES(?,?,?)", [id, "3", "new_order"]);
        this.run("INSERT INTO miban_order_wallet_payments VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", [id, id, 1, "ETH", "0.000000000000000010", "9", "1", "2026-11-28T00:00:00Z", "0.000000000000000090", entry, 0, null]);
        this.run("INSERT INTO ai_wallet_asset_entries VALUES(?,?,?,?,?,?,?)", [entry, 1, "ETH", "-0.000000000000000010", "miban_payment", `miban_payment_${id}_ETH`, "2026-11-28T00:00:00Z"]);
        await captureMibanOrderFinancialEvidenceInTransaction(this, id, 1);
      }
    });
    this.trace.length = 0; this.lifecycle.length = 0;
  }
}
