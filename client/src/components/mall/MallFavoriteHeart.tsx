import type { MouseEvent } from "react";
import { Heart } from "lucide-react";

/**
 * 商城通用收藏爱心。
 *
 * 只负责统一视觉与点击行为，不绑定具体商城的数据接口：
 * 米伴、牙伴等复用米伴收藏表，旺咔使用自己的收藏表。
 * 这样以后新增商城时，只需接入各自的数据源，爱心外观和交互保持一致。
 */
export function MallFavoriteHeart({
  lit,
  pending = false,
  onClick,
  size = 14,
  className = "",
  activeColor = "#E53935",
  emptyColor = "#9CA3AF",
  label,
}: {
  lit: boolean;
  pending?: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  size?: number;
  className?: string;
  activeColor?: string;
  emptyColor?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label || (lit ? "取消收藏" : "收藏商品")}
      aria-pressed={lit}
      disabled={pending}
      className={`grid place-items-center rounded-full shadow-sm active:scale-95 disabled:opacity-70 ${className}`}
      style={{
        background: "rgba(255,255,255,0.94)",
        color: lit ? activeColor : emptyColor,
      }}
    >
      <Heart
        size={size}
        strokeWidth={lit ? 2.2 : 1.9}
        fill={lit ? "currentColor" : "none"}
      />
    </button>
  );
}
