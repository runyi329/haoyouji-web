import { beforeEach, describe, expect, it, vi } from "vitest";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { resolveMibanProductBasics, toProductBasicsAdminRecord, toProductBasicsSku, validateMibanProductBasicsPatch } from "../shared/miban-product-basics";
import { assertD15PhysicalSkuIdentity, assertD15DirectInformation, d15SubmitSchema, d15ChangesPatch } from "../shared/miban-architecture-d15";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { MIBAN_PRODUCT_BASICS_DDL } from "./miban-product-basics-schema";
import { d08ParseDdl } from "./miban-architecture-d08-inspector";
const holder = vi.hoisted(() => ({ state: null as any }));
vi.mock("./db", () => ({ getDbConnection: async () => holder.state.connection(false), getDbTransactionConnection: async () => holder.state.connection(true) }));
const base = mibanLimitedProducts.find(p => p.key === "herbalife-protein-shake-portable")!;
const seriesKey = supplierProductPermissionIdentities().find(p => p.productKey === base.key)!.seriesKey;
const admin = { id: 7, role: "parent" }; const merchant = { id: 9, role: "super_admin" };
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const scope = { storefront: "miban-limited" as const, productKey: base.key };
const submitInput = (n = 1) => ({ ...scope, expectedVersion: 0, requestId: uuid(n), changes: [{ key: "standard", operation: "set", value: "待核对新标准" }], note: "商家按包装标签申请更正" });
const reviewInput = (decision: "approve" | "reject" = "approve", n = 2) => ({ ...scope, proposalId: uuid(1), requestId: uuid(n), decision, note: "平台人工核对标签和资料差异" });
const basicsTables = MIBAN_PRODUCT_BASICS_DDL.map(ddl => d08ParseDdl(ddl, "server/miban-product-basics-schema.ts"));
class State {
  users = new Map([[7, "super_admin"], [8, "super_admin"], [9, "parent"]]);
  series = [{ seriesKey, supplierId: "3" }]; suppliers = [{ id: "3", active: 1 }]; members = [{ id: "39", supplierId: "3", userId: 9, active: 1 }];
  grants = { can_edit_basics: 1, can_manage_listing: 1, scope_mode: "series", product_keys_json: "[]" };
  // Fictional persisted D11 job: only the existing merchant's product-edit role.
  capabilities = [{ supplier_id: "3", user_id: "9", member_id: "39", version: "1", responsibility: "employee", job_title: "商品资料编辑", capabilities_json: JSON.stringify({ fulfillment: false, aftersale: false, editBasics: true, inventory: false, export: false, financeConfirm: false, fullAddress: false }), updated_at_ms: 1795860000000 }];
  exitPlans: { supplier_id: string; version: string; plan_json: string; stopped_at_ms: number | null; updated_at_ms: number }[] = [];
  basics: any[] = []; basicsRequests: any[] = []; audits: any[] = []; proposals: any[] = []; requests: any[] = []; checks: any[] = [];
  stock: any = { stock_qty: 5, is_active: 0 }; stockVersion = "2";
  events: { id: number; sql: string; tx: boolean; values: any[] }[] = []; count = 0; fail = ""; afterPreflight?: () => void;
  connection(transaction: boolean) { const s = this; const id = ++s.count; let tx = false; let snapshot: any;
    return {
      async beginTransaction() { tx = true; snapshot = structuredClone({ basics: s.basics, basicsRequests: s.basicsRequests, audits: s.audits, proposals: s.proposals, requests: s.requests, checks: s.checks }); },
      async commit() { tx = false; },
      async rollback() { Object.assign(s, snapshot); tx = false; if (s.afterPreflight) { const fn = s.afterPreflight; s.afterPreflight = undefined; fn(); } },
      async release() {},
      async execute(sql: string, values: any[] = []): Promise<any> {
        s.events.push({ id, sql, tx, values }); if (s.fail && sql.includes(s.fail)) throw new Error("fixture SQL failure");
        if (sql.startsWith("CREATE TABLE")) { if (tx || transaction) throw new Error("DDL in transaction"); return [{ affectedRows: 0 }]; }
        // Only the real product-basics tables are declared ready; unrelated tables are absent.
        if (sql.includes("FROM information_schema.COLUMNS")) return [basicsTables.flatMap(t => t.columns.map(c => ({ TABLE_NAME: t.name, COLUMN_NAME: c.name, COLUMN_TYPE: c.type, IS_NULLABLE: c.nullable ? "YES" : "NO", COLUMN_DEFAULT: c.defaultValue, EXTRA: [c.auto ? "auto_increment" : "", c.update ? `on update ${c.update}` : ""].filter(Boolean).join(" "), COLLATION_NAME: c.collation })))];
        if (sql.includes("FROM information_schema.STATISTICS")) return [basicsTables.flatMap(t => t.indexes.flatMap(ix => ix.columns.map((column, i) => ({ TABLE_NAME: t.name, INDEX_NAME: ix.name, COLUMN_NAME: column, SEQ_IN_INDEX: i + 1, NON_UNIQUE: ix.unique ? 0 : 1, SUB_PART: null, INDEX_TYPE: "BTREE", IS_VISIBLE: "YES" }))))];
        if (sql.includes("FROM information_schema.TABLES")) return [basicsTables.map(t => ({ TABLE_NAME: t.name, ENGINE: t.engine }))];
        if (sql.startsWith("SELECT CURRENT_USER()")) return [[{ identity: "d15_fictional_fixture@localhost", session_timezone: "+00:00", global_timezone: "+00:00", system_timezone: "UTC" }]];
        if (sql.includes("FROM users")) { if (!tx) throw new Error("role without owned transaction"); return [s.users.has(values[0]) ? [{ id: values[0], role: s.users.get(values[0]) }] : []]; }
        if (sql.includes("FROM miban_supplier_series")) return [s.series.map(r => ({ ...r, supplierId: sql.includes("CAST(") ? r.supplierId : Number(r.supplierId) }))];
        if (sql.includes("FROM miban_suppliers")) return [s.suppliers.filter(r => !sql.includes("WHERE id=?") || r.id === String(values[0])).map(r => ({ ...r, id: sql.includes("CAST(") ? r.id : Number(r.id) }))];
        if (sql.includes("FROM miban_supplier_members")) return [s.members.filter(r => sql.includes("WHERE supplier_id=? AND user_id=?") ? r.supplierId === String(values[0]) && r.userId === Number(values[1]) : r.userId === Number(values[0])).map(r => ({ ...r, memberId: r.id, supplierId: sql.includes("CAST(") ? r.supplierId : Number(r.supplierId) }))];
        if (sql.includes("FROM miban_d10_exit_plans")) return [structuredClone(s.exitPlans.filter(r => r.supplier_id === String(values[0])))];
        if (sql.includes("FROM miban_d11_member_capabilities")) return [structuredClone(s.capabilities.filter(r => r.supplier_id === String(values[0]) && r.user_id === String(values[1])))];
        if (sql.includes("FROM miban_supplier_product_permissions")) return [[s.grants]];
        if (sql.includes("FROM miban_product_basics WHERE")) return [structuredClone(s.basics)];
        if (sql.includes("FROM miban_product_basics_requests")) return [s.basicsRequests.filter(r => r.operator_id === values[1] && r.request_id === values[2])];
        if (sql.startsWith("INSERT INTO miban_product_basics (")) { s.basics.push({ storefront: values[0], product_key: values[1], version: values[2], override_json: values[3], operator_id: values[4] }); return [{ affectedRows: 1 }]; }
        if (sql.startsWith("UPDATE miban_product_basics SET")) { const r = s.basics.find(r => r.product_key === values[4] && r.version === values[5]); if (!r) return [{ affectedRows: 0 }]; Object.assign(r, { version: values[0], override_json: values[1], operator_id: values[2] }); return [{ affectedRows: 1 }]; }
        if (sql.startsWith("INSERT INTO miban_product_basics_audits")) { s.audits.push(values); return [{ affectedRows: 1 }]; }
        if (sql.startsWith("INSERT INTO miban_product_basics_requests")) { s.basicsRequests.push({ operator_id: values[1], request_id: values[2], product_key: values[3], input_hash: values[4], response_json: values[5] }); return [{ affectedRows: 1 }]; }
        if (sql.includes("FROM miban_d15_requests")) return [s.requests.filter(r => r.operator_id === values[1] && r.request_id === values[2])];
        if (sql.startsWith("INSERT INTO miban_d15_requests")) { s.requests.push({ operator_id: values[1], request_id: values[2], product_key: values[3], input_hash: values[4], response_json: values[5], supplier_id: values[7] }); return [{ affectedRows: 1 }]; }
        if (sql.startsWith("INSERT INTO miban_d15_proposals")) { s.proposals.push({ id: values[0], storefront: values[1], product_key: values[2], supplier_id: values[3], proposer_id: values[4], expected_version: values[5], changes_json: values[6], before_json: values[7], status: values[8], note: values[9], created_at_ms: values[10], reviewer_id: null, reviewed_at_ms: null, review_note: null, published_version: null }); return [{ affectedRows: 1 }]; }
        if (sql.includes("FROM miban_d15_proposals")) return [structuredClone(s.proposals.filter(r => r.product_key === values[1] && (sql.includes("AND id=?") ? r.id === values[2] : r.supplier_id === values[2])))];
        if (sql.startsWith("UPDATE miban_d15_proposals")) { const r = s.proposals.find(r => r.id === values[5] && r.status === "pending"); if (!r) return [{ affectedRows: 0 }]; Object.assign(r, { status: values[0], reviewer_id: values[1], reviewed_at_ms: values[2], review_note: values[3], published_version: values[4] }); return [{ affectedRows: 1 }]; }
        if (sql.includes("FROM miban_d15_sku_checks")) return [structuredClone(s.checks)];
        if (sql.startsWith("INSERT INTO miban_d15_sku_checks")) { const row = { product_key: values[1], sku_id: values[2], supplier_id: values[3], physical_hash: values[4], reviewer_id: values[5], reviewed_at_ms: values[6], stock_qty: values[7], stock_version: values[8], note: values[9] }; s.checks = [row]; return [{ affectedRows: 1 }]; }
        if (sql.includes("FROM miban_limited_sku_state")) return [s.stock ? [structuredClone(s.stock)] : []];
        if (sql.includes("FROM miban_inventory_versions")) return [[{ version: s.stockVersion }]];
        throw new Error(`Unexpected SQL ${sql}`);
      },
    };
  }
}
beforeEach(() => { holder.state = new State(); });
const state = () => holder.state as State;
const service = () => import("./miban-architecture-d15");
let fixtureReadyInstalled = false;
const basics = async () => {
  if (!fixtureReadyInstalled) {
    const runtime = await import("./miban-architecture-d08-runtime");
    const ready = runtime.readyD08ProductBasics;
    // Supply the explicit owned SQL dependency required by NETWORK_FAIL_CLOSED.
    // This delegates to the original readiness implementation and real manifest:
    // no release, authorization predicate, metadata check or persistence is bypassed.
    Object.defineProperty(runtime, "readyD08ProductBasics", { configurable: true, value: () => ready(async () => state().connection(false)) });
    fixtureReadyInstalled = true;
  }
  return import("./miban-product-basics");
};
function newSku() { return { ...toProductBasicsSku(base.skus[0]), id: "d15-new-sku", sourceSkuId: base.skus[0].id, packagingText: "人工核对包装声明", compositionText: "人工核对组成声明", active: true }; }
function seedNewSku() { const s = state(); s.basics = [{ storefront: "miban-limited", product_key: base.key, version: 1, override_json: JSON.stringify({ skus: [...base.skus.map(toProductBasicsSku), newSku()] }) }]; }

describe("D15 prospective exact patch integration; SQL factory isolated, guards unchanged", () => {
  it("普通名称、文案及价格直接保存，待审关键资料零覆盖", async () => {
    const api = await basics(); const r = await api.saveMibanProductBasics(merchant, { ...scope, version: 0, requestId: uuid(10), patch: { name: "普通商品新名称", skus: base.skus.map(s => ({ ...toProductBasicsSku(s), priceCny: 12.34, subtitle: "普通文案更新" })) } });
    expect(r.version).toBe(1); expect(r.name).toBe("普通商品新名称"); expect(state().audits).toHaveLength(1);
  });
  it("关键差异提交留存，当前目录成交版本和资料保持不变", async () => {
    const before = await (await basics()).getResolvedMibanLimitedProducts(); const result = await (await service()).submitD15Proposal(merchant, submitInput());
    expect(result.status).toBe("pending"); expect(state().basics).toEqual([]); expect(state().proposals).toHaveLength(1); expect(await (await basics()).getResolvedMibanLimitedProducts()).toEqual(before);
    expect(state().events.filter(e => e.sql.startsWith("CREATE")).every(e => !e.tx)).toBe(true);
  });
  it("另一位平台审核人发布复用同executor核心，审计版本与回执同事务", async () => {
    const api = await service(); await api.submitD15Proposal(merchant, submitInput()); state().events = [];
    const result = await api.reviewD15Proposal(admin, reviewInput()); expect(result).toMatchObject({ status: "approved", publishedVersion: 1 });
    expect(state().basics).toHaveLength(1); expect(state().audits).toHaveLength(1); expect(state().proposals[0].reviewer_id).toBe("7");
    const writes = state().events.filter(e => /^(INSERT|UPDATE)/.test(e.sql)); expect(new Set(writes.map(e => e.id)).size).toBe(1); expect(writes.every(e => e.tx)).toBe(true);
    const read = await (await basics()).getResolvedMibanLimitedProduct(base.key); expect(read?.productBasics?.information.standard).toBe("待核对新标准");
  });
  it("商家ctx伪admin不能自批，当前超级管理员同时是商家成员也拒绝", async () => {
    const api = await service(); await api.submitD15Proposal(merchant, submitInput()); state().events = [];
    await expect(api.reviewD15Proposal(merchant, reviewInput())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(state().events.some(e => e.sql.startsWith("CREATE"))).toBe(false);
    state().users.set(9, "super_admin"); await expect(api.reviewD15Proposal(merchant, reviewInput())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(state().basics).toEqual([]);
  });
  it("平台申请人不能审批自己的提案", async () => { const api = await service(); await api.submitD15Proposal(admin, submitInput()); await expect(api.reviewD15Proposal(admin, reviewInput())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(state().basics).toEqual([]); });
  it("UUID重放先核当前授权，撤销成员/grant不能读旧回执", async () => {
    const api = await service(); const input = submitInput(); const first = await api.submitD15Proposal(merchant, input); expect(await api.submitD15Proposal(merchant, input)).toEqual(first); expect(state().proposals).toHaveLength(1);
    state().grants.can_edit_basics = 0; state().events = []; await expect(api.submitD15Proposal(merchant, input)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(state().events.some(e => e.sql.includes("FROM miban_d15_requests"))).toBe(false);
  });
  it("preflight后撤权，工作锁重新核对成员拒绝且无业务写", async () => { const api = await service(); state().afterPreflight = () => { state().members[0].active = 0; }; await expect(api.submitD15Proposal(merchant, submitInput())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(state().proposals).toEqual([]); });
  it("UUID输入碰撞拒绝，普通改价后旧关键版本不能发布", async () => { const api = await service(); await api.submitD15Proposal(merchant, submitInput()); await expect(api.submitD15Proposal(merchant, { ...submitInput(), note: "更换内容" })).rejects.toMatchObject({ code: "BAD_REQUEST" }); await (await basics()).saveMibanProductBasics(merchant, { ...scope, version: 0, requestId: uuid(30), patch: { name: "其他人员更新" } }); await expect(api.reviewD15Proposal(admin, reviewInput())).rejects.toMatchObject({ code: "CONFLICT" }); expect(state().proposals[0].status).toBe("pending"); });
  it("驳回保留当前版本和差异历史", async () => { const api = await service(); await api.submitD15Proposal(merchant, submitInput()); expect(await api.reviewD15Proposal(admin, reviewInput("reject"))).toMatchObject({ status: "rejected", publishedVersion: null }); expect(state().basics).toEqual([]); expect((await api.getD15History(merchant, scope)).proposals[0].status).toBe("rejected"); });
  it("当前商品转属他商家后不能审核旧归属提案", async () => { const api = await service(); await api.submitD15Proposal(merchant, submitInput()); state().series[0].supplierId = "4"; state().suppliers.push({ id: "4", active: 1 }); await expect(api.reviewD15Proposal(admin, reviewInput())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(state().basics).toEqual([]); });
  it("直接编辑关键字段拒绝，但保留原值或普通发货地不需要审批", async () => { const api = await basics(); await expect(api.saveMibanProductBasics(merchant, { ...scope, version: 0, requestId: uuid(31), patch: { information: { standard: "绕过审批" } } })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(state().basics).toEqual([]); const saved = await api.saveMibanProductBasics(merchant, { ...scope, version: 0, requestId: uuid(32), patch: { information: { dispatchLocation: "普通发货地更新" } } }); expect(saved.version).toBe(1); });
  it("明确删除与省略保留不同，删除不会回退模板资料", async () => { const api = await service(); state().basics = [{ storefront: "miban-limited", product_key: base.key, version: 1, override_json: JSON.stringify({ information: { manufacturer: "历史错误生产商" } }) }]; await api.submitD15Proposal(merchant, { ...submitInput(), expectedVersion: 1, changes: [{ key: "manufacturer", operation: "remove" }] }); await api.reviewD15Proposal(admin, reviewInput()); const product = await (await basics()).getResolvedMibanLimitedProduct(base.key); expect(product?.productBasics?.information.manufacturer).toBe(""); expect(JSON.parse(state().basics[0].override_json).removeInformation).toContain("manufacturer"); });
  it.each(["netContentText", "quantityPerOrder", "unitLabel", "fruitCountPerUnit", "packagingText", "compositionText"])("旧SKU实物%s改变阻断，稳定身份保留", async key => { const api = await basics(); const skus = base.skus.map(toProductBasicsSku); (skus[0] as any)[key] = key === "quantityPerOrder" || key === "fruitCountPerUnit" ? 999 : key === "unitLabel" ? "件" : "新实物声明"; await expect(api.saveMibanProductBasics(merchant, { ...scope, version: 0, requestId: uuid(40), patch: { skus } })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(state().basics).toEqual([]); });
  it("新SKU未核对即使运营库存已上架也不可购买，核对仅登记不调整库存", async () => { seedNewSku(); const api = await service(); const before = await (await basics()).getResolvedMibanLimitedProduct(base.key); expect(before?.skus.find(s => s.id === "d15-new-sku")?.active).toBe(false); const input = { ...scope, skuId: "d15-new-sku", expectedVersion: 1, expectedStockQty: 5, expectedStockVersion: "2", requestId: uuid(50), materialsChecked: true, inventoryChecked: true, note: "实物包装组成与库存盘点材料人工已核对" }; expect(await api.checkD15Sku(admin, input)).toMatchObject({ success: true, stockQty: 5 }); expect(state().stock).toEqual({ stock_qty: 5, is_active: 0 }); const after = await (await basics()).getResolvedMibanLimitedProduct(base.key); expect(after?.skus.find(s => s.id === "d15-new-sku")?.active).toBe(true); expect(state().events.some(e => /UPDATE miban_limited_sku_state/.test(e.sql))).toBe(false); });
  it("新SKU素材库存核对拒绝未知、无限量、库存ABA和商家", async () => { seedNewSku(); const api = await service(); const input = { ...scope, skuId: "d15-new-sku", expectedVersion: 1, expectedStockQty: 5, expectedStockVersion: "2", requestId: uuid(51), materialsChecked: true, inventoryChecked: true, note: "人工核对" }; await expect(api.checkD15Sku(merchant, input)).rejects.toMatchObject({ code: "FORBIDDEN" }); state().stockVersion = "3"; await expect(api.checkD15Sku(admin, input)).rejects.toMatchObject({ code: "CONFLICT" }); state().stock.stock_qty = -1; await expect(api.checkD15Sku(admin, input)).rejects.toMatchObject({ code: "CONFLICT" }); expect(state().checks).toEqual([]); });
  it("晚失败审核回滚商品、审计、提案、回执全部原状", async () => { const api = await service(); await api.submitD15Proposal(merchant, submitInput()); const requests = state().requests.length; state().fail = "UPDATE miban_d15_proposals"; await expect(api.reviewD15Proposal(admin, reviewInput())).rejects.toThrow("fixture SQL failure"); expect(state().basics).toEqual([]); expect(state().audits).toEqual([]); expect(state().basicsRequests).toEqual([]); expect(state().proposals[0].status).toBe("pending"); expect(state().requests).toHaveLength(requests); });
  it("history只读、当前授权同锁内复核，没有DDL，ID字符串epoch毫秒", async () => { const api = await service(); await api.submitD15Proposal(merchant, submitInput()); state().events = []; const h = await api.getD15History(merchant, scope); expect(h.actorId).toBe("9"); expect(h.proposals[0].supplierId).toBe("3"); expect(h.proposals[0].createdAtMs).toBeGreaterThan(1700000000000); expect(state().events.every(e => e.sql.startsWith("SELECT"))).toBe(true); expect(state().events.every(e => e.tx)).toBe(true); expect(new Set(state().events.map(e => e.id)).size).toBe(1); });
  it("管理员UUID原回执不能跨当前商品商家归属重放", async () => { const api = await service(); await api.submitD15Proposal(admin, submitInput()); state().series[0].supplierId = "4"; state().suppliers.push({ id: "4", active: 1 }); await expect(api.submitD15Proposal(admin, submitInput())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(state().proposals).toHaveLength(1); });
  it("同事务付款前再次核新增SKU门禁，不依赖旧报价版本独自放行", async () => { seedNewSku(); const api = await service(); const checked = { ...scope, skuId: "d15-new-sku", expectedVersion: 1, expectedStockQty: 5, expectedStockVersion: "2", requestId: uuid(60), materialsChecked: true, inventoryChecked: true, note: "实物素材和库存人工核对" }; await api.checkD15Sku(admin, checked); const prepared = await (await basics()).getResolvedMibanLimitedProduct(base.key); state().checks = []; const { assertMibanProductBasicsCheckout } = await import("./miban-product-basics-checkout"); const db = state().connection(true); await db.beginTransaction(); await expect(assertMibanProductBasicsCheckout(db, [prepared!], "浙江省杭州市")).rejects.toMatchObject({ code: "CONFLICT" }); await db.rollback(); });
  it("新SKU缺实际包装组成声明拒绝人工核对放行", async () => { seedNewSku(); const overlay = JSON.parse(state().basics[0].override_json); delete overlay.skus.at(-1).packagingText; state().basics[0].override_json = JSON.stringify(overlay); await expect((await service()).checkD15Sku(admin, { ...scope, skuId: "d15-new-sku", expectedVersion: 1, expectedStockQty: 5, expectedStockVersion: "2", requestId: uuid(61), materialsChecked: true, inventoryChecked: true, note: "人工核对" })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(state().checks).toEqual([]); });
  it("明确删除后普通保存仍保留删除墓碑，保持不会复活错误资料", async () => { const api = await service(); state().basics = [{ storefront: "miban-limited", product_key: base.key, version: 1, override_json: JSON.stringify({ information: { manufacturer: "历史错误资料" } }) }]; await api.submitD15Proposal(merchant, { ...submitInput(), expectedVersion: 1, changes: [{ key: "manufacturer", operation: "remove" }] }); await api.reviewD15Proposal(admin, reviewInput()); const saved = await (await basics()).saveMibanProductBasics(merchant, { ...scope, version: 2, requestId: uuid(62), patch: { name: "普通名称更正" } }); expect(saved.information.manufacturer).toBe(""); expect(JSON.parse(state().basics[0].override_json).removeInformation).toContain("manufacturer"); });
  it("按原UUID只读核对确认与unknown严格区分，撤权不能取旧回执", async () => { const api = await service(); await api.submitD15Proposal(merchant, submitInput()); state().events = []; expect(await api.getD15RequestStatus(merchant, { ...scope, requestId: uuid(1) })).toMatchObject({ status: "confirmed", response: { status: "pending" } }); expect(await api.getD15RequestStatus(merchant, { ...scope, requestId: uuid(99) })).toEqual({ status: "unknown" }); expect(state().events.every(e => e.sql.startsWith("SELECT"))).toBe(true); state().members[0].active = 0; await expect(api.getD15RequestStatus(merchant, { ...scope, requestId: uuid(1) })).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("新SKU保存前缺实物声明即拒绝，不创建无法补资料的SKU", async () => { const sku = newSku(); delete (sku as any).compositionText; await expect((await basics()).saveMibanProductBasics(merchant, { ...scope, version: 0, requestId: uuid(63), patch: { skus: [...base.skus.map(toProductBasicsSku), sku] } })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(state().basics).toEqual([]); });
  it("D15模块、schema、手机组件定向语法诊断零错误（不代表全仓类型验收）", () => { for (const file of ["shared/miban-architecture-d15.ts", "server/miban-architecture-d15.ts", "server/miban-architecture-d15-schema.ts", "server/miban-architecture-d15-router.ts", "client/src/pages/miban/MibanArchitectureD15Review.tsx"]) { const source = readFileSync(`${process.cwd()}/${file}`, "utf8"); const r = ts.transpileModule(source, { fileName: file, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } }); expect(r.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error), file).toEqual([]); } });
  it("严格关键白名单，留空set拒绝，remove没有value字段", () => { expect(d15SubmitSchema.safeParse({ ...submitInput(), changes: [{ key: "standard", operation: "set", value: "" }] }).success).toBe(false); expect(d15SubmitSchema.safeParse({ ...submitInput(), changes: [{ key: "image", operation: "set", value: "外部" }] }).success).toBe(false); expect(d15SubmitSchema.safeParse({ ...submitInput(), changes: [{ key: "standard", operation: "remove", value: "x" }] }).success).toBe(false); expect(d15ChangesPatch([{ key: "standard", operation: "remove" }])).toEqual({ removeInformation: ["standard"] }); });
});
