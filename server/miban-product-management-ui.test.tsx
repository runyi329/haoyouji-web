import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as icons from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import * as model from "../client/src/pages/miban/productManagementModel";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { mibanLimitedCollections } from "../shared/miban-limited-collections";
import { MIBAN_PRODUCT_BASICS_STOREFRONT, toProductBasicsSku } from "../shared/miban-product-basics";
import { resolveMibanD14StockHandoff } from "../shared/miban-architecture-d14-stock-handoff";
import { inventoryDraft, inventoryIntegerInput, InventoryRequestGuard } from "../client/src/pages/miban/SupplierInventoryPanelState";

// Execute actual production TSX with inert hook/API spies. No backend, database or HTTP access.
function actual(file: string, name: string, scope: Record<string, any>) {
  const content = readFileSync(new URL(`../client/src/pages/miban/${file}.tsx`, import.meta.url), "utf8");
  const ast = ts.createSourceFile(`${file}.tsx`, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  if (!declaration) throw new Error(`Actual component missing: ${name}`);
  const code = declaration.getText(ast).replace(/^export\s+(default\s+)?/, "");
  const js = ts.transpileModule(`const execute = ${code};`, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React,
  } }).outputText;
  return new Function("React", ...Object.keys(scope), `${js}; return execute;`)(React, ...Object.values(scope));
}
function nodes(tree: any): any[] {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return tree && typeof tree === "object" ? [tree, ...nodes(tree.props?.children)] : [];
}
function text(tree: any): string {
  if (Array.isArray(tree)) return tree.map(text).join("");
  if (tree == null || typeof tree === "boolean") return "";
  return typeof tree === "object" ? text(tree.props?.children) : String(tree);
}
function button(tree: any, label: string) {
  const result = nodes(tree).find(node => node.type === "button" && (node.props["aria-label"] === label || text(node).trim() === label));
  if (!result) throw new Error(`Actual button not found: ${label}`);
  return result;
}
function expectNoLegacyStockForm(tree: any) {
  const labels = nodes(tree).filter(node => node.type === "button").map(node => text(node).trim());
  for (const label of ["保存库存", "下架此规格", "上架此规格"]) expect(labels).not.toContain(label);
  expect(nodes(tree).filter(node => node.type === "input" && node.props.type === "number")).toHaveLength(0);
}
function harness(file: string, name: string, extra: Record<string, any> = {}) {
  const state: any[] = []; let cursor = 0;
  let url = "/p/proj_hzxm2t/admin/panel?tab=products";
  const navigations = vi.fn((next: string) => { url = next; });
  const calls: Record<string, any> = {};
  const mutations: Record<string, any> = {};
  const queryResults: Record<string, any> = {};
  const queryData: Record<string, any> = {
    adminCatalog: mibanLimitedProducts.map(product => ({ ...product, skus: product.skus.map(sku => ({ ...sku, stockQty: 8, isActive: true, commissionEnabled: false })) })),
    adminCollections: mibanLimitedCollections.map(item => ({ ...item, isActive: item.defaultActive })),
    adminSalesStats: { summary: {}, daily: [] }, adminOrders: [], adminStockMovements: [],
    "auth.me": { id: 28, username: "jiang", role: "super_admin" },
    "supplier.access": { isAdmin: false },
    "supplier.adminCatalog": { suppliers: [], products: [] },
    "productBasics.adminCatalog": { storefront: MIBAN_PRODUCT_BASICS_STOREFRONT, products: [] },
    "productBasics.managementCatalog": { storefront: MIBAN_PRODUCT_BASICS_STOREFRONT, products: [] },
  };
  // Root trpc and legacy mtrpc have distinct procedures named adminCatalog.
  // Mock the transport surface, including freshness/error status, not permission decisions.
  const refetches: Record<string, any> = {};
  const apiFor = (namespace = "") => new Proxy({}, { get: (_target, procedure: string) => {
    const name = namespace ? `${namespace}.${procedure}` : procedure;
    return {
      useQuery: (input: any, options: any) => {
        calls[name] = { input, options };
        refetches[name] ??= vi.fn(async () => ({ data: queryData[name], error: null }));
        return { data: queryData[name] ?? [], isLoading: false, isError: false, isSuccess: true,
          isFetching: false, error: null, refetch: refetches[name], ...queryResults[name] };
      },
      useMutation: (options: any) => {
        mutations[name] ??= { mutate: vi.fn(), mutateAsync: vi.fn(async () => ({})), isPending: false, options };
        return mutations[name];
      },
    };
  } });
  const api = apiFor();
  const utils = new Proxy({}, { get: () => new Proxy({}, { get: () => ({ invalidate: vi.fn(async () => {}) }) }) });
  const childrenState = new Map<string, any[]>();
  let currentState = state;
  const scope: Record<string, any> = {
    ...Object.fromEntries(Object.keys(icons).filter(name => /^[A-Z]/.test(name)).map(name => [name, "span"])), ...model,
    useState: (initial: any) => { const owner = currentState; const index = cursor++;
      if (!(index in owner)) owner[index] = typeof initial === "function" ? initial() : initial;
      return [owner[index], (value: any) => { owner[index] = typeof value === "function" ? value(owner[index]) : value; }]; },
    useRef: (initial: any) => { const index = cursor++; if (!(index in currentState)) currentState[index] = { current: initial }; return currentState[index]; },
    useMemo: (fn: any) => fn(), useEffect: () => {},
    useLocation: () => [url.split("?")[0], navigations], useSearch: () => url.split("?")[1] ?? "",
    mtrpc: { useUtils: () => utils, limitedProduct: api, order: api, inventory: api, rice: api },
    MibanImage: "img", cosImg: (value: string) => value,
    LimitedProductsPanel: "limited-products", ProductManagementPanel: "product-management",
    RicePanel: "grain-products", InventoryPanel: "grain-inventory",
    Link: "a", Suspense: "div", BenefitsAdmin: "benefits-admin", SupplierAdminPanel: "supplier-admin",
    OrdersPanel: "orders-panel", PendingCommissionsPanel: "pending-panel", AftersalePanel: "aftersale-panel",
    UsersPanel: "users-panel", WarehousePanel: "warehouse-panel", SalesPanel: "sales-panel", AgentTeamPanel: "agent-panel", TeamOrdersPanel: "team-orders",
    useAuth: () => ({ user: { id: 28, username: "jiang", role: "super_admin" }, isAuthenticated: true }),
    trpc: { useUtils: () => utils, auth: apiFor("auth"), supplier: apiFor("supplier"),
      productBasics: apiFor("productBasics"), mibanInventory: apiFor("mibanInventory") },
    MIBAN_PRODUCT_BASICS_STOREFRONT, resolveMibanD14StockHandoff,
    storefront: MIBAN_PRODUCT_BASICS_STOREFRONT,
    Map: globalThis.Map,
    inventoryDraft, inventoryIntegerInput, InventoryRequestGuard,
    inventory: apiFor("mibanInventory"),
    buttonClass: "test-button", button: "test-button", field: "test-field",
    names: { unknown: "待核对", unconfigured: "阈值未配置", unlimited: "不限量", sold_out: "售罄", low: "低库存", normal: "高于阈值" },
    ProductBasicsEditor: "product-basics-editor", D17ProductHistory: "product-history",
    MibanArchitectureD16StockPanel: "d16-stock-panel",
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
    STATUS_LABELS: {}, STATUS_STYLE: {}, moneyCny: (v: any) => `¥${Number(v ?? 0).toFixed(2)}`, moneyUsdt: (v: any) => `${Number(v ?? 0).toFixed(2)} USDT`, shortSalesDate: (v: any) => v,
    ...extra,
  };
  const actualChildren = new Set<any>();
  for (const [source, componentName] of [
    ["miban-architecture-d14-stock-handoff", "AssignedWorkspace"],
    ["miban-architecture-d14-stock-handoff", "MibanArchitectureD14StockHandoff"],
    ["SupplierInventoryPanel", "InventoryWorkspace"],
    ["SupplierInventoryPanel", "SupplierInventoryPanel"],
    ["SupplierProductManagement", "supplierManagedProducts"],
    ["SupplierProductManagement", "supplierListingBlockReason"],
    ["SupplierProductManagement", "Notice"],
    ["SupplierProductManagement", "SupplierProductManagement"],
  ]) {
    // Resolve sibling functions at invocation time so extraction preserves real dependencies.
    const child = (props: any) => actual(source, componentName, scope)(props);
    scope[componentName] = child;
    actualChildren.add(child);
  }
  scope.supplierManagedProducts = actual("SupplierProductManagement", "supplierManagedProducts", scope);
  scope.supplierListingBlockReason = actual("SupplierProductManagement", "supplierListingBlockReason", scope);
  function expand(tree: any, path = "root"): any {
    if (Array.isArray(tree)) return tree.map((item, index) => {
      const expanded = expand(item, `${path}/${item?.key ?? index}`);
      // TSX static child arrays become dynamic in this walker; retain keys without SSR warnings.
      return React.isValidElement(expanded) ? React.cloneElement(expanded, { key: item?.key ?? index }) : expanded;
    });
    if (!React.isValidElement<any>(tree)) return tree;
    if (actualChildren.has(tree.type)) {
      const key = `${path}/${tree.key ?? tree.type.name}`;
      if (!childrenState.has(key)) childrenState.set(key, []);
      const previousState = currentState; const previousCursor = cursor;
      currentState = childrenState.get(key)!; cursor = 0;
      const child = (tree.type as any)(tree.props);
      currentState = previousState; cursor = previousCursor;
      return expand(child, `${key}/rendered`);
    }
    return tree.props.children === undefined ? tree : React.cloneElement(tree, { children: expand(tree.props.children, `${path}/children`) });
  }
  const component = actual(file, name, scope);
  const props: any = file === "ProductManagementPanel" ? { grainProducts: <div>实际大米商品面板</div>, grainInventory: <div>实际大米库存面板</div> } : {};
  const render = () => { currentState = state; cursor = 0; return expand(component(props)); };
  return { render, props, state, calls, queryData, queryResults, mutations, refetches, navigations, scope, setUrl: (next: string) => { url = next; }, url: () => url };
}
function assignedStockHarness() {
  const h = harness("LimitedProductsPanel", "LimitedProductsPanel");
  Object.assign(h.props, { collectionSlug: "spain", view: "inventory", embedded: true });
  const product = model.filterProductManagementCatalog(h.queryData.adminCatalog, "spain")[0];
  const sku = product.skus[0];
  const assignedProduct = { productKey: product.key, seriesKey: "spain", name: product.title,
    image: product.detail.productImage, status: product.status,
    skus: product.skus.map((item: any) => ({ id: item.id, name: item.name, priceCny: item.priceCny, quantityPerOrder: item.quantityPerOrder, unitLabel: item.unitLabel })) };
  h.queryData["supplier.adminCatalog"] = { suppliers: [{ id: 41, name: "验收商家", active: true, seriesKeys: ["spain"], members: [] }], products: [assignedProduct] };
  h.queryData["mibanInventory.catalog"] = { actorId: "28", supplierId: "41", observedAt: 0, skus: [{
    productKey: product.key, productName: product.title, skuId: sku.id, skuName: sku.name,
    stockQty: 8, stockVersion: "12", threshold: null, ruleVersion: "3", lowState: "unconfigured",
    isActive: true, baseActive: true, canManageInventory: false,
  }] };
  h.queryData["mibanInventory.permissions"] = { actorId: "28", supplierId: "41", version: "5", canAdminister: false,
    permissions: { canManageInventory: false, scopeMode: "products", productKeys: [] } };
  h.queryData["mibanInventory.audits"] = { actorId: "28", supplierId: "41", audits: [], nextBeforeId: null };
  const row = nodes(h.render()).find(node => node.props?.["data-product-sku"] === sku.id);
  nodes(row).find(node => node.type === "button").props.onClick();
  return { h, product, sku, assignedProduct };
}

describe("统一商品后台：真实组件与安全链接", () => {
  it("一级菜单只保留商品管理，不再单设米库、库存和限时商品", () => {
    const h = harness("UnifiedAdmin", "UnifiedAdmin");
    const tree = h.render(); const labels = nodes(tree).filter(node => node.type === "button").map(text);
    expect(labels).toContain("商品管理");
    expect(labels).not.toContain("米库管理"); expect(labels).not.toContain("库存管理"); expect(labels).not.toContain("限时商品");
    expect(nodes(tree).find(node => node.type === "product-management").props.grainInventory.type).toBe("grain-inventory");
  });
  it.each(["rice", "inventory", "limitedProducts", "products"])("旧/新 tab=%s 进入同一个商品管理，不回订单页", tab => {
    const h = harness("UnifiedAdmin", "UnifiedAdmin"); h.setUrl(`/p/proj_hzxm2t/admin/panel?tab=${tab}`);
    const managed = nodes(h.render()).find(node => node.type === "product-management");
    expect(managed).toBeTruthy(); expect(managed.props.legacyTab).toBe(tab);
  });
  it("代理和供货商不获得商品管理一级入口", () => {
    const h = harness("UnifiedAdmin", "UnifiedAdmin", { useAuth: () => ({ user: { id: 902, username: "supplier", mibanRole: "parent", role: "user" }, isAuthenticated: true }) });
    expect(nodes(h.render()).filter(node => node.type === "button").map(text)).not.toContain("商品管理");
    expect(nodes(h.render()).some(node => node.type === "product-management")).toBe(false);
  });
  it("目录中大米与十九个精选同级，每个系列都有商品和库存入口", () => {
    const h = harness("ProductManagementPanel", "ProductManagementPanel"); const tree = h.render();
    expect(nodes(tree).filter(node => node.props?.["data-product-collection"])).toHaveLength(20);
    for (const item of model.mibanProductManagementCollections) {
      expect(button(tree, `管理${item.title}商品`)).toBeTruthy(); expect(button(tree, `管理${item.title}库存`)).toBeTruthy();
    }
    expect(h.calls.adminCollections).toBeTruthy();
  });
  it.each(model.mibanProductManagementCollections)("$slug 进入库存后可切商品，返回系列目录不串页", item => {
    const h = harness("ProductManagementPanel", "ProductManagementPanel");
    button(h.render(), `管理${item.title}库存`).props.onClick();
    expect(new URLSearchParams(h.url().split("?")[1]).get("collection")).toBe(item.slug);
    expect(new URLSearchParams(h.url().split("?")[1]).get("view")).toBe("inventory");
    let tree = h.render();
    if (item.source === "grain") expect(text(tree)).toContain("实际大米库存面板");
    else expect(nodes(tree).find(node => node.type === "limited-products").props).toMatchObject({ collectionSlug: item.slug, view: "inventory" });
    button(tree, "商品管理").props.onClick(); tree = h.render();
    if (item.source === "grain") expect(text(tree)).toContain("实际大米商品面板");
    else expect(nodes(tree).find(node => node.type === "limited-products").props.view).toBe("products");
    button(tree, "系列目录").props.onClick(); expect(nodes(h.render()).filter(node => node.props?.["data-product-collection"])).toHaveLength(20);
  });
  it("保留销售与分类总览，但明确统计不包含首页大米", () => {
    const h = harness("ProductManagementPanel", "ProductManagementPanel");
    button(h.render(), "销售概览与分类上下架").props.onClick();
    expect(nodes(h.render()).find(node => node.type === "limited-products").props.view).toBe("overview");
    const limited = harness("LimitedProductsPanel", "LimitedProductsPanel"); limited.props.view = "overview"; limited.props.embedded = true;
    const tree = limited.render(); expect(text(tree)).toContain("不含首页大米配米订单");
    expect(nodes(tree).some(node => node.props?.["data-product-key"])).toBe(false);
    for (const item of mibanLimitedCollections) expect(button(tree, `${item.defaultActive ? "下架" : "上架"}${item.title}`)).toBeTruthy();
  });
});

describe("按精选系列真实隔离商品、规格和库存操作", () => {
  it.each(mibanLimitedCollections)("$slug 只展示该系列的SKU和整系列开关，库存视图不混全店销售数据", collection => {
    const h = harness("LimitedProductsPanel", "LimitedProductsPanel"); Object.assign(h.props, { collectionSlug: collection.slug, view: "inventory", embedded: true });
    const tree = h.render();
    const expected = model.filterProductManagementCatalog(h.queryData.adminCatalog, collection.slug).flatMap((p: any) => p.skus);
    expect(nodes(tree).filter(node => node.props?.["data-product-sku"])).toHaveLength(expected.length);
    const switches = nodes(tree).filter(node => String(node.props?.["data-testid"] ?? "").startsWith("collection-toggle-"));
    expect(switches.map(node => node.props["data-testid"])).toEqual([`collection-toggle-${collection.slug}`]);
    expect(text(tree)).not.toContain("销售概览"); expect(h.calls.adminSalesStats.options.enabled).toBe(false);
    expect(text(tree)).toContain("库存管理 · 按商品规格");
    expect(text(tree)).toContain("此处不直接写入库存数量");
    expectNoLegacyStockForm(tree);
    expect(h.calls["productBasics.adminCatalog"]).toMatchObject({ input: { storefront: MIBAN_PRODUCT_BASICS_STOREFRONT }, options: { enabled: true, retry: false } });
  });
  it("西班牙精确SKU交接D14，库存与上下架只读，保留流水、订单及独立奖金", () => {
    const h = harness("LimitedProductsPanel", "LimitedProductsPanel"); Object.assign(h.props, { collectionSlug: "spain", view: "inventory", embedded: true });
    const product = model.filterProductManagementCatalog(h.queryData.adminCatalog, "spain")[0];
    product.categoryCommissionEnabled = true;
    const row = nodes(h.render()).find(node => node.props?.["data-product-sku"]);
    nodes(row).find(node => node.type === "button").props.onClick();
    let tree = h.render();
    expect(text(tree)).toContain("当前库存：8");
    expect(text(tree)).toContain("上下架在此只读");
    expect(text(tree)).toContain("库存与上下架只读交接");
    // The live supplier catalog has no owner evidence; D14 must not guess platform stock.
    expect(text(tree)).toContain("商品或规格归属证据不唯一，交平台人工核对");
    expectNoLegacyStockForm(tree);
    expect(h.calls["supplier.adminCatalog"].options).toMatchObject({ enabled: true, staleTime: 0, retry: false, refetchOnWindowFocus: true });
    expect(text(tree)).toContain("库存流水（最近30条）"); expect(text(tree)).toContain("该规格订单");
    expect(h.calls.adminStockMovements.options.enabled).toBe(true);
    expect(h.calls.adminOrders.input).toEqual({ productKey: row.props["data-product-key"], skuId: row.props["data-product-sku"] });
    expect(h.calls.adminStockMovements.input).toEqual(h.calls.adminOrders.input);
    expect(h.mutations.adminUpdateSkuState.mutate).not.toHaveBeenCalled();
    button(tree, "库存流水（最近30条）").props.onClick(); tree = h.render();
    expect(h.calls.adminStockMovements.options.enabled).toBe(false);
    button(tree, "库存流水（最近30条）").props.onClick(); tree = h.render();
    expect(h.refetches.adminStockMovements).toHaveBeenCalledOnce();
    expect(button(tree, "不参与").props.disabled).toBe(false);
    button(tree, "不参与").props.onClick();
    expect(h.mutations.adminUpdateSkuState.mutate.mock.calls[0][0]).toEqual({ productKey: row.props["data-product-key"], skuId: row.props["data-product-sku"], commissionEnabled: true });
    expect(h.mutations.adminUpdateSkuState.mutate).toHaveBeenCalledOnce();
  });
  it("空系列仍可上架/下架，但不造商品、价格和库存，不产生写入", () => {
    const h = harness("LimitedProductsPanel", "LimitedProductsPanel"); Object.assign(h.props, { collectionSlug: "france", view: "inventory", embedded: true });
    const tree = h.render(); expect(text(tree)).toContain("该分类暂无商品"); expect(button(tree, "上架法国精选")).toBeTruthy();
    expect(nodes(tree).filter(node => node.props?.["data-product-sku"])).toHaveLength(0);
    for (const mutation of Object.values(h.mutations) as any[]) expect(mutation.mutate).not.toHaveBeenCalled();
  });
  it("非法系列不退回其他品牌，也不展示其他系列的商品规格", () => {
    const h = harness("LimitedProductsPanel", "LimitedProductsPanel"); h.props.collectionSlug = "unknown";
    expect(nodes(h.render()).filter(node => node.props?.["data-product-sku"])).toHaveLength(0);
    const html = renderToStaticMarkup(h.render()); expect(html).not.toContain("data-product-key=");
  });
  it("大米仍按catalogId与斤出入库，不转换成精选SKU数量", () => {
    const h = harness("InventoryPanel", "InventoryPanel");
    h.queryData.stockList = [{ catalogId: 987654, riceName: "离线验收米种", category: "粳米", stockJin: 25.5, pricePerJin: 5 }];
    expect(text(h.render())).toContain("25.5");
    button(h.render(), "入库").props.onClick();
    let tree = h.render();
    nodes(tree).find(node => node.type === "select").props.onChange({ target: { value: "987654" } });
    nodes(tree).find(node => node.type === "input" && node.props.placeholder === "如：50").props.onChange({ target: { value: "3.5" } });
    button(h.render(), "确认入库").props.onClick();
    expect(h.mutations.stockIn.mutate.mock.calls[0][0]).toMatchObject({ catalogId: 987654, qtyJin: 3.5 });
    expect(h.mutations.stockIn.mutate.mock.calls[0][0]).not.toHaveProperty("skuId");
    button(h.render(), "出库").props.onClick(); tree = h.render();
    nodes(tree).find(node => node.type === "select").props.onChange({ target: { value: "987654" } });
    const quantity = nodes(tree).find(node => node.type === "input" && node.props.type === "number");
    quantity.props.onChange({ target: { value: "2.25" } });
    button(h.render(), "确认出库").props.onClick();
    expect(h.mutations.stockOut.mutate.mock.calls[0][0]).toMatchObject({ catalogId: 987654, qtyJin: 2.25 });
  });
});

describe("融合main：真实transport与D14受保护交接边界", () => {
  it("基础资料读取根trpc响应，超级管理员保留真实商品编辑入口", () => {
    const { h, product } = assignedStockHarness();
    const record = { productKey: product.key, version: 2, name: "当前服务端基础资料",
      information: {}, shipping: { mode: "inherit", coverage: "all", provinces: [] },
      baseProduct: product, skus: product.skus.map(toProductBasicsSku) };
    h.queryData["productBasics.adminCatalog"].products = [record];
    let tree = h.render();
    expect(text(tree)).toContain(record.name);
    expect(h.calls["productBasics.adminCatalog"].input).toEqual({ storefront: MIBAN_PRODUCT_BASICS_STOREFRONT });
    expect(h.calls.adminCatalog.input).toBeUndefined();
    button(tree, "编辑基础信息").props.onClick(); tree = h.render();
    expect(nodes(tree).find(node => node.type === "product-basics-editor").props.record).toBe(record);
    expect(h.mutations.adminUpdateSkuState.mutate).not.toHaveBeenCalled();
  });
  it("基础资料transport失败时可重读，不以静态目录冒充可编辑数据", () => {
    const { h } = assignedStockHarness();
    h.queryResults["productBasics.adminCatalog"] = { isSuccess: false, isError: true, error: new Error("offline") };
    const tree = h.render();
    expect(text(tree)).toContain("未使用静态资料代替编辑");
    expect(nodes(tree).some(node => node.type === "product-basics-editor")).toBe(false);
    expect(nodes(tree).filter(node => node.type === "button").map(text)).not.toContain("编辑基础信息");
    button(tree, "重新加载基础资料").props.onClick();
    expect(h.refetches["productBasics.adminCatalog"]).toHaveBeenCalledOnce();
  });
  it.each(["user", "admin"])("本人role=%s不因旧jiang菜单或供货商能力获得资料编辑/D14授权", role => {
    const { h } = assignedStockHarness();
    h.queryData["auth.me"] = { id: 28, username: "jiang", role };
    h.queryData["supplier.access"] = { isAdmin: true };
    const tree = h.render();
    expect(h.calls["productBasics.adminCatalog"].options.enabled).toBe(false);
    expect(h.calls["supplier.adminCatalog"].options.enabled).toBe(false);
    expect(text(tree)).not.toContain("商品基础信息");
    expect(text(tree)).toContain("本人管理员身份尚未核验");
    expectNoLegacyStockForm(tree);
    expect(nodes(tree).filter(node => node.type === "button").map(text)).not.toContain("打开受保护库存命令");
  });
  it.each([
    { name: "正在刷新本人身份", result: { isFetching: true } },
    { name: "本人身份读取失败", result: { isSuccess: false, isError: true, error: new Error("unauthorized") } },
    { name: "缺失本人ID", result: { data: { role: "super_admin" } } },
  ])("$name保持只读，不使用旧身份打开命令", ({ result }) => {
    const { h } = assignedStockHarness(); h.queryResults["auth.me"] = result;
    const tree = h.render();
    expect(text(tree)).toContain("本人管理员身份尚未核验");
    expect(h.calls["supplier.adminCatalog"].options.enabled).toBe(false);
    expectNoLegacyStockForm(tree);
    expect(h.mutations.adminUpdateSkuState.mutate).not.toHaveBeenCalled();
  });
  it.each([
    { name: "商家归属刷新中", result: { isFetching: true }, message: "正在核对当前商家归属" },
    { name: "商家归属读取失败", result: { isSuccess: false, isError: true, error: new Error("offline") }, message: "不使用旧范围或猜测平台归属" },
  ])("$name不采用旧归属证据", ({ result, message }) => {
    const { h } = assignedStockHarness(); h.queryResults["supplier.adminCatalog"] = result;
    const tree = h.render();
    expect(text(tree)).toContain(message);
    expect(nodes(tree).filter(node => node.type === "button").map(text)).not.toContain("打开受保护库存命令");
    expect(button(tree, "重新读取归属").props.disabled).toBe(!!result.isFetching);
    expectNoLegacyStockForm(tree);
    expect(h.mutations.adminUpdateSkuState.mutate).not.toHaveBeenCalled();
  });
  it.each(["无商家", "多重商家", "商家停用", "商品重复", "规格重复", "规格不匹配"])("%s交平台人工核对，不猜平台自营或制造库存授权", reason => {
    const { h } = assignedStockHarness(); const catalog = h.queryData["supplier.adminCatalog"];
    if (reason === "无商家") catalog.suppliers = [];
    if (reason === "多重商家") catalog.suppliers.push({ ...catalog.suppliers[0], id: 42 });
    if (reason === "商家停用") catalog.suppliers[0].active = false;
    if (reason === "商品重复") catalog.products.push({ ...catalog.products[0] });
    if (reason === "规格重复") catalog.products[0].skus.push({ ...catalog.products[0].skus[0] });
    if (reason === "规格不匹配") catalog.products[0].skus = [];
    const tree = h.render();
    expect(text(tree)).toContain("交平台人工核对");
    expect(text(tree)).toContain("不以旧表单数量相等作为授权证据");
    expect(nodes(tree).filter(node => node.type === "button").map(text)).not.toContain("打开受保护库存命令");
    expect(h.calls["mibanInventory.permissions"]).toBeUndefined();
    expectNoLegacyStockForm(tree);
    expect(h.mutations.adminUpdateSkuState.mutate).not.toHaveBeenCalled();
  });
  it("唯一归属只转真实工作区，默认只读且不隐式开启库存维护/授权", async () => {
    const { h, sku } = assignedStockHarness();
    // Only this case supplies an explicit current server grant; navigation itself supplies none.
    h.queryData["mibanInventory.permissions"].permissions.canManageInventory = true;
    h.queryData["mibanInventory.permissions"].permissions.productKeys = [h.queryData["mibanInventory.catalog"].skus[0].productKey];
    h.queryData["mibanInventory.permissions"].canAdminister = true;
    h.queryData["mibanInventory.catalog"].skus[0].canManageInventory = true;
    let tree = h.render();
    expect(text(tree)).toContain("当前归属：验收商家");
    expectNoLegacyStockForm(tree);
    button(tree, "打开受保护库存命令").props.onClick(); tree = h.render();
    expect(text(tree)).toContain("当前为只读，不能调整库存或授权");
    expect(nodes(tree).find(node => node.type === "input" && node.props.type === "checkbox" && !node.props.disabled).props.checked).toBe(false);
    expect(h.calls["mibanInventory.catalog"].input).toEqual({ storefront: MIBAN_PRODUCT_BASICS_STOREFRONT, supplierId: "41" });
    expect(h.calls["mibanInventory.permissions"].input).toEqual(h.calls["mibanInventory.catalog"].input);
    expect(h.calls["mibanInventory.audits"].input).toMatchObject({ supplierId: "41", limit: 30 });
    expect(nodes(tree).find(node => node.type === "input" && node.props["aria-label"] === `${sku.id}库存件数`).props.disabled).toBe(true);
    expect(button(tree, "保存库存").props.disabled).toBe(true);
    expect(button(tree, "保存独立库存授权").props.disabled).toBe(true);
    await button(tree, "保存库存").props.onClick();
    await button(tree, "保存独立库存授权").props.onClick();
    for (const name of ["mibanInventory.updateStock", "mibanInventory.saveLowStockRule", "mibanInventory.adminSavePermissions"]) expect(h.mutations[name].mutateAsync).not.toHaveBeenCalled();
    expect(h.mutations.adminUpdateSkuState.mutate).not.toHaveBeenCalled();
  });
  it("主动启用工作区不等于授予库存权限，没有服务端授权仍不可维护SKU", () => {
    const { h } = assignedStockHarness();
    button(h.render(), "打开受保护库存命令").props.onClick();
    let tree = h.render();
    const enabled = nodes(tree).find(node => node.type === "input" && node.props.type === "checkbox");
    expect(enabled.props.checked).toBe(false);
    enabled.props.onChange({ target: { checked: true } }); tree = h.render();
    expect(nodes(tree).filter(node => node.type === "article")).toHaveLength(0);
    expect(nodes(tree).filter(node => node.type === "button").map(text)).not.toContain("保存库存");
    expect(nodes(tree).filter(node => node.type === "button").map(text)).not.toContain("保存独立库存授权");
    expect(nodes(tree).find(node => node.type === "d16-stock-panel").props.ready).toBe(false);
    expect(h.queryData["mibanInventory.permissions"].permissions).toEqual({ canManageInventory: false, scopeMode: "products", productKeys: [] });
    expect(h.mutations["mibanInventory.adminSavePermissions"].mutateAsync).not.toHaveBeenCalled();
  });
  it("上下架默认未启用，启用后仍由真实managementCatalog判权，不借用库存/旧菜单权限", () => {
    const { h, product } = assignedStockHarness();
    h.queryData["productBasics.managementCatalog"].products = [{ productKey: product.key,
      name: product.title, baseProduct: product, skus: product.skus.map(toProductBasicsSku),
      listingSkus: product.skus.map((sku: any) => ({ id: sku.id, isActive: true, stockQty: 8 })),
      permissions: { canEditBasics: false, canManageListing: false } }];
    button(h.render(), "打开受保护上下架命令").props.onClick();
    let tree = h.render();
    expect(text(tree)).toContain("上下架命令尚未启用");
    expect(h.calls["productBasics.managementCatalog"]).toBeUndefined();
    nodes(tree).find(node => node.type === "input" && node.props.type === "checkbox").props.onChange({ target: { checked: true } });
    tree = h.render();
    expect(h.calls["productBasics.managementCatalog"]).toMatchObject({ input: { storefront: MIBAN_PRODUCT_BASICS_STOREFRONT, supplierId: 41 }, options: { enabled: true, retry: false, staleTime: 0 } });
    expect(text(tree)).toContain("当前无可操作授权，保持只读");
    expectNoLegacyStockForm(tree);
    expect(h.mutations["productBasics.setListing"].mutateAsync).not.toHaveBeenCalled();
    expect(h.mutations.adminUpdateSkuState.mutate).not.toHaveBeenCalled();
  });
  it("切换库存/上下架工作区重新默认只读，不沿用上一工作区启用状态", () => {
    const { h } = assignedStockHarness();
    button(h.render(), "打开受保护库存命令").props.onClick();
    nodes(h.render()).find(node => node.type === "input" && node.props.type === "checkbox").props.onChange({ target: { checked: true } });
    expect(nodes(h.render()).find(node => node.type === "input" && node.props.type === "checkbox").props.checked).toBe(true);
    button(h.render(), "打开受保护上下架命令").props.onClick();
    expect(nodes(h.render()).find(node => node.type === "input" && node.props.type === "checkbox").props.checked).toBe(false);
    expect(h.calls["productBasics.managementCatalog"]).toBeUndefined();
    button(h.render(), "打开受保护库存命令").props.onClick();
    expect(nodes(h.render()).find(node => node.type === "input" && node.props.type === "checkbox").props.checked).toBe(false);
    expect(text(h.render())).toContain("当前为只读");
  });
});
