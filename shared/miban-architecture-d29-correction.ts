export type D29CorrectionKind = "entry_error" | "high_risk" | "reship";
export type D29CorrectionFields = {
  correctionReason?: string;
  correctionKind?: D29CorrectionKind;
  platformReviewNote?: string;
};
export type D29CorrectionAudit = {
  id: string;
  actorId: string;
  occurredAtMs: number | null;
  reason: string | null;
  kind: D29CorrectionKind | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  beforeTrackingCompany: string | null;
  beforeTrackingNo: string | null;
  afterTrackingCompany: string | null;
  afterTrackingNo: string | null;
};
export const D29_CORRECTION_NOTICE = "更正不重置首次发货或自动收货期限；真实重寄请走独立售后补发，不能反复更正冒充多包裹。";
export const D29_CSV_COMPATIBILITY = "旧三列CSV/XLSX仍可导入，正常发货不受影响；更正必须在每行补填具体原因，不会自动填入通用原因。可选列：更正原因、更正类型、平台复核说明。";
export function normalizeD29Correction(fields: D29CorrectionFields): D29CorrectionFields {
  const reason = fields.correctionReason?.trim();
  const note = fields.platformReviewNote?.trim();
  return {
    ...(fields.correctionReason !== undefined ? { correctionReason: reason } : {}),
    ...(fields.correctionKind !== undefined ? { correctionKind: fields.correctionKind } : {}),
    ...(fields.platformReviewNote !== undefined ? { platformReviewNote: note } : {}),
  };
}
export function d29CorrectionError(mode: "ship" | "correct", fields: D29CorrectionFields): string | undefined {
  if (mode !== "correct") return;
  const reason = fields.correctionReason?.trim();
  if (!reason) return "物流更正必须填写具体更正原因；旧版无原因请求不再接受，请升级客户端或逐行补填";
  if (reason.length < 4 || reason.length > 500 || /[\u0000-\u001f\u007f]/.test(reason))
    return "更正原因须为4至500字符的具体说明，不能包含控制字符";
  if (/^(更正|修正|修改|其他|默认|无|无原因|录入错误|物流更正|correct|correction|default|n\/?a)$/i.test(reason))
    return "请说明具体录入错误及核对依据，不能使用通用默认原因";
  if (fields.correctionKind && !["entry_error", "high_risk", "reship"].includes(fields.correctionKind))
    return "更正类型无效";
  if (fields.platformReviewNote !== undefined && (fields.platformReviewNote.length > 500 || /[\u0000-\u001f\u007f]/.test(fields.platformReviewNote)))
    return "平台复核说明无效";
}
export function d29SameCorrection(a: D29CorrectionFields, b: D29CorrectionFields): boolean {
  const x = normalizeD29Correction(a), y = normalizeD29Correction(b);
  return x.correctionReason === y.correctionReason && x.correctionKind === y.correctionKind && x.platformReviewNote === y.platformReviewNote;
}
