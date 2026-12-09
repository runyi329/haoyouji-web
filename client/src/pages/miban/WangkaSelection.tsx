import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Info,
  Minus,
  PawPrint,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { CHONGBAN_SERVICES_PATH } from "@/lib/chongban-navigation";
import { WANGKA_ASSETS } from "@shared/wangka-selection-assets";
import {
  WANGKA_CONTENT,
  WANGKA_PRODUCT_ORDER,
  type WangkaContent,
} from "@shared/wangka-selection-content";
import { cnyToU } from "./useMibanUsdtCnyRate";
import { getMibanLimitedProduct } from "@shared/miban-limited-products";
import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { useMibanLimitedCollections } from "./useMibanLimitedCollections";
import { LimitedCartButton, useLimitedProductCart } from "./LimitedProductCart";
import { mtrpc } from "./mibanTrpc";
import { MibanWalletAvatarGroup } from "./NavBar";
import { MibanProductActivityBadge } from "./MibanEthActivityBadge";
import { MibanStandardProductCard } from "./MibanStandardProductCard";
import "./WangkaSelection.css";

const SELECTION_PATH = "/p/proj_hzxm2t/limited";
const WANGKA_PATH = `${SELECTION_PATH}/wangka`;

function useWangkaAdminPreview() {
  if (
    !import.meta.env.DEV ||
    typeof window === "undefined" ||
    !window.location
  ) {
    return false;
  }
  return new URLSearchParams(window.location.search).get("preview") === "1";
}

function useWangkaPage(title: string) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    return () => {
      document.title = previousTitle;
    };
  }, [title]);
}

function useWangkaRate() {
  const prices = trpc.getCryptoPrices.useQuery(undefined, {
    staleTime: 25_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const rate = Number(prices.data?.usdtCnyRate);
  const fx = prices.data?.usdtCnyFx;
  const validRate = !prices.isError && Number.isFinite(rate) && rate > 0 && fx?.stale === false;

  return {
    rate: validRate ? rate : null,
    formatU: (amount: number | null) =>
      amount !== null && validRate
        ? `≈${cnyToU(amount, rate).toFixed(2)} U`
        : prices.isLoading
          ? "U折算查询中"
          : "U折算暂不可用",
    quoteTitle:
      validRate && fx
        ? `按平台实时汇率折算，1 U = ¥${rate}；报价时间：${new Date(fx.asOf).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}`
        : "人民币售价不变，U金额以实时汇率折算",
  };
}

function useWangkaProduct(productKey: string) {
  // Production's existing canonical catalog; checkout validates the same server SKU.
  const catalog = useMibanProductCatalog();
  // 展示可回退静态目录，避免公开目录刷新瞬间空白；购买授权仍要求目录已就绪。
  const catalogProduct = catalog.getProduct(productKey);
  const product = catalogProduct ?? getMibanLimitedProduct(productKey);
  const sku = product?.skus[0];
  const collections = useMibanLimitedCollections();
  const adminPreview = useWangkaAdminPreview();
  const availability = mtrpc.limitedProduct.publicAvailability.useQuery(
    { viewerUserId: collections.viewerUserId },
    {
      enabled: !adminPreview,
      staleTime: 0,
      refetchOnMount: "always",
      refetchOnWindowFocus: true,
      refetchInterval: 15_000,
    },
  );
  const { formatU, quoteTitle } = useWangkaRate();
  const runtime = availability.data?.find(
    (item: { productKey: string; skuId: string; stockQty: number; isOnSale: boolean }) =>
      item.productKey === productKey && item.skuId === sku?.id,
  ) ?? (adminPreview ? { stockQty: 1000, isOnSale: true } : undefined);
  const priceCny = catalog.hasCatalog && sku && Number.isFinite(sku.priceCny) && sku.priceCny > 0 ? sku.priceCny : null;
  const canBuy =
    catalog.ready &&
    catalogProduct !== undefined &&
    priceCny !== null &&
    product?.status === "on_sale" &&
    sku?.active === true &&
    (collections.activeSlugs.has("wangka") || adminPreview) &&
    (adminPreview ||
      (!availability.isError &&
        availability.isFetchedAfterMount !== false)) &&
    runtime?.isOnSale === true;
  const stockLimit = runtime && runtime.stockQty >= 0 ? runtime.stockQty : sku?.maxPurchaseQty ?? 1;
  const maxQuantity = Math.max(0, Math.min(sku?.maxPurchaseQty ?? 1, stockLimit));
  const status =
    adminPreview
      ? ""
      : !catalog.ready
        ? catalog.statusMessage
        : availability.isLoading || availability.isFetchedAfterMount === false
      ? "正在读取销售状态"
      : availability.isError
        ? "销售状态暂不可用，请稍后重试"
        : !canBuy || maxQuantity < 1
          ? "商品暂不可购买"
          : "";

  return {
    product,
    sku,
    priceCny,
    priceLoading: !catalog.hasCatalog && catalog.isLoading,
    canBuy: canBuy && maxQuantity > 0,
    maxQuantity,
    status,
    formatU,
    quoteTitle,
  };
}

function ProductTags({ tags }: { tags: string[] }) {
  return (
    <ul className="wangka-tags" aria-label="商品特点">
      {tags.map((tag, index) => (
        <li key={tag} className={index === 0 ? "wangka-tag wangka-tag-pink" : "wangka-tag"}>
          {tag}
        </li>
      ))}
    </ul>
  );
}

function OriginalPackageDialog({ original }: { original: WangkaContent["detail"]["original"] }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="wangka-original-button">
          <ImageIcon size={14} aria-hidden="true" />
          查看原装
        </button>
      </DialogTrigger>
      <DialogContent className="wangka-page wangka-original-dialog" showCloseButton={false}>
        <DialogTitle className="wangka-dialog-title">同款原装包装</DialogTitle>
        <DialogClose asChild>
          <button type="button" className="wangka-dialog-close" aria-label="关闭原装包装图片">
            <X size={20} aria-hidden="true" />
          </button>
        </DialogClose>
        <img src={original.image} alt={original.alt} className="wangka-original-image" />
        <DialogDescription className="wangka-dialog-description">{original.note}</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

function WangkaVideo({ video }: { video: NonNullable<WangkaContent["detail"]["video"]> }) {
  return (
    <section className="wangka-video" aria-label={video.title}>
      <div className="wangka-video-heading">
        <Film size={15} aria-hidden="true" />
        <span>{video.title}</span>
        <small>{video.duration}</small>
      </div>
      <video
        className="wangka-video-player"
        src={video.src}
        poster={video.poster}
        title={video.title}
        aria-label={`${video.title}，时长 ${video.duration}`}
        controls
        playsInline
        preload="metadata"
        controlsList="nodownload"
      >
        您的浏览器不支持视频播放。
      </video>
      <p className="wangka-video-caption">{video.caption}</p>
    </section>
  );
}

export function WangkaProductList() {
  useWangkaPage("旺咔宠物口粮精选 · 米瓣商城");
  const { rate } = useWangkaRate();
  const adminPreview = useWangkaAdminPreview();
  const catalog = useMibanProductCatalog();

  return (
    <div className="wangka-page wangka-list-page">
      <header className="wangka-topbar">
        <Link href={SELECTION_PATH} className="wangka-back-link" aria-label="返回米瓣精选商品">
          <ArrowLeft size={18} aria-hidden="true" />
          <span>米瓣精选</span>
        </Link>
        <span className="wangka-topbar-title">旺咔精选</span>
        <div className="wangka-topbar-account">
          <MibanWalletAvatarGroup compact />
        </div>
      </header>

      {adminPreview && (
        <p className="wangka-preview-note" role="status">
          管理员预览 · 不提交真实订单
        </p>
      )}

      <nav className="wangka-section-nav" aria-label="旺咔分类">
        <Link href={WANGKA_PATH} className="wangka-section-tab wangka-section-tab-active" aria-current="page">
          口粮精选
        </Link>
        <Link href={CHONGBAN_SERVICES_PATH} className="wangka-section-tab">
          宠伴服务
        </Link>
      </nav>

      <main className="wangka-list-content">
        <div className="wangka-brand-heading">
          <img src={WANGKA_ASSETS.brandLogo} alt="旺咔" className="wangka-brand-logo" />
          <div className="wangka-brand-copy">
            <h1>旺咔宠物口粮精选</h1>
            <p>甄选海外口粮</p>
          </div>
        </div>

        <Link
          href={`${WANGKA_PATH}-overview${adminPreview ? "?preview=1" : ""}`}
          className="wangka-overview-entry"
        >
          <span className="wangka-overview-entry-icon">
            <ImageIcon size={16} aria-hidden="true" />
          </span>
          <span className="wangka-overview-entry-copy">
            <strong>三批 42 款 · 整体预览</strong>
            <span>四张详情海报一次看全</span>
          </span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>

        <section className="wangka-category-section" aria-label="旺咔全部商品">
          <div className="wangka-product-list">
            {WANGKA_PRODUCT_ORDER.map(productKey => {
              const content = WANGKA_CONTENT[productKey];
              const product = catalog.getProduct(productKey) ?? getMibanLimitedProduct(productKey);
              const sku = product?.skus[0];
              if (!content || !product || !sku) return null;
              const priceReady = catalog.hasCatalog;
              const uPrice = priceReady && rate ? cnyToU(sku.priceCny, rate).toFixed(2) : "…";
              return (
                <Link
                  key={productKey}
                  href={`${SELECTION_PATH}/${productKey}${adminPreview ? "?preview=1" : ""}`}
                  className="wangka-product-card wangka-standard-card-link"
                  aria-label={`查看${product.card.title}详情`}
                >
                  <MibanStandardProductCard
                    title={product.card.title}
                    badge={content.card.eyebrow}
                    subtitle={`${content.card.tags.join(" · ")}｜${content.card.spec}`}
                    image={product.card.image || content.card.image}
                    imageAlt={content.card.imageAlt}
                    priority
                    theme={{
                      background: "#fbf2f4",
                      border: "#f1dfe4",
                      accent: "#b8324a",
                      title: "#2c2022",
                      muted: "#7d666b",
                    }}
                    pricePrimary={uPrice}
                    priceSecondary={priceReady ? `¥${sku.priceCny.toFixed(2)} / ${content.detail.unitLabel}` : "价格加载中"}
                    ctaLabel="查看"
                    activityProductKey={productKey}
                    activitySkuId={sku.id}
                    showActivityBadge
                    blendTestId="wangka-list-image-blend"
                  />
                </Link>
              );
            })}
          </div>
        </section>

        <p className="wangka-list-footnote">
          <PawPrint size={14} aria-hidden="true" />
          为相伴的每一天，认真选一餐。
        </p>
      </main>
    </div>
  );
}

export function WangkaBatchOverview() {
  useWangkaPage("旺咔整体预览 · 米瓣商城");
  const adminPreview = useWangkaAdminPreview();
  const catalog = useMibanProductCatalog();
  const items = WANGKA_PRODUCT_ORDER.flatMap(key => {
    const content = WANGKA_CONTENT[key];
    const product = catalog.getProduct(key) ?? getMibanLimitedProduct(key);
    const sku = product?.skus[0];
    return content && product && sku ? [{ key, content, product, sku }] : [];
  });
  const uniquePrices = Array.from(new Set(items.map(item => item.sku.priceCny))).sort((a, b) => a - b);
  const priceSummary = !catalog.hasCatalog
    ? "价格加载中"
    : uniquePrices.length === 0
      ? "价格以实时数据为准"
      : uniquePrices.length === 1
        ? `统一 ¥${uniquePrices[0].toFixed(2)} / 份`
        : `¥${uniquePrices[0].toFixed(2)}–¥${uniquePrices[uniquePrices.length - 1].toFixed(2)} / 份`;
  const detailHref = (key: string) =>
    `${SELECTION_PATH}/${key}${adminPreview ? "?preview=1" : ""}`;

  return (
    <div className="wangka-page wangka-overview-page">
      <header className="wangka-topbar">
        <Link href={WANGKA_PATH} className="wangka-back-link" aria-label="返回旺咔口粮精选">
          <ArrowLeft size={18} aria-hidden="true" />
          <span>旺咔精选</span>
        </Link>
        <span className="wangka-topbar-title">整体预览</span>
        <div className="wangka-topbar-account">
          <MibanWalletAvatarGroup compact />
        </div>
      </header>

      {adminPreview && (
        <p className="wangka-preview-note" role="status">
          管理员预览 · 不提交真实订单
        </p>
      )}

      <main className="wangka-overview-content">
        <div className="wangka-overview-intro">
          <p className="wangka-overview-eyebrow">WANGKA · BATCH 01–03</p>
          <h1>三批 42 款，整体看一遍</h1>
          <p>
            全部沿用第一款的原海报版式：奶油色文字带、照片与下方说明。{catalog.hasCatalog ? `${priceSummary}，` : ""}价格、库存与商品名称实时同步。
          </p>
        </div>

        <nav className="wangka-overview-index" aria-label="旺咔商品索引">
          {items.map(({ key, product }, index) => (
            <a key={key} href={`#${key}`}>
              {String(index + 1).padStart(2, "0")} {product.detail.title}
            </a>
          ))}
        </nav>

        {items.map(({ key, content, product, sku }, index) => (
          <section key={key} id={key} className="wangka-overview-item" aria-labelledby={`${key}-title`}>
            <div className="wangka-overview-head">
              <img
                src={product.card.image || content.card.image}
                alt={product.card.title}
                className="wangka-overview-thumb"
                width={64}
                height={64}
                loading="lazy"
              />
              <div className="wangka-overview-copy">
                <p className="wangka-overview-brand">
                  {String(index + 1).padStart(2, "0")} · {content.detail.brand}
                  {content.detail.brandAccent && ` ${content.detail.brandAccent}`}
                </p>
                <h2 id={`${key}-title`}>{product.detail.title}</h2>
                <p className="wangka-overview-meta">
                  {content.detail.tags.join(" · ")} · {content.detail.specs.join(" / ")}
                </p>
                <p className="wangka-overview-price">
                  ¥{sku.priceCny.toFixed(2)}
                  <span> / {content.detail.unitLabel}</span>
                </p>
              </div>
              <Link href={detailHref(key)} className="wangka-overview-link">
                完整详情
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            </div>

            <div className="wangka-overview-posters">
              {content.detail.posters.map((poster, posterIndex) => (
                <figure key={poster.src}>
                  <img
                    src={poster.src}
                    alt={poster.alt}
                    width={1440}
                    height={1920}
                    loading="lazy"
                    decoding="async"
                  />
                  <figcaption>{String(posterIndex + 1).padStart(2, "0")}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        ))}

        <p className="wangka-list-footnote">
          <PawPrint size={14} aria-hidden="true" />
          三批 42 款 · {priceSummary}
        </p>
      </main>
    </div>
  );
}

export function WangkaProductDetail({
  productKey,
  params,
}: {
  productKey?: string;
  params?: { productKey?: string };
}) {
  const resolvedKey = productKey ?? params?.productKey ?? "";
  const content = WANGKA_CONTENT[resolvedKey];
  useWangkaPage(content?.detail.documentTitle ?? "旺咔精选");
  const adminPreview = useWangkaAdminPreview();
  const { product, sku, priceCny, priceLoading, formatU, quoteTitle, canBuy, maxQuantity, status } =
    useWangkaProduct(resolvedKey);
  const [, navigate] = useLocation();
  const { addItem } = useLimitedProductCart();
  const [quantity, setQuantity] = useState(1);
  useEffect(() => {
    setQuantity(count => Math.max(1, Math.min(count, Math.max(1, maxQuantity))));
  }, [maxQuantity]);
  const sourcesRef = useRef<HTMLDetailsElement>(null);
  const openSources = () => {
    if (!sourcesRef.current) return;
    sourcesRef.current.open = true;
    sourcesRef.current.scrollIntoView({ block: "start", behavior: "instant" });
    sourcesRef.current.querySelector("summary")?.focus({ preventScroll: true });
  };

  if (!content || !product || !sku) {
    return (
      <div className="wangka-page wangka-detail-page">
        <header className="wangka-topbar wangka-detail-topbar">
          <Link href={WANGKA_PATH} className="wangka-back-link" aria-label="返回旺咔口粮精选">
            <ArrowLeft size={18} aria-hidden="true" />
            <span>旺咔精选</span>
          </Link>
          <span className="wangka-topbar-title">商品详情</span>
          <div className="wangka-topbar-account">
            <MibanWalletAvatarGroup compact />
          </div>
        </header>
        <main className="wangka-missing-product">
          <PawPrint size={22} aria-hidden="true" />
          <p>没有找到这款商品。</p>
          <Link href={WANGKA_PATH}>返回旺咔口粮精选</Link>
        </main>
      </div>
    );
  }

  const detail = content.detail;
  const uLabel = formatU(priceCny);
  const totalCny = priceCny !== null ? priceCny * quantity : null;
  const checkoutPath = `${SELECTION_PATH}/${resolvedKey}/buy?sku=${encodeURIComponent(sku.id)}&quantity=${quantity}`;
  const accentStyle = detail.accent
    ? ({ "--wangka-pomegranate": detail.accent } as CSSProperties)
    : undefined;
  const buyNow = () => {
    if (!canBuy) {
      toast.info(status || "商品暂不可购买");
      return;
    }
    navigate(checkoutPath);
  };
  const addToCart = () => {
    if (!canBuy || !product || !sku) {
      toast.info(status || "商品暂不可购买");
      return;
    }
    addItem({
      checkoutGroupKey: product.checkoutGroupKey ?? product.key,
      groupLabel: "旺咔精选",
      productKey: product.key,
      productName: product.detail.title,
      skuId: sku.id,
      skuName: sku.name,
      image: sku.image ?? product.detail.productImage,
      unitLabel: sku.unitLabel,
      netContentText: sku.netContentText,
      priceCny: sku.priceCny,
      maxPurchaseQty: Math.min(sku.maxPurchaseQty, maxQuantity),
      quantity,
      accent: detail.accent ?? "#9d505b",
    });
  };

  return (
    <div className="wangka-page wangka-detail-page" style={accentStyle}>
      <header className="wangka-topbar wangka-detail-topbar">
        <Link href={WANGKA_PATH} className="wangka-back-link" aria-label="返回旺咔口粮精选">
          <ArrowLeft size={18} aria-hidden="true" />
          <span>旺咔精选</span>
        </Link>
        <span className="wangka-topbar-title">商品详情</span>
        <div className="wangka-topbar-account">
          <MibanWalletAvatarGroup compact />
        </div>
      </header>

      <main>
        {adminPreview && (
          <p className="wangka-preview-note" role="status">
            管理员预览 · 不提交真实订单
          </p>
        )}
        <div className="wangka-product-hero">
          <img
            src={detail.heroImage}
            alt={detail.heroAlt}
            className="wangka-hero-image"
            width={800}
            height={800}
            fetchPriority="high"
          />
          <OriginalPackageDialog original={detail.original} />
          <MibanProductActivityBadge
            productKey={product.key}
            skuId={sku.id}
            imageUrl={content.card.image}
            size={104}
            corner="top-right"
          />
        </div>

        <section className="wangka-purchase-section" aria-labelledby="wangka-product-title">
          <p className="wangka-product-brand">
            {detail.brand}
            {detail.brandAccent && <span>{detail.brandAccent}</span>}
          </p>
          <h1 id="wangka-product-title">{product.detail.title}</h1>
          <p className="wangka-product-edition">{detail.edition}</p>
          <ProductTags tags={detail.tags} />
          <div className="wangka-product-specs">
            {detail.specs.map(spec => (
              <span key={spec}>{spec}</span>
            ))}
          </div>
          <button
            type="button"
            className="wangka-inline-source"
            onClick={openSources}
            aria-label="查看商品资料来源"
          >
            <Info size={14} aria-hidden="true" />
            <span>查看资料来源</span>
          </button>
          <div className="wangka-purchase-row">
            <div className="wangka-price-copy">
              <p className="wangka-pending-price">
                {priceLoading
                  ? "价格加载中"
                  : priceCny !== null
                    ? `¥${priceCny.toFixed(2)} / ${detail.unitLabel}`
                    : "价格暂不可用"}
              </p>
              <p className="wangka-u-price" title={quoteTitle} aria-live="polite">
                {priceLoading ? "U折算查询中" : uLabel}
              </p>
              <span>
                单{detail.unitLabel}售价 · {detail.netContent.replace(`/${detail.unitLabel}`, "")}
              </span>
            </div>
            <button
              type="button"
              className="wangka-unavailable-button wangka-buy-button"
              disabled={!canBuy}
              onClick={buyNow}
              data-testid="wangka-buy-now"
            >
              {canBuy ? "立即购买" : "暂不可购买"}
            </button>
          </div>
          <div className="wangka-quantity-row">
            <div>
              <span>购买数量</span>
              <small>{detail.unitNetContent}</small>
            </div>
            <div className="wangka-quantity-stepper" role="group" aria-label={`购买${detail.unitLabel}数`}>
              <button
                type="button"
                aria-label={`减少${detail.unitLabel}数`}
                disabled={quantity <= 1 || !canBuy}
                onClick={() => setQuantity(count => Math.max(1, count - 1))}
              >
                <Minus size={19} aria-hidden="true" />
              </button>
              <span data-testid="wangka-quantity" aria-live="polite">
                {quantity}
              </span>
              <button
                type="button"
                aria-label={`增加${detail.unitLabel}数`}
                disabled={quantity >= maxQuantity || !canBuy}
                onClick={() => setQuantity(count => Math.min(maxQuantity, count + 1))}
              >
                <Plus size={19} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="wangka-cart-actions">
            <LimitedCartButton compact accent={detail.accent ?? "#9d505b"} />
            <button
              type="button"
              disabled={!canBuy}
              onClick={addToCart}
              className="wangka-add-cart"
              data-testid="wangka-add-to-cart"
            >
              加入购物车
            </button>
          </div>
          {status && (
            <p className="wangka-sale-status" role="status">
              {status}
            </p>
          )}
        </section>

        <div className="wangka-detail-divider">
          <span>产品详情</span>
        </div>

        <section className="wangka-poster-stream" aria-label="产品图文详情">
          {detail.posters.map((poster, posterIndex) => (
            <div key={poster.src}>
              <img
                src={poster.src}
                alt={poster.alt}
                className="wangka-detail-poster"
                loading="eager"
                decoding="async"
              />
              {posterIndex === 0 && detail.video && <WangkaVideo video={detail.video} />}
            </div>
          ))}
        </section>

        <div className="wangka-readable-details">
          <p className="wangka-scene-note">
            <Info size={14} aria-hidden="true" />
            <span>{detail.sceneNote}</span>
          </p>

          <section className="wangka-facts-section" aria-labelledby="wangka-profile-title">
            <div className="wangka-section-heading">
              <span className="wangka-section-index" aria-hidden="true">
                01
              </span>
              <h2 id="wangka-profile-title">商品档案</h2>
              <span className="wangka-section-english" aria-hidden="true">
                THE ESSENTIALS
              </span>
            </div>
            <dl className="wangka-product-profile">
              {detail.profile.map(row => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="wangka-facts-section" aria-labelledby="wangka-nutrition-title">
            <div className="wangka-section-heading">
              <span className="wangka-section-index" aria-hidden="true">
                02
              </span>
              <h2 id="wangka-nutrition-title">营养分析</h2>
              <span className="wangka-section-english" aria-hidden="true">
                NUTRITION
              </span>
            </div>
            <dl className="wangka-nutrition-grid">
              {detail.nutrition.map(item => (
                <div key={item.label} className="wangka-nutrition-item">
                  <dt>{item.label}</dt>
                  <dd>
                    {item.value}
                    <span>{item.unit}</span>
                  </dd>
                </div>
              ))}
              <div className="wangka-nutrition-item wangka-nutrition-energy">
                <dt>代谢能</dt>
                <dd>
                  {detail.energy.value}
                  <span>{detail.energy.unit}</span>
                </dd>
              </div>
            </dl>
            {detail.taurine && (
              <div className="wangka-taurine-note">
                <span>{detail.taurine.label}</span>
                <strong>{detail.taurine.value}</strong>
                <p>{detail.taurine.note}</p>
              </div>
            )}
            <p className="wangka-label-note">{detail.labelNote}</p>
          </section>

          <section className="wangka-facts-section wangka-accordion-section" aria-label="配方和喂食资料">
            <details className="wangka-disclosure" open>
              <summary>
                <span>配料组成</span>
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <div className="wangka-disclosure-content">
                {detail.ingredients.map((item, index) => (
                  <div key={`${item.text.slice(0, 12)}-${index}`}>
                    <p>{item.text}</p>
                    {item.note && <p className="wangka-small-note">{item.note}</p>}
                  </div>
                ))}
              </div>
            </details>

            <details className="wangka-disclosure" open>
              <summary>
                <span>每日喂食参考</span>
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <div className="wangka-disclosure-content">
                <p className="wangka-feeding-intro">{detail.feeding.intro}</p>
                {detail.feeding.table && (
                  <table
                    className={`wangka-feeding-table${
                      detail.feeding.table.headers.length === 2 ? " wangka-feeding-table-2" : ""
                    }`}
                  >
                    <caption className="wangka-sr-only">
                      成猫每日建议喂食量，体重单位千克，喂食量单位克每天
                    </caption>
                    <thead>
                      <tr>
                        {detail.feeding.table.headers.map(header => {
                          const headerMatch = header.match(/^(.*?)(kg|g\/日)$/);
                          const main = headerMatch?.[1] ?? header;
                          const unit = headerMatch?.[2];
                          return (
                            <th key={header} scope="col">
                              {main}
                              {unit && <span>{unit}</span>}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.feeding.table.rows.map(row => (
                        <tr key={row[0]}>
                          {row.map((cell, index) =>
                            index === 0 ? (
                              <th key={index} scope="row">
                                {cell}
                              </th>
                            ) : (
                              <td key={index}>{cell}</td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <ul className="wangka-feeding-notes">
                  {detail.feeding.notes.map(note => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            </details>
          </section>

          <details ref={sourcesRef} className="wangka-disclosure wangka-sources" id="wangka-sources">
            <summary>
              <span>
                <Info size={15} aria-hidden="true" />
                资料来源
              </span>
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <div className="wangka-disclosure-content">
              {detail.sources.map((source, index) => (
                <div key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="wangka-source-link"
                  >
                    <span>{source.label}</span>
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                  {source.note && <p className="wangka-small-note">{source.note}</p>}
                  {index < detail.sources.length - 1 && <div className="wangka-source-gap" />}
                </div>
              ))}
              <p className="wangka-source-final">{detail.sourceFinal}</p>
            </div>
          </details>

          <div className="wangka-detail-end">
            <PawPrint size={17} aria-hidden="true" />
            <p>{detail.endLine}</p>
            <Link href={WANGKA_PATH}>
              返回旺咔口粮精选
              <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </main>

      <footer className="wangka-bottom-bar" aria-label="商品购买状态">
        <Link href={WANGKA_PATH} className="wangka-bottom-back">
          <ArrowLeft size={17} aria-hidden="true" />
          <span>旺咔</span>
        </Link>
        <div className="wangka-bottom-price-copy">
          <span className="wangka-bottom-price">
            {totalCny !== null ? `¥${totalCny.toFixed(2)}` : "价格暂不可用"}
          </span>
          <p className="wangka-u-price" title={quoteTitle} aria-live="polite">
            {formatU(totalCny)}
          </p>
        </div>
        <button
          type="button"
          disabled={!canBuy}
          onClick={buyNow}
          className="wangka-bottom-disabled wangka-buy-button"
          data-testid="wangka-bottom-buy"
        >
          {canBuy ? `立即购买 · ${quantity}${detail.unitLabel}` : "暂不可购买"}
        </button>
      </footer>
    </div>
  );
}
