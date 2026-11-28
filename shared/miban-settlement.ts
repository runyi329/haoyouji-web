import { z } from "zod";
import { d02FundingPolicySchema } from "./miban-architecture-d02-policy";
import { paymentDecimalUnits, paymentUnitsText } from "./miban-wallet-payment";

export const SETTLEMENT_EXTERNAL_PAYMENT_LABEL = "已登记线下付款（非系统打款、未经渠道到账核验）" as const;
export const settlementStatusSchema = z.enum(["needs_review", "pending_settlement", "aftersale_hold", "external_payment_recorded", "refunded"]);
export type SettlementStatus = z.infer<typeof settlementStatusSchema>;
const id = z.number().int().positive().max(2147483647);
const version = z.number().int().min(0).max(2147483646);
const text = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[<>\u0000-\u001f]/.test(v), "不得含 HTML 或控制字符");
export const settlementDecimalSchema = z.string().regex(/^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/, "金额必须为最多18位小数的原币十进制文本");
const asset = z.object({ assetCode: z.string().regex(/^[A-Z0-9]{1,16}$/), amount: settlementDecimalSchema.refine(v => settlementDecimalSchema.safeParse(v).success && paymentDecimalUnits(v) > BigInt(0), "付款登记币量必须大于零") }).strict();
export const settlementRuleSchema = z.object({
  feeRate: settlementDecimalSchema.refine(v => settlementDecimalSchema.safeParse(v).success && paymentDecimalUnits(v) <= paymentDecimalUnits("1"), "费率范围为0至1"),
  feeBase: z.literal("net_native_received"),
  discountBearer: z.enum(["supplier", "platform", "shared", "none"]),
  // Explicit limited contract model: never manufacture a CNY subsidy payable.
  discountTreatment: z.literal("included_in_sale_price_no_extra_payable"),
  settlementTrigger: z.enum(["payment_saved", "receipt_confirmed"]),
  delayDays: z.number().int().min(0).max(3650),
  contractReference: text(160), note: text(500),
  // Optional for faithful legacy reads; all new saves require explicit reviewed evidence.
  fundingPolicy: d02FundingPolicySchema.optional(),
}).strict();
export type SettlementRule = z.infer<typeof settlementRuleSchema>;
export const settlementListSchema = z.object({ page: z.number().int().min(1).max(1000000).default(1), pageSize: z.number().int().min(1).max(100).default(20), status: settlementStatusSchema.optional(), supplierId: id.optional() }).strict();
export const settlementMyListSchema = settlementListSchema.extend({ supplierId: id });
export const settlementDetailSchema = z.object({ id }).strict();
export const settlementMyDetailSchema = settlementDetailSchema.extend({ supplierId: id });
export const settlementRuleInputSchema = z.object({ supplierId: id }).strict();
export const settlementSaveRuleSchema = z.object({ supplierId: id, expectedVersion: version, requestId: z.string().uuid(), rule: settlementRuleSchema.refine(v => !!v.fundingPolicy, "新规则必须录入核对合同类型、真实留证和资金责任人") }).strict();
const evidence = { id, expectedVersion: version, requestId: z.string().uuid(), evidenceReference: text(160), note: text(500) };
export const settlementReviewSchema = z.object({ ...evidence, action: z.enum(["confirm_snapshot", "flag_review"]) }).strict();
export const settlementRegisterPaymentSchema = z.object({
  ...evidence, paidAt: z.string().datetime({ offset: true }),
  assets: z.array(asset).min(1).max(36).refine(items => new Set(items.map(a => a.assetCode)).size === items.length, "原币资产不可重复"),
}).strict();
export type SettlementSaveRuleInput = z.infer<typeof settlementSaveRuleSchema>;
export type SettlementReviewInput = z.infer<typeof settlementReviewSchema>;
export type SettlementRegisterPaymentInput = z.infer<typeof settlementRegisterPaymentSchema>;
export type SettlementListInput = z.input<typeof settlementListSchema>;
export type SettlementRuleDTO = { supplierId: number; version: number; rule: SettlementRule | null; savedAt: string | null };
export type SettlementAssetDTO = {
  assetCode: string; received: string; refunded: string; fee: string | null; payable: string | null;
  referenceCny: string | null; paymentEntryId: string; refundEntryId: string | null;
};
export type ExternalPaymentDTO = {
  label: typeof SETTLEMENT_EXTERNAL_PAYMENT_LABEL; evidenceReference: string; note: string; paidAt: string;
  recordedAt: string; recordedBy: number; assets: { assetCode: string; amount: string }[];
  d24Verification?: { proofId: string; statementId: string; revision: number; statementVersion: number; contentHash: string; recordedBy: number; reviewedBy: number; merchantBy: number };
};
export type SettlementAuditDTO = { action: string; actorId: number; evidenceReference: string | null; note: string | null; createdAt: string };
export type SettlementDetailDTO = {
  id: number; orderId: number; orderNo: string; supplierId: number | null;
  seller: { legalName: string | null; entityType: string | null; profileVersion: number | null; source: string };
  status: SettlementStatus; statusLabel: string; version: number; assets: SettlementAssetDTO[];
  originalCny: string | null; saleCny: string | null; discountCny: string | null;
  discountBearer: SettlementRule["discountBearer"] | null; rule: SettlementRuleDTO | null; eligibleAt: string | null;
  reviewReasons: string[]; externalPayment: ExternalPaymentDTO | null; recoveryRequired: boolean;
  recoveryAssets: { assetCode: string; amount: string }[]; createdAt: string; updatedAt: string; readOnly: boolean;
  audits: SettlementAuditDTO[];
};
export type SettlementPageDTO = { items: SettlementDetailDTO[]; page: number; pageSize: number; total: number };
/** No rounding/truncation on accepted native decimal strings. */
export function settlementUnits(value: unknown): bigint {
  return paymentDecimalUnits(settlementDecimalSchema.parse(value));
}
export function settlementMoney(value: unknown): string { return paymentUnitsText(settlementUnits(value)); }
