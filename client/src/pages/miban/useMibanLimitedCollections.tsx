import { useMemo, type ReactNode } from "react";
import { Link } from "wouter";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { mtrpc } from "./mibanTrpc";
import { mibanLimitedBrands } from "../../../../shared/miban-limited-brand-config";
import { mibanCountryCollections } from "../../../../shared/miban-country-collections";
import { MIBAN_PROVINCE_ROUTE_SLUGS } from "../../../../shared/miban-province-route-slugs";

const CATEGORY_PREVIEW_SLUGS = Array.from(
  new Set([
    "guizhou",
    ...mibanLimitedBrands.map(brand => brand.slug),
    ...mibanCountryCollections.map(country => country.slug),
    "amway",
    "marykay",
    "nuskin",
    "jianghai",
    "guangxi",
    "provinces",
    ...MIBAN_PROVINCE_ROUTE_SLUGS,
  ])
);

/** 仅开发环境使用的静态预览；不连数据库，只渲染已确认的品牌卡片。 */
export function isMibanCategoryPreview() {
  if (!import.meta.env.DEV || typeof window === "undefined") return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("categoryPreview") === "1") {
      window.sessionStorage.setItem("miban-category-preview", "1");
      return true;
    }
    if (params.get("categoryPreview") === "0") {
      window.sessionStorage.removeItem("miban-category-preview");
      return false;
    }
    return window.sessionStorage.getItem("miban-category-preview") === "1";
  } catch {
    return false;
  }
}

export function LimitedOffShelfBadge({ className = "" }: { className?: string }) {
  return <span data-testid="limited-off-shelf-badge" className={`pointer-events-none inline-flex shrink-0 items-center whitespace-nowrap rounded-[4px] border border-gray-300 bg-gray-100 px-2 py-1 text-[11px] font-semibold leading-none text-gray-600 ${className}`}>已下架</span>;
}

/** 仅改变展示，不改原图；从彩色平滑过渡到黑白，不覆盖入口交互。 */
export function LimitedOffShelfGradient({ grayscaleSide = "right" }: { grayscaleSide?: "left" | "right" }) {
  // 中性色的 saturation 混合只去色、不压暗；避免Safari的mask/backdrop-filter组合渲染差异。
  const background = grayscaleSide === "right"
    ? "linear-gradient(to right, rgba(255,255,255,0) 0%, rgba(255,255,255,0) 30%, rgba(255,255,255,0.35) 50%, #fff 80%, #fff 100%)"
    : "linear-gradient(to right, #fff 0%, #fff 24%, rgba(255,255,255,0.35) 46%, rgba(255,255,255,0) 66%, rgba(255,255,255,0) 100%)";
  return <div
    aria-hidden="true"
    data-testid="limited-off-shelf-gradient"
    data-grayscale-side={grayscaleSide}
    className="pointer-events-none absolute inset-0 z-20"
    style={{
      borderRadius: "inherit",
      background,
      mixBlendMode: "saturation",
    }}
  />;
}

export function LimitedCollectionCard({ slug, isInactive, children }: { slug: string; isInactive: boolean; children: ReactNode }) {
  return <div className="relative isolate min-w-0 rounded-[22px]" data-collection-slug={slug}>
    {children}
    {isInactive && <LimitedOffShelfGradient />}
    {isInactive && <LimitedOffShelfBadge className="absolute right-3 top-3 z-30 shadow-sm" />}
  </div>;
}

export function useMibanLimitedCollections(enabled = true) {
  const { user, loading: authLoading } = useAuth();
  const viewerUserId = user?.id ?? null;
  const categoryPreview = isMibanCategoryPreview();
  const query = mtrpc.limitedProduct.publicCollections.useQuery({ viewerUserId }, {
    enabled: enabled && !authLoading && !categoryPreview,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
    retry: 1,
  });
  // 输入只隔离查询缓存；预览权限由服务端真实身份决定，前端再核对响应身份。
  const identityMatches = query.data?.viewerUserId === viewerUserId;
  const canPreviewInactive = !authLoading && !query.isError && identityMatches && user?.role === "super_admin" && query.data?.canPreviewInactive === true;
  const previewCollections = useMemo(
    () => CATEGORY_PREVIEW_SLUGS.map(slug => ({ slug, isActive: true })),
    []
  );
  const collections = useMemo(() =>
    categoryPreview
      ? previewCollections
      : authLoading || query.isError || query.isFetchedAfterMount === false || !identityMatches
        ? [] : (query.data?.collections ?? []),
    [authLoading, categoryPreview, previewCollections, query.data, query.isError, query.isFetchedAfterMount, identityMatches]);
  const activeSlugs = useMemo(() => new Set<string>(collections.filter((c: { isActive: boolean }) => c.isActive).map((c: { slug: string }) => c.slug)), [collections]);
  const inactiveSlugs = useMemo(() => new Set<string>(canPreviewInactive ? collections.filter((c: { isActive: boolean }) => !c.isActive).map((c: { slug: string }) => c.slug) : []), [collections, canPreviewInactive]);
  const visibleSlugs = useMemo(() => new Set<string>(Array.from(activeSlugs).concat(Array.from(inactiveSlugs))), [activeSlugs, inactiveSlugs]);
  return {
    ...query,
    isLoading: categoryPreview ? false : authLoading || query.isLoading,
    isError: categoryPreview ? false : query.isError,
    viewerUserId,
    canPreviewInactive,
    activeSlugs,
    inactiveSlugs,
    visibleSlugs,
  };
}

export function LimitedCategoryGate({ slug, children }: { slug?: string; children: ReactNode }) {
  const query = useMibanLimitedCollections(Boolean(slug));
  const wangkaAdminPreview = import.meta.env.DEV &&
    slug === "wangka" &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "1";
  const categoryPreview = isMibanCategoryPreview() || wangkaAdminPreview || (
    import.meta.env.DEV &&
    Boolean(slug) &&
    (slug === "provinces" || slug === "amway" || (MIBAN_PROVINCE_ROUTE_SLUGS as readonly string[]).includes(slug as string))
  );
  if (!slug) return <>{children}</>;
  if (!categoryPreview && (query.isLoading || query.isFetchedAfterMount === false)) {
    return <div role="status" className="flex min-h-screen items-center justify-center gap-2 bg-[#F8F6F3] text-sm text-gray-400">
      <Loader2 className="h-4 w-4 animate-spin" />页面加载中…
    </div>;
  }
  if (!categoryPreview && (query.isError || !query.visibleSlugs.has(slug))) {
    return <div data-testid="limited-category-unavailable" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#F8F6F3] px-6 text-center text-sm text-gray-500">
      <p>{query.isError ? "精选暂时无法读取，请稍后重试" : "该精选暂不可用"}</p>
      {query.isError && <button type="button" onClick={() => query.refetch()} className="rounded-lg bg-white px-4 py-2 text-[#FF6900]">重新加载</button>}
      <Link href="/p/proj_hzxm2t/limited" className="rounded-lg bg-[#FF6900] px-4 py-2 text-white">返回精选列表</Link>
    </div>;
  }
  return <>
    {!categoryPreview && query.inactiveSlugs.has(slug) && <div data-testid="limited-category-off-shelf" className="sticky top-0 z-40 mx-auto flex max-w-[1040px] items-center gap-2 border-b border-gray-200 bg-gray-100 px-4 py-2 text-[12px] text-gray-500">
      <LimitedOffShelfBadge />管理员可见，仅供查看
    </div>}
    {children}
  </>;
}
