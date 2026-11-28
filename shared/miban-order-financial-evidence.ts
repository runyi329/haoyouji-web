import { paymentUnitsText, normalizeMibanPaymentAssetCode, paymentAssetDecimals } from "./miban-wallet-payment";
export type MibanEvidenceAsset = { assetCode: string; amount: string; refundedAmount: string; remainingAmount: string };
export type MibanEvidenceLine = { lineKey: string; productKey: string; skuId: string; quantity: number; refundedQuantity: number; remainingQuantity: number; assets: MibanEvidenceAsset[] };
export type MibanEvidencePayment = { assetCode: string; amount: string; paymentEntryId: string; priceCny: string; priceUsdt: string; quotedAt?:string;cnyValue?:string };
export type MibanRefundExecution = { executionId: string; caseId: string; assetCode: string; amount: string; refundEntryId: string; paymentEntryId: string; items: Array<{lineKey:string;quantity:number;start:number}>; createdAtMs: number };
export type MibanOrderFinancialEvidence = { orderId: string; verified: boolean; sourceHash: string | null; reason: string | null; buyerId: number | null; supplierId: number | null; lines: MibanEvidenceLine[]; payments: MibanEvidencePayment[]; executions: MibanRefundExecution[] };
export function mibanEvidenceId(value: unknown): string { const s = String(value ?? ""); if (!/^[1-9]\d{0,19}$/.test(s) || BigInt(s) > BigInt("18446744073709551615") || (typeof value === "number" && !Number.isSafeInteger(value))) throw new Error("证据ID不可靠，需平台核对"); return s; }
export function mibanEvidenceUnits(value: unknown): bigint { if (typeof value !== "string" || !/^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/.test(value)) throw new Error("原币金额精度或来源不可靠"); const p=value.split("."); return BigInt(p[0])*BigInt("1000000000000000000")+BigInt((p[1]??"").padEnd(18,"0")); }
export const mibanEvidenceMoney = (value: unknown) => paymentUnitsText(mibanEvidenceUnits(value));
/** Hamilton shares once at payment capture, stable tie-break. Every asset is conserved in native atoms. */
export function allocateMibanNativeAsset(amount: string, lines: Array<{lineKey:string;weight:string}>, assetCode?:string): Map<string,string> {
  const quantum=assetCode?BigInt("1".padEnd(19-paymentAssetDecimals(assetCode),"0")):BigInt(1);const native=mibanEvidenceUnits(amount);if(native%quantum!==BigInt(0))throw new Error("原币付款不符合最小记账单位");
  const total=native/quantum; const weights=lines.map(l=>mibanEvidenceUnits(l.weight)); const sum=weights.reduce((a,b)=>a+b,BigInt(0));
  if (!lines.length || sum<=BigInt(0) || new Set(lines.map(l=>l.lineKey)).size!==lines.length) throw new Error("商品实付权重无法解释");
  const shares=lines.map((l,i)=>({key:l.lineKey,units:total*weights[i]/sum,remainder:total*weights[i]%sum}));
  let tail=total-shares.reduce((a,b)=>a+b.units,BigInt(0)); shares.sort((a,b)=>a.remainder===b.remainder?a.key.localeCompare(b.key):a.remainder>b.remainder?-1:1);
  for(let i=0;tail>BigInt(0);i++,tail--) shares[i].units++;
  return new Map(shares.map(s=>[s.key,paymentUnitsText(s.units*quantum)]));
}
/** Stable quantity ordinal allocation. Never recalculate against a remaining price or exchange rate. */
export function mibanFrozenQuantityAmount(amount:string, quantity:number, start:number, count:number,assetCode?:string):string {
  if (![quantity,start,count].every(Number.isSafeInteger)||quantity<1||start<0||count<1||start+count>quantity) throw new Error("退款数量区间超限");
  const quantum=assetCode?BigInt("1".padEnd(19-paymentAssetDecimals(assetCode),"0")):BigInt(1);const native=mibanEvidenceUnits(amount);if(native%quantum!==BigInt(0))throw new Error("冻结份额不符合最小记账单位");
  const total=native/quantum, q=BigInt(quantity), tail=total%q;
  const prefix=(n:number)=>total/q*BigInt(n)+(BigInt(n)<tail?BigInt(n):tail);
  return paymentUnitsText((prefix(start+count)-prefix(start))*quantum);
}
export function canonicalMibanEvidenceAsset(code:string):string { const c=normalizeMibanPaymentAssetCode(code); if(c!==code)throw new Error("原币编码不规范"); return c; }

export function mibanEvidenceStableKey(value:unknown):string {if(typeof value!=="string"||! /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(value))throw new Error("稳定商品/SKU业务key无效");return value;}
