import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { ShieldCheck, ArrowLeft, RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { d13CreateSchema, d13FieldsSchema, d13CommandSchema, type D13Case, type D13Command } from "@shared/miban-architecture-d13";
import { createPhase2CommandGate, phase2ButtonClass, phase2InputClass, phase2CardClass } from "./mibanPhase2State";

const BASE = "/p/proj_hzxm2t";
const statusLabels: Record<string, string> = { draft: "草稿", decided: "已登记措施 · 待告知", notified: "已告知", appealed: "申诉待独立复核", reviewed: "已独立复核", restoration_pending: "恢复待独立核验", resolved: "已解除本案措施", archived: "草稿撤销留存" };
const time = (ms: number) => new Date(ms).toLocaleString("zh-CN");
const refs = (s: string) => s.split("\n").map(x => x.trim()).filter(Boolean);
const blank = { title: "", reference: "", ruleVersion: "", clause: "", scope: "", internalRefs: "", disclosedRefs: "", conditions: "", reviewerId: "", sourceKind: "merchant_profile", sourceId: "", sourceOrder: "", sourceVersion: "" };
type Draft = typeof blank;
function fields(d: Draft) {
  const conditions = refs(d.conditions).map(line => { const i = line.indexOf("|"); return { id: i >= 0 ? line.slice(0, i).trim() : "", text: i >= 0 ? line.slice(i + 1).trim() : "" }; });
  const source = d.sourceKind === "merchant_profile" ? { kind: "merchant_profile" as const, version: Number(d.sourceVersion) } : { kind: d.sourceKind as "aftersale" | "aftersale_item", id: d.sourceId, orderId: d.sourceOrder };
  return d13FieldsSchema.parse({ title: d.title, rule: { reference: d.reference, version: d.ruleVersion, clause: d.clause }, scope: d.scope, internalEvidenceRefs: refs(d.internalRefs), disclosedEvidenceRefs: refs(d.disclosedRefs), conditions, sources: [source] });
}
function draftFrom(c: D13Case): Draft {
  const s = c.sources[0]; return { title: c.title, reference: c.rule.reference, ruleVersion: c.rule.version, clause: c.rule.clause, scope: c.scope, internalRefs: c.internalEvidenceRefs.join("\n"), disclosedRefs: c.disclosedEvidenceRefs.join("\n"), conditions: c.conditions.map(x => `${x.id}|${x.text}`).join("\n"), reviewerId: c.reviewerId, sourceKind: s.kind, sourceId: s.kind === "merchant_profile" ? "" : s.id, sourceOrder: s.kind === "merchant_profile" ? "" : s.orderId, sourceVersion: s.kind === "merchant_profile" ? String(s.version) : "" };
}
export default function MibanArchitectureD13Workspace() {
  const identity = trpc.auth.me.useQuery(undefined, { retry: false, staleTime: 0, refetchOnWindowFocus: true });
  return <main className="mx-auto max-w-[480px] space-y-3 px-4 pb-24 pt-4 text-gray-800">
    <Link className={phase2ButtonClass} href={BASE + "/supplier"}><ArrowLeft className="h-4 w-4" />返回内部商家工作区</Link>
    <h1 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="h-5 w-5 text-orange-600" />监督案件 · 告知与申诉</h1>
    <p className="text-xs leading-6 text-gray-500">平台人工监督、当事商家申诉、指定独立负责人复核。不自动罚扣。紧急暂停新单与D10正常退出分开，不恢复原停用商家或覆盖历史卖家。</p>
    {!identity.isSuccess || identity.isFetching || identity.error || !identity.data ? <p role="alert">正在确认本人身份；确认失败不展示历史案件。</p> : <Workspace key={identity.data.id} actorId={String(identity.data.id)} />}
  </main>;
}
function Workspace({ actorId }: { actorId: string }) {
  const access = trpc.mibanD13Supervision.access.useQuery(undefined, { retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const [supplierId, setSupplierId] = useState(""), [mode, setMode] = useState<"platform" | "merchant">("merchant");
  const allowed = access.isSuccess && !access.error && !access.isFetching && access.data.actorId === actorId;
  return <section className="space-y-3">
    {access.error && <p role="alert">当前授权读取失败：{access.error.message}。已隐藏旧范围。<button className={phase2ButtonClass} onClick={() => void access.refetch()}>重新核验</button></p>}
    {allowed && <>
      {access.data.isPlatform && <label className="block text-xs">本人职责<select className={phase2InputClass} value={mode} onChange={e => { setSupplierId(""); setMode(e.target.value as typeof mode); }}><option value="merchant">当事商家成员（只申诉）</option><option value="platform">平台监督/指定独立复核</option></select></label>}
      <label className="block text-xs">当前真实商家<select className={phase2InputClass} value={supplierId} onChange={e => setSupplierId(e.target.value)}><option value="">请选择，不默认代选</option>{access.data.suppliers.map(s => <option key={s.id} value={s.id}>{s.name}{s.active ? "" : "（原停用，仍可申诉）"}</option>)}</select></label>
      {supplierId && <Cases key={`${actorId}:${mode}:${supplierId}`} actorId={actorId} supplierId={supplierId} mode={access.data.isPlatform ? mode : "merchant"} />}
    </>}
  </section>;
}
function DraftForm({ draft, setDraft }: { draft: Draft; setDraft: (d: Draft) => void }) {
  const values: { key: keyof Draft; label: string; multiline?: boolean }[] = [
    { key: "title", label: "案件标题" }, { key: "reviewerId", label: "指定独立复核本人账户ID（平台且非当事成员）" },
    { key: "reference", label: "真实规则依据编号" }, { key: "ruleVersion", label: "规则版本" }, { key: "clause", label: "适用条款正文", multiline: true },
    { key: "scope", label: "处置责任与影响范围", multiline: true }, { key: "internalRefs", label: "内部证据编号（逐行，仅平台）", multiline: true },
    { key: "disclosedRefs", label: "明确向当事商家披露的证据编号（逐行）", multiline: true }, { key: "conditions", label: "逐行恢复条件：条件ID|条件正文", multiline: true },
  ];
  return <div className="space-y-2">{values.map(v => <label key={v.key} className="block text-xs">{v.label}{v.multiline ? <textarea className={phase2InputClass} rows={3} value={draft[v.key]} onChange={e => setDraft({ ...draft, [v.key]: e.target.value })} /> : <input className={phase2InputClass} value={draft[v.key]} onChange={e => setDraft({ ...draft, [v.key]: e.target.value })} />}</label>)}
    <label className="block text-xs">真实来源<select className={phase2InputClass} value={draft.sourceKind} onChange={e => setDraft({ ...draft, sourceKind: e.target.value })}><option value="merchant_profile">既有经营资质版本</option><option value="aftersale">既有售后案件</option><option value="aftersale_item">既有逐行售后案件</option></select></label>
    {draft.sourceKind === "merchant_profile" ? <label className="block text-xs">已核对的真实资质版本<input className={phase2InputClass} inputMode="numeric" value={draft.sourceVersion} onChange={e => setDraft({ ...draft, sourceVersion: e.target.value })} /></label> : <><label className="block text-xs">既有售后案件ID<input className={phase2InputClass} value={draft.sourceId} onChange={e => setDraft({ ...draft, sourceId: e.target.value })} /></label><label className="block text-xs">既有订单内部ID<input className={phase2InputClass} value={draft.sourceOrder} onChange={e => setDraft({ ...draft, sourceOrder: e.target.value })} /></label></>}
  </div>;
}
function Cases({ actorId, supplierId, mode }: { actorId: string; supplierId: string; mode: "platform" | "merchant" }) {
  const [page, setPage] = useState(1), [caseId, setCaseId] = useState(""), [draft, setDraft] = useState<Draft>(blank), [creating, setCreating] = useState(false);
  const [error, setError] = useState(""), [uncertain, setUncertain] = useState(false), [pending, setPending] = useState(false), [requestId, setRequestId] = useState("");
  const [action, setAction] = useState<D13Command["action"]>(mode === "platform" ? "notify" : "appeal"), [reason, setReason] = useState(""), [evidence, setEvidence] = useState(""), [measure, setMeasure] = useState<"rectification" | "stop_new_orders">("rectification"), [emergency, setEmergency] = useState(false), [outcome, setOutcome] = useState<"uphold" | "overturn" | "remediate">("remediate"), [channel, setChannel] = useState(""), [deliveryRef, setDeliveryRef] = useState(""), [deliveredAt, setDeliveredAt] = useState("");
  const gate = useRef(createPhase2CommandGate());
  useEffect(() => () => gate.current.dispose(), []);
  const list = trpc.mibanD13Supervision.list.useQuery({ supplierId, mode, page, pageSize: 20 }, { retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const detail = trpc.mibanD13Supervision.detail.useQuery({ supplierId, mode, caseId }, { enabled: !!caseId, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const result = trpc.mibanD13Supervision.result.useQuery({ supplierId, mode, requestId }, { enabled: false, retry: false });
  const create = trpc.mibanD13Supervision.create.useMutation(), command = trpc.mibanD13Supervision.command.useMutation();
  const valid = list.isSuccess && !list.error && !list.isFetching;
  const c = valid && detail.isSuccess && !detail.error && !detail.isFetching && detail.data.case.id === caseId ? detail.data.case : null;
  const official = mode === "platform" && c && "ownerId" in c ? c as D13Case : null;
  async function send(body: Record<string, unknown>, isCreate = false) {
    if (pending || uncertain || !valid) return;
    const validate = { ...body, requestId: "c2fd5521-cf07-4778-93b2-0b67ddf6f803" };
    const parsed = isCreate ? d13CreateSchema.safeParse(validate) : d13CommandSchema.safeParse(validate);
    if (!parsed.success) { setError(parsed.error.message); return; }
    setPending(true); setError("");
    try { await gate.current.run(JSON.stringify(body), async id => {
      setRequestId(id);
      const response = isCreate ? await create.mutateAsync(d13CreateSchema.parse({ ...body, requestId: id })) : await command.mutateAsync(d13CommandSchema.parse({ ...body, requestId: id }));
      setCaseId(response.id); setCreating(false); setReason(""); setEvidence(""); await list.refetch(); await detail.refetch(); return response;
    }); } catch (e) { setError(e instanceof Error ? e.message : "请求失败"); setUncertain(true); } finally { setPending(false); }
  }
  async function reconcile() {
    const r = await result.refetch(); if (r.error) return setError(r.error.message);
    if (r.data?.status === "recorded") { setUncertain(false); gate.current.clear(); setError("原请求已存证，请刷新核对原案件"); await list.refetch(); await detail.refetch(); }
    else setError("原结果仍待核对；不要换UUID重做。仅在平台确认完整回滚后继续原编号。");
  }
  function submitAction(e: FormEvent) {
    e.preventDefault(); if (!c) return;
    try {
      const b = { supplierId, caseId: c.id, expectedVersion: c.version };
      let body: Record<string, unknown>;
      if (action === "edit") body = { ...b, action, fields: fields(draft) };
      else if (action === "decide") body = { ...b, action, reason, measure, emergency };
      else if (action === "notify") body = { ...b, action, noticeText: reason, deliveryChannel: channel, deliveryReference: deliveryRef, deliveredAtMs: new Date(deliveredAt).getTime() };
      else if (action === "appeal") body = { ...b, action, statement: reason, evidenceRefs: refs(evidence) };
      else if (action === "review") body = { ...b, action, outcome, reason, evidenceRefs: refs(evidence) };
      else if (action === "request_restoration" || action === "restore") {
        const entries = refs(evidence).map(x => { const i = x.indexOf("|"); return { conditionId: i >= 0 ? x.slice(0, i).trim() : "", evidenceRef: i >= 0 ? x.slice(i + 1).trim() : "" }; });
        body = action === "restore" ? { ...b, action, reason, verifiedConditions: entries } : { ...b, action, statement: reason, fulfillment: entries };
      } else if (action === "publish") body = { ...b, action, publicText: reason };
      else body = { ...b, action, reason };
      void send(body);
    } catch (e) { setError(e instanceof Error ? e.message : "请核对输入"); }
  }
  return <div className="space-y-3">
    <button className={phase2ButtonClass} onClick={() => { void list.refetch(); if (caseId) void detail.refetch(); }}><RefreshCw className="h-4 w-4" />刷新当前授权与案件</button>
    {(list.error || detail.error) && <p role="alert">读取失败，不展示旧数据：{list.error?.message ?? detail.error?.message}</p>}
    {valid && <>
      {mode === "platform" && <button className={phase2ButtonClass} disabled={pending || uncertain} onClick={() => { setCreating(true); setDraft(blank); setCaseId(""); }}>新建监督案件（草稿）</button>}
      <div className="space-y-2">{list.data.items.map(item => <button key={item.id} className={`${phase2CardClass} block w-full text-left`} onClick={() => { setCreating(false); setCaseId(item.id); }}><span className="block break-words text-sm font-semibold">{item.title}</span><span className="text-xs text-gray-500">{statusLabels[item.status]} · v{item.version} · {time(item.updatedAtMs)}</span></button>)}{list.data.items.length === 0 && <p className="text-xs">当前页无可查看案件（真实读取）。</p>}</div>
      <div className="flex gap-2"><button className={phase2ButtonClass} disabled={page === 1} onClick={() => setPage(page - 1)}>上一页</button><button className={phase2ButtonClass} disabled={!list.data.hasMore} onClick={() => setPage(page + 1)}>下一页</button></div>
    </>}
    {error && <p role="alert" className="break-words text-xs text-red-700">{error}</p>}
    {uncertain && <aside className={phase2CardClass}><p className="break-all text-xs">原请求UUID：{requestId || "尚未发出请求"}。修改按钮已锁定，未确认结果前不自动重试。</p>{requestId && <button className={phase2ButtonClass} onClick={() => void reconcile()}>只读核对原请求结果</button>}</aside>}
    {creating && mode === "platform" && <form className={`${phase2CardClass} space-y-3`} onSubmit={e => { e.preventDefault(); try { void send({ ...fields(draft), supplierId, reviewerId: draft.reviewerId }, true); } catch (e) { setError(e instanceof Error ? e.message : "请核对输入"); } }}><h2 className="font-semibold">登记真实来源、依据与恢复条件</h2><DraftForm draft={draft} setDraft={setDraft} /><button disabled={!valid || pending || uncertain} className={phase2ButtonClass}>保存草稿</button></form>}
    {c && <section className={`${phase2CardClass} space-y-3`}>
      <h2 className="break-words font-semibold">{c.title} · {statusLabels[c.status]}</h2>
      <p className="break-all text-xs">案件ID：{c.id} · v{c.version}</p><p className="text-xs leading-6">规则：{c.rule.reference} / {c.rule.version}<br />{c.rule.clause}<br />范围：{c.scope}<br />措施：{c.measure}；{c.blockNewOrders ? "本案暂停新单" : "本案未阻止新单（不代表已准入）"}</p>
      <h3 className="text-xs font-semibold">恢复条件</h3>{c.conditions.map(x => <p key={x.id} className="break-words text-xs">{x.id}：{x.text}</p>)}
      {c.notice && <p className="whitespace-pre-wrap break-words text-xs">告知：{c.notice.text}<br />登记送达：{time(c.notice.deliveredAtMs)} / {c.notice.deliveryChannel} / {c.notice.deliveryReference}</p>}
      {c.disclosedEvidenceRefs.length > 0 && <p className="break-all text-xs">披露材料：{c.disclosedEvidenceRefs.join("、")}</p>}
      {official && <p className="break-all text-xs">内部材料（仅平台）：{official.internalEvidenceRefs.join("、")}<br />监督本人：{official.ownerId}；独立复核本人：{official.reviewerId}</p>}
      {c.appeal && <p className="whitespace-pre-wrap break-words text-xs">商家申诉：{c.appeal.statement} / {c.appeal.evidenceRefs.join("、")}</p>}
      {c.review && <p className="whitespace-pre-wrap break-words text-xs">独立复核：{c.review.outcome} / {c.review.reason}</p>}
      {c.restoration && <p className="break-words text-xs">恢复申请：{c.restoration.statement} / {c.restoration.fulfillment.map(x => `${x.conditionId}:${x.evidenceRef}`).join("、")}</p>}
      {c.restorationDecision && <p className="text-xs">恢复核验：{c.restorationDecision.reason}；核对资质v{c.restorationDecision.profileVersion}</p>}
      {c.publication && <aside className="whitespace-pre-wrap break-words text-xs">已登记公示正文：{c.publication.text}<br /><Link className={phase2ButtonClass} href={`${BASE}/supervision-notices?supplierId=${supplierId}`}>查看公众脱敏公示</Link></aside>}
      <h3 className="font-semibold text-sm">不可变时间线</h3><ol className="space-y-2 border-l border-orange-100 pl-3">{detail.data?.timeline.map((t, i) => <li key={`${t.version}:${i}`} className="text-xs leading-5">{time(t.atMs)} · {t.actorLabel} · v{t.version}<br />{t.text}</li>)}</ol>
      {!["resolved", "archived"].includes(c.status) || mode === "platform" && c.notice ? <form onSubmit={submitAction} className="space-y-2">
        <label className="block text-xs">本人操作<select value={action} onChange={e => { const a = e.target.value as typeof action; setAction(a); if (a === "edit" && official) setDraft(draftFrom(official)); }} className={phase2InputClass}>
          {mode === "merchant" ? <><option value="appeal">提交商家申诉</option><option value="request_restoration">提交恢复申请</option></> : <><option value="notify">登记告知与真实送达</option><option value="edit">修改本人的未处置草稿</option><option value="archive">撤销草稿（保留历史）</option><option value="decide">本人的人工处置措施</option><option value="review">指定独立本人复核申诉</option><option value="restore">指定独立本人核验恢复</option><option value="publish">登记脱敏公示正文</option></>}
        </select></label>
        {action === "edit" ? <DraftForm draft={draft} setDraft={setDraft} /> : <label className="block text-xs">{action === "publish" ? "公众可读脱敏正文（不得含内部材料、联系方式）" : action === "notify" ? "正式告知正文（依据、范围、措施、申诉途径）" : "本人说明/判定依据（对当事商家披露）"}<textarea rows={4} className={phase2InputClass} value={reason} onChange={e => setReason(e.target.value)} /></label>}
        {action === "decide" && <><select value={measure} onChange={e => setMeasure(e.target.value as typeof measure)} className={phase2InputClass}><option value="rectification">先整改留证（不暂停新单）</option><option value="stop_new_orders">暂停该商家新订单</option></select><label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={emergency} onChange={e => setEmergency(e.target.checked)} />紧急监督处置，不套正常退出等待期</label></>}
        {action === "notify" && <><label className="block text-xs">真实送达渠道<input value={channel} onChange={e => setChannel(e.target.value)} className={phase2InputClass} /></label><label className="block text-xs">送达证据编号<input value={deliveryRef} onChange={e => setDeliveryRef(e.target.value)} className={phase2InputClass} /></label><label className="block text-xs">真实送达时间（本地时间输入转epoch毫秒）<input type="datetime-local" value={deliveredAt} onChange={e => setDeliveredAt(e.target.value)} className={phase2InputClass} /></label></>}
        {action === "review" && <label className="block text-xs">人工复核结果<select value={outcome} onChange={e => setOutcome(e.target.value as typeof outcome)} className={phase2InputClass}><option value="remediate">补充整改</option><option value="uphold">维持措施</option><option value="overturn">撤销判定，仍单独核验恢复</option></select></label>}
        {["appeal", "review", "request_restoration", "restore"].includes(action) && <label className="block text-xs">{action.includes("restor") ? "逐行条件ID|真实核验材料编号" : "向当事商家披露的材料编号（逐行）"}<textarea value={evidence} onChange={e => setEvidence(e.target.value)} className={phase2InputClass} rows={3} /></label>}
        <button className={phase2ButtonClass} disabled={pending || uncertain || !valid || !c || (action === "review" || action === "restore") && official?.reviewerId !== actorId}>提交本人操作（服务端再次核验）</button>
      </form> : null}
    </section>}
  </div>;
}
