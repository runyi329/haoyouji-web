import { type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowLeft, ArrowRight, BarChart3, Boxes, ChevronRight, Package, ShoppingBag, Tags, Wheat } from "lucide-react";
import { mtrpc } from "./mibanTrpc";
import LimitedProductsPanel from "./LimitedProductsPanel";
import ProductClassificationPanel from "./ProductClassificationPanel";
import {
  buildProductManagementLocation,
  mibanProductManagementCollections,
  resolveProductManagementRoute,
  type ProductManagementView,
} from "./productManagementModel";

type Props = {
  legacyTab?: string;
  grainProducts: ReactNode;
  grainInventory: ReactNode;
};

/** A single administrative hierarchy; stock units and existing transaction APIs stay unchanged. */
export default function ProductManagementPanel({ legacyTab, grainProducts, grainInventory }: Props) {
  const [location, setLocation] = useLocation();
  const search = useSearch();
  const { collectionSlug, view } = resolveProductManagementRoute(search, legacyTab);
  const selected = mibanProductManagementCollections.find(item => item.slug === collectionSlug);
  const states = mtrpc.limitedProduct.adminCollections.useQuery();
  const navigate = (slug: string | null, nextView: ProductManagementView = "products") => {
    setLocation(buildProductManagementLocation(location, search, slug, nextView));
  };
  const stateLabel = (slug: string) => {
    if (slug === "grains") return "首页大米 · 按斤管理";
    if (states.isLoading) return "状态加载中…";
    if (states.isError) return "状态暂不可用";
    const state = states.data?.find((item: { slug: string; isActive: boolean }) => item.slug === slug);
    return state ? (state.isActive ? "已上架" : "已下架") : "状态待确认";
  };

  return (
    <div className="min-w-0 space-y-4 pb-6" data-testid="product-management">
      <section className="rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50 to-white p-4">
        <h2 className="flex items-center gap-2 text-[15px] font-bold text-gray-900">
          <ShoppingBag className="h-4 w-4 text-orange-500" />商品管理
        </h2>
        <p className="mt-1 text-[11px] leading-5 text-gray-500">按精选系列统一管理商品与库存。首页独立专区与精选入口共用同一个管理层级。</p>
        <Link
          href="/p/proj_cg22u3/admin?tab=products"
          className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-pink-100 bg-white px-3 py-2.5 text-left"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-pink-50 text-[#B83367]"><Package className="h-4 w-4" /></span>
            <span className="min-w-0">
              <span className="block text-[12px] font-semibold text-gray-800">旺咔宠物 · 品牌履约店</span>
              <span className="mt-0.5 block truncate text-[10px] text-gray-400">商品归属总店，可维护名称、售价、库存、包邮与代理上架</span>
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#B83367]" />
        </Link>
        <label htmlFor="product-management-collection" className="mt-3 block text-[11px] font-semibold text-gray-500">选择精选系列</label>
        <select id="product-management-collection" value={collectionSlug ?? ""}
          onChange={event => navigate(event.target.value || null, view === "overview" || view === "classification" ? "products" : view)}
          className="mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-orange-100 bg-white px-3 text-[13px] font-semibold text-gray-800 outline-none focus:border-orange-400">
          <option value="">全部精选系列</option>
          {mibanProductManagementCollections.map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}
        </select>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate(null, "classification")}
            className={`flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold ${view === "classification" ? "bg-orange-500 text-white" : "bg-orange-50 text-orange-600"}`}>
            <Tags className="h-3.5 w-3.5" />产品分类管理
          </button>
          <button type="button" onClick={() => navigate(null, view === "overview" ? "products" : "overview")}
            className={`flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold ${view === "overview" ? "bg-orange-500 text-white" : "bg-gray-50 text-gray-600"}`}>
            <BarChart3 className="h-3.5 w-3.5" />销售概览与分类上下架
          </button>
        </div>
      </section>

      {!selected && view === "classification" && (
        <ProductClassificationPanel />
      )}

      {!selected && view !== "classification" && (
        <>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[13px] font-bold text-gray-800">精选系列</h3>
          </div>
          {view === "overview" ? <LimitedProductsPanel key="overview" embedded view="overview" /> : (
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2" data-testid="product-management-directory">
              {mibanProductManagementCollections.map(item => (
                <section key={item.slug} data-product-collection={item.slug} className="min-w-0 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm">
                  <div className="flex min-w-0 items-start gap-2">
                    {item.source === "grain" ? <Wheat className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" /> : <Package className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />}
                    <div className="min-w-0"><h4 className="break-words text-[13px] font-bold text-gray-800">{item.title}</h4><p className="mt-1 text-[10px] text-gray-400">{stateLabel(item.slug)}</p></div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" aria-label={`管理${item.title}商品`} onClick={() => navigate(item.slug)} className="flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg bg-orange-50 px-1 text-[11px] font-semibold text-orange-600">商品管理<ArrowRight className="h-3 w-3 shrink-0" /></button>
                    <button type="button" aria-label={`管理${item.title}库存`} onClick={() => navigate(item.slug, "inventory")} className="flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg bg-gray-50 px-1 text-[11px] font-semibold text-gray-600"><Boxes className="h-3 w-3 shrink-0" />库存管理</button>
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {selected && (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><h3 className="break-words text-[14px] font-bold text-gray-900">{selected.title}</h3><p className="mt-1 text-[10px] text-gray-400">{stateLabel(selected.slug)}</p></div>
            <button type="button" onClick={() => navigate(null)} className="flex min-h-10 shrink-0 items-center gap-1 text-[11px] text-gray-500"><ArrowLeft className="h-3.5 w-3.5" />系列目录</button>
          </div>
          <div role="tablist" aria-label={`${selected.title}管理视图`} className="flex gap-1 rounded-xl bg-white p-1 shadow-sm">
            {([ ["products", "商品管理"], ["inventory", "库存管理"] ] as const).map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={view === value} onClick={() => navigate(selected.slug, value)}
                className={`min-h-11 flex-1 rounded-lg text-[12px] font-semibold transition-colors ${view === value ? "bg-orange-500 text-white" : "text-gray-500"}`}>{label}</button>
            ))}
          </div>
          {selected.source === "grain" ? (
            <div key={`grain:${view}`} data-testid={`grain-${view}`}>{view === "inventory" ? grainInventory : grainProducts}</div>
          ) : (
            <LimitedProductsPanel key={`${selected.slug}:${view}`} embedded collectionSlug={selected.slug} view={view} />
          )}
        </>
      )}
    </div>
  );
}
