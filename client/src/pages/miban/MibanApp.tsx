import { D35IdentityBoundary } from "@/components/miban-architecture-d35-identity-boundary";
/**
 * MibanApp - 米伴子项目入口组件
 * 挂载于 /p/proj_hzxm2t 路由下
 * 复用 haoyouji-web 的 wouter Router 上下文
 */
import { Route, Switch, useLocation } from "wouter";
import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";
import { prepareMibanPersonalQueries } from "@/lib/miban-wallet-query-scope";
import NavBar from "./NavBar";
import { LimitedProductCartProvider } from "./LimitedProductCart";
import { getMibanLimitedProduct } from "@shared/miban-limited-products";
import { getMibanLimitedCollectionSlugForPath } from "@shared/miban-limited-collections";
import { mibanCountryCollections } from "@shared/miban-country-collections";
import { MIBAN_PROVINCE_ROUTE_SLUGS } from "@shared/miban-province-route-slugs";
import { MIBAN_PROVINCE_FIRST_BATCH_SLUGS } from "@shared/miban-province-first-batch";
import { LimitedCategoryGate, isMibanCategoryPreview } from "./useMibanLimitedCollections";

// Public product pages do not download admin/editor and unrelated detail pages.
const Home = lazy(() => import("./Home"));
const RiceEncyclopedia = lazy(() => import("./RiceEncyclopedia"));
const RiceDetail = lazy(() => import("./RiceDetail"));
const DiyWorkshop = lazy(() => import("./DiyWorkshop"));
const LimitedSale = lazy(() => import("./LimitedSale"));
const MibanDiscoveryD38 = lazy(() => import("./MibanDiscovery-d38"));
const OfficialBrandSelection = lazy(() => import("./OfficialBrandSelection"));
const OfficialProductDetail = lazy(() => import("./OfficialProductDetail"));
const AiHealth = lazy(() => import("./AiHealth"));
const PresetRecipes = lazy(() => import("./PresetRecipes"));
const MyRecipes = lazy(() => import("./MyRecipes"));
const MyOrders = lazy(() => import("./MyOrders"));
const UnifiedAdmin = lazy(() => import("./UnifiedAdmin"));
const ProductClassificationPreviewPage = lazy(() => import("./ProductClassificationPreviewPage"));
const BenefitsAdmin = lazy(() => import("../../benefits/BenefitsAdmin"));
const MibanD13Workspace = lazy(() => import("./miban-architecture-d13-workspace"));
const MibanD13PublicNotices = lazy(() => import("./miban-architecture-d13-public-notices"));
const LogisticsSetup = lazy(() => import("./LogisticsSetup"));
const MibanWallet = lazy(() => import("./MibanWallet"));
const JoinPage = lazy(() => import("./JoinPage"));
const BrandAssets = lazy(() => import("./BrandAssets"));
const TianguiPearDetail = lazy(() => import("./TianguiPearDetail"));
const ReviewPage = lazy(() => import("./ReviewPage"));
const HerbalifeRedGinsengDetail = lazy(() => import("./HerbalifeRedGinsengDetail"));
const LimitedBrandProducts = lazy(() => import("./LimitedBrandProducts"));
const ProvinceSelection = lazy(() => import("./ProvinceSelection"));
const ProvinceFeaturePage = lazy(() => import("./ProvinceFeaturePage"));
const ProvinceFeatureDetailPage = lazy(() => import("./ProvinceFeatureDetailPage"));
const ProvinceSourcingPage = lazy(() => import("./ProvinceSourcingPage"));
const SeasonalFruitSelection = lazy(() => import("./SeasonalFruitSelection"));
const MidaniangSelection = lazy(() => import("./MidaniangSelection"));
const MidaniangSelectionDetail = lazy(() => import("./MidaniangSelectionDetail"));
const MixiangchengDetail = lazy(() => import("./MixiangchengDetail"));
const MoutaiFeitianDetail = lazy(() => import("./MoutaiFeitianDetail"));
const WangkaProductList = lazy(() => import("./WangkaSelection").then(module => ({ default: module.WangkaProductList })));
const WangkaProductDetail = lazy(() => import("./WangkaSelection").then(module => ({ default: module.WangkaProductDetail })));
const NutritionHub = lazy(() => import("./NutritionSelection").then(module => ({ default: module.NutritionHub })));
const NutritionDetail = lazy(() => import("./NutritionSelection").then(module => ({ default: module.NutritionDetail })));
const WangkaBatchOverview = lazy(() => import("./WangkaSelection").then(module => ({ default: module.WangkaBatchOverview })));

/** 已上线省份精选频道：进入后是商品列表，不再落到省份调研或首批详情页。 */
const MIBAN_PROVINCE_CHANNEL_SLUGS: readonly string[] = [
  "xinjiang", "tibet", "heilongjiang", "beijing", "zhejiang", "yunnan", "hainan",
  "fujian", "shaanxi", "guangdong", "tianjin", "hebei", "shanxi", "inner-mongolia",
  "liaoning", "jilin", "shanghai", "jiangsu", "anhui", "jiangxi", "shandong", "henan",
  "hubei", "hunan", "chongqing", "sichuan", "gansu", "qinghai", "ningxia", "taiwan",
  "hong-kong", "macau",
];

const MibanD06RulesPage = lazy(() => import("./miban-architecture-d06-rules-page"));
const BASE = "/p/proj_hzxm2t";

export default function MibanApp() {
  return <D35IdentityBoundary><D35MibanContent /></D35IdentityBoundary>;
}

function D35MibanContent() {
  const [location] = useLocation();
  const collectionSlug = getMibanLimitedCollectionSlugForPath(location, getMibanLimitedProduct);
  return <LimitedCategoryGate slug={collectionSlug}><MibanAppContent /></LimitedCategoryGate>;
}

function MibanAppContent() {
  const [location] = useLocation();
  const categoryPreview = isMibanCategoryPreview();
  const queryClient = useQueryClient();
  const utils = trpc.useUtils();
  const fetchCurrentUser = useRef(() => utils.auth.me.fetch(undefined, { staleTime: 0, retry: false }));
  const [ready, setReady] = useState(categoryPreview);
  const [identityError, setIdentityError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useLayoutEffect(() => {
    let mounted = true;
    if (categoryPreview) {
      setReady(true);
      setIdentityError(false);
      return () => { mounted = false; };
    }
    setReady(false);
    setIdentityError(false);
    // One cancel/remove barrier covers supplier, benefits, aftersale and private
    // merchant data before exposing the next identity; public seller is retained.
    void (async () => {
      await prepareMibanPersonalQueries(queryClient, fetchCurrentUser.current);
    })()
      .then(() => { if (mounted) setReady(true); })
      .catch(() => { if (mounted) setIdentityError(true); });
    return () => { mounted = false; };
  }, [categoryPreview, queryClient, retryCount]);

  if (!ready) return <div className="flex min-h-screen items-center justify-center bg-[#F8F6F3] px-6 text-center">
    <div className="text-sm text-gray-500">
      <p>{identityError ? "本人账户读取失败，请重试" : "正在读取本人账户…"}</p>
      {identityError && <button type="button" className="mt-3 rounded-lg bg-[#FF6900] px-4 py-2 text-white" onClick={() => setRetryCount(value => value + 1)}>重新加载</button>}
    </div>
  </div>;

  // 钱包复用原钱包独立页面：避免重复导航挤压账户与流水的原有布局。
  if (location === `${BASE}/wallet`) return <Suspense fallback={<MibanPageLoading />}><MibanWallet /></Suspense>;

  // 贵州精选直接进入飞天详情；旧贵州入口同样兼容详情，不叠加商城底部Tab。
  // 精确商品路由必须在通用 /limited/:productKey 之前匹配。
  const cleanPath = location.split("?")[0];
  // 优惠页与统一后台保留自身导航，不重复叠加商城顶部与底部导航。
  if (cleanPath === `${BASE}/supervision`) {
    return <Suspense fallback={<MibanPageLoading />}><MibanD13Workspace /></Suspense>;
  }
  if (cleanPath === `${BASE}/supervision-notices`) {
    return <Suspense fallback={<MibanPageLoading />}><MibanD13PublicNotices /></Suspense>;
  }
  if (cleanPath === `${BASE}/admin/benefits`) {
    return <Suspense fallback={<MibanPageLoading />}><BenefitsAdmin /></Suspense>;
  }
  if ([`${BASE}/admin`, `${BASE}/admin/panel`, `${BASE}/agent`].includes(cleanPath)) {
    return <Suspense fallback={<MibanPageLoading />}><UnifiedAdmin /></Suspense>;
  }
  if (import.meta.env.DEV && cleanPath === `${BASE}/admin/classification-preview`) {
    return <Suspense fallback={<MibanPageLoading />}><ProductClassificationPreviewPage /></Suspense>;
  }
  if (cleanPath === `${BASE}/limited/guizhou` || cleanPath === `${BASE}/limited/moutai-feitian`) {
    return <Suspense fallback={<MibanPageLoading />}><Switch>
      <Route path={`${BASE}/limited/guizhou`} component={MoutaiFeitianDetail} />
      <Route path={`${BASE}/limited/moutai-feitian`} component={MoutaiFeitianDetail} />
    </Switch></Suspense>;
  }

  // 营养精选是非品牌栏目，使用独立总览/详情，不进入品牌商品筛选。
  if (cleanPath === `${BASE}/limited/nutrition` || cleanPath.startsWith(`${BASE}/limited/nutrition/`)) {
    return <LimitedProductCartProvider><Suspense fallback={<MibanPageLoading />}><Switch>
      <Route path={`${BASE}/limited/nutrition`} component={NutritionHub} />
      <Route path={`${BASE}/limited/nutrition/:nutrientKey`} component={NutritionDetail} />
    </Switch></Suspense></LimitedProductCartProvider>;
  }

  // 独立视觉页不叠加商城导航，/buy 仍走原来的统一结算。
  const isWangkaVisualPath = cleanPath === `${BASE}/limited/wangka` ||
    new RegExp(`^${BASE}/limited/wangka-[^/]+$`).test(cleanPath);
  if (isWangkaVisualPath) {
    // 旺咔详情使用 wangka-<productKey> 的单段路径；wouter 不支持段内前缀参数，
    // 因此列表/总览走精确 Route，详情在同一个独立视觉页里显式传入完整商品键。
    const isWangkaList = cleanPath === `${BASE}/limited/wangka`;
    const isWangkaOverview = cleanPath === `${BASE}/limited/wangka-overview`;
    const productKey = isWangkaList || isWangkaOverview
      ? ""
      : decodeURIComponent(cleanPath.slice(`${BASE}/limited/`.length));
    return <LimitedProductCartProvider><Suspense fallback={<MibanPageLoading />}>
      <Switch>
        <Route path={`${BASE}/limited/wangka`} component={WangkaProductList} />
        <Route path={`${BASE}/limited/wangka-overview`} component={WangkaBatchOverview} />
      </Switch>
      {productKey ? <WangkaProductDetail productKey={productKey} /> : null}
    </Suspense></LimitedProductCartProvider>;
  }

  return (
    <LimitedProductCartProvider>
      <NavBar>
        <Suspense fallback={<MibanPageLoading />}><Switch>
            <Route path={`${BASE}/rules`} component={MibanD06RulesPage} />
            <Route path={`${BASE}/limited/official/:productKey`} component={OfficialProductDetail} />
            <Route path={`${BASE}/limited/nuskin`} component={OfficialBrandSelection} />
            <Route path={`${BASE}/limited/marykay`} component={OfficialBrandSelection} />
            <Route path={`${BASE}/limited/amway`} component={OfficialBrandSelection} />
            <Route
              path={`${BASE}/pear/tiangui`}
              component={TianguiPearDetail}
            />
            <Route
              path={`${BASE}/limited/midaniang/:selectionKey`}
              component={MidaniangSelectionDetail}
            />
            <Route
              path={`${BASE}/limited/guangxi-mixiangcheng`}
              component={MixiangchengDetail}
            />
            <Route
              path={`${BASE}/limited/:productKey/buy`}
              component={HerbalifeRedGinsengDetail}
            />
            <Route
              path={`${BASE}/limited/herbalife-red-ginseng`}
              component={HerbalifeRedGinsengDetail}
            />
            <Route
              path={`${BASE}/limited/herbalife`}
              component={LimitedBrandProducts}
            />
            <Route
              path={`${BASE}/limited/tuoquetang`}
              component={LimitedBrandProducts}
            />
            <Route
              path={`${BASE}/limited/lingchuang`}
              component={LimitedBrandProducts}
            />
            <Route
              path={`${BASE}/limited/fruits`}
              component={SeasonalFruitSelection}
            />
            <Route
              path={`${BASE}/limited/midaniang`}
              component={MidaniangSelection}
            />
            <Route
              path={`${BASE}/limited/wangka`}
              component={LimitedBrandProducts}
            />
            <Route
              path={`${BASE}/limited/spain`}
              component={LimitedBrandProducts}
            />
            <Route path={`${BASE}/limited/jianghai`} component={LimitedBrandProducts} />
            <Route path={`${BASE}/limited/provinces`} component={ProvinceSelection} />
            {MIBAN_PROVINCE_CHANNEL_SLUGS.map(slug => (
              <Route key={`channel-${slug}`} path={`${BASE}/limited/${slug}`} component={LimitedBrandProducts} />
            ))}
            <Route path={`${BASE}/limited/:slug/feature`} component={ProvinceFeatureDetailPage} />
            {MIBAN_PROVINCE_FIRST_BATCH_SLUGS.filter(slug => !MIBAN_PROVINCE_CHANNEL_SLUGS.includes(slug)).map(slug => (
              <Route key={`batch-${slug}`} path={`${BASE}/limited/${slug}`} component={ProvinceFeaturePage} />
            ))}
            {MIBAN_PROVINCE_ROUTE_SLUGS.filter(slug => slug !== "guizhou" && !MIBAN_PROVINCE_FIRST_BATCH_SLUGS.includes(slug) && !MIBAN_PROVINCE_CHANNEL_SLUGS.includes(slug)).map(slug => (
              <Route key={slug} path={`${BASE}/limited/${slug}`} component={ProvinceSourcingPage} />
            ))}
            {mibanCountryCollections.map(collection => (
              <Route key={collection.slug} path={`${BASE}/limited/${collection.slug}`} component={LimitedBrandProducts} />
            ))}
            <Route
              path={`${BASE}/limited/:productKey`}
              component={HerbalifeRedGinsengDetail}
            />
            <Route path={`${BASE}/review`} component={ReviewPage} />
            <Route path={`${BASE}/rice/:id`} component={RiceDetail} />
            <Route path={`${BASE}/rice`} component={RiceEncyclopedia} />
            <Route path={`${BASE}/encyclopedia`} component={RiceEncyclopedia} />
            <Route path={`${BASE}/discover`} component={MibanDiscoveryD38} />
            <Route path={`${BASE}/limited`} component={LimitedSale} />
            <Route path={`${BASE}/diy`} component={DiyWorkshop} />
            <Route path={`${BASE}/ai-health`} component={AiHealth} />
            <Route path={`${BASE}/presets`} component={PresetRecipes} />
            <Route path={`${BASE}/my-recipes`} component={MyRecipes} />
            <Route path={`${BASE}/my-orders`} component={MyOrders} />
            <Route path={`${BASE}/wallet`} component={MibanWallet} />
            <Route path={`${BASE}/admin/logistics`} component={LogisticsSetup} />
            <Route path={`${BASE}/admin/panel`} component={UnifiedAdmin} />
            <Route path={`${BASE}/admin`} component={UnifiedAdmin} />
            <Route path={`${BASE}/agent`} component={UnifiedAdmin} />
            <Route path={`${BASE}/join`} component={JoinPage} />
            <Route path={`${BASE}/brand`} component={BrandAssets} />
            <Route path={`${BASE}`} component={Home} />
            <Route path={`${BASE}/`} component={Home} />
            {/* 默认回首页 */}
            <Route component={Home} />
        </Switch></Suspense>
      </NavBar>
    </LimitedProductCartProvider>
  );
}

function MibanPageLoading() {
  return <div role="status" className="flex min-h-[240px] items-center justify-center text-sm text-gray-400">页面加载中…</div>;
}
