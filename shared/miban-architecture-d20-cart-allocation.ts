import type { BenefitCartItem } from "./miban-benefits";
import type { MibanPaymentAssetInput, MibanPaymentDeduction } from "./miban-wallet-payment";

/** Display projection of existing server pricing/splits; never a second money ledger. */
export type MibanD20CartAllocationInput = {
  items: BenefitCartItem[];
  benefitsQuoteToken: string;
  paymentQuoteToken: string;
  paymentAssets: MibanPaymentAssetInput[];
};
export type MibanD20AllocationLine = BenefitCartItem & {
  lineKey: string;
  productName: string;
  skuName: string;
  originalCny: string;
  totalCny: string;
  assets: MibanPaymentAssetInput[];
};
export type MibanD20AllocationGroup = {
  checkoutGroupKey: string;
  groupLabel: string;
  originalCny: string;
  totalCny: string;
  savedCny: string;
  referenceValueCny: string;
  referenceDifferenceCny: string;
  deductions: MibanPaymentDeduction[];
  lines: MibanD20AllocationLine[];
};
export type MibanD20AllocationComposition = {
  originalCny: string;
  totalCny: string;
  savedCny: string;
  deductions: MibanPaymentDeduction[];
  groups: MibanD20AllocationGroup[];
};
export type MibanD20CartAllocationQuote = MibanD20AllocationComposition & {
  version: 1;
  quotedAtMs: number;
  expiresAtMs: number;
  compositionHash: string;
  cartAllocationQuoteToken: string;
};
export const MIBAN_D20_ROUNDING_NOTICE = "子单商品金额已按服务端优惠报价计算；原币份额按同一签名支付报价确定性拆分，逐币合计等于统一扣币量。原币最小记账单位可带来人民币参考估值尾差：多子单各单绝对差小于¥0.01，整车最多¥0.01；不是额外手续费，不另加扣币，退款仍以成交原币证据为准。";

/** Non-authoritative UI comparison only. The server validates signatures/ownership. */
export function mibanD20NeedsReconfirmation(displayed: MibanD20CartAllocationQuote | null, fresh: MibanD20CartAllocationQuote, now = Date.now()): boolean {
  return !displayed || displayed.expiresAtMs <= now || displayed.compositionHash !== fresh.compositionHash;
}
export function mibanD20CnyDisplay(value: string): string {
  if (!/^-?(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/.test(value)) throw new Error("子单金额待核对");
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = (negative ? value.slice(1) : value).split(".");
  // Merchandise is exact cents; sub-cent reference differences must remain visible.
  if (fraction.length > 2 && /[1-9]/.test(fraction.slice(2))) return `${negative ? "-" : ""}${whole}.${fraction}`;
  return `${negative ? "-" : ""}${whole}.${fraction.padEnd(2, "0")}`;
}
