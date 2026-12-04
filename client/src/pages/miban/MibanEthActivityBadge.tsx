import { getCryptoAssetIconSrc } from "@/lib/cryptoAssetIcons";

/** 商品参加米伴 × 以太坊活动时的裸图标角标；约三分之一压在容器转角外。 */
export function MibanEthActivityBadge({
  size = 36,
  className = "",
  top,
  left,
}: {
  size?: number;
  className?: string;
  top?: number;
  left?: number;
}) {
  const iconSrc = getCryptoAssetIconSrc("ETH");
  const offset = Math.round(size / 3);
  return (
    <span
      role="img"
      aria-label="参加米伴 × 以太坊活动"
      data-testid="miban-eth-activity-badge"
      className={`pointer-events-none absolute z-30 select-none ${className}`}
      style={{
        top: top ?? -offset,
        left: left ?? -offset,
        width: size,
        height: size,
      }}
    >
      {iconSrc ? (
        <img
          src={iconSrc}
          alt=""
          draggable={false}
          className="h-full w-full object-contain"
          style={{ filter: "drop-shadow(0 3px 6px rgba(48, 32, 92, 0.28))" }}
        />
      ) : (
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-full w-full"
          style={{ filter: "drop-shadow(0 3px 6px rgba(48, 32, 92, 0.28))" }}
        >
          <circle cx="12" cy="12" r="11" fill="#5B47C9" />
          <path
            fill="#FFFFFF"
            d="M11.944 17.97L4.58 13.62 11.943 24l7.37-10.38-7.372 4.35h.003zM12.056 0L4.69 12.223l7.365 4.354 7.365-4.35L12.056 0z"
          />
        </svg>
      )}
    </span>
  );
}
