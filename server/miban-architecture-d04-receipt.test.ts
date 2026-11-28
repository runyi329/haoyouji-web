import { afterEach, describe, expect, it, vi } from "vitest";
import { initTRPC } from "@trpc/server";
import { readFileSync } from "node:fs";
import ts from "typescript";
const external = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("D04_REAL_DB_FORBIDDEN"); }) }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "d04-isolated-fiction-only" } }));
vi.mock("./db", () => ({ getDbTransactionConnection: external.forbidden, getDbConnection: external.forbidden, getDb: external.forbidden }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { Phase3HelperFixture, helperNow, helperUuid } from "./miban-platform-phase3-helper-fixture";
import { createMibanAftersaleItemsService } from "./miban-aftersale-items";
import { applyMibanAftersaleInventoryBridgeInTransaction } from "./miban-platform-phase3-bridge";
import { createMibanD04ReceiptService, createMibanD04ReceiptRouter, hasOpenMibanD04ReceiptDisputeInTransaction } from "./miban-architecture-d04-receipt";
import { mibanD04ReceiptPresentation, mibanD04ReceiptExtensionSchema } from "../shared/miban-architecture-d04-receipt";
import { readCurrentMibanActor } from "./miban-execution-identity";

const active: Phase3HelperFixture[] = [];
afterEach(() => { active.splice(0).forEach(f => f.close()); expect(external.forbidden).not.toHaveBeenCalled(); vi.clearAllMocks(); });
function fixture() {
  const f = new Phase3HelperFixture(); active.push(f);
  f.sql.function("FROM_UNIXTIME", (v: number) => new Date(v * 1000).toISOString());
  f.sql.function("NOW", () => new Date(helperNow).toISOString());
  f.sql.exec(`
    DROP TABLE miban_aftersale_item_cases;
    CREATE TABLE miban_aftersale_item_cases(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT,user_id INTEGER,supplier_id TEXT,kind TEXT,status TEXT,version INTEGER DEFAULT 1,escalated INTEGER DEFAULT 0,data_json TEXT,created_at_ms INTEGER,updated_at_ms INTEGER,order_no TEXT,active_order_id TEXT);
    ALTER TABLE miban_orders ADD COLUMN confirmedAt TEXT;
    ALTER TABLE miban_orders ADD COLUMN autoConfirmAt TEXT;
    ALTER TABLE miban_orders ADD COLUMN receiptSource TEXT;
    ALTER TABLE miban_orders ADD COLUMN receiptConfirmedAtMs INTEGER;
    CREATE TABLE miban_aftersale_item_events(actor_id INTEGER,request_id TEXT,case_id TEXT,order_id TEXT,action TEXT,input_hash TEXT,before_json TEXT,after_json TEXT,response_json TEXT,created_at_ms INTEGER);
    CREATE TABLE miban_aftersale_cases(id INTEGER,order_id TEXT,user_id INTEGER,status TEXT,refund_status TEXT,wallet_payments_json TEXT);
    CREATE TABLE miban_aftersale_requests(id INTEGER,order_id TEXT,status TEXT);
    CREATE TABLE miban_commissions(id INTEGER,order_id TEXT,status TEXT);
    CREATE TABLE miban_d04_receipt_extensions(actor_id INTEGER,request_id TEXT,order_id TEXT,input_hash TEXT,before_deadline_ms INTEGER,after_deadline_ms INTEGER,reason TEXT,response_json TEXT,created_at_ms INTEGER,PRIMARY KEY(actor_id,request_id));
  `);
  f.run("UPDATE miban_orders SET autoConfirmAt=?", [new Date(helperNow - 1000).toISOString()]);
  const a = createMibanAftersaleItemsService({ connection: async () => f, prepare: async () => {}, sync: async () => {}, inventory: applyMibanAftersaleInventoryBridgeInTransaction });
  const service = createMibanD04ReceiptService({ connection: async () => f, now: () => helperNow });
  const input = { orderId: "10", requestId: helperUuid(90), expectedDeadlineMs: helperNow - 1000, newDeadlineMs: helperNow + 86400000, reason: "fiction-only: buyer reports not received; platform manually approves" };
  return { f, a, service, input };
}
async function lockAndCheck(f: Phase3HelperFixture) {
  return f.transaction(async () => {
    await f.execute("SELECT * FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", ["10"]);
    return hasOpenMibanD04ReceiptDisputeInTransaction(f, 10);
  });
}
async function actualReplacement() {
  const v = fixture(); const { f, a } = v;
  expect((await f.capture()).verified).toBe(true);
  let c = await a.submit({ id: 1 }, { orderId: "10", orderNo: "MB10", kind: "replacement", items: [{ lineKey: f.lineKey, quantity: 2 }], reason: "fiction-only replacement", requestId: helperUuid(11) });
  const command = (r: any, action: any, n: number, extra: any = {}) => ({ orderId: "10", caseId: r.id, expectedVersion: r.version, action, requestId: helperUuid(n), ...extra });
  c = await a.command({ id: 2 }, command(c, "approve", 12, { supplierId: 3, evidence: "fiction-only approval" }));
  c = await a.command({ id: 2 }, command(c, "ship", 13, { supplierId: 3, evidence: "fiction-only shipment", trackingCompany: "fiction-only carrier", trackingNo: "NEWTRACK" }));
  return { ...v, c, command };
}

/** Apply the submitted contextual patch IN MEMORY to actual existing source.
 * This exercises proposed core changes without modifying shared repository files.
 * It is not an assertion that root/schema/UI have been wired or deployed. */
function patchedSource(file: string) {
  const current = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  // Unified integrator can run the exact same tests against actual merged source.
  if (file === "server/miban-order-auto-confirm.ts" && current.includes("params.disputeCheck ?? hasOpenMibanD04ReceiptDisputeInTransaction") && current.includes("receiptSource = 'expiry'")) return current;
  if (file === "server/miban-inventory-safety.ts" && current.includes("receiptSource = 'buyer'")) return current;
  const source = current.split("\n");
  const patch = readFileSync("/home/ubuntu/miban-platform-architecture-implementation-20261128/D04-integration.patch", "utf8");
  const start = patch.indexOf(`--- a/${file}\n`); expect(start).toBeGreaterThanOrEqual(0);
  const next = patch.indexOf("\n--- a/", start + 1);
  const lines = patch.slice(start, next === -1 ? undefined : next).split("\n").slice(2);
  const out: string[] = []; let cursor = 0;
  for (let n = 0; n < lines.length; n++) {
    const h = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(lines[n]);
    if (!h) continue;
    const offset = Number(h[1]) - 1; out.push(...source.slice(cursor, offset)); cursor = offset;
    while (n + 1 < lines.length && !lines[n + 1].startsWith("@@")) {
      const line = lines[++n]; if (!line) continue;
      if (line[0] === " " || line[0] === "-") { expect(source[cursor]).toBe(line.slice(1)); cursor++; }
      if (line[0] === " " || line[0] === "+") out.push(line.slice(1));
    }
  }
  return out.concat(source.slice(cursor)).join("\n");
}
function autoCore() {
  const source = patchedSource("server/miban-order-auto-confirm.ts").replace(/^import .*;\n/gm, "");
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
  const exports: any = {};
  new Function("exports", "getDbTransactionConnection", "hasOpenMibanD04ReceiptDisputeInTransaction", "syncMibanOrderOperationsInTransaction", js)(exports, external.forbidden, hasOpenMibanD04ReceiptDisputeInTransaction, async () => {});
  return exports.autoConfirmMibanOrder;
}
function autoConnection(f: Phase3HelperFixture) {
  return { execute: (sql: string, values: any[] = []) => f.execute(sql, values.map(v => v instanceof Date ? v.toISOString() : v)), beginTransaction: () => f.beginTransaction(), commit: () => f.commit(), rollback: () => f.rollback(), release: () => f.release() };
}

describe("D04 自动收货真实逐行争议与共同终局", () => {
  it("没有争议仅同executor SELECT且锁同订单，不创建表", async () => {
    const { f } = fixture(); expect(await lockAndCheck(f)).toBe(false);
    expect(f.trace.every(t => t.executor === f && t.inTransaction && t.sql.startsWith("SELECT"))).toBe(true);
    expect(f.trace[0].sql).toContain("FOR UPDATE");
    expect(f.trace.some(t => t.sql.includes("miban_aftersale_item_cases"))).toBe(true);
  });
  it.each(["pending", "approved", "returning", "accepted", "shipped", "unknown"])("仅有新逐行%s案仍保护", async status => {
    const { f } = fixture(); f.run("INSERT INTO miban_aftersale_item_cases(order_id,status,active_order_id) VALUES('10',?,'10')", [status]);
    expect(await lockAndCheck(f)).toBe(true); expect(f.all("SELECT status FROM miban_orders")[0].status).toBe("shipped");
  });
  it.each(["miban_aftersale_requests", "miban_aftersale_cases", "miban_aftersale_item_cases"])("缺%s拒绝自动收货", async table => {
    const { f } = fixture(); f.sql.exec(`DROP TABLE ${table}`);
    await expect(lockAndCheck(f)).rejects.toThrow(); expect(f.lifecycle).toContain("ROLLBACK");
  });
  it("原旧售后仅rejected明确关闭，其余继续保护", async () => {
    const { f } = fixture(); f.run("INSERT INTO miban_aftersale_requests VALUES(1,'10','completed')"); expect(await lockAndCheck(f)).toBe(true);
    f.run("UPDATE miban_aftersale_requests SET status='rejected'"); expect(await lockAndCheck(f)).toBe(false);
  });
  it("refunded标签无冻结或真实退款证据仍保护", async () => {
    const { f } = fixture(); f.run("INSERT INTO miban_aftersale_item_cases(order_id,status) VALUES('10','refunded')"); expect(await lockAndCheck(f)).toBe(true);
  });
  it("真实A→bridge→D已补发未received保护，received真实终局才放行", async () => {
    const { f, a, c, command } = await actualReplacement(); expect(await lockAndCheck(f)).toBe(true);
    await a.command({ id: 1 }, command(c, "received", 14)); expect(await lockAndCheck(f)).toBe(false);
    expect(f.all("SELECT trackingNo FROM miban_orders")[0].trackingNo).toBe("OLDTRACK");
  });
  it.each(["movement", "audit", "entry", "digest"])("真实received后%s损坏继续保护", async mode => {
    const { f, a, c, command } = await actualReplacement(); await a.command({ id: 1 }, command(c, "received", 14));
    if (mode === "movement") f.run("DELETE FROM miban_inventory_aftersale_movements");
    if (mode === "audit") f.run("DELETE FROM miban_inventory_audits");
    if (mode === "entry") f.run("DELETE FROM ai_wallet_asset_entries");
    if (mode === "digest") f.run("UPDATE miban_inventory_aftersale_movements SET input_hash='wrong'");
    expect(await lockAndCheck(f)).toBe(true);
  });
  it("补丁内真实auto函数默认guard拒绝仅新案，无替身guard", async () => {
    const { f } = fixture(); f.run("INSERT INTO miban_aftersale_item_cases(order_id,status) VALUES('10','shipped')");
    expect(await autoCore()({ orderId: 10, now: new Date(helperNow), connectionFactory: async () => autoConnection(f) })).toMatchObject({ confirmed: false, protectedByDispute: true });
    expect(f.all("SELECT receiptSource,status FROM miban_orders")[0]).toMatchObject({ status: "shipped", receiptSource: null });
  });
  it("补丁内auto写入expiry及epoch毫秒，晚sync失败同事务回滚", async () => {
    const { f } = fixture(); const auto = autoCore();
    await expect(auto({ orderId: 10, now: new Date(helperNow), connectionFactory: async () => autoConnection(f), syncPhase2: async () => { throw new Error("fiction-only late sync failure"); } })).rejects.toThrow("late sync failure");
    expect(f.all("SELECT status,receiptSource FROM miban_orders")[0]).toMatchObject({ status: "shipped", receiptSource: null });
    expect(await auto({ orderId: 10, now: new Date(helperNow), connectionFactory: async () => autoConnection(f) })).toMatchObject({ confirmed: true });
    expect(f.all("SELECT receiptSource,receiptConfirmedAtMs FROM miban_orders")[0]).toMatchObject({ receiptSource: "expiry", receiptConfirmedAtMs: helperNow });
  });
  it("已延期订单扫描旧候选不能提前自动收货", async () => {
    const { f, service, input } = fixture(); await service.extend({ id: 9 }, input);
    expect(await autoCore()({ orderId: 10, now: new Date(helperNow), connectionFactory: async () => autoConnection(f) })).toMatchObject({ confirmed: false });
  });
  it("补丁本人确认函数复核身份与归属并写buyer，不触碰库存", async () => {
    const { f } = fixture(); const source = patchedSource("server/miban-inventory-safety.ts");
    const section = source.slice(source.indexOf("export async function lockMibanOrderInTransaction"), source.indexOf("export async function updateMibanOrderAddressInTransaction"));
    const js = ts.transpileModule(section, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
    const exports: any = {}; new Function("exports", "TRPCError", "readCurrentMibanActor", "rowsOf", "conflict", js)(exports, Error, readCurrentMibanActor, (v: any) => v, (m: string) => { throw new Error(m); });
    await f.transaction(() => exports.confirmMibanReceiptInTransaction(f, 10, 1));
    expect(f.all("SELECT receiptSource,status FROM miban_orders")[0]).toMatchObject({ status: "delivered", receiptSource: "buyer" });
    expect(f.trace.some(t => /^UPDATE miban_limited/.test(t.sql))).toBe(false);
  });
});

describe("D04 当前平台授权人工延期、幂等与审计", () => {
  it("真实延期及审计同事务，当前身份在订单锁前，原发货运单不改", async () => {
    const { f, service, input } = fixture(); const r = await service.extend({ id: 9 }, input);
    expect(r.deadlineMs).toBe(input.newDeadlineMs); expect(typeof r.orderId).toBe("string");
    expect(f.trace[0].sql).toBe("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE");
    expect(f.trace[1].sql).toContain("FOR UPDATE");
    expect(f.trace.every(t => t.inTransaction && t.executor === f)).toBe(true);
    expect(f.all("SELECT * FROM miban_d04_receipt_extensions")).toHaveLength(1);
    expect(f.all("SELECT trackingNo,receiptSource FROM miban_orders")[0]).toMatchObject({ trackingNo: "OLDTRACK", receiptSource: null });
    const d = await service.detail({ id: 1 }, { orderId: "10" }); expect(d.extensions[0].reason).toBe(input.reason);
  });
  it("同UUID恢复原回执只一次审计，先重新授权", async () => {
    const { f, service, input } = fixture(); const r = await service.extend({ id: 9 }, input);
    const start = f.trace.length; expect(await service.extend({ id: 9 }, input)).toEqual(r);
    expect(f.trace[start].sql).toContain("FROM users"); expect(f.trace[start + 1].sql).toContain("FROM miban_orders");
    expect(f.all("SELECT * FROM miban_d04_receipt_extensions")).toHaveLength(1);
  });
  it("原请求完成后平台撤权不能重放", async () => {
    const { f, service, input } = fixture(); await service.extend({ id: 9 }, input); f.run("UPDATE users SET role='parent' WHERE id=9");
    const start = f.trace.length; await expect(service.extend({ id: 9 }, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace.slice(start).some(t => t.sql.includes("request_id=?"))).toBe(false);
  });
  it.each([1, 2])("本人/商家%d不能充当平台批准者", async id => { const { service, input } = fixture(); await expect(service.extend({ id }, input)).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("不相信ctx旧超级管理员role，当前角色拒绝", async () => { const { service, input } = fixture(); const stale = { id: 2, role: "super_admin" }; await expect(service.extend(stale, input)).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("跨买家读取拒绝且只读接口不建表", async () => {
    const { f, service } = fixture(); await expect(service.detail({ id: 2 }, { orderId: "10" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await service.detail({ id: 1 }, { orderId: "10" }); expect(f.trace.every(t => t.sql.startsWith("SELECT"))).toBe(true);
  });
  it("审计缺表或写失败延期全部回滚，不自动退款", async () => {
    const { f, service, input } = fixture(); f.failSource = "INSERT INTO miban_d04_receipt_extensions";
    await expect(service.extend({ id: 9 }, input)).rejects.toThrow("SQL failure");
    expect(Date.parse(f.all("SELECT autoConfirmAt FROM miban_orders")[0].autoConfirmAt)).toBe(input.expectedDeadlineMs);
    expect(f.all("SELECT * FROM miban_d04_receipt_extensions")).toHaveLength(0);
    expect(f.all("SELECT * FROM ai_wallet_asset_entries")).toHaveLength(1);
  });
  it("CAS旧期限拒绝，不能覆盖先前延期", async () => { const { service, input } = fixture(); await service.extend({ id: 9 }, input); await expect(service.extend({ id: 9 }, { ...input, requestId: helperUuid(91) })).rejects.toMatchObject({ code: "CONFLICT" }); });
  it("UUID改内容拒绝，不用新号掩盖结果", async () => { const { service, input } = fixture(); await service.extend({ id: 9 }, input); await expect(service.extend({ id: 9 }, { ...input, reason: "another reason" })).rejects.toMatchObject({ code: "CONFLICT" }); });
  it.each(["delivered", "cancelled", "pending"])("%s不允许延期", async status => { const { f, service, input } = fixture(); f.run("UPDATE miban_orders SET status=?", [status]); await expect(service.extend({ id: 9 }, input)).rejects.toMatchObject({ code: "CONFLICT" }); });
  it.each([0, helperNow, helperNow + 31 * 86400000])("无效新deadline=%d拒绝", async newDeadlineMs => { const { service, input } = fixture(); await expect(service.extend({ id: 9 }, { ...input, newDeadlineMs })).rejects.toThrow(); });
  it("空理由及超范围ID不进入持久化", async () => { const { f, service, input } = fixture(); await expect(service.extend({ id: 9 }, { ...input, reason: " " })).rejects.toThrow(); expect(mibanD04ReceiptExtensionSchema.safeParse({ ...input, orderId: "9007199254741993" }).success).toBe(false); expect(f.trace).toHaveLength(0); });
  it("真实identity guard拒绝viewAs和realUser不一致，无数据库获取", async () => {
    const { f, input } = fixture(); const router = createMibanD04ReceiptRouter({ connection: async () => f });
    for (const context of [{ user: { id: 9 }, realUser: { id: 2 } }, { user: { id: 9 }, isViewingAs: true }]) {
      await expect(router.createCaller(context as any).extend(input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect(f.trace).toHaveLength(0);
  });
});

describe("D04 准确确认来源展示", () => {
  it.each(["buyer", "expiry"])("新%s来源可证时间与标签，不声称承运商签收", source => {
    const r = mibanD04ReceiptPresentation({ status: "delivered", receiptSource: source, receiptConfirmedAtMs: String(helperNow) });
    expect(r.source).toBe(source); expect(r.confirmedAtMs).toBe(helperNow); expect(r.note).toContain("不等于承运商签收");
  });
  it.each([null, undefined, "carrier", "buyer"])("历史/无时间来源%s不猜", receiptSource => {
    expect(mibanD04ReceiptPresentation({ status: "delivered", receiptSource }).source).toBe("unknown");
  });
  it("真实来源组件SSR显示历史待核对，不凭旧confirmedAt猜来源", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { MibanArchitectureD04ReceiptSource } = await import("../client/src/pages/miban/MibanArchitectureD04Receipt");
    const history = renderToStaticMarkup(createElement(MibanArchitectureD04ReceiptSource, { order: { status: "delivered" } }));
    expect(history).toContain("确认来源待核对"); expect(history).toContain("不等于承运商签收证明");
    for (const receiptSource of ["buyer", "expiry"]) {
      const html = renderToStaticMarkup(createElement(MibanArchitectureD04ReceiptSource, { order: { status: "delivered", receiptSource, receiptConfirmedAtMs: helperNow } }));
      expect(html).toContain(receiptSource === "buyer" ? "本人确认收货" : "到期自动确认收货");
      expect(html).not.toContain("已送达");
    }
  });
  it("延期前端未知结果保留原UUID和输入，只读核对不能换号提交", () => {
    const source = readFileSync(new URL("../client/src/pages/miban/MibanArchitectureD04Receipt.tsx", import.meta.url), "utf8");
    expect(source).toContain("setUnresolved(original)");
    expect(source).toContain("if (!ready || pending || unresolved ||");
    expect(source).toContain("e.requestId === unresolved.requestId");
    expect(source).toContain("只读核对原请求结果");
    expect(source).toContain("disabled={pending || !ready || !!unresolved}");
  });
});
