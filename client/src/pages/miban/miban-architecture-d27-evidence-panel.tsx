import { useState } from "react";
import { mtrpc } from "./mibanTrpc";
import { D27_CHECK_LABELS, D27_CHECKS, D27_LOGISTICS_CARRIERS, d27EvidenceSchema, d27ScopeSchema, type D27LaunchStatus, type D27Evidence, type D27Review, type D27Scope } from "@shared/miban-architecture-d27-logistics";
const inputClass = "mt-1 min-h-10 w-full min-w-0 rounded-lg border border-gray-200 bg-white p-2 text-xs";
const labels = { unknown: "未知 / 待核对", blocked: "核验阻断", verified: "人工证据已独立核对", failed: "未通过" };
function uuid() { return globalThis.crypto.randomUUID(); }
export function D27LogisticsEvidencePanel() {
  const [deploymentRef, setDeployment] = useState("");
  const [accountRef, setAccount] = useState("");
  const [carrierCode, setCarrier] = useState<D27Scope["carrierCode"]>("zhongtong");
  const [scope, setScope] = useState<D27Scope | null>(null);
  const [check, setCheck] = useState<D27Evidence["check"]>("query");
  const [authorizationRef, setAuthorization] = useState("");
  const [evidenceRef, setReference] = useState("");
  const [evidenceSha256, setDigest] = useState("");
  const [observedAt, setObserved] = useState("");
  const [validUntil, setExpiry] = useState("");
  const [proof, setProof] = useState("");
  const [outcome, setOutcome] = useState<D27Evidence["outcome"]>("passed");
  const [reviewRef, setReviewRef] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState<{ action: "register"; input: D27Evidence } | { action: "review"; input: D27Review } | null>(null);
  const [recoveryId, setRecoveryId] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [receiptMessage, setReceiptMessage] = useState("");
  const status = mtrpc.mibanD27Logistics.status.useQuery(scope ?? { deploymentRef: "not-selected", accountRef: "not-selected", carrierCode }, { enabled: Boolean(scope), retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const recovery = mtrpc.mibanD27Logistics.requestResult.useQuery({ requestId: recoveryId || "00000000-0000-4000-8000-000000000000" }, { enabled: false, retry: false });
  const result = mtrpc.mibanD27Logistics.requestResult.useQuery({ requestId: attempt?.input.requestId ?? "00000000-0000-4000-8000-000000000000" }, { enabled: false, retry: false });
  const onError = () => { setUncertain(true); setError("提交结果未确认。停止新登记或复核，保留原编号并只读核对；不得换编号重做。"); };
  const onSuccess = () => { setUncertain(false); setAttempt(null); setError(""); setReceiptMessage("本站证据已保存；这不代表第三方服务已上线。"); void status.refetch(); };
  const register = mtrpc.mibanD27Logistics.register.useMutation({ onError, onSuccess });
  const review = mtrpc.mibanD27Logistics.review.useMutation({ onError, onSuccess });
  const data: D27LaunchStatus | undefined = status.error ? undefined : status.data;
  const busy = register.isPending || review.isPending || uncertain;
  const samples: Record<D27Evidence["check"], string> = {
    query: '{"kind":"query","resultCode":"200","recordCount":1,"parcelDigest":"包裹SHA256"}',
    subscription: '{"kind":"subscription","resultCode":"200","parcelDigest":"同包裹SHA256"}',
    https_callback: '{"kind":"https_callback","origin":"https://本站域名/","signatureVerified":true,"durablyPersisted":true,"parcelDigest":"同包裹SHA256","payloadDigest":"回调SHA256"}',
    restart_persistence: '{"kind":"restart_persistence","beforeProcessRef":"旧进程证据引用","afterProcessRef":"新进程证据引用","persistedDigest":"落盘SHA256","rereadDigest":"同落盘SHA256","parcelDigest":"同包裹SHA256"}',
    quota: '{"kind":"quota","planRef":"套餐引用","remainingUnits":"实际单量文本"}',
  };
  return <section className="min-w-0 space-y-3 rounded-xl border border-gray-100 bg-white p-4 text-xs leading-5 [overflow-wrap:anywhere]">
    <h2 className="text-sm font-semibold">物流上线证据登记与独立复核</h2>
    <p className="text-gray-500">只登记真实授权核验资料的引用和SHA256，不上传密钥、电话、原始回调或完整单号。未验证仍未知。不会调用第三方、开套餐或更改现快递服务。</p>
    <form className="space-y-2" onSubmit={e => { e.preventDefault(); const parsed = d27ScopeSchema.safeParse({ deploymentRef, accountRef, carrierCode }); if (!parsed.success) return setError("部署/账号仅填非敏感证据引用，不填密钥。"); setScope(parsed.data); setError(""); }}>
      <label className="block">部署核验版本引用<input className={inputClass} value={deploymentRef} onChange={e => setDeployment(e.target.value)} required maxLength={100} disabled={busy} /></label>
      <label className="block">账号档案引用（不是Key）<input className={inputClass} value={accountRef} onChange={e => setAccount(e.target.value)} required maxLength={100} disabled={busy} /></label>
      <label className="block">核验服务商<select className={inputClass} value={carrierCode} onChange={e => setCarrier(e.target.value as D27Scope["carrierCode"])} disabled={busy}>{D27_LOGISTICS_CARRIERS.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
      <button className={inputClass} disabled={busy}>读取本站核验记录（不发外网）</button>
    </form>
    <form className="space-y-2 border-t pt-3" onSubmit={async e => {
      e.preventDefault();
      if (!d27EvidenceSchema.shape.requestId.safeParse(recoveryId).success) return setError("请输入保存的原请求UUID。");
      const r = await recovery.refetch();
      if (r.data?.state === "recorded") {
        setReceiptMessage(`原请求已登记：${r.data.receipt.requestId}`); setError("");
        if (!attempt || attempt.input.requestId === recoveryId) { setUncertain(false); setAttempt(null); void status.refetch(); }
      }
      else { setUncertain(true); setError("原编号结果仍未知或读取失败，不是确认失败；请暂停新登记并交平台核对。"); }
    }}>
      <label className="block">跨刷新恢复：本人原请求UUID<input className={inputClass} value={recoveryId} onChange={e => setRecoveryId(e.target.value)} required /></label>
      <button className={inputClass}>只读核对保存的原编号</button>
    </form>
    {scope && <><p role="status">上线能力：{data ? labels[data.state] : "未知，尚未读取或读取失败"}。人工查件保留。</p>
      {data && <><ul className="space-y-1">{data.checks.map(c => <li key={c.check}>{D27_CHECK_LABELS[c.check]}：{labels[c.state]}；{c.reason}</li>)}</ul><p className="text-gray-500">人工审核证据不等于实时可用性，不自动开启服务开关；额度证据有观察时点和有效期。</p></>}
      <form className="space-y-2 border-t pt-3" onSubmit={e => {
        e.preventDefault(); if (busy) return;
        try {
          const input = d27EvidenceSchema.parse({ ...scope, requestId: uuid(), check, outcome, authorizationRef, evidenceRef, evidenceSha256, observedAt: Number(observedAt), validUntil: Number(validUntil), proof: JSON.parse(proof) });
          setAttempt({ action: "register", input }); register.mutate(input);
        } catch { setError("证据字段不完整或证明不匹配；时间须为epoch毫秒，SHA256须64位小写十六进制。"); }
      }}>
        <h3 className="font-medium">登记真实核验资料（保存后仍待不同本人复核）</h3>
        <label className="block">核验项<select className={inputClass} value={check} onChange={e => { setCheck(e.target.value as D27Evidence["check"]); setProof(""); }} disabled={busy}>{D27_CHECKS.map(c => <option key={c} value={c}>{D27_CHECK_LABELS[c]}</option>)}</select></label>
        <label className="block">结果<select className={inputClass} value={outcome} onChange={e => setOutcome(e.target.value as D27Evidence["outcome"])} disabled={busy}><option value="passed">实际通过</option><option value="failed">实际失败</option></select></label>
        <label className="block">明确核验授权引用<input className={inputClass} value={authorizationRef} onChange={e => setAuthorization(e.target.value)} maxLength={100} required disabled={busy} /></label>
        <label className="block">真实资料引用<input className={inputClass} value={evidenceRef} onChange={e => setReference(e.target.value)} maxLength={100} required disabled={busy} /></label>
        <label className="block">资料SHA256<input className={inputClass} value={evidenceSha256} onChange={e => setDigest(e.target.value)} pattern="[a-f0-9]{64}" required disabled={busy} /></label>
        <label className="block">观察时间（epoch毫秒）<input className={inputClass} inputMode="numeric" value={observedAt} onChange={e => setObserved(e.target.value)} pattern="[0-9]+" required disabled={busy} /></label>
        <label className="block">有效截止（epoch毫秒）<input className={inputClass} inputMode="numeric" value={validUntil} onChange={e => setExpiry(e.target.value)} pattern="[0-9]+" required disabled={busy} /></label>
        <p className="text-gray-500">证明格式（说明而非事实）：{samples[check]}</p>
        <label className="block">实际证明JSON<textarea className={inputClass} value={proof} onChange={e => setProof(e.target.value)} rows={5} required disabled={busy} /></label>
        <button className={inputClass} disabled={busy}>保存待核对证据</button>
      </form>
      <label className="block">独立复核资料引用<input className={inputClass} value={reviewRef} onChange={e => setReviewRef(e.target.value)} maxLength={100} disabled={busy} /></label>
      {data?.pending.map(p => <div key={p.subjectId} className="space-y-1 border-t pt-2"><p>{D27_CHECK_LABELS[p.check]} · {p.evidenceRef} · 登记人 {p.actorId} · {p.outcome === "passed" ? "声称通过" : "实际失败"}</p><p>SHA256：{p.evidenceSha256}</p>{(["approved", "rejected"] as const).map(decision => <button type="button" key={decision} disabled={busy || !reviewRef} className="mr-2 min-h-10 rounded-lg border px-3" onClick={() => { if (busy) return; const input = { requestId: uuid(), subjectId: p.subjectId, decision, reviewRef }; setAttempt({ action: "review", input }); review.mutate(input); }}>{decision === "approved" ? "不同本人已核对" : "核对不通过"}</button>)}</div>)}
    </>}
    {uncertain && attempt && <div role="alert" className="space-y-2 rounded-lg bg-amber-50 p-3"><p>原请求：{attempt.input.requestId}。请保存编号；刷新或关闭页面不会证明提交失败。</p><button type="button" className={inputClass} onClick={async () => { const r = await result.refetch(); if (r.data?.state === "recorded") onSuccess(); else setError("本站未确认记录，保持未知；不能因此换号重做，请交管理员按原编号核对。"); }}>只读核对原请求</button></div>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {receiptMessage && <p role="status" className="text-gray-600">{receiptMessage}</p>}
  </section>;
}
