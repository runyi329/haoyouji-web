import { TRPCError } from "@trpc/server";
import {
  d29CorrectionError,
  type D29CorrectionAudit,
  type D29CorrectionFields,
} from "../shared/miban-architecture-d29-correction";
import type { SupplierSqlExecutor, SupplierActor } from "./miban-supplier";

/** Platform-owned policy, not accepted from a request. The third correction needs explicit review.
 * No new table or second shipping ledger: count and latest evidence come from the original audit. */
export const D29_DEFAULT_REVIEW_POLICY = Object.freeze({ requireReviewAfterCorrections: 2 });
export type D29ReviewPolicy = { requireReviewAfterCorrections: number };
type AuditRecord = { id: string; actorId: string; supplierId: string | null; beforeJson: unknown; afterJson: unknown; occurredAtMs: string | number | null };
function json(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("物流纠正审计格式不可核对");
    return parsed as Record<string, unknown>;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("物流纠正审计格式不可核对");
  return value as Record<string, unknown>;
}
const text = (value: unknown) => typeof value === "string" ? value : null;
export async function readD29CorrectionContext(
  db: SupplierSqlExecutor, orderId: string, supplierId?: string,
): Promise<{ correctionCount: number; latest: D29CorrectionAudit | null }> {
  // Existing TIMESTAMP is converted by MySQL; never parse a local DATETIME as UTC.
  const [counts] = await db.execute(
    "SELECT COUNT(*) AS correctionCount FROM miban_supplier_audit WHERE order_id=? AND action='correct_tracking'",
    [orderId],
  ) as [{ correctionCount: string | number }[], unknown];
  const count = Number(counts[0]?.correctionCount);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error("物流纠正次数不可核对");
  const [rows] = await db.execute(
    "SELECT CAST(id AS CHAR) AS id,CAST(actor_id AS CHAR) AS actorId,CAST(supplier_id AS CHAR) AS supplierId,before_json AS beforeJson,after_json AS afterJson,CAST(ROUND(UNIX_TIMESTAMP(created_at)*1000) AS CHAR) AS occurredAtMs FROM miban_supplier_audit WHERE order_id=? AND action='correct_tracking' ORDER BY id DESC LIMIT 1",
    [orderId],
  ) as [AuditRecord[], unknown];
  const record = rows[0];
  if (!record) {
    if (count !== 0) throw new Error("物流纠正审计不完整");
    return { correctionCount: count, latest: null };
  }
  // Reassignment does not grant the new merchant another merchant's historical audit.
  if (supplierId !== undefined && record.supplierId !== supplierId) return { correctionCount: count, latest: null };
  const before = json(record.beforeJson), after = json(record.afterJson);
  const evidence = after.correction == null ? null : json(after.correction);
  const occurredAtMs = evidence && typeof evidence.occurredAtMs === "number" ? evidence.occurredAtMs : record.occurredAtMs === null ? null : Number(record.occurredAtMs);
  if (occurredAtMs !== null && (!Number.isSafeInteger(occurredAtMs) || occurredAtMs < 0)) throw new Error("物流纠正时间不可核对");
  return {
    correctionCount: count,
    latest: {
      id: String(record.id), actorId: String(record.actorId), occurredAtMs,
      reason: text(evidence?.reason),
      kind: evidence?.kind === "entry_error" || evidence?.kind === "high_risk" || evidence?.kind === "reship" ? evidence.kind : null,
      reviewedBy: text(evidence?.reviewedBy), reviewNote: text(evidence?.reviewNote),
      beforeTrackingCompany: text(before.trackingCompany), beforeTrackingNo: text(before.trackingNo),
      afterTrackingCompany: text(after.trackingCompany), afterTrackingNo: text(after.trackingNo),
    },
  };
}
export function assertD29CorrectionReview(
  actor: SupplierActor, fields: D29CorrectionFields, correctionCount: number,
  policy: D29ReviewPolicy = D29_DEFAULT_REVIEW_POLICY,
): { kind: "entry_error" | "high_risk"; reviewedBy: string | null; reviewNote: string | null } {
  const message = d29CorrectionError("correct", fields);
  if (message) throw new TRPCError({ code: "BAD_REQUEST", message });
  if (!Number.isSafeInteger(policy.requireReviewAfterCorrections) || policy.requireReviewAfterCorrections < 0)
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "平台物流纠正复核策略不可用" });
  if (!Number.isSafeInteger(correctionCount) || correctionCount < 0) throw new Error("物流纠正次数不可核对");
  if (fields.correctionKind === "reship")
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "真实重寄不能覆盖首发运单，请交平台复核并使用既有售后独立补发流程；本入口不支持多包裹" });
  const highRisk = fields.correctionKind === "high_risk" || correctionCount >= policy.requireReviewAfterCorrections;
  const note = fields.platformReviewNote?.trim();
  if (highRisk || note) {
    if (actor.role !== "super_admin")
      throw new TRPCError({ code: "FORBIDDEN", message: "高风险、重复纠正须由平台当前管理员核对后提交；商家不能自填平台复核说明绕过" });
    if (!note || note.length < 8 || note.length > 500 || /[\u0000-\u001f\u007f]/.test(note))
      throw new TRPCError({ code: "BAD_REQUEST", message: "请填写8至500字符的平台人工复核依据，不能仅提供管理员身份" });
  }
  return { kind: highRisk ? "high_risk" : "entry_error", reviewedBy: note ? String(actor.id) : null, reviewNote: note || null };
}
