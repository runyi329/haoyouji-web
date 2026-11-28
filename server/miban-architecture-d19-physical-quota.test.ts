import { describe, expect, it } from "vitest";
import { d19PhysicalQuotaSchema, prepareD19PhysicalQuotaSave, assertD19UniqueAllocationKeys, assertD19PhysicalQuotaSellable, assertD19PhysicalQuotaStock, isD19PhysicalQuotaSellable, resetD19CopiedQuota, redactD19PhysicalQuota, type D19PhysicalQuota } from "../shared/miban-architecture-d19-physical-quota";
const admin = { id: 7, role: "super_admin" };
const supplier = { id: 9, role: "parent" };
const now = 1795850000000;
const quota = (key = "independent-a"): D19PhysicalQuota => ({ mode: "independent_packaging", allocationKey: key, sourceReference: "fictional physical stock partition document", sourceConfirmed: true });
const sku = (key = "independent-a") => ({ id: "sku-a", quantityPerOrder: 1, netContentText: "1盒", physicalQuota: quota(key) });
function reviewed() { return prepareD19PhysicalQuotaSave([], [sku()], admin, [{ skuId: "sku-a", reference: "fictional platform review evidence" }], now)[0]; }
describe("D19 independent physical quota minimum mode", () => {
  it("stamps source by current actor and requires real platform review before sellable", () => {
    const declared = prepareD19PhysicalQuotaSave([], [sku()], supplier, [], now)[0];
    expect(declared.physicalQuota.sourceConfirmation).toEqual({ actorId: "9", confirmedAtMs: now });
    expect(() => assertD19PhysicalQuotaSellable(declared)).toThrow("实物额度待核对");
    const checked = prepareD19PhysicalQuotaSave([declared], [declared], admin, [{ skuId: declared.id, reference: "fictional reviewed partition" }], now + 1)[0];
    expect(assertD19PhysicalQuotaSellable(checked).platformConfirmation).toEqual({ actorId: "7", confirmedAtMs: now + 1, reference: "fictional reviewed partition" });
  });
  it("never auto-approves source or platform based on asset inheritance", () => {
    expect(() => assertD19PhysicalQuotaSellable({ id: "copied" })).toThrow("待核对");
    const copied = resetD19CopiedQuota({ ...reviewed(), id: "copied", sourceSkuId: "sku-a" });
    expect(copied).not.toHaveProperty("physicalQuota");
    expect(copied.sourceSkuId).toBe("sku-a");
  });
  it("rejects supplier self-review and source-unconfirmed platform review", () => {
    expect(() => prepareD19PhysicalQuotaSave([], [sku()], supplier, [{ skuId: "sku-a", reference: "fictional" }], now)).toThrow("仅平台当前超级管理员");
    expect(() => prepareD19PhysicalQuotaSave([], [{ ...sku(), physicalQuota: { ...quota(), sourceConfirmed: false } }], admin, [{ skuId: "sku-a", reference: "fictional" }], now)).toThrow("来源尚未确认");
  });
  it("rejects forged/copied platform and source actor IDs rather than accepting client time", () => {
    const checked = reviewed();
    expect(() => prepareD19PhysicalQuotaSave([], [checked], admin, [], now)).toThrow("只能由服务端写入");
    expect(() => prepareD19PhysicalQuotaSave([checked], [{ ...checked, physicalQuota: { ...checked.physicalQuota, sourceConfirmation: { actorId: "99", confirmedAtMs: now } } }], supplier, [], now)).toThrow("只能由服务端写入");
  });
  it("source or physical specification changes invalidate platform verification; price/copy edits do not", () => {
    const checked = reviewed();
    for (const next of [{ ...checked, quantityPerOrder: 2 }, { ...checked, netContentText: "2盒" }, { ...checked, physicalQuota: { ...checked.physicalQuota, sourceReference: "new fictional partition" } }]) {
      const result = prepareD19PhysicalQuotaSave([checked], [next], supplier, [], now + 1)[0];
      expect(result.physicalQuota.platformConfirmation).toBeUndefined();
      expect(result.physicalQuota.sourceConfirmation?.actorId).toBe("9");
      expect(() => assertD19PhysicalQuotaSellable(result)).toThrow("待核对");
    }
    const unchanged = prepareD19PhysicalQuotaSave([checked], [{ ...checked, priceCny: 2, name: "new price/copy" }], supplier, [], now + 1)[0];
    expect(unchanged.physicalQuota).toEqual(checked.physicalQuota);
  });
  it("supports reviewed non-overlapping allocations without component quantity copies", () => {
    const result = prepareD19PhysicalQuotaSave([], [{ ...sku(), physicalQuota: { ...quota(), mode: "non_overlapping_allocation" as const } }], admin, [{ skuId: "sku-a", reference: "fictional partition review" }], now)[0];
    expect(assertD19PhysicalQuotaSellable(result).mode).toBe("non_overlapping_allocation");
    expect(Object.keys(result.physicalQuota).some(key => /quantity|stock|component/i.test(key))).toBe(false);
  });
  it("rejects shared-components mode; never pretends half BOM support", () => {
    expect(() => prepareD19PhysicalQuotaSave([], [{ ...sku(), physicalQuota: { ...quota(), mode: "shared_components" as const } }], admin, [], now)).toThrow("共用组成库存未启用");
    expect(() => assertD19PhysicalQuotaSellable({ ...reviewed(), physicalQuota: { ...reviewed().physicalQuota, mode: "shared_components" } })).toThrow("共用组成库存未启用");
  });
  it("rejects duplicate independent partition IDs across SKUs/products", () => {
    expect(() => assertD19UniqueAllocationKeys([{ key: "one", skus: [sku()] }, { key: "two", skus: [{ ...sku(), id: "sku-b" }] }])).toThrow("不可分配给多个SKU");
    expect(() => assertD19UniqueAllocationKeys([{ key: "one", skus: [sku()] }, { key: "two", skus: [{ ...sku("independent-b"), id: "sku-b" }] }])).not.toThrow();
  });
  it.each([-1, -2, NaN, Infinity, 0.1, 2147483648])("refuses unlimited or invalid physical quantity %s", value => {
    expect(() => assertD19PhysicalQuotaStock(value)).toThrow("有限库存");
    expect(isD19PhysicalQuotaSellable(reviewed(), value)).toBe(false);
  });
  it("zero is valid finite bookkeeping but not sellable", () => { expect(() => assertD19PhysicalQuotaStock(0)).not.toThrow(); expect(isD19PhysicalQuotaSellable(reviewed(), 0)).toBe(false); expect(isD19PhysicalQuotaSellable(reviewed(), 12)).toBe(true); });
  it("does not delete existing declarations or trust unrecognized evidence fields", () => {
    expect(() => prepareD19PhysicalQuotaSave([reviewed()], [{ id: "sku-a" }], supplier, [], now)).toThrow("不可删除");
    expect(() => d19PhysicalQuotaSchema.parse({ ...quota(), stockQty: 9999 })).toThrow();
    expect(() => d19PhysicalQuotaSchema.parse({ ...quota(), sourceReference: "<script>fake</script>" })).toThrow();
  });
  it("keeps string IDs, epoch milliseconds, and redacts internal references in public output", () => {
    const checked = reviewed();
    expect(typeof checked.physicalQuota.platformConfirmation?.actorId).toBe("string");
    expect(checked.physicalQuota.platformConfirmation?.confirmedAtMs).toBe(now);
    const publicProduct = redactD19PhysicalQuota({ key: "test", skus: [checked] });
    expect(JSON.stringify(publicProduct)).not.toContain("fictional");
    expect(publicProduct.skus[0]).not.toHaveProperty("physicalQuota");
    expect(checked).toHaveProperty("physicalQuota");
  });
});
