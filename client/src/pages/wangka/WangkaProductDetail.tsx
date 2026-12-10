import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { ChevronDown, Minus, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { BottomNav, Button, Loading, PageShell, TopBar } from "./WangkaUi";
import { useWangkaCart } from "./WangkaCart";
import { WangkaFavoriteButton } from "./WangkaFavoriteButton";
import { money, WK, wkPath } from "./wangka-theme";

const NUTRITION = [
  { label: "蛋白质", value: "10.8", unit: "%" },
  { label: "脂肪", value: "8.5", unit: "%" },
  { label: "粗灰分", value: "2.4", unit: "%" },
  { label: "粗纤维", value: "0.4", unit: "%" },
  { label: "水分", value: "75", unit: "%" },
  { label: "代谢能", value: "126", unit: "kcal/100g" },
];

const FEEDING = [
  { weight: "2–3", indoor: "105–140", active: "170–225" },
  { weight: "4–5", indoor: "175–200", active: "270–315" },
  { weight: "6–7", indoor: "225–250", active: "355–390" },
  { weight: "8–10", indoor: "275–320", active: "430–500" },
];

const INGREDIENTS =
  "牛肉与海鲜70%（牛肉60%，包含肌肉、心、肝、肺；海鲜10%），牛肉与鱼高汤26.9%，石榴籽1%，三文鱼油1%，矿物质1%，绿唇贻贝0.1%。";

const RICH_KEY = "wangka-granatapet-surf-turf";

export function WangkaProductDetail({ productKey }: { productKey: string }) {
  const [, navigate] = useLocation();
  const cart = useWangkaCart();
  const [qty, setQty] = useState(1);
  const [skuId, setSkuId] = useState<string>("");

  const productQuery = trpc.wangka.products.get.useQuery({ key: productKey }, { enabled: Boolean(productKey), retry: 1 });
  const product = productQuery.data;

  const activeSku = useMemo(() => {
    if (!product) return undefined;
    return product.skus.find((sku) => sku.id === skuId) || product.skus.find((sku) => sku.isActive) || product.skus[0];
  }, [product, skuId]);

  useEffect(() => {
    if (activeSku && !skuId) setSkuId(activeSku.id);
  }, [activeSku, skuId]);

  const maxQty = Math.max(1, Math.min(activeSku?.maxPurchaseQty || 1, activeSku?.stockQty || 1));
  const canBuy = Boolean(product && activeSku && activeSku.isActive && activeSku.stockQty > 0 && product.status === "on_sale");
  const rich = productKey === RICH_KEY;

  const addToCart = (goCheckout = false) => {
    if (!product || !activeSku || !canBuy) return;
    cart.add(product.key, activeSku.id, Math.min(qty, maxQty));
    if (goCheckout) {
      navigate(wkPath("/checkout"));
    } else {
      toast.success("已加入购物车");
    }
  };

  return (
    <PageShell className="pb-[96px]">
      <TopBar title="商品详情" />
      {productQuery.isLoading ? (
        <Loading text="正在读取商品…" />
      ) : !product || !activeSku ? (
        <div className="px-6 py-20 text-center text-sm" style={{ color: WK.muted }}>商品不存在或已下架</div>
      ) : (
        <main>
          <section className="px-4 pt-3">
            <div className="relative overflow-hidden rounded-[26px]" style={{ background: WK.primarySoft }}>
              <img
                src={activeSku.heroImages[0] || activeSku.image || product.image}
                alt={product.title}
                className="aspect-square w-full object-cover"
              />
              <WangkaFavoriteButton
                productKey={product.key}
                isFavorite={product.isFavorite}
                size={18}
                className="absolute right-3 top-3 z-10 h-9 w-9"
              />
            </div>
          </section>

          <section className="px-4 pt-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: WK.primarySoft, color: WK.primary }}>
                {product.badge}
              </span>
              {product.detail.tags.map((tag) => (
                <span key={tag} className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: "#F8F3F5", color: WK.muted }}>
                  {tag}
                </span>
              ))}
            </div>
            <h1 className="mt-2 text-[22px] font-black leading-tight" style={{ color: WK.ink }}>
              {product.title.replace(/^GranataPet\s*/, "")}
            </h1>
            <p className="mt-1 text-[12px]" style={{ color: WK.muted }}>{product.subtitle}</p>

            <div className="mt-3 flex items-end justify-between">
              <div>
                <span className="text-[28px] font-black" style={{ color: WK.primary }}>{money(activeSku.priceCny)}</span>
                <span className="ml-1 text-[11px]" style={{ color: WK.muted }}>/ {activeSku.unitLabel}</span>
                <p className="mt-0.5 text-[10px]" style={{ color: WK.subtle }}>{activeSku.netContentText} · 单{activeSku.unitLabel}售价</p>
              </div>
              <div className="flex items-center gap-2">
                {product.purchaseCount > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: WK.successSoft, color: WK.success }}>
                    <ShoppingBag size={10} />
                    已购 {product.purchaseCount} 次
                  </span>
                ) : null}
                <span className="text-[11px]" style={{ color: canBuy ? WK.success : WK.danger }}>
                  {canBuy ? `库存 ${activeSku.stockQty}` : "暂时无货"}
                </span>
              </div>
            </div>

            {product.skus.length > 1 ? (
              <div className="mt-3">
                <div className="mb-1.5 text-[11px] font-semibold" style={{ color: WK.muted }}>规格</div>
                <div className="flex flex-wrap gap-2">
                  {product.skus.map((sku) => (
                    <button
                      key={sku.id}
                      type="button"
                      onClick={() => setSkuId(sku.id)}
                      className="rounded-full px-3 py-1.5 text-xs font-medium"
                      style={{
                        background: sku.id === activeSku.id ? WK.primarySoft : "#FFFFFF",
                        color: sku.id === activeSku.id ? WK.primary : WK.muted,
                        border: `1px solid ${sku.id === activeSku.id ? WK.primary : WK.line}`,
                        opacity: sku.isActive ? 1 : 0.5,
                      }}
                    >
                      {sku.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="mt-4 flex items-center justify-between rounded-2xl px-4 py-3" style={{ background: WK.paper }}>
              <span className="text-[12px] font-semibold" style={{ color: WK.text }}>购买数量</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setQty((value) => Math.max(1, value - 1))}
                  className="grid h-8 w-8 place-items-center rounded-full"
                  style={{ background: "#F6EFF2", color: WK.text }}
                  aria-label="减少数量"
                >
                  <Minus size={14} />
                </button>
                <span className="w-8 text-center text-[15px] font-bold" style={{ color: WK.ink }}>{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((value) => Math.min(maxQty, value + 1))}
                  className="grid h-8 w-8 place-items-center rounded-full"
                  style={{ background: WK.primarySoft, color: WK.primary }}
                  aria-label="增加数量"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

          </section>

          <section className="mt-5 px-4">
            <h2 className="text-[15px] font-bold" style={{ color: WK.ink }}>产品详情</h2>
            <div className="mt-2 space-y-2">
              {(activeSku.detailImages.length ? activeSku.detailImages : product.detail.detailImages).map((image, index) => (
                <img
                  key={`${image}-${index}`}
                  src={image}
                  alt={`${product.title} 详情图 ${index + 1}`}
                  className="w-full rounded-2xl"
                  loading="lazy"
                />
              ))}
            </div>
            {product.detail.detailImagesCaption ? (
              <p className="mt-2 text-[10px] leading-4" style={{ color: WK.subtle }}>{product.detail.detailImagesCaption}</p>
            ) : null}
          </section>

          {rich ? (
            <>
              <section className="mt-5 px-4">
                <h2 className="text-[15px] font-bold" style={{ color: WK.ink }}>商品档案</h2>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {[
                    ["食品类型", "成猫全价湿粮"],
                    ["配方口味", "牛肉与海鲜"],
                    ["制造地", "德国"],
                    ["净含量", "200g/罐"],
                    ["质地", "Pâté 肉泥"],
                    ["适用阶段", "成猫"],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-2xl px-3 py-3" style={{ background: WK.paper }}>
                      <div className="text-[10px]" style={{ color: WK.muted }}>{label}</div>
                      <div className="mt-1 text-[12px] font-semibold" style={{ color: WK.ink }}>{value}</div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mt-5 px-4">
                <h2 className="text-[15px] font-bold" style={{ color: WK.ink }}>营养分析</h2>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {NUTRITION.map((item) => (
                    <div key={item.label} className="rounded-2xl px-2 py-3 text-center" style={{ background: WK.paper }}>
                      <div className="text-[10px]" style={{ color: WK.muted }}>{item.label}</div>
                      <div className="mt-1 text-[15px] font-black" style={{ color: WK.primary }}>{item.value}<span className="ml-0.5 text-[9px] font-medium" style={{ color: WK.muted }}>{item.unit}</span></div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[10px] leading-4" style={{ color: WK.subtle }}>牛磺酸添加量 1500 mg/kg，为每千克食品的营养添加量，非每罐含量。配方与营养请以收到的实物标签为准。</p>
              </section>

              <section className="mt-5 px-4">
                <details className="rounded-2xl px-4 py-3" style={{ background: WK.paper }}>
                  <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-semibold" style={{ color: WK.ink }}>
                    配料组成 <ChevronDown size={15} style={{ color: WK.muted }} />
                  </summary>
                  <p className="mt-2 text-[11px] leading-5" style={{ color: WK.text }}>{INGREDIENTS}</p>
                </details>
                <details className="mt-2 rounded-2xl px-4 py-3" style={{ background: WK.paper }}>
                  <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-semibold" style={{ color: WK.ink }}>
                    每日喂食参考 <ChevronDown size={15} style={{ color: WK.muted }} />
                  </summary>
                  <div className="mt-2 overflow-hidden rounded-xl" style={{ border: `1px solid ${WK.line}` }}>
                    <div className="grid grid-cols-3 text-[10px]" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
                      <div className="px-2 py-2 font-semibold">体重 kg</div>
                      <div className="px-2 py-2 font-semibold">室内 / 绝育 g/日</div>
                      <div className="px-2 py-2 font-semibold">活跃 g/日</div>
                    </div>
                    {FEEDING.map((row) => (
                      <div key={row.weight} className="grid grid-cols-3 text-[10px]" style={{ borderTop: `1px solid ${WK.line}`, color: WK.text }}>
                        <div className="px-2 py-2">{row.weight}</div>
                        <div className="px-2 py-2">{row.indoor}</div>
                        <div className="px-2 py-2">{row.active}</div>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[10px] leading-4" style={{ color: WK.subtle }}>根据猫咪年龄、体态与活动量调整，换粮请逐步过渡。开罐后冷藏保存，并尽快食用。</p>
                </details>
              </section>
            </>
          ) : (
            <section className="mt-5 px-4">
              <h2 className="text-[15px] font-bold" style={{ color: WK.ink }}>商品说明</h2>
              <p className="mt-2 text-[12px] leading-6" style={{ color: WK.text }}>{product.detail.description}</p>
              <p className="mt-2 text-[11px] leading-5" style={{ color: WK.muted }}>{product.detail.usage}</p>
            </section>
          )}

          <section className="mt-5 px-4 pb-2">
            <p className="text-center text-[10px] leading-4" style={{ color: WK.subtle }}>{product.detail.sourceNote}</p>
          </section>
        </main>
      )}

      <div
        className="fixed inset-x-0 bottom-[64px] z-30 border-t px-4 py-3"
        style={{ background: "rgba(255,249,243,0.97)", borderColor: WK.line, backdropFilter: "blur(14px)" }}
      >
        <div className="mx-auto flex max-w-md items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(wkPath("/cart"))}
            className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full"
            style={{ background: WK.primarySoft, color: WK.primary }}
            aria-label="购物车"
          >
            <ShoppingBag size={19} />
            {cart.count > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold text-white" style={{ background: WK.ink }}>
                {cart.count}
              </span>
            ) : null}
          </button>
          <Button kind="ghost" onClick={() => addToCart(false)} disabled={!canBuy} className="flex-1">
            加入购物车
          </Button>
          <Button onClick={() => addToCart(true)} disabled={!canBuy} className="flex-1">
            {canBuy ? "立即购买" : "暂时无货"}
          </Button>
        </div>
      </div>

      <BottomNav active="home" />
    </PageShell>
  );
}
