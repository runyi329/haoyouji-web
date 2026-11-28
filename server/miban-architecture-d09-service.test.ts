import { beforeEach, describe, expect, it, vi } from "vitest";
// Only external DB factories/login-block boundary are isolated. New scope guard and
// existing catalog, current-role reader, grants and save replay service are REAL.
const boundary = vi.hoisted(() => ({ connector: vi.fn(() => { throw new Error("D09 REAL DB FORBIDDEN"); }), connection: null as any }));
vi.mock("./db", () => ({ getDbConnection: boundary.connector,
  getDbTransactionConnection: vi.fn(async () => boundary.connection),
  getActiveZidingLoginBlock: vi.fn(async () => null), setCurrentIsGuest: vi.fn() }));
import { getMibanD09ChannelCatalog, mibanD09ChannelsRouter } from "./miban-architecture-d09-router";
import { MIBAN_D09_CHANNELS, MIBAN_D09_OPERATING_SPACE_ID, mibanD09ChannelProductKeys } from "../shared/miban-architecture-d09-channels";
import { readCurrentMibanProductActorInTransaction, assertMibanProductActorPermission } from "./miban-supplier-product-permissions";
import { saveMibanProductBasics } from "./miban-product-basics";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { mibanD09ScopeProcedure } from "./miban-architecture-d09-procedure";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { router } from "./_core/trpc";
import { z } from "zod";
const identity = supplierProductPermissionIdentities().find(identity => identity.seriesKey === "herbalife")!;
const currentSql = "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE";
function fixture() {
  const state = { role: "parent", member: 1, active: 1, supplierId: 3, currentActorMissing: false, inTransaction: true };
  const execute = vi.fn(async (sql: string, values: any[] = []): Promise<any> => {
    if (!state.inTransaction) throw new Error("D09 fixture requires caller transaction");
    if (!sql.startsWith("SELECT")) throw new Error(`D09 READ ONLY SQL: ${sql}`);
    if (sql === currentSql) return [state.currentActorMissing ? [] : [{ id: values[0], role: state.role }]];
    if (sql.includes("FROM miban_supplier_series")) return [[{ seriesKey: identity.seriesKey, supplierId: state.supplierId }]];
    if (sql.includes("FROM miban_suppliers")) return [[{ id: 3, active: state.active }]];
    if (sql.includes("FROM miban_supplier_members")) return [[{ supplierId: 3, userId: values[0], active: state.member }]];
    if (sql.includes("FROM miban_supplier_product_permissions")) return [[{ can_edit_basics: 1, can_manage_listing: 1, scope_mode: "products", product_keys_json: JSON.stringify([identity.productKey]) }]];
    if (sql.includes("FROM miban_product_basics WHERE")) return [[]];
    throw new Error(`D09 UNKNOWN FIXTURE SQL: ${sql}`);
  });
  return { state, execute };
}
beforeEach(() => { boundary.connector.mockClear(); boundary.connection = null; });
describe("D09 actual shared catalog and locked authorization boundaries", () => {
  it("actual scope builder retains original identity and login guard, rejecting tenant before Zod stripping", async () => {
    const resolver = vi.fn(() => ({ success: true }));
    const api = router({ command: mibanD09ScopeProcedure.concat(mibanProtectedProcedure)
      .input(z.object({ orderId: z.string() })).mutation(({ input }) => resolver(input)) });
    const ctx = { user: { id: 9, role: "parent" }, isGuest: false, isViewingAs: false } as any;
    await expect(api.createCaller(ctx).command({ orderId: "9007199254740993", tenantId: "other" } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(api.createCaller({ ...ctx, isViewingAs: true }).command({ orderId: "9007199254740993" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.createCaller({ ...ctx, user: null }).command({ orderId: "9007199254740993" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(resolver).not.toHaveBeenCalled();
    await expect(api.createCaller(ctx).command({ orderId: "9007199254740993" })).resolves.toEqual({ success: true });
    expect(resolver).toHaveBeenCalledWith({ orderId: "9007199254740993" });
    expect(boundary.connector).not.toHaveBeenCalled();
  });
  it("public registry discloses one shared space and no DB or empty-mall side effects", async () => {
    const result = await mibanD09ChannelsRouter.createCaller({ isGuest: true } as any).registry();
    expect(result.operatingSpaceId).toBe(MIBAN_D09_OPERATING_SPACE_ID);
    expect(result.independentSpace.enabled).toBe(false);
    expect(result.channels).toEqual(MIBAN_D09_CHANNELS);
    expect(boundary.connector).not.toHaveBeenCalled();
  });
  it("real channel metadata validates a registered stable binding without fake persistence or read-side DDL", async () => {
    const caller = mibanD09ChannelsRouter.createCaller({ isGuest: true } as any);
    const result = await caller.channel({ channelId: "miban-limited:brand:herbalife" });
    expect(result).toMatchObject({ id: "miban-limited:brand:herbalife", storefront: MIBAN_D09_OPERATING_SPACE_ID,
      kind: "display_channel", seriesKey: "herbalife", independentSellerPricingEnabled: false });
    await expect(caller.channel({ channelId: "another-mall" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(boundary.connector).not.toHaveBeenCalled();
  });
  it("channel catalog reads the existing storefront on the SAME executor, no DDL", async () => {
    const db = fixture(); const channel = MIBAN_D09_CHANNELS.find(channel => channel.seriesKey === "herbalife")!;
    const result = await getMibanD09ChannelCatalog({ channelId: channel.id }, db);
    expect(result.products.length).toBeGreaterThan(0);
    expect(result.products.every(product => mibanD09ChannelProductKeys(channel)!.includes(product.key))).toBe(true);
    expect(result.channel.independentSellerPricingEnabled).toBe(false);
    expect(result.revision).toMatch(/^[a-f0-9]{64}$/);
    expect(db.execute.mock.calls).toEqual([["SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key", [MIBAN_D09_OPERATING_SPACE_ID]]]);
    expect(boundary.connector).not.toHaveBeenCalled();
  });
  it("catalog SQL failure is not a fake empty channel or template-success response", async () => {
    const execute = vi.fn(async () => { throw new Error("fictional SQL failure"); });
    await expect(getMibanD09ChannelCatalog({ channelId: MIBAN_D09_OPERATING_SPACE_ID }, { execute })).rejects.toThrow("fictional SQL failure");
  });
  it("unknown channel is rejected before any existing catalog read", async () => {
    const db = fixture();
    await expect(getMibanD09ChannelCatalog({ channelId: "second-mall" }, db)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.execute).not.toHaveBeenCalled();
  });
  it("new real public route refuses extra tenant and unknown spaces without SQL", async () => {
    const caller = mibanD09ChannelsRouter.createCaller({ isGuest: true } as any);
    await expect(caller.catalog({ channelId: MIBAN_D09_OPERATING_SPACE_ID, tenantId: "other" } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.catalog({ channelId: "second-mall" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(boundary.connector).not.toHaveBeenCalled();
  });
  it("selection does not grant permissions; REAL current user/member/series/grant locks stay on caller executor", async () => {
    const db = fixture();
    const current = await readCurrentMibanProductActorInTransaction(db, { id: 9 });
    await assertMibanProductActorPermission(db, current, identity.productKey, "edit", true);
    expect(db.execute.mock.calls[0]).toEqual([currentSql, [9]]);
    expect(db.execute.mock.calls.slice(1).every(([sql]) => sql.endsWith("FOR UPDATE"))).toBe(true);
    expect(boundary.connector).not.toHaveBeenCalled();
    db.state.member = 0;
    await expect(assertMibanProductActorPermission(db, current, identity.productKey, "edit", true)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each(["supplier_inactive", "membership_revoked", "series_reassigned", "user_deleted"])("current %s cannot inherit cached role or selected channel rights", async reason => {
    const db = fixture();
    if (reason === "supplier_inactive") db.state.active = 0;
    if (reason === "membership_revoked") db.state.member = 0;
    if (reason === "series_reassigned") db.state.supplierId = 4;
    if (reason === "user_deleted") db.state.currentActorMissing = true;
    await expect((async () => {
      const current = await readCurrentMibanProductActorInTransaction(db, { id: 9 });
      await assertMibanProductActorPermission(db, current, identity.productKey, "edit", true);
    })()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.execute.mock.calls[0]).toEqual([currentSql, [9]]);
    expect(db.execute.mock.calls.every(([sql]) => sql.startsWith("SELECT"))).toBe(true);
  });
  it("replay of an original UUID after revoked membership is rejected by REAL save service before receipt or DDL", async () => {
    const db = fixture(); db.state.member = 0;
    const rollback = vi.fn(async () => {}), release = vi.fn(), beginTransaction = vi.fn(async () => {});
    boundary.connection = { execute: db.execute, beginTransaction, rollback, release };
    await expect(saveMibanProductBasics({ id: 9, role: "super_admin" }, {
      storefront: MIBAN_D09_OPERATING_SPACE_ID, productKey: identity.productKey, version: 0,
      requestId: "00000000-0000-4000-8000-000000000009", patch: { name: "旧请求重放" },
    })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(beginTransaction).toHaveBeenCalledTimes(1); expect(rollback).toHaveBeenCalledTimes(1); expect(release).toHaveBeenCalledTimes(1);
    expect(db.execute.mock.calls[0]).toEqual([currentSql, [9]]);
    expect(db.execute.mock.calls.some(([sql]) => sql.includes("miban_product_basics_requests"))).toBe(false);
    expect(boundary.connector).not.toHaveBeenCalled();
  });
});
