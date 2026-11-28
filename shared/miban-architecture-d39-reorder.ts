import { z } from "zod";
import { paymentDecimalUnits, paymentUnitsText } from "./miban-wallet-payment";

/** IDs cross this new boundary as strings; legacy INT IDs are passed to SQL without Number. */
export const mibanD39ReorderInput = z.object({
  orderIds: z.array(z.string().regex(/^[1-9]\d{0,19}$/)).min(1).max(20)
    .refine(ids => new Set(ids).size === ids.length, "订单编号重复"),
}).strict();
export type MibanD39ReorderLine = {
  sourceOrderId: string;
  productKey: string | null;
  skuId: string | null;
  productName: string;
  skuName: string;
  quantity: number | null;
  previousPriceCny: string | null;
  currentPriceCny: string | null;
  previousSpecification: string | null;
  currentSpecification: string | null;
  stockQty: number | null;
  maxPurchaseQty: number | null;
  supplierId: string | null;
  sellerName: string | null;
  checkoutGroupKey: string | null;
  state: "ready" | "reselect";
  notices: string[];
};
export type MibanD39ReorderDraft = {
  sourceOrderIds: string[];
  observedAtMs: number;
  lines: MibanD39ReorderLine[];
  requiresAddressSelection: true;
  requiresNewPaymentConfirmation: true;
};
export function mibanD39Price(value: unknown): string | null {
  if ((typeof value !== "string" && typeof value !== "number") || String(value).trim() === "") return null;
  try {
    const units = paymentDecimalUnits(value);
    return units > BigInt(0) ? paymentUnitsText(units) : null;
  } catch { return null; }
}
export function mibanD39PriceChanged(a: string, b: string): boolean {
  return paymentDecimalUnits(a) !== paymentDecimalUnits(b);
}
export function mibanD39Specification(line: Record<string, unknown>): string | null {
  if (typeof line.skuName !== "string" || typeof line.unitLabel !== "string" ||
      typeof line.netContentText !== "string" || !Number.isSafeInteger(line.quantityPerOrder) || Number(line.quantityPerOrder) <= 0) return null;
  return JSON.stringify([line.skuName, line.unitLabel, line.netContentText, line.quantityPerOrder, line.fruitCountPerUnit ?? null]);
}
