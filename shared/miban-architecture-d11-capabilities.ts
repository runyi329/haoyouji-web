import { z } from "zod";

/** Employee capabilities supplement, never replace, active membership/product grants. */
export const D11_CAPABILITIES = ["fulfillment", "aftersale", "editBasics", "inventory", "export", "financeConfirm", "fullAddress"] as const;
export type D11Capability = typeof D11_CAPABILITIES[number];
export const D11_CAPABILITY_LABELS: Record<D11Capability, string> = {
  fulfillment: "个人发货 / 运单纠正", aftersale: "售后处理", editBasics: "商品资料 / 价格编辑",
  inventory: "库存 / 阈值 / 上下架", export: "订单 / 财务导出", financeConfirm: "财务读取 / 对账确认",
  fullAddress: "完整收货姓名 / 电话 / 地址",
};
export const d11CapabilitiesSchema = z.object({
  fulfillment: z.boolean(), aftersale: z.boolean(), editBasics: z.boolean(), inventory: z.boolean(),
  export: z.boolean(), financeConfirm: z.boolean(), fullAddress: z.boolean(),
}).strict();
export type D11Capabilities = z.infer<typeof d11CapabilitiesSchema>;
export const emptyD11Capabilities = (): D11Capabilities => ({ fulfillment: false, aftersale: false, editBasics: false, inventory: false, export: false, financeConfirm: false, fullAddress: false });
export const d11IdSchema = z.string().regex(/^[1-9]\d{0,19}$/).refine(v => BigInt(v) <= BigInt("18446744073709551615"), "编号越界");
export const d11VersionSchema = z.string().regex(/^(0|[1-9]\d{0,19})$/).refine(v => BigInt(v) <= BigInt("18446744073709551615"), "版本越界");
export const d11ScopeSchema = z.object({ supplierId: d11IdSchema }).strict();
export const d11SaveSchema = d11ScopeSchema.extend({
  userId: d11IdSchema, requestId: z.string().uuid(), expectedVersion: d11VersionSchema,
  responsibility: z.enum(["owner", "employee"]), jobTitle: z.string().trim().min(1).max(80),
  capabilities: d11CapabilitiesSchema, note: z.string().trim().min(1).max(500),
  /** First grant to ANY unconfigured/legacy employee requires explicit human confirmation. */
  confirmExistingMember: z.boolean(),
}).strict();
export type D11SaveInput = z.infer<typeof d11SaveSchema>;
export type D11Grant = { supplierId: string; userId: string; version: string; configured: boolean; responsibility: "owner" | "employee"; jobTitle: string; capabilities: D11Capabilities; updatedAtMs: number | null };
export type D11Member = D11Grant & { name: string | null; username: string; active: boolean };
/** Construct only known DTO fields at callers. This never returns partial location/phone guesses. */
export function filterD11Receiver<T extends { receiverName: string; receiverPhone: string; receiverAddress: string }>(row: T, fullAddress: boolean): T {
  return fullAddress ? { ...row } : { ...row, receiverName: "已隐藏", receiverPhone: "已隐藏", receiverAddress: "已隐藏（未授权完整地址）" };
}
/** Only the known structured receiver fields are filtered; no re-parsing free text evidence. */
export function filterD11AftersaleReceiver<T extends { originalReceiver?: unknown; returnAddress?: unknown }>(row: T, fullAddress: boolean): T {
  return fullAddress ? { ...row } : { ...row, originalReceiver: { name: "已隐藏", phone: "已隐藏", address: "已隐藏" }, returnAddress: null };
}
