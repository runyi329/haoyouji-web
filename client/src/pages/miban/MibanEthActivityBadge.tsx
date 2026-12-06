import { mibanActivityBadgeCornerOrder } from "@shared/miban-activity-badge-corners";
import { mibanImageAssets } from "@shared/miban-image-assets";
import { useMibanAfGiftBadge } from "./useMibanAfGiftBadge";

export type MibanEthActivityCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

const ALL_CORNERS: MibanEthActivityCorner[] = ["top-right", "top-left", "bottom-right", "bottom-left"];

/**
 * 角标位置表以本地原图路径为键；商品卡实际加载的是映射后的 COS 变体。
 * 反查回原图键，避免统一改走 COS 后所有角标都退回默认位置。
 */
const activityCornerKeyBySource = new Map<string, string>();
for (const [key, asset] of Object.entries(mibanImageAssets)) {
  activityCornerKeyBySource.set(key, key);
  activityCornerKeyBySource.set(asset.original, key);
  for (const variant of Object.values(asset.variants)) {
    activityCornerKeyBySource.set(variant.src, key);
    const parts = (variant as { parts?: Array<{ src: string }> }).parts;
    for (const part of parts ?? []) activityCornerKeyBySource.set(part.src, key);
  }
}

function activityCornerKey(imageUrl?: string) {
  if (!imageUrl) return undefined;
  const normalized = imageUrl.split("?")[0];
  return activityCornerKeyBySource.get(normalized) ?? normalized;
}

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
  corner: fixedCorner,
  matchAnySku = false,
  className = "",
}: {
  productKey: string;
  skuId?: string;
  imageUrl?: string;
  size?: number;
  reservedCorners?: MibanEthActivityCorner[];
  /** 列表页统一使用固定角落，避免同一页面左右混用。 */
  corner?: MibanEthActivityCorner;
  /** 列表卡片按商品级展示：任意规格参加活动即显示角标。 */
  matchAnySku?: boolean;
  className?: string;
}) {
  const activity = useMibanAfGiftBadge();
  // 角标是商品活动标识，应让所有访客看到；eligible 只用于结算/赠送资格，
  // 不能把未登录访客或尚未被单独开启的用户挡在活动展示之外。
  if (!activity.enabled) return null;
  const participates = matchAnySku
    ? activity.hasAnyProductSku(productKey)
    : activity.hasProductSku(productKey, skuId);
  if (!participates) return null;
  const key = activityCornerKey(imageUrl);
  const preferred = key ? mibanActivityBadgeCornerOrder[key] : undefined;
  const corner = fixedCorner ?? (preferred ?? ALL_CORNERS).find(candidate => !reservedCorners.includes(candidate)) ?? "top-right";
  return <MibanEthActivityBadge size={size} corner={corner} className={className} />;
}
