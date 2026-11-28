import { beforeEach, describe, expect, it, vi } from "vitest";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { toProductBasicsSku } from "../shared/miban-product-basics";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { assertD19PhysicalQuotaSellable, type D19PhysicalQuota } from "../shared/miban-architecture-d19-physical-quota";
import { createProductBasicsDraft, copyProductBasicsSku, buildProductBasicsSaveInput } from "../client/src/pages/miban/productBasicsEditorState";

// Isolate ONLY the DB connection factory: default current-role reader, real permission
// SQL helpers, guard, save service and stock service are not mocked or bypassed.
const holder = vi.hoisted(() => ({ state: null as any }));
vi.mock("./db", () => ({ getDbConnection: vi.fn(async () => holder.state.connection()), getDbTransactionConnection: vi.fn(async () => holder.state.connection()) }));
const base = mibanLimitedProducts.find(product => product.key === "herbalife-protein-shake-portable")!;
const seriesKey = supplierProductPermissionIdentities().find(product => product.productKey === base.key)!.seriesKey;
const currentRoleSql = "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE";
const actor = { id: 7, role: "super_admin" };
const quota = (key: string): D19PhysicalQuota => ({ mode: "independent_packaging", allocationKey: key, sourceReference: "fictional independent allocation reference", sourceConfirmed: true });
const input = (review = true, n = 1) => ({ storefront: "miban-limited" as const, productKey: base.key, version: 0, requestId: `d1900000-0000-4000-8000-${String(n).padStart(12, "0")}`, patch: { skus: base.skus.map((sku, index) => ({ ...toProductBasicsSku(sku), physicalQuota: quota(`d19-${index}`) })) }, ...(review ? { physicalQuotaReviews: base.skus.map(sku => ({ skuId: sku.id, reference: "fictional actual platform check" })) } : {}) });
type Trace = { connection: number; sql: string; values: any[]; inTransaction: boolean };
class State {
  users = new Map([[7, "super_admin"]]); basics: any[] = []; audits: any[] = []; requests: any[] = []; trace: Trace[] = [];
  stock = new Map(base.skus.map(sku => [sku.id, { stock_qty: 30, is_active: 1, commission_enabled: 0 }]));
  connections = 0; failSql = ""; memberActive = 1; supplierActive = 1;
  connection() { return new Connection(this, ++this.connections); }
}
class Connection {
  inTransaction = false; snapshot: any;
  constructor(readonly state: State, readonly id: number) {}
  async beginTransaction() { this.inTransaction = true; this.snapshot = structuredClone({ basics: this.state.basics, audits: this.state.audits, requests: this.state.requests, stock: this.state.stock }); }
  async rollback() { if (this.inTransaction) Object.assign(this.state, this.snapshot); this.inTransaction = false; }
  async commit() { this.inTransaction = false; }
  async release() {}
  async execute(sql: string, values: any[] = []): Promise<any> {
    this.state.trace.push({ connection: this.id, sql, values, inTransaction: this.inTransaction });
    if (this.state.failSql && sql.includes(this.state.failSql)) throw new Error("fictional durable SQL failure");
    if (sql.startsWith("CREATE TABLE")) { if (this.inTransaction) throw new Error("DDL in business transaction"); return [{ affectedRows: 0 }]; }
    if (sql === currentRoleSql) { if (!this.inTransaction) throw new Error("role read outside transaction"); return [this.state.users.has(values[0]) ? [{ id: values[0], role: this.state.users.get(values[0]) }] : []]; }
    if (sql.includes("FROM miban_supplier_series")) return [[{ seriesKey, supplierId: 3 }]];
    if (sql.includes("FROM miban_suppliers")) return [[{ id: 3, name: "fictional", active: this.state.supplierActive }]];
    if (sql.includes("FROM miban_supplier_members")) return [[{ supplierId: 3, userId: values[0], active: this.state.memberActive }]];
    if (sql.includes("FROM miban_supplier_product_permissions")) return [[{ can_edit_basics: 1, can_manage_listing: 1, scope_mode: "series", product_keys_json: "[]" }]];
    if (sql.includes("FROM miban_product_basics WHERE")) return [structuredClone(this.state.basics)];
    if (sql.includes("FROM miban_product_basics_requests")) return [structuredClone(this.state.requests.filter(row => row.operator_id === values[1] && row.request_id === values[2]))];
    if (sql.startsWith("INSERT INTO miban_product_basics (")) { this.state.basics.push({ storefront: values[0], product_key: values[1], version: values[2], override_json: values[3] }); return [{ affectedRows: 1 }]; }
    if (sql.startsWith("UPDATE miban_product_basics SET")) { const row = this.state.basics.find(row => row.product_key === values[4] && row.version === values[5]); if (!row) return [{ affectedRows: 0 }]; Object.assign(row, { version: values[0], override_json: values[1] }); return [{ affectedRows: 1 }]; }
    if (sql.startsWith("INSERT INTO miban_product_basics_audits")) { this.state.audits.push({ values }); return [{ affectedRows: 1 }]; }
    if (sql.startsWith("INSERT INTO miban_product_basics_requests")) { this.state.requests.push({ operator_id: values[1], request_id: values[2], product_key: values[3], input_hash: values[4], response_json: values[5] }); return [{ affectedRows: 1 }]; }
    if (sql.includes("FROM miban_limited_sku_state")) return [this.state.stock.has(values[1]) ? [structuredClone(this.state.stock.get(values[1]))] : []];
    if (sql.startsWith("UPDATE miban_limited_sku_state SET stock_qty = ?")) { const row = this.state.stock.get(values[2]); if (!row || row.stock_qty !== values[3]) return [{ affectedRows: 0 }]; row.stock_qty = values[0]; return [{ affectedRows: 1 }]; }
    throw new Error(`Unexpected D19 SQL: ${sql}`);
  }
}
beforeEach(() => { vi.resetModules(); holder.state = new State(); });
const state = () => holder.state as State;
const service = () => import("./miban-product-basics");

describe("D19 delivered patch, real guards and same-executor SQL fixture", () => {
  it("persists declaration/review/version/audit/UUID together and never duplicates stock", async () => {
    const result = await (await service()).saveMibanProductBasics(actor, input());
    assertD19PhysicalQuotaSellable(result.skus[0]);
    expect(result.skus[0].physicalQuota?.sourceConfirmation?.actorId).toBe("7");
    expect(typeof result.skus[0].physicalQuota?.platformConfirmation?.confirmedAtMs).toBe("number");
    const s = state(); expect(s.basics).toHaveLength(1); expect(s.audits).toHaveLength(1); expect(s.requests).toHaveLength(1);
    const writes = s.trace.filter(row => /^(INSERT|UPDATE)/.test(row.sql));
    expect(new Set(writes.map(row => row.connection)).size).toBe(1); expect(writes.every(row => row.inTransaction)).toBe(true);
    expect(writes.every(row => !row.sql.includes("sku_state"))).toBe(true);
    const work = writes[0].connection; const calls = s.trace.filter(row => row.connection === work);
    expect(calls[0].sql).toBe(currentRoleSql); expect(calls[1].sql).toContain("miban_product_basics");
    expect(s.trace.filter(row => row.sql.startsWith("CREATE")).every(row => !row.inTransaction)).toBe(true);
  });
  it("returns original stored receipt on same UUID, but reauthorizes before replay after demotion", async () => {
    const api = await service(); const raw = input(); const first = await api.saveMibanProductBasics(actor, raw);
    expect(await api.saveMibanProductBasics(actor, raw)).toEqual(first); expect(state().audits).toHaveLength(1);
    state().users.set(7, "parent");
    const offset = state().trace.length;
    await expect(api.saveMibanProductBasics(actor, raw)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state().trace.slice(offset).some(row => row.sql.includes("miban_product_basics_requests"))).toBe(false);
  });
  it.each(["member", "supplier"])("revoked %s cannot replay a source declaration with the same UUID", async revoked => {
    const api = await service(); state().users.set(7, "parent"); const raw = input(false);
    const first = await api.saveMibanProductBasics(actor, raw);
    expect(first.skus[0].physicalQuota?.sourceConfirmation?.actorId).toBe("7");
    if (revoked === "member") state().memberActive = 0; else state().supplierActive = 0;
    const offset = state().trace.length;
    await expect(api.saveMibanProductBasics(actor, raw)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state().trace.slice(offset).some(row => row.sql.includes("miban_product_basics_requests"))).toBe(false);
    expect(state().requests).toHaveLength(1);
  });
  it("review-reference changes cannot reuse UUID and supplier cannot forge review command", async () => {
    const api = await service(); const raw = input(); await api.saveMibanProductBasics(actor, raw);
    await expect(api.saveMibanProductBasics(actor, { ...raw, physicalQuotaReviews: raw.physicalQuotaReviews!.map(row => ({ ...row, reference: "different" })) })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    state().users.set(7, "parent");
    await expect(api.saveMibanProductBasics(actor, input(true, 2))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state().audits).toHaveLength(1);
  });
  it("audit failure rolls back business overlay and UUID together", async () => {
    state().failSql = "INSERT INTO miban_product_basics_audits";
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toThrow("durable SQL failure");
    expect(state().basics).toEqual([]); expect(state().audits).toEqual([]); expect(state().requests).toEqual([]);
  });
  it("unreviewed saved package cannot transact even if legacy stock row is active", async () => {
    await (await service()).saveMibanProductBasics(actor, input(false));
    const { reserveMibanLimitedSkuLinesInTransaction } = await import("./miban-inventory-safety");
    const db = state().connection(); await db.beginTransaction();
    await expect(reserveMibanLimitedSkuLinesInTransaction(db, [{ productKey: base.key, skuId: base.skus[0].id, quantity: 1 }])).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await db.rollback(); expect(state().stock.get(base.skus[0].id)?.stock_qty).toBe(30);
  });
  it("deducts ALL twelve monthly commitments in the SAME transaction, not just first month", async () => {
    await (await service()).saveMibanProductBasics(actor, input());
    const { reserveMibanLimitedSkuLinesInTransaction } = await import("./miban-inventory-safety");
    const db = state().connection(); await db.beginTransaction();
    for (let month = 0; month < 12; month++) await reserveMibanLimitedSkuLinesInTransaction(db, [{ productKey: base.key, skuId: base.skus[0].id, quantity: 2 }]);
    expect(state().stock.get(base.skus[0].id)?.stock_qty).toBe(6); await db.commit();
    const calls = state().trace.filter(row => row.connection === db.id);
    expect(calls.filter(row => row.sql.startsWith("UPDATE miban_limited_sku_state"))).toHaveLength(12);
    expect(calls.every(row => !/CREATE|BEGIN|COMMIT/i.test(row.sql))).toBe(true);
  });
  it("insufficient later annual period rolls back the full annual commitment", async () => {
    await (await service()).saveMibanProductBasics(actor, input()); state().stock.get(base.skus[0].id)!.stock_qty = 23;
    const { reserveMibanLimitedSkuLinesInTransaction } = await import("./miban-inventory-safety");
    const db = state().connection(); await db.beginTransaction();
    await expect((async () => { for (let month = 0; month < 12; month++) await reserveMibanLimitedSkuLinesInTransaction(db, [{ productKey: base.key, skuId: base.skus[0].id, quantity: 2 }]); })()).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await db.rollback(); expect(state().stock.get(base.skus[0].id)?.stock_qty).toBe(23);
  });
  it("public catalog strips internal staff/evidence; no read-side DDL", async () => {
    await (await service()).saveMibanProductBasics(actor, input()); const offset = state().trace.length;
    const result = await (await service()).getMibanProductBasicsCatalog("miban-limited", state().connection());
    expect(JSON.stringify(result)).not.toContain("fictional actual platform check");
    expect(JSON.stringify(result)).not.toContain("sourceConfirmation");
    expect(state().trace.slice(offset).every(row => row.sql.startsWith("SELECT"))).toBe(true);
  });
  it("editor roundtrips declaration/reviews but copying new package never copies verification", async () => {
    const saved = await (await service()).saveMibanProductBasics(actor, input());
    const draft = createProductBasicsDraft(saved); const copy = copyProductBasicsSku(draft.skus[0], "copied-new-sku");
    expect(copy.physicalQuota).toBeUndefined(); expect(copy.active).toBe(false);
    draft.physicalQuotaReviews = [{ skuId: draft.skus[0].id, reference: "new actual review" }];
    const command = buildProductBasicsSaveInput(saved, draft, "d1900000-0000-4000-8000-000000000099");
    expect(command.patch.skus?.[0].physicalQuota).toEqual(saved.skus[0].physicalQuota);
    expect(command.physicalQuotaReviews).toEqual(draft.physicalQuotaReviews);
  });
});
