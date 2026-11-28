import { MibanInventoryFakeDatabase, inventoryFixtureProduct, inventoryFixtureSupplier } from "./miban-inventory-fixture";
/** SQL-only fictional adapter: real tRPC identity, current-role and inventory access code execute. */
export class D18Database extends MibanInventoryFakeDatabase {
  responsibility: any = null; watch: any[] = []; events: any[] = []; extraSnapshot: any;
  ownerActive = 1;
  systemLease: null | {token:string;lease_until_ms:number} = null;
  // Explicit fictional integration grant, independent from inventory-wide scope.
  personalInventory = true;
  exitPlan: any = null;
  override async beginTransaction() { await super.beginTransaction(); this.extraSnapshot = structuredClone({ responsibility: this.responsibility, watch: this.watch, events: this.events }); }
  override async rollback() { await super.rollback(); if (this.extraSnapshot) Object.assign(this, this.extraSnapshot); }
  override async execute(raw: string, v: any[] = []): Promise<any> {
    const sql = raw.replace(/\s+/g, " ").trim();
    if (sql.includes("FROM miban_d10_exit_plans") || sql.includes("FROM miban_d11_member_capabilities") || sql.startsWith("SELECT CAST(id AS CHAR) AS memberId") || (sql.includes("FROM miban_supplier_members") && v.length === 2)) {
      this.calls.push({sql, values:v, inTransaction:this.inTransaction});
      if (this.failSql && sql.includes(this.failSql)) throw new Error("D18_SQL_FAILURE");
      if (this.missing && sql.includes(this.missing)) throw Object.assign(new Error("D18_MISSING"),{code:"ER_NO_SUCH_TABLE"});
      if (sql.includes("FROM miban_d10_exit_plans")) return [this.exitPlan ? [this.exitPlan] : [], []];
      if (sql.includes("FROM miban_d11_member_capabilities")) return [[{version:"1",member_id:"1801",responsibility:"employee",job_title:"虚构库存责任岗",capabilities_json:JSON.stringify({fulfillment:false,aftersale:false,editBasics:false,inventory:this.personalInventory,export:false,financeConfirm:false,fullAddress:false}),updated_at_ms:1795858200000}],[]];
      return [String(v[0])===inventoryFixtureSupplier && Number(v[1])===this.roleId ? [{memberId:"1801",user_id:String(this.roleId),active:this.memberActive&&this.ownerActive}] : [],[]];
    }
    if (sql.includes("FROM miban_d34_lease")) { this.calls.push({sql,values:v,inTransaction:this.inTransaction}); return [this.systemLease ? [this.systemLease] : [],[]]; }
    const custom = /miban_d18_|SELECT CAST\(user_id AS CHAR\)|SELECT CAST\(id AS CHAR\) AS id FROM miban_suppliers|LEFT\(event_type,4\)/.test(sql);
    if (!custom) return super.execute(raw, v);
    this.calls.push({ sql, values: v, inTransaction: this.inTransaction });
    if (this.failSql && sql.includes(this.failSql)) throw new Error("D18_SQL_FAILURE");
    if (this.missing && sql.includes(this.missing)) throw Object.assign(new Error("D18_MISSING"), { code: "ER_NO_SUCH_TABLE" });
    const result = (r: any) => [r, []];
    if (sql.startsWith("CREATE TABLE")) { if (this.inTransaction) throw new Error("DDL_IN_TRANSACTION"); return result({ affectedRows: 0 }); }
    if (sql.startsWith("SELECT CAST(user_id AS CHAR)")) return result(v[0] === inventoryFixtureSupplier && v[1] === String(this.roleId) ? [{ user_id: v[1], active: this.ownerActive }] : []);
    if (sql.startsWith("SELECT CAST(id AS CHAR) AS id FROM miban_suppliers")) return result([{ id: inventoryFixtureSupplier }]);
    if (sql.includes("FROM miban_d18_responsibility")) return result(this.responsibility ? [this.responsibility] : []);
    if (sql.startsWith("INSERT INTO miban_d18_responsibility")) { this.responsibility = { owner_id: v[1], review_hours: v[2], version: v[3], last_reviewed_at_ms: this.responsibility?.last_reviewed_at_ms ?? null }; return result({ affectedRows: 1 }); }
    if (sql.startsWith("UPDATE miban_d18_responsibility")) { if (this.responsibility) this.responsibility.last_reviewed_at_ms = v[0]; return result({ affectedRows: this.responsibility ? 1 : 0 }); }
    if (sql.includes("FROM miban_d18_watch")) return result(this.watch.filter(w => w.supplier_id === v[0] && w.product_key === v[1] && w.sku_id === v[2]));
    if (sql.startsWith("INSERT INTO miban_d18_watch")) { const old = this.watch.findIndex(w => w.supplier_id === v[0] && w.product_key === v[1] && w.sku_id === v[2]); const w = { supplier_id: v[0], product_key: v[1], sku_id: v[2], source_hash: v[3], state: v[4], state_since_ms: v[5], observed_at_ms: v[6], evidence_json: v[7] }; if (old < 0) this.watch.push(w); else this.watch[old] = w; return result({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_d18_events")) {
      let events = this.events;
      if (sql.includes("WHERE event_key=?")) events = events.filter(e => e.event_key === v[0] && (v.length === 1 || e.supplier_id === v[1] && e.product_key === v[2] && e.sku_id === v[3]));
      else events = events.filter(e => e.supplier_id === v[0] && e.product_key === v[1] && e.sku_id === v[2] && (sql.includes("AND source_hash=?") ? e.source_hash === v[3] : e.status === "open"));
      return result(sql.includes("LIMIT 1") ? events.slice().reverse().slice(0, 1) : events);
    }
    if (sql.startsWith("INSERT INTO miban_d18_events")) { if (this.events.some(e => e.event_key === v[0])) throw new Error("D18_DUPLICATE_EVENT"); this.events.push({ event_key: v[0], supplier_id: v[1], product_key: v[2], sku_id: v[3], source_hash: v[4], kind: v[5], status: v[6], version: "1", assignee_id: v[7], last_viewed_at_ms: null, last_handled_at_ms: null, created_at_ms: v[8], updated_at_ms: v[9], evidence_json: v[10] }); return result({ affectedRows: 1 }); }
    if (sql.startsWith("UPDATE miban_d18_events SET status=?")) { const e = this.events.find(e => e.event_key === v[2]); if (!e) throw new Error("D18_MISSING_EVENT"); e.status = v[0]; e.version = (BigInt(e.version) + BigInt(1)).toString(); e.updated_at_ms = v[1]; return result({ affectedRows: 1 }); }
    if (sql.startsWith("UPDATE miban_d18_events SET version=?")) { const e = this.events.find(e => e.event_key === v[5]); if (!e) throw new Error("D18_MISSING_EVENT"); Object.assign(e, { version: v[0], assignee_id: v[1], last_viewed_at_ms: v[2], last_handled_at_ms: v[3], updated_at_ms: v[4] }); return result({ affectedRows: 1 }); }
    if (sql.includes("LEFT(event_type,4)")) return result(this.audits.filter(a => a.supplier_id === v[0] && a.event_type.startsWith("d18_") && (a.product_key === null || v.includes(a.product_key))).slice().reverse().slice(0, 30));
    throw new Error(`D18_UNHANDLED_SQL:${sql}`);
  }
  setStock(quantity: number | null, version: string, threshold: number | null = 8, ruleVersion = "1") {
    const sku = inventoryFixtureProduct.skus[0].id, key = `${inventoryFixtureProduct.key}:${sku}`;
    this.stocks[key].stock_qty = quantity; this.versions[key] = version;
    this.rules[key] = { threshold_qty: threshold, version: ruleVersion };
  }
}
