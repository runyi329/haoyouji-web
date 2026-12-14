import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useLocation, useRoute } from "wouter";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Check,
  ChevronRight,
  Droplets,
  ExternalLink,
  FlaskConical,
  Heart,
  Info,
  Leaf,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Utensils,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  getAmwayProductBySkuCode,
  type AmwayProduct,
  type AmwayProductHighlightIcon,
} from "@shared/amway-products";
import "./amway-product.css";
import { getOfficialReferencePrice, useOfficialUsdtCnyRate } from "../miban/OfficialReferencePrice";
import { addAmwayCartItem, amwayCartCount } from "./amway-cart";

const highlightIcons: Record<AmwayProductHighlightIcon, LucideIcon> = {
  leaf: Leaf,
  shield: ShieldCheck,
  sparkles: Sparkles,
  flask: FlaskConical,
  heart: Heart,
  package: Package,
  droplets: Droplets,
};

function formatPrice(value: number) {
  return value.toLocaleString("zh-CN");
}

function SectionHeading({
  kicker,
  title,
  description,
}: {
  kicker: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="ap-section-heading">
      <span className="ap-kicker">{kicker}</span>
      <h2>{title}</h2>
      {description ? <p>{description}</p> : null}
    </div>
  );
}

function ProductTitle({ name }: { name: string }) {
  const [before, after] = name.split("®");
  if (!after) return <>{name}</>;
  return (
    <>
      {before}
      <sup>®</sup>
      {after}
    </>
  );
}

export default function AmwayProductDetail() {
  const [, navigate] = useLocation();
  const [, routeParams] = useRoute("/p/proj_6nbd4c/product/:skuCode");
  const product = getAmwayProductBySkuCode(routeParams?.skuCode);

  const [currentSlide, setCurrentSlide] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [selectedSkuId, setSelectedSkuId] = useState<string | null>(null);
  const [cartCount, setCartCount] = useState(() => amwayCartCount());
  const [toast, setToast] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<"cart" | "checkout">("cart");
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("story");
  const touchStartX = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);

  const gallery = product?.galleryImages ?? [];
  const activeSku = useMemo(() => {
    if (!product) return undefined;
    return (
      product.skus.find(item => item.id === selectedSkuId) ??
      product.skus.find(item => item.active) ??
      product.skus[0]
    );
  }, [product, selectedSkuId]);
  const currentPrice = activeSku?.priceCny ?? product?.priceCny ?? 0;
  const usdtRate = useOfficialUsdtCnyRate();
  const currentU = getOfficialReferencePrice(currentPrice, usdtRate);

  useEffect(() => {
    setSelectedSkuId(null);
    setCurrentSlide(0);
    setQuantity(1);
  }, [product?.skuCode]);

  useEffect(() => {
    if (!activeSku) return;
    setQuantity(value => Math.min(value, activeSku.maxPurchaseQty));
  }, [activeSku]);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  };

  useEffect(() => {
    if (!product) return;
    const previousTitle = document.title;
    const previousBackground = document.body.style.backgroundColor;
    document.title = `${product.name} · 链上安利`;
    document.body.style.backgroundColor = "#dfe7df";
    return () => {
      document.title = previousTitle;
      document.body.style.backgroundColor = previousBackground;
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, [product]);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 18);
      const sections = ["story", "specs", "notice"];
      let current = "story";
      for (const id of sections) {
        const element = document.getElementById(id);
        if (!element) continue;
        const top = element.getBoundingClientRect().top + window.scrollY;
        if (window.scrollY + 150 >= top) current = id;
      }
      setActiveSection(current);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!sheetOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [sheetOpen]);

  if (!product || !activeSku) {
    return (
      <div className="amway-product-page ap-not-found">
        <div className="ap-not-found-card">
          <Leaf />
          <h1>没有找到这件商品</h1>
          <p>商品可能已经下架，或链接不完整。</p>
          <button type="button" onClick={() => navigate("/p/proj_6nbd4c")}>
            回到链上安利
          </button>
        </div>
      </div>
    );
  }

  const subtotal = currentPrice * quantity;
  const themeStyle = product.theme
    ? ({
        "--ap-forest": product.theme.forest,
        "--ap-forest-deep": product.theme.forestDeep,
        "--ap-green": product.theme.green,
        "--ap-green-soft": product.theme.greenSoft,
        "--ap-hero-bg": product.theme.heroBg,
      } as CSSProperties)
    : undefined;

  const goToSection = (id: string) => {
    const element = document.getElementById(id);
    if (!element) return;
    const top = element.getBoundingClientRect().top + window.scrollY - 112;
    const distance = Math.abs(top - window.scrollY);
    window.scrollTo({
      top,
      behavior: distance > 3500 ? "auto" : "smooth",
    });
    setActiveSection(id);
  };

  const addToCart = () => {
    addAmwayCartItem({ skuCode: product.skuCode, skuId: activeSku.id, qty: quantity });
    setCartCount(amwayCartCount());
    showToast(`已加入购物车 · ${quantity} ${activeSku.unitLabel}`);
  };

  const openSheet = (mode: "cart" | "checkout") => {
    setSheetMode(mode);
    setSheetOpen(true);
  };

  const handleBuyNow = () => {
    addAmwayCartItem({ skuCode: product.skuCode, skuId: activeSku.id, qty: quantity });
    setCartCount(amwayCartCount());
    setSheetOpen(false);
    navigate("/p/proj_6nbd4c/checkout");
  };

  const handleShare = async () => {
    const shareData = {
      title: product.name,
      text: `${product.name} · ${product.subtitle}`,
      url: window.location.href,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      showToast("商品链接已复制");
    } catch {
      showToast("分享未完成，请稍后再试");
    }
  };

  const handleTouchStart = (event: React.TouchEvent) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: React.TouchEvent) => {
    if (touchStartX.current === null || gallery.length < 2) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    if (Math.abs(delta) < 36) return;
    setCurrentSlide(index => {
      if (delta > 0) return (index - 1 + gallery.length) % gallery.length;
      return (index + 1) % gallery.length;
    });
    touchStartX.current = null;
  };

  return (
    <div
      className={`amway-product-page ${product.galleryMode === "poster" ? "is-poster-product" : ""}`}
      style={themeStyle}
    >
      <header className={`ap-topbar ${scrolled ? "is-scrolled" : ""}`}>
        <button
          className="ap-topbar-button"
          type="button"
          aria-label="返回链上安利"
          onClick={() => navigate("/p/proj_6nbd4c")}
        >
          <ArrowLeft />
        </button>
        <div className="ap-topbar-title">
          <span>AMWAY SELECT</span>
          <strong>商品详情</strong>
        </div>
        <button
          className="ap-topbar-button"
          type="button"
          aria-label="分享商品"
          onClick={handleShare}
        >
          <Share2 />
        </button>
      </header>

      <main>
        <section
          className={`ap-hero ${product.galleryMode === "poster" ? "is-poster" : ""}`}
          aria-label="商品图片"
        >
          <div className="ap-hero-orbit ap-hero-orbit-one" />
          <div className="ap-hero-orbit ap-hero-orbit-two" />
          <div
            className="ap-gallery"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {gallery.map((src, index) => (
              <img
                key={src}
                src={src}
                alt={`${product.name} 商品图 ${index + 1}`}
                className={index === currentSlide ? "is-active" : ""}
                loading={index === 0 ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
              />
            ))}
          </div>
          <div className="ap-gallery-counter">
            {currentSlide + 1} / {gallery.length}
          </div>
          <div className="ap-gallery-dots" aria-label="切换商品图片">
            {gallery.map((src, index) => (
              <button
                key={src}
                type="button"
                aria-label={`查看第 ${index + 1} 张商品图`}
                aria-current={index === currentSlide}
                className={index === currentSlide ? "is-active" : ""}
                onClick={() => setCurrentSlide(index)}
              />
            ))}
          </div>
        </section>

        <section className="ap-summary">
          <div className="ap-brand-line">
            <span>{product.brandEn}</span>
            <i />
            <span>{product.brand}</span>
            <span className="ap-brand-category">{product.category}</span>
          </div>
          <h1>
            <ProductTitle name={product.name} />
          </h1>
          <p className="ap-subtitle">{product.subtitle}</p>
          <div className="ap-badges">
            {product.badges.map((badge, index) => (
              <span key={badge} className={index === 0 ? "is-primary" : ""}>
                {badge}
              </span>
            ))}
          </div>
          <div className="ap-price-row">
            <div className="ap-price ap-price-u">
              <strong>{currentU === null ? "--" : currentU.toFixed(2)}</strong>
              <span className="ap-price-currency">U</span>
              <span className="ap-price-note">≈ ¥{formatPrice(currentPrice)} 人民币参考</span>
            </div>
            <div className="ap-sales">
              <span>{product.salesText}</span>
              <span>{product.collectionCount} 人收藏</span>
            </div>
          </div>
        </section>

        <section className="ap-buybox" aria-label="规格与数量">
          <div className="ap-buybox-head">
            <span>选择规格</span>
            <span className="ap-stock">现货 · 全国配送</span>
          </div>
          {product.skus.map(sku => {
            const selected = sku.id === activeSku.id;
            return (
              <button
                key={sku.id}
                className={`ap-sku ${selected ? "is-selected" : ""}`}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setSelectedSkuId(sku.id);
                  setQuantity(1);
                }}
              >
                <span className="ap-sku-radio">
                  {selected ? <Check /> : null}
                </span>
                <span className="ap-sku-copy">
                  <strong>{sku.name}</strong>
                  <small>{sku.subtitle}</small>
                </span>
                <span className="ap-sku-price">
                  <b>{getOfficialReferencePrice(sku.priceCny, usdtRate)?.toFixed(2) ?? "--"} U</b>
                  <small>≈ ¥{formatPrice(sku.priceCny)}</small>
                </span>
              </button>
            );
          })}
          <div className="ap-quantity-row">
            <span>购买数量</span>
            <div className="ap-stepper">
              <button
                type="button"
                aria-label="减少数量"
                disabled={quantity <= 1}
                onClick={() => setQuantity(value => Math.max(1, value - 1))}
              >
                <Minus />
              </button>
              <span>{quantity}</span>
              <button
                type="button"
                aria-label="增加数量"
                disabled={quantity >= activeSku.maxPurchaseQty}
                onClick={() =>
                  setQuantity(value =>
                    Math.min(activeSku.maxPurchaseQty, value + 1)
                  )
                }
              >
                <Plus />
              </button>
            </div>
          </div>
          <div className="ap-service-row">
            <span>
              <ShieldCheck />
              官方正品
            </span>
            <span>
              <Truck />
              全国配送
            </span>
            <span>
              <RotateCcw />
              售后保障
            </span>
          </div>
        </section>

        <section className="ap-highlights">
          <SectionHeading {...product.highlightsCopy} />
          <div className="ap-highlight-grid">
            {product.highlights.map(highlight => {
              const Icon = highlightIcons[highlight.icon];
              return (
                <article key={highlight.title} className="ap-highlight-card">
                  <span className="ap-highlight-icon">
                    <Icon />
                  </span>
                  <h3>{highlight.title}</h3>
                  <p>{highlight.description}</p>
                </article>
              );
            })}
          </div>
        </section>

        <nav className="ap-anchor-tabs" aria-label="商品内容导航">
          {[
            { id: "story", label: "产品介绍" },
            { id: "specs", label: "产品参数" },
            { id: "notice", label: "购买须知" },
          ].map(item => (
            <button
              key={item.id}
              type="button"
              className={activeSection === item.id ? "is-active" : ""}
              onClick={() => goToSection(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <section className="ap-story" id="story">
          <SectionHeading
            kicker={product.story.kicker}
            title={product.story.title}
            description={product.story.description}
          />
          <div className="ap-story-note">
            <Leaf />
            <p>{product.story.note}</p>
          </div>
          <div className="ap-detail-caption">
            <span>{product.story.captionLabel}</span>
            <small>{product.story.captionNote}</small>
          </div>
          <div className="ap-detail-stack">
            {product.detailImages.map((src, index) => (
              <img
                key={src}
                src={src}
                alt={`${product.name} 产品介绍图 ${index + 1}`}
                loading="lazy"
                decoding="async"
              />
            ))}
          </div>
        </section>

        <section className="ap-specs" id="specs">
          <SectionHeading
            kicker="PRODUCT DETAILS"
            title="产品参数"
            description="把关键信息放在一起，买之前先看清楚。"
          />
          <div className="ap-spec-card">
            {product.specs.map(spec => (
              <div key={spec.label} className="ap-spec-row">
                <span>{spec.label}</span>
                <strong>{spec.value}</strong>
              </div>
            ))}
          </div>
          <div className="ap-nutrition-card">
            <div className="ap-nutrition-head">
              <div>
                <span className="ap-kicker">{product.facts.kicker}</span>
                <h3>{product.facts.title}</h3>
              </div>
              <span className="ap-nutrition-unit">{product.facts.unit}</span>
            </div>
            <div className="ap-nutrition-grid">
              {product.facts.items.map(item => (
                <div key={item.label} className="ap-nutrition-item">
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                  {item.note ? <small>{item.note}</small> : null}
                </div>
              ))}
            </div>
            <p className="ap-nutrition-note">{product.facts.note}</p>
          </div>
        </section>

        <section className="ap-notice" id="notice">
          <SectionHeading {...product.notice} />
          <div className="ap-notice-list">
            <article className="ap-notice-card">
              <span className="ap-notice-icon">
                <Utensils />
              </span>
              <div>
                <h3>{product.notice.usageTitle}</h3>
                <p>{product.usage}</p>
              </div>
            </article>
            <article className="ap-notice-card">
              <span className="ap-notice-icon">
                <Archive />
              </span>
              <div>
                <h3>{product.notice.storageTitle}</h3>
                <p>{product.storage}</p>
              </div>
            </article>
            <article className="ap-notice-card is-warning">
              <span className="ap-notice-icon">
                <AlertTriangle />
              </span>
              <div>
                <h3>{product.notice.warningTitle}</h3>
                <p>{product.notSuitableFor}</p>
                <p>{product.warning}</p>
              </div>
            </article>
          </div>

          <div className="ap-source-card">
            <div className="ap-source-head">
              <span className="ap-source-icon">
                <Info />
              </span>
              <div>
                <h3>资料与授权说明</h3>
                <span className="ap-preview-pill">内部设计预览</span>
              </div>
            </div>
            <p>{product.source.authorizationNote}</p>
            <div className="ap-source-meta">
              <span>资料采集：{product.source.collectedAt}</span>
              <a href={product.source.url} target="_blank" rel="noreferrer">
                查看官方商品页
                <ExternalLink />
              </a>
            </div>
          </div>
        </section>

        <section className="ap-closing">
          <span className="ap-closing-icon">
            <Leaf />
          </span>
          <span className="ap-kicker">{product.closing.kicker}</span>
          <h2>{product.closing.title}</h2>
          <p>{product.closing.description}</p>
          <button type="button" onClick={() => navigate("/p/proj_6nbd4c")}>
            回到全部精选
            <ChevronRight />
          </button>
        </section>

        <footer className="ap-footer">
          <span>链上安利 · 生活精选</span>
          <span>商品资料来自安利云购官方公开页面 · 当前为内部预览</span>
        </footer>
      </main>

      <div className="ap-bottom-bar">
        <button
          className="ap-cart-button"
          type="button"
          aria-label="打开购物车"
          onClick={() => openSheet("cart")}
        >
          <ShoppingBag />
          <span>购物车</span>
          {cartCount > 0 ? <i>{cartCount}</i> : null}
        </button>
        <button className="ap-add-button" type="button" onClick={addToCart}>
          加入购物车
        </button>
        <button
          className="ap-buy-button"
          type="button"
          onClick={() => openSheet("checkout")}
        >
          立即购买
        </button>
      </div>

      <div
        className={`ap-toast ${toast ? "is-visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toast}
      </div>

      <div
        className={`ap-sheet-overlay ${sheetOpen ? "is-open" : ""}`}
        aria-hidden={!sheetOpen}
        onClick={event => {
          if (event.target === event.currentTarget) setSheetOpen(false);
        }}
      >
        {sheetOpen ? (
          <div
            className="ap-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="购物车确认"
          >
            <button
              className="ap-sheet-close"
              type="button"
              aria-label="关闭"
              onClick={() => setSheetOpen(false)}
            >
              <X />
            </button>
            <div className="ap-sheet-handle" />
            <div className="ap-sheet-product">
              <img src={product.cardImage} alt={product.name} />
              <div>
                <span>{product.brandEn}</span>
                <h3>{product.name}</h3>
                <small>{activeSku.name}</small>
              </div>
              <strong>{currentU === null ? "--" : currentU.toFixed(2)} <small>U</small></strong>
            </div>
            <div className="ap-sheet-row">
              <span>购买数量</span>
              <div className="ap-stepper">
                <button
                  type="button"
                  aria-label="减少数量"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity(value => Math.max(1, value - 1))}
                >
                  <Minus />
                </button>
                <span>{quantity}</span>
                <button
                  type="button"
                  aria-label="增加数量"
                  disabled={quantity >= activeSku.maxPurchaseQty}
                  onClick={() =>
                    setQuantity(value =>
                      Math.min(activeSku.maxPurchaseQty, value + 1)
                    )
                  }
                >
                  <Plus />
                </button>
              </div>
            </div>
            <div className="ap-sheet-total">
              <span>合计</span>
              <strong>
                <small>U</small>
                {getOfficialReferencePrice(subtotal, usdtRate)?.toFixed(2) ?? "--"}
                <em>≈ ¥{formatPrice(subtotal)}</em>
              </strong>
            </div>
            <p className="ap-sheet-note">
              {sheetMode === "checkout"
                ? "将进入安利风格结算页，使用全局钱包余额按实时 U 价扣款。"
                : "加入购物车后，可在购物车统一使用全局钱包按实时 U 价结算。"}
            </p>
            <button
              className="ap-sheet-action"
              type="button"
              onClick={() => {
                if (sheetMode === "checkout") {
                  handleBuyNow();
                } else {
                  addToCart();
                  setSheetOpen(false);
                }
              }}
            >
              {sheetMode === "checkout" ? "去结算" : "加入购物车"}
            </button>
            <button
              className="ap-sheet-secondary"
              type="button"
              onClick={() => setSheetOpen(false)}
            >
              继续逛逛
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
