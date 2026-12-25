import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, ArrowRight, Minus, Plus } from "lucide-react";
import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { cnyToU, useMibanUsdtCnyRate } from "./useMibanUsdtCnyRate";
import { LimitedCartButton, useLimitedProductCart } from "./LimitedProductCart";
import { MibanProductActivityBadge } from "./MibanEthActivityBadge";
import { MibanImage } from "./MibanImage";
import { mtrpc } from "./mibanTrpc";
import { LimitedOffShelfBadge, useMibanLimitedCollections } from "./useMibanLimitedCollections";
import { MibanFavoriteButton } from "./MibanFavoriteButton";
import { MibanProductBasicsInfo } from "./MibanProductBasicsInfo";
import MibanShareButton from "./MibanShare";

export const MIXIANGCHENG_PRODUCT_KEY = "guangxi-mixiangcheng";
export const MIXIANGCHENG_SKU_ID = "mixiangcheng-standard-10";
export const MIXIANGCHENG_DETAIL_PATH = "/p/proj_hzxm2t/limited/guangxi-mixiangcheng";
export const MIXIANGCHENG_LIST_PATH = "/p/proj_hzxm2t/limited/fruits";

const COS = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guangxi-mixiangcheng/v2";
export const mixiangchengDetailAssets = {
  hero: `${COS}/mixiangchengHero-13663a3efacb.webp`,
  posters: [
    `${COS}/poster1Taste-f53c8c418054.webp`,
    `${COS}/poster2Variety-21801faa8693.webp`,
    `${COS}/poster3Origin-705d181455fc.webp`,
    `${COS}/poster4Picking-0ef547eee94d.webp`,
    `${COS}/poster5Juice-5d4d7cbf9352.webp`,
    `${COS}/poster6Shipping-1afe71384dc8.webp`,
  ],
} as const;
const POSTER_DESCRIPTIONS = [
  "蜜香橙当季鲜果主视觉",
  "品种特点 · 含酸0.1%，糖度14~16度",
  "广西桂林产地介绍 · 11月底—次年2月成熟",
  "人工挑果采摘场景示意",
  "鲜榨橙汁与日常吃法示意",
  "产地直发与发货说明",
];
const POSTER_WIDTH = 1120;
const POSTER_HEIGHT = 1680;

function MixiangchengPurchaseActions({ priceCny, unitLabel, netContentText, skuName, image }: { priceCny: number; unitLabel: string; netContentText: string; skuName: string; image: string }) {
  const usdtCnyRate = useMibanUsdtCnyRate();
  const { addItem } = useLimitedProductCart();
  const catalog = useMibanProductCatalog();
  const [quantity, setQuantity] = useState(1);
  const maxQuantity = catalog.getProduct(MIXIANGCHENG_PRODUCT_KEY)?.skus.find(sku => sku.id === MIXIANGCHENG_SKU_ID)?.maxPurchaseQty ?? 10;
  useEffect(() => setQuantity(value => Math.min(value, maxQuantity)), [maxQuantity]);
  const canAddToCart = catalog.ready;
  const canCheckout = catalog.paymentReady ?? catalog.ready;
  const totalCny = priceCny * quantity;
  const checkoutPath = `${MIXIANGCHENG_DETAIL_PATH}/buy?sku=${encodeURIComponent(MIXIANGCHENG_SKU_ID)}&quantity=${quantity}`;
  const addToCart = () => {
    if (!canAddToCart) return false;
    return addItem({
      checkoutGroupKey: "seasonal-fruits",
      groupLabel: "四季水果精选",
      productKey: MIXIANGCHENG_PRODUCT_KEY,
      productName: "广西蜜香橙",
      skuId: MIXIANGCHENG_SKU_ID,
      skuName,
      image,
      unitLabel,
      netContentText,
      priceCny,
      maxPurchaseQty: maxQuantity,
      quantity,
      accent: "#8d292c",
    });
  };
  return (
    <div className="mt-5" data-testid="mixiangcheng-purchase-actions">
      <section className="rounded-xl border border-[#e5e0d5] bg-white p-4" aria-label="规格与数量">
        <p className="text-[13px] font-medium text-[#343a31]">购买数量</p>
        <div className="mt-2 flex items-center justify-between gap-3" data-testid="mixiangcheng-quantity-row">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium leading-5 text-[#343a31]">1份 = 1{unitLabel} · {skuName}</p>
            <p className="mt-0.5 break-words text-[11px] leading-[18px] text-[#676b60]">{netContentText}</p>
          </div>
          <div className="flex shrink-0 items-center overflow-hidden rounded-xl border border-[#8d292c]/25 bg-[#f7f4ee]" role="group" aria-label="购买份数" data-testid="mixiangcheng-quantity-stepper">
            <button type="button" aria-label="减少数量" disabled={quantity <= 1} onClick={() => setQuantity(count => Math.max(1, count - 1))} className="flex h-14 w-12 items-center justify-center text-[#8d292c] transition-colors hover:bg-[#8d292c]/5 active:bg-[#8d292c]/10 disabled:text-[#ccc]">
              <Minus className="h-[22px] w-[22px]" aria-hidden="true" />
            </button>
            <span className="min-w-11 text-center text-[24px] font-semibold tabular-nums text-[#343a31]" aria-live="polite" aria-atomic="true" data-testid="mixiangcheng-quantity-value">{quantity}</span>
            <button type="button" aria-label="增加数量" disabled={quantity >= maxQuantity} onClick={() => setQuantity(count => Math.min(maxQuantity, count + 1))} className="flex h-14 w-12 items-center justify-center text-[#8d292c] transition-colors hover:bg-[#8d292c]/5 active:bg-[#8d292c]/10 disabled:text-[#ccc]">
              <Plus className="h-[22px] w-[22px]" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3 border-t border-[#e5e0d5] pt-3">
          <p className="text-[11px] leading-5 text-[#676b60]">本次合计 · 全国包邮（偏远地区除外）</p>
          <div className="min-w-0 text-right tabular-nums text-[#8d292c]">
            <p className="break-words text-[19px] font-medium">{cnyToU(totalCny, usdtCnyRate).toFixed(2)} <span className="text-[10px]">USDT</span></p>
            <p className="mt-1 text-[11px] text-[#777b70]">≈ ¥{totalCny.toFixed(2)}</p>
          </div>
        </div>
      </section>
      <div className="mt-3 flex items-center gap-2">
        <LimitedCartButton compact accent="#8d292c" />
        <button type="button" onClick={addToCart} disabled={!canAddToCart} className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#8d292c] px-2 text-[12px] font-medium text-[#8d292c]" data-testid="mixiangcheng-add-to-cart">加入购物车</button>
        <Link href={checkoutPath} aria-disabled={!canCheckout} onClick={event => { if (!canCheckout) event.preventDefault(); }} className="flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-lg bg-[#8d292c] px-2 text-[12px] font-medium text-white" data-testid="mixiangcheng-buy-now">立即购买</Link>
      </div>
      {(!canAddToCart || !canCheckout) && <p role="status" className="mt-2 text-[11px] text-[#676b60]">{catalog.statusMessage}</p>}
    </div>
  );
}

export default function MixiangchengDetail() {
  const [, navigate] = useLocation();
  const usdtCnyRate = useMibanUsdtCnyRate();
  const catalog = useMibanProductCatalog();
  const product = catalog.getProduct(MIXIANGCHENG_PRODUCT_KEY);
  const sku = product?.skus.find(candidate => candidate.id === MIXIANGCHENG_SKU_ID);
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
  const availabilityReady = availabilityQuery.data !== undefined && !availabilityQuery.isError && availabilityQuery.isFetchedAfterMount !== false;
  const runtime = availabilityQuery.data?.find((row: { productKey: string; skuId: string }) => row.productKey === MIXIANGCHENG_PRODUCT_KEY && row.skuId === MIXIANGCHENG_SKU_ID) as { isOffShelf?: boolean; isOnSale?: boolean } | undefined;
  const isOffShelf = categoryOffShelf || (product !== undefined && product.status !== "on_sale") || sku?.active === false || (runtime !== undefined && runtime.isOffShelf !== false);
  const canPurchase = catalog.ready && availabilityReady && activeSlugs.has("fruits") && !isOffShelf && runtime?.isOnSale === true && !(import.meta.env.DEV && sku?.productBasics?.isNew);
  const back = () => (window.history.length > 1 ? window.history.back() : navigate(MIXIANGCHENG_LIST_PATH));

  if (!product || !sku) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-[480px] bg-[#f7f4ee] px-5 py-12 text-center text-[#343a31]">
        <p className="text-[13px] text-[#676b60]">{catalog.ready ? "商品暂不可用" : "商品加载中…"}</p>
        <Link href={MIXIANGCHENG_LIST_PATH} className="mt-6 inline-flex min-h-11 items-center text-[13px] text-[#8d292c]">返回四季水果精选</Link>
      </main>
    );
  }

  const priceU = cnyToU(sku.priceCny, usdtCnyRate);
  const unavailable = !categoryVisible || !availabilityReady || (!canPreviewInactive && isOffShelf);
  const faqs = [
    { question: "蜜香橙和普通橙子有什么不同？", answer: "广西蜜香橙即埃及糖橙，主产区在广西桂林荔浦、兴安、灵川，另有柳州鹿寨蜜橙（桂橙一号）。含酸极低（仅约0.1%），入口纯甜几乎不带酸味，剥开果皮有明显蜂蜜香气，因此叫蜜香橙。" },
    { question: "每一批都很甜吗？", answer: "蜜香橙成熟后纯甜无酸，不做酸甜口。糖度普遍在14~16度，冷冬年份的好果能冲到18度；天然鲜果受批次、成熟度和天气影响，糖度会略有差异。" },
    { question: "每箱有多少？多少钱？", answer: `每箱10斤以上，不标注固定个数，单果重量存在自然差异。参考价 ${priceU.toFixed(2)} USDT /箱（≈ ¥${sku.priceCny.toFixed(2)}），按实时汇率折算。` },
    { question: "怎么发货？哪些地区不包邮？", answer: "产地广西直发，全国包邮；新疆、内蒙古、西藏、青海、宁夏、甘肃、海南等偏远地区暂不支持包邮，下单前请确认收货地址。" },
    { question: "什么时候是旺季？", answer: "蜜香橙11月底至次年2月成熟上市，现在是当季旺季。果皮偶尔有轻微斑点或颜色深浅不一，属于自然生长痕迹，不影响食用。" },
    { question: "怎么保存和食用？", answer: "收到后常温通风处存放即可，冷藏口感更清爽。可直接剥皮或切开食用，也适合鲜榨橙汁。如有坏果，请在米伴订单页提交售后申请。" },
  ];

  return (
    <main className="mx-auto min-h-screen w-full max-w-[480px] bg-[#f7f4ee] pb-10 text-[#343a31]" data-testid="mixiangcheng-detail">
      <header className="grid min-h-14 grid-cols-[64px_minmax(0,1fr)_64px] items-center border-b border-[#e5e0d5] px-4">
        <button type="button" onClick={back} aria-label="返回四季水果精选" className="inline-flex min-h-11 items-center gap-1 text-[12px] text-[#8d292c]">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          返回
        </button>
        <p className="min-w-0 text-center text-[16px] font-medium tracking-[0.06em]">四季水果精选</p>
        <span aria-hidden="true" />
      </header>
      <div className="relative">

      <MibanShareButton title="广西蜜香橙" accent="#8d292c" />
        <MibanFavoriteButton
          productKey={MIXIANGCHENG_PRODUCT_KEY}
          productName="广西蜜香橙"
          productImage={mixiangchengDetailAssets.hero}
          productUrl={MIXIANGCHENG_DETAIL_PATH}
          size={18}
          className="absolute right-3 top-3 z-40 h-9 w-9"
        />
        <div className="aspect-square w-full bg-[#ece8dc]">
          <MibanImage src={mixiangchengDetailAssets.hero} alt="广西蜜香橙当季鲜果" width={1024} height={1024} variant="hero" priority className="block h-full w-full object-cover" data-testid="mixiangcheng-detail-main-image" />
        </div>
        <MibanProductActivityBadge productKey={MIXIANGCHENG_PRODUCT_KEY} skuId={sku.id} imageUrl={mixiangchengDetailAssets.hero} size={104} reservedCorners={["top-right"]} />
      </div>
      <section aria-label="商品信息摘要" className="px-5 pb-6 pt-5">
        <p className="text-[11px] tracking-[0.12em] text-[#8d292c]">四季水果 / 当季鲜橙</p>
        <h1 className="mt-2 text-[24px] font-medium leading-9">广西蜜香橙</h1>
        <p className="mt-2 text-[13px] leading-6 text-[#676b60]">每箱10斤以上 · 广西产地直发 · 全国包邮（偏远地区除外）</p>
        <p className="mt-2 text-[11px] leading-5 text-[#376443]">纯甜无酸 · 含酸约0.1% · 糖度14~16度</p>
        <p className="mt-3 flex flex-wrap items-baseline gap-x-1 tabular-nums text-[#8d292c]" data-testid="mixiangcheng-detail-price-u">
          <span className="text-[28px] font-medium">{priceU.toFixed(2)}</span>
          <span className="text-[12px]">USDT /{sku.unitLabel}</span>
        </p>
        <p className="mt-1 text-[11px] text-[#777b70]">≈ ¥{sku.priceCny.toFixed(2)}</p>
        <p className="mt-1 text-[11px] text-[#676b60]">人民币为参考零售价 · USDT参考价按实时汇率折算</p>
        {canPreviewInactive && isOffShelf && !categoryOffShelf && <LimitedOffShelfBadge className="mt-3" />}
        {unavailable ? (
          <p className="mt-5 text-[12px] text-[#777b70]">{availabilityReady ? "仅供查看，不可购买或加购" : "商品加载中…"}</p>
        ) : canPurchase ? (
          <MixiangchengPurchaseActions priceCny={sku.priceCny} unitLabel={sku.unitLabel} netContentText={sku.netContentText} skuName={sku.name} image={sku.image ?? product.detail.productImage} />
        ) : (
          <p className="mt-5 text-[12px] text-[#777b70]">暂不可购买或加购</p>
        )}
        <p className="mt-3 text-[11px] leading-6 text-[#777b70]">图片为设计展示，果形、色泽与口感以当季收到的鲜果为准。</p>
      </section>
      <nav aria-label="详情章节" className="grid grid-cols-4 border-y border-[#e5e0d5] px-2">
        {[["product-story", "品种故事"], ["specification-info", "规格信息"], ["cooking-storage", "食用保存"], ["frequently-asked-questions", "常见问题"]].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="flex min-h-12 min-w-0 items-center justify-center text-center text-[12px] text-[#8d292c]">{label}</a>
        ))}
      </nav>

      {/* 竖版海报按原始比例首尾相接：宽度100%、高度自动，禁止裁切或拉伸。 */}
      <section aria-label="产品故事海报" data-testid="mixiangcheng-poster-stack" style={{ margin: 0, padding: 0, border: 0, lineHeight: 0 }}>
        {mixiangchengDetailAssets.posters.map((src, index) => (
          <MibanImage
            key={src}
            src={src}
            alt={POSTER_DESCRIPTIONS[index]}
            width={POSTER_WIDTH}
            height={POSTER_HEIGHT}
            variant="poster"
            loading="lazy"
            decoding="async"
            style={{ display: "block", width: "100%", height: "auto", margin: 0, padding: 0, border: 0 }}
          />
        ))}
      </section>

      <div className="px-5">
        <section id="product-story" className="scroll-mt-16 border-b border-[#e5e0d5] py-8">
          <p className="text-[10px] tracking-[0.16em] text-[#8d292c]">01 / 关于这颗橙子</p>
          <h2 className="mt-2 text-[20px] font-medium">品种故事</h2>
          <p className="mt-4 text-[13px] leading-7 text-[#676b60]">广西蜜香橙即埃及糖橙，别名埃及糖橙、蜜糖橙。主产区在广西桂林荔浦、兴安、灵川，另有柳州鹿寨蜜橙（桂橙一号），属地理标志蜜香橙品类。含酸极低，成熟后纯甜几乎无酸，自带蜜香。</p>
          <p className="mt-3 text-[13px] leading-7 text-[#676b60]">果肉细嫩、汁水足、化渣，剥开果皮有明显蜂蜜香气，这也是“蜜香橙”名字的由来。我们坚持成熟一批摘一批、人工逐个挑果，装箱前再挑一遍，只把挑过的果子装车发出。</p>
        </section>
        <section id="specification-info" className="scroll-mt-16 border-b border-[#e5e0d5] py-8">
          <p className="text-[10px] tracking-[0.16em] text-[#8d292c]">02 / 如实记录</p>
          <h2 className="mt-2 text-[20px] font-medium">规格信息</h2>
          <dl className="mt-5 space-y-4 text-[12px] leading-6">
            {[
              ["商品名称", "广西蜜香橙（埃及糖橙）"],
              ["规格", sku.name],
              ["净含量", sku.netContentText],
              ["参考价", `${priceU.toFixed(2)} USDT /${sku.unitLabel}`],
              ["产地", "广西"],
              ["发货地", "广西 · 产地直发"],
              ["上市期", "11月底 — 次年2月"],
              ["口感", "纯甜无酸 · 含酸约0.1% · 糖度14~16度（好果可达18度）"],
              ["食用方式", "鲜食 · 鲜榨橙汁"],
              ["发货", "产地直发，全国包邮；新疆、内蒙古、西藏、青海、宁夏、甘肃、海南等偏远地区除外"],
              ["售后", "如有坏果或订单问题，请在米伴订单页提交售后申请"],
            ].map(([label, value]) => (
              <div key={label} className="grid grid-cols-[92px_minmax(0,1fr)] gap-3">
                <dt className="text-[#676b60]">{label}</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <MibanProductBasicsInfo product={product} omitKeys={["origin", "dispatchLocation", "standard", "shelfLife"]} className="mt-4 space-y-4 text-[12px] leading-6" labelClassName="text-[#676b60]" />
        </section>
        <section id="cooking-storage" className="scroll-mt-16 border-b border-[#e5e0d5] py-8">
          <p className="text-[10px] tracking-[0.16em] text-[#8d292c]">03 / 好好吃橙</p>
          <h2 className="mt-2 text-[20px] font-medium">食用保存</h2>
          <h3 className="mt-5 text-[14px] font-medium">直接吃</h3>
          <p className="mt-2 text-[13px] leading-7 text-[#676b60]">剥皮或切开即可食用，纯甜不带酸味，饭后、下午茶都合适。吃前用清水冲洗果皮外表。</p>
          <h3 className="mt-5 text-[14px] font-medium">鲜榨橙汁</h3>
          <p className="mt-2 text-[13px] leading-7 text-[#676b60]">蜜香橙含酸极低，不用加糖也顺口。对半切开压榨，冷藏后口感更清爽，建议现榨现喝。</p>
          <h3 className="mt-5 text-[14px] font-medium">保存</h3>
          <p className="mt-2 text-[13px] leading-7 text-[#676b60]">常温放置于通风阴凉处即可，天热或想更清爽可冷藏保存。建议收到后尽快食用，天然鲜果请勿久放。</p>
        </section>
        <section id="frequently-asked-questions" className="py-8">
          <p className="text-[10px] tracking-[0.16em] text-[#8d292c]">04 / 先了解，再选择</p>
          <h2 className="mt-2 text-[20px] font-medium">常见问题</h2>
          <div className="mt-4 divide-y divide-[#e5e0d5]">
            {faqs.map(faq => (
              <details key={faq.question} className="group py-1">
                <summary className="cursor-pointer py-4 text-[13px] font-medium leading-6">{faq.question}</summary>
                <p className="pb-4 text-[12px] leading-7 text-[#676b60]">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
        <footer className="border-t border-[#e5e0d5] pt-5 text-[11px] leading-6 text-[#777b70]">
          <p>商品资料依据广西产地与品种公开资料整理，规格、重量及外观以实际到货鲜果为准。场景图片为AI设计展示示意。</p>
          <Link href={MIXIANGCHENG_LIST_PATH} className="mt-4 inline-flex min-h-11 items-center gap-1 text-[12px] text-[#8d292c]">
            返回四季水果精选
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </footer>
      </div>
    </main>
  );
}
