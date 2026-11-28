import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { mibanLimitedProducts } from "@shared/miban-limited-products";
import { resolveMibanProductBasics, toProductBasicsAdminRecord, validateMibanProductBasicsPatch } from "@shared/miban-product-basics";
import { buildProductBasicsSaveInput, copyProductBasicsSku, createProductBasicsDraft, productBasicsSaveErrorCode } from "./productBasicsEditorState";
const requestId = "68c1c28f-9d1d-4ac6-a3c9-c3ba6e2f37c6";
const newId = "d0f3d048-9574-49e7-94dc-b7c2c62c4f0c";
const base = mibanLimitedProducts.find(product => product.key === "midaniang-classic-rice-gift")!;
const record = () => toProductBasicsAdminRecord(base, resolveMibanProductBasics(base));
describe("ProductBasicsEditor real shared contract", () => {
  it("all existing templates can round-trip through the actual strict save schema", () => {
    for (const product of mibanLimitedProducts) {
      const admin = toProductBasicsAdminRecord(product, resolveMibanProductBasics(product));
      const input = buildProductBasicsSaveInput(admin, createProductBasicsDraft(admin), requestId);
      expect(input.version).toBe(0);
      expect(input.patch.shipping).toEqual({ mode: "inherit", coverage: "all", provinces: [] });
      expect(input.patch.skus?.length, product.key).toBe(product.skus.length);
    }
  });
  it("serializes only mutable fields, no images, identity, category, theme or commission", () => {
    const admin = record();
    const draft = createProductBasicsDraft(admin);
    draft.name = " 新基础名称 ";
    draft.information.dispatchLocation = " 江西省上饶市 ";
    const input = buildProductBasicsSaveInput(admin, draft, requestId);
    expect(input.patch.name).toBe("新基础名称");
    expect(input.patch.information?.dispatchLocation).toBe("江西省上饶市");
    expect(Object.keys(input.patch).sort()).toEqual(["information", "name", "shipping", "skus"]);
    expect(Object.keys(input.patch.skus![0]).sort()).toEqual(["active", "id", "maxPurchaseQty", "name", "netContentText", "priceCny", "quantityPerOrder", "subtitle", "unitLabel"]);
    expect(JSON.stringify(input)).not.toMatch(/https:|detailImage|heroImage|commission|brand|category|checkoutGroup/);
  });
  it("leaving basic information blank omits the field and cannot erase current/template information", () => {
    const admin = record();
    const draft = createProductBasicsDraft(admin);
    draft.information = { origin: "  ", dispatchLocation: "" };
    expect(buildProductBasicsSaveInput(admin, draft, requestId).patch.information).toEqual({});
  });
  it.each(["0", "-1", "1.001", "1e2", "1,000", "abc", "", "10000001"])("rejects invalid price %s without silently rounding", value => {
    const admin = record(); const draft = createProductBasicsDraft(admin); draft.skus[0].priceCny = value;
    expect(() => buildProductBasicsSaveInput(admin, draft, requestId)).toThrow();
  });
  it("copies only same-product existing source with stable UUID and supports disabling without deleting", () => {
    const admin = record(); const draft = createProductBasicsDraft(admin);
    draft.skus[0].active = false;
    draft.skus.push(copyProductBasicsSku(draft.skus[0], newId));
    draft.skus[1].priceCny = "239.90";
    const first = buildProductBasicsSaveInput(admin, draft, requestId);
    const second = buildProductBasicsSaveInput(admin, draft, requestId);
    expect(first.patch.skus![0].active).toBe(false);
    expect(first.patch.skus![1]).toMatchObject({ id: newId, sourceSkuId: admin.skus[0].id, active: true, priceCny: 239.9 });
    expect(second).toEqual(first);
    expect(() => validateMibanProductBasicsPatch(base, resolveMibanProductBasics(base), first.patch)).not.toThrow();
    const copiedAgain = copyProductBasicsSku(draft.skus[1], "d7977762-4fde-4a13-aef7-c52bf40dbedb");
    expect(copiedAgain.sourceSkuId).toBe(admin.skus[0].id);
  });
  it("reads the current thrown error: a prior conflict cannot turn revocation or network failure into a new conflict", () => {
    expect(productBasicsSaveErrorCode({ data: { code: "CONFLICT" } })).toBe("CONFLICT");
    expect(productBasicsSaveErrorCode({ data: { code: "FORBIDDEN" } })).toBe("FORBIDDEN");
    for (const cause of [null, undefined, "network", new Error("network"), { data: null }, { data: { code: 403 } }]) expect(productBasicsSaveErrorCode(cause)).toBeUndefined();
  });
  it("rejects HTML and zero quantities/invalid limits using shared validation", () => {
    const admin = record(); const draft = createProductBasicsDraft(admin);
    draft.information.manufacturer = "<b>厂家</b>";
    expect(() => buildProductBasicsSaveInput(admin, draft, requestId)).toThrow();
    draft.information = {}; draft.skus[0].quantityPerOrder = "0";
    expect(() => buildProductBasicsSaveInput(admin, draft, requestId)).toThrow();
    draft.skus[0].quantityPerOrder = "1"; draft.skus[0].maxPurchaseQty = "21";
    expect(() => buildProductBasicsSaveInput(admin, draft, requestId)).toThrow();
  });
  it("fixed shipping validates restricted provinces, all mode and canonical names", () => {
    const admin = record(); const draft = createProductBasicsDraft(admin);
    draft.shipping = { mode: "collect", coverage: "exclude", provinces: [] };
    expect(() => buildProductBasicsSaveInput(admin, draft, requestId)).toThrow();
    draft.shipping.provinces = ["北京市", "浙江省"];
    expect(buildProductBasicsSaveInput(admin, draft, requestId).patch.shipping).toEqual(draft.shipping);
    draft.shipping.provinces = ["北京"];
    expect(() => buildProductBasicsSaveInput(admin, draft, requestId)).toThrow();
    draft.shipping = { mode: "free", coverage: "all", provinces: ["浙江省"] };
    expect(() => buildProductBasicsSaveInput(admin, draft, requestId)).toThrow();
  });
});
describe("editor source invariants", () => {
  const editor = readFileSync(new URL("./ProductBasicsEditor.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("./LimitedProductsPanel.tsx", import.meta.url), "utf8");
  it("uses typed actual tRPC, blocks duplicate submits, does not expose marketing/image editors", () => {
    expect(editor).toContain("trpc.productBasics.save.useMutation");
    expect(panel).toContain("trpc.productBasics.adminCatalog.useQuery");
    expect(editor).not.toMatch(/ts-nocheck|as any|dangerouslySetInnerHTML|contentEditable|textarea|adminSave|\.delete\(/);
    expect(editor).toContain("submitGuard.current = true");
    expect(editor).toContain("request.current?.fingerprint === fingerprint");
    expect(editor).toContain("读取最新版本，保留我的输入");
    expect(editor).toContain("crypto.randomUUID()");
    expect(editor).toContain("text-[16px]");
    expect(editor).toContain("productBasicsSaveErrorCode(cause)");
    expect(editor).not.toContain("saveMutation.error");
    expect(editor).toContain("utils.productBasics.managementCatalog.invalidate()");
  });
  it("invalidates resolved/public/admin/inventory/benefits and retains original management controls", () => {
    for (const api of ["productBasics.catalog", "productBasics.adminCatalog", "limitedProduct.adminCatalog", "limitedProduct.publicAvailability", "benefits.catalog"]) expect(editor).toContain(`utils.${api}.invalidate()`);
    for (const api of ["adminUpdateSkuState", "adminUpdateCategoryCommissionState", "adminOrders", "adminStockMovements", "adminCancel", "adminUpdateAddress"]) expect(panel).toContain(api);
    expect(panel).toContain('identity.data.role === "super_admin"');
    expect(editor).toContain("保存后请在库存管理设置库存并上架，才开放购买");
  });
});
