import { describe, it, expect, vi } from "vitest";
vi.mock("./db", () => ({ getDbConnection: vi.fn(() => { throw new Error("REAL_DB_FORBIDDEN"); }), getDbTransactionConnection: vi.fn(() => { throw new Error("REAL_DB_FORBIDDEN"); }), setCurrentIsGuest: vi.fn(), getActiveZidingLoginBlock: vi.fn(async () => null) }));
import { createMibanD16Router } from "./miban-architecture-d16-router";
import { createMibanD16Service } from "./miban-architecture-d16-service";
import { getMibanD16PublicAvailability, assertMibanD16ReadyInTransaction, assertMibanD16UnlimitedWriteInTransaction, invalidateMibanD16CountInTransaction, readMibanD16ReadyInTransaction } from "./miban-architecture-d16-ready";
import { D16FakeDatabase } from "./miban-architecture-d16-fixture";
import { inventoryFixtureProduct as product, inventoryFixtureSupplier as supplierId } from "./miban-inventory-fixture";
import { d16CountInputSchema } from "../shared/miban-architecture-d16-stock-readiness";
const scope = { storefront: "miban-limited", supplierId } as const;
const sku = { productKey: product.key, skuId: product.skus[0].id };
const uuid = (n = 1) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const input = (extra: any = {}) => ({ ...scope, ...sku, countedAtMs: 1799999999000, sellableQty: 9, expectedStockQty: 8, expectedStockVersion: "0", expectedEvidenceVersion: "0", evidenceVersion: "fictional-count-v1", evidenceRef: "isolated-test-evidence", channelMode: "non_overlapping_quota", channelExplanation: "fictional dedicated miban quota; no shared external channel units; no bidirectional sync", confirmedPhysicalCount: true, note: "isolated fictional test only", requestId: uuid(), ...extra });
function setup(ctx: any = {}) {
  const db = new D16FakeDatabase(); const ddl = new D16FakeDatabase();
  const deps = { transactionFactory: async () => db, infrastructureFactory: async () => ddl, now: () => 1800000000000 };
  const actor = { id: 42, role: "supplier" };
  const caller = createMibanD16Router(deps).createCaller({ user: actor, realUser: null, isViewingAs: false, isGuest: false, ...ctx } as any);
  return { db, ddl, caller, service: createMibanD16Service(deps), actor };
}
const permitInput = (extra: any = {}) => ({ ...scope, ...sku, expectedEvidenceVersion: "1", requestId: uuid(2), permitted: true, evidenceVersion: "fictional-platform-v1", evidenceRef: "isolated-platform-approval", note: "fictional platform exception", ...extra });
describe("D16 inventory confirmation and explicit unlimited permission", () => {
  it("integrated D19 missing independent quota never becomes publicly sellable after a real count", async () => {
    const s = setup(); s.db.quotaApproved = false;
    await s.caller.recordCount(input());
    const readiness = await readMibanD16ReadyInTransaction(s.db, sku);
    expect(readiness.status).toBe("ready_finite");
    const publicRows = await getMibanD16PublicAvailability(s.db);
    expect(publicRows.find(p => p.productKey===sku.productKey && p.skuId===sku.skuId)?.isOnSale).toBe(false);
  });
  it("requires real count affirmation, time, nonnegative sellable qty and no client actor/ownership injection", () => {
    expect(d16CountInputSchema.parse(input()).supplierId).toBe("9007199254740993");
    for (const extra of [{ sellableQty: -1 }, { confirmedPhysicalCount: false }, { evidenceRef: "" }, { evidenceVersion: "" }, { channelExplanation: "" }, { responsibleId: "1" }, { role: "super_admin" }, { countedAtMs: "2026-01-01" }, { expectedStockVersion: "01" }]) expect(d16CountInputSchema.safeParse(input(extra)).success).toBe(false);
  });
  it.each([{ user: null }, { isViewingAs: true }, { realUser: { id: 77 } }])("identity substitution refuses before factories %#", async ctx => {
    const s = setup(ctx); await expect(s.caller.recordCount(input())).rejects.toBeTruthy(); expect(s.db.calls).toEqual([]); expect(s.ddl.calls).toEqual([]);
  });
  it.each(["member", "supplier", "series", "grant", "sku", "subject", "stale-admin"])("%s denies before any DDL or business write", async condition => {
    const s = setup(condition === "stale-admin" ? { user: { id: 42, role: "super_admin" } } : {});
    if (condition === "member" || condition === "stale-admin") s.db.memberActive = 0;
    if (condition === "supplier") s.db.supplierActive = 0;
    if (condition === "series") s.db.assigned = false;
    if (condition === "grant") s.db.grant.can_manage_inventory = 0;
    await expect(s.caller.recordCount(input(condition === "sku" ? { skuId: "arbitrary-client-sku" } : condition === "subject" ? { supplierId: "2" } : {}))).rejects.toBeTruthy();
    expect(s.ddl.calls).toEqual([]); expect(s.db.calls.every(q => q.sql.startsWith("SELECT"))).toBe(true);
  });
  it("unconfirmed production stock is pending; read has no DDL, no fake confirmation and current-role lock first", async () => {
    const s = setup(); const result = await s.caller.catalog(scope);
    expect(result.skus[0]).toMatchObject({ status: "pending_check", count: null, permit: null, stockQty: 8, evidenceVersion: "0" });
    expect(s.db.calls[0].sql).toBe("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE");
    expect(s.db.calls.every(q => q.sql.startsWith("SELECT"))).toBe(true); expect(s.ddl.calls).toEqual([]);
    await expect(assertMibanD16ReadyInTransaction(s.db, sku)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("real count shares original SKU, monotonic version, old inventory UUID/audit, remains off and uses same physical executor", async () => {
    const s = setup(); s.db.stocks[`${sku.productKey}:${sku.skuId}`].is_active = 0;
    const result = await s.caller.recordCount(input());
    expect(result).toMatchObject({ success: true, version: "1", stockQty: 9, readiness: { status: "ready_finite", supplierId, count: { responsibleId: "42", countedAtMs: 1799999999000, recordedAtMs: 1800000000000, sellableQty: 9, channelMode: "non_overlapping_quota", stockVersion: "1" } } });
    expect(s.db.stocks[`${sku.productKey}:${sku.skuId}`].is_active).toBe(0); expect(s.db.versions[`${sku.productKey}:${sku.skuId}`]).toBe("1");
    expect(s.db.audits[0]).toMatchObject({ supplier_id: supplierId, event_type: "d16_count", observed_at_ms: 1800000000000 }); expect(s.db.requests).toHaveLength(1);
    expect(s.db.calls.filter(q => /^(INSERT|UPDATE)/.test(q.sql)).every(q => q.inTransaction)).toBe(true);
    expect(s.ddl.calls.every(q => q.sql.startsWith("CREATE TABLE") && !q.inTransaction)).toBe(true);
    expect(s.db.rollbacks).toBe(1); expect(s.db.releases).toBe(2); expect(s.db.commits).toBe(1);
  });
  it("same UUID same payload returns original receipt once; changed input and revoked replay cannot return cached success", async () => {
    const s = setup(); const result = await s.caller.recordCount(input());
    expect(await s.caller.recordCount(input())).toEqual(result); expect(s.db.requests).toHaveLength(1); expect(s.db.audits).toHaveLength(1);
    await expect(s.caller.recordCount(input({ sellableQty: 10 }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    s.db.memberActive = 0; await expect(s.caller.recordCount(input())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("permission revocation after preflight is reread in work transaction", async () => {
    const s = setup(); let begins = 0; s.db.onBegin = () => { if (++begins === 2) s.db.grant.can_manage_inventory = 0; };
    await expect(s.caller.recordCount(input())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(s.db.evidence).toEqual({}); expect(s.db.requests).toHaveLength(0);
  });
  it.each([{ expectedStockQty: 7 }, { expectedStockVersion: "1" }, { expectedEvidenceVersion: "1" }, { countedAtMs: 1800000000001 }])("stale snapshot or future time refuses %j", async extra => {
    const s = setup(); await expect(s.caller.recordCount(input(extra))).rejects.toBeTruthy(); expect(s.db.stocks[`${sku.productKey}:${sku.skuId}`].stock_qty).toBe(8); expect(s.db.evidence).toEqual({});
  });
  it("supplier cannot grant unlimited, stale ctx admin cannot, platform requires count evidence and does not set -1/on-sale", async () => {
    const s = setup({ user: { id: 42, role: "super_admin" } }); await s.caller.recordCount(input());
    await expect(s.caller.platformPermitUnlimited(permitInput())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assertMibanD16UnlimitedWriteInTransaction(s.db, sku, 42)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const empty = setup(); empty.db.role = "super_admin"; await expect(empty.caller.platformPermitUnlimited(permitInput({ expectedEvidenceVersion: "0" }))).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    s.db.role = "super_admin"; const p = await s.caller.platformPermitUnlimited(permitInput());
    expect(p).toMatchObject({ version: "2", stockQty: 9, readiness: { permit: { permitted: true, responsibleId: "42" } } });
    await expect(assertMibanD16UnlimitedWriteInTransaction(s.db, sku, 42)).resolves.toBeUndefined();
    s.db.role = "supplier"; await expect(assertMibanD16UnlimitedWriteInTransaction(s.db, sku, 42)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("old -1 without permit fails, platform permitted -1 is ready, revoked permit synchronously turns listing off without invented finite stock", async () => {
    const s = setup(); await s.caller.recordCount(input()); s.db.stocks[`${sku.productKey}:${sku.skuId}`].stock_qty = -1;
    await expect(assertMibanD16ReadyInTransaction(s.db, sku)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    s.db.role = "super_admin"; await s.caller.platformPermitUnlimited(permitInput());
    expect((await assertMibanD16ReadyInTransaction(s.db, sku)).status).toBe("ready_unlimited");
    const result = await s.caller.platformPermitUnlimited(permitInput({ permitted: false, expectedEvidenceVersion: "2", requestId: uuid(3) }));
    expect(result).toMatchObject({ stockQty: -1, readiness: { status: "pending_check" } }); expect(s.db.stocks[`${sku.productKey}:${sku.skuId}`].is_active).toBe(0);
    await expect(assertMibanD16ReadyInTransaction(s.db, sku)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("sold-out count remains blocked, physical spec change invalidates evidence and arbitrary supplier hint cannot count another owner", async () => {
    const zero = setup(); await zero.caller.recordCount(input({ sellableQty: 0 })); await expect(assertMibanD16ReadyInTransaction(zero.db, sku)).rejects.toBeTruthy();
    const s = setup(); await s.caller.recordCount(input());
    const row = Object.values(s.db.evidence)[0]; const c = JSON.parse(row.count_json); c.specificationHash = "0".repeat(64); row.count_json = JSON.stringify(c);
    expect((await readMibanD16ReadyInTransaction(s.db, sku)).status).toBe("pending_check");
    await expect(readMibanD16ReadyInTransaction(s.db, sku, "2")).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("manual invalidation requires new physical count; independent sale version changes alone do not pretend new count", async () => {
    const s = setup(); await s.caller.recordCount(input()); s.db.versions[`${sku.productKey}:${sku.skuId}`] = "2"; s.db.stocks[`${sku.productKey}:${sku.skuId}`].stock_qty = 8;
    expect((await assertMibanD16ReadyInTransaction(s.db, sku)).count?.stockVersion).toBe("1");
    await invalidateMibanD16CountInTransaction(s.db, sku); expect((await readMibanD16ReadyInTransaction(s.db, sku)).count).toBeNull();
  });
  it.each(["INSERT INTO miban_d16_stock_readiness", "INSERT INTO miban_inventory_audits", "INSERT INTO miban_inventory_requests", "INSERT INTO miban_limited_stock_movements"])("late SQL failure %s rolls stock/version/count/audit/request back", async fail => {
    const s = setup(); s.db.failSql = fail; await expect(s.caller.recordCount(input())).rejects.toBeTruthy();
    expect(s.db.stocks[`${sku.productKey}:${sku.skuId}`].stock_qty).toBe(8); expect(s.db.versions).toEqual({}); expect(s.db.evidence).toEqual({}); expect(s.db.audits).toEqual([]); expect(s.db.requests).toEqual([]);
  });
  it("missing evidence table is pending only, SQL faults are errors and reads never initialize", async () => {
    const s = setup(); s.db.missing = "miban_d16_stock_readiness"; expect((await s.caller.catalog(scope)).skus[0].status).toBe("pending_check"); expect(s.ddl.calls).toEqual([]);
    const broken = setup(); broken.db.failSql = "FROM miban_d16_stock_readiness"; await expect(broken.caller.catalog(scope)).rejects.toBeTruthy(); expect(broken.ddl.calls).toEqual([]);
  });
  it("public availability hides unverified active SKU and does not expose staff or private evidence", async () => {
    const s = setup(); const pending = await getMibanD16PublicAvailability(s.db);
    expect(pending.find(p => p.productKey === sku.productKey && p.skuId === sku.skuId)).toMatchObject({ isOnSale: false, inventoryConfirmation: "pending_check" });
    expect(s.db.calls.every(q => q.sql.startsWith("SELECT") && !q.sql.includes("FOR UPDATE"))).toBe(true);
    await s.caller.recordCount(input());
    const ready = await getMibanD16PublicAvailability(s.db);
    expect(ready.find(p => p.productKey === sku.productKey && p.skuId === sku.skuId)).toMatchObject({ isOnSale: true, inventoryConfirmation: "ready_finite" });
    expect(JSON.stringify(ready)).not.toContain("responsibleId"); expect(JSON.stringify(ready)).not.toContain("isolated-test-evidence");
  });
  it("preflight rollback unknown prevents DDL; commit unknown retains original UUID evidence for original replay", async () => {
    const pre = setup(); pre.db.rollbackFailure = true; await expect(pre.caller.recordCount(input())).rejects.toMatchObject({ message: expect.stringContaining("待核对") }); expect(pre.ddl.calls).toEqual([]);
    const s = setup(); let begins = 0; s.db.onBegin = () => { if (++begins === 2) s.db.commitFailure = true; };
    await expect(s.caller.recordCount(input())).rejects.toMatchObject({ message: expect.stringContaining("待核对") }); expect(s.db.requests).toEqual([]);
  });
});
