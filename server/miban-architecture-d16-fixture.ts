import { MibanInventoryFakeDatabase, inventoryFixtureProduct, inventoryFixtureSupplier } from "./miban-inventory-fixture";
import { toProductBasicsSku } from "../shared/miban-product-basics";
/** Test-only fictional DB; security helpers are real, only SQL transport is isolated. */
export class D16FakeDatabase extends MibanInventoryFakeDatabase {
  evidence: Record<string, any> = {};
  d16Snapshot: any;
  // Legitimate current personal grant and source declarations for integrated guards; never production defaults.
  personalInventory = true;
  quotaApproved = true;
  async beginTransaction() { await super.beginTransaction(); this.d16Snapshot = structuredClone(this.evidence); }
  async rollback() { await super.rollback(); if (this.d16Snapshot) this.evidence = structuredClone(this.d16Snapshot); }
  async execute(raw: string, values: any[] = []): Promise<any> {
    const sql = raw.replace(/\s+/g, " ").trim();
    const key = `${values[0]}:${values[1]}:${values[2]}:${values[3]}`;
    const log = () => { this.calls.push({ sql, values, inTransaction: this.inTransaction }); if (this.failSql && sql.includes(this.failSql)) throw new Error("D16_FAKE_FAILURE"); if (this.missing && sql.includes(this.missing)) throw Object.assign(new Error("D16_FAKE_MISSING"), { code: "ER_NO_SUCH_TABLE" }); };
    if (sql.includes("FROM miban_product_basics WHERE")) {
      log();
      const patch = { skus: inventoryFixtureProduct.skus.map(sku => ({ ...toProductBasicsSku(sku), ...(this.quotaApproved ? { physicalQuota: { mode: "non_overlapping_allocation", allocationKey: `fixture-d16-${sku.id}`, sourceReference: "fictional independent channel quota", sourceConfirmed: true, sourceConfirmation: { actorId: "42", confirmedAtMs: 1799999990000 }, platformConfirmation: { actorId: "99", confirmedAtMs: 1799999991000, reference: "fictional independent verification" } } } : {}) })) };
      return [[{product_key:inventoryFixtureProduct.key,version:1,override_json:JSON.stringify(patch)}],[]];
    }
    if (sql.includes("FROM miban_d10_exit_plans")) { log(); return [[],[]]; }
    if (sql.includes("FROM miban_d11_member_capabilities")) { log(); return [[{version:"1",member_id:"1601",responsibility:"employee",job_title:"虚构盘点岗位",capabilities_json:JSON.stringify({fulfillment:false,aftersale:false,editBasics:false,inventory:this.personalInventory,export:false,financeConfirm:false,fullAddress:false}),updated_at_ms:1799999990000}],[]]; }
    if (sql.startsWith("SELECT CAST(id AS CHAR) AS memberId") || (sql.includes("FROM miban_supplier_members") && values.length===2)) { log(); return [String(values[0])===inventoryFixtureSupplier && Number(values[1])===this.roleId ? [{memberId:"1601",active:this.memberActive}] : [],[]]; }
    if (sql.includes("FROM miban_d16_stock_readiness")) { log(); return [this.evidence[key] ? [this.evidence[key]] : [], []]; }
    if (sql.startsWith("INSERT INTO miban_d16_stock_readiness")) { log(); this.evidence[key] = { version: values[4], count_json: values[5], permit_json: values[6] }; return [{ affectedRows: 1 }, []]; }
    if (sql.startsWith("UPDATE miban_d16_stock_readiness")) { log(); const row = this.evidence[key]; if (row) { row.count_json = null; row.version = (BigInt(row.version) + BigInt(1)).toString(); } return [{ affectedRows: row ? 1 : 0 }, []]; }
    if (sql.startsWith("UPDATE miban_limited_sku_state") && sql.includes("updated_by")) {
      log(); const names = sql.slice(sql.indexOf(" SET ") + 5, sql.indexOf(" WHERE ")).split(", ").map(v => v.split(" = ")[0]);
      const p = names.length; const s = this.stocks[`${values[p]}:${values[p + 1]}`];
      if (!s || s.stock_qty !== values[p + 2]) return [{ affectedRows: 0 }, []];
      names.forEach((name, i) => { s[name] = values[i]; }); return [{ affectedRows: 1 }, []];
    }
    return super.execute(raw, values);
  }
}
