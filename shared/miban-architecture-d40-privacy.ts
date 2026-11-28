import { z } from "zod";
export const d40Id = z.string().regex(/^[1-9]\d{0,19}$/).refine(v => BigInt(v) <= BigInt("18446744073709551615"), "编号越界");
export const d40Version = z.string().regex(/^(0|[1-9]\d{0,19})$/).refine(v => BigInt(v) <= BigInt("18446744073709551615"));
const reason = z.string().trim().min(4).max(500);
export const d40Scope = z.object({ supplierId: d40Id }).strict();
export const d40Access = d40Scope.extend({ orderIds: z.array(d40Id).min(1).max(100).refine(v => new Set(v).size === v.length), purpose: z.enum(["fulfillment", "aftersale"]), reason }).strict();
export const d40PolicySave = d40Scope.extend({ requestId: z.string().uuid(), expectedVersion: d40Version, necessaryWindowMs: z.number().int().min(0).max(90 * 86400000), reason }).strict();
export const d40Submit = z.object({ requestId: z.string().uuid(), kind: z.enum(["delete", "correct"]), target: z.enum(["profile", "order_receiver"]), orderId: d40Id.optional(), reason, correction: z.string().trim().min(1).max(1000).optional() }).strict().superRefine((v, ctx) => {
  if ((v.target === "order_receiver") !== !!v.orderId) ctx.addIssue({ code: "custom", message: "订单资料申请必须且仅能指定本人订单", path: ["orderId"] });
  if (v.kind === "correct" && !v.correction) ctx.addIssue({ code: "custom", message: "更正申请须说明更正内容", path: ["correction"] });
  if (v.kind === "delete" && v.correction) ctx.addIssue({ code: "custom", message: "删除申请不应附带额外更正资料", path: ["correction"] });
});
export const d40TicketScope = z.object({ ticketId: z.string().uuid(), supplierId: d40Id.optional() }).strict();
export const d40TicketList = z.object({ supplierId: d40Id.optional(), platform: z.boolean().optional() }).strict();
export const d40Handle = d40TicketScope.extend({ requestId: z.string().uuid(), expectedVersion: d40Version, action: z.enum(["restrict", "merchant_receipt", "resolve", "reject", "restore_redelete"]), reason, evidenceReference: z.string().trim().min(1).max(200), retainUntilMs: z.number().int().nonnegative().safe().optional(), restoreReference: z.string().trim().min(1).max(200).optional() }).strict();
export type D40Ticket = { id: string; userId: string; orderId: string | null; supplierId: string | null; kind: "delete" | "correct"; target: "profile" | "order_receiver"; reason: string; correction: string | null; status: "submitted" | "restricted_retention" | "copy_receipted" | "resolved" | "rejected"; version: string; restricted: boolean; deleteAfterRestore: boolean; retainUntilMs: number | null; retentionReason: string | null; merchantReceipt: string | null; resolutionReference: string | null; createdAtMs: number; updatedAtMs: number };
/** Explicit allowlisted DTO: no username, raw free text, phone fragment, street or shipping number. */
export function maskD40OrderList<T extends { receiverName?: string | null; receiverPhone?: string | null; receiverAddress?: string | null; userName?: string | null; userUsername?: string | null }>(order: T): T {
  return { ...order, receiverName: "已隐藏", receiverPhone: "已隐藏", receiverAddress: "仅限必要履约，经授权留痕查看", userName: null, userUsername: null, userNote: null, adminNote: null };
}
export function canD40Disclose(status: string, terminalAtMs: unknown, windowMs: number, nowMs: number): boolean {
  if (["pending", "confirmed", "packing", "shipped"].includes(status)) return true;
  if (!["delivered", "cancelled"].includes(status) || windowMs === 0 || terminalAtMs == null) return false;
  const at = Number(terminalAtMs);
  return Number.isSafeInteger(at) && at >= 0 && at <= nowMs && nowMs - at < windowMs;
}
export const D40_PRIVACY_NOTICE = "米伴订单页面标示的独立销售商家，为订单交付、必要的售后及争议处理接收该订单必要的收货姓名、电话和地址。米伴提供授权、留痕和监督；不把资料提供给其他无关商家。商家下载的副本也需按用途管理并反馈处理回执。列表隐藏完整收货资料，完整查看与导出分别授权。终结订单按经核对的必要窗口收敛访问；交易或争议证据可能受限保留，不等于所有字段永远开放。您可登录本人账户提交更正或删除申请并查看进度；申请需人工核对，受限保存会说明理由，不能承诺自动删除所有副本或自动满足全部法律要求。";

/** Storage snapshots stay intact. This is a response-only projection for non-buyer operators. */
export function maskD40AftersaleReceiver<T extends { originalReceiver?: unknown; returnAddress?: unknown }>(value: T): T {
  return { ...value, originalReceiver: { name: "已隐藏", phone: "已隐藏", address: "请使用留痕资料接口" }, returnAddress: null };
}
