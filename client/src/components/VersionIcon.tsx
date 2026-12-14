/**
 * 全站统一的版本图标。
 *
 * 已知版本使用各自品牌图（已统一压缩为 WebP 并存入腾讯云 COS）；
 * 没有品牌图的版本使用统一尺寸、统一粉色底的名称首字圆形徽标，
 * 避免出现灰色通用箭头或大小不一的占位图。
 */
import { useState } from "react";

export const VERSION_ICONS: Record<string, string> = {
  maidong: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/48b686536518f73d21fc9487ac21b9fc730c2b3f-160w-q94.webp",
  yaban: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/cd6a0329d94283aed22bb26a9adf6fe6a23fda7a-96w-q94.webp",
  proj_dast5v: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/fb7568053f2f730a61bff76680573fe2824ca5ea-192w-q94.webp",
  shebei: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/867672399336890c69eff445cb534db98933c99c-160w-q94.webp",
  runyi: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/db601d771b4219f7a051ab5f12bc33d005b4b67c-96w-q94.webp",
  proj_69hzg9: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/5b57a028f66e006b6cf5be510f6d90fa74aa9c7f-192w-q94.webp",
  proj_hzxm2t: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/0a78827be66e4a371f1dfc22b0e70bf13048d1c1-96w-q94.webp",
  proj_75estu: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/8a33ea8d21d4134c4f260a460f3fa6017d084b1c-192w-q94.webp",
  proj_stn4q7: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/c1fdb112780bb11b7fa3f35e0c7097b163e37bf8-192w-q94.webp",
  proj_cg22u3: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/all-images-20261206/icons/82f6f500e0475f7c7d7453f389fb4cf3d3283e99-96w-q94.webp",
  proj_6nbd4c: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-amway/amway-a-badge-192.webp",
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
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const image = src || VERSION_ICONS[versionKey];

  if (image && failedSrc !== image) {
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
        onError={() => setFailedSrc(image)}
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
