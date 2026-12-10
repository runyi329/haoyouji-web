import type { CSSProperties, ReactNode } from "react";
import { MibanImage, getMibanImageSource } from "./MibanImage";
import { MibanProductActivityBadge } from "./MibanEthActivityBadge";
import { MibanFavoriteButton } from "./MibanFavoriteButton";
import "./MibanStandardProductCard.css";

export type MibanStandardCardTheme = {
  /** 卡片与图片融合区的同一底色。 */
  background: string;
  border: string;
  accent: string;
  title: string;
  muted: string;
  price?: string;
};

type Props = {
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  image: string;
  imageAlt: string;
  imageFit?: "contain" | "cover";
  imagePosition?: string;
  priority?: boolean;
  /** 特殊商品可传入自己的图片节点；外层仍使用统一的满幅画框与渐变。 */
  media?: ReactNode;
  theme: MibanStandardCardTheme;
  pricePrimary: string;
  priceUnit?: string;
  priceSuffix?: string;
  priceSecondary?: string;
  topAside?: ReactNode;
  ctaLabel?: string;
  activityProductKey?: string;
  activitySkuId?: string | number;
  showActivityBadge?: boolean;
  favoriteProductKey?: string;
  favoriteProductName?: string;
  favoriteProductImage?: string;
  favoriteProductUrl?: string;
  showFavorite?: boolean;
  overlay?: ReactNode;
  className?: string;
  testId?: string;
  mediaTestId?: string;
  blendTestId?: string;
};

/**
 * 米伴限时商品统一列表卡。
 *
 * 结构固定：左侧文案、右侧满幅图片；图片上/下/右贴边，左缘用卡片底色渐变
 * 融入文案区。品牌差异只允许体现在底色、边框和强调色，不改变信息层级。
 */
export function MibanStandardProductCard({
  title,
  subtitle,
  badge,
  image,
  imageAlt,
  imageFit = "contain",
  imagePosition = "center",
  priority = false,
  media,
  theme,
  pricePrimary,
  priceUnit = "USDT",
  priceSuffix,
  priceSecondary,
  topAside,
  ctaLabel,
  activityProductKey,
  activitySkuId,
  showActivityBadge = false,
  favoriteProductKey,
  favoriteProductName,
  favoriteProductImage,
  favoriteProductUrl,
  showFavorite = true,
  overlay,
  className = "",
  testId,
  mediaTestId,
  blendTestId,
}: Props) {
  const style = {
    "--msp-bg": theme.background,
    "--msp-bd": theme.border,
    "--msp-ac": theme.accent,
    "--msp-tc": theme.title,
    "--msp-mu": theme.muted,
    "--msp-pr": theme.price ?? theme.accent,
  } as CSSProperties;

  return (
    <article className={`msp-card ${className}`.trim()} style={style} data-testid={testId}>
      <div className="msp-media" data-testid={mediaTestId}>
        <div
          className="msp-media-blur"
          aria-hidden="true"
          style={{ backgroundImage: `url("${getMibanImageSource(image, "thumbnail")}")` }}
        />
        <div className={`msp-media-stage${imageFit === "cover" ? " msp-media-stage--cover" : ""}`}>
          {media ?? (
            <MibanImage
              variant="thumbnail"
              src={image}
              alt={imageAlt}
              priority={priority}
              className={`msp-media-image${imageFit === "cover" ? " msp-media-image--cover" : ""}`}
              style={{ objectPosition: imagePosition }}
            />
          )}
        </div>
        <div className="msp-media-ground" aria-hidden="true" />
        <div className="msp-media-blend" aria-hidden="true" data-testid={blendTestId} />
        {showFavorite && (favoriteProductKey || activityProductKey) ? (
          <MibanFavoriteButton
            productKey={favoriteProductKey || activityProductKey || ""}
            productName={favoriteProductName || title}
            productImage={favoriteProductImage || image}
            productUrl={favoriteProductUrl}
            size={14}
            className="msp-favorite"
          />
        ) : null}
        {showActivityBadge && activityProductKey && (
          <MibanProductActivityBadge
            productKey={activityProductKey}
            skuId={activitySkuId}
            imageUrl={image}
            size={64}
            corner={showFavorite && (favoriteProductKey || activityProductKey) ? "top-left" : "top-right"}
            matchAnySku
          />
        )}
      </div>

      <div className="msp-copy">
        <div className="msp-head">
          {badge ? <div className="msp-pill">{badge}</div> : <span />}
          {topAside ? <div className="msp-aside">{topAside}</div> : null}
        </div>
        <h2 className="msp-title">{title}</h2>
        {subtitle ? <p className="msp-subtitle">{subtitle}</p> : null}
        <div className="msp-bottom">
          <div className="msp-price-wrap">
            <div className="msp-price">
              {pricePrimary}
              {priceSuffix ? <span className="msp-price-suffix">{priceSuffix}</span> : null}
              {priceUnit ? <small>{priceUnit}</small> : null}
            </div>
            {priceSecondary ? <div className="msp-cny">{priceSecondary}</div> : null}
          </div>
          {ctaLabel ? <span className="msp-cta">{ctaLabel} ›</span> : null}
        </div>
      </div>

      {overlay}
    </article>
  );
}
