/**
 * 奢贝美容院商城统一视觉。
 * 与首页、医美项目长页同一体系：暖白底、近黑文字、细线分隔，酒红只用于价格与主按钮，金色用于小标签。
 * 移动端优先，直角/微圆角，不使用 emoji。
 */
import type { ReactNode } from "react";

export const BEAUTY_UI = {
  bg: "#F7F5F2",
  surface: "#FFFFFF",
  ink: "#17130F",
  sub: "#6F675F",
  faint: "#A39B92",
  line: "#E8E3DC",
  accent: "#8A1C3B",
  accentSoft: "#F6E9ED",
  gold: "#A2804C",
  /** 玫瑰粉：仅用于小面积点缀（图标、小标签、竖线、头像描边），不做大面积底色。 */
  rose: "#C8637F",
  roseSoft: "#F8EAEE",
  /** 深色底上的粉色小字（头图等）。 */
  roseOnDark: "#E7A6B7",
} as const;

export function beautyCny(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  return `¥${num.toLocaleString("zh-CN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/**
 * 列表卡专用封面：比例不是 3:4 的商品原图，统一换成 3:4 卡片图（图文完整居中）。
 * key 为原图文件名中的标识，值为 COS 卡片图地址。
 */
const BEAUTY_CARD_COVERS: Array<{ match: string; src: string }> = [
  {
    match: "red-light/triple-main",
    src: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/products/red-light/triple-card.webp?v=1",
  },
];

/** 商品列表卡图片地址：有 3:4 专用封面时用专用封面，否则用原图。 */
export function beautyProductCardImage(url: string | null | undefined): string {
  if (!url) return "";
  const hit = BEAUTY_CARD_COVERS.find((item) => url.includes(item.match));
  return hit ? hit.src : url;
}

/** 订单行规格：去掉与商品名重复的前缀，避免同一行文字重复出现。 */
export function beautySkuLine(item: { productName?: string | null; skuName?: string | null }): string {
  const sku = String(item.skuName || "").trim();
  if (!sku) return "";
  const name = String(item.productName || "").trim();
  if (!name || !sku.startsWith(name)) return sku;
  return sku.slice(name.length).replace(/^[\s·,，]+/, "").trim();
}

export function BeautyShopTopBar({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <div
      className="sticky top-0 z-30 border-b"
      style={{ background: "rgba(247,245,242,0.92)", borderColor: BEAUTY_UI.line, backdropFilter: "blur(14px)" }}
    >
      <div className="mx-auto flex h-12 max-w-lg items-center gap-1 px-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回"
          className="flex h-9 w-9 items-center justify-center rounded-full active:bg-black/5"
          style={{ color: BEAUTY_UI.ink }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <div className="min-w-0 flex-1 pl-1">
          <div className="truncate text-[15px] font-semibold leading-tight" style={{ color: BEAUTY_UI.ink }}>{title}</div>
          {subtitle ? (
            <div className="truncate text-[10px] leading-tight tracking-[0.18em]" style={{ color: BEAUTY_UI.faint }}>{subtitle}</div>
          ) : null}
        </div>
        <div className="flex items-center gap-0.5">{right}</div>
      </div>
    </div>
  );
}

export function BeautyIconButton({ label, onClick, children, badge }: { label: string; onClick?: () => void; children: ReactNode; badge?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="relative flex h-9 w-9 items-center justify-center rounded-full active:bg-black/5"
      style={{ color: BEAUTY_UI.ink }}
    >
      {children}
      {badge && badge > 0 ? (
        <span
          className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white"
          style={{ background: BEAUTY_UI.accent }}
        >
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </button>
  );
}

export function BeautySection({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-3 border-t bg-white px-4 py-4" style={{ borderColor: BEAUTY_UI.line }}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold tracking-wide" style={{ color: BEAUTY_UI.ink }}>{title}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

export function BeautyPrimaryButton({
  children,
  onClick,
  disabled,
  variant = "solid",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "solid" | "ghost" | "danger";
}) {
  const style =
    variant === "solid"
      ? { background: disabled ? "#C9C2BA" : BEAUTY_UI.ink, color: "#FFFFFF", border: "1px solid transparent" }
      : variant === "danger"
        ? { background: "transparent", color: BEAUTY_UI.accent, border: `1px solid ${BEAUTY_UI.accent}` }
        : { background: "transparent", color: BEAUTY_UI.ink, border: `1px solid ${BEAUTY_UI.line}` };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-10 w-full items-center justify-center gap-1.5 px-5 text-[14px] font-semibold tracking-wide transition-opacity active:opacity-80 disabled:opacity-70"
      style={style}
    >
      {children}
    </button>
  );
}
