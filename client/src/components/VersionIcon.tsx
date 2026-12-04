/**
 * 全站统一的版本图标。
 *
 * 已知版本使用各自品牌图（全部放在 public/icons/versions 下，避免 COS
 * 首屏延迟）；没有品牌图的版本使用统一尺寸、统一粉色底的名称首字圆形徽标，
 * 避免出现灰色通用箭头或大小不一的占位图。
 */
export const VERSION_ICONS: Record<string, string> = {
  maidong: "/maidong-switch-icon.webp",
  yaban: "/icons/versions/yaban-96.webp",
  proj_dast5v: "/icons/versions/longxia.svg",
  shebei: "/shebei-icon.webp",
  runyi: "/icons/versions/runyi-96.webp",
  proj_69hzg9: "/icons/versions/nutrition.svg",
  proj_hzxm2t: "/icons/versions/miban-96.webp",
  proj_75estu: "/icons/versions/qiban.svg",
  proj_stn4q7: "/icons/versions/ziding.svg",
  proj_cg22u3: "/icons/versions/wangka-96.webp",
};

const FALLBACK_BG = "#FFF1F5";
const FALLBACK_COLOR = "#B83367";

export function VersionIcon({
  versionKey,
  name,
  size = 24,
  src,
  className = "",
}: {
  versionKey: string;
  name: string;
  size?: number;
  /** 定制入口可以传入自己的图标，优先于 versionKey 映射。 */
  src?: string;
  className?: string;
}) {
  const image = src || VERSION_ICONS[versionKey];

  if (image) {
    return (
      <img
        src={image}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="eager"
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  const initial = name.trim().charAt(0) || "版";
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold leading-none ${className}`}
      style={{
        width: size,
        height: size,
        background: FALLBACK_BG,
        color: FALLBACK_COLOR,
        fontSize: Math.max(9, Math.round(size * 0.42)),
      }}
    >
      {initial}
    </span>
  );
}
