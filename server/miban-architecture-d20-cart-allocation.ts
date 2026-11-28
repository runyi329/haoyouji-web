import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { BenefitResult } from "../shared/miban-benefits";
import type { LimitedProduct } from "../shared/miban-limited-products";
import { getMibanLimitedBrandByName } from "../shared/miban-limited-brand-config";
import { splitMibanPaymentDeductionsByTotals } from "../shared/miban-cart-checkout";
import { allocateMibanNativeAsset, mibanEvidenceUnits } from "../shared/miban-order-financial-evidence";
import { paymentUnitsText, type MibanPaymentDeduction } from "../shared/miban-wallet-payment";
import type { MibanD20CartAllocationInput, MibanD20AllocationComposition, MibanD20CartAllocationQuote, MibanD20AllocationGroup } from "../shared/miban-architecture-d20-cart-allocation";

export const mibanD20CartAllocationInputSchema = z.object({
  items: z.array(z.object({ productKey: z.string().trim().min(1).max(80), skuId: z.string().trim().min(1).max(80), quantity: z.number().int().min(1).max(20) })).min(1).max(10),
  benefitsQuoteToken: z.string().min(1).max(16000),
  paymentQuoteToken: z.string().min(1).max(16000),
  paymentAssets: z.array(z.object({ assetCode: z.string(), amount: z.string() })).min(1).max(36),
});
const DOMAIN = "miban-cart-allocation-d20:v1:";
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical((value as Record<string, unknown>)[k])]));
  return value;
}
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
function key(value: string): string { if (typeof value !== "string" || value.length < 16) throw new Error("子单报价签名未配置"); return value; }
function cents(value: number): bigint {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("子单优惠金额不可靠");
  return BigInt(value) * BigInt("10000000000000000");
}
const money = (value: number) => paymentUnitsText(cents(value));

/** SERVER ONLY. Inputs are the real locked benefit result, current server catalog and
 * existing validated payment deductions. Reuses BOTH existing funding algorithms:
 * group debit split and financial-evidence line split. Does not move money/stock. */
export function buildMibanD20AllocationComposition(input: Pick<MibanD20CartAllocationInput, "items">, result: BenefitResult, catalog: LimitedProduct[], deductions: MibanPaymentDeduction[]): MibanD20AllocationComposition {
  const groups = new Map<string, MibanD20AllocationGroup>();
  const seen = new Set<string>();
  let original = BigInt(0), total = BigInt(0);
  for (const item of input.items) {
    const rowKey = JSON.stringify([item.productKey, item.skuId]);
    if (seen.has(rowKey)) throw new Error("子单报价有重复商品");
    seen.add(rowKey);
    const product = catalog.find(p => p.key === item.productKey);
    const sku = product?.skus.find(s => s.id === item.skuId);
    const priced = result.lines.find(l => l.productKey === item.productKey && l.skuId === item.skuId);
    if (!product || product.status !== "on_sale" || !sku?.active || !priced || priced.quantity !== item.quantity || priced.totalCents <= 0 || priced.originalCents < priced.totalCents) throw new Error("子单报价商品或金额已变更，请重新确认");
    const groupKey = product.checkoutGroupKey ?? product.key;
    if (!groupKey) throw new Error("子单分组不可靠");
    let group = groups.get(groupKey);
    if (!group) {
      group = { checkoutGroupKey: groupKey, groupLabel: getMibanLimitedBrandByName(product.brand)?.title ?? product.brand,
        originalCny: "0", totalCny: "0", savedCny: "0", referenceValueCny: "0", referenceDifferenceCny: "0", deductions: [], lines: [] };
      groups.set(groupKey, group);
    }
    // MUST match source()'s per-order ingredients order and lineKey exactly.
    const lineKey = `${String(group.lines.length).padStart(4, "0")}:${item.productKey}:${item.skuId}`;
    group.lines.push({ ...item, lineKey, productName: product.detail.title, skuName: sku.name, originalCny: money(priced.originalCents), totalCny: money(priced.totalCents), assets: [] });
    group.originalCny = paymentUnitsText(mibanEvidenceUnits(group.originalCny) + cents(priced.originalCents));
    group.totalCny = paymentUnitsText(mibanEvidenceUnits(group.totalCny) + cents(priced.totalCents));
    original += cents(priced.originalCents); total += cents(priced.totalCents);
  }
  if (!input.items.length || result.lines.length !== seen.size || original !== cents(result.originalCents) || total !== cents(result.totalCents) || original - total !== cents(result.savedCents)) throw new Error("子单优惠总额不守恒");
  const all: MibanD20AllocationGroup[] = Array.from(groups.values());
  const split = splitMibanPaymentDeductionsByTotals(deductions, all.map(g => g.totalCny));
  all.forEach((group, index) => {
    group.deductions = split[index];
    group.savedCny = paymentUnitsText(mibanEvidenceUnits(group.originalCny) - mibanEvidenceUnits(group.totalCny));
    let reference = BigInt(0);
    for (const deduction of group.deductions) {
      reference += mibanEvidenceUnits(deduction.cnyValue);
      const shares = allocateMibanNativeAsset(deduction.amount, group.lines.map(l => ({ lineKey: l.lineKey, weight: l.totalCny })), deduction.assetCode);
      for (const line of group.lines) line.assets.push({ assetCode: deduction.assetCode, amount: shares.get(line.lineKey)! });
      if (group.lines.reduce((sum, l) => sum + mibanEvidenceUnits(l.assets.find(a => a.assetCode === deduction.assetCode)!.amount), BigInt(0)) !== mibanEvidenceUnits(deduction.amount)) throw new Error("子单逐行原币不守恒");
    }
    group.referenceValueCny = paymentUnitsText(reference);
    group.referenceDifferenceCny = paymentUnitsText(reference - mibanEvidenceUnits(group.totalCny));
  });
  for (const deduction of deductions) {
    if (all.reduce((sum, g) => sum + g.deductions.filter(a => a.assetCode === deduction.assetCode).reduce((s, a) => s + mibanEvidenceUnits(a.amount), BigInt(0)), BigInt(0)) !== mibanEvidenceUnits(deduction.amount)) throw new Error("子单原币总额不守恒");
  }
  return { originalCny: paymentUnitsText(original), totalCny: paymentUnitsText(total), savedCny: paymentUnitsText(original - total), deductions, groups: all };
}

export function signMibanD20AllocationQuote(userId: number, input: MibanD20CartAllocationInput, composition: MibanD20AllocationComposition, expiresAtMs: number, signingKey: string, now = Date.now()): MibanD20CartAllocationQuote {
  if (!Number.isSafeInteger(userId) || userId <= 0 || !Number.isSafeInteger(now) || !Number.isSafeInteger(expiresAtMs) || expiresAtMs <= now || expiresAtMs > now + 60_000) throw new Error("子单报价有效期无效");
  const compositionHash = digest(composition);
  const payload = { version: 1, userId, inputHash: digest(input), compositionHash, quotedAtMs: now, expiresAtMs };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", key(signingKey)).update(DOMAIN + encoded).digest("base64url");
  return { ...composition, version: 1, quotedAtMs: now, expiresAtMs, compositionHash, cartAllocationQuoteToken: `${encoded}.${signature}` };
}

/** Execute within the ORIGINAL checkout executor after identity/current-price locks,
 * before createOrder/debit. Requires exactly the displayed benefit + wallet token pair.
 * Quote is evidence of confirmation, not payment authorization or idempotency bypass. */
export function assertMibanD20AllocationQuote(token: string, userId: number, input: MibanD20CartAllocationInput, composition: MibanD20AllocationComposition, signingKey: string, now = Date.now()): void {
  const fail = (): never => { throw new Error("子单报价已变更或过期，请重新核对各子单金额及原币份额"); };
  if (typeof token !== "string" || token.length > 4000 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) fail();
  const [encoded, signature] = token.split(".");
  const expected = createHmac("sha256", key(signingKey)).update(DOMAIN + encoded).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.toString("base64url") !== signature || expected.length !== actual.length || !timingSafeEqual(expected, actual)) fail();
  let payload: any;
  try { payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")); } catch { return fail(); }
  if (payload.version !== 1 || payload.userId !== userId || !Number.isSafeInteger(userId) || userId <= 0 || !Number.isSafeInteger(payload.quotedAtMs) || payload.quotedAtMs > now + 5000 || !Number.isSafeInteger(payload.expiresAtMs) || payload.expiresAtMs <= now || payload.expiresAtMs - payload.quotedAtMs > 60_000 || payload.expiresAtMs <= payload.quotedAtMs || payload.inputHash !== digest(input) || payload.compositionHash !== digest(composition)) fail();
}

/** Uses one existing physical read transaction. No DDL/ensure, debit, network-price
 * refresh or new ledger. Missing infrastructure/quote data fails closed, never zero. */
export async function getMibanD20CartAllocationQuote(userId: number, raw: MibanD20CartAllocationInput): Promise<MibanD20CartAllocationQuote> {
  const input = mibanD20CartAllocationInputSchema.parse(raw);
  const [{ getDbTransactionConnection }, { assertMibanBenefitQuote }, { getResolvedMibanLimitedProducts }, { prepareMibanWalletPayment }, { readCurrentMibanActor }] = await Promise.all([
    import("./db"), import("./miban-benefits"), import("./miban-product-basics"), import("./miban-wallet-payment-service"), import("./miban-execution-identity"),
  ]);
  const db = await getDbTransactionConnection();
  if (!db) throw new Error("子单报价数据库暂不可用");
  let started = false, rolledBack = false;
  try {
    await db.beginTransaction(); started = true;
    await readCurrentMibanActor(db as any, { id: userId });
    const result = await assertMibanBenefitQuote(db as any, userId, input.items, "once", input.benefitsQuoteToken);
    const catalog = await getResolvedMibanLimitedProducts(db as any);
    const payment = prepareMibanWalletPayment({ userId, totalCny: money(result.totalCents), paymentAssets: input.paymentAssets, paymentQuoteToken: input.paymentQuoteToken });
    if (!payment) throw new Error("子单原币报价缺失");
    const composition = buildMibanD20AllocationComposition(input, result, catalog, payment.deductions);
    const quote = signMibanD20AllocationQuote(userId, input, composition, Math.min(Date.parse(payment.expiresAt), Date.now() + 60_000), process.env.JWT_SECRET ?? "");
    await db.rollback(); rolledBack = true;
    return quote;
  } finally {
    // A failed rollback propagates; no response can claim an approved snapshot.
    try { if (started && !rolledBack) await db.rollback(); }
    finally { if (typeof (db as any).release === "function") await (db as any).release(); else await db.end(); }
  }
}
