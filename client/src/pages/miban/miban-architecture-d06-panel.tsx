import { useRef, useState, type ReactNode } from "react";
import { BookOpen, Download, ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import type { D06Rule } from "@shared/miban-architecture-d06";

const inputClass = "mt-1 w-full min-h-11 rounded-xl border border-gray-200 bg-white p-3 text-base";
const buttonClass = "min-h-11 rounded-xl bg-[#FF6900] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40";
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="block text-xs font-medium">{label}{children}</label>; }
function displayTime(n: number | null | undefined) { return n == null ? "待完善" : new Date(n).toLocaleString(); }
/** A network/commit ambiguity freezes new edits; retry sends the exact original request and UUID. */
function useD06Command(refresh: () => Promise<unknown>) {
  const [pending, setPending] = useState(false); const [uncertain, setUncertain] = useState(false); const [message, setMessage] = useState("");
  const original = useRef<(() => Promise<unknown>) | null>(null); const lock = useRef(false);
  async function execute() {
    if (lock.current || !original.current) return; lock.current = true; setPending(true);
    try {
      await original.current(); original.current = null; setUncertain(false);
      setMessage("已保存真实记录。资料登记不构成法律效力认证。");
      try { await refresh(); } catch { setMessage("原提交已确认保存，但列表刷新失败，请重新读取；不要另建重复记录。"); }
    }
    catch (e) {
      const cause = e as { message?: string; data?: { code?: string } };
      const definite = ["BAD_REQUEST", "FORBIDDEN", "UNAUTHORIZED", "CONFLICT", "PRECONDITION_FAILED"].includes(cause.data?.code ?? "");
      if (definite) { original.current = null; setUncertain(false); } else setUncertain(true);
      setMessage(`${cause.message ?? "结果暂不可确认"}${definite ? "" : "；已暂停新请求，只能核对/重试原请求。"}`);
    } finally { lock.current = false; setPending(false); }
  }
  function run(invoke: (requestId: string) => Promise<unknown>) {
    if (lock.current || original.current) return; const requestId = crypto.randomUUID(); original.current = () => invoke(requestId); void execute();
  }
  return { run, pending, blocked: pending || uncertain, notice: <>{message && <p role="status" className="break-words text-xs leading-6 text-orange-800">{message}</p>}{uncertain && <button type="button" className={buttonClass} disabled={pending} onClick={() => void execute()}>用原编号与原输入核对重试</button>}</> };
}

function D06RuleCard({ rule }: { rule: D06Rule }) {
  const download = trpc.mibanD06.download.useQuery({ ruleId: rule.id }, { enabled: false, retry: false });
  const [error, setError] = useState("");
  async function save() {
    const result = await download.refetch(); if (result.error || !result.data) { setError("规则下载失败，请重新读取，不能使用空文档替代。"); return; }
    const b = new Blob([result.data.content], { type: result.data.mimeType }); const url = URL.createObjectURL(b);
    const a = document.createElement("a"); a.href = url; a.download = result.data.filename; a.click(); URL.revokeObjectURL(url);
  }
  return <article className="min-w-0 space-y-2 rounded-xl border border-orange-100 p-3">
    <p className="text-sm font-semibold">{rule.title} · v{rule.version}</p><p className="text-xs text-gray-500">{rule.status === "draft" ? "草稿（不公开、不生效）" : rule.status === "consultation" ? "公开征求意见（尚未发布生效）" : `已发布 · 生效 ${displayTime(rule.effectiveAt)}`}</p>
    <p className="break-all text-[11px] text-gray-500">正文 SHA256：{rule.contentHash}</p>
    <details><summary className="min-h-11 cursor-pointer py-3 text-sm">阅读完整规则正文</summary><pre className="whitespace-pre-wrap break-words font-sans text-xs leading-7">{rule.body || "正文待完善（空模板不得发布）"}</pre></details>
    {rule.status !== "draft" && <button type="button" onClick={() => void save()} className="flex min-h-11 items-center gap-2 text-xs text-orange-700" disabled={download.isFetching}><Download size={16} />下载可检索文本版本</button>}{error && <p role="alert" className="text-xs text-red-600">{error}</p>}
  </article>;
}
/** Public DTO contains approved fields only; no private references or audit material. */
export function MibanD06PublicDisclosure({ supplierId }: { supplierId: string }) {
  const query = trpc.mibanD06.publicDisclosure.useQuery({ supplierId }, { retry: false });
  if (query.error) return <p role="alert" className="text-xs text-red-600">经营公示读取失败，请联系米伴核对。</p>;
  if (!query.data) return <p role="status" className="text-xs">正在读取已批准经营公示…</p>;
  const d = query.data;
  return <section aria-label="经营身份公示" className="space-y-1 break-words text-xs leading-6"><p>{d.message}</p>{d.disclosure?.kind === "licence_link" ? <a className="inline-flex min-h-11 items-center text-orange-700 underline" href={d.disclosure.url} target="_blank" rel="noopener noreferrer">查看已批准营业执照公示链接</a> : d.disclosure?.kind === "exemption" ? <><p>经人工复核的登记豁免声明：{d.disclosure.statement}</p><p>依据：{d.disclosure.legalBasis}</p></> : null}{d.reviewedAt != null && <p>复核：{displayTime(d.reviewedAt)} · 下次最迟复核：{displayTime(d.reviewDueAt)}</p>}</section>;
}
export function MibanD06RuleCenter({ supplierId, adminMode = false }: { supplierId?: string; adminMode?: boolean }) {
  const [search, setSearch] = useState(""); const [history, setHistory] = useState(true);
  const publicRules = trpc.mibanD06.rules.useQuery({ query: search, includeHistory: history }, { enabled: !adminMode, retry: false });
  const adminRules = trpc.mibanD06.adminRules.useQuery({ query: search, includeHistory: true }, { enabled: adminMode, retry: false });
  const rules = adminMode ? adminRules : publicRules;
  const opinions = trpc.mibanD06.opinions.useQuery(undefined, { enabled: adminMode, retry: false });
  const draft = trpc.mibanD06.createRuleDraft.useMutation(); const action = trpc.mibanD06.ruleAction.useMutation(); const accept = trpc.mibanD06.accept.useMutation(); const addOpinion = trpc.mibanD06.addOpinion.useMutation(); const reply = trpc.mibanD06.replyOpinion.useMutation();
  const command = useD06Command(async () => { await rules.refetch(); if (adminMode) await opinions.refetch(); });
  const [ruleKey, setRuleKey] = useState(""); const [title, setTitle] = useState(""); const [body, setBody] = useState("");
  const [reviewRef, setReviewRef] = useState(""); const [effectiveAt, setEffectiveAt] = useState(""); const [confirmed, setConfirmed] = useState(false);
  const [representative, setRepresentative] = useState(""); const [authority, setAuthority] = useState(""); const [active, setActive] = useState(false);
  const [opinionText, setOpinionText] = useState(""); const [replyText, setReplyText] = useState("");
  return <section aria-label="平台规则版本中心" className="min-w-0 space-y-3 rounded-2xl border border-orange-100 bg-white p-4">
    <h3 className="flex items-center gap-2 text-sm font-semibold"><BookOpen size={17} />平台规则 · 版本与意见</h3><p className="text-xs leading-6 text-gray-500">公开可读、下载、检索及历史留存。商家销售履约及售后、米伴核验与监督责任须由专业负责人在真实规则中核对，不默认免除平台责任。空模板不发布，不自动认定法律效力。</p>
    <Field label="全文检索"><input className={inputClass} maxLength={120} value={search} onChange={e => setSearch(e.target.value)} /></Field>
    {!adminMode && <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={history} onChange={e => setHistory(e.target.checked)} />显示历史版本</label>}
    {rules.error ? <p role="alert" className="text-xs text-red-600">{rules.error.message}</p> : !rules.data ? <p role="status" className="text-xs">正在读取真实规则…</p> : !rules.data.length ? <p className="text-xs text-gray-500">暂无符合条件的已公示规则；资料待完善，不代表已发布。</p> : null}
    <fieldset disabled={command.blocked || rules.isFetching || !!rules.error} className="min-w-0 space-y-3">
      {adminMode && <details><summary className="min-h-11 py-3 text-sm font-semibold">内部编辑新规则草稿</summary><div className="space-y-3"><Field label="规则固定键（英文/数字/短横线）"><input className={inputClass} value={ruleKey} onChange={e => setRuleKey(e.target.value)} /></Field><Field label="规则标题"><input className={inputClass} value={title} onChange={e => setTitle(e.target.value)} /></Field><Field label="真实规则正文（草稿可空，发布不可空）"><textarea rows={10} className={inputClass} value={body} onChange={e => setBody(e.target.value)} /></Field><button type="button" className={buttonClass} onClick={() => command.run(requestId => draft.mutateAsync({ requestId, ruleKey, title, body }))}>仅保存为新草稿版本</button><Field label="专业复核资料引用"><input className={inputClass} value={reviewRef} onChange={e => setReviewRef(e.target.value)} /></Field><Field label="发布后的生效时间（至少7日后）"><input type="datetime-local" className={inputClass} value={effectiveAt} onChange={e => setEffectiveAt(e.target.value)} /></Field><label className="flex min-h-11 items-start gap-2 text-xs leading-6"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />本人已核对真实正文、公示期限、职责与专业审查资料；不会把空模板认作正式协议。</label></div></details>}
      {supplierId && !adminMode && <div className="space-y-2"><Field label="商家授权代表姓名"><input className={inputClass} value={representative} onChange={e => setRepresentative(e.target.value)} /></Field><Field label="代表授权证据内部引用"><input className={inputClass} value={authority} onChange={e => setAuthority(e.target.value)} /></Field><label className="flex min-h-11 items-start gap-2 text-xs leading-6"><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />我已阅读相应完整版本，获授权代表该商家主动接受（不预勾选）。</label></div>}
      {!rules.error && !rules.isFetching && rules.data?.map(r => <div key={r.id} className="space-y-2"><D06RuleCard rule={r} />
        {adminMode && r.status !== "published" && <button type="button" className={buttonClass} disabled={!confirmed || !reviewRef || (r.status === "consultation" && !effectiveAt)} onClick={() => command.run(requestId => action.mutateAsync({ requestId, ruleId: r.id, action: r.status === "draft" ? "consultation" : "publish", professionalReviewReference: reviewRef, publicationConfirmed: true, ...(r.status === "consultation" ? { effectiveAt: new Date(effectiveAt).getTime() } : {}) }))}>{r.status === "draft" ? "以另一负责人身份发起公开征求意见" : "专业复核并正式发布此版本"}</button>}
        {supplierId && !adminMode && r.status === "published" && <button type="button" className={buttonClass} disabled={!active || !representative || !authority} onClick={() => command.run(requestId => accept.mutateAsync({ requestId, supplierId, ruleId: r.id, contentHash: r.contentHash, representativeName: representative, authorityReference: authority, activelyAccepted: true }))}>主动接受此版本并保存授权证据</button>}
        {r.status !== "draft" && <details><summary className="min-h-11 py-3 text-xs">对本版本提交意见（本人登录）</summary><textarea className={inputClass} value={opinionText} onChange={e => setOpinionText(e.target.value)} /><button type="button" className={buttonClass} disabled={!opinionText.trim()} onClick={() => command.run(requestId => addOpinion.mutateAsync({ requestId, ruleId: r.id, opinion: opinionText }))}>提交意见并留存</button></details>}
      </div>)}
      {adminMode && <details><summary className="min-h-11 py-3 text-sm">规则意见处理</summary>{opinions.error ? <p role="alert" className="text-xs text-red-600">意见读取失败，不得按空意见发布。</p> : opinions.data?.map(o => <div key={o.id} className="space-y-2 border-b py-3 text-xs"><p>版本编号 {o.ruleId}</p><p className="whitespace-pre-wrap break-words">{o.opinion}</p>{o.reply ? <p>处理回复：{o.reply}</p> : <><textarea aria-label="意见处理回复" className={inputClass} value={replyText} onChange={e => setReplyText(e.target.value)} /><button type="button" className={buttonClass} disabled={!replyText.trim()} onClick={() => command.run(requestId => reply.mutateAsync({ requestId, opinionId: o.id, reply: replyText }))}>留存处理回复</button></>}</div>)}</details>}
    </fieldset>{command.notice}
  </section>;
}

export default function MibanD06Panel({ supplierId, mode = "admin" }: { supplierId: string; mode?: "admin" | "self" }) {
  const query = trpc.mibanD06.workspace.useQuery({ supplierId }, { retry: false, refetchOnWindowFocus: true });
  const invite = trpc.mibanD06.invite.useMutation(); const change = trpc.mibanD06.requestChange.useMutation(); const review = trpc.mibanD06.reviewChange.useMutation(); const offline = trpc.mibanD06.recordOffline.useMutation();
  const command = useD06Command(() => query.refetch());
  const [invitationReference, setInvitationReference] = useState(""); const [invitedAt, setInvitedAt] = useState("");
  const [kind, setKind] = useState<"licence_link" | "exemption">("licence_link"); const [url, setUrl] = useState(""); const [statement, setStatement] = useState(""); const [basis, setBasis] = useState(""); const [professionalRef, setProfessionalRef] = useState(""); const [changeNote, setChangeNote] = useState(""); const [reviewRef, setReviewRef] = useState(""); const [reason, setReason] = useState("");
  const [agreement, setAgreement] = useState({ documentVersion: "", documentReference: "", documentSha256: "", merchantRepresentative: "", merchantAuthorityReference: "", platformRepresentative: "", platformAuthorityReference: "", verificationReference: "" }); const [signedAt, setSignedAt] = useState("");
  const adminMode = mode === "admin";
  return <div className="mx-auto w-full max-w-[480px] space-y-4"><section aria-label="入驻公示协议" className="min-w-0 space-y-3 rounded-2xl border border-orange-100 bg-white p-4">
    <h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={17} />邀请准入 · 公示与协议</h3><p className="text-xs leading-6 text-gray-500">仅首批受邀企业与个体工商户。复用原经营档案，不另造已核验证据；经营主体和食品文案须专业真人核验。商家只能提交变更，不能自行批准。</p>
    {query.error ? <p role="alert" className="text-xs text-red-600">{query.error.message}</p> : !query.data ? <p role="status" className="text-xs">正在读取真实资料…</p> : <>
      <p className="text-xs">原经营档案 v{query.data.profileVersion} · 核验 {displayTime(query.data.profileReviewAt)} · 半年复核截止 {displayTime(query.data.profileReviewDueAt)}</p><p className="text-xs text-orange-700">{query.data.disclosure.message}</p>
      <fieldset disabled={command.blocked || query.isFetching} className="min-w-0 space-y-3">
        {adminMode && !query.data.invitations.length && <details><summary className="min-h-11 py-3 text-sm">登记真实邀请</summary><Field label="邀请资料内部引用"><input className={inputClass} value={invitationReference} onChange={e => setInvitationReference(e.target.value)} /></Field><Field label="真实邀请时间"><input type="datetime-local" className={inputClass} value={invitedAt} onChange={e => setInvitedAt(e.target.value)} /></Field><button type="button" className={buttonClass} disabled={!invitationReference || !invitedAt} onClick={() => command.run(requestId => invite.mutateAsync({ supplierId, requestId, invitationReference, invitedAt: new Date(invitedAt).getTime() }))}>保存邀请记录（不等于核验）</button></details>}
        <details><summary className="min-h-11 py-3 text-sm">申请公示或经营资料变更</summary><p className="text-xs leading-6">本申请保留变更说明；经营主体字段仍由原档案编辑器专业核验，档案版本变化须重新提交公示。</p><Field label="公示方式"><select className={inputClass} value={kind} onChange={e => setKind(e.target.value as typeof kind)}><option value="licence_link">已获准公开亮照链接</option><option value="exemption">专业核对的合法登记豁免声明</option></select></Field>{kind === "licence_link" ? <Field label="HTTPS亮照公示链接（勿填私有证据链接）"><input className={inputClass} value={url} onChange={e => setUrl(e.target.value)} /></Field> : <><Field label="拟公开的豁免声明"><textarea className={inputClass} value={statement} onChange={e => setStatement(e.target.value)} /></Field><Field label="拟公开的法律依据"><textarea className={inputClass} value={basis} onChange={e => setBasis(e.target.value)} /></Field><Field label="专业核验内部引用（不公开）"><input className={inputClass} value={professionalRef} onChange={e => setProfessionalRef(e.target.value)} /></Field></>}<Field label="本次变更及待补材料说明"><textarea className={inputClass} value={changeNote} onChange={e => setChangeNote(e.target.value)} /></Field><button type="button" className={buttonClass} disabled={!changeNote.trim() || !query.data.invitations.length || !query.data.profileVersion} onClick={() => { const expectedProfileVersion = query.data!.profileVersion; const disclosure = kind === "licence_link" ? { kind, url } : { kind, statement, legalBasis: basis, professionalReviewReference: professionalRef }; command.run(requestId => change.mutateAsync({ requestId, supplierId, expectedProfileVersion, changeNote, disclosure })); }}>提交待复核申请（不会自动公示）</button></details>
        {adminMode && <><Field label="公示审批核验内部引用"><input className={inputClass} value={reviewRef} onChange={e => setReviewRef(e.target.value)} /></Field><Field label="公示复核理由"><textarea className={inputClass} value={reason} onChange={e => setReason(e.target.value)} /></Field></>}
        <details><summary className="min-h-11 py-3 text-sm">最近100条变更及复核记录</summary>{query.data.changes.map(c => <div key={c.id} className="space-y-2 border-b py-3 text-xs"><p>档案 v{c.profileVersion} · {c.status} · {displayTime(Number(c.createdAt))}</p><p className="whitespace-pre-wrap break-words">{c.changeNote}</p><p className="break-all">{c.disclosureJson.kind === "licence_link" ? c.disclosureJson.url : `${c.disclosureJson.statement}；依据：${c.disclosureJson.legalBasis}`}</p>{c.reason && <p>复核：{c.reason}</p>}{adminMode && c.status === "pending" && <div className="flex flex-wrap gap-2">{(["approved", "rejected"] as const).map(decision => <button type="button" key={decision} className={buttonClass} disabled={!reviewRef || !reason} onClick={() => command.run(requestId => review.mutateAsync({ requestId, supplierId, changeId: c.id, decision, reviewReference: reviewRef, reason }))}>{decision === "approved" ? "由另一平台负责人批准公示" : "拒绝并说明补件要求"}</button>)}</div>}</div>)}</details>
        {adminMode && <details><summary className="min-h-11 py-3 text-sm">登记已核对线下签约（不认证法律效力）</summary>{(Object.keys(agreement) as (keyof typeof agreement)[]).map(key => <Field key={key} label={({ documentVersion: "实际协议版本", documentReference: "协议存证内部引用", documentSha256: "真实签约文件SHA256", merchantRepresentative: "商家签署代表", merchantAuthorityReference: "商家代表授权引用", platformRepresentative: "米伴签署代表", platformAuthorityReference: "米伴代表授权引用", verificationReference: "签约专业核对引用" })[key]}><input className={inputClass} value={agreement[key]} onChange={e => setAgreement(v => ({ ...v, [key]: e.target.value }))} /></Field>)}<Field label="实际签署时间"><input type="datetime-local" className={inputClass} value={signedAt} onChange={e => setSignedAt(e.target.value)} /></Field><button type="button" className={buttonClass} disabled={!signedAt || Object.values(agreement).some(v => !v.trim())} onClick={() => command.run(requestId => offline.mutateAsync({ requestId, supplierId, ...agreement, signedAt: new Date(signedAt).getTime() }))}>仅登记真实线下签约引用</button></details>}
      </fieldset><p className="text-xs text-gray-500">线下签约记录 {query.data.agreements.length} 条 · 主动规则接受 {query.data.acceptances.length} 条；上限最近100条，历史不删除。</p><details><summary className="min-h-11 py-3 text-xs">查看签约及规则接受留证</summary>{query.data.agreements.map(a => <p key={a.id} className="break-all text-xs leading-6">签约 {a.id} · 档案v{a.profileVersion} · 记录 {displayTime(Number(a.createdAt))} · {JSON.stringify(a.evidenceJson)}</p>)}{query.data.acceptances.map(a => <p key={a.id} className="break-all text-xs leading-6">接受 {a.id} · 规则 {a.ruleId} · 代表 {a.representativeName} · 授权 {a.authorityReference} · {displayTime(Number(a.acceptedAt))}</p>)}</details>
    </>}{command.notice}
  </section><MibanD06RuleCenter supplierId={supplierId} adminMode={adminMode} /></div>;
}
