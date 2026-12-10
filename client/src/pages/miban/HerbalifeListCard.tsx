import React, { type CSSProperties, type ReactNode } from "react";
import type { LimitedProduct, LimitedProductSku } from "../../../../shared/miban-limited-products";
import { herbalifeListImageBounds } from "../../../../shared/herbalife-list-image-bounds";
import { herbalifeListBenefits } from "../../../../shared/herbalife-list-benefits";
import { MibanProductActivityBadge } from "./MibanEthActivityBadge";
import { getMibanImageSource } from "./MibanImage";

/** Shared verbatim by the storefront and script-free preview. No filters touch the product. */
export const HERBALIFE_LIST_CARD_CSS = `
.hfl-link{display:block;position:relative;isolation:isolate;overflow:hidden;border-radius:14px;text-decoration:none;color:inherit}
.hfl-card{position:relative;isolation:isolate;box-sizing:border-box;height:165px;overflow:hidden;border:1px solid #e3ebd8;border-radius:14px;background:#f4f7ec;box-shadow:0 4px 14px rgba(47,62,62,.055);font-family:inherit}
.hfl-picture{position:absolute;right:0;top:0;width:44%;height:100%;overflow:hidden;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:10px 8px 10px 0}
.hfl-blur{position:absolute;inset:-14%;z-index:0;background-size:cover;background-position:center;filter:blur(20px) saturate(.82);opacity:.16;transform:scale(1.12);pointer-events:none}
.hfl-product-frame{position:relative;z-index:1;overflow:hidden;flex:none;max-width:100%}
.hfl-pack-stage{position:relative;isolation:isolate;flex:none;max-width:100%;z-index:1}
.hfl-natural-shadow{position:absolute;display:block;inset:0;z-index:0;pointer-events:none;clip-path:inset(calc(100% - 9px) -8px -7px -8px)}
.hfl-shadow-cast,.hfl-shadow-contact{display:block;z-index:0;pointer-events:none;background-size:100% 100%;background-repeat:no-repeat;transform-origin:bottom center}
.hfl-shadow-cast{opacity:.14;filter:brightness(0) blur(1.1px);transform:translate(1.5px,1.1px)}
.hfl-shadow-contact{opacity:.30;filter:brightness(0) blur(.4px);transform:translate(.2px,.45px)}
.hfl-picture img{display:block;box-sizing:border-box;max-width:none;object-fit:contain;object-position:center;filter:none;mix-blend-mode:normal;opacity:1}
.hfl-favorite{position:absolute;right:8px;top:8px;z-index:5;width:28px;height:28px}
.hfl-edge{pointer-events:none;position:absolute;inset:0;z-index:2;background:linear-gradient(90deg,#f4f7ec 0%,rgba(244,247,236,.74) 8%,rgba(244,247,236,0) 30%),linear-gradient(180deg,#f4f7ec 0%,rgba(244,247,236,0) 6%,rgba(244,247,236,0) 94%,#f4f7ec 100%)}
.hfl-copy{position:relative;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;width:58%;height:100%;padding:10px 0 10px 12px;z-index:3}
.hfl-badge{display:block;align-self:flex-start;box-sizing:border-box;max-width:100%;padding:1px 6px;border:1px solid rgba(0,0,0,.055);border-radius:4px;background:rgba(255,255,255,.58);color:#426c2c;font-size:9px;font-weight:600;line-height:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hfl-candidate{font-size:8px;line-height:0;vertical-align:super;margin-left:2px}
.hfl-title{margin:4px 0 2px;color:#192a1c;font-size:15px;font-weight:800;line-height:19px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hfl-subtitle{margin:0;color:#69766a;font-size:10px;line-height:14px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hfl-bottom{margin-top:12px;padding-top:0}
.hfl-bottom{display:flex;align-items:flex-end;justify-content:space-between;gap:4px;margin-top:5px}
.hfl-price-wrap{min-width:0}
.hfl-price{color:#427b2d;font-size:19px;font-weight:800;line-height:22px;white-space:nowrap;font-variant-numeric:tabular-nums}
.hfl-price small{font-size:9px;font-weight:700;letter-spacing:0}
.hfl-cny{color:#7c867a;font-size:10px;line-height:14px;margin-top:0;font-variant-numeric:tabular-nums}
.hfl-buy{flex:none;padding:3px 7px;border:1px solid rgba(0,0,0,.05);border-radius:999px;background:rgba(255,255,255,.62);color:#426c2c;font-size:9px;font-weight:700;line-height:12px;white-space:nowrap}
.hfl-state{font-size:10px;color:#74806d;line-height:15px}
@media(max-width:360px){.hfl-card{height:165px}.hfl-copy{width:59%;padding-left:10px}.hfl-title{font-size:14px;line-height:18px}.hfl-picture{width:42%}}
.hfl-card.hfl-card--compact{height:165px}
.hfl-card--compact .hfl-picture{padding:10px 8px 10px 0}
.hfl-card--compact .hfl-copy{width:58%;padding:10px 0 10px 12px}
.hfl-card--compact .hfl-badge{font-size:9px;line-height:14px;padding:1px 6px}
.hfl-card--compact .hfl-title{margin:3px 0 2px;font-size:15px;line-height:19px}
.hfl-card--compact .hfl-subtitle{font-size:10px;line-height:14px}
.hfl-card--compact .hfl-state{font-size:9px;line-height:13px}
.hfl-card--compact .hfl-bottom{margin-top:5px}
.hfl-card--compact .hfl-price{font-size:19px;line-height:22px}
.hfl-card--compact .hfl-cny{font-size:10px;line-height:14px;margin-top:0}
`;

type ImageProps = { src: string; alt: string; className: string; loading: "eager" | "lazy"; style: CSSProperties };
export function HerbalifeListCard({
  product, sku, priceU, priority = false,
  availabilityNotice, renderImage, previewBenefitLabels = false, activityBadge = false, compact = false,
  favoriteSlot,
}: {
  product: LimitedProduct;
  sku?: LimitedProductSku;
  priceU: number | null;
  priority?: boolean;
  isOffShelf?: boolean;
  isDraftPreview?: boolean;
  availabilityNotice?: ReactNode;
  renderImage?: (props: ImageProps) => ReactNode;
  previewBenefitLabels?: boolean;
  activityBadge?: boolean;
  compact?: boolean;
  favoriteSlot?: ReactNode;
}) {
  const measurement = herbalifeListImageBounds[product.key];
  const benefit = herbalifeListBenefits[product.key];
  const isCandidateLabel = Boolean(previewBenefitLabels && benefit?.previewLabel);
  const benefitLabel = (isCandidateLabel ? benefit.previewLabel : benefit?.label) ?? product.card.badge;
  const hasSoftGrounding = product.key === "herbalife-protein-400g" || product.key === "herbalife-probiotic-1829";
  const [x, y, width, height] = measurement?.bounds ?? [0, 0, 1, 1];
  // Red-ginseng's visible pack is about 125px high at 375px. Use a common
  // 128px envelope, removing only source-canvas margins, never stretching packs.
  const frameStyle: CSSProperties = {
    width: `${128 * width / height}px`,
    aspectRatio: `${width} / ${height}`,
  };
  const imageProps: ImageProps = {
    src: product.card.image || sku?.image || product.detail.productImage,
    alt: product.card.title,
    className: "hfl-product-image",
    loading: priority ? "eager" : "lazy",
    style: measurement ? {
      position: "absolute",
      width: `${measurement.width / width * 100}%`,
      height: `${measurement.height / height * 100}%`,
      left: `${-x / width * 100}%`,
      top: `${-y / height * 100}%`,
    } : { width: "100%", height: "100%" },
  };
  const pack = <div className="hfl-product-frame" style={frameStyle} data-testid="herbalife-normalized-pack">
    {renderImage ? renderImage(imageProps) : <img {...imageProps} />}
  </div>;
  // Use the original alpha silhouette for a very short contact shadow only.
  // The pack above stays byte-for-byte the same: no tint, relighting or blur.
  const contactMaskStyle: CSSProperties = {
    ...imageProps.style,
    backgroundImage: `url("${getMibanImageSource(imageProps.src, "thumbnail")}")`,
  };
  return (
    <article className={`hfl-card${compact ? " hfl-card--compact" : ""}`} data-testid="herbalife-green-card">
      <div className="hfl-picture" data-testid="herbalife-fixed-image">
        <div
          className="hfl-blur"
          aria-hidden="true"
          style={{ backgroundImage: `url("${getMibanImageSource(imageProps.src, "thumbnail")}")` }}
        />
        {favoriteSlot}
        {activityBadge && (
          <MibanProductActivityBadge
            productKey={product.key}
            skuId={sku?.id}
            imageUrl={imageProps.src}
            size={64}
            corner={favoriteSlot ? "top-left" : "top-right"}
            matchAnySku
          />
        )}
        {hasSoftGrounding ? <div className="hfl-pack-stage" style={{ width: frameStyle.width }} data-testid="herbalife-soft-grounding">
          <span aria-hidden="true" className="hfl-natural-shadow" data-testid="herbalife-natural-shadow">
            <span className="hfl-shadow-cast" style={contactMaskStyle} />
            <span className="hfl-shadow-contact" style={contactMaskStyle} />
          </span>
          {pack}
        </div> : pack}
        <div aria-hidden="true" className="hfl-edge" data-testid="herbalife-list-image-blend" />
      </div>
      <div className="hfl-copy">
        <div className="hfl-badge" data-testid="herbalife-benefit-badge" data-label-status={isCandidateLabel ? "candidate" : "standard"} title={isCandidateLabel ? "候选文案：产品作用及实物标签待核对，不代表已确认功效" : undefined}>{benefitLabel}{isCandidateLabel && <sup className="hfl-candidate" aria-label="候选文案待核">＊</sup>}</div>
        <h2 className="hfl-title">{product.card.title}</h2>
        <p className="hfl-subtitle">{product.card.subtitle}</p>
        {availabilityNotice && <div className="hfl-state">{availabilityNotice}</div>}
        <div className="hfl-bottom">
          <div className="hfl-price-wrap">
            <div className="hfl-price">{priceU === null ? "--" : priceU.toFixed(2)} <small>USDT</small></div>
            {sku && <div className="hfl-cny">≈ ¥{sku.priceCny.toFixed(2)} / {sku.unitLabel}</div>}
          </div>
          {!availabilityNotice && <span className="hfl-buy">购买 ›</span>}
        </div>
      </div>
    </article>
  );
}
