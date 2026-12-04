import { Gem } from "lucide-react";
import "./MibanEthereumBadge.css";

type MibanEthereumBadgeProps = {
  variant?: "card" | "hero";
  className?: string;
};

/**
 * 商品参加「米伴 × 以太坊」活动的统一角标。
 * 斜切左边，红金配色，图标与文字同时说明活动内容。
 */
export function MibanEthereumBadge({
  variant = "card",
  className = "",
}: MibanEthereumBadgeProps) {
  return (
    <div
      className={`miban-eth-badge miban-eth-badge--${variant} ${className}`.trim()}
      role="img"
      aria-label="参加米伴 × 以太坊活动，购买商品赠送米单"
    >
      <span className="miban-eth-badge__icon" aria-hidden="true">
        <Gem strokeWidth={2.2} />
      </span>
      <span className="miban-eth-badge__text">
        <strong>{variant === "hero" ? "参加米伴 × 以太坊" : "米伴 × 以太坊"}</strong>
        <span>买商品赠米单</span>
      </span>
    </div>
  );
}
