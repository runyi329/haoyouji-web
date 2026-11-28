import { beforeEach, describe, expect, it, vi } from "vitest";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";

// Only the database connection factory is isolated. The default current-role reader,
// actual permission SQL helper and actual service/router run unchanged against SQL fixtures.
const holder = vi.hoisted(() => ({ state: null as any }));
vi.mock("./db", () => ({
  getDbConnection: vi.fn(async () => holder.state.connection("read")),
  getDbTransactionConnection: vi.fn(async () => holder.state.connection("transaction")),
  getActiveZidingLoginBlock: vi.fn(async () => null), setCurrentIsGuest: vi.fn(),
}));
const STORE = "miban-limited" as const;
const base = mibanLimitedProducts.find(product => product.key === "herbalife-protein-shake-portable")!;
const seriesKey = supplierProductPermissionIdentities().find(product => product.productKey === base.key)!.seriesKey;
const actor = { id: 7, role: "super_admin" };
const member = { id: 9, role: "parent" };
const currentRoleSql = "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE";
const input = (n = 1) => ({ storefront: STORE, productKey: base.key, version: 0, requestId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, patch: { name: "当前权限保存的商品名称" } });

type Event = { executor: number; kind: "read" | "transaction"; event: string; inTransaction: boolean; values: any[] };
class State {
  events: Event[] = []; connections: Connection[] = [];
  users = new Map<number, string>([[7, "super_admin"], [9, "parent"]]);
  basics: any[] = []; requests: any[] = []; audits: any[] = [];
  series = [{ seriesKey, supplierId: 3 }]; suppliers = [{ id: 3, name: "fictional-supplier", active: 1 }];
  members = [{ supplierId: 3, userId: 9, active: 1 }];
  grants = [{ supplier_id: 3, storefront: STORE, can_edit_basics: 1, can_manage_listing: 0, scope_mode: "series", product_keys_json: "[]" }];
  afterPreflight: (() => void) | undefined;
  failSql = ""; failExecutor = 0; rollbackFails = 0; releaseFails = 0; beginFails = 0; commitFails = 0;
  connection(kind: "read" | "transaction") {
    const db = new Connection(this, this.connections.length + 1, kind); this.connections.push(db); return db;
  }
  sql(executor?: number) { return this.events.filter(event => /^(SELECT|INSERT|UPDATE|CREATE)/.test(event.event) && (executor === undefined || event.executor === executor)); }
  transactions() { return this.connections.filter(db => db.kind === "transaction"); }
}
class Connection {
  inTransaction = false; snapshot: any;
  constructor(readonly state: State, readonly id: number, readonly kind: "read" | "transaction") {}
  record(event: string, values: any[] = []) { this.state.events.push({ executor: this.id, kind: this.kind, event, values, inTransaction: this.inTransaction }); }
  async beginTransaction() {
    this.record("BEGIN");
    if (this.state.beginFails === this.id) throw new Error("fixture begin failure");
    this.inTransaction = true;
    this.snapshot = structuredClone({ basics: this.state.basics, requests: this.state.requests, audits: this.state.audits });
  }
  async rollback() {
    this.record("ROLLBACK");
    if (this.state.rollbackFails === this.id) throw new Error("fixture rollback failure");
    Object.assign(this.state, this.snapshot); this.inTransaction = false;
    if (this.state.transactions()[0] === this) { const callback = this.state.afterPreflight; this.state.afterPreflight = undefined; callback?.(); }
  }
  async commit() {
    this.record("COMMIT");
    if (this.state.commitFails === this.id) throw new Error("fixture commit failure");
    this.inTransaction = false;
  }
  async release() {
    this.record("RELEASE");
    if (this.state.releaseFails === this.id) throw new Error("fixture release failure");
  }
  async execute(sql: string, values: any[] = []): Promise<any> {
    this.record(sql, values);
    if (this.state.failSql && sql.includes(this.state.failSql) && (!this.state.failExecutor || this.state.failExecutor === this.id)) throw new Error("fixture SQL failure");
    if (sql.startsWith("CREATE TABLE")) {
      if (this.inTransaction) throw new Error("DDL inside fixture transaction");
      return [{ affectedRows: 0 }];
    }
    if (sql === currentRoleSql) {
      if (!this.inTransaction) throw new Error("Current-role SQL must own a physical transaction");
      return [this.state.users.has(values[0]) ? [{ id: values[0], role: this.state.users.get(values[0]) }] : []];
    }
    if (sql.includes("FROM miban_supplier_series")) return [structuredClone(this.state.series)];
    if (sql.includes("FROM miban_suppliers")) return [structuredClone(this.state.suppliers)];
    if (sql.includes("FROM miban_supplier_members")) return [structuredClone(this.state.members.filter(row => row.userId === values[0]))];
    if (sql.includes("FROM miban_supplier_product_permissions")) return [structuredClone(this.state.grants.filter(row => row.supplier_id === values[0] && row.storefront === values[1]))];
    if (sql.includes("FROM miban_product_basics WHERE")) return [structuredClone(this.state.basics.filter(row => row.storefront === values[0])).sort((a, b) => a.product_key.localeCompare(b.product_key))];
    if (sql.includes("SELECT * FROM miban_product_basics_requests")) return [structuredClone(this.state.requests.filter(row => row.storefront === values[0] && row.operator_id === values[1] && row.request_id === values[2]))];
    if (sql.startsWith("INSERT INTO miban_product_basics (")) {
      this.state.basics.push({ storefront: values[0], product_key: values[1], version: values[2], override_json: values[3], operator_id: values[4] }); return [{ affectedRows: 1 }];
    }
    if (sql.startsWith("INSERT INTO miban_product_basics_audits")) { this.state.audits.push({ values }); return [{ affectedRows: 1 }]; }
    if (sql.startsWith("INSERT INTO miban_product_basics_requests")) {
      this.state.requests.push({ storefront: values[0], operator_id: values[1], request_id: values[2], product_key: values[3], input_hash: values[4], response_json: values[5] }); return [{ affectedRows: 1 }];
    }
    throw new Error(`Unexpected default-path fixture SQL: ${sql}`);
  }
}
beforeEach(() => { vi.resetModules(); holder.state = new State(); });
const service = () => import("./miban-product-basics");
const state = () => holder.state as State;
function expectNoDdlOrWrites(s: State) {
  expect(s.sql().every(event => event.event.startsWith("SELECT"))).toBe(true);
  expect(s.basics).toEqual([]); expect(s.audits).toEqual([]); expect(s.requests).toEqual([]);
}
function expectCurrentFirst(db: Connection) {
  const calls = db.state.sql(db.id);
  expect(calls[0]).toMatchObject({ executor: db.id, event: currentRoleSql, values: [7], inTransaction: true });
}

describe("P0 product basics default current-role SQL / same physical executor", () => {
  it.each(["parent", "supplier", "admin"])("ctx伪super_admin、当前%s无成员授权：preflight先锁users且零DDL", async role => {
    const s = state(); s.users.set(actor.id, role);
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expectNoDdlOrWrites(s); expect(s.connections).toHaveLength(1);
    expectCurrentFirst(s.transactions()[0]);
    expect(s.events.filter(event => event.event === "ROLLBACK" || event.event === "RELEASE").map(event => event.event)).toEqual(["ROLLBACK", "RELEASE"]);
    expect(s.sql().every(event => event.executor === s.transactions()[0].id)).toBe(true);
  });
  it("当前users缺失fail closed，未查询basics/UUID或初始化", async () => {
    const s = state(); s.users.delete(actor.id);
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(s.sql().map(event => event.event)).toEqual([currentRoleSql]); expectNoDdlOrWrites(s);
    expect(s.events.at(-1)?.event).toBe("RELEASE");
  });
  it("当前超级管理员即使ctx旧role为parent仍成功：preflight回滚release后DDL，工作首锁users再basics", async () => {
    const s = state(); const result = await (await service()).saveMibanProductBasics({ ...actor, role: "parent" }, input());
    expect(result).toMatchObject({ productKey: base.key, version: 1, name: input().patch.name });
    expect(s.transactions()).toHaveLength(2); const [preflight, work] = s.transactions();
    expectCurrentFirst(preflight); expectCurrentFirst(work);
    expect(s.sql(preflight.id)).toHaveLength(1);
    expect(s.sql(work.id)[1].event).toContain("ORDER BY product_key FOR UPDATE");
    expect(s.sql(work.id).every(event => event.inTransaction)).toBe(true);
    const ddl = s.sql().filter(event => event.event.startsWith("CREATE"));
    expect(ddl.length).toBeGreaterThan(0); expect(ddl.every(event => event.kind === "read" && !event.inTransaction)).toBe(true);
    const preflightRelease = s.events.findIndex(event => event.executor === preflight.id && event.event === "RELEASE");
    const firstDdl = s.events.findIndex(event => event.event.startsWith("CREATE"));
    const workBegin = s.events.findIndex(event => event.executor === work.id && event.event === "BEGIN");
    expect(preflightRelease).toBeLessThan(firstDdl); expect(firstDdl).toBeLessThan(workBegin);
    expect(s.sql(work.id).some(event => event.event.includes("miban_supplier"))).toBe(false);
    expect(s.events.filter(event => event.event === "COMMIT")).toHaveLength(1);
    expect(s.events.filter(event => event.event === "RELEASE")).toHaveLength(s.connections.length);
    expect(s.audits[0].values[2]).toBe(actor.id);
  });
  it("当前成员使用真实series→supplier→member→grant，ctx伪admin不提升权限且全部写同executor", async () => {
    const s = state(); const result = await (await service()).saveMibanProductBasics({ ...member, role: "super_admin" }, input());
    expect(result.version).toBe(1); const [preflight, work] = s.transactions();
    const expectedScope = ["miban_supplier_series", "miban_suppliers", "miban_supplier_members", "miban_supplier_product_permissions"];
    for (const db of [preflight, work]) {
      const calls = s.sql(db.id);
      expect(calls[0]).toMatchObject({ event: currentRoleSql, values: [member.id], inTransaction: true });
      const offset = db === work ? 2 : 1;
      expectedScope.forEach((table, index) => {
        expect(calls[offset + index].event).toContain(`FROM ${table}`);
        expect(calls[offset + index].event.endsWith(" FOR UPDATE")).toBe(db === work);
      });
      expect(calls.every(event => event.executor === db.id && event.inTransaction)).toBe(true);
    }
    expect(s.sql(work.id)[1].event).toContain("ORDER BY product_key FOR UPDATE");
    expect(s.sql().filter(event => /^(INSERT|UPDATE)/.test(event.event)).every(event => event.executor === work.id && event.inTransaction)).toBe(true);
    expect(s.requests[0].operator_id).toBe(member.id); expect(s.audits[0].values[2]).toBe(member.id);
    await expect((await service()).getMibanProductBasicsAdminCatalog({ ...member, role: "super_admin" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("preflight成功后撤销当前admin，在工作事务重新读取role，零覆盖/审计/UUID查询", async () => {
    const s = state(); s.afterPreflight = () => s.users.set(actor.id, "parent");
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    const [preflight, work] = s.transactions(); expectCurrentFirst(preflight); expectCurrentFirst(work);
    expect(s.sql(work.id)[1].event).toContain("ORDER BY product_key FOR UPDATE");
    expect(s.sql(work.id).some(event => event.event.includes("miban_product_basics_requests"))).toBe(false);
    expect(s.basics).toEqual([]); expect(s.audits).toEqual([]); expect(s.requests).toEqual([]);
    expect(s.events.filter(event => event.event === "ROLLBACK")).toHaveLength(2);
    expect(s.events.filter(event => event.event === "COMMIT")).toHaveLength(0);
    expect(s.events.at(-1)).toMatchObject({ executor: work.id, event: "RELEASE" });
  });
  it.each(["series", "member", "grant"])("preflight后当前%s撤权，锁内scope/member/grant阻断且不查重放", async revoked => {
    const s = state(); s.afterPreflight = () => {
      if (revoked === "series") s.series = [];
      if (revoked === "member") s.members[0].active = 0;
      if (revoked === "grant") s.grants[0].can_edit_basics = 0;
    };
    await expect((await service()).saveMibanProductBasics(member, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    const work = s.transactions()[1];
    expect(s.sql(work.id)[0]).toMatchObject({ event: currentRoleSql, values: [member.id], inTransaction: true });
    expect(s.sql(work.id)[1].event).toContain("ORDER BY product_key FOR UPDATE");
    expect(s.sql(work.id).some(event => event.event.includes("miban_product_basics_requests"))).toBe(false);
    expect(s.basics).toEqual([]); expect(s.audits).toEqual([]); expect(s.requests).toEqual([]);
  });
  it("UUID已成功记录仍在工作事务先重新授权，preflight后角色撤权不泄漏旧响应", async () => {
    const s = state(); const api = await service(); const first = await api.saveMibanProductBasics(actor, input());
    expect(first.version).toBe(1); s.events = []; s.connections = []; s.afterPreflight = () => s.users.set(actor.id, "parent");
    await expect(api.saveMibanProductBasics(actor, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    const work = s.transactions()[1]; expectCurrentFirst(work);
    expect(s.sql(work.id).some(event => event.event.includes("miban_product_basics_requests"))).toBe(false);
    expect(s.audits).toHaveLength(1); expect(s.requests).toHaveLength(1); expect(s.basics[0].version).toBe(1);
    expect(s.events.some(event => event.event === "COMMIT")).toBe(false);
  });
  it("UUID重放也重新核验当前成员grant；未撤权返回旧DTO且不重复写", async () => {
    const s = state(); const api = await service(); const first = await api.saveMibanProductBasics(member, input());
    s.events = []; s.connections = [];
    expect(await api.saveMibanProductBasics(member, input())).toEqual(first);
    const work = s.transactions()[1]; const calls = s.sql(work.id);
    expect(calls[0].event).toBe(currentRoleSql);
    const grant = calls.findIndex(event => event.event.includes("FROM miban_supplier_product_permissions"));
    const replay = calls.findIndex(event => event.event.includes("SELECT * FROM miban_product_basics_requests"));
    expect(grant).toBeGreaterThan(1); expect(grant).toBeLessThan(replay);
    expect(calls.some(event => event.event.startsWith("INSERT"))).toBe(false);
    s.events = []; s.connections = []; s.afterPreflight = () => { s.grants[0].can_edit_basics = 0; };
    await expect(api.saveMibanProductBasics(member, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(s.sql(s.transactions()[1].id).some(event => event.event.includes("miban_product_basics_requests"))).toBe(false);
    expect(s.audits).toHaveLength(1); expect(s.requests).toHaveLength(1);
  });
  it("adminCatalog默认同物理只读事务首锁当前role，ctx伪admin不能读取，当前admin可读且无DDL", async () => {
    const s = state(); const api = await service(); s.users.set(actor.id, "parent");
    await expect(api.getMibanProductBasicsAdminCatalog(actor)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(s.sql().map(event => event.event)).toEqual([currentRoleSql]); expect(s.events.at(-1)?.event).toBe("RELEASE");
    s.users.set(actor.id, "super_admin"); s.events = []; s.connections = [];
    const result = await api.getMibanProductBasicsAdminCatalog({ ...actor, role: "parent" });
    expect(result.products).toHaveLength(mibanLimitedProducts.length);
    expect(result.products[0].baseProduct).toEqual(mibanLimitedProducts[0]);
    expect(s.connections).toHaveLength(1); expectCurrentFirst(s.transactions()[0]);
    expect(s.sql().every(event => event.executor === s.transactions()[0].id && event.inTransaction)).toBe(true);
    expectNoDdlOrWrites(s); expect(s.events.filter(event => ["ROLLBACK", "RELEASE"].includes(event.event)).map(event => event.event)).toEqual(["ROLLBACK", "RELEASE"]);
  });
  it("显式existing executor用于adminCatalog不另取连接/不接管事务，仍首先当前role再basics", async () => {
    const s = state(); const db = s.connection("transaction"); await db.beginTransaction();
    const result = await (await service()).getMibanProductBasicsAdminCatalog(actor, STORE, db);
    expect(result.products).toHaveLength(mibanLimitedProducts.length); expect(s.connections).toHaveLength(1); expectCurrentFirst(db);
    expect(s.sql(db.id)[1].event).toContain("FROM miban_product_basics WHERE");
    expect(s.events.some(event => ["COMMIT", "ROLLBACK", "RELEASE"].includes(event.event))).toBe(false);
    await db.rollback(); await db.release();
  });
  it("普通公开catalog只SELECT basics，无current actor/事务/DDL", async () => {
    const s = state(); const result = await (await service()).getMibanProductBasicsCatalog();
    expect(result.products.length).toBeGreaterThan(0);
    expect(s.connections).toHaveLength(1); expect(s.connections[0].kind).toBe("read");
    expect(s.sql()).toHaveLength(1); expect(s.sql()[0].event).toContain("FROM miban_product_basics WHERE");
    expect(s.events.some(event => event.event === "BEGIN")).toBe(false); expectNoDdlOrWrites(s);
  });
  it("实际router caller拒绝ctx伪admin保存和完整目录，未触发DDL", async () => {
    const s = state(); s.users.set(actor.id, "parent"); const { mibanProductBasicsRouter } = await import("./miban-product-basics-router");
    const caller = mibanProductBasicsRouter.createCaller({ user: actor, isGuest: false, req: {}, res: {} } as any);
    await expect(caller.adminCatalog({ storefront: STORE })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.save(input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(s.transactions()).toHaveLength(2); s.transactions().forEach(expectCurrentFirst); expectNoDdlOrWrites(s);
  });
  it.each(["users", "miban_supplier_series"])("preflight真实%s SQL异常严格rollback/release且不DDL", async table => {
    const s = state(); s.users.set(actor.id, "parent"); s.failSql = `FROM ${table}`;
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toThrow("fixture SQL failure");
    expect(s.connections).toHaveLength(1); expectNoDdlOrWrites(s);
    expect(s.events.slice(-2).map(event => event.event)).toEqual(["ROLLBACK", "RELEASE"]);
  });
  it.each(["rollback", "release"])("preflight %s失败不得继续DDL或保存连接", async failure => {
    const s = state(); if (failure === "rollback") s.rollbackFails = 1; else s.releaseFails = 1;
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toThrow(`fixture ${failure} failure`);
    expect(s.connections).toHaveLength(1); expectNoDdlOrWrites(s);
    expect(s.events.slice(-2).map(event => event.event)).toEqual(["ROLLBACK", "RELEASE"]);
  });
  it("preflight授权失败且rollback不确定，不掩盖为成功或继续DDL，release仍执行", async () => {
    const s = state(); s.users.delete(actor.id); s.rollbackFails = 1;
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "商品权限核验事务回滚未确认，未执行保存或初始化" });
    expectNoDdlOrWrites(s); expect(s.events.at(-1)?.event).toBe("RELEASE");
  });
  it("begin失败释放连接，不执行role/DDL或伪rollback", async () => {
    const s = state(); s.beginFails = 1;
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toThrow("fixture begin failure");
    expect(s.events.map(event => event.event)).toEqual(["BEGIN", "RELEASE"]); expectNoDdlOrWrites(s);
  });
  it("工作事务audit SQL失败回滚全部写入，rollback确认后释放同executor", async () => {
    const s = state(); s.failSql = "INSERT INTO miban_product_basics_audits";
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toThrow("fixture SQL failure");
    expect(s.basics).toEqual([]); expect(s.requests).toEqual([]); expect(s.audits).toEqual([]);
    const work = s.transactions()[1]; expectCurrentFirst(work);
    expect(s.events.slice(-2)).toMatchObject([{ executor: work.id, event: "ROLLBACK" }, { executor: work.id, event: "RELEASE" }]);
    expect(s.sql().filter(event => event.event.startsWith("INSERT")).every(event => event.executor === work.id)).toBe(true);
  });
  it("工作rollback失败显式不确定错误且仍release，不另连接记假失败或重投", async () => {
    const s = state(); s.failSql = "INSERT INTO miban_product_basics_audits"; s.rollbackFails = 3;
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "商品保存事务回滚未确认，请核对后再操作" });
    expect(s.connections).toHaveLength(3); expect(s.events.at(-1)).toMatchObject({ executor: 3, event: "RELEASE" });
    expect(s.events.some(event => event.event === "COMMIT")).toBe(false);
  });
  it("工作事务当前role SQL故障不得使用preflight旧actor，rollback/release且零业务写", async () => {
    const s = state(); s.failSql = "FROM users"; s.failExecutor = 3;
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toThrow("fixture SQL failure");
    const work = s.transactions()[1]; expectCurrentFirst(work);
    expect(s.sql(work.id)).toHaveLength(1);
    expect(s.basics).toEqual([]); expect(s.audits).toEqual([]); expect(s.requests).toEqual([]);
    expect(s.events.slice(-2)).toMatchObject([{ executor: work.id, event: "ROLLBACK" }, { executor: work.id, event: "RELEASE" }]);
  });
  it("工作commit确认失败显式不确定，保留原UUID提示，不自动重投/伪失败写", async () => {
    const s = state(); s.commitFails = 3;
    await expect((await service()).saveMibanProductBasics(actor, input())).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "商品保存提交结果未确认，请使用原请求编号核对，勿发起新操作" });
    expect(s.connections).toHaveLength(3);
    expect(s.events.slice(-3)).toMatchObject([{ executor: 3, event: "COMMIT" }, { executor: 3, event: "ROLLBACK" }, { executor: 3, event: "RELEASE" }]);
    expect(s.sql().filter(event => event.event.startsWith("INSERT INTO miban_product_basics_requests"))).toHaveLength(1);
  });
  it("管理员目录basics SQL故障同事务rollback/release，无DDL/业务写", async () => {
    const s = state(); s.failSql = "FROM miban_product_basics WHERE";
    await expect((await service()).getMibanProductBasicsAdminCatalog(actor)).rejects.toThrow("fixture SQL failure");
    expect(s.connections).toHaveLength(1); expectCurrentFirst(s.transactions()[0]); expectNoDdlOrWrites(s);
    expect(s.events.slice(-2).map(event => event.event)).toEqual(["ROLLBACK", "RELEASE"]);
  });
});
