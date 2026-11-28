import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const blocked = vi.hoisted(() => ({ db: vi.fn(() => { throw new Error("D31 REAL DB FORBIDDEN"); }) }));
const dispatch = vi.hoisted(() => ({ read: null as null | ((input: any) => Promise<any>) }));
vi.mock("./db", () => ({ getDbTransactionConnection: blocked.db, getDbConnection: blocked.db, getDb: blocked.db, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "d31-isolation-only" } }));
vi.mock("./miban-logistics", async importOriginal => {
  const actual = await importOriginal<typeof import("./miban-logistics")>();
  return { ...actual, getShipmentLogistics: (input: any) => { if (!dispatch.read) throw new Error("D31 provider not isolated"); return dispatch.read(input); } };
});
import { createLogisticsService, LOGISTICS_MIN_INTERVAL_MS } from "./miban-logistics";
import { createMibanAftersaleItemsService, createMibanAftersaleItemsRouter } from "./miban-aftersale-items";
import { createFulfillmentService, fulfillmentPreviewSchema, fulfillmentApplySchema } from "./miban-fulfillment";
import { mibanD31AftersaleLogisticsSchema, mibanD31SingleWaybillError } from "../shared/miban-architecture-d31";

const caseId = "9007199254740993";
const buyer = { id: 1, role: "parent" }, member = { id: 2, role: "parent" }, admin = { id: 9, role: "super_admin" };
const input = { orderId: "10", caseId, direction: "replacement" as const };
let dir: string, time: number;
const provider = vi.fn();
function fixture() {
  const state: any = {
    users: [buyer, member, admin], active: 1, membership: 1,
    order: { id: "10", orderNo: "MB10", userId: 1, status: "shipped", trackingCompany: "中通快递", trackingNo: "ORIGINAL123", ingredients: "[]", receiverPhone: "13900139000", shippedAt: "2026-11-28 00:00:00", autoConfirmAt: "2026-12-28 00:00:00" },
    seller: { supplier_id: 3, seller_json: JSON.stringify({ source: "order_snapshot", status: "verified", supplierId: 3, legalName: "D31虚构商家" }) },
    scope: { supplier_id: 3, source: "new_order" },
    record: { id: caseId, order_id: "10", order_no: "MB10", user_id: 1, supplier_id: 3, version: 4, status: "shipped", created_at_ms: 1795824000000, updated_at_ms: 1795824000000 },
    data: { kind: "exchange", items: [{ lineKey: "0000:fixture:sku", quantity: 1 }], originalReceiver: { name: "虚构", phone: "13800138000", address: "虚构地址" }, returnAddress: "虚构退货地址，文本电话不解析", returnTracking: { company: "中通快递", number: "RETURN123456" }, replacementTracking: { company: "中通快递", number: "REPLACE123456" }, executionId: "d31-existing-outbound" },
  };
  const trace: Array<{ tx: number; sql: string; values: any[] }> = [];
  let next = 0;
  const connection = async () => {
    const tx = ++next;
    return {
      async beginTransaction() { trace.push({ tx, sql: "BEGIN", values: [] }); },
      async commit() { trace.push({ tx, sql: "COMMIT", values: [] }); },
      async rollback() { trace.push({ tx, sql: "ROLLBACK", values: [] }); },
      release() { trace.push({ tx, sql: "RELEASE", values: [] }); },
      async execute(sql: string, values: any[] = []) {
        trace.push({ tx, sql, values });
        const r = (value: any) => [structuredClone(value), []];
        if (sql.includes("FROM users")) return r(state.users.filter((u: any) => u.id === values[0]));
        if (sql.includes("FROM miban_suppliers")) return r(values[0] === 3 ? [{ id: 3, active: state.active }] : []);
        if (sql.includes("FROM miban_supplier_members")) return r(values[0] === 3 && values[1] === 2 ? [{ active: state.membership }] : []);
        if (sql.includes("FROM miban_orders")) {
          if (sql.includes("trackingNo IS NOT NULL")) return r([]);
          return r(String(values[0]) === "10" || values[0] === "MB10" ? [state.order] : []);
        }
        if (sql.includes("FROM miban_order_sellers")) return r(state.seller ? [state.seller] : []);
        if (sql.includes("FROM miban_supplier_order_scope")) return r(state.scope ? [state.scope] : []);
        if (sql.includes("FROM miban_aftersale_item_cases")) return r(state.record ? [{ ...state.record, data_json: JSON.stringify(state.data) }] : []);
        if (sql.includes("FROM miban_supplier_audit")) return r([]);
        if (sql.includes("FROM miban_aftersale_cases") || sql.includes("FROM miban_aftersale_requests")) return r([]);
        throw new Error("D31 unexpected SQL: " + sql);
      },
    };
  };
  const prepare = vi.fn(async () => { throw new Error("D31 read must not prepare/DDL"); });
  const service = createMibanAftersaleItemsService({ connection, prepare });
  return { state, trace, connection, prepare, service };
}
beforeEach(async () => {
  vi.clearAllMocks(); time = Date.parse("2026-11-28T00:00:00Z");
  dir = await mkdtemp(join(tmpdir(), "miban-d31-logistics-"));
  provider.mockResolvedValue({ ok: true, code: "200", message: "成功", state: "0", records: [{ time: "2026-11-28 08:00:00", context: "虚构离线运输记录" }] });
  const cache = createLogisticsService({ storageDir: dir, clock: () => time, config: { queryConfigured: true, subscriptionEnabled: false }, provider: { queryKuaidi100: provider } });
  dispatch.read = cache.getShipmentLogistics;
});
afterEach(async () => { dispatch.read = null; await rm(dir, { recursive: true, force: true }); expect(blocked.db).not.toHaveBeenCalled(); });
describe("D31 案件运单、当前权限及既有30分钟持久缓存", () => {
  it("本人案件替换运单从持久化case取值，非原运单；同executor锁内重验且只读不建表", async () => {
    const f = fixture(); const original = structuredClone(f.state);
    const result = await f.service.logistics(buyer, input);
    expect(result).toMatchObject({ orderId: "10", caseId, caseVersion: 4, direction: "replacement", logistics: { trackingNo: "REPLACE123456" } });
    expect(Number.isSafeInteger(result.observedAtMs)).toBe(true);
    expect(provider).toHaveBeenCalledWith({ carrierCode: "zhongtong", trackingNo: "REPLACE123456", phone: "13800138000" });
    expect(JSON.stringify(result)).not.toContain("13800138000");
    expect(f.trace.filter(t => t.sql === "BEGIN")).toHaveLength(2);
    for (const tx of [1, 2]) {
      const sql = f.trace.filter(t => t.tx === tx).map(t => t.sql);
      expect(sql[0]).toBe("BEGIN");
      expect(sql[1]).toMatch(/FROM users.*FOR SHARE/);
      expect(sql.some(s => /FROM miban_orders.*FOR UPDATE/.test(s))).toBe(true);
      expect(sql.some(s => /FROM miban_order_sellers.*FOR SHARE/.test(s))).toBe(true);
      expect(sql.some(s => /FROM miban_supplier_order_scope.*FOR SHARE/.test(s))).toBe(true);
      expect(sql.some(s => /FROM miban_aftersale_item_cases.*FOR UPDATE/.test(s))).toBe(true);
      expect(sql.slice(-2)).toEqual(["COMMIT", "RELEASE"]);
    }
    expect(f.trace.some(t => /CREATE|ALTER|INSERT|UPDATE miban|DELETE/.test(t.sql))).toBe(false);
    expect(f.prepare).not.toHaveBeenCalled(); expect(f.state).toEqual(original);
  });
  it("当前商家成员以准确supplier scope查询，撤权后热缓存也先拒绝", async () => {
    const f = fixture(); const raw = { ...input, supplierId: 3 };
    await f.service.logistics(member, raw);
    expect(f.trace.filter(t => t.sql.includes("FROM miban_supplier_members"))).toHaveLength(2);
    f.state.membership = 0;
    await expect(f.service.logistics(member, raw)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it.each(["otherBuyer", "otherSupplier", "inactive", "scopeMismatch", "sellerMissing", "caseBuyer", "caseSupplier", "caseOrder", "caseId", "oldAdmin"])("%s 不读缓存、不调用提供方", async mode => {
    const f = fixture(); let actor: any = buyer; let raw: any = input;
    if (mode === "otherBuyer") actor = member;
    if (mode === "otherSupplier") { actor = member; raw = { ...input, supplierId: 4 }; }
    if (mode === "inactive") { actor = member; raw = { ...input, supplierId: 3 }; f.state.active = 0; }
    if (mode === "scopeMismatch") f.state.scope.supplier_id = 4;
    if (mode === "sellerMissing") f.state.seller = null;
    if (mode === "caseBuyer") f.state.record.user_id = 2;
    if (mode === "caseSupplier") f.state.record.supplier_id = 4;
    if (mode === "caseOrder") f.state.record.order_no = "OTHER";
    if (mode === "caseId") raw = { ...input, caseId: "9007199254740994" };
    if (mode === "oldAdmin") { actor = { id: 2, role: "super_admin" }; }
    await expect(f.service.logistics(actor, raw)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(provider).not.toHaveBeenCalled(); expect(await readdir(dir)).toEqual([]);
  });
  it.each(["trackingNo", "trackingCompany", "phone", "tenantId", "userId"])("严格schema拒绝任意%s注入", async name => {
    const f = fixture(); await expect(f.service.logistics(buyer, { ...input, [name]: "ATTACKER" } as any)).rejects.toThrow();
    expect(f.trace).toEqual([]); expect(provider).not.toHaveBeenCalled();
  });
  it("拒绝不属于订单的case，即使案件data伪造了orderId也无效", async () => {
    const f = fixture(); f.state.record.order_id = "11";
    await expect(f.service.logistics(buyer, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(provider).not.toHaveBeenCalled();
  });
  it("返件不用买家电话冒充退货收件电话，不从文本地址猜测", async () => {
    const f = fixture(); const response = await f.service.logistics(buyer, { ...input, direction: "return" });
    expect(provider).toHaveBeenCalledWith({ carrierCode: "zhongtong", trackingNo: "RETURN123456" });
    expect(response.logistics.message).toContain("未保存结构化收件校验电话");
  });
  it("无运单或方向不匹配明确阻断，不回退原首发运单", async () => {
    const f = fixture(); f.state.data.replacementTracking = null;
    await expect(f.service.logistics(buyer, input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    f.state.data.kind = "partial_refund";
    await expect(f.service.logistics(buyer, { ...input, direction: "return" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(provider).not.toHaveBeenCalled();
  });
  it.each(["revoked", "changed"])("提供方等待期间%s，返回前再次真实授权且不泄露轨迹", async mode => {
    const f = fixture(); let finish!: (v: any) => void;
    provider.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const pending = f.service.logistics(member, { ...input, supplierId: 3 });
    await vi.waitFor(() => expect(provider).toHaveBeenCalledTimes(1));
    if (mode === "revoked") f.state.membership = 0; else f.state.record.version++;
    finish({ ok: true, code: "200", state: "0", records: [{ time: "2026-11-28 08:00:00", context: "不能泄露" }] });
    await expect(pending).rejects.toMatchObject({ code: mode === "revoked" ? "FORBIDDEN" : "CONFLICT" });
  });
  it("30分钟跨服务重建仍限频，且每次缓存重放前复核权限", async () => {
    const f = fixture(); await f.service.logistics(buyer, input); time += 60_000;
    const cache = createLogisticsService({ storageDir: dir, clock: () => time, config: { queryConfigured: true, subscriptionEnabled: false }, provider: { queryKuaidi100: provider } });
    dispatch.read = cache.getShipmentLogistics;
    await f.service.logistics(buyer, input); expect(provider).toHaveBeenCalledTimes(1);
    expect(f.trace.filter(t => t.sql.includes("FROM users"))).toHaveLength(4);
    time += LOGISTICS_MIN_INTERVAL_MS;
    await f.service.logistics(buyer, input); expect(provider).toHaveBeenCalledTimes(2);
    for (const file of await readdir(dir)) expect(await readFile(join(dir, file), "utf8")).not.toContain("13800138000");
  });
  it("查询失败仍消耗30分钟窗口，不换运单或降级到原包裹", async () => {
    provider.mockResolvedValue({ ok: false, code: "408", message: "电话校验待核对", state: null, records: [] });
    const f = fixture(); const one = await f.service.logistics(buyer, input); const two = await f.service.logistics(buyer, input);
    expect(one.logistics.canRetryAt).toBe(new Date(time + LOGISTICS_MIN_INTERVAL_MS).toISOString());
    expect(two.logistics.state).toBeNull(); expect(provider).toHaveBeenCalledTimes(1);
  });
  it("承运商签收不更改case、资金、库存、原包裹或终局", async () => {
    provider.mockResolvedValue({ ok: true, code: "200", state: "3", records: [{ time: "2026-11-28 08:00:00", context: "承运商签收" }] });
    const f = fixture(); const before = structuredClone(f.state); const response = await f.service.logistics(buyer, input);
    expect(response.logistics.state).toBe("3"); expect(f.state).toEqual(before);
    expect(f.trace.some(t => /^INSERT|^UPDATE|^DELETE/.test(t.sql))).toBe(false);
  });
  it("真实路由拒绝代入身份且不访问业务executor", async () => {
    const f = fixture(); const router = createMibanAftersaleItemsRouter({ connection: f.connection });
    const caller = router.createCaller({ user: buyer, realUser: admin, isViewingAs: true, req: {}, res: {} } as any);
    await expect(caller.logistics(input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace).toEqual([]); expect(provider).not.toHaveBeenCalled();
  });
});
describe("D31 首发最小模式真实门禁", () => {
  it.each(["SF123, SF456", "SF123;SF456", "SF123/SF456", "SF123\nSF456", "SF123 SF456", "SF123，SF456"])("列表形式%s不能冒充单个运单", value => {
    expect(mibanD31SingleWaybillError(value)).toContain("一个文本运单号");
  });
  it("长编号及前导0始终保留文本，不拆包不创建新BOM事实源", () => {
    expect(mibanD31SingleWaybillError("000012345678901234567890")).toBeUndefined();
    expect(mibanD31AftersaleLogisticsSchema.parse(input).caseId).toBe(caseId);
  });
  it("首发schema拒绝包裹数组、数量分配、合单参数及多运单行字段", () => {
    const row = { orderNo: "MB10", trackingCompany: "中通快递", trackingNo: "SINGLE123" };
    for (const extra of [{ packages: [] }, { mergeOrderIds: ["10", "11"] }, { quantities: { line: 1 } }]) {
      expect(fulfillmentPreviewSchema.safeParse({ mode: "ship", rows: [row], ...extra }).success).toBe(false);
    }
    expect(fulfillmentApplySchema.safeParse({ mode: "ship", rows: [{ ...row, revision: "a".repeat(64), packages: [] }] }).success).toBe(false);
  });
  it("真实发货预览拒绝多号码、同单多行、跨单合用及覆盖首发", async () => {
    const f = fixture(); const service = createFulfillmentService(f.connection, async () => { throw new Error("admin does not need supplier grant"); });
    const row = { orderNo: "MB10", trackingCompany: "中通快递", trackingNo: "TRACK123456" };
    expect((await service.preview(admin, { mode: "ship", rows: [{ ...row, trackingNo: "TRACK123,TRACK456" }] })).rows[0].error).toContain("一个文本运单号");
    expect((await service.preview(admin, { mode: "ship", rows: [row, { ...row, trackingNo: "TRACK789012" }] })).rows.every(r => !r.ok)).toBe(true);
    expect((await service.preview(admin, { mode: "ship", rows: [row, { ...row, orderNo: "MB11" }] })).rows.every(r => !r.ok)).toBe(true);
    expect((await service.preview(admin, { mode: "ship", rows: [row] })).rows[0].error).toContain("已发货");
    expect(f.trace.some(t => /^UPDATE/.test(t.sql))).toBe(false);
  });
});
