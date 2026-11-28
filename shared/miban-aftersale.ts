import { z } from "zod";
import type { MibanPaymentDeduction } from "./miban-wallet-payment";

const id = z.number().int().positive().max(2147483647);
const requestId = z
  .string()
  .uuid()
  .transform(value => value.toLowerCase());
const version = z.number().int().positive().max(2147483646);
export const mibanAftersaleSubmitSchema = z
  .object({
    orderId: id,
    orderNo: z.string().trim().min(1).max(32),
    type: z.enum(["refund", "complaint"]),
    reason: z.string().trim().min(1).max(2000),
    requestId,
  })
  .strict();
export const mibanAftersaleProcessSchema = z
  .object({
    id,
    action: z.enum(["approve_refund", "reject", "reply", "intervene"]),
    reply: z.string().trim().min(1).max(2000).optional(),
    supplierId: id.optional(),
    expectedVersion: version,
    requestId,
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.action === "reply" && !input.reply)
      ctx.addIssue({ code: "custom", path: ["reply"], message: "请填写回复" });
  });
export const mibanAftersaleEscalateSchema = z
  .object({ id, expectedVersion: version, requestId })
  .strict();
export const mibanAftersaleSupplierSchema = z
  .object({ supplierId: id })
  .strict();
export type MibanAftersaleSubmit = z.infer<typeof mibanAftersaleSubmitSchema>;
export type MibanAftersaleProcess = z.infer<typeof mibanAftersaleProcessSchema>;
export type MibanAftersaleEscalate = z.infer<
  typeof mibanAftersaleEscalateSchema
>;
export const MIBAN_AFTERSALE_OPEN_STATUSES = [
  "pending",
  "replied",
  "escalated",
] as const;
export const MIBAN_REFUNDABLE_ORDER_STATUSES = [
  "pending",
  "confirmed",
  "packing",
] as const;
export interface MibanAftersaleDTO {
  id: number;
  orderId: number;
  orderNo: string;
  type: string;
  reason: string;
  status: string;
  adminReply: string | null;
  refundStatus:
    | "not_requested"
    | "pending"
    | "refunded"
    | "rejected"
    | "needs_review";
  /** Display-only CNY equivalent from original payment snapshots, never a refund instruction. */
  refundAmount: number | null;
  walletPayments: Array<
    MibanPaymentDeduction & { refunded?: boolean; quotedAt?: string }
  >;
  version: number;
  supplierId: number | null;
  createdAt: string;
  source: "case" | "legacy";
  readOnly: boolean;
  userName?: string | null;
  /** Compatibility payload is not an independent actual ledger proof. */
  evidenceLevel?: "actual_entries" | "legacy_transaction" | "unverified";
}
