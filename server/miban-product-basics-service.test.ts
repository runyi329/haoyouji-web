import { beforeEach, describe, expect, it, vi } from "vitest";
const holder = vi.hoisted(() => ({ db: null as any, reads: 0, transactions: 0, nextTransactionIsWork: false, grants: new Set<string>(), revokeAfterPreflight: false, permissionChecks: [] as Array<{ actorId: number; productKey: string; locking: boolean }> }));
vi.mock("./db", () => ({
  getDbConnection: vi.fn(async () => { holder.reads++; return holder.db; }),
  getDbTransactionConnection: vi.fn(async () => {
    // Preserve legacy counters as business transactions / read preflights. The
    // SELECT-only preflight now owns a separate fictional physical connection.
    if (holder.nextTransactionIsWork) { holder.nextTransactionIsWork = false; holder.transactions++; return holder.db; }
    holder.reads++;
    return { beginTransaction: async () => {}, rollback: async () => {}, release: () => {}, execute: (...args: any[]) => holder.db.execute(...args) };
  }),
  getActiveZidingLoginBlock: vi.fn(async () => null), setCurrentIsGuest: vi.fn(),
}));
// Actual membership/assignment helper has its own fake-SQL suite; this boundary tests save's rechecks.
vi.mock("./miban-supplier-product-permissions", async () => {
  const { TRPCError } = await import("@trpc/server");
  const { readCurrentMibanActor } = await import("./miban-execution-identity");
  return { assertMibanProductActorPermission: vi.fn(async (_db: unknown, current: { id: number; role: string }, productKey: string, _capability: string, locking: boolean) => {
    holder.permissionChecks.push({ actorId: current.id, productKey, locking });
    if (current.role === "super_admin") { if (!locking) holder.nextTransactionIsWork = true; return; }
    if (!holder.grants.has(`${current.id}:${productKey}`)) throw new TRPCError({ code: "FORBIDDEN", message: "当前商品编辑授权已撤销或不存在" });
    if (!locking && holder.revokeAfterPreflight) holder.grants.delete(`${current.id}:${productKey}`);
    if (!locking) holder.nextTransactionIsWork = true;
  }), readCurrentMibanProductActorInTransaction: readCurrentMibanActor, getMibanProductActorAccess: vi.fn(async () => ({ products: [], supplierIds: [] })), ensureMibanSupplierProductPermissionsInfrastructure: vi.fn(async () => {}) };
});
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { productBasicsSaveSchema, toProductBasicsSku } from "../shared/miban-product-basics";
import {
  ensureMibanProductBasicsInfrastructure, getResolvedMibanLimitedProducts, getResolvedMibanLimitedProduct,
  getMibanProductBasicsCatalog, getMibanProductBasicsAdminCatalog, saveMibanProductBasics as productionSaveMibanProductBasics,
} from "./miban-product-basics";
import { mibanProductBasicsRouter } from "./miban-product-basics-router";
// Explicit trusted fictional current-actor adapter only for this legacy fixture.
// Default real users SQL and real permission helpers are covered in the new suite.
const saveMibanProductBasics: typeof productionSaveMibanProductBasics = (actor, raw) =>
  productionSaveMibanProductBasics(actor, raw, { readCurrentActor: async (_db, current) => ({ id: current.id, role: actor.role }) });
const STORE = "miban-limited";
const actor = { id: 7, role: "super_admin" };
const base = mibanLimitedProducts.find(p => p.key === "herbalife-protein-shake-portable")!;
const uuid = (n = 1) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const input = (patch: any = { name: "真实保存的新商品名" }, version = 0, n = 1) => ({ storefront: STORE as "miban-limited", productKey: base.key, version, requestId: uuid(n), patch });
class FakeDB {
  calls: Array<{ sql: string; values: any[]; inTransaction: boolean }> = [];
  basics: any[] = []; requests: any[] = []; audits: any[] = [];
  inTransaction = false; snapshot: any; commits = 0; rollbacks = 0; releases = 0;
  missing = false; failSql = ""; updateConflict = false;
  async beginTransaction() {
    this.inTransaction = true;
    this.snapshot = structuredClone({ basics: this.basics, requests: this.requests, audits: this.audits });
  }
  async commit() { this.commits++; this.inTransaction = false; }
  async rollback() { this.rollbacks++; Object.assign(this, this.snapshot); this.inTransaction = false; }
  release() { this.releases++; }
  async execute(sql: string, values: any[] = []): Promise<any> {
    this.calls.push({ sql, values, inTransaction: this.inTransaction });
    if (this.failSql && sql.includes(this.failSql)) throw Object.assign(new Error("fake DB failure"), { code: "TEST_FAILURE" });
    if (sql.startsWith("CREATE TABLE")) { this.missing = false; return [{ affectedRows: 0 }]; }
    if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE") {
      const currentRoles = new Map([[7, "super_admin"], [8, "super_admin"], [9, "parent"]]);
      return [currentRoles.has(values[0]) ? [{ id: values[0], role: currentRoles.get(values[0]) }] : []];
    }
    if (sql.includes("FROM miban_product_basics WHERE")) {
      if (this.missing) throw Object.assign(new Error("old database"), { code: "ER_NO_SUCH_TABLE" });
      return [this.basics.filter(r => r.storefront === values[0]).map(r => ({ ...r })).sort((a, b) => a.product_key.localeCompare(b.product_key))];
    }
    if (sql.includes("SELECT * FROM miban_product_basics_requests")) return [this.requests.filter(r => r.storefront === values[0] && r.operator_id === values[1] && r.request_id === values[2])];
    if (sql.startsWith("INSERT INTO miban_product_basics (") ) {
      if (this.basics.some(r => r.storefront === values[0] && r.product_key === values[1])) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
      this.basics.push({ storefront: values[0], product_key: values[1], version: values[2], override_json: values[3], operator_id: values[4] });
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith("UPDATE miban_product_basics SET")) {
      const r = this.basics.find(r => r.storefront === values[3] && r.product_key === values[4] && r.version === values[5]);
      if (!r || this.updateConflict) return [{ affectedRows: 0 }];
      Object.assign(r, { version: values[0], override_json: values[1], operator_id: values[2] });
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith("INSERT INTO miban_product_basics_audits")) { this.audits.push({ values }); return [{ affectedRows: 1 }]; }
    if (sql.startsWith("INSERT INTO miban_product_basics_requests")) {
      this.requests.push({ storefront: values[0], operator_id: values[1], request_id: values[2], product_key: values[3], input_hash: values[4], response_json: values[5] });
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Unexpected SQL in fake DB: ${sql}`);
  }
}
beforeEach(() => { holder.db = new FakeDB(); holder.reads = 0; holder.transactions = 0; holder.nextTransactionIsWork = false; holder.grants.clear(); holder.revokeAfterPreflight = false; holder.permissionChecks = []; });

describe("基础资料持久化与幂等版本锁（只使用fake DB）", () => {
  it("旧表不存在仅fallback模板，不执行DDL/seed；锁全商城按product_key排序", async () => {
    const db = holder.db as FakeDB; db.missing = true;
    const products = await getResolvedMibanLimitedProducts(db, true);
    expect(products.length).toBe(mibanLimitedProducts.length);
    expect(products.every(p => p.productBasics?.version === 0)).toBe(true);
    expect(db.calls).toHaveLength(1); expect(db.calls[0]).toMatchObject({ values: [STORE] });
    expect(db.calls[0].sql).toContain("ORDER BY product_key FOR UPDATE");
    expect(holder.reads).toBe(0);
    const publicCatalog = await getMibanProductBasicsCatalog(STORE, db);
    expect(publicCatalog.products.some(p => p.status === "draft" && !p.publicPreview)).toBe(false);
    expect(db.calls.every(c => c.sql.startsWith("SELECT"))).toBe(true);
    expect(await getResolvedMibanLimitedProduct("nonexistent", db)).toBeUndefined();
    await expect(getResolvedMibanLimitedProducts(undefined, true)).rejects.toThrow("既有事务");
  });
  it("真实save写覆盖/审计/响应并version+1；DDL事务外，绝不写库存/钱包", async () => {
    const db = holder.db as FakeDB;
    const record = await saveMibanProductBasics(actor, input());
    expect(record).toMatchObject({ productKey: base.key, version: 1, name: "真实保存的新商品名" });
    expect(db.basics).toHaveLength(1); expect(db.audits).toHaveLength(1); expect(db.requests).toHaveLength(1); expect(db.commits).toBe(1);
    expect(db.calls.filter(c => c.sql.startsWith("CREATE TABLE")).every(c => !c.inTransaction)).toBe(true);
    const transactionCalls = db.calls.filter(c => c.inTransaction);
    expect(transactionCalls[0].sql).toContain("ORDER BY product_key FOR UPDATE");
    expect(db.calls.every(c => !/wallet|balance|miban_limited_sku_state|INSERT INTO users/i.test(c.sql))).toBe(true);
    const stored = JSON.parse(db.basics[0].override_json);
    expect(stored).not.toHaveProperty("brand"); expect(stored).not.toHaveProperty("card");
    expect(stored.skus.every((s: any) => !s.image && !s.detailImages)).toBe(true);
    const auditBefore = JSON.parse(db.audits[0].values[6]); const auditAfter = JSON.parse(db.audits[0].values[7]);
    expect(auditBefore.version).toBe(0); expect(auditAfter.version).toBe(1); expect(auditAfter).not.toHaveProperty("baseProduct");
    const r = await getResolvedMibanLimitedProduct(base.key, db);
    expect(r!.card.title).toBe(record.name); expect(r!.detail.title).toBe(record.name); expect(r!.detail.heroImages).toEqual(base.detail.heroImages);
  });
  it("重试相同requestId返回原响应，不再写；相同ID不同内容或商品拒绝", async () => {
    const db = holder.db as FakeDB;
    const first = await saveMibanProductBasics(actor, input());
    expect(await saveMibanProductBasics(actor, input())).toEqual(first);
    expect(db.basics[0].version).toBe(1); expect(db.requests).toHaveLength(1); expect(db.audits).toHaveLength(1);
    await expect(saveMibanProductBasics(actor, input({ name: "其他内容" }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(saveMibanProductBasics(actor, { ...input(), productKey: mibanLimitedProducts[0].key })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("requestId按当前管理员用户隔离，商城/未知身份拒绝且不建表/连接", async () => {
    await saveMibanProductBasics(actor, input());
    const other = { id: 8, role: "super_admin" };
    const r = await saveMibanProductBasics(other, input({ information: { origin: "浙江省" } }, 1));
    expect(r.version).toBe(2); expect(holder.db.requests.map((r: any) => r.operator_id)).toEqual([7, 8]);
    const reads = holder.reads, transactions = holder.transactions;
    await expect(saveMibanProductBasics(actor, { ...input(), storefront: "other" } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(saveMibanProductBasics(actor, { ...input(), productKey: "new-product" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(saveMibanProductBasics({ id: 8, role: "supplier" }, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(saveMibanProductBasics(actor, { ...input(), requestId: "bad" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(holder.reads).toBe(reads + 1); expect(holder.transactions).toBe(transactions);
    expect(holder.permissionChecks.at(-1)).toMatchObject({ actorId: 8, productKey: base.key, locking: false });
  });
  it("每次名称、价格/规格、信息、配送均提升version并改变revision", async () => {
    const db = holder.db as FakeDB;
    const before = await getMibanProductBasicsCatalog(STORE, db);
    await saveMibanProductBasics(actor, input());
    await saveMibanProductBasics(actor, input({ information: { dispatchLocation: "浙江省杭州市" } }, 1, 2));
    await saveMibanProductBasics(actor, input({ shipping: { mode: "collect", coverage: "only", provinces: ["浙江省"] } }, 2, 3));
    const list = base.skus.map(toProductBasicsSku); list[0].priceCny = 100.01;
    const last = await saveMibanProductBasics(actor, input({ skus: list }, 3, 4));
    expect(last.version).toBe(4); expect(last.shipping.mode).toBe("collect"); expect(last.information.dispatchLocation).toBe("浙江省杭州市");
    expect(last.name).toBe("真实保存的新商品名"); expect(last.skus[0].priceCny).toBe(100.01);
    const after = await getMibanProductBasicsCatalog(STORE, db); expect(after.revision).not.toBe(before.revision);
    expect(db.audits).toHaveLength(4);
  });
  it("陈旧version/CAS失败都CONFLICT且不持久化部分内容", async () => {
    const db = holder.db as FakeDB;
    await saveMibanProductBasics(actor, input());
    await expect(saveMibanProductBasics(actor, input({ name: "stale" }, 0, 2))).rejects.toMatchObject({ code: "CONFLICT" });
    db.updateConflict = true;
    await expect(saveMibanProductBasics(actor, input({ name: "CAS conflict" }, 1, 3))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(db.basics[0].version).toBe(1); expect(db.requests).toHaveLength(1); expect(db.audits).toHaveLength(1); expect(db.rollbacks).toBe(2);
  });
  it.each(["INSERT INTO miban_product_basics_audits", "INSERT INTO miban_product_basics_requests"])("%s失败回滚版本/覆盖/日志/请求", async failSql => {
    const db = holder.db as FakeDB; db.failSql = failSql;
    await expect(saveMibanProductBasics(actor, input())).rejects.toThrow("fake DB failure");
    expect(db.basics).toHaveLength(0); expect(db.audits).toHaveLength(0); expect(db.requests).toHaveLength(0);
    expect(db.rollbacks).toBe(1); expect(db.commits).toBe(0); expect(db.releases).toBeGreaterThan(0);
  });
  it("保存新增SKU默认inactive并标记，后续编辑和读取保留source、图片、稳定id", async () => {
    const db = holder.db as FakeDB;
    const source = toProductBasicsSku(base.skus[0]); const added: any = { ...source, id: "new-box", sourceSkuId: source.id, priceCny: 12.34 }; delete added.active;
    const record = await saveMibanProductBasics(actor, input({ skus: [...base.skus.map(toProductBasicsSku), added] }));
    expect(record.skus.at(-1)).toMatchObject({ id: "new-box", active: false, sourceSkuId: source.id });
    const r = await getResolvedMibanLimitedProduct(base.key, db);
    expect(r!.skus.at(-1)!.productBasics).toEqual({ isNew: true, sourceSkuId: source.id });
    await saveMibanProductBasics(actor, input({ name: "新增规格后修改标题" }, 1, 2));
    const updated = await getResolvedMibanLimitedProduct(base.key, db);
    expect(updated!.skus.at(-1)!.detailImages).toEqual(base.skus[0].detailImages);
    expect(updated!.productBasics!.addedSkuIds).toEqual(["new-box"]);
  });
  it("reject存储未知字段且不读取其他商城覆盖，不悄悄容许篡改海报", async () => {
    const db = holder.db as FakeDB;
    db.basics.push({ storefront: "other", product_key: base.key, version: 1, override_json: JSON.stringify({ name: "其他商城" }) });
    expect((await getResolvedMibanLimitedProduct(base.key, db))!.detail.title).toBe(base.detail.title);
    db.basics.push({ storefront: STORE, product_key: base.key, version: 1, override_json: JSON.stringify({ name: "被篡改", image: "https://bad" }) });
    await expect(getResolvedMibanLimitedProducts(db)).rejects.toThrow();
  });
  it("adminCatalog含全部模板和version0，非super_admin不可读管理员接口", async () => {
    const result = await getMibanProductBasicsAdminCatalog(actor, STORE, holder.db);
    expect(result.products).toHaveLength(mibanLimitedProducts.length);
    expect(result.products[0].baseProduct).toEqual(mibanLimitedProducts[0]);
    await expect(getMibanProductBasicsAdminCatalog({ id: 9, role: "admin" }, STORE, holder.db)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("root router公开catalog，普通/供货商/realUser代入拒绝adminCatalog/save；strict拒绝未知keys", async () => {
    const caller = mibanProductBasicsRouter.createCaller({ user: null, isGuest: true, req: {}, res: {} } as any);
    expect((await caller.catalog({ storefront: STORE })).products.length).toBeGreaterThan(0);
    for (const role of ["parent", "supplier", "admin"]) {
      const c = mibanProductBasicsRouter.createCaller({ user: { id: 9, role }, realUser: { id: 1, role: "super_admin" }, isGuest: false, req: {}, res: {} } as any);
      await expect(c.adminCatalog({ storefront: STORE })).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(c.save(productBasicsSaveSchema.parse(input()))).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    const c = mibanProductBasicsRouter.createCaller({ user: actor, isGuest: false, req: {}, res: {} } as any);
    await expect(c.catalog({ storefront: STORE, bad: true } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.save({ ...input(), patch: { name: "bad", image: "https://bad" } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("分销商当前商品授权可保存，操作人使用本人ID且海报和管理员目录权限不变", async () => {
    const distributor = { id: 9, role: "parent" };
    holder.grants.add(`${distributor.id}:${base.key}`);
    const saved = await saveMibanProductBasics(distributor, input({ name: "已授权分销商修改" }));
    expect(saved.name).toBe("已授权分销商修改");
    expect(saved.baseProduct.detail.heroImages).toEqual(base.detail.heroImages);
    expect(holder.db.audits[0].values[2]).toBe(distributor.id);
    expect(holder.permissionChecks).toEqual([{ actorId: 9, productKey: base.key, locking: false }, { actorId: 9, productKey: base.key, locking: true }]);
    await expect(getMibanProductBasicsAdminCatalog(distributor, STORE, holder.db)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("撤销编辑授权后相同requestId也不能返回旧成功响应", async () => {
    const distributor = { id: 9, role: "parent" }; holder.grants.add(`9:${base.key}`);
    await saveMibanProductBasics(distributor, input());
    holder.grants.clear(); const commits = holder.db.commits;
    await expect(saveMibanProductBasics(distributor, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(holder.db.commits).toBe(commits); expect(holder.db.audits).toHaveLength(1); expect(holder.db.requests).toHaveLength(1);
  });
  it("只读预核验后撤权在同一保存事务内拒绝，零覆盖与审计写入", async () => {
    const distributor = { id: 9, role: "parent" }; holder.grants.add(`9:${base.key}`); holder.revokeAfterPreflight = true;
    await expect(saveMibanProductBasics(distributor, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(holder.db.basics).toHaveLength(0); expect(holder.db.audits).toHaveLength(0); expect(holder.db.requests).toHaveLength(0);
    expect(holder.db.rollbacks).toBe(1);
    expect(holder.db.calls.filter((c: any) => c.inTransaction)[0].sql).toContain("ORDER BY product_key FOR UPDATE");
    expect(holder.permissionChecks.map(c => c.locking)).toEqual([false, true]);
  });
  it("ensure是纯空DDL且绝不会自动seed，重复ensure不重复执行", async () => {
    await ensureMibanProductBasicsInfrastructure(); await ensureMibanProductBasicsInfrastructure();
    expect(holder.db.basics).toHaveLength(0);
    expect(holder.db.calls.every((c: any) => c.sql.startsWith("CREATE TABLE IF NOT EXISTS") && !c.inTransaction)).toBe(true);
  });
});
