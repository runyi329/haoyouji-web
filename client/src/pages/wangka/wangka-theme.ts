/**
 * 旺咔宠物食品商城 - 视觉主题与通用工具
 *
 * 色系取自米伴「旺咔限时」品牌：玫瑰粉 #B83367、暖米白 #FFF9F3、可可棕 #653A49。
 * 在保持品牌识别的前提下加入薄荷绿作为清爽点缀，整体走干净、轻量的宠物生活店风格。
 */
export const WK = {
  primary: "#B83367",
  primaryDark: "#8E2450",
  primarySoft: "#FBEAF1",
  accent: "#3E9E8F",
  accentSoft: "#E8F5F1",
  ink: "#4A2B38",
  text: "#653A49",
  muted: "#9C6A74",
  subtle: "#B4969E",
  line: "#F0DDE4",
  canvas: "#FFF9F3",
  paper: "#FFFFFF",
  success: "#2E9E6B",
  successSoft: "#E9F7F0",
  warning: "#C77A1E",
  warningSoft: "#FDF3E2",
  danger: "#C94B4B",
  dangerSoft: "#FCEBEB",
  blue: "#5B8FB9",
  blueSoft: "#EDF5FB",
} as const;

export const WK_BASE = "/p/proj_cg22u3";
export const WK_BRAND = "旺咔";
// 跟随当前访问域名（避免 www / 非 www 混用）
export const WK_PUBLIC_ORIGIN = typeof window !== "undefined" ? window.location.origin : "https://jiangyuchen.cn";
export const WK_BRAND_LOGO = "/icons/chongban-logo-symbol-v3.webp";
export const WK_BRAND_CARD = "/miban-wangka/wangka-real-products-abundant-ingredients-v9.webp";
/** 首页宠物相册横幅比例，固定为 16:9，手机上高度适中。 */
export const WK_BANNER_ASPECT = 16 / 9;

export function wkPath(sub = "") {
  if (!sub || sub === "/") return WK_BASE;
  return `${WK_BASE}${sub.startsWith("/") ? sub : `/${sub}`}`;
}

export function money(value: unknown): string {
  const number = Number(value || 0);
  return `¥${number.toFixed(2)}`;
}

/** 账本场景：金额数字在前，人民币符号放在最后。 */
export function moneySuffix(value: unknown): string {
  const number = Number(value || 0);
  return `${number.toFixed(2)}¥`;
}

export function formatDate(value: unknown, withTime = false): string {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  };
  return new Intl.DateTimeFormat("zh-CN", options).format(date).replace(/\//g, "-");
}

export function petAge(birthday: string): string {
  if (!birthday) return "";
  const born = new Date(`${birthday}T00:00:00+08:00`);
  if (Number.isNaN(born.getTime())) return "";
  const now = new Date();
  let months = (now.getFullYear() - born.getFullYear()) * 12 + (now.getMonth() - born.getMonth());
  if (now.getDate() < born.getDate()) months -= 1;
  if (months < 0) return "";
  if (months < 12) return `${months}个月`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${years}岁${rest}个月` : `${years}岁`;
}

export function petAgeFromBirthYear(birthday: string): string {
  const match = String(birthday || "").match(/^(\d{4})/);
  if (!match) return "";
  const year = Number(match[1]);
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(year) || year < 1900 || year > currentYear) return "";
  const age = currentYear - year;
  return age <= 0 ? "未满1岁" : `${age}岁`;
}

export const ORDER_STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  pending_payment: { label: "待付款", color: "#C77A1E", bg: "#FDF3E2" },
  proof_submitted: { label: "待确认收款", color: "#5B8FB9", bg: "#EDF5FB" },
  paid: { label: "待发货", color: "#8E2450", bg: "#FBEAF1" },
  refund_requested: { label: "取消申请中", color: "#C77A1E", bg: "#FDF3E2" },
  shipped: { label: "已发货", color: "#2E9E6B", bg: "#E9F7F0" },
  completed: { label: "已完成", color: "#9C6A74", bg: "#F6EFF2" },
  cancelled: { label: "已取消", color: "#9C6A74", bg: "#F3F0F1" },
  revoked: { label: "已撤销", color: "#C94B4B", bg: "#FCEBEB" },
};

export const SPECIES_LABEL: Record<string, string> = {
  cat: "猫咪",
  dog: "狗狗",
  other: "其他",
};

export const GENDER_LABEL: Record<string, string> = {
  male: "公",
  female: "母",
  unknown: "未知",
};

function dataUrlByteSize(dataUrl: string) {
  const base64 = dataUrl.split(",")[1] || "";
  return Math.ceil((base64.length * 3) / 4);
}

function encodePetImage(canvas: HTMLCanvasElement, quality: number) {
  const webp = canvas.toDataURL("image/webp", quality);
  // Safari 旧版本不支持 WebP 编码时会静默返回 PNG，体积可能是 WebP 的十几倍。
  if (webp.startsWith("data:image/webp") && dataUrlByteSize(webp) <= 1.8 * 1024 * 1024) {
    return webp;
  }
  const jpeg = canvas.toDataURL("image/jpeg", Math.min(0.92, quality + 0.04));
  if (jpeg.startsWith("data:image/jpeg") && dataUrlByteSize(jpeg) <= 2.4 * 1024 * 1024) return jpeg;
  const smaller = document.createElement("canvas");
  const scale = Math.min(1, 1200 / Math.max(canvas.width, canvas.height));
  smaller.width = Math.max(1, Math.round(canvas.width * scale));
  smaller.height = Math.max(1, Math.round(canvas.height * scale));
  const context = smaller.getContext("2d");
  if (!context) return jpeg;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, smaller.width, smaller.height);
  const result = smaller.toDataURL("image/jpeg", 0.8);
  if (!result.startsWith("data:image/jpeg") || result.length < 100) {
    throw new Error("图片处理失败，请换一张照片");
  }
  return result;
}

/** 把用户选择的图片压缩到最长边 1280px，优先 WebP，Safari 不支持时回退 JPEG。 */
export async function compressPetImage(file: File, maxSide = 1280, quality = 0.86): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("图片读取失败"));
      img.src = objectUrl;
    });
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("当前浏览器无法处理图片");
    context.drawImage(image, 0, 0, width, height);
    return encodePetImage(canvas, quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
