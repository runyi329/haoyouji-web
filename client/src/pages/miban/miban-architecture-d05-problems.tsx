import { useRef, useState, type FormEvent } from "react";
import { D02FundingFeedbackPanel } from "./miban-architecture-d02-feedback-panel";
import { Link } from "wouter";
import { AlertCircle, MessageSquare } from "lucide-react";
import { D32CommunicationPanel } from "./miban-architecture-d32-communication";
import { trpc } from "@/lib/trpc";
import { D05_REMEDY_NOTICE, type D05Submit, type D05Command, type D05Problem } from "@shared/miban-architecture-d05-problems";
import { aftersaleInputClass, aftersaleButtonClass, newAftersaleRequestId } from "./mibanAftersaleState";

const card = "min-w-0 rounded-2xl border border-gray-100 bg-white p-4 space-y-3";
const text = (e: unknown) => e instanceof Error ? e.message : "请求失败，请按原编号核对";
export function D05ProblemForm({ orderId }: { orderId?: string }) {
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<D05Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const request = useRef<D05Submit | null>(null);
  const lock = useRef(false);
  const submit = trpc.mibanD05Problems.submit.useMutation();
  const utils = trpc.useUtils();
  async function send(e: FormEvent) {
    e.preventDefault();
    if (lock.current || receipt) return;
    lock.current = true; setBusy(true); setError("");
    try {
      if (!request.current) request.current = orderId ? { scope: "order", orderId, description: description.trim(), requestId: newAftersaleRequestId() } : { scope: "report", subject: subject.trim(), description: description.trim(), requestId: newAftersaleRequestId() };
      const result = await submit.mutateAsync(request.current);
      setReceipt(result); setUncertain(false);
      void utils.mibanD05Problems.myList.invalidate();
    } catch (failure) { setUncertain(true); setError(`${text(failure)}。保留原输入和UUID，不另发新请求；可用原编号重试核对。`); }
    finally { lock.current = false; setBusy(false); }
  }
  return <section className={card}>
    <h3 className="flex items-center gap-2 text-sm font-semibold"><MessageSquare className="h-4 w-4" />{orderId ? "向平台提交订单问题" : "无订单问题 / 举报"}</h3>
    <p className="text-xs leading-5 text-gray-600">{D05_REMEDY_NOTICE}</p>
    {receipt ? <div role="status" className="break-all text-sm text-orange-700">已受理：{receipt.id}。平台人工核对，不代表退款到账。</div> : <form onSubmit={send} className="space-y-3">
      {!orderId && <label className="block text-xs">举报对象 / 事项（不绑定任意订单）<input className={aftersaleInputClass} value={subject} onChange={e => setSubject(e.target.value)} maxLength={200} disabled={busy || uncertain} required /></label>}
      <label className="block text-xs">问题描述<textarea className={aftersaleInputClass} value={description} onChange={e => setDescription(e.target.value)} maxLength={2000} rows={4} disabled={busy || uncertain} required /></label>
      {request.current && uncertain && <p className="break-all text-xs">原请求编号：{request.current.requestId}</p>}
      {error && <p role="alert" className="break-words text-xs text-red-700">{error}</p>}
      <button className={`${aftersaleButtonClass} w-full`} disabled={busy || !description.trim() || (!orderId && !subject.trim())}>{busy ? "提交中…" : uncertain ? "按原编号核对 / 重试" : "提交非资金问题"}</button>
    </form>}
  </section>;
}
function D05ProblemCard({ problem, platform, actorId }: { problem: D05Problem; platform: boolean; actorId: number }) {
  const [reply, setReply] = useState("");
  const [policy, setPolicy] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const pending = useRef<D05Command | null>(null);
  const lock = useRef(false);
  const command = trpc.mibanD05Problems.command.useMutation();
  const utils = trpc.useUtils();
  async function run(action: "reply" | "resolve") {
    if (lock.current || (!pending.current && !reply.trim())) return;
    lock.current = true; setError("");
    try {
      if (!pending.current) pending.current = { problemId: problem.id, requestId: newAftersaleRequestId(), expectedVersion: problem.version, action, reply: reply.trim(), ...(action === "resolve" ? { policyReference: policy.trim(), timelinessReason: reason.trim() } : {}) };
      await command.mutateAsync(pending.current);
      pending.current = null; setUncertain(false); setReply("");
      void utils.mibanD05Problems.platformList.invalidate();
    } catch (e) { setUncertain(true); setError(`${text(e)}；只核对原UUID，不另换号。`); }
    finally { lock.current = false; }
  }
  const labels = { open: "平台待处理", responded: "平台已回复", resolved: "非资金问题已人工判定（不代表资金完成）" };
  return <article className={card}>
    <p className="break-all text-xs text-gray-500">受理编号 {problem.id} · {labels[problem.status]}</p>
    <p className="break-words text-sm">{problem.orderNo ? `订单 ${problem.orderNo}` : problem.subject}</p>
    <p className="whitespace-pre-wrap break-words text-sm">{problem.description}</p>
    <p className="text-xs text-gray-500">{new Date(problem.createdAtMs).toLocaleString()} · {problem.intakeVersion}</p>
    {problem.reply && <p className="whitespace-pre-wrap break-words text-sm text-orange-700">平台回复：{problem.reply}</p>}
    {problem.policyReference && <p className="break-words text-xs">人工规则引用：{problem.policyReference}；时限/缺证判断：{problem.timelinessReason}</p>}
    <D32CommunicationPanel actorId={actorId} target={{source:"problem",caseId:problem.id,mode:platform?"platform":"buyer"}} />
    {platform && problem.status !== "resolved" && <div className="space-y-2">
      <textarea aria-label="平台处理说明" className={aftersaleInputClass} value={reply} maxLength={2000} disabled={command.isPending || uncertain} onChange={e => setReply(e.target.value)} />
      <input aria-label="实际政策版本或规则引用" className={aftersaleInputClass} placeholder="实际政策版本/规则引用（判定必填）" value={policy} maxLength={200} disabled={command.isPending || uncertain} onChange={e => setPolicy(e.target.value)} />
      <textarea aria-label="时限与证据人工判断" className={aftersaleInputClass} placeholder="实际签收不明时写明待核对，不能造签收" value={reason} maxLength={1000} disabled={command.isPending || uncertain} onChange={e => setReason(e.target.value)} />
      {uncertain ? <button className={aftersaleButtonClass} disabled={command.isPending} onClick={() => void run(pending.current?.action ?? "reply")}>核对原请求 {pending.current?.requestId}</button> : <div className="flex flex-wrap gap-2"><button className={aftersaleButtonClass} disabled={!reply.trim() || command.isPending} onClick={() => void run("reply")}>回复</button><button className={aftersaleButtonClass} disabled={!reply.trim() || !policy.trim() || !reason.trim() || command.isPending} onClick={() => void run("resolve")}>留人工判定</button></div>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>}
    {platform && problem.scope === "order" && problem.status !== "resolved" && <D02FundingFeedbackPanel key={`d02:${problem.id}:${problem.version}`} problem={problem} />}
  </article>;
}
export function D05ProblemsPanel({ platform = false }: { platform?: boolean }) {
  const identity = trpc.auth.me.useQuery(undefined, { retry: false });
  const enabled = identity.isSuccess && !!identity.data && !identity.error && !identity.isFetching && (!platform || identity.data.role === "super_admin");
  const [cursor, setCursor] = useState<string | undefined>();
  const own = trpc.mibanD05Problems.myList.useQuery({ cursor, limit: 20 }, { enabled: enabled && !platform, retry: false, refetchOnMount: "always" });
  const admin = trpc.mibanD05Problems.platformList.useQuery({ cursor, limit: 20 }, { enabled: enabled && platform, retry: false, refetchOnMount: "always" });
  const query = platform ? admin : own;
  if (!enabled) return <p role="alert" className="text-xs text-gray-500">请以本人有效身份进入；平台处理仅限当前平台管理员。</p>;
  const readable = query.isSuccess && query.isFetchedAfterMount && !query.isFetching && !query.error;
  return <div className="space-y-3 min-w-0">
    <h2 className="text-sm font-semibold">{platform ? "平台非资金问题受理" : "我的非资金问题"}</h2>
    {(query.isLoading || query.isFetching) && <p role="status">读取中…</p>}
    {query.error && <p role="alert" className="text-xs text-red-700">问题单读取失败：{query.error.message}</p>}
    {readable && query.data.items.length === 0 && <p className="text-xs text-gray-500">本页暂无问题单</p>}
    {readable && query.data.items.map(problem => <D05ProblemCard key={`${identity.data?.id}:${problem.id}:${problem.version}`} problem={problem} platform={platform} actorId={identity.data!.id} />)}
    <div className="flex gap-2"><button className={aftersaleButtonClass} onClick={() => setCursor(undefined)}>返回首批</button>{readable && query.data?.nextCursor && <button className={aftersaleButtonClass} onClick={() => setCursor(query.data!.nextCursor!)}>下一批</button>}</div>
    {!platform && <D05ProblemForm key={`d05-report:${identity.data?.id}`} />}
  </div>;
}
export function D05CasesIndex() {
  const [source, setSource] = useState<"items" | "current" | "legacy">("items");
  const [cursor, setCursor] = useState<string | undefined>();
  const identity = trpc.auth.me.useQuery(undefined, { retry: false });
  const enabled = identity.isSuccess && !!identity.data && !identity.error && !identity.isFetching;
  const query = trpc.mibanD05Problems.caseIndex.useQuery({ source, cursor, limit: 20 }, { enabled, retry: false, refetchOnMount: "always" });
  const readable = enabled && query.isSuccess && query.isFetchedAfterMount && !query.isFetching && !query.error;
  return <section className={card}>
    <h2 className="text-sm font-semibold">新旧售后案件只读索引</h2>
    <p className="text-xs text-gray-500">这里只汇总本人案件；跳回订单原处理入口，退款仍需原资金证据。旧DATETIME显示原记录，不猜签收或时区。</p>
    <select aria-label="案件来源" className={aftersaleInputClass} value={source} onChange={e => { setSource(e.target.value as typeof source); setCursor(undefined); }}><option value="items">已发货逐行案件</option><option value="current">原整单案件</option><option value="legacy">历史只读案件</option></select>
    {query.isLoading && <p role="status">读取中…</p>}
    {query.error && <p role="alert" className="text-xs text-red-700">索引读取失败：{query.error.message}</p>}
    {readable && !query.data.available && <p role="alert" className="flex gap-2 text-xs text-orange-700"><AlertCircle className="h-4 w-4" />{query.data.reason}</p>}
    {readable && query.data.available && query.data.items.length === 0 && <p className="text-xs text-gray-500">本页暂无该来源案件</p>}
    {readable && query.data.available && query.data.items.map(item => <Link key={`${item.source}:${item.id}`} href={item.href} className="block break-all rounded-xl border border-gray-100 p-3 text-sm">{item.orderNo} · {item.source}:{item.id} · {item.status}<span className="block text-xs text-gray-500">{item.createdAtMs == null ? `${item.historicalTime ?? "时间待核对"}（原记录）` : new Date(item.createdAtMs).toLocaleString()} · 返回原处理入口</span></Link>)}
    <div className="flex gap-2"><button className={aftersaleButtonClass} onClick={() => setCursor(undefined)}>首批</button>{readable && query.data.nextCursor && <button className={aftersaleButtonClass} onClick={() => setCursor(query.data!.nextCursor!)}>下一批</button>}</div>
  </section>;
}
