import { z } from "zod";
import { paymentUnitsText } from "./miban-wallet-payment";

export const d22Id = z.string().regex(/^[1-9]\d{0,19}$/);
export const d22Uuid = z.string().uuid();
export const d22Asset = z.string().regex(/^[A-Z][A-Z0-9]{0,15}$/);
export const d22AccountInput = z.object({ accountId: d22Id });
export const d22ObserveInput = d22AccountInput.extend({ requestId: d22Uuid });
export const d22SummaryInput = d22AccountInput.extend({ openingId: d22Uuid.optional(), closingId: d22Uuid });
export const d22CaseInput = d22SummaryInput.extend({ requestId: d22Uuid, assetCode: d22Asset, note: z.string().trim().min(1).max(1000) });
export const d22ReviewInput = d22AccountInput.extend({ requestId: d22Uuid, caseId: d22Uuid, expectedVersion: z.number().int().positive(), status: z.enum(["under_review", "closed"]), note: z.string().trim().min(1).max(1000), evidenceReference: z.string().trim().min(1).max(500) });
export type D22SummaryInput = z.infer<typeof d22SummaryInput>;
export type D22Entry = { source: "funding" | "crypto"; id: string; assetCode: string; amount: string; note: string; eventType: string; requestId: string; userId: string };
export type D22Payment = { id: string; orderId: string; userId: string; buyerId: string | null; assetCode: string; amount: string; paymentEntryId: string; refundEntryId: string | null; refunded: string };
export type D22Refund = { executionId: string; orderId: string; userId: string; assetCode: string; amount: string; paymentEntryId: string; refundEntryId: string };
export type D22Balance = { assetCode: string; total: string | null; frozen: string | null; available: string | null; base: string | null; provenance: "wallet_storage_observation"; gaps: string[] };
export type D22Observation = { id: string; accountId: string; observedAtMs: number; actorId: string; version: "d22-v1"; entries: D22Entry[]; payments: D22Payment[]; refunds: D22Refund[]; balances: D22Balance[]; gaps: string[]; boundaries: { funding: string; crypto: string }; sourceDigest: string };
export type D22CurrencyResult = { assetCode: string; openingTotal: string | null; closingTotal: string | null; openingFrozen: string | null; closingFrozen: string | null; closingAvailable: string | null; mibanPayments: string | null; mibanRefunds: string | null; otherObservedNet: string | null; expectedClosing: string | null; difference: string | null; status: "unknown" | "matched_in_scope" | "difference"; gaps: string[]; entryIds: string[] };
export type D22Summary = { accountId: string; openingId: string | null; closingId: string; openingAtMs: number | null; closingAtMs: number; scope: "verified_miban_only"; externalAudit: false; currencies: D22CurrencyResult[]; boundaries: { opening: D22Observation["boundaries"] | null; closing: D22Observation["boundaries"] }; notice: string };
export type D22Case = { id: string; accountId: string; assetCode: string; openingId: string | null; closingId: string; version: number; status: "needs_review" | "under_review" | "closed"; result: D22CurrencyResult; note: string; evidenceReference: string | null; createdAtMs: number; updatedAtMs: number; createdBy: string; reviewedBy: string | null; financialEffect: "none" };

/** Database money MUST remain decimal text. No Number, exponent, implicit zero or truncation. */
export function d22Units(value: unknown): bigint {
  if (typeof value !== "string" || !/^-?(?:0|[1-9]\d{0,35})(?:\.\d{1,18})?$/.test(value)) throw new Error("D22原币金额不是可靠18位十进制文本");
  const negative = value.startsWith("-"), parts = (negative ? value.slice(1) : value).split(".");
  const units = BigInt(parts[0]) * BigInt("1000000000000000000") + BigInt((parts[1] ?? "").padEnd(18, "0"));
  return negative ? -units : units;
}
export const d22Text = paymentUnitsText;
export function d22ExactId(value: unknown): string { return d22Id.parse(value); }
export function d22MaxId(entries: D22Entry[], source: D22Entry["source"]): string {
  return entries.filter(e => e.source === source).reduce((max, e) => BigInt(e.id) > BigInt(max) ? e.id : max, "0");
}
export function d22Csv(summary: D22Summary): string {
  // Prefix data with apostrophe for spreadsheet text preservation AND formula-injection safety.
  const cell = (value: unknown) => `"${String(value ?? "unknown").replace(/"/g, '""')}"`;
  const text = (value: unknown) => cell(`'${String(value ?? "unknown")}`);
  const header = ["account_id", "opening_id", "closing_id", "opening_ms", "closing_ms", "asset", "opening", "miban_payments", "miban_refunds", "other_observed_net", "opening_frozen", "closing_frozen", "closing_available", "expected_closing", "closing", "difference", "status", "gaps", "entry_ids", "scope"];
  return "\uFEFF" + header.map(cell).join(",") + "\r\n" + summary.currencies.map(r => [summary.accountId, summary.openingId, summary.closingId, summary.openingAtMs, summary.closingAtMs, r.assetCode, r.openingTotal, r.mibanPayments, r.mibanRefunds, r.otherObservedNet, r.openingFrozen, r.closingFrozen, r.closingAvailable, r.expectedClosing, r.closingTotal, r.difference, r.status, r.gaps.join(";"), r.entryIds.join(";"), summary.scope].map(text).join(",")).join("\r\n") + "\r\n";
}
