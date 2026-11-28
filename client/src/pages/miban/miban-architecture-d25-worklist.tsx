import { useCallback, useEffect, useState } from "react";
import { createTRPCReact } from "@trpc/react-query";
import { trpc } from "@/lib/trpc";
import type { D25FeatureRoot } from "../../../../server/miban-architecture-d25-router";
import { D25_KIND_LABELS, D25_POLICY, type D25Command, type D25WorkItem } from "@shared/miban-architecture-d25";
import type { StatementDTO } from "@shared/miban-settlement-statements";
import { phase2ButtonClass, phase2InputClass, phase2FailureText, phase2IsConflict } from "./mibanPhase2State";
import { usePhase2CommandLifetime, usePhase2AuthorizationFailure, phase2IsAuthorizationFailure } from "./mibanPhase2Hooks";
import { Phase2Notice } from "./mibanPhase2Ui";
type Client = ReturnType<typeof createTRPCReact<D25FeatureRoot>>;
const api = trpc as unknown as Client;
type Props = { statement: StatementDTO; mode: "platform" | "supplier"; readOnly: boolean; onChanged: () => void };
export function D25PolicyNotice() { return <Phase2Notice>{D25_POLICY}</Phase2Notice>; }
function ItemEditor({ item, statement, mode, readOnly, onChanged }: Props & { item: D25WorkItem }) {
  const { gate, alive } = usePhase2CommandLifetime();
  const [platformOwner, setPlatformOwner] = useState(item.task?.platformOwnerId ?? ""), [supplierOwner, setSupplierOwner] = useState(item.task?.supplierOwnerId ?? "");
  const [reviewAt, setReviewAt] = useState(item.task ? String(item.task.reviewAt) : ""), [condition, setCondition] = useState(item.task?.reviewCondition ?? "");
  const [note, setNote] = useState(""), [evidence, setEvidence] = useState(""), [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false), [blocked, setBlocked] = useState(false);
  const [target, setTarget] = useState(""), [targetRevision, setTargetRevision] = useState(""), [asset, setAsset] = useState(""), [delta, setDelta] = useState("");
  const admin = api.mibanSettlementStatements.adminWorkCommand.useMutation(), mine = api.mibanSettlementStatements.myWorkCommand.useMutation();
  useEffect(() => {
    if (!gate.current.pending) { gate.current.clear(); setBlocked(false); }
  }, [gate, item.sourceDigest, item.task?.version, statement.revision, statement.version]);
  async function submit(operation: D25Command["operation"]) {
    if (busy || blocked || readOnly || gate.current.pending) return;
    setBusy(true); setError(""); setNotice("");
    const body = { supplierId: statement.supplierId, id: statement.id, orderId: item.orderId, kind: item.kind,
      expectedRevision: statement.revision, expectedVersion: statement.version, expectedContentHash: statement.contentHash,
      expectedSourceDigest: item.sourceDigest, expectedTaskVersion: item.task?.version ?? 0, note, evidenceReference: evidence, operation };
    try {
      const r = await gate.current.run(JSON.stringify(body), requestId => (mode === "platform" ? admin : mine).mutateAsync({ ...body, requestId }));
      if (!r.skipped && alive.current) { setNotice("处理记录已保存；没有释放、打款、追回或结转。"); onChanged(); }
    } catch (e) { if (alive.current) { setError(phase2FailureText(e)); if (phase2IsConflict(e) || phase2IsAuthorizationFailure(e)) setBlocked(true); } }
    finally { if (alive.current) setBusy(false); }
  }
  const disabled = readOnly || busy || blocked;
  return <article className="min-w-0 space-y-2 rounded-xl border p-3 text-xs leading-6">
    <h5 className="font-semibold break-words">{item.orderNo} · {D25_KIND_LABELS[item.kind]}</h5>
    <p>当前来源分类：{item.classification}；{item.sourceCurrent ? "原期冻结来源一致" : "原期来源已变化，须原期修订和双方重确认"}</p>
    <p>合同到期：{item.eligibleAt == null ? "待核对" : new Date(item.eligibleAt).toLocaleString()}；{item.dueForReview ? "已到人工复核时间（不释放）" : "按指定条件人工跟进"}</p>
    {item.recoveryAssets.map(a => <p key={a.assetCode}>{a.assetCode} 待扣回 {a.amount}（非已追回）</p>)}
    <p>{item.task ? `平台督办 ${item.task.platformOwnerId} ／商家责任人 ${item.task.supplierOwnerId}；复核时间 ${new Date(item.task.reviewAt).toLocaleString()}；${item.task.status === "reviewed" ? "本次复核已记录（非资金终局）" : "待跟进"}` : "尚未指定双方责任人"}</p>
    {item.task && <p className="break-words">复核条件：{item.task.reviewCondition}</p>}
    {!readOnly && <>
      <label className="block">处理说明<textarea className={phase2InputClass} value={note} onChange={e => setNote(e.target.value)} disabled={disabled} /></label>
      <label className="block">处理证据引用<input className={phase2InputClass} value={evidence} onChange={e => setEvidence(e.target.value)} disabled={disabled} /></label>
      {mode === "platform" && <>
        <label className="block">平台督办用户ID<input className={phase2InputClass} inputMode="numeric" value={platformOwner} onChange={e => setPlatformOwner(e.target.value)} disabled={disabled} /></label>
        <label className="block">商家责任用户ID<input className={phase2InputClass} inputMode="numeric" value={supplierOwner} onChange={e => setSupplierOwner(e.target.value)} disabled={disabled} /></label>
        <label className="block">人工复核时间（epoch毫秒）<input className={phase2InputClass} inputMode="numeric" value={reviewAt} onChange={e => setReviewAt(e.target.value)} disabled={disabled} /></label>
        <label className="block">解除／复核条件<textarea className={phase2InputClass} value={condition} onChange={e => setCondition(e.target.value)} disabled={disabled} /></label>
        <button className={phase2ButtonClass} disabled={disabled || !note || !evidence || !platformOwner || !supplierOwner || !reviewAt || !condition} onClick={() => void submit({ action: "assign", platformOwnerId: platformOwner, supplierOwnerId: supplierOwner, reviewAt: Number(reviewAt), reviewCondition: condition })}>保存责任人与复核条件</button>
      </>}
      <div className="flex flex-wrap gap-2"><button className={phase2ButtonClass} disabled={disabled || !item.task || !note || !evidence} onClick={() => void submit({ action: "record" })}>追加处理记录</button>
      {mode === "platform" && <button className={phase2ButtonClass} disabled={disabled || !item.task || !note || !evidence} onClick={() => void submit({ action: "review_complete" })}>登记原期重确认后的复核结果</button>}</div>
      {mode === "platform" && <details><summary>追加跨期调整引用（未批准，不执行结转）</summary>
        <label className="block">目标周期ID<input className={phase2InputClass} value={target} onChange={e => setTarget(e.target.value)} disabled={disabled} /></label>
        <label className="block">目标修订<input className={phase2InputClass} inputMode="numeric" value={targetRevision} onChange={e => setTargetRevision(e.target.value)} disabled={disabled} /></label>
        <label className="block">原币代码<input className={phase2InputClass} value={asset} onChange={e => setAsset(e.target.value)} disabled={disabled} /></label>
        <label className="block">带正负号的逐币差额文本<input className={phase2InputClass} value={delta} onChange={e => setDelta(e.target.value)} disabled={disabled} /></label>
        <button className={phase2ButtonClass} disabled={disabled || !item.task || !note || !evidence || !target || !targetRevision || !asset || !delta} onClick={() => void submit({ action: "reference_adjustment", targetStatementId: target, targetRevision: Number(targetRevision), assetCode: asset, delta })}>仅留待批准引用</button>
      </details>}
    </>}
    {error && <Phase2Notice error>{error}；草稿保留，不自动重投。请刷新清单重新核对。</Phase2Notice>}{notice && <Phase2Notice>{notice}</Phase2Notice>}
    <div aria-label="人工处理历史" className="space-y-1 break-words">{item.events.map((e, i) => <p key={i}>{new Date(e.createdAt).toLocaleString()} · 原期修订{e.revision} · 本人{e.actorId} · {e.note} · {e.evidenceReference}{e.adjustment && ` ／待批准目标${e.adjustment.targetStatementId}修订${e.adjustment.targetRevision} ${e.adjustment.assetCode} ${e.adjustment.delta}，未结转`}</p>)}</div>
  </article>;
}
export default function MibanArchitectureD25Worklist(props: Props) {
  const [revoked, setRevoked] = useState(false);
  const invalidate = useCallback(() => setRevoked(true), []);
  const input = { supplierId: props.statement.supplierId, id: props.statement.id };
  const admin = api.mibanSettlementStatements.adminWorklist.useQuery(input, { enabled: !revoked && props.mode === "platform", retry: false });
  const mine = api.mibanSettlementStatements.myWorklist.useQuery(input, { enabled: !revoked && props.mode === "supplier", retry: false });
  const q = props.mode === "platform" ? admin : mine;
  usePhase2AuthorizationFailure(q.error, invalidate);
  if (revoked || phase2IsAuthorizationFailure(q.error)) return <Phase2Notice error>人工清单当前授权失效，已清屏。</Phase2Notice>;
  return <section className="min-w-0 space-y-3" aria-label="到期暂缓待扣回人工清单"><h4 className="text-sm font-semibold">到期／暂缓解除／待扣回人工清单</h4><D25PolicyNotice />
    <button className={phase2ButtonClass} disabled={q.isFetching} onClick={() => void q.refetch()}>刷新真实来源及人工清单</button>
    {q.error ? <Phase2Notice error>读取失败，不是空清单：{q.error.message}</Phase2Notice> : !q.data ? <p role="status">正在读取人工工作清单…</p> : q.data.revision !== props.statement.revision || q.data.version !== props.statement.version || q.data.contentHash !== props.statement.contentHash ? <Phase2Notice error>周期版本已变化，请先刷新原期详情；不展示旧清单。</Phase2Notice> : q.data.items.length === 0 ? <p className="text-xs">当前周期无上述待跟进来源，不代表资金可释放。</p> : q.data.items.map(item => <ItemEditor key={`${item.orderId}:${item.kind}`} {...props} item={item} readOnly={props.readOnly || q.isFetching} onChanged={() => { void q.refetch(); props.onChanged(); }} />)}
  </section>;
}
