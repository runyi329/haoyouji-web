import { useRef, useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc";
import type { D05Problem } from "@shared/miban-architecture-d05-problems";
import { d02FundingFeedbackSchema, D02_FUNDING_KINDS, type D02FundingFeedback } from "@shared/miban-architecture-d02-feedback";
import { phase2ButtonClass, phase2InputClass } from "./mibanPhase2State";

/** Only mounted in internal D05 platform workbench. Buyer reads the same persisted D05 reply/timeline. */
export function D02FundingFeedbackPanel({ problem }: { problem: D05Problem }) {
  const identity = trpc.auth.me.useQuery(undefined, { retry: false });
  const mutation = trpc.mibanD02FundingFeedback.record.useMutation();
  const utils = trpc.useUtils();
  const request = useRef<D02FundingFeedback | null>(null);
  const [kind, setKind] = useState<D02FundingFeedback["kind"]>("restricted_commission_refund");
  const [draft, setDraft] = useState({ supplierId: "", supplierResponsibleId: "", nextFeedbackAt: "", responsibility: "pending_review", policyReference: "", evidenceReference: "", buyerFeedback: "" });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const set = (key: keyof typeof draft, value: string) => setDraft(d => ({ ...d, [key]: value }));
  const ready = identity.isSuccess && identity.data?.role === "super_admin" && !identity.error && !identity.isFetching && problem.scope === "order" && problem.status !== "resolved";
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!ready || mutation.isPending || uncertain || !identity.data) return;
    const checked = d02FundingFeedbackSchema.safeParse({ problemId: problem.id, requestId: request.current?.requestId ?? crypto.randomUUID(), expectedVersion: problem.version, kind,
      supplierId: draft.supplierId || null, supplierResponsibleId: draft.supplierResponsibleId || null, platformSupervisorId: String(identity.data.id),
      nextFeedbackAtMs: new Date(draft.nextFeedbackAt).getTime(), responsibility: draft.responsibility, policyReference: draft.policyReference, evidenceReference: draft.evidenceReference, buyerFeedback: draft.buyerFeedback });
    if (!checked.success) { setError(checked.error.issues.map(x => x.message).join("；")); return; }
    request.current = checked.data; setError("");
    try {
      await mutation.mutateAsync(checked.data); setSaved(true); request.current = null;
      void utils.mibanD05Problems.platformList.invalidate(); void utils.mibanD05Problems.platformDetail.invalidate();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "提交结果待核对");
      // Never swap UUID and resend after an error. Read D05 event/timeline with the original request first.
      setUncertain(true);
    }
  }
  if (!ready) return null;
  return <details className="rounded-xl border border-orange-100 p-3 text-xs leading-6"><summary className="cursor-pointer font-semibold">受限佣金退款／运费／待扣回人工责任反馈</summary>
    <p>只回复原D05问题工单，不改变原米农团队、退款保护或钱包。资金受限、资料未知时不得伪装已退款、已补贴或已追回。</p>
    {saved ? <p role="status">责任与反馈已保存到原问题工单及历史事件；非资金执行。</p> : <form className="space-y-3" onSubmit={submit}><fieldset className="space-y-3" disabled={mutation.isPending || uncertain}>
      <label className="block">资金问题类别<select className={phase2InputClass} value={kind} onChange={e => setKind(e.target.value as D02FundingFeedback["kind"])}>{Object.entries(D02_FUNDING_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
      {([ ["supplierId", "订单真实商家ID（未知则留空交平台）"], ["supplierResponsibleId", "当前商家资金负责人用户ID"], ["policyReference", "核对责任政策引用"], ["evidenceReference", "真实证据引用"] ] as const).map(([k, label]) => <label key={k} className="block">{label}<input className={phase2InputClass} value={draft[k]} onChange={e => set(k, e.target.value)} maxLength={k.endsWith("Id") ? 10 : 160} /></label>)}
      <p>平台督办人为当前本人用户 {identity.data?.id}，不可代入他人。归属不明确不得任意指定商家。</p>
      <label className="block">承担政策<select className={phase2InputClass} value={draft.responsibility} onChange={e => set("responsibility", e.target.value)}><option value="pending_review">待人工核定</option><option value="supplier">经核对商家负责</option><option value="platform_approved_contract">平台已批准合同约定（非自动支付）</option></select></label>
      <label className="block">下次向买家反馈时间（非退款期限）<input type="datetime-local" className={phase2InputClass} value={draft.nextFeedbackAt} onChange={e => set("nextFeedbackAt", e.target.value)} required /></label>
      <label className="block">向买家反馈<textarea className={phase2InputClass} value={draft.buyerFeedback} onChange={e => set("buyerFeedback", e.target.value)} maxLength={700} rows={4} required /></label>
    </fieldset><button className={`${phase2ButtonClass} w-full`} disabled={mutation.isPending || uncertain}>{mutation.isPending ? "保存中…" : "留证并向买家反馈（不执行资金）"}</button></form>}
    {error && <p role="alert" className="text-red-700 break-words">{error}</p>}{uncertain && <p className="break-all">请按原请求 {request.current?.requestId} 在本问题单详情/时间线只读核对；本表已暂停，不自动换号重做。</p>}
  </details>;
}
