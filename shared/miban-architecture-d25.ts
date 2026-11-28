import { z } from "zod";
import { settlementDecimalSchema } from "./miban-settlement";
export const D25_POLICY = "仅原期修订、双方重确认；到期不自动释放，暂缓不自动解除，待扣回不自动追商家钱包。跨期引用仅为待批准申请，自动结转未启用，冻结原期不覆盖。";
export const D25_KIND_LABELS = { not_due: "到期复核", aftersale_hold: "暂缓解除复核", recovery: "待扣回人工跟进" } as const;
const id = z.string().regex(/^[1-9]\d{0,19}$/);
const userId = z.string().regex(/^[1-9]\d{0,9}$/).refine(v => BigInt(v) <= BigInt(2147483647));
const text = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[<>\u0000-\u001f]/.test(v), "不得含HTML或控制字符");
const epoch = z.number().int().min(0).max(8640000000000000);
export const d25WorklistSchema = z.object({ supplierId: z.number().int().positive().max(2147483647), id }).strict();
const signedAmount = z.string().refine(v => settlementDecimalSchema.safeParse(v.startsWith("-") ? v.slice(1) : v).success, "逐币差额须为18位以内十进制文本");
export const d25CommandSchema = z.object({
  supplierId: z.number().int().positive().max(2147483647), id, orderId: id,
  kind: z.enum(["not_due", "aftersale_hold", "recovery"]),
  expectedRevision: z.number().int().positive(), expectedVersion: z.number().int().positive(),
  expectedContentHash: z.string().regex(/^[a-f0-9]{64}$/), expectedSourceDigest: z.string().regex(/^[a-f0-9]{64}$/),
  expectedTaskVersion: z.number().int().min(0), requestId: z.string().uuid(),
  note: text(500), evidenceReference: text(160),
  operation: z.discriminatedUnion("action", [
    z.object({ action: z.literal("assign"), platformOwnerId: userId, supplierOwnerId: userId, reviewAt: epoch, reviewCondition: text(500) }).strict(),
    z.object({ action: z.literal("record") }).strict(),
    z.object({ action: z.literal("review_complete") }).strict(),
    z.object({ action: z.literal("reference_adjustment"), targetStatementId: id, targetRevision: z.number().int().positive(), assetCode: z.string().regex(/^[A-Z0-9]{1,16}$/), delta: signedAmount }).strict(),
  ]),
}).strict();
export type D25Command = z.infer<typeof d25CommandSchema>;
export type D25Kind = keyof typeof D25_KIND_LABELS;
export type D25Task = {
  key: string; statementId: string; orderId: string; kind: D25Kind; version: number;
  originRevision: number; sourceDigest: string; platformOwnerId: string; supplierOwnerId: string;
  reviewAt: number; reviewCondition: string; status: "open" | "reviewed"; updatedAt: number;
};
export type D25Event = {
  taskKey: string; action: D25Command["operation"]["action"]; actorId: string;
  statementId: string; revision: number; orderId: string; sourceDigest: string;
  createdAt: number; note: string; evidenceReference: string;
  adjustment: null | { targetStatementId: string; targetRevision: number; assetCode: string; delta: string; status: "proposed_not_enabled" };
};
export type D25WorkItem = {
  orderId: string; orderNo: string; kind: D25Kind; sourceDigest: string;
  classification: string; sourceCurrent: boolean; eligibleAt: number | null;
  dueForReview: boolean; recoveryAssets: { assetCode: string; amount: string }[];
  task: D25Task | null; events: D25Event[];
};
export type D25Worklist = {
  statementId: string; revision: number; version: number; contentHash: string;
  sourceCurrent: boolean; policy: string; items: D25WorkItem[];
};
