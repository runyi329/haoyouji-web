import { useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Download, RefreshCw } from "lucide-react";

/** Internal platform-only tab; financial observations are read-only to wallets.
 * observe/open/review persist evidence ONLY, never provide an adjustment action. */
export default function MibanArchitectureD22Panel({ actorId, ready }: { actorId: number; ready: boolean }) {
  const [accountDraft, setAccountDraft] = useState("");
  const [accountId, setAccountId] = useState("");
  const [openingId, setOpeningId] = useState("");
  const [closingId, setClosingId] = useState("");
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [pendingObserve, setPendingObserve] = useState<string | null>(null);
  const [pendingCase, setPendingCase] = useState<{ requestId: string; assetCode: string; note: string } | null>(null);
  const [pendingReview, setPendingReview] = useState<{ accountId: string; caseId: string; expectedVersion: number; requestId: string; status: "closed"; note: string; evidenceReference: string } | null>(null);
  const busy = useRef(false);
  const pendingObserveRef = useRef<string | null>(null);
  const pendingCaseRef = useRef<typeof pendingCase>(null);
  const pendingReviewRef = useRef<typeof pendingReview>(null);
  const enabled = ready && Boolean(accountId);
  const list = trpc.mibanD22.observations.useQuery({ accountId }, { enabled, retry: false });
  const cases = trpc.mibanD22.cases.useQuery({ accountId }, { enabled, retry: false });
  const queryInput = { accountId, ...(openingId ? { openingId } : {}), closingId };
  const summary = trpc.mibanD22.summary.useQuery(queryInput, { enabled: enabled && Boolean(closingId), retry: false });
  const csv = trpc.mibanD22.csv.useQuery(queryInput, { enabled: false, retry: false });
  const observe = trpc.mibanD22.observe.useMutation();
  const open = trpc.mibanD22.openCase.useMutation();
  const review = trpc.mibanD22.reviewCase.useMutation();
  const error = list.error ?? cases.error ?? summary.error;
  async function capture() {
    if (!ready || busy.current) return;
    busy.current = true;
    const requestId = pendingObserveRef.current ?? crypto.randomUUID(); pendingObserveRef.current = requestId; setPendingObserve(requestId);
    try { const result = await observe.mutateAsync({ accountId, requestId }); setPendingObserve(null); pendingObserveRef.current = null; setClosingId(result.id); await list.refetch(); setMessage("真实只读观察已存证；尚不代表全账户已平。"); }
    catch (e) { setMessage(`${e instanceof Error ? e.message : "观察结果不确定"}；保留原请求 ${requestId}，不要换号重复提交。`); }
    finally { busy.current = false; }
  }
  async function createCase(assetCode: string) {
    if (!ready || busy.current) return;
    const attempt = pendingCaseRef.current ?? { requestId: crypto.randomUUID(), assetCode, note };
    if (attempt.assetCode !== assetCode || attempt.note !== note) { setMessage("先按原UUID核对上一请求，不得改内容重放。"); return; }
    busy.current = true; pendingCaseRef.current = attempt; setPendingCase(attempt);
    try { await open.mutateAsync({ ...queryInput, ...attempt }); setPendingCase(null); pendingCaseRef.current = null; await cases.refetch(); setMessage("已创建人工核对案件，没有资金调整。"); }
    catch (e) { setMessage(`${e instanceof Error ? e.message : "案件结果不确定"}；原请求 ${attempt.requestId}`); }
    finally { busy.current = false; }
  }
  async function closeCase(c: { id: string; version: number }) {
    if (!ready || busy.current) return;
    const attempt = pendingReviewRef.current ?? { accountId, caseId: c.id, expectedVersion: c.version, requestId: crypto.randomUUID(), status: "closed" as const, note, evidenceReference: reference };
    if (attempt.caseId !== c.id || attempt.note !== note || attempt.evidenceReference !== reference) { setMessage("请先核对原案件请求，不要改变内容或换号重放。"); return; }
    busy.current = true; pendingReviewRef.current = attempt; setPendingReview(attempt);
    try { await review.mutateAsync(attempt); pendingReviewRef.current = null; setPendingReview(null); await cases.refetch(); setMessage("人工核对已留证关闭；未改资金或原差额。"); }
    catch (e) { setMessage(`${e instanceof Error ? e.message : "结果不确定"}；原请求 ${attempt.requestId}，请只读核对或原号重放。`); }
    finally { busy.current = false; }
  }
  async function exportCsv() {
    const result = await csv.refetch(); if (!result.data) { setMessage(result.error?.message ?? "导出失败"); return; }
    const url = URL.createObjectURL(new Blob([result.data.content], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = result.data.filename; a.click(); URL.revokeObjectURL(url);
  }
  if (!ready) return <p role="alert">当前身份待确认，旧账户观察与草稿已隐藏。</p>;
  const showSummary = summary.data && !summary.error && !summary.isFetching && !list.error && !list.isFetching;
  const showCases = cases.data && !cases.error && !cases.isFetching;
  const hasPending = Boolean(pendingObserve || pendingCase || pendingReview);
  return <section className="space-y-4 max-w-4xl mx-auto p-3 text-foreground" key={actorId}>
    <h2 className="text-lg font-semibold">账户逐币只读核对</h2>
    <p className="text-sm text-muted-foreground"><AlertTriangle className="inline size-4 mr-1" />仅当前本人平台管理员。默认核验米伴原始支付及退款；其他来源、外部渠道和可靠期初缺口一律未知。冻结不是支出，不跨币相加，不调账补平。</p>
    <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (!/^[1-9]\d{0,19}$/.test(accountDraft) || pendingObserve || pendingCase || pendingReview) { setMessage("账户ID无效或有原UUID待核对。"); return; } setAccountId(accountDraft); setOpeningId(""); setClosingId(""); setMessage(""); }}>
      <label className="flex-1 min-w-0">账户ID<input aria-label="账户ID" className="block w-full min-h-11 text-[16px] rounded border bg-background p-2" inputMode="numeric" value={accountDraft} onChange={e => setAccountDraft(e.target.value)} /></label>
      <Button type="submit" disabled={!ready}>读取账户</Button>
    </form>
    {accountId && <div className="space-y-3">
      <Button onClick={capture} disabled={!ready || observe.isPending || Boolean(pendingCase || pendingReview)}><RefreshCw className="size-4 mr-1" />{pendingObserve ? "按原UUID核对观察" : "保存真实只读观察"}</Button>
      <p className="text-xs text-muted-foreground">观察保存只写核对证据表，不写钱包。历史区间不能回填；现在首次观察只能成为未来期初。候选超过2000条会拒绝，不给部分合计。</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label>可信期初<select aria-label="可信期初" className="block w-full min-w-0 border rounded p-2 bg-background" disabled={hasPending} value={openingId} onChange={e => setOpeningId(e.target.value)}><option value="">没有可靠期初（unknown）</option>{!list.error && !list.isFetching && list.data?.map(o => <option key={o.id} value={o.id}>{new Date(Number(o.observed_at_ms)).toLocaleString()} · {o.id}</option>)}</select></label>
        <label>固定期末<select aria-label="固定期末" className="block w-full min-w-0 border rounded p-2 bg-background" disabled={hasPending} value={closingId} onChange={e => setClosingId(e.target.value)}><option value="">请选择期末观察</option>{!list.error && !list.isFetching && list.data?.map(o => <option key={o.id} value={o.id}>{new Date(Number(o.observed_at_ms)).toLocaleString()} · {o.id}</option>)}</select></label>
      </div>
      {summary.isFetching && <p role="status">正在读取固定观察证据…</p>}
      {error && <p role="alert" className="text-destructive">{error.message}；未显示假零。</p>}
      {showSummary && summary.data && <><p className="text-sm">{summary.data.notice}</p><Button variant="outline" onClick={exportCsv} disabled={!ready || csv.isFetching}><Download className="size-4 mr-1" />只读CSV</Button>
        <label className="block">人工核对说明<textarea className="block w-full border rounded bg-background p-2" aria-label="人工核对说明" disabled={Boolean(pendingCase || pendingReview)} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label>
        <div className="grid gap-3 sm:grid-cols-2">{summary.data.currencies.map(r => <article key={r.assetCode} className="rounded-lg border p-3 space-y-2 break-words min-w-0">
          <h3 className="font-semibold">{r.assetCode} · {r.status === "unknown" ? "未知／待核对" : r.status === "difference" ? "存在差额" : "仅范围内一致"}</h3>
          <dl className="text-sm space-y-1">{[["期初", r.openingTotal], ["米伴实际付款", r.mibanPayments], ["米伴实际退款", r.mibanRefunds], ["其他观察净额（未核验）", r.otherObservedNet], ["期初冻结", r.openingFrozen], ["期末冻结", r.closingFrozen], ["期末可用", r.closingAvailable], ["期末总量", r.closingTotal], ["预期期末", r.expectedClosing], ["差额", r.difference]].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-2"><dt>{label}</dt><dd className="font-mono break-all">{value ?? "unknown"}</dd></div>)}</dl>
          <p className="text-xs text-muted-foreground break-all">{r.gaps.join("；") || "仅上述可核验米伴范围；不是全账户审计"}</p>
          {r.status !== "matched_in_scope" && <Button variant="outline" onClick={() => createCase(r.assetCode)} disabled={!ready || open.isPending || !note.trim() || Boolean(pendingObserve || pendingReview || (pendingCase && pendingCase.assetCode !== r.assetCode))}>建立人工核对案件</Button>}
        </article>)}</div></>}
      <h3 className="font-medium">人工核对案件（仅存证）</h3>
      <label className="block">核对证据引用<input className="block border rounded bg-background p-2 w-full" aria-label="核对证据引用" disabled={Boolean(pendingReview)} maxLength={500} value={reference} onChange={e => setReference(e.target.value)} /></label>
      {showCases && cases.data?.map(c => <article key={c.id} className="border rounded p-3 space-y-1 break-all text-sm"><p>{c.assetCode} · {c.status} · v{c.version}</p><p>{c.note}</p><p>原差额 {c.result.difference ?? "unknown"}；案件关闭不改变差额或资金。</p>{c.status !== "closed" && <Button variant="outline" disabled={!ready || review.isPending || !note.trim() || !reference.trim() || Boolean(pendingObserve || pendingCase || (pendingReview && pendingReview.caseId !== c.id))} onClick={() => closeCase(c)}>留证关闭（不调账）</Button>}</article>)}
    </div>}
    {message && <p role="status" className="text-sm break-all">{message}</p>}
  </section>;
}
