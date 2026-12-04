/** 商品参加米伴 × 以太坊活动时的红色斜边条：贴住容器边角，文字沿斜边方向。 */
export function MibanEthActivityBadge({
  size = 88,
  className = "",
  corner = "top-right",
}: {
  size?: number;
  className?: string;
  corner?: "top-left" | "top-right";
}) {
  const isRight = corner === "top-right";
  const bandWidth = Math.round(size * 1.5);
  const bandHeight = Math.max(16, Math.round(size * 0.26));
  const fontSize = Math.max(10, Math.round(size * 0.15));
  return (
    <span
      role="img"
      aria-label="参加米伴 × 以太坊活动"
      data-testid="miban-eth-activity-badge"
      className={`pointer-events-none absolute top-0 z-30 select-none ${isRight ? "right-0" : "left-0"} ${className}`}
      style={{ width: size, height: size, overflow: "hidden" }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "25%",
          left: isRight ? "75%" : "25%",
          width: bandWidth,
          height: bandHeight,
          transform: `translate(-50%,-50%) rotate(${isRight ? 45 : -45}deg)`,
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
