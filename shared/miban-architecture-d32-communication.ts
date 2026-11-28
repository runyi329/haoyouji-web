import { z } from "zod";
const numericId = z.string().regex(/^[1-9]\d{0,19}$/).refine(v => BigInt(v) <= BigInt("18446744073709551615"), "编号超限");
export const d32TargetSchema = z.object({ source: z.enum(["items", "current", "legacy", "problem"]), caseId: z.string().min(1).max(36), mode: z.enum(["buyer", "supplier", "platform"]), supplierId: z.number().int().positive().optional() }).strict().superRefine((v, c) => {
  if (!(v.source === "problem" ? z.string().uuid() : numericId).safeParse(v.caseId).success) c.addIssue({ code: "custom", message: "案件编号无效" });
  if (v.mode === "supplier" && !v.supplierId) c.addIssue({ code: "custom", message: "请选择当前商家" });
  if (v.mode !== "supplier" && v.supplierId !== undefined) c.addIssue({ code: "custom", message: "非商家请求不能带商家范围" });
});
export const d32DetailSchema = z.object({ target: d32TargetSchema, beforeRevision: z.number().int().positive().optional(), nativeOffset: z.number().int().min(0).max(1000000).default(0) }).strict();
export const d32ReferenceSchema = z.discriminatedUnion("kind", [z.object({ kind: z.literal("order"), id: numericId }).strict(), z.object({ kind: z.literal("communication"), id: z.string().uuid() }).strict()]);
export const d32CommandSchema = z.object({ target: d32TargetSchema, requestId: z.string().uuid().transform(v => v.toLowerCase()), expectedRevision: z.number().int().min(0), expectedCaseVersion: z.number().int().positive().nullable(), action: z.enum(["reply", "evidence", "propose_settlement", "confirm_settlement"]), text: z.string().min(1).max(4000).refine(v => !!v.trim(), "请保留真实回复或证据原文"), references: z.array(d32ReferenceSchema).max(10).default([]), proposalId: z.string().uuid().optional(), proposalHash: z.string().regex(/^[a-f0-9]{64}$/).optional() }).strict().superRefine((v, c) => {
  if (v.action === "confirm_settlement" && (!v.proposalId || !v.proposalHash)) c.addIssue({ code: "custom", message: "双方须确认同一方案和摘要" });
  if (v.action !== "confirm_settlement" && (v.proposalId || v.proposalHash)) c.addIssue({ code: "custom", message: "非确认不能引用和解方案" });
});
export type D32Target = z.infer<typeof d32TargetSchema>;
export type D32Command = z.infer<typeof d32CommandSchema>;
export type D32Entry = { id: string; revision: number | null; action: string; actorId: number | null; side: string | null; text: string; references: Array<z.infer<typeof d32ReferenceSchema>>; createdAtMs: number | null; historicalTime?: string | null; proposalId?: string | null; inputHash?: string; caseVersion?: number | null };
export type D32Receipt = { eventId: string; source: D32Target["source"]; caseId: string; revision: number; caseVersion: number | null; status: string; closed: boolean; proposalId: string | null; proposalHash: string | null; moneyExecuted: false; inventoryExecuted: false };
export type D32Detail = { target: D32Target; orderId: string | null; orderNo: string | null; caseVersion: number | null; revision: number; status: string; canSettle: boolean; initialText: string; timeline: D32Entry[]; nextBeforeRevision: number | null; nextNativeOffset: number | null; nativeHistoryTruncated: boolean; proposal: D32Entry | null; confirmedSides: string[] };
export const D32_NONFINANCIAL_NOTICE = "仅确认普通非资金投诉的同一和解方案；双方必须分别以本人身份确认。和解不执行退款、回库、补发、收货或打款，也不能解除未核验的其他资金与库存争议。";
