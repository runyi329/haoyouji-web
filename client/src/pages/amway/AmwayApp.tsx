import { useEffect, useMemo, useRef, useState } from "react";
import {
  Heart,
  Home,
  Plus,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import VersionSwitcher from "@/components/VersionSwitcher";
import { MibanFavoriteButton } from "../miban/MibanFavoriteButton";
import { mtrpc } from "../miban/mibanTrpc";
import {
  categories,
  categoryLabel,
  categoryRank,
  favoriteKeyForProduct,
  productUrlForFavorite,
  products,
  type CategoryKey,
  type Product,
} from "./amway-home-catalog";
import { amwayProducts } from "@shared/amway-products";
import { getOfficialReferencePrice, useOfficialUsdtCnyRate } from "../miban/OfficialReferencePrice";
import { useMibanWalletValue } from "../miban/useMibanWalletValue";
import { addAmwayCartItem, amwayCartCount } from "./amway-cart";
import amwayCss from "./amway.css?inline";

type NavKey = "home" | "orders" | "me";

const navItems: Array<{ key: NavKey; label: string; icon: LucideIcon }> = [
  { key: "home", label: "首页", icon: Home },
  { key: "orders", label: "订单", icon: ReceiptText },
  { key: "me", label: "我的", icon: UserRound },
];

function scrollToSection(id: string) {
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function formatPrice(value: number) {
  return value.toLocaleString("zh-CN");
}

export default function AmwayApp() {
  const [, navigate] = useLocation();
  const me = trpc.auth.me.useQuery(undefined, { retry: 1, staleTime: 30_000 });
  const cnyBalance = trpc.recharge.getCnyBalance.useQuery(undefined, {
    retry: 1,
    staleTime: 30_000,
  });
  const [filter, setFilter] = useState<CategoryKey>("all");
  const [activeNav, setActiveNav] = useState<NavKey>("home");
  const [cartCount, setCartCount] = useState(() => amwayCartCount());
  const usdtRate = useOfficialUsdtCnyRate();
  const walletValue = useMibanWalletValue();
  const favorites = mtrpc.favorite.myList.useQuery(undefined, {
    enabled: Boolean(me.data),
    retry: 1,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const favoriteCount = useMemo(
    () =>
      (favorites.data || []).filter((item: any) =>
        String(item.productKey || "").startsWith("amway:")
      ).length,
    [favorites.data]
  );
  const [toast, setToast] = useState("");
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const toastTimer = useRef<number | null>(null);
  const user = me.data as any;
  const avatarInitial = String(user?.name || "安").trim().slice(0, 1) || "安";
  const cnyAmount = Number(cnyBalance.data || 0);
  const walletTotal = walletValue.value?.availableCny;
  const walletAmount = cnyBalance.isLoading
    ? "¥ --"
    : cnyBalance.isSuccess || walletTotal != null
      ? `¥${Math.max(cnyAmount, walletTotal ?? 0).toLocaleString("zh-CN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`
      : "待同步";

  const visibleProducts = useMemo(
    () => {
      return products
        .filter(product => filter === "all" || product.category === filter)
        .sort(
          (a, b) =>
            categoryRank[a.category] - categoryRank[b.category] ||
            products.indexOf(a) - products.indexOf(b)
        );
    },
    [filter]
  );

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  };

  const addToCart = (product?: Product) => {
    if (!product?.skuCode) {
      showToast("该商品详情正在整理，稍后开放购买");
      return;
    }
    const catalogProduct = amwayProducts.find((row) => row.skuCode === product.skuCode);
    const sku = catalogProduct?.skus.find((row) => row.active);
    if (!catalogProduct || !sku) {
      showToast("该商品规格暂不可购买");
      return;
    }
    addAmwayCartItem({ skuCode: catalogProduct.skuCode, skuId: sku.id, qty: 1 });
    setCartCount(amwayCartCount());
    showToast(`已加入购物车 · ${catalogProduct.shortName}`);
  };

  const openProduct = (product: Product) => {
    if (product.skuCode) {
      navigate(`/p/proj_6nbd4c/product/${product.skuCode}`);
      return;
    }
    setActiveProduct(product);
  };
  const closeProduct = () => setActiveProduct(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "链上安利 · 生活精选";
    const initialProductKey = new URLSearchParams(window.location.search).get(
      "product"
    );
    const initialProduct = products.find(
      product => product.key === initialProductKey
    );
    if (initialProduct) setActiveProduct(initialProduct);
    return () => {
      document.title = previousTitle;
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    if (activeProduct) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeProduct();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeProduct]);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    const timer = window.setTimeout(() => scrollToSection(hash), 120);
    return () => window.clearTimeout(timer);
  }, []);

  const handleNav = (key: NavKey) => {
    setActiveNav(key);
    if (key === "home") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (key === "orders") {
      navigate("/p/proj_6nbd4c/orders");
      return;
    }
    navigate("/p/proj_6nbd4c/me");
  };

  return (
    <div className="amway-page">
      <style dangerouslySetInnerHTML={{ __html: amwayCss }} />
      <div className="app" id="top">
        <header className="topbar">
          <div className="brand">
            <VersionSwitcher variant="trigger" currentVersionKey="proj_6nbd4c" menuAlign="left" menuClassName="amway-version-menu">
              <button type="button" className="brand-logo-trigger" aria-label="切换版本" title="切换版本">
                <span className="brand-logo-fallback" aria-hidden="true">A</span>
                <img
                  src="https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-amway/amway-a-badge-192.webp"
                  alt=""
                  width={32}
                  height={32}
                  loading="eager"
                  fetchPriority="high"
                />
              </button>
            </VersionSwitcher>
            <span className="brand-divider" />
            <a className="brand-name" href="#top">链上安利</a>
          </div>
          <div className="top-actions">
            <div className="amway-top-account">
              <button
                className="amway-wallet-balance"
                type="button"
                onClick={() => navigate("/p/proj_6nbd4c/wallet")}
                aria-label="打开钱包，查看可用余额"
              >
                <Wallet />
                <span className="amway-wallet-copy">
                  <span>可用余额</span>
                  <strong>{walletAmount}</strong>
                </span>
              </button>
              <span className="amway-account-divider" aria-hidden="true" />
              <button
                className="amway-avatar-btn"
                type="button"
                onClick={() => navigate("/p/proj_6nbd4c/me")}
                aria-label="打开我的"
              >
                <span className="amway-avatar-fallback">{avatarInitial}</span>
                {user?.avatar ? (
                  <img src={user.avatar} alt={user?.name || "我的头像"} loading="eager" fetchPriority="high" />
                ) : null}
              </button>
            </div>
          </div>
        </header>

        <main>
          <section className="hero-card">
            <img
              className="hero-bg"
              src="https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-amway/amway-daily-products-stage-v3-home.webp"
              alt="安利生活精选产品场景"
            />
            <div className="hero-tag">
              <Sparkles />
              官方精选 · 生活方案
            </div>
            <div className="hero-content">
              <div className="hero-copy">
                <div className="eyebrow">AMWAY SELECT</div>
                <h1>
                  把日常，过成<em>理想生活</em>
                </h1>
                <p>
                  从每日营养，到口腔清新与肌肤滋养。
                  <br />
                  精选安利生活方案，让每件小事都有更好的答案。
                </p>
              </div>
            </div>
            <div className="hero-fade" aria-hidden="true" />
          </section>

          <section className="section menu-section" id="products">
            <div className="menu-toolbar">
              <span className="menu-toolbar-count">
                {filter === "all" ? "共" : `${categoryLabel(filter)} · 共`} {visibleProducts.length} 件
              </span>
              <button
                className="menu-fav-entry"
                type="button"
                onClick={() => navigate("/p/proj_6nbd4c/favorites")}
              >
                <Heart />
                <span>我的收藏</span>
                {favoriteCount > 0 ? <em>{favoriteCount}</em> : null}
              </button>
            </div>
            <div className="menu-layout">
              <aside className="menu-categories" role="tablist" aria-label="商品分类">
                {categories.map(category => (
                  <button
                    key={category.key}
                    className={`menu-category ${filter === category.key ? "active" : ""}`}
                    type="button"
                    role="tab"
                    aria-selected={filter === category.key}
                    onClick={() => setFilter(category.key)}
                  >
                    <span className="menu-category-label">
                      {category.label.length > 2 ? (
                        <>
                          {category.label.slice(0, 2)}
                          <br />
                          {category.label.slice(2)}
                        </>
                      ) : (
                        category.label
                      )}
                    </span>
                  </button>
                ))}
              </aside>
              <div className="menu-products">
                {visibleProducts.map((product, index) => (
                  <article
                    className="menu-product"
                    key={product.key}
                    tabIndex={0}
                    role="button"
                    aria-label={`查看${product.name}`}
                    onClick={() => openProduct(product)}
                    onKeyDown={event => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openProduct(product);
                      }
                    }}
                  >
                    <div className="menu-product-image">
                      <img
                        src={product.listThumb}
                        alt={product.name}
                        loading={index === 0 ? "eager" : "lazy"}
                      />
                    </div>
                    <div className="menu-product-body">
                      <div className="menu-product-meta">
                        <span className="menu-product-badge">
                          {product.skuCode ? product.badge : "即将上架"}
                        </span>
                        <span className="menu-product-category">
                          {categoryLabel(product.category)}
                        </span>
                      </div>
                      <h3 className="menu-product-name">{product.name}</h3>
                      <p className="menu-product-desc">{product.desc}</p>
                      <div className="menu-product-bottom">
                        <div className="menu-price">
                          <strong>
                            {getOfficialReferencePrice(product.price, usdtRate)?.toFixed(2) ?? "--"}
                          </strong>
                          <small>U</small>
                          <em>≈¥{formatPrice(product.price)}</em>
                        </div>
                        {!product.skuCode && <span className="menu-soon">即将上架</span>}
                      </div>
                    </div>
                    {product.skuCode && (
                      <button
                        className="menu-add"
                        type="button"
                        aria-label={`将${product.name}加入购物车`}
                        onClick={event => {
                          event.stopPropagation();
                          addToCart(product);
                        }}
                      >
                        <Plus />
                      </button>
                    )}
                    <MibanFavoriteButton
                      productKey={favoriteKeyForProduct(product)}
                      productName={product.name}
                      productImage={product.listThumb}
                      productUrl={productUrlForFavorite(product)}
                      size={13}
                      className="menu-favorite"
                    />
                  </article>
                ))}
                {visibleProducts.length === 0 && (
                  <div className="menu-empty" role="status">
                    <Sparkles />
                    <strong>这一分类正在整理</strong>
                    <span>首批商品先从已核对详情页的单品开始上架。</span>
                  </div>
                )}
              </div>
            </div>
          </section>

          <footer className="footer">
            <div>
              <strong>链上安利 · 生活精选</strong>
            </div>
            <div>商品价格、规格与库存以正式上架为准。</div>
          </footer>
        </main>

        <nav className="bottom-nav" aria-label="底部导航">
          {navItems.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                className={`nav-item ${activeNav === item.key ? "active" : ""}`}
                type="button"
                onClick={() => handleNav(item.key)}
              >
                <Icon />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <button
          className="floating-cart"
          type="button"
          onClick={() => navigate("/p/proj_6nbd4c/checkout")}
          aria-label={`购物车${cartCount > 0 ? `，${cartCount}件商品` : ""}`}
        >
          <ShoppingBag />
          {cartCount > 0 && (
            <span className="floating-cart-badge">
              {cartCount > 99 ? "99+" : cartCount}
            </span>
          )}
        </button>
      </div>

      <div
        className={`toast ${toast ? "show" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toast}
      </div>

      <div
        className={`modal ${activeProduct ? "show" : ""}`}
        aria-hidden={!activeProduct}
        onClick={event => {
          if (event.target === event.currentTarget) closeProduct();
        }}
      >
        {activeProduct && (
          <div
            className="modal-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="amway-modal-title"
          >
            <button
              className="modal-close"
              type="button"
              onClick={closeProduct}
              aria-label="关闭"
            >
              <X />
            </button>
            <div className="modal-image">
              <img src={activeProduct.modalImage} alt={activeProduct.name} />
            </div>
            <div className="modal-body">
              <div className="modal-kicker">{activeProduct.kicker}</div>
              <h3 id="amway-modal-title">{activeProduct.name}</h3>
              <p className="modal-desc">
                {activeProduct.desc}
                。页面为设计预览，正式详情将补充成分、用法与来源说明。
              </p>
              <div className="modal-price-row">
                <div className="price price-u">
                  <strong>{getOfficialReferencePrice(activeProduct.price, usdtRate)?.toFixed(2) ?? "--"}</strong>
                  <small>U</small>
                  <em>≈¥{formatPrice(activeProduct.price)}</em>
                </div>
                <span className="modal-spec">{activeProduct.spec}</span>
              </div>
              <div className="modal-actions">
                <button
                  className="modal-buy"
                  type="button"
                  onClick={() => showToast("结算流程将在正式版接入")}
                >
                  立即购买
                </button>
                <button className="modal-add" type="button" onClick={() => addToCart(activeProduct)}>
                  加入购物车
                </button>
              </div>
              <p className="modal-note">
                页面为设计预览，商品详情、价格与库存以正式上架为准。
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
