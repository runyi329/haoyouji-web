import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { MibanImage } from "./MibanImage";
import { Link } from "wouter";
import { ArrowLeft, ChevronRight, MapPin } from "lucide-react";
import { mtrpc } from "./mibanTrpc";
import { cnyToU, useMibanUsdtCnyRate } from "./useMibanUsdtCnyRate";
import { LimitedCartButton } from "./LimitedProductCart";
import { LimitedOffShelfBadge, LimitedOffShelfGradient, useMibanLimitedCollections } from "./useMibanLimitedCollections";
import { MibanProductActivityBadge } from "./MibanEthActivityBadge";

const PEAR_DEADLINE = new Date("2026-07-25T00:00:00+08:00").getTime();
const TIANGUI_PEAR_IMAGE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-pear/pear_main.webp";
const MAJIAYOU_IMAGE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guangfeng-majiayou/v1/majiayou-hero.webp";

// 用户设定的累计销量起点，仅用于前台展示，不回填订单或改变真实销量统计。
const MAJIAYOU_INITIAL_SOLD_PIECES = 32_000;

function FruitSalesLabel({
  sales,
  initialSoldPieces = 0,
}: {
  sales?: { soldPieces: number; estimated: boolean; unresolvedOrders: number };
  initialSoldPieces?: number;
}) {
  // 加载失败或未完成时不显示虚假的 0 销量。
  if (!sales) return null;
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
  const { data: pearSpecs } = mtrpc.pear.getSpecs.useQuery({
    productKey: "tiangui-pear",
  });
  const { data: fruitSales } = mtrpc.pear.fruitSales.useQuery(undefined, {
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const usdtCnyRate = useMibanUsdtCnyRate();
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
            className="relative isolate block overflow-hidden rounded-[20px] border border-[#DFE7CA] bg-white shadow-[0_6px_16px_rgba(73,91,38,0.09)] active:scale-[0.99]"
          >
            {canPreviewInactive && majiayouOffShelf && <LimitedOffShelfGradient grayscaleSide="left" />}
            <article className="grid min-h-[174px] grid-cols-[132px_minmax(0,1fr)] max-[360px]:grid-cols-[118px_minmax(0,1fr)]">
              <div className="relative overflow-hidden bg-[#EFF3E3]">
                <MibanImage variant="thumbnail" priority
                  src={MAJIAYOU_IMAGE}
                  alt="广丰马家柚"
                  className="h-full w-full object-cover object-center"
                />
                <span className="absolute left-0 top-3 rounded-r-full bg-[#647B35] px-2.5 py-1 text-[9px] font-bold text-white">
                  秋冬鲜果
                </span>
                <MibanProductActivityBadge
                  productKey="guangfeng-majiayou"
                  imageUrl={MAJIAYOU_IMAGE}
                  size={64}
                  reservedCorners={["top-left"]}
                />
              </div>

              <div className="flex min-w-0 flex-col justify-between px-3.5 py-3 max-[360px]:px-2.5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="shrink-0 text-[10px] font-bold text-[#647B35]">
                      产地鲜果
                    </span>
                    {canPreviewInactive && majiayouOffShelf && <LimitedOffShelfBadge />}
                    <FruitSalesLabel
                      sales={fruitSales?.["guangfeng-majiayou"]}
                      initialSoldPieces={MAJIAYOU_INITIAL_SOLD_PIECES}
                    />
                  </div>
                  <h3 className="mt-1 text-[17px] font-extrabold leading-5 text-[#2E3C30]">
                    {majiayou?.card.title ?? "广丰马家柚"}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[#718064]">
                    江西上饶广丰 · 厚皮玫红果肉 · 果实以当季实物为准
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#F2F4E8] px-2 py-0.5 text-[9px] font-medium text-[#647B35]">
                    <MapPin className="h-2.5 w-2.5" strokeWidth={2.3} />
                    江西上饶广丰
                  </span>
                </div>

                <div className="mt-3 flex items-end justify-between gap-2">
                  <div className="tabular-nums leading-none">
                    <div className="text-[20px] font-extrabold tracking-[-0.04em] text-[#C65A42]">
                      {majiayouStartingPriceU?.toFixed(2) ?? "--"}
                      <span className="ml-0.5 text-[9px] font-bold tracking-normal">
                        USDT
                      </span>
                      <span className="ml-0.5 text-[10px] font-medium text-[#A39C8C]">
                        起
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] font-medium text-[#A39C8C]">
                      ≈ ¥{majiayouMinPrice?.toFixed(2) ?? "--"}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#F2F4E8] px-2.5 py-1.5 text-[10px] font-bold text-[#52652B]">
                    查看详情
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.4} />
                  </span>
                </div>
              </div>
            </article>
          </Link>
          )}

          {/* 旧梨规格来自独立getSpecs接口，没有限定商品SKU运营模型。 */}
          {categoryVisible && (
          <Link
            data-product-key="tiangui-pear"
            href="/p/proj_hzxm2t/pear/tiangui"
            className="relative isolate block overflow-hidden rounded-[20px] border border-[#EAE5D6] bg-white shadow-[0_6px_16px_rgba(77,65,34,0.07)] active:scale-[0.99]"
          >
            {categoryOffShelf && <LimitedOffShelfGradient grayscaleSide="left" />}
            <article className="grid min-h-[168px] grid-cols-[132px_minmax(0,1fr)] max-[360px]:grid-cols-[118px_minmax(0,1fr)]">
              <div className="relative overflow-hidden bg-[#F2F0E9]">
                <MibanImage variant="thumbnail"
                  src={TIANGUI_PEAR_IMAGE}
                  alt="天桂梨"
                  className="h-full w-full object-cover object-center"
                />
                <span
                  className="absolute left-0 top-3 rounded-r-full px-2.5 py-1 text-[9px] font-bold text-white"
                  style={{ background: pearExpired ? "#A9A9A4" : "#D99A35" }}
                >
                  {pearExpired ? "本季已结束" : "夏日限定"}
                </span>
                <MibanProductActivityBadge
                  productKey="tiangui-pear"
                  imageUrl={TIANGUI_PEAR_IMAGE}
                  size={64}
                  reservedCorners={["top-left"]}
                />
              </div>

              <div className="flex min-w-0 flex-col justify-between px-3.5 py-3 max-[360px]:px-2.5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="shrink-0 text-[10px] font-bold text-[#9B8552]">
                      产地鲜果
                    </span>
                    {categoryOffShelf && <LimitedOffShelfBadge />}
                    <FruitSalesLabel sales={fruitSales?.["tiangui-pear"]} />
                  </div>
                  <h3 className="mt-1 text-[17px] font-extrabold leading-5 text-[#2E3C30]">
                    天桂梨
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[#918B7E]">
                    江西广丰 · 地理标志产品 · 夏日第一口清甜
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#F3F0E8] px-2 py-0.5 text-[9px] font-medium text-[#867650]">
                    <MapPin className="h-2.5 w-2.5" strokeWidth={2.3} />
                    江西广丰
                  </span>
                </div>

                <div className="mt-3 flex items-end justify-between gap-2">
                  <div className="tabular-nums leading-none">
                    {pearExpired ? (
                      <span className="text-[12px] font-bold text-[#A49F95]">
                        本季已结束
                      </span>
                    ) : (
                      <>
                        <span className="text-[11px] font-bold text-[#D68B24]">
                          ¥
                        </span>
                        <span className="ml-0.5 text-[22px] font-extrabold tracking-[-0.04em] text-[#D68B24]">
                          {pearMinPrice.toFixed(0)}
                        </span>
                        <span className="ml-0.5 text-[10px] text-[#A39C8C]">
                          起
                        </span>
                      </>
                    )}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#F3EFE2] px-2.5 py-1.5 text-[10px] font-bold text-[#806A38]">
                    查看详情
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.4} />
                  </span>
                </div>
              </div>
            </article>
          </Link>
          )}
        </div>
      </section>
    </div>
  );
}
