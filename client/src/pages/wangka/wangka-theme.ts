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
export const WK_PUBLIC_ORIGIN = "https://www.jiangyuchen.cn";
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
  shipped: { label: "已发货", color: "#2E9E6B", bg: "#E9F7F0" },
  completed: { label: "已完成", color: "#9C6A74", bg: "#F6EFF2" },
  cancelled: { label: "已取消", color: "#9C6A74", bg: "#F3F0F1" },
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

/** 把用户选择的图片压缩到最长边 1280px 的 WebP，减少手机上传等待。 */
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
    return canvas.toDataURL("image/webp", quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
