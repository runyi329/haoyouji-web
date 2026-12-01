import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as icons from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import * as model from "../client/src/pages/miban/productManagementModel";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { mibanLimitedCollections } from "../shared/miban-limited-collections";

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
function harness(file: string, name: string, extra: Record<string, any> = {}) {
  const state: any[] = []; let cursor = 0;
  let url = "/p/proj_hzxm2t/admin/panel?tab=products";
  const navigations = vi.fn((next: string) => { url = next; });
  const calls: Record<string, any> = {};
  const mutations: Record<string, any> = {};
  const queryData: Record<string, any> = {
    adminCatalog: mibanLimitedProducts.map(product => ({ ...product, skus: product.skus.map(sku => ({ ...sku, stockQty: 8, isActive: true, commissionEnabled: false })) })),
    adminCollections: mibanLimitedCollections.map(item => ({ ...item, isActive: item.defaultActive })),
    adminSalesStats: { summary: {}, daily: [] }, adminOrders: [], adminStockMovements: [],
  };
  const api = new Proxy({}, { get: (_target, name: string) => ({
    useQuery: (input: any, options: any) => {
      calls[name] = { input, options };
      return { data: queryData[name] ?? [], isLoading: false, isError: false, refetch: vi.fn() };
    },
    useMutation: (options: any) => {
      if (!mutations[name]) mutations[name] = { mutate: vi.fn(), isPending: false, options };
      return mutations[name];
    },
  }) });
  const scope: Record<string, any> = {
    ...Object.fromEntries(Object.keys(icons).filter(name => /^[A-Z]/.test(name)).map(name => [name, "span"])), ...model,
    useState: (initial: any) => { const index = cursor++; if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
      return [state[index], (value: any) => { state[index] = typeof value === "function" ? value(state[index]) : value; }]; },
    useMemo: (fn: any) => fn(), useEffect: () => {},
    useLocation: () => [url.split("?")[0], navigations], useSearch: () => url.split("?")[1] ?? "",
    mtrpc: { useUtils: () => ({}), limitedProduct: api, order: api, inventory: api, rice: api },
    MibanImage: "img", cosImg: (value: string) => value,
    LimitedProductsPanel: "limited-products", ProductManagementPanel: "product-management",
    RicePanel: "grain-products", InventoryPanel: "grain-inventory",
    Link: "a", Suspense: "div", BenefitsAdmin: "benefits-admin", SupplierAdminPanel: "supplier-admin",
    OrdersPanel: "orders-panel", PendingCommissionsPanel: "pending-panel", AftersalePanel: "aftersale-panel",
    UsersPanel: "users-panel", WarehousePanel: "warehouse-panel", SalesPanel: "sales-panel", AgentTeamPanel: "agent-panel", TeamOrdersPanel: "team-orders",
    useAuth: () => ({ user: { id: 28, username: "jiang", role: "super_admin" }, isAuthenticated: true }),
    trpc: { auth: { me: { useQuery: () => ({ isSuccess: true, data: { id: 28 }, error: null }) } }, supplier: { access: { useQuery: () => ({ data: { isAdmin: false }, error: null }) } } },
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
    STATUS_LABELS: {}, STATUS_STYLE: {}, moneyCny: (v: any) => `¥${Number(v ?? 0).toFixed(2)}`, moneyUsdt: (v: any) => `${Number(v ?? 0).toFixed(2)} USDT`, shortSalesDate: (v: any) => v,
    ...extra,
  };
  const component = actual(file, name, scope);
  const props: any = file === "ProductManagementPanel" ? { grainProducts: <div>实际大米商品面板</div>, grainInventory: <div>实际大米库存面板</div> } : {};
  const render = () => { cursor = 0; return component(props); };
  return { render, props, state, calls, queryData, mutations, navigations, scope, setUrl: (next: string) => { url = next; }, url: () => url };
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
  });
  it("在西班牙库存进入单瓶规格，保留库存保存、流水、下架和订单入口且目标精确", () => {
    const h = harness("LimitedProductsPanel", "LimitedProductsPanel"); Object.assign(h.props, { collectionSlug: "spain", view: "inventory", embedded: true });
    const row = nodes(h.render()).find(node => node.props?.["data-product-sku"]);
    nodes(row).find(node => node.type === "button").props.onClick();
    const tree = h.render(); expect(button(tree, "保存库存")).toBeTruthy(); expect(button(tree, "下架此规格")).toBeTruthy();
    expect(text(tree)).toContain("库存流水（最近30条）"); expect(text(tree)).toContain("该规格订单");
    expect(h.calls.adminStockMovements.options.enabled).toBe(true);
    expect(h.calls.adminOrders.input).toEqual({ productKey: row.props["data-product-key"], skuId: row.props["data-product-sku"] });
    button(tree, "保存库存").props.onClick();
    expect(h.mutations.adminUpdateSkuState.mutate.mock.calls[0][0]).toMatchObject({ productKey: row.props["data-product-key"], skuId: row.props["data-product-sku"], stockQty: 8 });
    expect(h.mutations.adminUpdateSkuState.mutate.mock.calls[0][0]).not.toHaveProperty("isActive");
    button(tree, "下架此规格").props.onClick();
    const listing = h.mutations.adminUpdateSkuState.mutate.mock.calls.at(-1)[0];
    expect(listing.isActive).toBe(false); expect(listing).not.toHaveProperty("stockQty");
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
