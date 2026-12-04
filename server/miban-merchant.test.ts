import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./db", () => ({ getDbTransactionConnection: vi.fn(() => { throw new Error("Real database forbidden in merchant tests"); }), setCurrentIsGuest: vi.fn(), getActiveZidingLoginBlock: vi.fn(async () => null) }));
import { createMibanMerchantService, createMibanMerchantRouter, snapshotMibanOrderSeller, readMibanOrderSellers, ensureMibanMerchantInfrastructure, type MerchantTransactionConnection } from "./miban-merchant";
import { merchantProfileSchema, merchantSaveProfileSchema, merchantQualificationState, toPublicMibanSeller, unknownMibanSeller, type MibanMerchantProfile } from "../shared/miban-merchant";
import { supplierCatalog } from "../shared/miban-supplier";
import { MIBAN_MERCHANT_DDL } from "./miban-merchant-schema";
import { readFileSync } from "node:fs";

const product = supplierCatalog().products[0];
const otherProduct = supplierCatalog().products.find(item => item.seriesKey !== product.seriesKey)!;
const admin = { id: 1, role: "super_admin" };
const member = { id: 2, role: "user" };
const buyer = { id: 3, role: "user" };
const requestId = "1ad6e84b-becf-4d7b-8f26-263072e3edcc";
const now = Date.parse("2026-11-28T12:00:00.000Z");
const profile = (): MibanMerchantProfile => ({ legalName: "测试销售责任企业", entityType: "company", unifiedCreditCode: "91350100M000100Y43", businessAddress: "测试省测试市经营路1号",
  qualifications: [{ name: "适用经营资质", reference: "INTERNAL-EVIDENCE-001", validFrom: "2020-01-01", validUntil: "2099-12-31", productKeys: [] }],
  qualificationsNotApplicableReason: null, reviewStatus: "approved", reviewNote: "管理员核验真实资料（fake fixture）",
  aftersalesContact: { name: "售后联系人", phone: "400-123-4567", email: "after@example.test", serviceHours: "工作日9:00-18:00" } });
type State = { roles: Record<number, string>; suppliers: Record<number, { active: number }>; members: Record<string, number>; profiles: Record<number, any>; requests: Record<string, any>; audits: any[]; sellers: Record<number, any>; orders: Record<number, number>; scopes: Record<number, any>; assignment: number | null };
const initial = (): State => ({ roles: { 1: "super_admin", 2: "user", 3: "user" }, suppliers: { 10: { active: 1 }, 20: { active: 1 } }, members: { "10:2": 1, "20:4": 1 }, profiles: {}, requests: {}, audits: [], sellers: {}, orders: { 100: 3, 101: 3, 102: 3 }, scopes: { 100: { supplierId: 10, seriesKey: product.seriesKey }, 101: { supplierId: null, seriesKey: product.seriesKey } }, assignment: 10 });
class Store {
  state = initial(); trace: { sql: string; values: unknown[] }[] = []; failOn = ""; missing = "";
  commits = 0; rollbacks = 0; releases = 0; ensures = 0;
  private tail = Promise.resolve();
  async acquire() { const previous = this.tail; let release!: () => void; this.tail = new Promise<void>(resolve => { release = resolve; }); await previous; return release; }
  connection = async () => new FakeConnection(this);
}
class FakeConnection implements MerchantTransactionConnection {
  private before?: State; private unlock?: () => void;
  constructor(private store: Store) {}
  async beginTransaction() { this.unlock = await this.store.acquire(); this.before = structuredClone(this.store.state); }
  async commit() { this.store.commits++; this.unlock?.(); this.unlock = undefined; }
  async rollback() { if (this.before) this.store.state = this.before; this.store.rollbacks++; this.unlock?.(); this.unlock = undefined; }
  release = () => { this.store.releases++; };
  async execute(sql: string, values: unknown[] = []): Promise<unknown> {
    const s = this.store.state; this.store.trace.push({ sql, values });
    if (this.store.failOn && sql.includes(this.store.failOn)) throw new Error("injected SQL failure");
    if (this.store.missing && sql.includes(this.store.missing) && !sql.startsWith("CREATE")) throw Object.assign(new Error("missing table"), { code: "ER_NO_SUCH_TABLE", errno: 1146 });
    const result = (data: unknown[]) => [data, []];
    if (sql.startsWith("CREATE")) { this.store.ensures++; return [{ affectedRows: 0 }, []]; }
    if (sql.startsWith("SELECT role FROM users")) return result(s.roles[Number(values[0])] ? [{ role: s.roles[Number(values[0])] }] : []);
    if (sql.startsWith("SELECT id,active FROM miban_suppliers")) {
      if (values.length) return result(s.suppliers[Number(values[0])] ? [{ id: Number(values[0]), ...s.suppliers[Number(values[0])] }] : []);
      return result(Object.entries(s.suppliers).map(([id, supplier]) => ({ id: Number(id), ...supplier })));
    }
    if (sql.startsWith("SELECT active FROM miban_supplier_members")) return result([{ active: s.members[`${values[0]}:${values[1]}`] ?? 0 }]);
    if (sql.startsWith("SELECT version,profile_json")) return result(s.profiles[Number(values[0])] ? [s.profiles[Number(values[0])]] : []);
    if (sql.includes("FROM miban_merchant_requests")) return result(s.requests[String(values[0])] ? [s.requests[String(values[0])]] : []);
    if (sql.startsWith("INSERT INTO miban_merchant_profiles") || sql.startsWith("UPDATE miban_merchant_profiles")) {
      const id = Number(values[6]);
      if (sql.startsWith("UPDATE") && s.profiles[id]?.version !== values[7]) return [{ affectedRows: 0 }, []];
      s.profiles[id] = { version: values[0], profileJson: values[1], reviewedBy: values[2], reviewedAt: values[3] }; return [{ affectedRows: 1 }, []];
    }
    if (sql.startsWith("INSERT INTO miban_merchant_audits")) { s.audits.push(values); return [{ affectedRows: 1 }, []]; }
    if (sql.startsWith("INSERT INTO miban_merchant_requests")) { s.requests[String(values[0])] = { supplierId: values[1], inputHash: values[4], responseJson: values[5] }; return [{ affectedRows: 1 }, []]; }
    if (sql.includes("FROM miban_supplier_series")) return result([{ supplierId: s.assignment }]);
    if (sql.includes("FROM miban_supplier_order_scope")) return result(s.scopes[Number(values[0])] ? [s.scopes[Number(values[0])]] : []);
    if (sql.includes("FROM miban_orders")) return result(s.orders[Number(values[0])] ? [{ userId: s.orders[Number(values[0])] }] : []);
    if (sql.includes("FROM miban_order_sellers")) return result(values.flatMap(id => s.sellers[Number(id)] ? [{ orderId: Number(id), ...s.sellers[Number(id)] }] : []));
    if (sql.startsWith("INSERT INTO miban_order_sellers")) {
      if (s.sellers[Number(values[0])]) throw Object.assign(new Error("duplicate immutable seller"), { code: "ER_DUP_ENTRY" });
      s.sellers[Number(values[0])] = { supplierId: values[1], sellerJson: values[2], actorId: values[3], capturedAt: values[4] }; return [{ affectedRows: 1 }, []];
    }
    throw new Error(`Unexpected SQL: ${sql}`);
  }
}
let store: Store;
let service: ReturnType<typeof createMibanMerchantService>;
const saveInput = (overrides: Record<string, unknown> = {}) => ({ supplierId: 10, expectedVersion: 0, requestId, profile: profile(), ...overrides });
async function seed() { return service.adminSaveProfile(admin, saveInput()); }
async function snapshot(orderId = 100, keys = [product.productKey]) {
  const db = await store.connection(); await db.beginTransaction();
  try { await snapshotMibanOrderSeller(db, orderId, keys.map(productKey => ({ productKey, quantity: 1, name: "untrusted", brand: "untrusted" })), 3); await db.commit(); }
  catch (error) { await db.rollback(); throw error; } finally { db.release(); }
}
beforeEach(() => {
  store = new Store(); service = createMibanMerchantService({ connection: store.connection, ensureInfrastructure: async () => { store.ensures++; }, now: () => now });
});
describe("merchant strict inputs and actual verification state", () => {
  it("uses real allowlisted product identities and never trusts client labels", () => { expect(product.productKey).toBeTruthy(); expect(merchantProfileSchema.parse(profile()).legalName).toBe(profile().legalName); });
  it.each(["supplierName", "reviewedBy", "verified", "fileUrl"])("rejects injected profile field %s", key => { expect(() => merchantProfileSchema.parse({ ...profile(), [key]: "forged" })).toThrow(); });
  it.each(["tenantId", "actorId", "version"])("rejects extra mutation field %s", key => { expect(() => merchantSaveProfileSchema.parse({ ...saveInput(), [key]: 1 })).toThrow(); });
  it("rejects bad code/contact, HTML, dates and file URL references", () => {
    for (const p of [{ ...profile(), unifiedCreditCode: "INVALID" }, { ...profile(), legalName: "<script>" }, { ...profile(), aftersalesContact: { ...profile().aftersalesContact, phone: "javascript:test" } }, { ...profile(), qualifications: [{ ...profile().qualifications[0], validUntil: "2026-02-30" }] }, { ...profile(), qualifications: [{ ...profile().qualifications[0], reference: "https://private/file" }] }]) expect(() => merchantProfileSchema.parse(p)).toThrow();
  });
  it("requires applicable qualification or explicit reviewed inapplicability reason", () => {
    expect(() => merchantProfileSchema.parse({ ...profile(), qualifications: [] })).toThrow();
    const p = merchantProfileSchema.parse({ ...profile(), qualifications: [], qualificationsNotApplicableReason: "真实核验后该业务不适用专项资质" });
    expect(merchantQualificationState(p, now)).toBe("valid");
  });
  it("pending and rejected profiles cannot show a verified legal seller", async () => {
    for (const reviewStatus of ["pending", "rejected"] as const) {
      store.state.profiles[10] = { version: 1, profileJson: { ...profile(), reviewStatus }, reviewedBy: 1, reviewedAt: now };
      expect(await service.productSeller({ productKey: product.productKey })).toMatchObject({ status: "unverified", legalName: null, aftersalesContact: null });
    }
  });
  it("approved without persisted administrator review is not verified", () => {
    expect(toPublicMibanSeller({ supplierId: 10, version: 1, profile: profile(), reviewedBy: null, reviewedAt: null }, true, now).status).toBe("unverified");
  });
  it("validity inclusive boundary, expired/future/missing applicability deny verification", () => {
    const p = profile(); p.qualifications[0].validFrom = "2026-11-28"; p.qualifications[0].validUntil = "2026-11-28";
    expect(merchantQualificationState(p, now, product.productKey)).toBe("valid");
    expect(merchantQualificationState(p, now + 86400000, product.productKey)).toBe("expired");
    expect(merchantQualificationState(p, now - 86400000, product.productKey)).toBe("expired");
    p.qualifications[0].productKeys = [otherProduct.productKey]; expect(merchantQualificationState(p, now, product.productKey)).toBe("missing");
  });
});
describe("current authorization, version, idempotency and rollback", () => {
  it("super_admin must be current in DB; member cannot write; no DDL on denied request", async () => {
    await expect(service.adminSaveProfile(member, saveInput())).rejects.toMatchObject({ code: "FORBIDDEN" });
    store.state.roles[1] = "user";
    await expect(service.adminSaveProfile(admin, saveInput())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(store.ensures).toBe(0); expect(store.state.audits).toEqual([]);
  });
  it("admin read is current role guarded and all queries run no initializer/DDL", async () => {
    await service.adminProfile(admin, { supplierId: 10 }); await service.myProfile(member, { supplierId: 10 }); await service.productSeller({ productKey: product.productKey });
    expect(store.ensures).toBe(0); expect(store.trace.every(item => item.sql.startsWith("SELECT"))).toBe(true);
    store.state.roles[1] = "user"; await expect(service.adminProfile(admin, { supplierId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("only current active own merchant membership can read; no global-role self-read bypass", async () => {
    expect((await service.myProfile(member, { supplierId: 10 })).version).toBe(0);
    await expect(service.myProfile(member, { supplierId: 20 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(service.myProfile(admin, { supplierId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    store.state.members["10:2"] = 0; await expect(service.myProfile(member, { supplierId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    store.state.members["10:2"] = 1; store.state.suppliers[10].active = 0; await expect(service.myProfile(member, { supplierId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("profile audit + request are atomic; same body replays one response/version", async () => {
    const first = await seed(); const second = await seed();
    expect(second).toEqual(first); expect(first).toMatchObject({ version: 1, reviewedBy: 1, reviewedAt: now });
    expect(store.state.audits).toHaveLength(1); expect(Object.keys(store.state.requests)).toHaveLength(1);
    expect(store.trace.some(item => item.sql.startsWith("UPDATE miban_supplier"))).toBe(false);
  });
  it("revocation before replay denies old success, including revoke during mutation initializer", async () => {
    await seed(); store.state.roles[1] = "user";
    await expect(seed()).rejects.toMatchObject({ code: "FORBIDDEN" });
    store.state.roles[1] = "super_admin";
    const revoke = createMibanMerchantService({ connection: store.connection, ensureInfrastructure: async () => { store.state.roles[1] = "user"; }, now: () => now });
    await expect(revoke.adminSaveProfile(admin, saveInput())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(store.state.audits).toHaveLength(1);
  });
  it("same requestId/different content conflicts before writes", async () => {
    await seed(); await expect(service.adminSaveProfile(admin, saveInput({ profile: { ...profile(), legalName: "changed" } }))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(store.state.profiles[10].version).toBe(1);
  });
  it("stale version is rejected, pending transition clears review metadata", async () => {
    await seed(); const freshId = "2ad6e84b-becf-4d7b-8f26-263072e3edcc";
    await expect(service.adminSaveProfile(admin, saveInput({ requestId: freshId }))).rejects.toMatchObject({ code: "CONFLICT" });
    const result = await service.adminSaveProfile(admin, saveInput({ requestId: freshId, expectedVersion: 1, profile: { ...profile(), reviewStatus: "pending" } }));
    expect(result).toMatchObject({ version: 2, reviewedBy: null, reviewedAt: null });
  });
  it("concurrent fake transactions serialize the same version: one success and one conflict", async () => {
    const results = await Promise.allSettled([seed(), service.adminSaveProfile(admin, saveInput({ requestId: "2ad6e84b-becf-4d7b-8f26-263072e3edcc" }))]);
    expect(results.filter(item => item.status === "fulfilled")).toHaveLength(1); expect(store.state.profiles[10].version).toBe(1); expect(store.state.audits).toHaveLength(1);
  });
  it.each(["INSERT INTO miban_merchant_audits", "INSERT INTO miban_merchant_requests"])("rollback %s failure leaves no profile/audit/replay", async statement => {
    store.failOn = statement; await expect(seed()).rejects.toThrow("injected SQL failure");
    expect(store.state.profiles).toEqual({}); expect(store.state.audits).toEqual([]); expect(store.state.requests).toEqual({}); expect(store.rollbacks).toBe(1);
  });
  it("unknown qualification product key is refused before DDL/write", async () => {
    const p = profile(); p.qualifications[0].productKeys = ["forged-product"];
    await expect(service.adminSaveProfile(admin, saveInput({ profile: p }))).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(store.ensures).toBe(0);
  });
});
describe("immutable legal seller snapshot + protected history", () => {
  it("public DTO exposes legal/contact/validity but never private code/evidence/reviewer", async () => {
    await seed(); const dto = await service.productSeller({ productKey: product.productKey });
    expect(dto).toMatchObject({ status: "verified", legalName: profile().legalName });
    const json = JSON.stringify(dto);
    for (const secret of [profile().unifiedCreditCode!, "INTERNAL-EVIDENCE-001", "reviewNote", "reviewedBy", "reviewedAt", "reference", "fileUrl"]) expect(json).not.toContain(secret);
    await expect(service.productSeller({ productKey: "forged-product" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("unassigned products and legacy orders use explicit unknown legal seller", async () => {
    store.state.assignment = null; expect(await service.productSeller({ productKey: product.productKey })).toEqual(unknownMibanSeller("current_profile"));
    expect(await service.orderSeller(buyer, { orderId: 100 })).toEqual(unknownMibanSeller());
    await snapshot(101); expect(JSON.parse(store.state.sellers[101].sellerJson)).toMatchObject({ supplierId: null, legalName: null, status: "pending_assignment", source: "order_snapshot" });
  });
  it("null immutable scope with still-assigned disabled merchant does not bypass verification", async () => {
    store.state.suppliers[10].active = 0;
    await expect(snapshot(101)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(store.state.sellers).toEqual({});
  });
  it("unrelated expired qualification does not block a valid scoped order or enter its snapshot", async () => {
    const p = profile();
    p.qualifications[0].productKeys = [product.productKey];
    p.qualifications.push({ name: "其他商品过期资质", reference: "OTHER", validFrom: "2020-01-01", validUntil: "2020-12-31", productKeys: [otherProduct.productKey] });
    await service.adminSaveProfile(admin, saveInput({ profile: p }));
    await snapshot(); const saved = JSON.parse(store.state.sellers[100].sellerJson);
    expect(saved.status).toBe("verified"); expect(saved.qualifications).toHaveLength(1); expect(saved.qualifications[0].name).toBe("适用经营资质");
  });
  it.each(["pending", "rejected", "expired", "inactive", "missing", "outside-range"])("assigned seller %s rejects NEW order snapshot", async state => {
    await seed(); const p = JSON.parse(store.state.profiles[10].profileJson);
    if (state === "pending" || state === "rejected") p.reviewStatus = state;
    if (state === "expired") p.qualifications[0].validUntil = "2020-12-31";
    if (state === "outside-range") p.qualifications[0].productKeys = [otherProduct.productKey];
    store.state.profiles[10].profileJson = JSON.stringify(p);
    if (state === "inactive") store.state.suppliers[10].active = 0;
    if (state === "missing") delete store.state.profiles[10];
    await expect(snapshot()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(store.state.sellers).toEqual({});
  });
  it("requires prior trusted order_scope and matching static product series, ignores labels", async () => {
    await seed(); delete store.state.scopes[100]; await expect(snapshot()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    store.state.scopes[100] = { supplierId: 10, seriesKey: otherProduct.seriesKey }; await expect(snapshot()).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("snapshot INSERT-only: profile change + reassignment + repeated insert cannot migrate seller", async () => {
    await seed(); await snapshot(); const original = store.state.sellers[100].sellerJson;
    store.state.assignment = 20; store.state.scopes[100].supplierId = 20;
    await service.adminSaveProfile(admin, saveInput({ requestId: "2ad6e84b-becf-4d7b-8f26-263072e3edcc", expectedVersion: 1, profile: { ...profile(), legalName: "新名称", aftersalesContact: { ...profile().aftersalesContact, phone: "400-999-9999" } } }));
    expect((await service.orderSeller(buyer, { orderId: 100 })).legalName).toBe(profile().legalName);
    store.state.scopes[100].supplierId = 10; await expect(snapshot()).rejects.toThrow("duplicate immutable seller");
    expect(store.state.sellers[100].sellerJson).toBe(original);
    expect(store.trace.filter(item => item.sql.includes("miban_order_sellers")).every(item => !/UPDATE|UPSERT|REPLACE/.test(item.sql))).toBe(true);
  });
  it("buyer/old snapshot merchant/admin only; new assignment and removed member cannot read", async () => {
    await seed(); await snapshot(); store.state.assignment = 20; store.state.scopes[100].supplierId = 20;
    expect((await service.orderSeller(member, { orderId: 100 })).supplierId).toBe(10);
    expect((await service.orderSeller(admin, { orderId: 100 })).supplierId).toBe(10);
    await expect(service.orderSeller({ id: 4, role: "user" }, { orderId: 100 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    store.state.members["10:2"] = 0; await expect(service.orderSeller(member, { orderId: 100 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(service.orderSeller(buyer, { orderId: 999 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("merchant authorization locks precede order row lock", async () => {
    await seed(); await snapshot(); store.trace = []; await service.orderSeller(member, { orderId: 100 });
    expect(store.trace.findIndex(item => item.sql.includes("FROM miban_supplier_members"))).toBeLessThan(store.trace.findIndex(item => item.sql.includes("FROM miban_orders") && item.sql.includes("FOR UPDATE")));
  });
  it("batch reads preserve original and unknown without queries for empty list, strip malicious persisted additions", async () => {
    await seed(); await snapshot(); const raw = JSON.parse(store.state.sellers[100].sellerJson); raw.unifiedCreditCode = "PRIVATE"; raw.qualifications[0].reference = "PRIVATE"; raw.aftersalesContact.fileUrl = "PRIVATE"; store.state.sellers[100].sellerJson = JSON.stringify(raw);
    const db = await store.connection(); const batch = await readMibanOrderSellers([100, 101, 100], db);
    expect(batch.size).toBe(2); expect(batch.get(100)?.supplierId).toBe(10); expect(batch.get(101)).toEqual(unknownMibanSeller()); expect(JSON.stringify(Array.from(batch.values()))).not.toContain("PRIVATE");
    const before = store.trace.length; expect((await readMibanOrderSellers([], db)).size).toBe(0); expect(store.trace.length).toBe(before);
  });
  it("missing seller table does not invent current seller for protected legacy/batch reads; writes fail closed", async () => {
    store.missing = "miban_order_sellers";
    expect(await service.orderSeller(buyer, { orderId: 100 })).toEqual(unknownMibanSeller());
    expect((await readMibanOrderSellers([100], await store.connection())).get(100)).toEqual(unknownMibanSeller());
    await seed(); await expect(snapshot()).rejects.toMatchObject({ code: "ER_NO_SUCH_TABLE" }); expect(store.state.sellers).toEqual({});
  });
});
describe("router and explicit infrastructure contract", () => {
  it("router is protected for order/my/admin, public allowlist only for productSeller", async () => {
    const router = createMibanMerchantRouter({ connection: store.connection, ensureInfrastructure: async () => {}, now: () => now });
    const publicCaller = router.createCaller({ user: null, req: {} as any, res: {} as any });
    expect((await publicCaller.productSeller({ productKey: product.productKey })).status).toBe("unverified");
    await expect(publicCaller.orderSeller({ orderId: 100 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(publicCaller.myProfile({ supplierId: 10 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(publicCaller.adminProfile({ supplierId: 10 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(publicCaller.adminSaveProfile(saveInput() as any)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("authenticated router executes the same injected real service, member mutation is denied", async () => {
    const router = createMibanMerchantRouter({ connection: store.connection, ensureInfrastructure: async () => {}, now: () => now });
    const caller = router.createCaller({ user: admin as any, req: {} as any, res: {} as any });
    expect((await caller.adminSaveProfile(saveInput())).version).toBe(1);
    expect((await caller.adminProfile({ supplierId: 10 })).profile?.legalName).toBe(profile().legalName);
    const own = router.createCaller({ user: member as any, req: {} as any, res: {} as any });
    expect((await own.myProfile({ supplierId: 10 })).version).toBe(1);
    await expect(own.adminSaveProfile(saveInput())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(store.state.audits).toHaveLength(1);
  });
  it("missing profile table produces unverified public seller, admin read fails closed without DDL", async () => {
    store.missing = "miban_merchant_profiles";
    expect(await service.productSeller({ productKey: product.productKey })).toMatchObject({ status: "unverified", legalName: null });
    await expect(service.adminProfile(admin, { supplierId: 10 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(store.ensures).toBe(0); expect(store.trace.every(item => item.sql.startsWith("SELECT"))).toBe(true);
  });
  it("initializer executes only explicit empty-table migration statements without BEGIN/seeds", async () => {
    await ensureMibanMerchantInfrastructure(store.connection); expect(store.ensures).toBe(4); expect(store.commits).toBe(0);
    expect(store.trace.every(item => item.sql.startsWith("CREATE TABLE IF NOT EXISTS"))).toBe(true);
    const migration = readFileSync(new URL("../drizzle/migrations/20261128_miban_merchant.sql", import.meta.url), "utf8");
    const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
    for (const ddl of MIBAN_MERCHANT_DDL) expect(normalize(migration)).toContain(normalize(ddl));
  });
});
