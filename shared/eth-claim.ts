/**
 * ETH 时间认领：前后端共享的规则、参数与展示计算。
 * 规则依据：《ETH 时间认领：规则书与前端开发规格》v1.0。
 * 所有业务参数统一来自 eth_claim_config 表，前端不得硬编码；
 * 本文件仅提供默认值与后台保存时的校验。
 *
 * 计价单位：U（USDT）。时间单位：U·天。
 * 精确计算在后端以 1e-8 最小单位（bigint）完成，本文件的 calcClaim 仅用于展示。
 */

export const ETH_CLAIM_LEDGER_ID = 52;
export const ETH_CLAIM_UNIT = 'U';

export type EthClaimStatus = 'active' | 'full_paid' | 'sold' | 'settled' | 'terminated' | 'closed';
export type EthClaimTier = 'standard' | 'experience';
export type EthClaimEntryType = 'entry' | 'pay' | 'sale' | 'withdraw' | 'terminate';
export type EthClaimPriceSourceId = 'binance' | 'gate' | 'lbank' | 'okx' | 'coinbase';

export const ETH_CLAIM_PRICE_SOURCE_LABEL: Record<EthClaimPriceSourceId, string> = {
  binance: 'Binance',
  gate: 'Gate.io',
  lbank: 'LBank',
  okx: 'OKX',
  coinbase: 'Coinbase',
};

export const ETH_CLAIM_STATUS_LABEL: Record<EthClaimStatus, string> = {
  active: '对拼期',
  full_paid: '单向期',
  sold: '已卖出',
  settled: '时间还清',
  terminated: '已终止',
  closed: '已关闭',
};

export const ETH_CLAIM_ENTRY_TYPE_LABEL: Record<EthClaimEntryType, string> = {
  entry: '入场',
  pay: '付款',
  sale: '卖出',
  withdraw: '提现',
  terminate: '终止',
};

export const ETH_CLAIM_TIER_LABEL: Record<EthClaimTier, string> = {
  standard: '标准档',
  experience: '体验档',
};

export interface EthClaimQtyTier {
  min: number;
  max: number;
  entryPct: string;
}

export interface EthClaimConfig {
  product: {
    settleTimeUtc: string;
    minPay: string;
    withdrawMin: string;
    /** null 表示无上限 */
    maxPay: string | null;
    autoSettleAfterDays: number | null;
  };
  tiers: {
    standard: { entryPct: string; maxQty: number };
    experience: { entryPct: string; maxQty: number };
  };
  /** 标准档数量分档，闭区间，按顺序取第一个命中档；超出末档上限时沿用末档比例。 */
  qtyTiers: EthClaimQtyTier[];
  safetyLine: { enabled: boolean; mode: 'autoTerminate' };
  price: {
    sources: EthClaimPriceSourceId[];
    aggregate: 'median';
    /** 单源价格偏离中位数的比例阈值，如 "0.02" 表示 2% */
    pauseDeviationPct: string;
    /** 可用源数量低于该值时暂停认领与结算 */
    minSources: number;
  };
  risk: {
    realHedgeRatio: string;
    reservePctMin: string;
    reservePctMax: string;
    /** 平台标准档认领总数量上限（个），0 表示不限 */
    platformMaxClaims: number;
    /** 单客户标准档未关闭认领合计上限（个），0 表示不限 */
    singleStandardMaxQty: number;
    dailyReconcile: boolean;
    kycRequired: boolean;
  };
  access: {
    /** 单客户体验档未关闭认领合计上限（个） */
    experienceMaxPerUser: number;
  };
}

export const DEFAULT_ETH_CLAIM_CONFIG: EthClaimConfig = {
  product: {
    settleTimeUtc: '00:00',
    minPay: '1',
    withdrawMin: '1',
    maxPay: null,
    autoSettleAfterDays: null,
  },
  tiers: {
    standard: { entryPct: '0.10', maxQty: 100 },
    experience: { entryPct: '0.01', maxQty: 2 },
  },
  qtyTiers: [
    { min: 1, max: 5, entryPct: '0.10' },
    { min: 5, max: 20, entryPct: '0.15' },
    { min: 20, max: 50, entryPct: '0.20' },
    { min: 50, max: 100, entryPct: '0.30' },
  ],
  safetyLine: { enabled: true, mode: 'autoTerminate' },
  price: {
    sources: ['binance', 'gate', 'lbank', 'okx', 'coinbase'],
    aggregate: 'median',
    pauseDeviationPct: '0.02',
    minSources: 3,
  },
  risk: {
    realHedgeRatio: '1',
    reservePctMin: '0.20',
    reservePctMax: '0.30',
    platformMaxClaims: 0,
    singleStandardMaxQty: 0,
    dailyReconcile: true,
    kycRequired: false,
  },
  access: {
    experienceMaxPerUser: 2,
  },
};

export function cloneDefaultEthClaimConfig(): EthClaimConfig {
  return JSON.parse(JSON.stringify(DEFAULT_ETH_CLAIM_CONFIG)) as EthClaimConfig;
}

// ── 数值解析 ──────────────────────────────────────────────────────────────

const DECIMAL_RE = /^(?:0|[1-9]\d{0,17})(?:\.\d{1,8})?$/;
const PCT_RE = /^(?:0(?:\.\d{1,6})?|1(?:\.0{1,6})?)$/;

export function isDecimalText(value: unknown, maxDigits = 8): value is string {
  if (typeof value !== 'string') return false;
  if (maxDigits !== 8) {
    const re = new RegExp(`^(?:0|[1-9]\\d{0,17})(?:\\.\\d{1,${maxDigits}})?$`);
    return re.test(value);
  }
  return DECIMAL_RE.test(value);
}

export function isPctText(value: unknown): value is string {
  return typeof value === 'string' && PCT_RE.test(value);
}

/** 比例文本转万分比整数，如 "0.10" → 1000。 */
export function pctToBps(pct: string): number {
  const [intPart, fracPart = ''] = pct.split('.');
  const frac = (fracPart + '000000').slice(0, 6);
  const whole = Number(intPart) || 0;
  return Math.round(whole * 10000 + Number(frac) / 100);
}

export function bpsToPct(bps: number): string {
  const whole = Math.floor(bps / 10000);
  const frac = String(bps % 10000).padStart(4, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

export function decimalToNumber(value: string | number | null | undefined): number {
  if (value == null) return 0;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function isPositiveInteger(value: unknown, min = 1, max = 1_000_000): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

// ── 配置校验 ──────────────────────────────────────────────────────────────

function pickObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function pickDecimal(obj: Record<string, unknown>, key: string, fallback: string, errors: string[], label: string): string {
  const value = obj[key];
  if (isDecimalText(value)) return value;
  if (value === undefined) return fallback;
  errors.push(`${label}格式无效`);
  return fallback;
}

function pickPct(obj: Record<string, unknown>, key: string, fallback: string, errors: string[], label: string): string {
  const value = obj[key];
  if (isPctText(value)) return value;
  if (value === undefined) return fallback;
  errors.push(`${label}须为 0 到 1 之间的小数`);
  return fallback;
}

function pickInt(obj: Record<string, unknown>, key: string, fallback: number, min: number, max: number, errors: string[], label: string): number {
  const value = obj[key];
  if (isPositiveInteger(value, min, max)) return value;
  if (value === undefined) return fallback;
  errors.push(`${label}须为 ${min}–${max} 的整数`);
  return fallback;
}

export function validateEthClaimConfig(input: unknown): { config: EthClaimConfig; errors: string[] } {
  const errors: string[] = [];
  const def = DEFAULT_ETH_CLAIM_CONFIG;
  const root = pickObject(input);

  const productIn = pickObject(root.product);
  let maxPay: string | null = null;
  if (productIn.maxPay !== null && productIn.maxPay !== undefined && productIn.maxPay !== '') {
    if (isDecimalText(productIn.maxPay) && Number(productIn.maxPay) > 0) maxPay = productIn.maxPay;
    else errors.push('单笔付款上限格式无效（留空表示不限）');
  }
  const settleTimeRaw = typeof productIn.settleTimeUtc === 'string' ? productIn.settleTimeUtc : def.product.settleTimeUtc;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(settleTimeRaw)) errors.push('结算时间须为 UTC 的 HH:mm');
  let autoSettleAfterDays: number | null = null;
  if (productIn.autoSettleAfterDays !== null && productIn.autoSettleAfterDays !== undefined) {
    if (isPositiveInteger(productIn.autoSettleAfterDays, 1, 36500)) autoSettleAfterDays = productIn.autoSettleAfterDays;
    else errors.push('自动结算天数须为正整数或留空');
  }
  const product = {
    settleTimeUtc: /^([01]\d|2[0-3]):[0-5]\d$/.test(settleTimeRaw) ? settleTimeRaw : def.product.settleTimeUtc,
    minPay: pickDecimal(productIn, 'minPay', def.product.minPay, errors, '单笔最低付款'),
    withdrawMin: pickDecimal(productIn, 'withdrawMin', def.product.withdrawMin, errors, '最低提现金额'),
    maxPay,
    autoSettleAfterDays,
  };

  const tiersIn = pickObject(root.tiers);
  const stdIn = pickObject(tiersIn.standard);
  const expIn = pickObject(tiersIn.experience);
  const tiers = {
    standard: {
      entryPct: pickPct(stdIn, 'entryPct', def.tiers.standard.entryPct, errors, '标准档基础入场比例'),
      maxQty: pickInt(stdIn, 'maxQty', def.tiers.standard.maxQty, 1, 100000, errors, '标准档单笔最大数量'),
    },
    experience: {
      entryPct: pickPct(expIn, 'entryPct', def.tiers.experience.entryPct, errors, '体验档入场比例'),
      maxQty: pickInt(expIn, 'maxQty', def.tiers.experience.maxQty, 1, 100000, errors, '体验档单笔最大数量'),
    },
  };
  if (pctToBps(tiers.standard.entryPct) <= 0) errors.push('标准档基础入场比例须大于 0');
  if (pctToBps(tiers.experience.entryPct) <= 0) errors.push('体验档入场比例须大于 0');

  let qtyTiers: EthClaimQtyTier[] = [];
  if (root.qtyTiers === undefined) {
    qtyTiers = def.qtyTiers.map(t => ({ ...t }));
  } else if (!Array.isArray(root.qtyTiers)) {
    errors.push('数量档位须为列表');
  } else {
    root.qtyTiers.forEach((item, index) => {
      const row = pickObject(item);
      const label = `数量档位第 ${index + 1} 行`;
      if (!isPositiveInteger(row.min, 1, 100000) || !isPositiveInteger(row.max, 1, 100000)) {
        errors.push(`${label}数量区间无效`);
        return;
      }
      if ((row.max as number) < (row.min as number)) {
        errors.push(`${label}上限须不小于下限`);
        return;
      }
      if (!isPctText(row.entryPct)) {
        errors.push(`${label}入场比例须为 0 到 1 之间的小数`);
        return;
      }
      if (pctToBps(row.entryPct) <= 0) {
        errors.push(`${label}入场比例须大于 0`);
        return;
      }
      qtyTiers.push({ min: row.min as number, max: row.max as number, entryPct: row.entryPct });
    });
    qtyTiers.sort((a, b) => a.min - b.min);
  }

  const safetyIn = pickObject(root.safetyLine);
  const safetyLine = {
    enabled: typeof safetyIn.enabled === 'boolean' ? safetyIn.enabled : def.safetyLine.enabled,
    mode: 'autoTerminate' as const,
  };

  const priceIn = pickObject(root.price);
  let sources: EthClaimPriceSourceId[] = def.price.sources.slice();
  if (Array.isArray(priceIn.sources)) {
    const allowed = Object.keys(ETH_CLAIM_PRICE_SOURCE_LABEL) as EthClaimPriceSourceId[];
    const next: EthClaimPriceSourceId[] = [];
    for (const item of priceIn.sources) {
      if (typeof item === 'string' && (allowed as string[]).includes(item) && !next.includes(item as EthClaimPriceSourceId)) {
        next.push(item as EthClaimPriceSourceId);
      }
    }
    if (next.length === 0) errors.push('行情源至少选择 1 家');
    else sources = next;
  }
  const minSources = pickInt(priceIn, 'minSources', def.price.minSources, 1, 5, errors, '最少可用行情源');
  if (minSources > sources.length) errors.push('最少可用行情源不能多于已选行情源');
  const price = {
    sources,
    aggregate: 'median' as const,
    pauseDeviationPct: pickPct(priceIn, 'pauseDeviationPct', def.price.pauseDeviationPct, errors, '单源偏差暂停阈值'),
    minSources,
  };

  const riskIn = pickObject(root.risk);
  const risk = {
    realHedgeRatio: pickDecimal(riskIn, 'realHedgeRatio', def.risk.realHedgeRatio, errors, '真实 ETH 仓位比例'),
    reservePctMin: pickPct(riskIn, 'reservePctMin', def.risk.reservePctMin, errors, '准备金比例下限'),
    reservePctMax: pickPct(riskIn, 'reservePctMax', def.risk.reservePctMax, errors, '准备金比例上限'),
    platformMaxClaims: pickInt(riskIn, 'platformMaxClaims', def.risk.platformMaxClaims, 0, 10_000_000, errors, '平台认领总数量上限（0 为不限）'),
    singleStandardMaxQty: pickInt(riskIn, 'singleStandardMaxQty', def.risk.singleStandardMaxQty, 0, 10_000_000, errors, '单客户标准档上限（0 为不限）'),
    dailyReconcile: typeof riskIn.dailyReconcile === 'boolean' ? riskIn.dailyReconcile : def.risk.dailyReconcile,
    kycRequired: typeof riskIn.kycRequired === 'boolean' ? riskIn.kycRequired : def.risk.kycRequired,
  };
  if (decimalToNumber(risk.reservePctMin) > decimalToNumber(risk.reservePctMax)) {
    errors.push('准备金比例下限不能高于上限');
  }

  const accessIn = pickObject(root.access);
  const access = {
    experienceMaxPerUser: pickInt(accessIn, 'experienceMaxPerUser', def.access.experienceMaxPerUser, 0, 100000, errors, '单客户体验档上限'),
  };

  return { config: { product, tiers, qtyTiers, safetyLine, price, risk, access }, errors };
}

export function normalizeEthClaimConfig(raw: unknown): EthClaimConfig {
  const parsed = typeof raw === 'string' ? safeJsonParse(raw) : raw;
  return validateEthClaimConfig(parsed).config;
}

function safeJsonParse(raw: string): unknown {
  try { return JSON.parse(raw); } catch { return null; }
}

/** 标准档按数量档位取入场比例；体验档使用固定比例。返回万分比整数。 */
export function resolveEntryBps(config: Pick<EthClaimConfig, "tiers" | "qtyTiers">, tier: EthClaimTier, qty: number): number {
  if (tier === 'experience') return pctToBps(config.tiers.experience.entryPct);
  for (const row of config.qtyTiers) {
    if (qty >= row.min && qty <= row.max) return pctToBps(row.entryPct);
  }
  if (config.qtyTiers.length > 0 && qty > config.qtyTiers[config.qtyTiers.length - 1].max) {
    return pctToBps(config.qtyTiers[config.qtyTiers.length - 1].entryPct);
  }
  return pctToBps(config.tiers.standard.entryPct);
}

// ── 展示计算（calcClaim） ─────────────────────────────────────────────────

export interface EthClaimCalcInput {
  p0: number | string;
  qty: number;
  status: EthClaimStatus;
  totalPaid: number | string;
  balance: number | string;
  companyTime: number | string;
  clientTime: number | string;
  ctFrozen: boolean | number;
  price: number | string | null;
  terminatedPrice?: number | string | null;
}

export interface EthClaimCalcResult {
  target: number;
  gap: number;
  equity: number;
  progress: number;
  settleDays: number | null;
  canWithdraw: boolean;
  withdrawable: number;
  safetyPrice: number | null;
  safetyDropPct: number | null;
  holding: boolean;
  ctFrozen: boolean;
}

const EPS = 1e-8;

function positive(value: number): number {
  return value > 0 ? value : 0;
}

export function calcClaim(input: EthClaimCalcInput): EthClaimCalcResult {
  const p0 = decimalToNumber(input.p0);
  const qty = Number(input.qty) || 0;
  const totalPaid = decimalToNumber(input.totalPaid);
  const balance = decimalToNumber(input.balance);
  const companyTime = decimalToNumber(input.companyTime);
  const clientTime = decimalToNumber(input.clientTime);
  const price = input.price == null ? null : decimalToNumber(input.price);
  const terminatedPrice = input.terminatedPrice == null ? null : decimalToNumber(input.terminatedPrice);
  const target = p0 * qty;
  const gap = positive(companyTime - clientTime);
  const ctFrozen = Boolean(input.ctFrozen) || input.status !== 'active';
  const holding = input.status === 'active' || input.status === 'full_paid';
  const soldLike = input.status === 'sold' || input.status === 'settled' || input.status === 'closed';
  const terminated = input.status === 'terminated';

  let equity: number;
  if (terminated) {
    equity = positive(balance + (terminatedPrice ?? 0) * qty - target);
  } else if (soldLike) {
    equity = positive(balance - target);
  } else {
    equity = positive(balance + ((price ?? p0) - p0) * qty);
  }

  const progress = target > 0 ? Math.min(totalPaid / target, 1) : 0;
  const settleDays = ctFrozen && gap > EPS && balance > EPS ? gap / balance : null;
  const canWithdraw = terminated || (ctFrozen && gap <= EPS);
  const withdrawable = terminated
    ? positive(balance + (terminatedPrice ?? 0) * qty - target)
    : canWithdraw
      ? positive(balance - target)
      : 0;
  const safetyPrice = input.status === 'active' && qty > 0 ? p0 - balance / qty : null;
  const safetyDropPct = safetyPrice != null && p0 > 0 ? 1 - safetyPrice / p0 : null;

  return {
    target,
    gap,
    equity,
    progress,
    settleDays,
    canWithdraw,
    withdrawable,
    safetyPrice,
    safetyDropPct,
    holding,
    ctFrozen,
  };
}

export function statusMessage(status: EthClaimStatus, settleDays: number | null, gap: number): string {
  switch (status) {
    case 'active':
      return '可随时追加资金，扩大拥有比例';
    case 'full_paid':
      return settleDays != null ? `本金已还清，还差${daysPhrase(settleDays)}时间费` : '本金已还清，等待每日结算';
    case 'sold':
      if (gap <= EPS) return '卖出款留在公司抵扣时间，时间费即将还清';
      return settleDays != null ? `卖出款留在公司抵扣时间，还差${daysPhrase(settleDays)}` : '卖出款留在公司抵扣时间';
    case 'settled':
      return '时间已还清，可提现';
    case 'terminated':
      return '认领已结束';
    case 'closed':
      return '认领已关闭';
    default:
      return '';
  }
}

export function formatDays(days: number): string {
  if (!Number.isFinite(days) || days <= 0) return '0';
  const rounded = Math.round(days * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function daysPhrase(days: number): string {
  if (days < 1) return '1 天内';
  return `约 ${formatDays(days)} 天`;
}

// ── 展示格式化 ────────────────────────────────────────────────────────────

export function formatAmount(value: number | string | null | undefined, digits = 2): string {
  const n = decimalToNumber(value);
  const fixed = n.toFixed(digits);
  const [intPart, fracPart] = fixed.split('.');
  const withSep = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fracPart ? `${withSep}.${fracPart}` : withSep;
}

/** 大数（时间）压缩：保留 2 位小数，千分位。 */
export function formatTime(value: number | string | null | undefined): string {
  return formatAmount(value, 2);
}

export function formatPct(value: number | null | undefined, digits = 2, signed = false): string {
  if (value == null || !Number.isFinite(value)) return '--';
  const pct = value * 100;
  const sign = signed && pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(digits)}%`;
}

export function formatUtcDate(ms: number | null | undefined): string {
  if (!ms) return '--';
  const d = new Date(Number(ms));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatLocalDateTime(ms: number | null | undefined): string {
  if (!ms) return '--';
  const d = new Date(Number(ms));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatUtcDateTime(ms: number | null | undefined): string {
  if (!ms) return '--';
  const d = new Date(Number(ms));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}
