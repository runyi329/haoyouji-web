import { z } from "zod";
import { mibanEvidenceId } from "./miban-order-financial-evidence";

export const MIBAN_D04_DELIVERED_LABEL = "已确认收货";
const orderId = z.string().transform(value => mibanEvidenceId(value)).refine(value => BigInt(value) <= BigInt("2147483647"), "现有订单ID范围待核对");
const instant = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const mibanD04ReceiptDetailSchema = z.object({ orderId }).strict();
export const mibanD04ReceiptExtensionSchema = z.object({
  orderId,
  requestId: z.string().uuid(),
  expectedDeadlineMs: instant.refine(value => value % 1000 === 0, "当前期限须为可核对秒级瞬间"),
  newDeadlineMs: instant.refine(value => value % 1000 === 0, "延期期限须为秒级瞬间"),
  reason: z.string().trim().min(1).max(2000),
}).strict();
export type MibanD04ReceiptExtension = z.infer<typeof mibanD04ReceiptExtensionSchema>;
export type MibanD04ReceiptView = {
  orderId: string; orderNo: string; status: string;
  source: "buyer" | "expiry" | "unknown";
  confirmedAtMs: number | null; deadlineMs: number | null;
};

/** Never reconstruct a source from a deadline, a carrier track or historical confirmedAt. */
export function mibanD04ReceiptPresentation(order: { status: string; receiptSource?: unknown; receiptConfirmedAtMs?: unknown }) {
  const value = order.receiptConfirmedAtMs;
  const ms = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  const validMs = typeof ms === "number" && Number.isSafeInteger(ms) && ms > 0 ? ms : null;
  const known = order.status === "delivered" && validMs !== null && ["buyer", "expiry"].includes(String(order.receiptSource));
  return {
    source: known ? order.receiptSource as "buyer" | "expiry" : "unknown" as const,
    confirmedAtMs: validMs,
    label: known ? order.receiptSource === "buyer" ? "本人确认收货" : "到期自动确认收货" : "确认来源待核对",
    note: "站内确认收货不等于承运商签收证明。",
  };
}
