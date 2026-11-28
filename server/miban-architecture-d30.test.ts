import { describe, it, expect, vi } from "vitest";
const external = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("NETWORK/REAL DB FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: external.forbidden, getDbConnection: external.forbidden, getDb: external.forbidden, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "D30-isolated-fiction-only" } }));
import { createD30DispatchService, createD30DispatchRouter, ensureD30DispatchInfrastructure, freezeD30OrderIngredientsInTransaction } from "./miban-architecture-d30";
import { freezeD30DispatchPromise, d30BeijingDayEnd, assessD30Dispatch, emptyD30State, d30CommandSchema, d30StateSchema, d30DispatchPromiseSchema, type D30Command } from "../shared/miban-architecture-d30";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { readFileSync } from "node:fs";
import { MIBAN_D30_DDL } from "../drizzle/miban-architecture-d30-schema";
const at = 1795834800000;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const buyer = { id: 1, role: "parent" }, supplier = { id: 2, role: "parent" }, admin = { id: 9, role: "super_admin" };
const terms = { ordinary: { afterPaymentHours: 24, basis: "carrier_collected" as const }, subscription: { calendarDaysAfterScheduledDate: 1, basis: "carrier_collected" as const }, publicRuleVersionRef: "虚构D06测试引用，非经营公示" };
const promise = () => freezeD30DispatchPromise({ productKey: "fiction", productBasicsVersion: 4, terms, frozenAtMs: at - 172800000 });
const command = (n: number, action: D30Command["action"] = "note", extra: Partial<D30Command> = {}): D30Command => ({ orderId: "9007199254740993", expectedVersion: 0, requestId: uuid(n), action, evidence: "虚构协商证据，仅隔离测试", ...extra });
function fixture() {
  let state: any = { users: structuredClone([buyer, supplier, admin]), active: 1, member: 1, scope: { supplier_id: 3, source: "new_order" },
    order: { id: "9007199254740993", userId: 1, orderNo: "FICTION10", status: "pending", entered_at_ms: null, trackingNo: "FICTIONTRACK", trackingCompany: "测试快递", ingredients: [{ kind: "limited_product", productKey: "fiction", productBasicsVersion: 4, dispatchPromiseSnapshot: promise() }] },
    negotiation: null, events: [] };
  const trace: { tx: number; sql: string; args: any[] }[] = [];
  const faults = { sql: "", commit: false, rollback: false, release: false, missing: false };
  let counter = 0, tail = Promise.resolve();
  const connection = vi.fn(async () => {
    const tx = ++counter;
    let local: any, unlock: (() => void) | undefined;
    return {
      async beginTransaction() { const previous = tail; tail = new Promise<void>(r => unlock = r); await previous; local = structuredClone(state); trace.push({ tx, sql: "BEGIN", args: [] }); },
      async commit() { trace.push({ tx, sql: "COMMIT", args: [] }); state = local; local = undefined; unlock?.(); if (faults.commit) throw new Error("COMMIT RESPONSE UNCERTAIN"); },
      async rollback() { trace.push({ tx, sql: "ROLLBACK", args: [] }); local = undefined; unlock?.(); if (faults.rollback) throw new Error("ROLLBACK UNCERTAIN"); },
      async release() { trace.push({ tx, sql: "RELEASE", args: [] }); if (faults.release) throw new Error("RELEASE UNCERTAIN"); },
      async execute(raw: string, args: any[] = []) {
        const sql = raw.replace(/\s+/g, " ").trim(), s = local ?? state;
        trace.push({ tx, sql, args }); const r = (v: any) => [structuredClone(v), []];
        if (faults.sql && sql.includes(faults.sql)) throw new Error("FICTION SQL FAILURE");
        if (sql.startsWith("CREATE TABLE")) { if (local) throw new Error("DDL INSIDE BUSINESS TX"); return r({}); }
        if (faults.missing && sql.includes("miban_d30_")) throw Object.assign(new Error("MISSING"), { code: "ER_NO_SUCH_TABLE" });
        if (sql.includes("FROM users")) return r(s.users.filter((u: any) => u.id === args[0]));
        if (sql.includes("FROM miban_d10_exit_plans")) return r([]);
        if (sql.includes("FROM miban_d11_member_capabilities")) return r([{version:"1",member_id:"3001",responsibility:"employee",job_title:"虚构履约责任岗",capabilities_json:JSON.stringify({fulfillment:true,aftersale:false,editBasics:false,inventory:false,export:false,financeConfirm:false,fullAddress:false}),updated_at_ms:at}]);
        if (sql.includes("FROM miban_suppliers")) return r(String(args[0]) === "3" ? [{ id: 3, name:"虚构履约商家", active: s.active }] : []);
        if (sql.includes("FROM miban_supplier_members")) return r(String(args[0]) === "3" && args[1] === 2 ? [{ memberId:"3001", active: s.member }] : []);
        if (sql.includes("FROM miban_orders")) return r(args[0] === s.order.id ? [s.order] : []);
        if (sql.includes("FROM miban_supplier_order_scope")) return r(s.scope ? [s.scope] : []);
        if (sql.includes("FROM miban_product_basics")) return r([]);
        if (sql.startsWith("SELECT") && sql.includes("miban_d30_dispatch_negotiations")) return r(s.negotiation ? [s.negotiation] : []);
        if (sql.startsWith("SELECT") && sql.includes("miban_d30_dispatch_events")) return r(sql.includes("actor_id=?") ? s.events.filter((e: any) => e.actor_id === args[0] && e.request_id === args[1]) : s.events.filter((e: any) => e.order_id === args[0]));
        if (sql.startsWith("INSERT INTO miban_d30_dispatch_negotiations")) { if (s.negotiation) throw new Error("DUPLICATE STATE"); s.negotiation = { order_id: args[0], version: args[1], data_json: args[2], updated_at_ms: args[3] }; return r({ affectedRows: 1 }); }
        if (sql.startsWith("UPDATE miban_d30_dispatch_negotiations")) { if (s.negotiation?.version !== args[4] || s.negotiation?.order_id !== args[3]) return r({ affectedRows: 0 }); Object.assign(s.negotiation, { version: args[0], data_json: args[1], updated_at_ms: args[2] }); return r({ affectedRows: 1 }); }
        if (sql.startsWith("INSERT INTO miban_d30_dispatch_events")) { s.events.push({ id: args[0], actor_id: args[1], request_id: args[2], order_id: args[3], action: args[4], input_hash: args[5], input_json: args[6], before_json: args[7], after_json: args[8], response_json: args[9], created_at_ms: args[10] }); return r({ affectedRows: 1 }); }
        throw new Error(`UNHANDLED D30 SQL: ${sql}`);
      },
    };
  });
  const prepare = vi.fn(() => ensureD30DispatchInfrastructure(connection));
  const service = createD30DispatchService({ connection, prepare, now: () => at });
  const router = createD30DispatchRouter({ connection, prepare, now: () => at });
  return { get state() { return state; }, connection, prepare, trace, faults, service, router };
}
const ctx = (user: any, extra: any = {}) => ({ user, realUser: user, isViewingAs: false, isGuest: false, req: {}, res: {}, ...extra } as any);
describe("D30 explicit promise and epoch semantics", () => {
  it("no ordinary or subscription promise stays unknown rather than internal hours", () => {
    const p = freezeD30DispatchPromise({ productKey: "fiction", productBasicsVersion: 0, frozenAtMs: at });
    expect(p.deadlineAtMs).toBeNull(); expect(p.basis).toBeNull();
    expect(assessD30Dispatch(p, emptyD30State("10"), { nowMs: at + 31536000000, enteredAtMs: null, trackingNo: null, trackingCompany: null }).status).toBe("unknown");
  });
  it("ordinary hours and version frozen without mutating original policy", () => {
    const input = structuredClone(terms), p = freezeD30DispatchPromise({ productKey: "fiction", productBasicsVersion: 4, terms: input, frozenAtMs: at });
    expect(p.deadlineAtMs).toBe(at + 86400000); input.ordinary.afterPaymentHours = 10; expect(p.terms.ordinary?.afterPaymentHours).toBe(24); expect(p.productBasicsVersion).toBe(4); expect(p.deadlineMeaning).toBe("dispatch_not_delivery");
  });
  it("each subscription period derives explicit Beijing natural-day end", () => {
    const p = freezeD30DispatchPromise({ productKey: "fiction", productBasicsVersion: 4, terms, frozenAtMs: at, periodIndex: 2, scheduledDate: "2026-12-01" });
    expect(p.kind).toBe("subscription"); expect(p.periodIndex).toBe(2); expect(p.deadlineAtMs).toBe(Date.parse("2026-12-02T23:59:59.999+08:00"));
    expect(d30BeijingDayEnd("2026-12-01", 0)).toBe(Date.parse("2026-12-01T23:59:59.999+08:00"));
  });
  it.each(["2026-02-30", "2026-13-01", "2026-1-01", "", "bad"])("rejects invalid schedule %s without guessing", date => expect(() => d30BeijingDayEnd(date, 0)).toThrow());
  it("configured subscription without period date fails closed", () => expect(() => freezeD30DispatchPromise({ productKey: "fiction", productBasicsVersion: 4, terms, frozenAtMs: at, periodIndex: 1 })).toThrow("计划日期"));
  it("tracking entered not mistaken for collection or delivery", () => {
    const p = promise(), state = emptyD30State("10"), observed = { nowMs: at, enteredAtMs: p.deadlineAtMs! - 1000, trackingNo: "FICTIONTRACK", trackingCompany: "测试快递" };
    expect(assessD30Dispatch(p, state, observed).status).toBe("overdue_unverified");
    expect(assessD30Dispatch({ ...p, basis: "tracking_entered" }, state, observed).status).toBe("on_time");
    state.collection = { trackingCompany: "测试快递", trackingNo: "FICTIONTRACK", collectedAtMs: p.deadlineAtMs! + 1000, evidence: "虚构揽收", actorId: 2 };
    expect(assessD30Dispatch(p, state, observed).status).toBe("late");
    expect(assessD30Dispatch(p, state, { ...observed, trackingNo: "CHANGEDTRACK" }).dispatchAtMs).toBeNull();
  });
  it("pending extension never changes deadline; accepted preserves original", () => {
    const p = promise(), state = emptyD30State("10"); state.proposals.push({ id: uuid(1), actorId: 2, evidence: "虚构", deadlineAtMs: at + 86400000, status: "pending" });
    const obs = { nowMs: at, enteredAtMs: null, trackingNo: null, trackingCompany: null };
    expect(assessD30Dispatch(p, state, obs).deadlineAtMs).toBe(p.deadlineAtMs);
    Object.assign(state.proposals[0], { status: "accepted", acceptedBy: 1, acceptedAtMs: at, acceptanceEvidence: "本人同意" });
    expect(assessD30Dispatch(p, state, obs)).toMatchObject({ deadlineAtMs: at + 86400000, originalDeadlineAtMs: p.deadlineAtMs, status: "pending" });
  });
  it("18-place original asset text preserved, Number coercion and policy fields rejected", () => {
    const compensation = { assetCode: "ETH", amount: "9007199254740993.000000000000000001", responsibleParty: "supplier", responsibilityRef: "虚构责任", approvalEvidence: "虚构审批" };
    expect(d30CommandSchema.parse(command(1, "approve_compensation", { compensation: compensation as any })).compensation?.amount).toBe(compensation.amount);
    expect(() => d30CommandSchema.parse(command(1, "approve_compensation", { compensation: { ...compensation, amount: 1 } as any }))).toThrow();
    expect(() => d30CommandSchema.parse(command(1, "note", { compensation: compensation as any }))).toThrow();
    expect(() => d30DispatchPromiseSchema.parse({ ...terms, penaltyCny: 10 })).toThrow();
    expect(() => d30CommandSchema.parse(command(1, "approve_compensation", { compensation: { ...compensation, amount: "0.0000000000000000001" } as any }))).toThrow();
  });
});
describe("D30 same executor persistence and current authorization", () => {
  it("real identity guard rejects viewAs before connection access", async () => {
    const f = fixture(); await expect(f.router.createCaller(ctx(buyer, { isViewingAs: true })).detail({ orderId: f.state.order.id })).rejects.toThrow("身份代入");
    expect(f.connection).not.toHaveBeenCalled();
  });
  it.each(["wrongBuyer", "memberRevoked", "supplierInactive", "crossSupplier", "missingCurrentActor"])("denies %s before prepare or writes", async mode => {
    const f = fixture(); let actor = supplier; let input = command(1, "note", { supplierId: 3 });
    if (mode === "wrongBuyer") { actor = { id: 5, role: "super_admin" }; f.state.users.push({ id: 5, role: "parent" }); input = command(1); }
    if (mode === "memberRevoked") f.state.member = 0;
    if (mode === "supplierInactive") f.state.active = 0;
    if (mode === "crossSupplier") input.supplierId = 8;
    if (mode === "missingCurrentActor") f.state.users = [];
    await expect(f.service.command(actor, input)).rejects.toThrow(); expect(f.prepare).not.toHaveBeenCalled(); expect(f.state.events).toHaveLength(0);
  });
  it("stale ctx admin role cannot approve compensation or bootstrap", async () => {
    const f = fixture(); f.state.users.find((u: any) => u.id === 9).role = "parent";
    await expect(f.service.command(admin, command(1, "review"))).rejects.toThrow(); expect(f.prepare).not.toHaveBeenCalled();
  });
  it("wrong action buyer cannot create tables by posing as merchant", async () => {
    const f = fixture(); await expect(f.service.command(buyer, command(1, "propose_extension", { deadlineAtMs: at + 86400000 }))).rejects.toThrow(); expect(f.prepare).not.toHaveBeenCalled();
  });
  it("preflight rollback and release precede outside-transaction DDL", async () => {
    const f = fixture(); const result = await f.service.command(supplier, command(1, "note", { supplierId: 3 })); expect(result.version).toBe(1);
    const ddl = f.trace.findIndex(t => t.sql.startsWith("CREATE TABLE"));
    expect(f.trace.slice(0, ddl).map(t => t.sql)).toContain("ROLLBACK"); expect(f.trace.slice(0, ddl).at(-1)?.sql).toBe("RELEASE");
    const write = f.trace.find(t => t.sql.startsWith("INSERT INTO miban_d30_dispatch_negotiations"))!;
    expect(f.trace.filter(t => t.tx === write.tx)[1].sql).toContain("FROM users");
    expect(f.trace.filter(t => /^(INSERT|UPDATE)/.test(t.sql)).every(t => t.tx === write.tx)).toBe(true); expect(f.state.order.ingredients[0].dispatchPromiseSnapshot).toEqual(promise());
  });
  it.each(["rollback", "release"] as const)("failed preflight %s blocks DDL", async fault => {
    const f = fixture(); f.faults[fault] = true;
    await expect(f.service.command(buyer, command(1))).rejects.toThrow("回滚或释放"); expect(f.prepare).not.toHaveBeenCalled(); expect(f.state.events).toHaveLength(0);
  });
  it("unknown promise permits notes not inferred extension", async () => {
    const f = fixture(); f.state.order.ingredients[0].dispatchPromiseSnapshot = freezeD30DispatchPromise({ productKey: "fiction", productBasicsVersion: 4, frozenAtMs: at });
    await expect(f.service.command(supplier, command(1, "propose_extension", { supplierId: 3, deadlineAtMs: at + 86400000 }))).rejects.toThrow("无可验证");
    expect((await f.service.command(buyer, command(2))).version).toBe(1);
  });
  it("different buyer本人 accepts exact pending proposal; no platform auto-consent", async () => {
    const f = fixture(); const p = await f.service.command(supplier, command(1, "propose_extension", { supplierId: 3, deadlineAtMs: at + 86400000 }));
    expect(p.proposals[0].status).toBe("pending");
    await expect(f.service.command(admin, command(2, "accept_extension", { expectedVersion: 1, proposalId: uuid(1) }))).rejects.toThrow();
    const result = await f.service.command(buyer, command(3, "accept_extension", { expectedVersion: 1, proposalId: uuid(1) }));
    expect(result.proposals[0]).toMatchObject({ status: "accepted", acceptedBy: 1, acceptedAtMs: at });
    const detail = await f.service.detail(buyer, { orderId: f.state.order.id }); expect(detail.assessments[0]).toMatchObject({ status: "pending", originalDeadlineAtMs: promise().deadlineAtMs });
  });
  it("CAS stale consent and superseded proposal rejected; refusal retains original deadline", async () => {
    const f = fixture(); await f.service.command(supplier, command(1, "propose_extension", { supplierId: 3, deadlineAtMs: at + 86400000 }));
    await expect(f.service.command(buyer, command(2, "accept_extension", { proposalId: uuid(1) }))).rejects.toThrow("版本变化");
    await f.service.command(supplier, command(3, "propose_extension", { supplierId: 3, expectedVersion: 1, deadlineAtMs: at + 172800000 }));
    await expect(f.service.command(buyer, command(4, "accept_extension", { expectedVersion: 2, proposalId: uuid(1) }))).rejects.toThrow("失效");
    const refused = await f.service.command(buyer, command(5, "reject_extension", { expectedVersion: 2, proposalId: uuid(3) })); expect(refused.proposals[1].status).toBe("rejected");
    expect((await f.service.detail(buyer, { orderId: f.state.order.id })).assessments[0].deadlineAtMs).toBe(promise().deadlineAtMs);
  });
  it.each(["member", "owner", "actor"])("idempotent replay reauthorizes %s", async mode => {
    const f = fixture(), input = command(1, "note", { supplierId: 3 }); await f.service.command(supplier, input);
    if (mode === "member") f.state.member = 0;
    if (mode === "owner") f.state.scope.supplier_id = 4;
    if (mode === "actor") f.state.users = f.state.users.filter((u: any) => u.id !== 2);
    await expect(f.service.command(supplier, input)).rejects.toThrow(); expect(f.state.events).toHaveLength(1);
  });
  it("same UUID returns original receipt; changed hash denied", async () => {
    const f = fixture(), input = command(1); const result = await f.service.command(buyer, input);
    expect(await f.service.command(buyer, input)).toEqual(result); expect(f.state.events).toHaveLength(1);
    await expect(f.service.command(buyer, { ...input, evidence: "different" })).rejects.toThrow("UUID");
  });
  it("same UUID concurrent fictional transactions serialize one event", async () => {
    const f = fixture(), input = command(1); const all = await Promise.all([f.service.command(buyer, input), f.service.command(buyer, input), f.service.command(buyer, input)]);
    expect(all).toEqual([all[0], all[0], all[0]]); expect(f.state.events).toHaveLength(1); expect(f.state.negotiation.version).toBe(1);
  });
  it("member revoke between preflight and actual tx denied", async () => {
    const f = fixture(); const service = createD30DispatchService({ connection: f.connection, prepare: async () => { f.state.member = 0; }, now: () => at });
    await expect(service.command(supplier, command(1, "note", { supplierId: 3 }))).rejects.toThrow(); expect(f.state.events).toHaveLength(0);
  });
  it("collection requires exact current waybill, past time, and does not change order", async () => {
    const f = fixture(), original = structuredClone(f.state.order);
    await expect(f.service.command(supplier, command(1, "record_collection", { supplierId: 3, trackingNo: "WRONGTRACK", trackingCompany: "测试快递", collectedAtMs: at - 1 }))).rejects.toThrow("当前运单");
    await expect(f.service.command(supplier, command(2, "record_collection", { supplierId: 3, trackingNo: "FICTIONTRACK", trackingCompany: "测试快递", collectedAtMs: at + 1 }))).rejects.toThrow("当前运单");
    const result = await f.service.command(supplier, command(3, "record_collection", { supplierId: 3, trackingNo: "FICTIONTRACK", trackingCompany: "测试快递", collectedAtMs: at - 1 })); expect(result.collection?.collectedAtMs).toBe(at - 1); expect(f.state.order).toEqual(original);
    f.state.order.trackingNo = "CORRECTEDTRACK";
    expect((await f.service.detail(buyer, { orderId: f.state.order.id })).assessments[0].dispatchAtMs).toBeNull();
  });
  it("platform compensation records 18 decimals and liability only, never fund write", async () => {
    const f = fixture(); const result = await f.service.command(admin, command(1, "approve_compensation", { compensation: { assetCode: "ETH", amount: "9007199254740993.000000000000000001", responsibleParty: "supplier", responsibilityRef: "虚构经核对责任", approvalEvidence: "虚构审批" } }));
    expect(result.compensation).toMatchObject({ amount: "9007199254740993.000000000000000001", paymentStatus: "not_executed", approvedBy: 9 });
    expect(f.trace.some(t => /wallet|balance|refund|commission|SET status/.test(t.sql))).toBe(false);
    await expect(f.service.command(admin, command(2, "approve_compensation", { expectedVersion: 1, compensation: result.compensation! }))).rejects.toThrow();
  });
  it("pending proposal blocks platform resolve instead of consenting", async () => {
    const f = fixture(); await f.service.command(supplier, command(1, "propose_extension", { supplierId: 3, deadlineAtMs: at + 86400000 }));
    await expect(f.service.command(admin, command(2, "resolve", { expectedVersion: 1 }))).rejects.toThrow("未回复"); expect(f.state.events).toHaveLength(1);
  });
  it("audit late failure rolls back business record too", async () => {
    const f = fixture(); f.faults.sql = "INSERT INTO miban_d30_dispatch_events";
    await expect(f.service.command(buyer, command(1))).rejects.toThrow("SQL FAILURE"); expect(f.state.negotiation).toBeNull(); expect(f.state.events).toHaveLength(0);
  });
  it("uncertain commit preserves original number for read-only recovery, no auto retry", async () => {
    const f = fixture(); f.faults.commit = true;
    await expect(f.service.command(buyer, command(1))).rejects.toThrow("保留原UUID"); expect(f.state.events).toHaveLength(1);
    f.faults.commit = false;
    expect((await f.service.detail(buyer, { orderId: f.state.order.id })).events[0].requestId).toBe(uuid(1));
    expect(f.state.events).toHaveLength(1);
  });
  it("read missing tables reports unknown initialization, SQL errors don't fake empty", async () => {
    const f = fixture(); f.faults.missing = true;
    expect((await f.service.detail(buyer, { orderId: f.state.order.id })).storage).toBe("not_initialized");
    expect(f.trace.some(t => /^(CREATE|INSERT|UPDATE)/.test(t.sql))).toBe(false); expect(f.prepare).not.toHaveBeenCalled();
    f.faults.missing = false; f.faults.sql = "miban_d30_dispatch_negotiations";
    await expect(f.service.detail(buyer, { orderId: f.state.order.id })).rejects.toThrow("SQL FAILURE");
  });
  it("default isolated service refuses before external connection access", async () => {
    const service = createD30DispatchService();
    await expect(service.detail(buyer, { orderId: "10" })).rejects.toThrow("隔离环境");
    await expect(ensureD30DispatchInfrastructure()).rejects.toThrow("隔离环境");
    expect(external.forbidden).not.toHaveBeenCalled();
  });
  it("missing supplier scope accepts本人 complaint notes, rejects arbitrary merchants", async () => {
    const f = fixture(); f.state.scope = null; f.state.order.ingredients = [{ kind: "legacy" }];
    const own = await f.service.detail(buyer, { orderId: f.state.order.id });
    expect(own.promises).toHaveLength(0); expect(own.supplierId).toBeNull();
    expect((await f.service.command(buyer, command(1))).version).toBe(1);
    await expect(f.service.detail(supplier, { orderId: f.state.order.id, supplierId: 3 })).rejects.toThrow();
    expect((await f.service.command(admin, command(2, "review", { expectedVersion: 1 }))).version).toBe(2);
  });
  it("tampered original UUID response cannot cross order or version", async () => {
    const f = fixture(); const input = command(1); await f.service.command(buyer, input);
    const response = JSON.parse(f.state.events[0].response_json); response.orderId = "99";
    f.state.events[0].response_json = JSON.stringify(response);
    await expect(f.service.command(buyer, input)).rejects.toThrow("回执");
    expect(f.state.events).toHaveLength(1);
  });
  it("deadline cannot shorten agreed promise or move to past", async () => {
    const f = fixture();
    await expect(f.service.command(supplier, command(1, "propose_extension", { supplierId: 3, deadlineAtMs: at - 1 }))).rejects.toThrow("延期应晚于");
    expect(f.state.negotiation).toBeNull(); expect(f.state.events).toHaveLength(0);
  });
  it("corrupt accepted state cannot create fictitious consent", () => {
    const s = emptyD30State("10"); s.proposals.push({ id: uuid(1), actorId: 2, deadlineAtMs: at, evidence: "fiction", status: "accepted" });
    expect(() => d30StateSchema.parse(s)).toThrow("同意/拒绝");
  });
  it("same checkout executor freezes current version; mismatch blocks, not new connection", async () => {
    const f = fixture(), db = await f.connection(); await db.beginTransaction(); const p = mibanLimitedProducts[0];
    const ingredients = [{ kind: "limited_product", productKey: p.key, skuId: p.skus[0].id, productBasicsVersion: 0 }];
    const result = JSON.parse(await freezeD30OrderIngredientsInTransaction(db, { ingredients }, at));
    expect(result[0].dispatchPromiseSnapshot).toMatchObject({ productKey: p.key, productBasicsVersion: 0, deadlineAtMs: null, frozenAtMs: at });
    await expect(freezeD30OrderIngredientsInTransaction(db, { ingredients: [{ ...ingredients[0], productBasicsVersion: 1 }] }, at)).rejects.toThrow("版本变化");
    await db.rollback(); await db.release(); expect(f.connection).toHaveBeenCalledTimes(1);
  });
  it("schema only own D30 persistence; no funds or legacy alterations", () => {
    expect(MIBAN_D30_DDL).toHaveLength(2); expect(MIBAN_D30_DDL.every(s => s.startsWith("CREATE TABLE IF NOT EXISTS miban_d30_"))).toBe(true);
    const serviceSource = readFileSync(new URL("./miban-architecture-d30.ts", import.meta.url), "utf8");
    expect(serviceSource).not.toMatch(/debit|credit|setInterval|fetch\(/); expect(serviceSource).toContain("UNIX_TIMESTAMP(shippedAt)*1000");
    expect(external.forbidden).not.toHaveBeenCalled();
  });
});
