import { z } from "zod";
import { FULFILLMENT_CARRIERS, normalizeTrackingCompany } from "./miban-fulfillment";

// Names stay owned by the existing fulfillment contract; provider codes have one source.
const codes = ["shunfeng", "zhongtong", "yuantong", "shentong", "yunda", "jd", "youzhengguonei", "ems", "jtexpress", "debangkuaidi", "huitongkuaidi"] as const;
export const D27_LOGISTICS_CARRIERS = FULFILLMENT_CARRIERS.map((name, index) => ({ name, code: codes[index] }));
export const D27_TRACKING_PATTERN = /^[A-Za-z0-9-]{6,32}$/;
export const D27_CAPABILITY_NOTICE = "保存发货不等于可自动查件。站内接口范围为11家服务商、6—32字符字母/数字/连字符单号；真实上线能力未核对时仍未知，可人工查件。订阅200/501仅待已验签回调，不代表送达。";
export function resolveD27CarrierCode(value: string): string | null {
  if (typeof value !== "string" || value.length > 128) return null;
  const text = value.normalize("NFKC").trim();
  return D27_LOGISTICS_CARRIERS.find(c => c.code === text.toLowerCase() || c.name === normalizeTrackingCompany(value))?.code ?? null;
}
export function getD27ShipmentCapability(company: string, trackingNo: string) {
  const carrierCode = resolveD27CarrierCode(company);
  const eligible = Boolean(carrierCode && D27_TRACKING_PATTERN.test(trackingNo.trim()));
  return { carrierCode, eligible, mode: eligible ? "eligible_unverified" as const : "manual_only" as const,
    message: !carrierCode ? "该服务商不在站内11家范围，保留发货记录并人工查件。" : !eligible ? "该单号不在站内6—32字符范围，保留发货记录并人工查件。" : "符合站内接口参数范围；不代表真实查询、HTTPS推送或套餐额度已验证。" };
}
// Legacy subscriptionStatus=active means accepted by provider, not callback receipt.
export function getD27SubscriptionEvidence(status: string, authenticatedCallbackPersisted: boolean) {
  if (authenticatedCallbackPersisted) return "verified_callback_received" as const;
  return ["pending", "active", "shutdown"].includes(status) ? "awaiting_verified_callback" as const : "unknown" as const;
}
export const D27_CHECKS = ["query", "subscription", "https_callback", "restart_persistence", "quota"] as const;
export type D27Check = typeof D27_CHECKS[number];
export const D27_CHECK_LABELS: Record<D27Check, string> = { query: "真实查询", subscription: "订阅提交（仅待回调）", https_callback: "HTTPS验签接收并落盘", restart_persistence: "重启后持久读取", quota: "套餐与剩余单量" };
const reference = z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const epoch = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const httpsOrigin = z.string().max(300).url().refine(value => {
  try { const u = new URL(value); return u.protocol === "https:" && !u.username && !u.password && !u.hash && !u.search && u.pathname === "/"; } catch { return false; }
}, "仅允许无凭据和查询参数的HTTPS源站");
export const d27ScopeSchema = z.object({ deploymentRef: reference, accountRef: reference, carrierCode: z.enum(codes) }).strict();
export type D27Scope = z.infer<typeof d27ScopeSchema>;
export const d27EvidenceSchema = d27ScopeSchema.extend({
  requestId: z.string().uuid(), check: z.enum(D27_CHECKS), outcome: z.enum(["passed", "failed"]),
  authorizationRef: reference, evidenceRef: reference, evidenceSha256: digest,
  observedAt: epoch, validUntil: epoch,
  proof: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("query"), resultCode: z.string().regex(/^\d{3}$/), recordCount: z.number().int().min(0).max(200), parcelDigest: digest }).strict(),
    z.object({ kind: z.literal("subscription"), resultCode: z.string().regex(/^\d{3}$/), parcelDigest: digest }).strict(),
    z.object({ kind: z.literal("https_callback"), origin: httpsOrigin, signatureVerified: z.boolean(), durablyPersisted: z.boolean(), parcelDigest: digest, payloadDigest: digest }).strict(),
    z.object({ kind: z.literal("restart_persistence"), beforeProcessRef: reference, afterProcessRef: reference, persistedDigest: digest, rereadDigest: digest, parcelDigest: digest }).strict(),
    z.object({ kind: z.literal("quota"), planRef: reference, remainingUnits: z.string().regex(/^(0|[1-9]\d{0,19})$/) }).strict(),
  ]),
}).strict().superRefine((v, ctx) => {
  if (v.validUntil <= v.observedAt) ctx.addIssue({ code: "custom", message: "证据有效期必须晚于观察时间" });
  if (v.proof.kind !== v.check) ctx.addIssue({ code: "custom", message: "证明类型不匹配" });
  if (v.outcome !== "passed") return;
  const p = v.proof;
  if (p.kind === "query" && (p.resultCode !== "200" || p.recordCount < 1) ||
      p.kind === "subscription" && !["200", "501"].includes(p.resultCode) ||
      p.kind === "https_callback" && (!p.signatureVerified || !p.durablyPersisted) ||
      p.kind === "restart_persistence" && (p.beforeProcessRef === p.afterProcessRef || p.persistedDigest !== p.rereadDigest) ||
      p.kind === "quota" && BigInt(p.remainingUnits) <= BigInt(0)) ctx.addIssue({ code: "custom", message: "成功结论缺少对应证明" });
});
export type D27Evidence = z.infer<typeof d27EvidenceSchema>;
export const d27ReviewSchema = z.object({ requestId: z.string().uuid(), subjectId: z.string().uuid(), decision: z.enum(["approved", "rejected"]), reviewRef: reference }).strict();
export type D27Review = z.infer<typeof d27ReviewSchema>;
export interface D27Event {
  requestId: string; subjectId: string; actorId: string; action: "register" | "review";
  inputHash: string; input: D27Evidence | D27Review; createdAt: number;
}
export interface D27EvidenceReceipt { requestId: string; subjectId: string; action: "register" | "review"; recordedAt: number }
export interface D27LaunchStatus {
  scope: D27Scope; checkedAt: number; state: "unknown" | "blocked" | "verified"; manualQueryAvailable: true;
  interpretation: "manually_reviewed_evidence_not_live_provider_guarantee";
  checks: { check: D27Check; state: "unknown" | "failed" | "verified"; subjectId: string | null; observedAt: number | null; validUntil: number | null; reason: string }[];
  pending: { subjectId: string; check: D27Check; outcome: "passed" | "failed"; evidenceRef: string; evidenceSha256: string; observedAt: number; actorId: string }[];
}
export function evaluateD27LaunchEvidence(scope: D27Scope, events: D27Event[], now: number): D27LaunchStatus {
  const matching = events.filter(e => e.action === "register" && (e.input as D27Evidence).deploymentRef === scope.deploymentRef);
  // Scope is fully checked below; never reuse evidence from another account, carrier, or release.
  const registers = matching.filter(e => { const v = e.input as D27Evidence; return v.accountRef === scope.accountRef && v.carrierCode === scope.carrierCode; });
  const reviewFor = (e: D27Event) => events.find(r => r.action === "review" && r.subjectId === e.requestId && r.actorId !== e.actorId);
  const checks: D27LaunchStatus["checks"] = D27_CHECKS.map(check => {
    const candidates = registers.filter(e => (e.input as D27Evidence).check === check).sort((a, b) => b.createdAt - a.createdAt || b.requestId.localeCompare(a.requestId));
    const e = candidates[0], v = e?.input as D27Evidence | undefined, r = e && reviewFor(e)?.input as D27Review | undefined;
    if (e && candidates.length > 1 && candidates[1].createdAt === e.createdAt) return { check, state: "unknown" as const, subjectId: null, observedAt: null, validUntil: null, reason: "同毫秒证据先后未知，请重新登记核对版本" };
    if (!e || !v || !r) return { check, state: "unknown" as const, subjectId: null, observedAt: null, validUntil: null, reason: "未独立复核" };
    const common = { check, subjectId: e.requestId, observedAt: v.observedAt, validUntil: v.validUntil };
    if (v.observedAt > now || v.validUntil <= now) return { ...common, state: "unknown" as const, reason: "证据过期或时间不可确认" };
    if (r.decision !== "approved" || v.outcome !== "passed") return { ...common, state: "failed" as const, reason: "复核未通过或实际失败" };
    return { ...common, state: "verified" as const, reason: check === "subscription" ? "仅证明提交或重复订阅；待HTTPS回调证据" : "人工证据已独立复核，不是实时服务保证" };
  });
  // Parcel-bound checks must prove the same parcel; unrelated successes cannot compose a loop.
  const parcelChecks = checks.filter(c => c.check !== "quota" && c.state === "verified");
  const parcelDigests = parcelChecks.map(c => { const e = registers.find(r => r.requestId === c.subjectId)!; const p = (e.input as D27Evidence).proof; return "parcelDigest" in p ? p.parcelDigest : ""; });
  if (new Set(parcelDigests).size > 1) parcelChecks.forEach(c => { c.state = "unknown"; c.reason = "核验包裹不一致，不能拼接上线闭环"; });
  return { scope, checkedAt: now, state: checks.some(c => c.state === "failed") ? "blocked" : checks.every(c => c.state === "verified") ? "verified" : "unknown",
    manualQueryAvailable: true, interpretation: "manually_reviewed_evidence_not_live_provider_guarantee", checks,
    pending: registers.filter(e => !reviewFor(e)).map(e => { const v = e.input as D27Evidence; return { subjectId: e.requestId, check: v.check, outcome: v.outcome, evidenceRef: v.evidenceRef, evidenceSha256: v.evidenceSha256, observedAt: v.observedAt, actorId: e.actorId }; }) };
}
