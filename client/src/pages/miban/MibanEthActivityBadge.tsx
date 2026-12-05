import { mibanActivityBadgeCornerOrder } from "@shared/miban-activity-badge-corners";
import { useMibanAfGiftBadge } from "./useMibanAfGiftBadge";

export type MibanEthActivityCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

const ALL_CORNERS: MibanEthActivityCorner[] = ["top-right", "top-left", "bottom-right", "bottom-left"];

/** 商品参加米伴 × 以太坊活动时的红色斜边条：贴住容器边角，文字沿斜边方向。 */
export function MibanEthActivityBadge({
  size = 88,
  className = "",
  corner = "top-right",
}: {
  size?: number;
  className?: string;
  corner?: MibanEthActivityCorner;
}) {
  const isRight = corner === "top-right" || corner === "bottom-right";
  const isBottom = corner === "bottom-left" || corner === "bottom-right";
  const bandWidth = Math.round(size * 1.5);
  const bandHeight = Math.max(16, Math.round(size * 0.26));
  const fontSize = Math.max(10, Math.round(size * 0.15));
  const rotation = isRight !== isBottom ? 45 : -45;
  return (
    <span
      role="img"
      aria-label="参加米伴 × 以太坊活动"
      data-testid="miban-eth-activity-badge"
      data-corner={corner}
      className={`pointer-events-none absolute z-30 select-none ${isBottom ? "bottom-0" : "top-0"} ${isRight ? "right-0" : "left-0"} ${className}`}
      style={{ width: size, height: size, overflow: "hidden" }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: isBottom ? "75%" : "25%",
          left: isRight ? "75%" : "25%",
          width: bandWidth,
          height: bandHeight,
          transform: `translate(-50%,-50%) rotate(${rotation}deg)`,
          borderRadius: 2,
          background: "linear-gradient(135deg, #E24747 0%, #B5122A 100%)",
          boxShadow: "0 2px 6px rgba(90,10,20,0.22)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <span
          style={{
            color: "#FFF6E6",
            fontSize,
            fontWeight: 900,
            letterSpacing: "0.1em",
            lineHeight: 1,
            textShadow: "0 1px 2px rgba(90,10,20,0.3)",
          }}
        >
          ETH
        </span>
      </span>
    </span>
  );
}

/**
 * 通用商品活动角标：商品一旦被后台加入以太坊活动就自动出现。
 * 位置优先读取构建期按图片四角留白/边缘密度生成的顺序，避开页面已有的
 * 角标、Logo、按钮等 reservedCorners。
 */
export function MibanProductActivityBadge({
  productKey,
  skuId,
  imageUrl,
  size = 78,
  reservedCorners = [],
  className = "",
}: {
  productKey: string;
  skuId?: string;
  imageUrl?: string;
  size?: number;
  reservedCorners?: MibanEthActivityCorner[];
  className?: string;
}) {
  const activity = useMibanAfGiftBadge();
  if (!activity.enabled || !activity.eligible || !activity.hasProductSku(productKey, skuId)) return null;
  const preferred = imageUrl ? mibanActivityBadgeCornerOrder[imageUrl.split("?")[0]] : undefined;
  const corner = (preferred ?? ALL_CORNERS).find(candidate => !reservedCorners.includes(candidate)) ?? "top-right";
  return <MibanEthActivityBadge size={size} corner={corner} className={className} />;
}
