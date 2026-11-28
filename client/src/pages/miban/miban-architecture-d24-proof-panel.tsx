import { useEffect, useState } from "react";
import { createTRPCReact } from "@trpc/react-query";
import { trpc } from "@/lib/trpc";
import type { MibanArchitectureD24FeatureRoot } from "../../../../server/miban-architecture-d24";
import type { StatementDTO } from "@shared/miban-settlement-statements";
import { d24Status, type D24Proof } from "@shared/miban-architecture-d24";
import { settlementUnits } from "@shared/miban-settlement";
import { phase2InputClass, phase2ButtonClass, phase2FailureText } from "./mibanPhase2State";
import { usePhase2CommandLifetime, phase2IsAuthorizationFailure } from "./mibanPhase2Hooks";
const api = trpc as unknown as ReturnType<typeof createTRPCReact<MibanArchitectureD24FeatureRoot>>;
type Props = { mode: "platform" | "supplier"; actorId: number; supplierId: number; statement: StatementDTO; readOnly: boolean; onChanged: () => void };
export default function MibanArchitectureD24ProofPanel(props: Props) {
  const { gate, alive } = usePhase2CommandLifetime();
  const [revoked, setRevoked] = useState(false), [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [draft, setDraft] = useState({ channel: "", channelReference: "", evidenceReference: "", evidenceDigest: "", payer: "", payee: "", note: "", paidAt: "" });
  const [originalRequestId, setOriginalRequestId] = useState<string | null>(null);
  const utils = api.useUtils();
  const [selected, setSelected] = useState<string[]>([]), [totals, setTotals] = useState<Record<string, string>>({}), [commandNote, setCommandNote] = useState(""), [commandEvidence, setCommandEvidence] = useState("");
  const s = props.statement, scope = { supplierId: props.supplierId, statementId: s.id };
  const admin = api.mibanArchitectureD24.adminList.useQuery(scope, { enabled: !revoked && props.mode === "platform", retry: false });
  const mine = api.mibanArchitectureD24.myList.useQuery(scope, { enabled: !revoked && props.mode === "supplier", retry: false });
  const list = props.mode === "platform" ? admin : mine;
  const prepare = api.mibanArchitectureD24.adminPrepare.useMutation();
  const register = api.mibanArchitectureD24.adminRegister.useMutation(), review = api.mibanArchitectureD24.adminReview.useMutation(), merchant = api.mibanArchitectureD24.myConfirmMaterials.useMutation(), apply = api.mibanArchitectureD24.adminApply.useMutation();
  const candidates = s.lines.filter(l => l.classification === "reconcilable");
  const allocations = candidates.filter(l => selected.includes(l.orderId)).map(l => ({ orderId: l.orderId, assets: l.assets.filter(a => a.payable != null && settlementUnits(a.payable) > BigInt(0)).map(a => ({ assetCode: a.assetCode, amount: a.payable! })) }));
  const codes = Array.from(new Set(allocations.flatMap(a => a.assets.map(x => x.assetCode)))).sort();
  const authorizationFailure = revoked || phase2IsAuthorizationFailure(list.error);
  useEffect(() => {
    if (phase2IsAuthorizationFailure(list.error)) {
      setRevoked(true); setSelected([]); setTotals({}); setCommandNote(""); setCommandEvidence("");
      setDraft({ channel: "", channelReference: "", evidenceReference: "", evidenceDigest: "", payer: "", payee: "", note: "", paidAt: "" });
      gate.current.dispose();
    }
  }, [list.error, gate]);
  const canWrite = !uncertain && !props.readOnly && !busy && !list.error && !list.isFetching && !!list.data && !authorizationFailure && s.status === "aligned" && s.sourceCurrent && list.data.sourceCurrent;
  async function run(action: "register" | "review" | "merchant" | "apply", p?: D24Proof) {
    if (!canWrite || gate.current.pending) return;
    const body = action === "register" ? { ...scope, expectedRevision: s.revision, expectedVersion: s.version, expectedContentHash: s.contentHash, channel: draft.channel, channelReference: draft.channelReference, evidenceReference: draft.evidenceReference, evidenceDigest: draft.evidenceDigest, payer: draft.payer, payee: draft.payee, note: draft.note, paidAtMs: Date.parse(draft.paidAt), totals: codes.map(assetCode => ({ assetCode, amount: totals[assetCode] ?? "" })), allocations } : { ...scope, proofId: p!.id, expectedVersion: p!.version, evidenceReference: commandEvidence, note: commandNote };
    setBusy(true); setError(""); setNotice("");
    try {
      const out = await gate.current.run(JSON.stringify([action, body]), requestId => {
        setOriginalRequestId(requestId);
        if (action === "register") return register.mutateAsync({ ...body, requestId } as Parameters<typeof register.mutateAsync>[0]);
        const command = { ...body, requestId } as Parameters<typeof review.mutateAsync>[0];
        return action === "review" ? review.mutateAsync(command) : action === "merchant" ? merchant.mutateAsync(command) : apply.mutateAsync(command);
      });
      if (alive.current && !out.skipped) { setNotice(action === "apply" ? "已保存逐单外付登记；没有系统付款、到账核验或自动追回。" : "外付资料已保存，不表示资金到账。可按凭证原编号核对。"); void list.refetch(); props.onChanged(); }
    } catch (e) { if (alive.current) { setUncertain(true); setError(phase2FailureText(e)); if (phase2IsAuthorizationFailure(e)) { setRevoked(true); setDraft({ channel: "", channelReference: "", evidenceReference: "", evidenceDigest: "", payer: "", payee: "", note: "", paidAt: "" }); setSelected([]); setTotals({}); setCommandNote(""); setCommandEvidence(""); gate.current.dispose(); } } }
    finally { if (alive.current) setBusy(false); }
  }
  if (authorizationFailure) return <p role="alert">当前本人或商家授权失效，外付凭证已清屏。</p>;
  return <section className="min-w-0 space-y-3 rounded-xl border p-3 text-xs" aria-label="外付凭证独立复核">
    <h4 className="font-semibold">外付凭证 · 独立复核</h4>
    <p>双方确认不等于付款；登记、复核、商家收到资料必须不同本人。资料存证不等于渠道到账，无自动打款、提现或追回。</p>
    {(!s.sourceCurrent || s.status !== "aligned" || list.data?.sourceCurrent === false) && <p role="alert">来源或双方确认版本不可执行，请先修订并重新确认；旧凭证保留，不沿旧确认执行。</p>}
    {props.mode === "platform" && !props.readOnly && list.error && <button type="button" className={phase2ButtonClass} disabled={busy || uncertain} onClick={() => { setBusy(true); void prepare.mutateAsync(scope).then(() => { if (alive.current) void list.refetch(); }).catch(e => { if (alive.current) { setError(phase2FailureText(e)); if (phase2IsAuthorizationFailure(e)) setRevoked(true); } }).finally(() => { if (alive.current) setBusy(false); }); }}>授权准备外付凭证空表（不登记付款）</button>}
    {list.error ? <p role="alert">凭证读取失败：{list.error.message}，不展示旧缓存。</p> : !list.data ? <p role="status">正在读取真实凭证…</p> : list.data.items.length === 0 ? <p>此周期尚无独立复核凭证；旧逐单记录不会自动变为已复核。</p> : <div className="space-y-3">{list.data.items.map(p => <article key={p.id} className="min-w-0 space-y-2 break-words rounded-lg bg-muted p-3">
      <p className="break-all">凭证 {p.id} · 版本 {p.version}</p><p>{d24Status(p)}</p><p>{p.input.channel} · {p.input.channelReference}</p><p>周期修订 {p.input.expectedRevision}／版本 {p.input.expectedVersion}</p><p>付款方 {p.input.payer}／收款方 {p.input.payee}</p><p>凭证 {p.input.evidenceReference} · 原币总额 {p.input.totals.map(a => `${a.amount} ${a.assetCode}`).join("；")}</p><p>登记 {p.recordedBy}／复核 {p.reviewedBy ?? "待复核"}／商家收到资料 {p.merchantBy ?? "待确认"}</p>
      {p.input.allocations.map(a => <p key={a.orderId}>订单 {a.orderId}：{a.assets.map(x => `${x.amount} ${x.assetCode}`).join("；")}</p>)}
      <div className="flex flex-wrap gap-2">{props.mode === "platform" && p.reviewedBy == null && p.recordedBy !== props.actorId && <button type="button" className={phase2ButtonClass} disabled={!canWrite || !commandNote || !commandEvidence} onClick={() => void run("review", p)}>另一位本人独立复核</button>}{props.mode === "supplier" && p.reviewedBy != null && p.merchantBy == null && p.recordedBy !== props.actorId && p.reviewedBy !== props.actorId && <button type="button" className={phase2ButtonClass} disabled={!canWrite || !commandNote || !commandEvidence} onClick={() => void run("merchant", p)}>商家确认收到资料（非到账）</button>}{props.mode === "platform" && p.merchantBy != null && p.appliedAtMs == null && <button type="button" className={phase2ButtonClass} disabled={!canWrite || !commandNote || !commandEvidence} onClick={() => void run("apply", p)}>逐单登记已复核外付（不付款）</button>}</div>
    </article>)}</div>}
    <label className="block">复核／资料确认依据<input className={phase2InputClass} value={commandEvidence} disabled={busy || props.readOnly} onChange={e => setCommandEvidence(e.target.value)} maxLength={160} /></label>
    <label className="block">复核／资料确认说明<textarea className={phase2InputClass} value={commandNote} disabled={busy || props.readOnly} onChange={e => setCommandNote(e.target.value)} maxLength={500} /></label>
    {props.mode === "platform" && !props.readOnly && <details><summary className="min-h-11 cursor-pointer">登记新的外付凭证（允许一凭证多单）</summary><div className="space-y-3">
      {([['channel','渠道名称'],['channelReference','渠道交易编号'],['evidenceReference','凭证档案引用'],['evidenceDigest','凭证文件SHA-256摘要'],['payer','付款主体'],['payee','收款主体'],['paidAt','资料所载付款时刻（ISO8601含时区）'],['note','登记说明']] as const).map(([key,label]) => <label className="block" key={key}>{label}<input className={phase2InputClass} value={draft[key]} disabled={busy} onChange={e => setDraft({ ...draft, [key]: e.target.value })} maxLength={key === "note" ? 500 : key === "evidenceDigest" ? 64 : 160} /></label>)}
      <fieldset className="space-y-2"><legend>选择此凭证实际覆盖订单（完整应结原币）</legend>{candidates.map(l => <label key={l.orderId} className="flex min-h-11 items-center gap-2 break-words"><input type="checkbox" disabled={busy} checked={selected.includes(l.orderId)} onChange={e => setSelected(e.target.checked ? [...selected,l.orderId] : selected.filter(id => id !== l.orderId))} />{l.orderNo}：{l.assets.map(a => `${a.payable ?? "待核对"} ${a.assetCode}`).join("；")}</label>)}</fieldset>
      {codes.map(code => <label className="block" key={code}>凭证所载 {code} 总额（手工核对，不用估值）<input inputMode="decimal" className={phase2InputClass} value={totals[code] ?? ""} disabled={busy} onChange={e => setTotals({ ...totals, [code]: e.target.value })} /></label>)}
      <button type="button" className={`${phase2ButtonClass} w-full`} disabled={!canWrite || !selected.length || codes.some(c => !totals[c]) || Object.values(draft).some(v => !v)} onClick={() => void run("register")}>保存凭证及逐币分配（尚未复核）</button>
    </div></details>}
    <button type="button" className={phase2ButtonClass} disabled={busy} onClick={() => void list.refetch()}>按原编号刷新核对（不自动重投）</button>
    {originalRequestId && <p className="break-all">原请求UUID：{originalRequestId}</p>}
    {uncertain && <button type="button" className={phase2ButtonClass} disabled={busy || !originalRequestId} onClick={() => { const input = { ...scope, requestId: originalRequestId! }; void (props.mode === "platform" ? utils.mibanArchitectureD24.adminRequestStatus.fetch(input) : utils.mibanArchitectureD24.myRequestStatus.fetch(input)).then(r => { if (alive.current) setNotice(r.label); }).catch(e => { if (alive.current) { setError(phase2FailureText(e)); if (phase2IsAuthorizationFailure(e)) setRevoked(true); } }); }}>仅查询原UUID回执（不重投）</button>}
    {error && <p role="alert">{error} 草稿与原UUID保留；本页已冻结新提交，先只读核对，不自动换号或重投。</p>}{notice && <p role="status">{notice}</p>}
  </section>;
}
