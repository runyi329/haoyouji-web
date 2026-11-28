import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
// DB transport is fail-closed. Identity guard and current actor SQL are NOT mocked.
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("D13禁止真实数据库"); }, setCurrentIsGuest: vi.fn(), getActiveZidingLoginBlock: vi.fn(async () => null) }));
import { createMibanD13Service, createMibanD13Router, prepareMibanD13Infrastructure, assertMibanD13NewOrdersAllowedInTransaction, type D13Connection } from "./miban-architecture-d13";
import { d13CreateSchema, d13CommandSchema, d13MerchantProjection, d13PublicProjection, type D13Case } from "../shared/miban-architecture-d13";
import { MIBAN_D13_DDL } from "./miban-architecture-d13-schema";

const now = Date.parse("2026-11-28T09:00:00.000Z");
const owner = { id: 1 }, merchant = { id: 2 }, independent = { id: 3 }, outsider = { id: 4 }, adminMember = { id: 5 };
const caseId = "8c513c87-c715-41ed-942c-3c00e6c95a2d";
const profile = { legalName: "隔离fixture销售企业", entityType: "company", unifiedCreditCode: "91350100M000100Y43", businessAddress: "虚构经营地址",
  qualifications: [{ name: "fixture资质", reference: "PROFILE-PRIVATE", validFrom: "2020-01-01", validUntil: "2099-12-31", productKeys: [] }], qualificationsNotApplicableReason: null, reviewStatus: "approved", reviewNote: "fixture非真实经营证据",
  aftersalesContact: { name: "fixture售后", phone: "400-123-4567", email: null, serviceHours: "工作日" } };
function input(overrides: Record<string, unknown> = {}) { return { supplierId: "10", reviewerId: "3", requestId: randomUUID(), title: "fixture监督案件", rule: { reference: "RULE-REAL-REF", version: "2026-v1", clause: "待人工核对真实规则" }, scope: "该商家新单，不代替旧单售后", sources: [{ kind: "merchant_profile", version: 7 }], internalEvidenceRefs: ["PRIVATE-A", "DISCLOSED-B"], disclosedEvidenceRefs: ["DISCLOSED-B"], conditions: [{ id: "c1", text: "核对经营资质" }, { id: "c2", text: "留存整改材料" }], ...overrides }; }
type Event = { actor_id: number; request_id: string; case_id: string; supplier_id: string; action: string; input_hash: string; event_json: string; response_json: string; created_at_ms: number };
class Store {
  state = { roles: { 1: "super_admin", 2: "user", 3: "super_admin", 4: "user", 5: "super_admin" } as Record<number, string>, suppliers: { "10": { id: 10, name: "fixture商家", active: 1 }, "20": { id: 20, name: "other", active: 1 } } as Record<string, { id: number; name: string; active: number }>, members: { "10:2": 1, "10:5": 1 } as Record<string, number>, cases: {} as Record<string, any>, events: [] as Event[], profiles: { "10": { version: 7, profile_json: JSON.stringify(profile), reviewed_by: 1, reviewed_at: now - 1000 } } as Record<string, any>, aftersales: { "9007199254740993": { id: "9007199254740993", order_id: "9007199254740995", supplier_id: "10", status: "pending", version: 2 } } as Record<string, any>, scopes: { "9007199254740995": { supplier_id: "10" } } as Record<string, any> };
  trace: { sql: string; values: unknown[]; inTx: boolean }[] = []; prepares = 0; commits = 0; rollbacks = 0; releases = 0; failOn = ""; missing = ""; failCommit = false; afterPrepare?: () => void;
  factory = async (): Promise<D13Connection> => new Connection(this);
  prepare = async () => { expect(this.trace[this.trace.length - 1]?.inTx).toBe(true); this.prepares++; this.afterPrepare?.(); };
}
class Connection implements D13Connection {
  before?: Store["state"]; inTx = false;
  constructor(private store: Store) {}
  async beginTransaction() { this.before = structuredClone(this.store.state); this.inTx = true; }
  async commit() { if (this.store.failCommit) { this.inTx = false; this.before = undefined; throw new Error("commit ack lost"); } this.store.commits++; this.inTx = false; this.before = undefined; }
  async rollback() { if (this.before) this.store.state = this.before; this.store.rollbacks++; this.inTx = false; }
  release = () => { this.store.releases++; };
  async execute(sql: string, values: unknown[] = []): Promise<unknown> {
    const s = this.store.state; this.store.trace.push({ sql, values, inTx: this.inTx });
    if (this.store.failOn && sql.includes(this.store.failOn)) throw new Error("fixture SQL晚失败");
    if (this.store.missing && sql.includes(this.store.missing)) throw Object.assign(new Error("missing"), { code: "ER_NO_SUCH_TABLE" });
    const result = (data: unknown[]) => [data, []], done = (affectedRows = 1) => [{ affectedRows }, []];
    if (sql.startsWith("SELECT id,role FROM users")) { const id = Number(values[0]); return result(s.roles[id] ? [{ id, role: s.roles[id] }] : []); }
    if (sql.startsWith("SELECT id,name,active FROM miban_suppliers WHERE")) return result(s.suppliers[String(values[0])] ? [s.suppliers[String(values[0])]] : []);
    if (sql.startsWith("SELECT id,name,active FROM miban_suppliers ORDER")) return result(Object.values(s.suppliers));
    if (sql.startsWith("SELECT s.id,s.name,s.active")) return result(Object.values(s.suppliers).filter(x => s.members[`${x.id}:${values[0]}`] === 1));
    if (sql.startsWith("SELECT active FROM miban_supplier_members")) return result([{ active: s.members[`${values[0]}:${values[1]}`] ?? 0 }]);
    if (sql.includes("FROM miban_merchant_profiles")) return result(s.profiles[String(values[0])] ? [s.profiles[String(values[0])]] : []);
    if (sql.includes("FROM miban_aftersale_cases") || sql.includes("FROM miban_aftersale_item_cases")) return result(s.aftersales[String(values[0])] ? [s.aftersales[String(values[0])]] : []);
    if (sql.includes("FROM miban_supplier_order_scope")) return result(s.scopes[String(values[0])] ? [s.scopes[String(values[0])]] : []);
    if (sql.startsWith("SELECT * FROM miban_d13_supervision_cases")) { const c = s.cases[String(values[0])]; return result(c && c.supplier_id === values[1] ? [c] : []); }
    if (sql.startsWith("SELECT id FROM miban_d13_supervision_cases") && sql.includes("block_new_orders=1")) return result(Object.values(s.cases).filter(c => c.supplier_id === values[0] && c.block_new_orders === 1).slice(0, 1));
    if (sql.startsWith("SELECT id FROM miban_d13_supervision_cases")) return result(Object.values(s.cases).filter(c => c.supplier_id === values[0]).sort((a, b) => b.updated_at_ms - a.updated_at_ms).slice(Number(values[2]), Number(values[2]) + Number(values[1])));
    if (sql.startsWith("SELECT data_json FROM miban_d13_supervision_cases")) return result(Object.values(s.cases).filter(c => c.supplier_id === values[0] && JSON.parse(c.data_json).publication).slice(Number(values[1]), Number(values[1]) + 20));
    if (sql.startsWith("SELECT * FROM miban_d13_supervision_events")) return result(s.events.filter(e => e.actor_id === values[0] && e.request_id === values[1]));
    if (sql.startsWith("SELECT case_id,response_json")) return result(s.events.filter(e => e.actor_id === values[0] && e.request_id === values[1] && e.supplier_id === values[2]));
    if (sql.startsWith("SELECT event_json FROM miban_d13_supervision_events")) return result(s.events.filter(e => e.case_id === values[0] && e.supplier_id === values[1]));
    if (sql.startsWith("INSERT INTO miban_d13_supervision_cases")) { s.cases[String(values[0])] = { id: values[0], supplier_id: values[1], status: values[2], version: values[3], block_new_orders: values[4], data_json: values[5], created_at_ms: values[6], updated_at_ms: values[7] }; return done(); }
    if (sql.startsWith("UPDATE miban_d13_supervision_cases")) { const c = s.cases[String(values[5])]; if (!c || c.version !== values[7] || c.supplier_id !== values[6]) return done(0); Object.assign(c, { status: values[0], version: values[1], block_new_orders: values[2], data_json: values[3], updated_at_ms: values[4] }); return done(); }
    if (sql.startsWith("INSERT INTO miban_d13_supervision_events")) { if (s.events.some(e => e.actor_id === values[0] && e.request_id === values[1])) throw new Error("duplicate request"); s.events.push({ actor_id: Number(values[0]), request_id: String(values[1]), case_id: String(values[2]), supplier_id: String(values[3]), action: String(values[4]), input_hash: String(values[5]), event_json: String(values[6]), response_json: String(values[7]), created_at_ms: Number(values[8]) }); return done(); }
    if (sql.startsWith("CREATE TABLE")) { expect(this.inTx).toBe(false); return done(0); }
    throw new Error(`D13未实现SQL fixture: ${sql}`);
  }
}
let store: Store, service: ReturnType<typeof createMibanD13Service>;
let version = 1;
beforeEach(() => { store = new Store(); service = createMibanD13Service({ connection: store.factory, prepare: store.prepare, now: () => now, uuid: () => caseId }); version = 1; });
async function seed(overrides = {}) { return service.create(owner, d13CreateSchema.parse(input(overrides))); }
async function cmd(action: string, overrides: Record<string, unknown> = {}, actor = owner) {
  const raw = { supplierId: "10", caseId, expectedVersion: version, requestId: randomUUID(), action, ...overrides };
  const c = await service.command(actor, d13CommandSchema.parse(raw)); version = c.version; return c;
}
async function notified() { await seed(); await cmd("decide", { measure: "stop_new_orders", emergency: true, reason: "人工核对紧急风险" }); await cmd("notify", { noticeText: "规则、范围、措施；从本案件提交申诉", deliveryChannel: "人工实际送达", deliveryReference: "DELIVERY-PRIVATE", deliveredAtMs: now - 500 }); }
const fulfillment = [{ conditionId: "c1", evidenceRef: "RESTORE-A" }, { conditionId: "c2", evidenceRef: "RESTORE-B" }];
describe("D13真实服务最小生命周期（仅隔离SQL fixture，非真实MySQL证明）", () => {
  it("creates real persisted case snapshot/event and replays exact original response", async () => {
    const raw = d13CreateSchema.parse(input()); const first = await service.create(owner, raw), again = await service.create(owner, raw);
    expect(again).toEqual(first); expect(first.createdAtMs).toBe(now); expect(first.id).toBe(caseId); expect(store.state.events).toHaveLength(1); expect(Object.keys(store.state.cases)).toHaveLength(1);
    expect(first.sourceSnapshots).toEqual([{ kind: "merchant_profile", id: "10", version: 7, status: "approved" }]);
  });
  it("keeps current role and revoked member authorization before replay, not ctx role", async () => {
    const raw = d13CreateSchema.parse(input()); await service.create(owner, raw); store.state.roles[1] = "user";
    await expect(service.create(owner, raw)).rejects.toMatchObject({ code: "FORBIDDEN" });
    store.state.roles[1] = "super_admin"; await cmd("decide", { measure: "rectification", emergency: false, reason: "人工措施" }); await cmd("notify", { noticeText: "告知", deliveryChannel: "人工", deliveryReference: "D", deliveredAtMs: now });
    const appeal = d13CommandSchema.parse({ supplierId: "10", caseId, expectedVersion: version, requestId: randomUUID(), action: "appeal", statement: "当事申诉", evidenceRefs: ["E"] });
    await service.command(merchant, appeal); store.state.members["10:2"] = 0;
    await expect(service.command(merchant, appeal)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("denies platform/member conflicting interest, another merchant, and stale-role after DDL preflight", async () => {
    await expect(service.create(adminMember, d13CreateSchema.parse(input()))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(service.list(merchant, { supplierId: "20", mode: "merchant" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(store.prepares).toBe(0);
    store.afterPrepare = () => { store.state.roles[1] = "user"; };
    await expect(seed()).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(store.state.events).toHaveLength(0);
  });
  it("cannot assign owner or merchant member as independent reviewer", async () => {
    for (const reviewerId of ["1", "2", "5", "99"]) await expect(seed({ reviewerId })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(store.state.events).toHaveLength(0);
  });
  it("checks source versions and explicit aftersale/order supplier ownership while retaining big string IDs", async () => {
    await expect(seed({ sources: [{ kind: "merchant_profile", version: 6 }] })).rejects.toMatchObject({ code: "CONFLICT" });
    const c = await seed({ sources: [{ kind: "aftersale_item", id: "9007199254740993", orderId: "9007199254740995" }] }); expect(c.sourceSnapshots[0].id).toBe("9007199254740993");
    store.state.scopes["9007199254740995"].supplier_id = "20";
    await expect(cmd("decide", { measure: "rectification", emergency: false, reason: "核对" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("fails closed on missing sources and does not reinterpret them as compliant/empty", async () => {
    store.missing = "miban_merchant_profiles";
    await expect(seed()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(store.state.events).toHaveLength(0);
  });
  it("edits only own draft and archives with immutable retained original event and reason", async () => {
    await seed(); const f = d13CreateSchema.parse(input()); const { supplierId: _s, reviewerId: _r, requestId: _q, ...fields } = f;
    await expect(cmd("edit", { fields }, independent)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await cmd("edit", { fields: { ...fields, title: "更新草稿" } }); const c = await cmd("archive", { reason: "人工核对后撤销草稿" });
    expect(c.status).toBe("archived"); expect(JSON.parse(store.state.events[0].response_json).title).toBe("fixture监督案件"); expect(JSON.parse(store.state.events[2].event_json).text).toContain("人工核对后撤销草稿");
    expect(Object.keys(store.state.cases)).toHaveLength(1); await expect(service.detail(merchant, { supplierId: "10", mode: "merchant", caseId })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("enforces independent review, UUID content conflict, stale version, and no automatic order reopening", async () => {
    await notified(); const appeal = await cmd("appeal", { statement: "商家申诉", evidenceRefs: ["APPEAL-PRIVATE"] }, merchant); expect(appeal).not.toHaveProperty("internalEvidenceRefs");
    const body = d13CommandSchema.parse({ supplierId: "10", caseId, action: "review", expectedVersion: version, requestId: randomUUID(), outcome: "overturn", reason: "独立复核证据", evidenceRefs: ["REVIEW-PRIVATE"] });
    await expect(service.command(owner, body)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const c = await service.command(independent, body); version = c.version; expect(c.blockNewOrders).toBe(true); expect(c.status).toBe("reviewed");
    expect(await service.command(independent, body)).toEqual(c);
    await expect(service.command(independent, { ...body, reason: "不同输入" })).rejects.toMatchObject({ code: "CONFLICT" });
    store.state.roles[3] = "user"; await expect(service.command(independent, body)).rejects.toMatchObject({ code: "FORBIDDEN" });
    store.state.roles[3] = "super_admin"; await expect(cmd("publish", { publicText: "公众说明", expectedVersion: 1 })).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("inactive merchant may appeal/restoration but never self approve; restoration preserves D10 inactive state", async () => {
    await notified(); store.state.suppliers["10"].active = 0;
    await cmd("appeal", { statement: "停用商家申诉", evidenceRefs: ["APPEAL"] }, merchant);
    await cmd("review", { outcome: "remediate", reason: "整改后复核", evidenceRefs: ["REVIEW"] }, independent);
    await cmd("request_restoration", { statement: "逐项整改存证", fulfillment }, merchant);
    await expect(cmd("restore", { reason: "自己恢复", verifiedConditions: fulfillment }, merchant)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const c = await cmd("restore", { reason: "独立逐项核验", verifiedConditions: fulfillment }, independent);
    expect(c.status).toBe("resolved"); expect(c.blockNewOrders).toBe(false); expect(store.state.suppliers["10"].active).toBe(0); expect(c.restorationDecision?.profileVersion).toBe(7);
    await expect(cmd("decide", { measure: "rectification", emergency: false, reason: "终局后覆盖" })).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it.each(["missing", "pending", "expired"])("restoration rejects %s qualification instead of guessing compliant", async state => {
    await notified(); await cmd("request_restoration", { statement: "整改", fulfillment }, merchant);
    if (state === "missing") delete store.state.profiles["10"];
    else { const p = structuredClone(profile); if (state === "pending") p.reviewStatus = "pending"; else p.qualifications[0].validUntil = "2020-12-31"; store.state.profiles["10"].profile_json = JSON.stringify(p); }
    await expect(cmd("restore", { reason: "核验", verifiedConditions: fulfillment }, independent)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(store.state.cases[caseId].block_new_orders).toBe(1);
  });
  it("requires complete unique restoration evidence and refuses restoring pending appeal", async () => {
    await notified(); await expect(cmd("request_restoration", { statement: "不完整", fulfillment: [fulfillment[0]] }, merchant)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(cmd("request_restoration", { statement: "重复条件", fulfillment: [fulfillment[0], fulfillment[0]] }, merchant)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await cmd("appeal", { statement: "待复核", evidenceRefs: ["E"] }, merchant);
    await expect(cmd("request_restoration", { statement: "跳过申诉", fulfillment }, merchant)).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("registered notice requires actual nonfuture delivery, no outbound service called", async () => {
    await seed(); await cmd("decide", { measure: "rectification", emergency: false, reason: "措施" });
    await expect(cmd("notify", { noticeText: "告知", deliveryChannel: "实际送达", deliveryReference: "D", deliveredAtMs: now + 1 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(cmd("appeal", { statement: "未告知", evidenceRefs: ["E"] }, merchant)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(store.state.cases[caseId].status).toBe("decided");
  });
  it("case/event late failure rolls back all writes and original before image", async () => {
    await seed(); const old = structuredClone(store.state); store.failOn = "INSERT INTO miban_d13_supervision_events";
    await expect(cmd("decide", { measure: "stop_new_orders", emergency: true, reason: "核验" })).rejects.toThrow("SQL晚失败"); expect(store.state).toEqual(old); expect(store.rollbacks).toBeGreaterThan(0); expect(store.releases).toBeGreaterThan(0);
  });
  it("commit acknowledgement loss reports unknown and original UUID result resolves persisted receipt", async () => {
    const body = d13CreateSchema.parse(input()); store.failCommit = true;
    // preflight ack loss itself must not create a case
    await expect(service.create(owner, body)).rejects.toThrow("提交结果待核对"); expect(store.state.events).toHaveLength(0);
    store.failCommit = false; const c = await service.create(owner, body); expect((await service.result(owner, { supplierId: "10", mode: "platform", requestId: body.requestId })).case).toEqual(c);
    const unknown = await service.result(owner, { supplierId: "10", mode: "platform", requestId: randomUUID() }); expect(unknown).toEqual({ status: "unknown", case: null });
  });
  it("lost business commit ACK retains durable original receipt and does not create another case", async () => {
    const body = d13CreateSchema.parse(input()); store.afterPrepare = () => { store.failCommit = true; };
    await expect(service.create(owner, body)).rejects.toThrow("提交结果待核对");
    expect(store.state.events).toHaveLength(1); expect(Object.keys(store.state.cases)).toHaveLength(1);
    store.failCommit = false; store.afterPrepare = undefined;
    const recovered = await service.result(owner, { supplierId: "10", mode: "platform", requestId: body.requestId });
    expect(recovered.status).toBe("recorded"); expect(recovered.case?.id).toBe(caseId);
    expect(await service.create(owner, body)).toEqual(recovered.case); expect(store.state.events).toHaveLength(1);
  });
  it("DDL initializer only creates empty D13 tables on a released nonbusiness connection", async () => {
    await prepareMibanD13Infrastructure(store.factory);
    expect(store.trace.map(t => t.sql)).toEqual([...MIBAN_D13_DDL]);
    expect(store.trace.every(t => !t.inTx)).toBe(true); expect(store.releases).toBe(1);
    expect(store.commits).toBe(0); expect(store.state.events).toHaveLength(0);
  });
  it("queries never run DDL or pretend unreadable tables are empty", async () => {
    await seed(); store.trace = []; store.prepares = 0;
    await service.access(merchant); await service.list(owner, { supplierId: "10", mode: "platform" }); await service.detail(owner, { supplierId: "10", mode: "platform", caseId }); await service.publicNotices({ supplierId: "10" });
    expect(store.prepares).toBe(0); expect(store.trace.every(x => x.sql.startsWith("SELECT"))).toBe(true);
    store.missing = "miban_d13_supervision_cases"; await expect(service.list(owner, { supplierId: "10", mode: "platform" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("merchant timeline and public projections exclude private facts even for extended malicious fields", async () => {
    await notified(); await cmd("publish", { publicText: "平台已登记该商家整改监督措施，按公示条件核验恢复。" });
    const detail = await service.detail(merchant, { supplierId: "10", mode: "merchant", caseId }); const serialized = JSON.stringify(detail);
    for (const key of ["PRIVATE-A", "internalEvidenceRefs", "sourceSnapshots", "ownerId", "reviewerId"]) expect(serialized).not.toContain(key);
    expect(detail.timeline.map(e => e.action)).not.toContain("create");
    expect(detail.timeline.map(e => e.action)).not.toContain("edit");
    expect(detail.timeline.map(e => e.action)).not.toContain("archive");
    const publicText = JSON.stringify(await service.publicNotices({ supplierId: "10" }));
    for (const secret of ["PRIVATE-A", "DISCLOSED-B", "DELIVERY-PRIVATE", "rule", "scope", "notice", "ownerId"]) expect(publicText).not.toContain(secret);
    const full = JSON.parse(store.state.cases[caseId].data_json) as D13Case;
    expect(d13MerchantProjection({ ...full, injectedPrivate: "PRIVATE" } as D13Case)).not.toHaveProperty("injectedPrivate"); expect(d13PublicProjection(full)).not.toHaveProperty("rule");
  });
  it.each(["PRIVATE-A", "手机号13800138000", "https://private.test/secret", "person@example.test", "证件110101200001011234"])("public notice blocks private content: %s", async publicText => {
    await notified(); await expect(cmd("publish", { publicText })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("new-order same executor hook blocks only active D13 measures; unknown tables fail instead of creating", async () => {
    await notified(); const db = await store.factory();
    await expect(assertMibanD13NewOrdersAllowedInTransaction(db!, "10")).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await assertMibanD13NewOrdersAllowedInTransaction(db!, "20"); expect(store.trace.at(-1)?.values[0]).toBe("20"); expect(store.trace.at(-1)?.sql).toContain("FOR SHARE");
    store.missing = "miban_d13_supervision_cases"; await expect(assertMibanD13NewOrdersAllowedInTransaction(db!, "20")).rejects.toHaveProperty("code", "ER_NO_SUCH_TABLE");
  });
});
describe("D13真实middleware、不弱化输入与接线需求", () => {
  it("router rejects viewAs and a different real actor before any SQL/DDL", async () => {
    const r = createMibanD13Router({ connection: store.factory, prepare: store.prepare });
    for (const ctx of [{ user: owner, isViewingAs: true }, { user: owner, realUser: merchant }]) await expect(r.createCaller(ctx as any).access()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(store.trace).toHaveLength(0); expect(store.prepares).toBe(0);
  });
  it("router retains original authentication and actual current actor SQL", async () => {
    const r = createMibanD13Router({ connection: store.factory, prepare: store.prepare });
    const result = await r.createCaller({ user: { ...owner, role: "user" }, req: {}, res: {}, isGuest: false } as any).access(); expect(result.isPlatform).toBe(true);
    expect(store.trace.some(x => x.sql.includes("FROM users") && x.sql.includes("FOR SHARE"))).toBe(true);
  });
  it.each(["actorId", "tenantId", "verified", "fine", "responseJson"])("strict input rejects injected %s", key => { expect(() => d13CreateSchema.parse(input({ [key]: "forged" }))).toThrow(); });
  it("schema persistence uses epoch ms/string case UUIDs with no second finance/supplier source", () => {
    expect(MIBAN_D13_DDL).toHaveLength(2); for (const ddl of MIBAN_D13_DDL) { expect(ddl).toContain("BIGINT"); expect(ddl).not.toMatch(/\b(?:DATETIME|TIMESTAMP|amount|balance|wallet)\b/i); }
    const source = readFileSync(new URL("./miban-architecture-d13.ts", import.meta.url), "utf8"); expect(source).toContain("readCurrentMibanActor(db, actor)"); expect(source).not.toMatch(/UPDATE miban_(?:suppliers|orders|merchant_profiles)|withGlobalWalletTransaction|fetch\(|setInterval/);
  });
});
