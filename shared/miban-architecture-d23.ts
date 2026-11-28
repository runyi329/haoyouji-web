import {
  benefitApplies, isCoupon, scopeNames, scopeText, valueText,
  type BenefitPricingLine, type BenefitResult, type CatalogProduct, type Rule,
} from "./miban-benefits";

/** Describes the already implemented algorithm, not a new entitlement or subsidy.
 * A different refund policy requires approved business implementation and a new
 * version; never edit the meaning of this version or rewrite a usage snapshot. */
export const MIBAN_D23_POLICY = Object.freeze({
  version: "automatic-best-full-cancellation-v1" as const,
  selection: "automatic_best" as const,
  thresholdBasis: "covered_before_benefits_excluding_shipping" as const,
  maxCoupons: 1 as const,
  equalPriceConsumesCoupon: false as const,
  restoration: "all_linked_orders_cancelled_once" as const,
  partialRefundRestores: false as const,
  shippedFullRefundRestores: false as const,
  extendOriginalValidity: false as const,
  collectOtherChildOrderDifference: false as const,
});
export type MibanD23Rule = Omit<Rule, "note">;
export type MibanD23RuleExplanation = {
  ruleId: string;
  ruleVersion: number;
  kind: Rule["kind"];
  name: string;
  scope: string;
  value: string;
  thresholdCents: string;
  coveredOriginalCents: string | null;
  originalStarts: string;
  originalEnds: string;
  selected: boolean;
};
export type MibanD23Explanation = {
  policyVersion: typeof MIBAN_D23_POLICY.version;
  rules: MibanD23RuleExplanation[];
  notes: string[];
};

export function mibanD23PolicyNotes(): string[] {
  return [
    "自动择优，无需手选券。同一覆盖范围优惠互斥，不叠加；券替代覆盖范围内的活动价、专属折扣或专属价，范围外仍择优。",
    `每次结算最多使用${MIBAN_D23_POLICY.maxCoupons}张券；与不使用券的最优方案同价时不消耗券。`,
    "满减门槛按该券适用范围内、优惠前商品金额计算，不含运费；不是优惠后应付，也不是无关商品的整车金额。",
    "同次结算的全部关联订单（含整车子单或全年月份）取消后恢复一次；只取消部分子单不恢复。",
    "已发货的部分退款、退货退款及全量退货退款不自动返券；不默默追收其他子单优惠差额。",
    "恢复不延长原有效期；已过期券恢复后仍不可用。",
  ];
}

/** Uses the real saved rule only; no internal note, invented benefit or catalog. */
export function mibanD23RuleExplanation(
  rule: MibanD23Rule,
  products: CatalogProduct[] = [],
): MibanD23RuleExplanation {
  if (!rule.id || !Number.isSafeInteger(rule.version) || rule.version < 1 ||
      !Number.isFinite(rule.threshold) || rule.threshold < 0 ||
      !Number.isSafeInteger(Math.round(rule.threshold * 100))) {
    throw new Error("优惠说明规则资料不完整");
  }
  return {
    ruleId: rule.id, ruleVersion: rule.version, kind: rule.kind, name: rule.name,
    scope: rule.scope === "all" ? scopeNames.all : scopeText(rule, products),
    value: valueText(rule), thresholdCents: String(Math.round(rule.threshold * 100)),
    coveredOriginalCents: null, originalStarts: rule.starts,
    originalEnds: rule.ends, selected: false,
  };
}

/** Called on the server's resolved pricing lines and actual calculation result.
 * Monetary units here are existing bounded CNY quote cents, NOT wallet assets;
 * use BigInt to sum, serialize as strings, never convert asset/entry IDs. */
export function buildMibanD23Explanation(
  rules: Rule[], lines: BenefitPricingLine[], result: BenefitResult,
  products: CatalogProduct[] = [],
): MibanD23Explanation {
  const selected = new Set(result.consumedRuleIds);
  if (selected.size !== result.consumedRuleIds.length ||
      [...selected].some(id => !rules.some(rule => rule.id === id)) ||
      (result.couponId && !selected.has(result.couponId)) ||
      rules.filter(rule => selected.has(rule.id) && isCoupon(rule)).length > 1) {
    throw new Error("优惠说明与真实核销规则不一致");
  }
  const explanations = rules.filter(rule => selected.has(rule.id)).map(rule => {
    const item = mibanD23RuleExplanation(rule, products);
    let covered = BigInt(0);
    for (const line of lines.filter(line => benefitApplies(rule, line))) {
      const cents = Math.round(line.priceCny * 100);
      if (!Number.isSafeInteger(cents) || cents <= 0 ||
          !Number.isSafeInteger(line.quantity) || line.quantity <= 0) {
        throw new Error("优惠说明商品计算基数无效");
      }
      covered += BigInt(cents) * BigInt(line.quantity);
    }
    return { ...item, coveredOriginalCents: covered.toString(), selected: true };
  });
  return { policyVersion: MIBAN_D23_POLICY.version, rules: explanations, notes: mibanD23PolicyNotes() };
}

export function mibanD23CnyCentsText(value: string): string {
  if (!/^\d+$/.test(value)) throw new Error("优惠说明分金额格式无效");
  const cents = BigInt(value);
  return `${cents / BigInt(100)}.${(cents % BigInt(100)).toString().padStart(2, "0")}`;
}

export function mibanD23RuleNote(item: MibanD23RuleExplanation): string {
  const threshold = item.kind === "threshold"
    ? `门槛¥${mibanD23CnyCentsText(item.thresholdCents)}，以本券范围优惠前商品金额计算，不含运费。`
    : item.kind === "cash" ? "立减仅针对本券适用范围，不含运费。" : "仅在适用范围内择优，不与同范围优惠叠加。";
  const covered = item.coveredOriginalCents == null ? "" :
    `本次覆盖范围优惠前商品金额¥${mibanD23CnyCentsText(item.coveredOriginalCents)}。`;
  return `${item.name} · ${item.value} · ${item.scope}；${threshold}${covered}原有效期：${item.originalStarts || "未提供起日"} 至 ${item.originalEnds || "无固定结束日"}。`;
}

/** Old snapshots get unknown, never today's policy presented as their old promise. */
export function readMibanD23FrozenExplanation(value: unknown): MibanD23Explanation | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<MibanD23Explanation>;
  if (item.policyVersion !== MIBAN_D23_POLICY.version || !Array.isArray(item.rules) || !Array.isArray(item.notes) ||
      item.notes.length !== mibanD23PolicyNotes().length ||
      !item.notes.every((text, i) => text === mibanD23PolicyNotes()[i])) return null;
  if (!item.rules.every(rule => rule && typeof rule.ruleId === "string" &&
      Number.isSafeInteger(rule.ruleVersion) && rule.ruleVersion > 0 &&
      ["rate", "price", "cash", "threshold"].includes(rule.kind) &&
      [rule.name, rule.scope, rule.value, rule.originalStarts, rule.originalEnds].every(text => typeof text === "string") &&
      typeof rule.thresholdCents === "string" && /^\d+$/.test(rule.thresholdCents) &&
      (rule.coveredOriginalCents === null || typeof rule.coveredOriginalCents === "string" && /^\d+$/.test(rule.coveredOriginalCents)) &&
      rule.selected === true)) return null;
  if (new Set(item.rules.map(rule => rule.ruleId)).size !== item.rules.length ||
      item.rules.filter(rule => isCoupon(rule)).length > 1) return null;
  return item as MibanD23Explanation;
}
