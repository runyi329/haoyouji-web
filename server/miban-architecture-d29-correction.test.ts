import { describe, expect, it } from "vitest";
import { createFulfillmentService } from "./miban-fulfillment";
import { authorizeSupplier, createMibanSupplierRouter, type SupplierTransactionConnection } from "./miban-supplier";
import { supplierCatalog } from "../shared/miban-supplier";
import { assertD29CorrectionReview, readD29CorrectionContext } from "./miban-architecture-d29-correction";
import { d29CorrectionError, type D29CorrectionFields } from "../shared/miban-architecture-d29-correction";
const member = { id: 10, role: "parent" }, admin = { id: 99, role: "super_admin" };
const reason = "原面单末位录成8，已对照商家原始面单核为9";
const product = supplierCatalog().products[0];
function fixture() {
  let state = {
    users: [member, admin].map(x => ({ ...x })), active: true, memberActive: true,
    order: { id: 100, orderNo: "D29-100", userId: 50, status: "shipped", ingredients: JSON.stringify([{ kind: "limited_product", productKey: product.productKey, skuId: product.skus[0].id, quantity: 1 }]),
      receiverName: "虚构买家", receiverPhone: "13800000000", receiverAddress: "虚构隔离地址", trackingCompany: "SF", trackingNo: "OLD", shippedAt: "2026-10-01 10:00:00" as string | null,
      autoConfirmAt: "2026-10-31 10:00:00", updatedAt: "2026-11-23 10:00:00" },
    supplierId: 1, audits: [] as { id: string; values: unknown[] }[],
  };
  const log: { connection: number; sql: string; values: unknown[] }[] = [];
  let conn = 0, held = false, activeTransactions = 0, failAudit = false, failContext = false;
  const factory = async (): Promise<SupplierTransactionConnection> => {
    const id = ++conn; let snapshot: typeof state | undefined;
    return {
      async beginTransaction() { snapshot = structuredClone(state); activeTransactions++; },
      async commit() { snapshot = undefined; activeTransactions--; },
      async rollback() { if (snapshot) state = snapshot; snapshot = undefined; activeTransactions--; },
      release() { if (held) throw new Error("lock leaked"); },
      async execute(sql, values = []) {
        log.push({ connection: id, sql, values });
        const result = (rows: unknown) => [rows, []];
        if (sql.startsWith("SELECT id,role FROM users")) return result(state.users.filter(u => u.id === values[0]));
        if (sql.includes("GET_LOCK")) { if (held) throw new Error("duplicate lock"); held = true; return result([{ acquired: 1 }]); }
        if (sql.includes("RELEASE_LOCK")) { held = false; return result([{ released: 1 }]); }
        if (sql.startsWith("SELECT id,name,active FROM miban_suppliers")) return result([{ id: 1, active: state.active ? 1 : 0 }]);
        if (sql.startsWith("SELECT active FROM miban_supplier_members")) return result(values[1] === 10 ? [{ active: state.memberActive ? 1 : 0 }] : []);
        if (sql.startsWith("SELECT o.id,o.orderNo")) return result(values[0] === state.order.orderNo ? [{ ...state.order }] : []);
        if (sql.startsWith("SELECT order_id AS orderId")) return result([{ orderId: 100, seriesKey: product.seriesKey, supplierId: state.supplierId }]);
        if (sql.startsWith("SELECT product_key,version,override_json FROM miban_product_basics")) return result([]);
        if (sql.startsWith("SELECT id FROM miban_supplier_audit")) return result(state.audits.slice(-1).map(a => ({ id: a.id })));
        if (sql.startsWith("SELECT COUNT(*) AS correctionCount")) {
          if (failContext) throw new Error("audit read unavailable");
          expect(values[0]).toBe("100"); return result([{ correctionCount: String(state.audits.filter(a => a.values[3] === "correct_tracking").length) }]);
        }
        if (sql.startsWith("SELECT CAST(id AS CHAR) AS id")) return result(state.audits.filter(a => a.values[3] === "correct_tracking").slice(-1).map(a => ({ id: a.id, actorId: String(a.values[0]), supplierId: a.values[1] === null ? null : String(a.values[1]), beforeJson: a.values[4], afterJson: a.values[5], occurredAtMs: "1790000000000" })));
        if (sql.startsWith("SELECT id,trackingCompany,trackingNo FROM miban_orders")) return result([]);
        if (sql.startsWith("UPDATE miban_orders")) {
          expect(held).toBe(true); expect(sql).not.toContain("shippedAt"); expect(sql).not.toContain("autoConfirmAt");
          state.order.trackingCompany = String(values[0]); state.order.trackingNo = String(values[1]); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_supplier_audit")) {
          expect(held).toBe(true); if (failAudit) throw new Error("audit unavailable");
          state.audits.push({ id: String(state.audits.length + 1), values }); return result({ insertId: state.audits.length });
        }
        throw new Error(`D29 unexpected SQL: ${sql}`);
      },
    };
  };
  const syncExecutors: unknown[] = [];
  const service = createFulfillmentService(factory, authorizeSupplier, {
    async prepare() { expect(activeTransactions).toBe(0); },
    async sync(db) { syncExecutors.push(db); return undefined as never; },
  });
  const row = (fields: D29CorrectionFields = {}, trackingNo = "NEW") => ({ orderNo: state.order.orderNo, trackingCompany: "SF", trackingNo, correctionReason: reason, ...fields });
  async function plan(actor = member, fields: D29CorrectionFields = {}, trackingNo = "NEW") {
    const preview = await service.preview(actor, { supplierId: 1, mode: "correct", rows: [row(fields, trackingNo)] });
    return { supplierId: 1, mode: "correct" as const, rows: preview.rows.map(r => ({ ...r, revision: r.revision ?? "0".repeat(64) })) };
  }
  return { service, row, plan, log, syncExecutors, get state() { return state; }, failAudit() { failAudit = true; }, failContext() { failContext = true; }, factory };
}
describe("D29 correction reason and current-executor review", () => {
  it.each([undefined, "", " ", "默认", "物流更正", "录入错误", "更正"])("rejects missing/generic reason %s without writing", async value => {
    const f = fixture();
    const preview = await f.service.preview(member, { supplierId: 1, mode: "correct", rows: [f.row({ correctionReason: value })] });
    expect(preview.validCount).toBe(0); expect(preview.rows[0].error).toMatch(/原因|说明/);
    const apply = await f.service.apply(member, { supplierId: 1, mode: "correct", rows: [{ ...f.row({ correctionReason: value }), revision: "0".repeat(64) }] });
    expect(apply.successCount).toBe(0); expect(f.state.audits).toHaveLength(0);
    expect(f.log.every(x => x.sql.startsWith("SELECT"))).toBe(true);
  });
  it.each([null, "2026-10-01 10:00:00"])("persists reason in before/after audit; keeps original timestamps %s", async shippedAt => {
    const f = fixture(); f.state.order.shippedAt = shippedAt;
    const input = await f.plan(); const result = await f.service.apply(member, input, new Date(1795000000123));
    expect(result.successCount).toBe(1); expect(f.syncExecutors).toHaveLength(1);
    expect(f.state.order.shippedAt).toBe(shippedAt); expect(f.state.order.autoConfirmAt).toBe("2026-10-31 10:00:00");
    const before = JSON.parse(String(f.state.audits[0].values[4])), after = JSON.parse(String(f.state.audits[0].values[5]));
    expect(before.correctionReason).toBe(reason); expect(before.trackingNo).toBe("OLD");
    expect(after.correction).toEqual({ reason, kind: "entry_error", reviewedBy: null, reviewNote: null, occurredAtMs: 1795000000123 });
    expect(after.trackingNo).toBe("NEW");
    const tx = f.log.filter(x => x.connection === f.log.find(x => x.sql.startsWith("UPDATE"))!.connection);
    expect(tx.some(x => x.sql.startsWith("SELECT id,role") && x.sql.includes("FOR SHARE"))).toBe(true);
    expect(tx.some(x => x.sql.includes("miban_supplier_members") && x.sql.includes("FOR UPDATE"))).toBe(true);
    expect(tx.some(x => x.sql.includes("miban_supplier_order_scope") && x.sql.includes("FOR UPDATE"))).toBe(true);
  });
  it.each(["correctionReason", "correctionKind", "platformReviewNote"] as const)("signature binds %s", async field => {
    const f = fixture(), input = await f.plan();
    Object.assign(input.rows[0], { [field]: field === "correctionReason" ? "核对后发现应改另一个数字" : field === "correctionKind" ? "high_risk" : "伪造平台复核依据不能绕过" });
    const result = await f.service.apply(member, input);
    expect(result.successCount).toBe(0); expect(result.results[0].error).toContain("重新预览"); expect(f.state.audits).toHaveLength(0);
  });
  it.each(["membership", "supplier", "scope", "role"])("rechecks current %s before apply", async kind => {
    const f = fixture(), who = kind === "role" ? admin : member, input = await f.plan(who);
    if (kind === "membership") f.state.memberActive = false;
    if (kind === "supplier") f.state.active = false;
    if (kind === "scope") f.state.supplierId = 2;
    if (kind === "role") f.state.users[1].role = "parent";
    if (kind === "scope") {
      const result = await f.service.apply(who, input);
      expect(result.successCount).toBe(0); expect(result.results[0].error).toContain("权限");
    } else await expect(f.service.apply(who, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.state.audits).toHaveLength(0);
  });
  it("latest read returns reason and original before/after evidence; all SQL remains SELECT", async () => {
    const f = fixture(); await f.service.apply(member, await f.plan(), new Date(1795000000123));
    f.log.length = 0;
    expect(await f.service.latestCorrection(member, { supplierId: 1, orderNo: "D29-100" })).toEqual({ orderNo: "D29-100", latest: {
      id: "1", actorId: "10", occurredAtMs: 1795000000123, reason, kind: "entry_error", reviewedBy: null, reviewNote: null,
      beforeTrackingCompany: "SF", beforeTrackingNo: "OLD", afterTrackingCompany: "顺丰速运", afterTrackingNo: "NEW",
    } });
    expect(f.log.every(x => x.sql.startsWith("SELECT"))).toBe(true);
    f.state.memberActive = false;
    await expect(f.service.latestCorrection(member, { supplierId: 1, orderNo: "D29-100" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("third repeated correction fails closed for merchant; platform needs an explicit review note", async () => {
    const f = fixture();
    expect((await f.service.apply(member, await f.plan(member, {}, "FIRST"))).successCount).toBe(1);
    expect((await f.service.apply(member, await f.plan(member, {}, "SECOND"))).successCount).toBe(1);
    const denied = await f.service.preview(member, { supplierId: 1, mode: "correct", rows: [f.row({}, "THIRD")] });
    expect(denied.validCount).toBe(0); expect(denied.rows[0].error).toContain("平台");
    const unreviewed = await f.service.preview(admin, { supplierId: 1, mode: "correct", rows: [f.row({}, "THIRD")] });
    expect(unreviewed.validCount).toBe(0); expect(unreviewed.rows[0].error).toContain("复核依据");
    const input = await f.plan(admin, { platformReviewNote: "平台已核对原始面单与商家说明，确认为录入纠正不是重新寄件" }, "THIRD");
    expect((await f.service.apply(admin, input)).successCount).toBe(1);
    const evidence = JSON.parse(String(f.state.audits[2].values[5])).correction;
    expect(evidence.kind).toBe("high_risk"); expect(evidence.reviewedBy).toBe("99");
    expect(f.state.audits).toHaveLength(3); expect(f.state.order.shippedAt).toBe("2026-10-01 10:00:00");
  });
  it("declared high risk requires platform review even on first correction", async () => {
    const f = fixture();
    const merchant = await f.service.preview(member, { supplierId: 1, mode: "correct", rows: [f.row({ correctionKind: "high_risk" })] });
    expect(merchant.validCount).toBe(0); expect(merchant.rows[0].error).toContain("平台");
    const input = await f.plan(admin, { correctionKind: "high_risk", platformReviewNote: "平台已核对原面单和承运商信息，确认非重寄" });
    f.state.users[1].role = "parent";
    await expect(f.service.apply(admin, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.state.audits).toHaveLength(0);
  });
  it.each(["anonymous", "viewAs", "differentRealActor"])("latest root query rejects %s before any SQL", async kind => {
    const f = fixture(), router = createMibanSupplierRouter(f.factory);
    const caller = router.createCaller({ user: kind === "anonymous" ? null : admin, realUser: kind === "differentRealActor" ? member : admin, isViewingAs: kind === "viewAs", isGuest: false, req: {}, res: {} } as never);
    await expect(caller.fulfillmentLatestCorrection({ orderNo: "D29-100" })).rejects.toMatchObject({ code: kind === "anonymous" ? "UNAUTHORIZED" : "FORBIDDEN" });
    expect(f.log).toHaveLength(0);
  });
  it("actual reship is never allowed to overwrite the original shipment, even by platform", async () => {
    const f = fixture();
    for (const actor of [member, admin]) {
      const preview = await f.service.preview(actor, { supplierId: 1, mode: "correct", rows: [f.row({ correctionKind: "reship", platformReviewNote: "平台已核对原始物流凭据与买家说明" })] });
      expect(preview.rows[0].error).toContain("独立补发");
    }
    expect(f.state.order.trackingNo).toBe("OLD"); expect(f.state.audits).toHaveLength(0);
  });
  it("audit failure rolls back shipment and all evidence", async () => {
    const f = fixture(), input = await f.plan(), before = structuredClone(f.state); f.failAudit();
    expect((await f.service.apply(member, input)).successCount).toBe(0); expect(f.state).toEqual(before);
  });
  it("missing audit infrastructure fails closed and read never builds tables", async () => {
    const f = fixture(); f.failContext();
    await expect(f.service.preview(member, { supplierId: 1, mode: "correct", rows: [f.row()] })).rejects.toThrow("audit read unavailable");
    await expect(f.service.latestCorrection(member, { supplierId: 1, orderNo: "D29-100" })).rejects.toThrow();
    expect(f.log.every(x => x.sql.startsWith("SELECT"))).toBe(true);
  });
});
describe("D29 shared policy boundaries", () => {
  it("normal ship remains compatible with the original three fields", () => expect(d29CorrectionError("ship", {})).toBeUndefined());
  it("does not trust a merchant-supplied review note or stale admin role", () => {
    expect(() => assertD29CorrectionReview(member, { correctionReason: reason, platformReviewNote: "商家不能冒充平台审核人" }, 0)).toThrow("平台");
    expect(() => assertD29CorrectionReview(admin, { correctionReason: reason }, 2)).toThrow("复核依据");
    expect(() => assertD29CorrectionReview(admin, { correctionReason: reason }, 0, { requireReviewAfterCorrections: -1 })).toThrow("策略不可用");
  });
  it("historical audit retains unknown reason and exact string IDs without inventing evidence", async () => {
    const db = { async execute(sql: string) { return [sql.startsWith("SELECT COUNT") ? [{ correctionCount: "1" }] : [{ id: "9007199254740993", actorId: "9007199254740995", supplierId: "1", occurredAtMs: "1795000000123", beforeJson: '{"trackingNo":"OLD"}', afterJson: '{"trackingNo":"NEW"}' }], []]; } };
    const result = await readD29CorrectionContext(db, "100", "1");
    expect(result.latest).toMatchObject({ id: "9007199254740993", actorId: "9007199254740995", reason: null, kind: null, occurredAtMs: 1795000000123 });
    expect((await readD29CorrectionContext(db, "100", "2")).latest).toBeNull();
  });
});
