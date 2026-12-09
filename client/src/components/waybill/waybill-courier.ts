/**
 * 商城发货通用：快递单号归一化与快递公司识别。
 *
 * 快递单上的条形码通常只包含运单号本身，并不携带快递公司字段。
 * 纯数字运单号（顺丰、中通、圆通、申通、韵达等）格式高度重叠，
 * 仅凭号码无法可靠区分，因此这里只对带明确字母前缀/后缀的单号做自动识别；
 * 其余单号保留原样，由管理员在下拉框中手动选择快递公司，避免误判。
 */

export type WaybillCourier = {
  /** 内部稳定代码，用于测试与后续物流接口映射 */
  code: string;
  /** 展示名称 */
  name: string;
};

export const WAYBILL_COURIERS: WaybillCourier[] = [
  { code: "SF", name: "顺丰速运" },
  { code: "ZTO", name: "中通快递" },
  { code: "YTO", name: "圆通速递" },
  { code: "STO", name: "申通快递" },
  { code: "YD", name: "韵达快递" },
  { code: "JT", name: "极兔速递" },
  { code: "JD", name: "京东物流" },
  { code: "EMS", name: "中国邮政EMS" },
  { code: "DP", name: "德邦快递" },
];

const COURIER_BY_CODE = new Map(WAYBILL_COURIERS.map((courier) => [courier.code, courier]));

/** 仅保留运单号字符：去掉空格、换行与常见分隔符，统一大写。 */
function cleanWaybill(value: string): string {
  return String(value || "")
    .replace(/\s+/g, "")
    .replace(/[^0-9A-Za-z-]/g, "")
    .toUpperCase();
}

/** 二维码偶尔会写入查询链接，优先从常见参数名或链接文本中提取运单号。 */
function extractFromUrl(text: string): string {
  if (!/^https?:\/\//i.test(text)) return "";
  try {
    const url = new URL(text);
    for (const key of ["nu", "num", "no", "bill", "waybill", "tracking", "trackingNo", "mailNo", "number"]) {
      const value = url.searchParams.get(key);
      if (value) {
        const cleaned = cleanWaybill(value);
        if (cleaned) return cleaned;
      }
    }
  } catch {
    /* 非法链接继续按文本提取 */
  }
  const match = text.match(/(?:SF|JD|JT|YT|ZTO|STO|YD|DP|DBL|EMS)[A-Z0-9]{8,20}/i);
  return match ? cleanWaybill(match[0]) : "";
}

/**
 * 归一化扫码/手输结果。
 * 链接无法提取有效单号时返回空字符串，避免把整条 URL 填进物流单号。
 */
export function normalizeWaybill(raw: string): string {
  const text = String(raw || "").trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return extractFromUrl(text);
  return cleanWaybill(text);
}

const DETECTION_RULES: Array<{ code: string; pattern: RegExp }> = [
  { code: "SF", pattern: /^SF\d{10,18}$/ },
  { code: "JD", pattern: /^JD[A-Z0-9]{8,22}$/ },
  { code: "JT", pattern: /^JT\d{10,18}$/ },
  { code: "YTO", pattern: /^YT\d{10,18}$/ },
  { code: "ZTO", pattern: /^ZTO\d{10,18}$/ },
  { code: "STO", pattern: /^STO\d{10,18}$/ },
  { code: "YD", pattern: /^YD\d{10,18}$/ },
  { code: "DP", pattern: /^(?:DP|DBL)[A-Z0-9]{8,22}$/ },
  { code: "EMS", pattern: /^(?:EMS\d{9,18}|[A-Z]{2}\d{9}CN)$/ },
];

/**
 * 根据运单号识别快递公司。
 * 纯数字或规则不明确的单号返回 null，不猜测。
 */
export function detectWaybillCourier(raw: string): WaybillCourier | null {
  const code = normalizeWaybill(raw);
  if (!code) return null;
  for (const rule of DETECTION_RULES) {
    if (rule.pattern.test(code)) return COURIER_BY_CODE.get(rule.code) || null;
  }
  return null;
}
