import { d26CsvCell, d26StatementCsv } from "./miban-architecture-d26-export";
import { z } from "zod";
import { settlementUnits } from "./miban-settlement";
import { paymentUnitsText } from "./miban-wallet-payment";
import type { SettlementDetailDTO } from "./miban-settlement";
const supplierId = z.number().int().positive().max(2147483647);
const largeId = z.string().regex(/^[1-9]\d{0,19}$/);
const epoch = z.number().int().min(0).max(8640000000000000);
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(v => !/[<>\u0000-\u001f]/.test(v), "不得含HTML或控制字符");
export const statementPeriodSchema = z
  .object({ supplierId, startAt: epoch, endAt: epoch })
  .strict()
  .refine(v => v.startAt < v.endAt, "周期起止无效")
  .refine(v => v.endAt - v.startAt <= 366 * 86400000, "单周期不得超过366天");
export const statementGenerateSchema = z
  .object({
    supplierId,
    startAt: epoch,
    endAt: epoch,
    requestId: z.string().uuid(),
  })
  .strict()
  .refine(
    v => v.startAt < v.endAt && v.endAt - v.startAt <= 366 * 86400000,
    "周期起止无效"
  );
export const statementListSchema = z
  .object({
    supplierId,
    cursor: largeId.optional(),
    limit: z.number().int().min(1).max(50).default(20),
  })
  .strict();
export const statementDetailSchema = z
  .object({ supplierId, id: largeId })
  .strict();
const cas = {
  supplierId,
  id: largeId,
  expectedRevision: z.number().int().positive(),
  expectedVersion: z.number().int().positive(),
  expectedContentHash: z.string().regex(/^[a-f0-9]{64}$/),
  requestId: z.string().uuid(),
};
const evidence = {
  note: text(500),
  evidenceReference: text(160),
  lineOrderId: largeId.optional(),
};
export const statementAdminCommandSchema = z
  .object({
    ...cas,
    ...evidence,
    action: z.enum(["confirm", "respond", "register_evidence"]),
  })
  .strict();
export const statementMyCommandSchema = z
  .object({ ...cas, ...evidence, action: z.enum(["confirm", "dispute"]) })
  .strict();
export const statementReviseSchema = z.object({ ...cas, ...evidence }).strict();
export type StatementPeriodInput = z.infer<typeof statementPeriodSchema>;
export type StatementGenerateInput = z.infer<typeof statementGenerateSchema>;
export type StatementCommandInput =
  | z.infer<typeof statementAdminCommandSchema>
  | z.infer<typeof statementMyCommandSchema>;
export type StatementReviseInput = z.infer<typeof statementReviseSchema>;
export type StatementClassification =
  | "reconcilable"
  | "aftersale_hold"
  | "needs_review"
  | "not_due"
  | "external_payment_recorded"
  | "refunded";
export const STATEMENT_CLASS_LABELS: Record<StatementClassification, string> = {
  reconcilable: "可纳入对账（非付款余额）",
  aftersale_hold: "售后暂缓",
  needs_review: "证据待核对",
  not_due: "合同未到期",
  external_payment_recorded: "已登记外付（未核验到账）",
  refunded: "原币已退款",
};
export type StatementProjection = {
  orderId: string;
  ledgerId: string;
  orderCreatedAt: number;
  sourceDigest: string;
  detail: SettlementDetailDTO;
  financialEvidence: unknown;
  classification: StatementClassification;
};
export type StatementLine = {
  orderId: string;
  ledgerId: string;
  orderNo: string;
  sourceDigest: string;
  classification: StatementClassification;
  assets: SettlementDetailDTO["assets"];
  reviewReasons: string[];
  recoveryAssets: SettlementDetailDTO["recoveryAssets"];
  paymentEvidence: unknown;
  rule: SettlementDetailDTO["rule"];
  /** Optional only for immutable pre-D26 frozen snapshots; never fabricate absent evidence. */
  externalPayment?: SettlementDetailDTO["externalPayment"];
};
export type StatementTotal = {
  assetCode: string;
  classification: StatementClassification;
  received: string;
  refunded: string | null;
  fee: string | null;
  payable: string | null;
  unknownRefundedCount: number;
  unknownFeeCount: number;
  unknownPayableCount: number;
};
export type StatementEvent = {
  action: string;
  actorId: number;
  note: string;
  evidenceReference: string;
  lineOrderId: string | null;
  createdAt: number;
};
export type StatementDTO = {
  id: string;
  supplierId: number;
  startAt: number;
  endAt: number;
  asOf: number;
  revision: number;
  version: number;
  contentHash: string;
  status: "awaiting_confirmation" | "disputed" | "aligned" | "source_changed";
  sourceCurrent: boolean;
  platformConfirmedBy: number | null;
  supplierConfirmedBy: number | null;
  openDispute: boolean;
  lines: StatementLine[];
  totals: StatementTotal[];
  events: StatementEvent[];
  readOnly: boolean;
  label: string;
};
export type StatementPreviewDTO = {
  supplierId: number;
  startAt: number;
  endAt: number;
  asOf: number;
  lines: StatementLine[];
  totals: StatementTotal[];
  contentHash: string;
};
export function statementBeijingDayBoundary(day: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("请选择有效北京自然日");
  const ms = Date.parse(day + "T00:00:00+08:00");
  if (
    !Number.isFinite(ms) ||
    new Date(ms + 8 * 3600000).toISOString().slice(0, 10) !== day
  )
    throw new Error("北京自然日无效");
  return ms;
}
export function statementTotals(lines: StatementLine[]): StatementTotal[] {
  const out: Record<
    string,
    {
      assetCode: string;
      classification: StatementClassification;
      received: bigint;
      refunded: bigint;
      fee: bigint;
      payable: bigint;
      unknownRefundedCount: number;
      unknownFeeCount: number;
      unknownPayableCount: number;
    }
  > = Object.create(null);
  for (const line of lines)
    for (const a of line.assets) {
      const key = line.classification + ":" + a.assetCode;
      const t =
        out[key] ??
        (out[key] = {
          assetCode: a.assetCode,
          classification: line.classification,
          received: BigInt(0),
          refunded: BigInt(0),
          fee: BigInt(0),
          payable: BigInt(0),
          unknownRefundedCount: 0,
          unknownFeeCount: 0,
          unknownPayableCount: 0,
        });
      t.received += settlementUnits(a.received);
      if (line.classification === "needs_review") t.unknownRefundedCount++;
      else t.refunded += settlementUnits(a.refunded);
      if (a.fee == null) t.unknownFeeCount++;
      else t.fee += settlementUnits(a.fee);
      if (a.payable == null) t.unknownPayableCount++;
      else t.payable += settlementUnits(a.payable);
    }
  return Object.keys(out)
    .sort()
    .map(k => {
      const t = out[k];
      return {
        ...t,
        received: paymentUnitsText(t.received),
        refunded: t.unknownRefundedCount ? null : paymentUnitsText(t.refunded),
        fee: t.unknownFeeCount ? null : paymentUnitsText(t.fee),
        payable: t.unknownPayableCount ? null : paymentUnitsText(t.payable),
      };
    });
}
/** White-list frozen amounts only; protects leading whitespace/control formula injection. */
export function statementCsvCell(value: unknown): string {
  return d26CsvCell(value);
}
export function statementCsv(dto: StatementDTO): string {
  return d26StatementCsv(dto);
}
