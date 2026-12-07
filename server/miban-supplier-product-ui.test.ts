import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { toProductBasicsAdminRecord, resolveMibanProductBasics } from "../shared/miban-product-basics";
import type { SupplierDTO, SupplierProductDTO } from "../shared/miban-supplier";
import type { ProductManagementRecord } from "../client/src/pages/miban/SupplierProductManagement";

type QueryResult<T> = { data?: T; error: Error | null; isSuccess: boolean; isLoading: boolean; isFetching: boolean; refetch: ReturnType<typeof vi.fn> };
type MutationOptions = { onSuccess?: () => Promise<void>; onError?: (error: Error) => void; onSettled?: () => void };
const boundary = vi.hoisted(() => ({
  hookStates: [] as unknown[], cursor: 0,
  me: {} as QueryResult<{ id: number }>,
  access: {} as QueryResult<{ isAdmin: boolean; suppliers: SupplierDTO[] }>,
  admin: {} as QueryResult<{ suppliers: SupplierDTO[]; products: SupplierProductDTO[]; series: { key: string; title: string; brand: string; productCount: number }[] }>,
  management: {} as QueryResult<{ products: ProductManagementRecord[] }>,
  managementQuery: vi.fn(), save: vi.fn(), listing: vi.fn(),
  saveOptions: {} as MutationOptions, savePending: false, listingPending: false,
  invalidations: [] as string[], rejectInvalidation: false,
}));
vi.mock("react", async importOriginal => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual,
    useState: (initial: unknown) => {
      const index = boundary.cursor++;
      if (!(index in boundary.hookStates)) boundary.hookStates[index] = typeof initial === "function" ? initial() : initial;
      return [boundary.hookStates[index], (update: unknown) => { boundary.hookStates[index] = typeof update === "function" ? update(boundary.hookStates[index]) : update; }];
    },
    useRef: (initial: unknown) => {
      const index = boundary.cursor++;
      if (!(index in boundary.hookStates)) boundary.hookStates[index] = { current: initial };
      return boundary.hookStates[index];
    },
    useEffect: () => {},
  };
});
vi.mock("wouter", () => ({ Link: ({ children }: { children: ReactNode }) => createElement("a", {}, children) }));
vi.mock("../client/src/pages/miban/MibanImage", () => ({ MibanImage: () => null }));
vi.mock("../client/src/pages/miban/ProductBasicsEditor", () => ({ default: () => null }));
vi.mock("@/lib/trpc", () => {
  const invalidate = (key: string) => ({ invalidate: vi.fn(async () => { boundary.invalidations.push(key); if (boundary.rejectInvalidation) throw new Error("refresh failed"); }) });
  const emptyQuery = { useQuery: () => ({ data: [], isFetching: false, error: null }) };
  return { trpc: {
    auth: { me: { useQuery: () => boundary.me } },
    supplier: {
      access: { useQuery: () => boundary.access }, adminCatalog: { useQuery: () => boundary.admin },
      adminSearchUsers: emptyQuery, adminHistory: emptyQuery,
      adminSave: { useMutation: (options: MutationOptions) => { boundary.saveOptions = options; return { isPending: boundary.savePending, mutate: boundary.save }; } },
      adminAssignHistory: { useMutation: () => ({ isPending: false }) },
    },
    productBasics: {
      managementCatalog: { useQuery: boundary.managementQuery },
      setListing: { useMutation: () => ({ isPending: boundary.listingPending, mutateAsync: boundary.listing }) },
    },
    useUtils: () => ({
      supplier: { adminCatalog: invalidate("supplier.adminCatalog"), access: invalidate("supplier.access"), workspace: invalidate("supplier.workspace"), adminHistory: invalidate("supplier.adminHistory") },
      productBasics: { managementCatalog: invalidate("productBasics.managementCatalog"), catalog: invalidate("productBasics.catalog"), adminCatalog: invalidate("productBasics.adminCatalog") },
      limitedProduct: { adminCatalog: invalidate("limitedProduct.adminCatalog"), publicAvailability: invalidate("limitedProduct.publicAvailability") },
      benefits: { catalog: invalidate("benefits.catalog") },
    }),
  } };
});
import SupplierAdminPanel, { defaultSupplierProductPermissions } from "../client/src/pages/miban/SupplierAdminPanel";
import SupplierProductManagement, { supplierListingBlockReason, supplierManagedProducts } from "../client/src/pages/miban/SupplierProductManagement";
import ProductBasicsEditor from "../client/src/pages/miban/ProductBasicsEditor";

type Element = ReactElement<Record<string, unknown>>;
function all(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(all);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...all(node.props.children as ReactNode)];
}
function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join("");
  if (isValidElement<Record<string, unknown>>(node)) {
    if (typeof node.type === "function") return text((node.type as (props: Record<string, unknown>) => ReactNode)(node.props));
    return text(node.props.children as ReactNode);
  }
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}
function control(root: ReactNode, type: string, name: string): Element {
  const result = all(root).find(node => node.type === type && (node.props["aria-label"] === name || text(node) === name));
  if (!result) throw new Error(`missing ${type}: ${name}`);
  return result;
}
function fire(node: Element, event: string, value?: unknown) { (node.props[event] as (value?: unknown) => void)(value); }
function renderAdmin() { boundary.cursor = 0; return SupplierAdminPanel(); }
const base = mibanLimitedProducts.find(product => product.key === "midaniang-classic-rice-gift")!;
function record(edit = true, listing = true): ProductManagementRecord {
  return { ...toProductBasicsAdminRecord(base, resolveMibanProductBasics(base)), permissions: { canEditBasics: edit, canManageListing: listing }, listingSkus: base.skus.map(sku => ({ id: sku.id, isActive: true, stockQty: 5 })) };
}
const product: SupplierProductDTO = { productKey: base.key, seriesKey: "midaniang", name: "真实改名商品", image: base.detail.productImage, status: "on_sale", skus: [] };
const supplier: SupplierDTO = { id: 12, name: "测试供货商", active: true, seriesKeys: ["midaniang"], members: [{ userId: 9, username: "member", name: null }] };
function result<T>(data: T): QueryResult<T> { return { data, error: null, isSuccess: true, isLoading: false, isFetching: false, refetch: vi.fn(async () => ({ data })) }; }
function renderManagement(ready = true, products = [product]) { boundary.cursor = 0; return SupplierProductManagement({ supplierId: 12, ready, products, children: createElement("p", {}, "只读旧目录") }); }
const source = (name: string) => readFileSync(new URL(`../client/src/pages/miban/${name}.tsx`, import.meta.url), "utf8");
beforeEach(() => {
  vi.stubGlobal("React", { createElement });
  boundary.hookStates = []; boundary.cursor = 0; boundary.savePending = false; boundary.listingPending = false;
  boundary.invalidations = []; boundary.rejectInvalidation = false;
  boundary.me = result({ id: 9, role: "super_admin" }); boundary.access = result({ isAdmin: true, suppliers: [supplier] });
  boundary.admin = result({ suppliers: [supplier], products: [product, { ...product, productKey: "outside", seriesKey: "other", name: "不允许的其他品类商品" }], series: [{ key: "midaniang", title: "米大娘精选", brand: "米大娘", productCount: 1 }] });
  boundary.management = result({ products: [record()] }); boundary.managementQuery.mockReset().mockImplementation(() => boundary.management);
  boundary.save.mockReset(); boundary.listing.mockReset().mockResolvedValue({ success: true, isActive: false, stockQty: 5 });
});

describe("supplier administrator product permissions — isolated component hook/transport boundary", () => {
  it("new and old optional permissions default deny, with independent controls", () => {
    expect(defaultSupplierProductPermissions()).toEqual({ canEditBasics: false, canManageListing: false, scopeMode: "series", productKeys: [] });
    fire(control(renderAdmin(), "button", "编辑门店"), "onClick");
    const root = renderAdmin();
    for (const name of ["允许编辑商品基础资料 / 套餐 / 价格", "允许按 SKU 上架 / 下架"]) {
      const checkbox = all(control(root, "label", name)).find(node => node.type === "input")!;
      expect(checkbox.props.checked).toBe(false);
    }
    fire(control(root, "button", "确认保存设置"), "onClick");
    expect(boundary.save).toHaveBeenCalledWith(expect.objectContaining({ productPermissions: defaultSupplierProductPermissions() }));
  });
  it("selects only resolved products inside form series, and prunes products when removing series", () => {
    fire(control(renderAdmin(), "button", "编辑门店"), "onClick");
    fire(control(renderAdmin(), "select", "权限商品范围"), "onChange", { target: { value: "products" } });
    let root = renderAdmin();
    expect(text(root)).toContain(product.name); expect(text(root)).not.toContain("不允许的其他品类商品");
    const label = all(root).find(node => node.type === "label" && text(node).startsWith(product.name))!;
    fire(all(label).find(node => node.type === "input")!, "onChange");
    root = renderAdmin();
    const editingToggle = all(control(root, "label", "允许编辑商品基础资料 / 套餐 / 价格")).find(node => node.type === "input")!;
    fire(editingToggle, "onChange", { target: { checked: true } });
    // Re-render before each action, like React commits; the scope choices remain independent.
    root = renderAdmin();
    fire(control(root, "button", "确认保存设置"), "onClick");
    expect(boundary.save).toHaveBeenCalledWith(expect.objectContaining({ productPermissions: { canEditBasics: true, canManageListing: false, scopeMode: "products", productKeys: [product.productKey] } }));
    boundary.saveOptions.onSettled?.();
    const series = all(renderAdmin()).find(node => node.type === "label" && text(node).startsWith("米大娘精选"))!;
    fire(all(series).find(node => node.type === "input")!, "onChange");
    fire(control(renderAdmin(), "select", "权限商品范围"), "onChange", { target: { value: "products" } });
    expect(text(renderAdmin())).not.toContain(product.name);
  });
  it("prevents same-frame duplicate saves and preserves failed form input", () => {
    fire(control(renderAdmin(), "button", "编辑门店"), "onClick");
    const input = all(renderAdmin()).find(node => node.type === "input" && node.props.placeholder === "输入门店名称")!;
    fire(input, "onChange", { target: { value: "失败后保留名称" } });
    const saveButton = control(renderAdmin(), "button", "确认保存设置");
    fire(saveButton, "onClick"); fire(saveButton, "onClick"); expect(boundary.save).toHaveBeenCalledTimes(1);
    boundary.saveOptions.onError?.(new Error("撤权失败")); boundary.saveOptions.onSettled?.();
    expect(all(renderAdmin()).find(node => node.type === "input" && node.props.placeholder === "输入门店名称")?.props.value).toBe("失败后保留名称");
  });
});

describe("supplier managed product UI — no actual network or production mutations", () => {
  it("uses typed storefront/supplier query and shows only allowed capabilities", () => {
    boundary.management.data = { products: [record(true, false)] };
    let root = renderManagement();
    expect(boundary.managementQuery).toHaveBeenCalledWith({ storefront: "miban-limited", supplierId: 12 }, expect.objectContaining({ retry: false, enabled: true }));
    expect(text(root)).toContain("编辑基础信息"); expect(text(root)).not.toContain("下架此规格");
    boundary.management.data = { products: [record(false, true)] };
    root = renderManagement(); expect(text(root)).not.toContain("编辑基础信息"); expect(text(root)).toContain("下架此规格");
    const missing = record(); Reflect.deleteProperty(missing, "permissions");
    expect(supplierManagedProducts([missing, { ...record(), productKey: "outside" }], [product])).toEqual([]);
  });
  it.each(["inactive", "error", "fetching", "missing"])("fails closed for %s, preserving readonly fallback", mode => {
    if (mode === "error") boundary.management.error = new Error("权限读取失败");
    if (mode === "fetching") boundary.management.isFetching = true;
    if (mode === "missing") { boundary.management.data = undefined; boundary.management.isSuccess = false; }
    const root = renderManagement(mode !== "inactive");
    for (const button of all(root).filter(node => node.type === "button" && (text(node) === "编辑基础信息" || text(node).includes("此规格")))) expect(button.props.disabled).toBe(true);
    if (mode !== "fetching") expect(text(root)).toContain("只读旧目录");
  });
  it("blocks zero stock uplisting and permits downlisting or existing unlimited inventory", () => {
    const value = record(); value.listingSkus[0] = { id: base.skus[0].id, isActive: false, stockQty: 0 };
    boundary.management.data = { products: [value] };
    const root = renderManagement(); expect(text(root)).toContain("请联系管理员设置库存后再上架");
    expect(control(root, "button", `上架规格 ${base.skus[0].name}`).props.disabled).toBe(true);
    value.listingSkus[0].isActive = true; expect(supplierListingBlockReason(value, base.skus[0].id)).toBeNull();
    value.listingSkus[0].isActive = false; value.listingSkus[0].stockQty = -1; expect(supplierListingBlockReason(value, base.skus[0].id)).toBeNull();
  });
  it("sends only SKU listing fields with expected state and UUID; guards duplicates and invalidates actual read models", async () => {
    const button = control(renderManagement(), "button", `下架规格 ${base.skus[0].name}`);
    fire(button, "onClick"); fire(button, "onClick");
    expect(boundary.listing).toHaveBeenCalledTimes(1);
    const input = boundary.listing.mock.calls[0][0];
    expect(Object.keys(input).sort()).toEqual(["storefront", "productKey", "skuId", "isActive", "expectedIsActive", "requestId"].sort());
    expect(input).toMatchObject({ storefront: "miban-limited", productKey: base.key, skuId: base.skus[0].id, isActive: false, expectedIsActive: true });
    expect(input.requestId).toMatch(/^[0-9a-f-]{36}$/i);
    await vi.waitFor(() => expect(boundary.invalidations).toContain("limitedProduct.publicAvailability"));
    for (const key of ["productBasics.managementCatalog", "productBasics.catalog", "supplier.workspace", "benefits.catalog"]) expect(boundary.invalidations).toContain(key);
  });
  it("failed retry reuses request UUID and does not close the editor draft on query failure", async () => {
    boundary.listing.mockRejectedValueOnce(new Error("失败保留"));
    fire(control(renderManagement(), "button", `下架规格 ${base.skus[0].name}`), "onClick");
    await vi.waitFor(() => expect(text(renderManagement())).toContain("失败保留"));
    fire(control(renderManagement(), "button", `下架规格 ${base.skus[0].name}`), "onClick");
    expect(boundary.listing.mock.calls[1][0].requestId).toBe(boundary.listing.mock.calls[0][0].requestId);
    await vi.waitFor(() => expect(text(renderManagement())).toContain("已下架此规格"));
    fire(control(renderManagement(), "button", "编辑基础信息"), "onClick");
    expect(all(renderManagement()).some(node => node.type === ProductBasicsEditor)).toBe(true);
    boundary.management.error = new Error("权限失效");
    const root = renderManagement(); expect(all(root).some(node => node.type === ProductBasicsEditor)).toBe(true);
    const preventDefault = vi.fn(), stopPropagation = vi.fn();
    fire(root, "onSubmitCapture", { preventDefault, stopPropagation });
    expect(preventDefault).toHaveBeenCalled(); expect(stopPropagation).toHaveBeenCalled();
  });
  it("does not repeat a committed mutation after catalog refresh failure", async () => {
    boundary.rejectInvalidation = true;
    fire(control(renderManagement(), "button", `下架规格 ${base.skus[0].name}`), "onClick");
    await vi.waitFor(() => expect(text(renderManagement())).toContain("操作已保存，但部分目录刷新失败"));
    expect(control(renderManagement(), "button", `下架规格 ${base.skus[0].name}`).props.disabled).toBe(true);
  });
  it("reuses the real editor without forged actor, inventory or commission mutation controls; mobile inputs stay 16px", () => {
    const management = source("SupplierProductManagement");
    expect(management).toContain("<ProductBasicsEditor"); expect(management).toContain("trpc.productBasics.setListing.useMutation");
    for (const forbidden of ["as any", "super_admin", "actorId:", "stockQty:", "commission:"]) {
      const send = management.slice(management.indexOf("input = request.current"), management.indexOf("request.current = { fingerprint, input }"));
      expect(send).not.toContain(forbidden);
    }
    for (const name of ["SupplierAdminPanel", "SupplierCenter"]) expect(source(name)).toContain("text-[16px]");
    const center = source("SupplierCenter");
    expect(center).toContain("supplier.active === true && workspace.isSuccess && !workspace.error && !workspace.isFetching");
    expect(center).toContain("<SupplierProductManagement");
  });
});
