import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ExternalLink,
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
import { cnyToU } from "./useMibanUsdtCnyRate";
import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { useMibanLimitedCollections } from "./useMibanLimitedCollections";
import { LimitedCartButton, useLimitedProductCart } from "./LimitedProductCart";
import { mtrpc } from "./mibanTrpc";
import "./WangkaSelection.css";

const SELECTION_PATH = "/p/proj_hzxm2t/limited";
const WANGKA_PATH = `${SELECTION_PATH}/wangka`;
const PRODUCT_PATH = `${SELECTION_PATH}/wangka-granatapet-surf-turf`;
const PRODUCT_KEY = "wangka-granatapet-surf-turf";
const SKU_ID = "surf-turf-beef-seafood-200g";
const OFFICIAL_SOURCE =
  "https://www.granatapet.de/sommeredition-surf-n-turf-200-g-196673";
const ZOOPLUS_SOURCE =
  "https://www.zooplus.com/shop/cats/canned_cat_food_pouches/granatapet/1949335";

const nutrition = [
  { label: "蛋白质", value: "10.8", unit: "%" },
  { label: "脂肪", value: "8.5", unit: "%" },
  { label: "粗灰分", value: "2.4", unit: "%" },
  { label: "粗纤维", value: "0.4", unit: "%" },
  { label: "水分", value: "75", unit: "%" },
];

const feedingGuide = [
  { weight: "2–3", indoor: "105–140", active: "170–225" },
  { weight: "4–5", indoor: "175–200", active: "270–315" },
  { weight: "6–7", indoor: "225–250", active: "355–390" },
  { weight: "8–10", indoor: "275–320", active: "430–500" },
];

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

function useWangkaProduct() {
  const catalog = useMibanProductCatalog();
  const product = catalog.getProduct(PRODUCT_KEY);
  const sku = product?.skus.find(item => item.id === SKU_ID);
  const collections = useMibanLimitedCollections();
  const availability = mtrpc.limitedProduct.publicAvailability.useQuery(
    { viewerUserId: collections.viewerUserId },
    { staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true, refetchInterval: 15_000 },
  );
  const runtime = availability.data?.find((item: { productKey: string; skuId: string; stockQty: number; isOnSale: boolean }) => item.productKey === PRODUCT_KEY && item.skuId === SKU_ID);
  const prices = trpc.getCryptoPrices.useQuery(undefined, {
    staleTime: 25_000, refetchInterval: 30_000, refetchOnWindowFocus: true,
  });
  const rate = Number(prices.data?.usdtCnyRate);
  const fx = prices.data?.usdtCnyFx;
  const validRate = !prices.isError && Number.isFinite(rate) && rate > 0 && fx?.stale === false;
  const priceCny = sku && Number.isFinite(sku.priceCny) && sku.priceCny > 0 ? sku.priceCny : null;
  const canBuy = catalog.ready && priceCny !== null && product?.status === "on_sale" && sku?.active === true &&
    collections.activeSlugs.has("wangka") && !availability.isError &&
    availability.isFetchedAfterMount !== false && runtime?.isOnSale === true;
  const stockLimit = runtime && runtime.stockQty >= 0 ? runtime.stockQty : sku?.maxPurchaseQty ?? 1;
  const maxQuantity = Math.max(0, Math.min(sku?.maxPurchaseQty ?? 1, stockLimit));
  const status = !catalog.ready ? catalog.statusMessage
    : availability.isLoading || availability.isFetchedAfterMount === false ? "正在读取销售状态"
    : availability.isError ? "销售状态暂不可用，请稍后重试"
    : !canBuy || maxQuantity < 1 ? "商品暂不可购买" : "";

  return {
    product, sku, priceCny, canBuy: canBuy && maxQuantity > 0, maxQuantity, status,
    unitPriceLabel: priceCny !== null ? `¥${priceCny.toFixed(2)} / 罐` : "价格暂不可用",
    formatU: (amount: number | null) => amount !== null && validRate
      ? `≈${cnyToU(amount, rate).toFixed(2)} U`
      : prices.isLoading ? "U折算查询中" : "U折算暂不可用",
    quoteTitle: validRate && fx
      ? `按平台实时汇率折算，1 U = ¥${rate}；报价时间：${new Date(fx.asOf).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}`
      : "人民币售价不变，U金额以实时汇率折算",
  };
}

function ProductTags() {
  return (
    <ul className="wangka-tags" aria-label="商品特点">
      <li className="wangka-tag wangka-tag-pink">夏季限定</li>
      <li className="wangka-tag">德国制造</li>
      <li className="wangka-tag">成猫</li>
    </ul>
  );
}

function OriginalPackageDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="wangka-original-button">
          <ImageIcon size={14} aria-hidden="true" />
          查看原装
        </button>
      </DialogTrigger>
      <DialogContent
        className="wangka-page wangka-original-dialog"
        showCloseButton={false}
      >
        <DialogTitle className="wangka-dialog-title">同款原装包装</DialogTitle>
        <DialogClose asChild>
          <button
            type="button"
            className="wangka-dialog-close"
            aria-label="关闭原装包装图片"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </DialogClose>
        <img
          src={WANGKA_ASSETS.official}
          alt="GranataPet Summer Edition Surf'n'Turf 牛肉与海鲜200g原装罐，粉蓝海洋主题包装"
          className="wangka-original-image"
        />
        <DialogDescription className="wangka-dialog-description">
          官网同款包装图，与实物的 Surf'n'Turf
          牛肉与海鲜款对应。配方与营养请以收到的实物标签为准。
        </DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

export function WangkaProductList() {
  useWangkaPage("旺咔宠物口粮精选 · 米瓣商城");
  const { priceCny, unitPriceLabel, formatU, quoteTitle } = useWangkaProduct();
  const uLabel = formatU(priceCny);

  return (
    <div className="wangka-page wangka-list-page">
      <header className="wangka-topbar">
        <Link
          href={SELECTION_PATH}
          className="wangka-back-link"
          aria-label="返回米瓣精选商品"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>米瓣精选</span>
        </Link>
        <span className="wangka-topbar-title">旺咔精选</span>
        <span className="wangka-topbar-spacer" aria-hidden="true" />
      </header>

      <nav className="wangka-section-nav" aria-label="旺咔分类">
        <Link
          href={WANGKA_PATH}
          className="wangka-section-tab wangka-section-tab-active"
          aria-current="page"
        >
          口粮精选
        </Link>
        <Link
          href={CHONGBAN_SERVICES_PATH}
          className="wangka-section-tab"
        >
          宠伴服务
        </Link>
      </nav>

      <main className="wangka-list-content">
        <div className="wangka-brand-heading">
          <img
            src={WANGKA_ASSETS.brandLogo}
            alt="旺咔"
            className="wangka-brand-logo"
          />
          <div className="wangka-brand-copy">
            <h1>旺咔宠物口粮精选</h1>
            <p>甄选海外口粮</p>
          </div>
        </div>

        <Link
          href={PRODUCT_PATH}
          className="wangka-product-card"
          aria-label="查看GranataPet牛肉海鲜主食罐详情"
        >
          <div className="wangka-card-image-wrap">
            <img
              src={WANGKA_ASSETS.official}
              alt="GranataPet 牛肉海鲜主食罐200g原装粉蓝夏季限定包装"
              className="wangka-card-image"
              fetchPriority="high"
              width={512}
              height={512}
            />
          </div>
          <div className="wangka-card-copy">
            <p className="wangka-card-eyebrow">GranataPet · DeliCATessen</p>
            <h2>牛肉海鲜主食罐</h2>
            <ProductTags />
            <p className="wangka-card-spec">
              200g/罐<span aria-hidden="true"> / </span>Pâté 肉泥
            </p>
            <div className="wangka-card-bottom">
              <div className="wangka-card-price-copy">
                <span className="wangka-pending-price">{unitPriceLabel}</span>
                <span className="wangka-u-price" title={quoteTitle} aria-live="polite">{uLabel}</span>
              </div>
              <span className="wangka-card-cta">
                查看详情
                <ArrowUpRight size={18} aria-hidden="true" />
              </span>
            </div>
          </div>
        </Link>

        <p className="wangka-list-footnote">
          <PawPrint size={14} aria-hidden="true" />
          为相伴的每一天，认真选一餐。
        </p>
      </main>
    </div>
  );
}

export function WangkaProductDetail() {
  useWangkaPage("GranataPet 牛肉与海鲜主食罐 · 旺咔精选");
  const { product, sku, priceCny, unitPriceLabel, formatU, quoteTitle, canBuy, maxQuantity, status } = useWangkaProduct();
  const [, navigate] = useLocation();
  const { addItem } = useLimitedProductCart();
  const [quantity, setQuantity] = useState(1);
  useEffect(() => {
    setQuantity(count => Math.max(1, Math.min(count, Math.max(1, maxQuantity))));
  }, [maxQuantity]);
  const uLabel = formatU(priceCny);
  const totalCny = priceCny !== null ? priceCny * quantity : null;
  const checkoutPath = `${PRODUCT_PATH}/buy?sku=${encodeURIComponent(SKU_ID)}&quantity=${quantity}`;
  const buyNow = () => {
    if (!canBuy) { toast.info(status || "商品暂不可购买"); return; }
    navigate(checkoutPath);
  };
  const addToCart = () => {
    if (!canBuy || !product || !sku) { toast.info(status || "商品暂不可购买"); return; }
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
      accent: "#9d505b",
    });
  };
  const sourcesRef = useRef<HTMLDetailsElement>(null);
  const openSources = () => {
    if (!sourcesRef.current) return;
    sourcesRef.current.open = true;
    sourcesRef.current.scrollIntoView({ block: "start", behavior: "instant" });
    sourcesRef.current.querySelector("summary")?.focus({ preventScroll: true });
  };

  const detailPosters = [
    {
      src: WANGKA_ASSETS.detail01,
      alt: "GranataPet DeliCATessen 夏季限定牛肉海鲜主食罐品牌主视觉",
    },
    {
      src: WANGKA_ASSETS.detail02,
      alt: "Surf'n'Turf 牛肉与海鲜配方场景示意，非开罐实拍",
    },
    {
      src: WANGKA_ASSETS.detail03,
      alt: "石榴籽、三文鱼油与绿唇贻贝配方原料场景示意",
    },
    {
      src: WANGKA_ASSETS.detail04,
      alt: "成猫用餐日常与肉泥质地场景示意，非开罐实拍",
    },
  ];

  return (
    <div className="wangka-page wangka-detail-page">
      <header className="wangka-topbar wangka-detail-topbar">
        <Link
          href={WANGKA_PATH}
          className="wangka-back-link"
          aria-label="返回旺咔口粮精选"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>旺咔精选</span>
        </Link>
        <span className="wangka-topbar-title">商品详情</span>
        <button
          type="button"
          className="wangka-source-button"
          onClick={openSources}
          aria-label="查看商品资料来源"
        >
          <Info size={17} aria-hidden="true" />
          <span>来源</span>
        </button>
      </header>

      <main>
        <div className="wangka-product-hero">
          <img
            src={WANGKA_ASSETS.card}
            alt="GranataPet DeliCATessen Summer Edition Surf'n'Turf 牛肉与海鲜主食罐200g商品场景"
            className="wangka-hero-image"
            width={800}
            height={800}
            fetchPriority="high"
          />
          <OriginalPackageDialog />
        </div>

        <section
          className="wangka-purchase-section"
          aria-labelledby="wangka-product-title"
        >
          <p className="wangka-product-brand">
            GranataPet <span>DeliCATessen</span>
          </p>
          <h1 id="wangka-product-title">牛肉与海鲜主食罐</h1>
          <p className="wangka-product-edition">Summer Edition · Surf'n'Turf</p>
          <ProductTags />
          <div className="wangka-product-specs">
            <span>200g/罐</span>
            <span>成猫全价湿粮</span>
            <span>Pâté 肉泥</span>
          </div>
          <div className="wangka-purchase-row">
            <div className="wangka-price-copy">
              <p className="wangka-pending-price">{unitPriceLabel}</p>
              <p className="wangka-u-price" title={quoteTitle} aria-live="polite">{uLabel}</p>
              <span>单罐售价 · 200g</span>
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
            <div><span>购买数量</span><small>1罐 = 200g</small></div>
            <div className="wangka-quantity-stepper" role="group" aria-label="购买罐数">
              <button type="button" aria-label="减少罐数" disabled={quantity <= 1 || !canBuy} onClick={() => setQuantity(count => Math.max(1, count - 1))}><Minus size={19} aria-hidden="true" /></button>
              <span data-testid="wangka-quantity" aria-live="polite">{quantity}</span>
              <button type="button" aria-label="增加罐数" disabled={quantity >= maxQuantity || !canBuy} onClick={() => setQuantity(count => Math.min(maxQuantity, count + 1))}><Plus size={19} aria-hidden="true" /></button>
            </div>
          </div>
          <div className="wangka-cart-actions">
            <LimitedCartButton compact accent="#9d505b" />
            <button type="button" disabled={!canBuy} onClick={addToCart} className="wangka-add-cart" data-testid="wangka-add-to-cart">加入购物车</button>
          </div>
          {status && <p className="wangka-sale-status" role="status">{status}</p>}
        </section>

        <div className="wangka-detail-divider">
          <span>产品详情</span>
        </div>

        <section className="wangka-poster-stream" aria-label="产品图文详情">
          {detailPosters.map(poster => (
            <img
              key={poster.src}
              src={poster.src}
              alt={poster.alt}
              className="wangka-detail-poster"
              width={1440}
              height={1920}
              loading="eager"
              decoding="async"
            />
          ))}
        </section>

        <div className="wangka-readable-details">
          <p className="wangka-scene-note">
            <Info size={14} aria-hidden="true" />
            <span>
              原料与肉泥图片为场景示意，不等同开罐实拍；原包装请点击主图上的“查看原装”。
            </span>
          </p>

          <section
            className="wangka-facts-section"
            aria-labelledby="wangka-profile-title"
          >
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
              <div>
                <dt>食品类型</dt>
                <dd>成猫全价湿粮</dd>
              </div>
              <div>
                <dt>配方口味</dt>
                <dd>牛肉与海鲜</dd>
              </div>
              <div>
                <dt>制造地</dt>
                <dd>德国</dd>
              </div>
              <div>
                <dt>净含量</dt>
                <dd>200g/罐</dd>
              </div>
              <div>
                <dt>质地</dt>
                <dd>Pâté 肉泥</dd>
              </div>
            </dl>
          </section>

          <section
            className="wangka-facts-section"
            aria-labelledby="wangka-nutrition-title"
          >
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
              {nutrition.map(item => (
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
                  126<span>kcal/100g</span>
                </dd>
              </div>
            </dl>
            <div className="wangka-taurine-note">
              <span>牛磺酸添加量</span>
              <strong>1500 mg/kg</strong>
              <p>为每千克食品的营养添加量，非每罐含量。</p>
            </div>
            <p className="wangka-label-note">
              配方与营养请以收到的实物标签为准。
            </p>
          </section>

          <section
            className="wangka-facts-section wangka-accordion-section"
            aria-label="配方和喂食资料"
          >
            <details className="wangka-disclosure" open>
              <summary>
                <span>配料组成</span>
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <div className="wangka-disclosure-content">
                <p>
                  牛肉与海鲜70%（牛肉60%，包含肌肉、心、肝、肺；海鲜10%），牛肉与鱼高汤26.9%，石榴籽1%，三文鱼油1%，矿物质1%，绿唇贻贝0.1%。
                </p>
                <p className="wangka-small-note">
                  按实物标签整理。官网配方表未单列绿唇贻贝0.1%，此处依据实物标签补充；不同批次请以收到的包装为准。
                </p>
              </div>
            </details>

            <details className="wangka-disclosure" open>
              <summary>
                <span>每日喂食参考</span>
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <div className="wangka-disclosure-content">
                <p className="wangka-feeding-intro">
                  按体重与活动状态参考，以下为每日总喂食量。
                </p>
                <table className="wangka-feeding-table">
                  <caption className="wangka-sr-only">
                    成猫每日建议喂食量，体重单位千克，喂食量单位克每天
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">
                        体重<span>kg</span>
                      </th>
                      <th scope="col">
                        室内 / 绝育<span>g/日</span>
                      </th>
                      <th scope="col">
                        活跃<span>g/日</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {feedingGuide.map(row => (
                      <tr key={row.weight}>
                        <th scope="row">{row.weight}</th>
                        <td>{row.indoor}</td>
                        <td>{row.active}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ul className="wangka-feeding-notes">
                  <li>根据猫咪年龄、体态与活动量调整，换粮请逐步过渡。</li>
                  <li>常备清洁饮水，建议室温喂食。</li>
                  <li>开罐后冷藏保存，并尽快食用。</li>
                </ul>
              </div>
            </details>
          </section>

          <details
            ref={sourcesRef}
            className="wangka-disclosure wangka-sources"
            id="wangka-sources"
          >
            <summary>
              <span>
                <Info size={15} aria-hidden="true" />
                资料来源
              </span>
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <div className="wangka-disclosure-content">
              <a
                href={OFFICIAL_SOURCE}
                target="_blank"
                rel="noopener noreferrer"
                className="wangka-source-link"
              >
                <span>GranataPet 官网 · 同款产品页</span>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
              <p className="wangka-small-note">
                本页依据官网 Surf’n’Turf 牛肉与海鲜同款资料及实物标签整理，
                不与其他夏季限定或常规口味共用配方与营养数据。
              </p>
              <a
                href={ZOOPLUS_SOURCE}
                target="_blank"
                rel="noopener noreferrer"
                className="wangka-source-link"
              >
                <span>Zooplus · DeliCATessen 系列</span>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
              <p className="wangka-small-note">
                参考该系列 Summer Edition Surf'n'Turf
                对应配方与喂食资料，并非页面默认口味的营养数值。
              </p>
              <p className="wangka-source-final">
                配方与营养请以收到的实物标签为准。
              </p>
            </div>
          </details>

          <div className="wangka-detail-end">
            <PawPrint size={17} aria-hidden="true" />
            <p>一餐好好吃，日常好好相伴。</p>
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
          <span className="wangka-bottom-price">{totalCny !== null ? `¥${totalCny.toFixed(2)}` : "价格暂不可用"}</span>
          <p className="wangka-u-price" title={quoteTitle} aria-live="polite">{formatU(totalCny)}</p>
        </div>
        <button type="button" disabled={!canBuy} onClick={buyNow} className="wangka-bottom-disabled wangka-buy-button" data-testid="wangka-bottom-buy">
          {canBuy ? `立即购买 · ${quantity}罐` : "暂不可购买"}
        </button>
      </footer>
    </div>
  );
}
