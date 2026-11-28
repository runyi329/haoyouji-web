import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { act } from "react";
const transport = vi.hoisted(() => ({ product: vi.fn(), order: vi.fn(), admin: vi.fn(), self: vi.fn(), catalog: vi.fn(), save: vi.fn(), utils: vi.fn() }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  mibanMerchant: { productSeller: { useQuery: transport.product }, orderSeller: { useQuery: transport.order }, adminProfile: { useQuery: transport.admin }, myProfile: { useQuery: transport.self }, adminSaveProfile: { useMutation: transport.save } },
  supplier: { adminCatalog: { useQuery: transport.catalog } },
  useUtils: transport.utils,
} }));
import { trpc } from "@/lib/trpc";
import MibanSellerInfo, { MibanSellerDetails } from "./MibanSellerInfo";
import MerchantProfileEditor, { MerchantProfileReadOnly, emptyMerchantProfile } from "./MerchantProfileEditor";
import { MibanProductBasicsInfo, MibanProductShippingConfirmation } from "./MibanProductBasicsInfo";
import { unknownMibanSeller, type MibanSellerDTO } from "@shared/miban-merchant";
import { mibanLimitedProducts } from "@shared/miban-limited-products";
const base = mibanLimitedProducts[0];
const seller = (changes: Partial<MibanSellerDTO> = {}): MibanSellerDTO => ({ supplierId: 10, status: "verified", legalName: "真实法定销售商家", entityType: "company", businessAddress: "真实经营地址",
  aftersalesContact: { name: "商家售后", phone: "400-123-4567", email: "after@example.test", serviceHours: "工作日9:00-18:00" }, qualifications: [{ name: "真实适用资质", validFrom: "2020-01-01", validUntil: "2099-12-31" }], profileVersion: 1, source: "current_profile", capturedAt: null,
  message: "商家独立承担销售及售后责任，米伴提供聚合与监督。", ...changes });
const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
beforeEach(() => {
  for (const fn of Object.values(transport)) fn.mockReset();
  Object.assign(trpc, { mibanD06: { publicDisclosure: { useQuery: () => ({ data: undefined, error: undefined, isFetching: false }) } } });
  transport.product.mockReturnValue({ data: seller(), isFetching: false }); transport.order.mockReturnValue({ data: seller({ source: "order_snapshot" }), isFetching: false });
  transport.admin.mockReturnValue({ data: null }); transport.self.mockReturnValue({ data: null }); transport.save.mockReturnValue({ isPending: false, mutate: vi.fn() }); transport.utils.mockReturnValue({});
  transport.catalog.mockReturnValue({ data: { suppliers: [], products: [] }, isLoading: false });
});
describe("real seller transport and explicit presentation", () => {
  it("product reads only public root mibanMerchant.productSeller and displays legal seller/contact", () => {
    const html = renderToStaticMarkup(<MibanSellerInfo productKey={base.key} />);
    expect(transport.product).toHaveBeenCalledWith({ productKey: base.key }, expect.objectContaining({ retry: false })); expect(transport.order).not.toHaveBeenCalled();
    for (const text of ["销售商家", "真实法定销售商家", "真实经营地址", "真实适用资质", "400-123-4567", "商家独立承担", "米伴提供聚合与监督"]) expect(html).toContain(text);
    expect(html).not.toContain("官方认证");
  });
  it("order reads protected orderSeller only; immutable verification is explicitly at-order-time", () => {
    const html = renderToStaticMarkup(<MibanSellerInfo orderId={100} />);
    expect(transport.order).toHaveBeenCalledWith({ orderId: 100 }, expect.objectContaining({ retry: false })); expect(transport.product).not.toHaveBeenCalled();
    expect(html).toContain("下单时已核验"); expect(html).toContain("不代表当前资质");
  });
  it("legacy/unassigned seller never invents platform legal name or certification", () => {
    const html = renderToStaticMarkup(<MibanSellerDetails seller={unknownMibanSeller()} />);
    expect(html).toContain("销售商家待确认，米伴负责处理"); expect(html).not.toContain("管理员已核验"); expect(html).not.toContain("官方认证");
  });
  it("unverified/expired state never displays approved label", () => {
    expect(renderToStaticMarkup(<MibanSellerDetails seller={seller({ status: "expired", message: "资质已过期" })} />)).toContain("资质尚未生效或已过期");
    const html = renderToStaticMarkup(<MibanSellerDetails seller={seller({ status: "unverified", legalName: null, aftersalesContact: null })} />);
    expect(html).not.toContain("管理员已核验"); expect(html).not.toContain("400-123-4567");
  });
  it.each(["product", "order"] as const)("%s pending/refetch/error does not expose stale seller", mode => {
    const component = () => mode === "product" ? <MibanSellerInfo productKey={base.key} /> : <MibanSellerInfo orderId={100} />;
    transport[mode].mockReturnValue({ data: seller(), isFetching: true }); let html = renderToStaticMarkup(component()); expect(html).toContain("正在"); expect(html).not.toContain("真实法定销售商家");
    transport[mode].mockReturnValue({ data: seller(), error: { message: "private raw SQL must not be exposed" } }); html = renderToStaticMarkup(component()); expect(html).toContain("role=\"alert\""); expect(html).not.toContain("真实法定销售商家"); expect(html).not.toContain("private raw SQL");
  });
  it("malicious private DTO extensions are not rendered by public detail", () => {
    const html = renderToStaticMarkup(<MibanSellerDetails seller={{ ...seller(), unifiedCreditCode: "PRIVATE-CODE", evidenceUrl: "PRIVATE-FILE" } as any} />);
    expect(html).not.toContain("PRIVATE-");
  });
  it("product bottom and shipping confirmation use exactly same seller by productKey without poster edits", () => {
    const html = renderToStaticMarkup(<MibanProductBasicsInfo product={base} />); expect(html).toContain("data-testid=\"miban-seller-info\""); expect(html).toContain("真实法定销售商家");
    transport.product.mockClear(); const confirmation = renderToStaticMarkup(<MibanProductShippingConfirmation products={[base, base]} acknowledged={false} />);
    expect(transport.product).toHaveBeenCalledTimes(1); expect(transport.product).toHaveBeenCalledWith({ productKey: base.key }, expect.any(Object));
    expect(confirmation).toContain("真实法定销售商家"); expect(confirmation).toContain("配送说明");
  });
});
describe("profile UI query/write separation and baseline permissions", () => {
  it("self mode queries only own profile enabled, has no save submission UI", () => {
    const html = renderToStaticMarkup(<MerchantProfileEditor supplierId={10} mode="self" />);
    expect(transport.self).toHaveBeenCalledWith({ supplierId: 10 }, expect.objectContaining({ enabled: true })); expect(transport.admin).toHaveBeenCalledWith({ supplierId: 10 }, expect.objectContaining({ enabled: false }));
    expect(transport.catalog).toHaveBeenCalledWith(undefined, expect.objectContaining({ enabled: false, retry: false }));
    expect(html).toContain("本人商家经营档案（只读）"); expect(html).not.toContain("确认保存经营档案");
    expect(html).not.toContain('type="checkbox"'); expect(transport.save.mock.results[0].value.mutate).not.toHaveBeenCalled();
  });
  it("admin mode uses exact root and does not fake a profile during loading", () => {
    const html = renderToStaticMarkup(<MerchantProfileEditor supplierId={10} />);
    expect(transport.admin).toHaveBeenCalledWith({ supplierId: 10 }, expect.objectContaining({ enabled: true })); expect(html).toContain("正在读取真实经营档案"); expect(html).not.toContain("确认保存经营档案");
    expect(transport.catalog).toHaveBeenCalledWith(undefined, expect.objectContaining({ enabled: true, retry: false }));
    expect(emptyMerchantProfile().reviewStatus).toBe("pending"); expect(emptyMerchantProfile().qualifications).toEqual([]);
  });
  it("readonly missing profile remains unknown; pending/rejected never claims verified", () => {
    expect(renderToStaticMarkup(<MerchantProfileReadOnly data={{ supplierId: 10, version: 0, profile: null, reviewedBy: null, reviewedAt: null }} />)).toContain("经营档案尚未建立");
    const p = { ...emptyMerchantProfile(), legalName: "测试主体" };
    expect(renderToStaticMarkup(<MerchantProfileReadOnly data={{ supplierId: 10, version: 1, profile: p, reviewedBy: null, reviewedAt: null }} />)).toContain("待核验");
  });
  it("original permissions switches and series/product scopes remain, profile entry separate", () => {
    const text = source("./SupplierAdminPanel.tsx");
    for (const item of ["canEditBasics", "canManageListing", 'scopeMode === "products"', 'value="series"', 'value="products"', "defaultSupplierProductPermissions", "supplierApi.adminSave.useMutation", "utils.productBasics.managementCatalog.invalidate()", "经营档案核验", "<MerchantProfileEditor"]) expect(text).toContain(item);
    expect(text).not.toContain("trpc.merchant.");
  });
  it("profile saves preserve failure input/version/idempotent retry and never write auth grants", () => {
    const text = source("./MerchantProfileEditor.tsx");
    for (const item of ["guard.current || save.isPending", "expectedVersion: version", "requestId: request.current.requestId", "request.current?.fingerprint !== fingerprint", "crypto.randomUUID()", "onError: cause => setError(cause.message)", 'mode !== "admin"', "query.data.version !== version", "放弃未保存修改并刷新档案"]) expect(text).toContain(item);
    expect(text).not.toContain("supplier.adminSave"); expect(text).not.toContain("canEditBasics"); expect(text).not.toContain("canManageListing");
  });
  it("qualification scope is a checked assigned-product catalog, never free-text grants", () => {
    const text = source("./MerchantProfileEditor.tsx");
    for (const item of ["trpc.supplier.adminCatalog.useQuery", 'enabled: mode === "admin"', "item.id === supplierId", "supplier?.seriesKeys.includes(item.seriesKey)", "productOptions.map(product", 'type="checkbox"', "checked={item.productKeys.includes(product.productKey)}", "productKeys: e.target.checked ? [...item.productKeys, product.productKey] : item.productKeys.filter(key => key !== product.productKey)", "已选范围不再属于本商家，点击移除"]) expect(text).toContain(item);
    expect(text).not.toContain("value={item.productKeys.join("); expect(text).not.toContain('split(",")');
  });
  it("supplier operating profile entry is inside authorized workspace and remains self/read-only", () => {
    const text = source("./SupplierCenter.tsx");
    for (const item of ['key: "profile", label: "经营档案"', 'tab === "profile" && (profileReady', "authorizationReady && workspace.isSuccess && !workspace.error && !workspace.isFetching", "data?.supplier.id === supplier.id", "authorizationReady={validAccess && !me.isFetching && !access.isFetching}", "access.data.suppliers.find(supplier => supplier.id === selectedId)", 'supplierId={supplier.id} mode="self"', "key={`${me.data.id}-${selected.id}`}", "supplier.active && data.supplier.active === true", "SupplierProductManagement", "<FulfillmentPanel", 'key: "aftersale"']) expect(text).toContain(item);
    expect(text).not.toContain('mode="admin"'); expect(text).not.toContain("adminSaveProfile"); expect(text).not.toContain("DropdownMenu");
  });
  it("admin order card seller uses exact protected order.id alongside unchanged order controls", () => {
    const text = source("./UnifiedAdmin.tsx");
    expect(text).toContain('<MibanSellerInfo orderId={order.id}'); expect(text).not.toContain('<MibanSellerInfo productKey=');
    expect(text.indexOf('<MibanSellerInfo orderId={order.id}')).toBeGreaterThan(text.indexOf('<MibanOrderBenefitsDetails order={order}'));
    for (const item of ["mtrpc.order.allOrders.useQuery", "setFilterUser", "setSearchText", "ordererDisplayName", "order.receiverName", "order.trackingCompany", "<FulfillmentPanel", "admin-single:${order.id}", "toggleSelect(order.id)", 'identity.data?.role === "super_admin"']) expect(text).toContain(item);
  });
});

describe("real operating-profile DOM interactions — mocked transport only", () => {
  const profile = () => ({ ...emptyMerchantProfile(), legalName: "测试经营主体", entityType: "individual" as const, businessAddress: "测试经营地址",
    aftersalesContact: { name: "真实售后", phone: "400-123-4567", email: null, serviceHours: "工作日" },
    qualifications: [{ name: "测试适用资质", reference: "TEST-INTERNAL", validFrom: "2020-01-01", validUntil: "2099-12-31", productKeys: [base.key, "removed-assignment"] }] });
  const clickByText = async (container: HTMLElement, text: string) => {
    const button = Array.from(container.querySelectorAll("button")).find(item => item.textContent?.includes(text));
    expect(button, text).toBeDefined(); await act(async () => button!.click());
  };
  it("renders only current supplier assigned product checkboxes and submits exact selected keys without changing grants", async () => {
    const { createRoot } = await import("react-dom/client");
    const mutate = vi.fn(); transport.save.mockReturnValue({ isPending: false, mutate });
    transport.admin.mockReturnValue({ data: { supplierId: 10, profile: profile(), version: 3, reviewedBy: null, reviewedAt: null }, isFetching: false });
    transport.catalog.mockReturnValue({ data: { suppliers: [{ id: 10, seriesKeys: ["assigned-series"] }, { id: 99, seriesKeys: ["foreign-series"] }], products: [
      { productKey: base.key, name: "本商家已分配商品甲", seriesKey: "assigned-series" },
      { productKey: "assigned-second", name: "本商家已分配商品乙", seriesKey: "assigned-series" },
      { productKey: "foreign-product", name: "其他商家商品不可选", seriesKey: "foreign-series" },
    ] }, isLoading: false });
    const container = document.createElement("div"); document.body.append(container); const root = createRoot(container);
    try {
      await act(async () => root.render(<MerchantProfileEditor supplierId={10} />));
      const boxes = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
      expect(boxes).toHaveLength(2); expect(boxes.map(box => box.checked)).toEqual([true, false]);
      expect(container.textContent).toContain("本商家已分配商品甲"); expect(container.textContent).toContain("本商家已分配商品乙"); expect(container.textContent).not.toContain("其他商家商品不可选");
      await act(async () => boxes[0].click()); expect(boxes[0].checked).toBe(false);
      await act(async () => boxes[1].click()); expect(boxes[1].checked).toBe(true);
      await clickByText(container, "已选范围不再属于本商家，点击移除");
      expect(container.textContent).not.toContain("已选范围不再属于本商家");
      await clickByText(container, "确认保存经营档案");
      expect(mutate).toHaveBeenCalledTimes(1);
      expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ supplierId: 10, expectedVersion: 3, requestId: expect.any(String), profile: expect.objectContaining({ qualifications: [expect.objectContaining({ productKeys: ["assigned-second"] })] }) }));
      const submitted = mutate.mock.calls[0][0]; expect(submitted).not.toHaveProperty("canEditBasics"); expect(submitted).not.toHaveProperty("canManageListing"); expect(submitted).not.toHaveProperty("seriesKeys");
      expect(transport.self).toHaveBeenCalledWith({ supplierId: 10 }, expect.objectContaining({ enabled: false }));
    } finally { await act(async () => root.unmount()); container.remove(); }
  });
  it("self mode renders loaded real profile read-only and never enables admin catalog or submits mutations", async () => {
    const { createRoot } = await import("react-dom/client");
    const mutate = vi.fn(); transport.save.mockReturnValue({ isPending: false, mutate });
    transport.self.mockReturnValue({ data: { supplierId: 10, profile: profile(), version: 3, reviewedBy: null, reviewedAt: null }, isFetching: false });
    const container = document.createElement("div"); document.body.append(container); const root = createRoot(container);
    try {
      await act(async () => root.render(<MerchantProfileEditor supplierId={10} mode="self" />));
      expect(container.textContent).toContain("测试经营主体"); expect(container.textContent).toContain("本人商家经营档案（只读）");
      expect(container.querySelector("input, textarea, select")).toBeNull(); expect(container.textContent).not.toContain("确认保存经营档案"); expect(mutate).not.toHaveBeenCalled();
      expect(transport.self).toHaveBeenCalledWith({ supplierId: 10 }, expect.objectContaining({ enabled: true }));
      expect(transport.admin).toHaveBeenCalledWith({ supplierId: 10 }, expect.objectContaining({ enabled: false }));
      expect(transport.catalog).toHaveBeenCalledWith(undefined, expect.objectContaining({ enabled: false, retry: false }));
    } finally { await act(async () => root.unmount()); container.remove(); }
  });
});
