import { useState } from "react";
import { Bell, ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { d34DutySchema } from "@shared/miban-architecture-d34";
import { phase2ButtonClass, phase2CardClass, phase2InputClass } from "./mibanPhase2State";
import { Phase2Notice } from "./mibanPhase2Ui";
import { phase2IsAuthorizationFailure } from "./mibanPhase2Hooks";
const time = (n: number | null) => n === null ? "未知 / 未登记" : new Date(n).toLocaleString("zh-CN");
/** Mounted only inside the existing internal admin workspace. No polling timer, external IO,
 * observation or execution on reads. Identity changes remount and permission errors clear data. */
export default function MibanArchitectureD34Panel({ actorId, ready }: { actorId: number; ready: boolean }) {
  const [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [primaryId, setPrimaryId] = useState(""), [backupId, setBackupId] = useState("");
  const [delay, setDelay] = useState(""), [review, setReview] = useState(""), [note, setNote] = useState("");
  const [attempt, setAttempt] = useState<{ input: string; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const identity = trpc.auth.me.useQuery(undefined, { enabled: ready, retry: false });
  const allowed = !revoked && ready && !identity.error && !identity.isFetching && identity.data?.id === actorId && identity.data?.role === "super_admin";
  const status = trpc.mibanD34.status.useQuery(undefined, { enabled: allowed, retry: false });
  const messages = trpc.mibanD34.messages.useQuery(undefined, { enabled: allowed, retry: false });
  const failures = trpc.mibanD34.failures.useQuery(undefined, { enabled: allowed, retry: false });
  const save = trpc.mibanD34.saveDuty.useMutation(), claim = trpc.mibanD34.claimDuty.useMutation(), mark = trpc.mibanD34.markRead.useMutation(), run = trpc.mibanD34.run.useMutation(), recover = trpc.mibanD34.recover.useMutation();
  if (!allowed) return <Phase2Notice>请核验当前本人内部值守权限。不展示上一身份资料。</Phase2Notice>;
  if (status.error || messages.error || failures.error) return <Phase2Notice error>值守读取失败：{status.error?.message || messages.error?.message || failures.error?.message}。不显示为零或正常。<button className={phase2ButtonClass} onClick={() => { void status.refetch(); void messages.refetch(); void failures.refetch(); }}>重新只读核对</button></Phase2Notice>;
  const data = status.data;
  async function command(kind: "save" | "claim" | "run" | "recover", eventKey?: string) {
    if (busy || !data || status.isFetching || messages.isFetching) return;
    try {
      const body = kind === "save" ? { primaryId, backupId, expectedVersion: data.duty?.version ?? "0", maxDelayMinutes: Number(delay), reviewMinutes: Number(review), note } : kind === "claim" ? { expectedVersion: data.duty?.version ?? "0", note } : kind === "recover" ? { eventKey, note } : { limit: 30 };
      if (kind === "save") d34DutySchema.omit({ requestId: true }).parse(body);
      const fingerprint = JSON.stringify([actorId, kind, body]);
      if (attempt && attempt.input !== fingerprint) throw new Error("原提交结果尚未核对，禁止改变参数或编号重做。请先只读刷新原记录。");
      const requestId = attempt?.id ?? crypto.randomUUID(); setAttempt({ input: fingerprint, id: requestId }); setBusy(true); setError("");
      if (kind === "save") await save.mutateAsync({ ...(body as Parameters<typeof save.mutateAsync>[0]), requestId });
      else if (kind === "claim") await claim.mutateAsync({ expectedVersion: data.duty?.version ?? "0", note, requestId });
      else if (kind === "recover") await recover.mutateAsync({ eventKey: eventKey!, note, requestId });
      else { const r = await run.mutateAsync({ limit: 30, requestId }); if ("busy" in r && r.busy) { setAttempt(null); setNotice("已有有效租约，本次未执行；请稍后只读查看周期记录。"); return; } if ("replay" in r && r.replay) setNotice(`原周期状态 ${r.replay.status}，本次未重做业务。`); }
      setAttempt(null); setNotice("原请求已返回回执，请核对下方持久周期状态；接手不关闭业务，站内存储不证明本人已读或外部送达。"); await status.refetch(); await messages.refetch(); await failures.refetch();
    } catch (e) { setRevoked(phase2IsAuthorizationFailure(e)); setError(e instanceof Error ? e.message : "结果待核对，请保留原编号"); } finally { setBusy(false); }
  }
  return <section className="min-w-0 space-y-3" aria-label="有限执行与人工值守">
    <article className={`${phase2CardClass} space-y-3`}>
      <h2 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-orange-500" />有限执行与主备值守</h2>
      <p className="text-xs leading-6 text-gray-500">生产运行周期部署：未知。只展示持久记录；打开本页不运行巡检、不查询物流、不短信外发。</p>
      {!data ? <p role="status" className="text-xs">读取真实值守记录…</p> : <>
        <p role="status" className="text-xs leading-6">最近周期：{data.latest?.status ?? "未知 / 尚无记录"} · 开始 {time(data.latest?.startedAt ?? null)} · 完成 {time(data.latest?.endedAt ?? null)} · 耗时 {data.latest?.durationMs == null ? "未知" : `${data.latest.durationMs}毫秒`}<br />最近成功 {time(data.lastSuccessAt)} · 租约期限 {time(data.leaseUntil)}</p>
        <p className="text-xs leading-6"><Bell className="inline h-4 w-4" />本人真实未读 {data.unread} · 十次耗尽 {data.exhausted} · 最旧积压 {time(data.oldestPendingAt)}</p>
        <p className="text-xs leading-6">{data.duty ? `主值守 ${data.duty.primaryId}${data.duty.primaryActive ? "" : "（当前权限失效）"} / 备值守 ${data.duty.backupId}${data.duty.backupActive ? "" : "（当前权限失效）"}；${data.duty.overdue ? "人工查看已逾期/尚未接手" : "已登记人工查看"}；当前接手 ${data.duty.assigneeId ?? "未登记"}；允许延迟 ${data.duty.maxDelayMinutes} 分钟，人工查看频率 ${data.duty.reviewMinutes} 分钟` : "主备负责人和查看频率待配置，不推定有人值守。"}</p>
        {data.duty?.lastReviewedAt != null && <p className="text-xs">最近人工查看 {time(data.duty.lastReviewedAt)}</p>}
        {data.duty && (data.lastSuccessAt === null || data.observedAt - data.lastSuccessAt > data.duty.maxDelayMinutes * 60000) && <Phase2Notice error>尚无成功周期或已超过可接受延迟，请主备负责人人工核对，不宣称持续运行正常。</Phase2Notice>}
        <label className="block text-xs">本次接手/恢复说明<textarea className={phase2InputClass} value={note} maxLength={500} onChange={e=>setNote(e.target.value)} /></label>
        <button className={`${phase2ButtonClass} w-full`} disabled={busy} onClick={() => void command("claim")}>登记本人查看 / 备值守接手</button>
        <button className={`${phase2ButtonClass} w-full`} disabled={busy} onClick={() => void command("run")}>明确执行一次有限周期（最多30项/阶段）</button>
      </>}
      <details><summary className="min-h-11 cursor-pointer text-xs">配置现有授权负责人（不创建岗位/超级权限）</summary><div className="space-y-3 pt-3">
        {[["主值守用户ID", primaryId, setPrimaryId], ["备值守用户ID", backupId, setBackupId], ["可接受延迟分钟", delay, setDelay], ["人工查看频率分钟", review, setReview]] .map(([label, value, setter]) => <label key={label as string} className="block text-xs">{label as string}<input className={phase2InputClass} inputMode="numeric" value={value as string} onChange={e => (setter as (v:string)=>void)(e.target.value)} /></label>)}
        <button className={`${phase2ButtonClass} w-full`} disabled={busy} onClick={() => void command("save")}>确认主备与人工查看规则</button>
      </div></details>
      {attempt && <p className="break-all text-xs">原请求编号 {attempt.id}；结果未确认前保留编号。有限周期重放只读取原执行记录。</p>}
      {error && <Phase2Notice error>{error}</Phase2Notice>}{notice && <Phase2Notice>{notice}</Phase2Notice>}
    </article>
    <article className={`${phase2CardClass} space-y-3`}><h3 className="text-sm font-semibold">原资源事件失败 / 耗尽恢复</h3><p className="text-xs">最多30条，仅授权人工恢复原事件。原请求编号不变，来源变化阻断；恢复不执行发货、退款或外发。</p>{failures.data?.map(f => <div key={f.eventKey} className="space-y-2 border-t pt-3 text-xs"><p>{f.title} · 尝试 {f.attempts} · {f.exhausted ? "十次耗尽" : "等待退避"}</p><p className="break-all">原事件 {f.eventKey}</p><button className={`${phase2ButtonClass} w-full`} disabled={busy || !note.trim()} onClick={() => void command("recover", f.eventKey)}>核对当前来源并恢复原事件</button></div>)}</article>
    <article className={`${phase2CardClass} space-y-3`}><h3 className="text-sm font-semibold">库存 / 物流 / 资质统一站内消息</h3><p className="text-xs leading-6 text-gray-500">以下为投递时历史观察，不是当前异常断言。站内已存储、本人已读、外部送达分别记录；外部渠道未启用。普通订单通知仍在原收件箱。最多显示最近100条。</p>
      {messages.data?.length === 0 && <p className="text-xs">真实收件箱暂无资源提醒，不能据此声明业务正常。</p>}
      {messages.data?.map(m => <div key={m.id} className="space-y-2 border-t pt-3 text-xs"><p className="break-words font-medium">{m.title}</p><p>站内已存储 {time(m.createdAt)} · {m.readAt === null ? "本人未读" : `本人已读 ${time(m.readAt)}`} · 外部未启用</p><p>商家 {m.supplierId ?? "待核对"} · 订单 {m.orderId ?? "非订单资源"}</p>{m.readAt === null && <button className={`${phase2ButtonClass} w-full`} disabled={busy} onClick={async () => { setBusy(true); try { await mark.mutateAsync({ notificationId: m.id }); await messages.refetch(); await status.refetch(); } catch (e) { setRevoked(phase2IsAuthorizationFailure(e)); setError(e instanceof Error ? e.message : "标读失败"); } finally { setBusy(false); } }}>仅标记本人已读</button>}</div>)}
    </article>
  </section>;
}
