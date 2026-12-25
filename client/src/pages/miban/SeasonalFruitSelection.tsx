import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { mtrpc } from "./mibanTrpc";
import { cnyToU, useMibanUsdtCnyRate } from "./useMibanUsdtCnyRate";
import { LimitedCartButton } from "./LimitedProductCart";
import { LimitedOffShelfGradient, useMibanLimitedCollections } from "./useMibanLimitedCollections";
import { MibanStandardProductCard } from "./MibanStandardProductCard";

const PEAR_DEADLINE = new Date("2026-07-25T00:00:00+08:00").getTime();
const TIANGUI_PEAR_IMAGE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-pear/pear_main.webp";
const MAJIAYOU_IMAGE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guangfeng-majiayou/v1/majiayou-hero.webp";
const MIXIANGCHENG_IMAGE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guangxi-mixiangcheng/v1/card.webp";

// 用户设定的累计销量起点，仅用于前台展示，不回填订单或改变真实销量统计。
const MAJIAYOU_INITIAL_SOLD_PIECES = 32_000;

function FruitSalesLabel({
  sales,
  initialSoldPieces = 0,
  compact = false,
}: {
  sales?: { soldPieces: number; estimated: boolean; unresolvedOrders: number };
  initialSoldPieces?: number;
  compact?: boolean;
}) {
  // 加载失败或未完成时不显示虚假的 0 销量。
  if (!sales) return null;
  if (compact) {
    return (
      <span className="block text-right text-[9px] font-bold leading-3 tabular-nums text-[#C65A42]">
        {sales.estimated ? "约" : ""}{(initialSoldPieces + sales.soldPieces).toLocaleString("zh-CN")}
        <span className="ml-0.5 text-[8px] font-medium text-[#718064]">颗</span>
      </span>
    );
  }
  return (
    <p className="shrink-0 text-right font-medium text-[#718064]">
      <span className="block text-[14px] font-extrabold leading-4 tabular-nums text-[#C65A42]">
        {sales.estimated ? "约" : ""}{(initialSoldPieces + sales.soldPieces).toLocaleString("zh-CN")}
        <span className="ml-0.5 text-[10px] font-medium text-[#718064]">颗</span>
      </span>
      <span className="mt-0.5 block text-[9px] leading-3">
        {sales.unresolvedOrders > 0 ? "已核实售出" : "已累计售出"}
      </span>
    </p>
  );
}

export default function SeasonalFruitSelection() {
  const collectionsQuery = useMibanLimitedCollections();
  const { canPreviewInactive, viewerUserId, activeSlugs, inactiveSlugs, visibleSlugs } = collectionsQuery;
  const categoryVisible = visibleSlugs.has("fruits");
  const categoryOffShelf = inactiveSlugs.has("fruits");
  const availabilityQuery = mtrpc.limitedProduct.publicAvailability.useQuery({ viewerUserId }, {
    enabled: !collectionsQuery.isLoading && categoryVisible,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });
  // 不使用静态/DEV回退：普通用户在运营状态未确认时不能看到下架商品。
  const availabilityReady = availabilityQuery.data !== undefined && !availabilityQuery.isError && availabilityQuery.isFetchedAfterMount !== false;
  const catalog = useMibanProductCatalog();
  const majiayou = catalog.getProduct("guangfeng-majiayou");
  const majiayouOffShelf = categoryOffShelf || majiayou?.status !== "on_sale" || !majiayou.skus.some(sku =>
    sku.active && availabilityQuery.data?.some((row: { productKey: string; skuId: string; isOffShelf: boolean }) => row.productKey === majiayou.key && row.skuId === sku.id && row.isOffShelf === false)
  );
  const showMajiayou = catalog.ready && categoryVisible && availabilityReady && (canPreviewInactive || (activeSlugs.has("fruits") && !majiayouOffShelf));
  const mixiangcheng = catalog.getProduct("guangxi-mixiangcheng");
  const mixiangchengOffShelf = categoryOffShelf || mixiangcheng?.status !== "on_sale" || !mixiangcheng.skus.some(sku =>
    sku.active && availabilityQuery.data?.some((row: { productKey: string; skuId: string; isOffShelf: boolean }) => row.productKey === mixiangcheng.key && row.skuId === sku.id && row.isOffShelf === false)
  );
  const showMixiangcheng = catalog.ready && categoryVisible && availabilityReady && (canPreviewInactive || (activeSlugs.has("fruits") && !mixiangchengOffShelf));
  const { data: pearSpecs } = mtrpc.pear.getSpecs.useQuery({
    productKey: "tiangui-pear",
  });
  const { data: fruitSales } = mtrpc.pear.fruitSales.useQuery(undefined, {
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const usdtCnyRate = useMibanUsdtCnyRate();
  const mixiangchengSkus = mixiangcheng?.skus.filter(sku => sku.active) ?? [];
  const mixiangchengMinPrice = mixiangchengSkus.length ? Math.min(...mixiangchengSkus.map(sku => sku.priceCny)) : null;
  const mixiangchengPriceU = mixiangchengMinPrice == null ? "--" : cnyToU(mixiangchengMinPrice, usdtCnyRate).toFixed(2);
  const mixiangchengSecondary = mixiangchengMinPrice == null ? undefined : `≈ ¥${mixiangchengMinPrice.toFixed(2)} / 箱`;
  const majiayouSkus = majiayou?.skus.filter(sku => sku.active) ?? [];
  const majiayouMinPrice = majiayouSkus.length ? Math.min(...majiayouSkus.map(sku => sku.priceCny)) : null;
  const pearMinPrice =
    pearSpecs && pearSpecs.length > 0
      ? Math.min(
          ...pearSpecs.map((spec: { price: number | string }) =>
            Number(spec.price)
          )
        )
      : 88;
  const pearExpired = Date.now() >= PEAR_DEADLINE;
  const majiayouStartingPriceU = majiayouMinPrice == null ? null : cnyToU(majiayouMinPrice, usdtCnyRate);

  return (
    <div className="min-h-screen bg-[#FAF9F5] pb-8">
      <header className="grid h-12 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#E9E6DA] bg-white px-4">
        <Link
          href="/p/proj_hzxm2t/limited"
          className="inline-flex h-8 items-center gap-1 text-[12px] font-medium text-[#8A7B57] active:opacity-65"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
          返回
        </Link>
        <h1 className="min-w-0 truncate text-center text-[17px] font-extrabold tracking-tight text-[#2E3C30]">
          四季水果精选
        </h1>
        <LimitedCartButton compact accent="#647B35" />
      </header>

      <section
        className="mx-auto mt-3 w-[calc(100%-2rem)] max-w-[480px]"
        aria-label="四季水果精选商品"
      >
        <div className="space-y-3">
          {showMajiayou && (
          <Link
            data-product-key="guangfeng-majiayou"
            href="/p/proj_hzxm2t/limited/guangfeng-majiayou"
            className="block active:scale-[0.99]"
          >
            <MibanStandardProductCard
              title={majiayou?.card.title ?? "广丰马家柚"}
              subtitle="江西上饶广丰 · 厚皮玫红果肉 · 果实以当季实物为准"
              badge="产地鲜果"
              image={MAJIAYOU_IMAGE}
              imageAlt="广丰马家柚"
              priority
              theme={{
                background: "#F2F5E8",
                border: "#DFE7CA",
                accent: "#52652B",
                title: "#26301F",
                muted: "#6E7A62",
                price: "#566C2D",
              }}
              pricePrimary={majiayouStartingPriceU?.toFixed(2) ?? "--"}
              priceSuffix={majiayouSkus.length > 1 ? "起" : undefined}
              priceSecondary={majiayouMinPrice === null ? undefined : `≈ ¥${majiayouMinPrice.toFixed(2)} / 箱`}
              topAside={<FruitSalesLabel compact sales={fruitSales?.["guangfeng-majiayou"]} initialSoldPieces={MAJIAYOU_INITIAL_SOLD_PIECES} />}
              ctaLabel={majiayouOffShelf ? undefined : "购买"}
              activityProductKey="guangfeng-majiayou"
              favoriteProductUrl="/p/proj_hzxm2t/limited/guangfeng-majiayou"
              showActivityBadge
              overlay={canPreviewInactive && majiayouOffShelf ? <LimitedOffShelfGradient grayscaleSide="right" /> : undefined}
            />
          </Link>
          )}

          {showMixiangcheng && (
          <Link
            data-product-key="guangxi-mixiangcheng"
            href="/p/proj_hzxm2t/limited/guangxi-mixiangcheng"
            className="block active:scale-[0.99]"
          >
            <MibanStandardProductCard
              title={mixiangcheng?.card.title ?? "广西蜜香橙"}
              subtitle="广西产地直发 · 纯甜无酸 · 每箱10斤以上"
              badge="产地鲜果"
              image={MIXIANGCHENG_IMAGE}
              imageAlt="广西蜜香橙"
              imageFit="cover"
              priority
              theme={{
                background: "#FFF6E8",
                border: "#F7DFB5",
                accent: "#F5A00F",
                title: "#3A2415",
                muted: "#8A6A45",
                price: "#C9770A",
              }}
              pricePrimary={mixiangchengPriceU}
              priceUnit="USDT"
              priceSuffix={mixiangchengSkus.length > 1 ? "起" : undefined}
              priceSecondary={mixiangchengSecondary}
              topAside={<FruitSalesLabel compact sales={fruitSales?.["guangxi-mixiangcheng"]} />}
              ctaLabel={mixiangchengOffShelf ? undefined : "购买"}
              activityProductKey="guangxi-mixiangcheng"
              favoriteProductUrl="/p/proj_hzxm2t/limited/guangxi-mixiangcheng"
              showActivityBadge
              overlay={canPreviewInactive && mixiangchengOffShelf ? <LimitedOffShelfGradient grayscaleSide="right" /> : undefined}
            />
          </Link>
          )}

          {/* 旧梨规格来自独立getSpecs接口，没有限定商品SKU运营模型。 */}
          {categoryVisible && (
          <Link
            data-product-key="tiangui-pear"
            href="/p/proj_hzxm2t/pear/tiangui"
            className="block active:scale-[0.99]"
          >
            <MibanStandardProductCard
              title="天桂梨"
              subtitle="江西广丰 · 地理标志产品 · 夏日第一口清甜"
              badge={pearExpired ? "本季已结束" : "夏日限定"}
              image={TIANGUI_PEAR_IMAGE}
              imageAlt="天桂梨"
              priority
              theme={{
                background: "#F6F2E9",
                border: "#EAE5D6",
                accent: "#9B8552",
                title: "#2E3C30",
                muted: "#918B7E",
                price: "#D68B24",
              }}
              pricePrimary={pearExpired ? "—" : cnyToU(pearMinPrice, usdtCnyRate).toFixed(2)}
              priceUnit={pearExpired ? "" : "USDT"}
              priceSuffix={pearExpired ? undefined : "起"}
              priceSecondary={pearExpired ? "本季已结束" : `≈ ¥${pearMinPrice.toFixed(2)} / 箱 起`}
              topAside={<FruitSalesLabel compact sales={fruitSales?.["tiangui-pear"]} />}
              ctaLabel={categoryOffShelf || pearExpired ? undefined : "购买"}
              activityProductKey="tiangui-pear"
              favoriteProductUrl="/p/proj_hzxm2t/pear/tiangui"
              showActivityBadge
              overlay={categoryOffShelf ? <LimitedOffShelfGradient grayscaleSide="right" /> : undefined}
            />
          </Link>
          )}
        </div>
      </section>
    </div>
  );
}
