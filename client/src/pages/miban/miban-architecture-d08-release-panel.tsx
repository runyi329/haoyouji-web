import { useEffect, useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { D08_WARNING, type D08Check, type D08Status } from "@shared/miban-architecture-d08";
import { phase2ButtonClass, phase2CardClass } from "./mibanPhase2State";
import { phase2IsAuthorizationFailure } from "./mibanPhase2Hooks";
const labels = { unknown: "未知 / 待核对", blocked: "阻断", passed: "通过" };
/** Internal admin-only parent mounts by current identity. No client fake evidence or defaults. */
export default function MibanArchitectureD08ReleasePanel({ ready, actorId }: { ready: boolean; actorId: number | null }) {
  return ready && actorId ? <ReleaseWorkspace key={actorId} actorId={actorId} /> : <p className={phase2CardClass}>请用本人管理员身份核对发布证据。</p>;
}
function ReleaseWorkspace({ actorId }: { actorId: number }) {
  const [revoked, setRevoked] = useState(false), [view, setView] = useState<"persisted" | "live">("persisted");
  const status = trpc.mibanArchitectureD08.status.useQuery(undefined, { enabled: !revoked, retry: false, staleTime: 0, refetchOnWindowFocus: false });
  const live = trpc.mibanArchitectureD08.inspect.useQuery(undefined, { enabled: !revoked && view === "live", retry: false, staleTime: 0, refetchOnWindowFocus: false });
  const command = trpc.mibanArchitectureD08.command.useMutation({ onSuccess: () => status.refetch() });
  useEffect(() => { if (phase2IsAuthorizationFailure(status.error) || phase2IsAuthorizationFailure(live.error) || phase2IsAuthorizationFailure(command.error)) setRevoked(true); }, [status.error, live.error, command.error]);
  if (revoked) return <p role="alert" className={phase2CardClass}>当前权限已撤销，发布资料已隐藏。</p>;
  // A failed refresh retains last-success data in React Query, but it is not current release evidence.
  const unknown = !!(status.error || live.error || command.error) || !status.isSuccess || (view === "live" && !live.isSuccess);
  const data = !unknown ? status.data as D08Status | undefined : undefined;
  const checks: D08Check[] = unknown ? [] : view === "live" ? live.data?.checks ?? [] : data?.checks ?? [];
  async function closeWrites() { if (unknown || !data?.releaseId || data.actorId !== actorId || status.isFetching || command.isPending) return; const note = window.prompt("关闭原因（保留上线证据，不删表/不恢复旧备份）"); if (!note?.trim()) return; await command.mutateAsync({ action: "close", releaseId: data.releaseId, expectedVersion: data.version, requestId: crypto.randomUUID(), note }); }
  return <section className="space-y-3 min-w-0" aria-label="生产迁移与兼容发布闸门">
    <article className={`${phase2CardClass} space-y-2`}><h3 className="flex gap-2 text-sm font-semibold"><ShieldAlert size={17} />生产迁移与兼容发布</h3><p className="text-xs leading-6 text-amber-800">{D08_WARNING}</p><p className="text-sm">检查：{data ? labels[data.state] : "未知"} · 写入口：{unknown ? "未知 / 当前不可核验" : data?.writeState === "open" ? "已批准开放" : "关闭"}</p><p className="break-all text-xs text-gray-500">发布 {data?.releaseId ?? (unknown ? "当前未知" : "尚未创建")} · 版本 {data?.version ?? "未知"} · 清单摘要 {data?.manifestHash ?? "未知"}</p><div className="flex flex-wrap gap-2"><button className={phase2ButtonClass} disabled={status.isFetching} onClick={() => status.refetch()}><RefreshCw size={14} />刷新发布状态</button><button className={phase2ButtonClass} onClick={() => setView(view === "live" ? "persisted" : "live")}>{view === "live" ? "已存证检查" : "实时只读结构检查"}</button><button className={phase2ButtonClass} disabled={!data?.releaseId || status.isFetching || command.isPending || data.actorId !== actorId} onClick={() => { void closeWrites(); }}>关闭写入口并保留证据</button></div></article>
    {(status.error || live.error || command.error) && <p role="alert" className={phase2CardClass}>检查或提交失败，不显示通过。请核对完整迁移清单、存储和当前授权。</p>}
    {(status.isFetching || live.isFetching) && <p role="status" className="text-xs">正在读取实际检查证据…</p>}
    {!checks.length && <p className={phase2CardClass}>暂无可靠检查证据；根付款、历史时间、备份与恢复不假通过。</p>}
    {checks.map((check, index) => <article key={`${check.key}:${index}`} className={`${phase2CardClass} space-y-2`}><h4 className="break-all text-sm font-semibold">{check.key} · {labels[check.state]}</h4><p className="break-all text-xs text-gray-500">来源 {check.source} · {new Date(check.observedAtMs).toLocaleString("zh-CN")}</p><p className="break-all text-xs">应有：{check.expected}</p><p className="break-all text-xs">实际：{check.actual ?? "未取得可靠证据"}</p></article>)}
  </section>;
}
