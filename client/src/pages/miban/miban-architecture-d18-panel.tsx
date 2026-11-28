import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { InventoryRequestGuard } from "./SupplierInventoryPanelState";
import type { D18Workspace, D18Result } from "@shared/miban-architecture-d18";
import type { z } from "zod";
import type { d18ActionSchema, d18ResponsibilitySchema, d18RefreshSchema } from "@shared/miban-architecture-d18";
type Scope = { storefront: "miban-limited"; supplierId: string };
type Query<T> = { data?: T; error: unknown; isSuccess: boolean; isFetching: boolean; refetch(): Promise<unknown> };
type Mutation<T> = { isPending: boolean; mutateAsync(input: T): Promise<D18Result> };
type Hooks = {
  workspace: { useQuery(input: Scope, options: unknown): Query<D18Workspace> };
  refresh: { useMutation(options: unknown): Mutation<z.infer<typeof d18RefreshSchema>> };
  saveResponsibility: { useMutation(options: unknown): Mutation<z.infer<typeof d18ResponsibilitySchema>> };
  act: { useMutation(options: unknown): Mutation<z.infer<typeof d18ActionSchema>> };
  platform: { useQuery(input: { limit: number; afterSupplierId?: string }, options: unknown): Query<{ actorId: string; items: D18Workspace[]; nextAfterSupplierId: string | null }> };
};
const api = (trpc as unknown as { mibanD18: Hooks }).mibanD18;
const button = "min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold disabled:opacity-50";
const field = "min-h-11 w-full min-w-0 rounded-xl border p-2 text-base";
const names = { unknown: "库存待核对", low: "低库存", sold_out: "售罄", recovered: "库存恢复", normal: "高于阈值", unconfigured: "阈值未配置", unlimited: "不限量" };
const attention = { responsibility_unconfigured: "缺货负责人/频率未配置或负责人已失效", review_overdue: "应按约定频率查看", threshold_unconfigured: "阈值待配置", persistent_unconfigured: "阈值长期未配置，平台需监督", persistent_sold_out: "持续售罄，平台需监督", inventory_unknown: "库存未知，不是0" };
export default function MibanD18Panel(props: { actorId: string; supplierId: string; ready: boolean; readOnly: boolean }) { return <D18WorkspacePanel key={`${props.actorId}:${props.supplierId}:${props.ready}`} {...props} />; }
function D18WorkspacePanel({ actorId, supplierId, ready, readOnly }: { actorId: string; supplierId: string; ready: boolean; readOnly: boolean }) {
  const enabled = ready && !!actorId && /^[1-9]\d*$/.test(supplierId), scope: Scope = { storefront: "miban-limited", supplierId };
  const query = api.workspace.useQuery(scope, { enabled, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const refresh = api.refresh.useMutation({ retry: false }), save = api.saveResponsibility.useMutation({ retry: false }), act = api.act.useMutation({ retry: false });
  const [owner, setOwner] = useState(""), [hours, setHours] = useState(""), [note, setNote] = useState(""), [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const guard = useRef(new InventoryRequestGuard()), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; guard.current.clear(); }; }, []);
  const data = enabled && !query.error && query.data?.actorId === actorId && query.data.supplierId === supplierId ? query.data : undefined;
  const current = !!data && query.isSuccess && !query.isFetching;
  const mayWrite = current && !readOnly && !busy && !refresh.isPending && !save.isPending && !act.isPending;
  async function submit(kind: "refresh" | "save" | "act", raw: Record<string, unknown>) {
    if (!mayWrite) return; let id: string | null;
    try { id = guard.current.begin(JSON.stringify({ kind, ...raw })); } catch (e) { setError((e as Error).message); return; } if (!id) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const input = { ...scope, ...raw, requestId: id };
      if (kind === "refresh") await refresh.mutateAsync(input as z.infer<typeof d18RefreshSchema>);
      else if (kind === "save") await save.mutateAsync(input as z.infer<typeof d18ResponsibilitySchema>);
      else await act.mutateAsync(input as z.infer<typeof d18ActionSchema>);
      guard.current.finish(true); if (!alive.current) return;
      setNotice("记录已保存；库存恢复只能由当前数量与版本证明，处置记录不会关闭真实缺货。"); await query.refetch();
    } catch (e: any) { const code = e?.data?.code ?? e?.shape?.data?.code; guard.current.finish(false, ["BAD_REQUEST", "FORBIDDEN", "UNAUTHORIZED", "CONFLICT", "PRECONDITION_FAILED"].includes(code)); if (alive.current) setError(e?.message ?? "结果待核对，请保留原输入与原请求编号"); }
    finally { if (alive.current) setBusy(false); }
  }
  if (!enabled) return <p role="status">库存责任身份未就绪。</p>;
  return <section aria-label="缺货责任与待办" className="min-w-0 space-y-3 rounded-2xl border bg-white p-3">
    <h3 className="font-semibold">缺货责任与主动待办</h3>
    <p className="text-sm">阈值沿用库存设置。无短信、自动补货或后台计时器；站内提醒由统一有限执行器处理，不承诺即时外部送达。</p>
    {!!(error || query.error) && <p role="alert" className="break-words text-red-700">{error || "库存责任读取失败，不显示为零或无待办。请重新核对。"}</p>}
    {query.isFetching && <p role="status">正在重新核对当前成员、归属和库存版本。</p>}
    {notice && <p role="status" className="break-words text-sm">{notice}</p>}
    <div className="flex flex-wrap gap-2"><button className={button} disabled={busy || query.isFetching} onClick={() => void query.refetch()}>只读重查</button><button className={button} disabled={!mayWrite} onClick={() => void submit("refresh", {})}>已查看并核对当前事件</button></div>
    {readOnly && <p role="status">当前工作区只读，不记作已查看。</p>}
    {data && <>
      <p className="break-all text-sm">当前负责人：{data.responsibility.ownerId ?? "未配置"}{data.responsibility.ownerId && !data.responsibility.ownerActive ? "（已失效）" : ""}；查看频率：{data.responsibility.reviewHours === null ? "未配置" : `每${data.responsibility.reviewHours}小时`}；上次核对：{data.responsibility.lastReviewedAt === null ? "暂无可靠记录" : new Date(data.responsibility.lastReviewedAt).toLocaleString()}</p>
      <label className="block text-sm">商家缺货负责人用户ID（须当前活动成员；留空解除）<input className={field} value={owner} onChange={e => setOwner(e.target.value)} inputMode="numeric" disabled={!mayWrite} /></label>
      <label className="block text-sm">人工查看频率（1—720小时）<input className={field} value={hours} onChange={e => setHours(e.target.value)} inputMode="numeric" disabled={!mayWrite} /></label>
      <label className="block text-sm">责任配置或处置说明<input className={field} value={note} onChange={e => setNote(e.target.value)} maxLength={500} disabled={!mayWrite} /></label>
      <button className={button} disabled={!mayWrite || !note.trim() || !/^[1-9]\d*$/.test(hours) || Number(hours) > 720 || !!owner && !/^[1-9]\d*$/.test(owner)} onClick={() => void submit("save", { ownerId: owner || null, reviewHours: Number(hours), expectedVersion: data.responsibility.version, note })}>保存缺货责任</button>
      {data.items.map(i => <article key={`${i.productKey}:${i.skuId}`} className="min-w-0 space-y-2 rounded-xl border p-3">
        <h4 className="break-words text-sm font-semibold">{i.productKey} / {i.skuId}</h4><p>{names[i.state]} · {i.stockQty === null ? "数量未知" : i.stockQty === -1 ? "不限量" : `${i.stockQty}件`}</p>
        <p className="break-all text-xs">库存版本 {i.stockVersion} / 阈值版本 {i.ruleVersion}</p>
        {i.attention.map(a => <p key={a} className="text-sm">{attention[a]}</p>)}
        {!i.persistenceCurrent && <p className="text-sm">当前数量或规则版本已变，请点“已查看并核对当前事件”；不按旧待办处置。</p>}
        {i.event && <><p className="break-all text-sm">{names[i.event.kind]} · {i.event.status === "open" ? "待处置" : i.event.status === "recovered" ? "已恢复（非人工关闭）" : "已过期"} · 认领人 {i.event.assigneeId ?? "未认领"}</p>
          <div className="flex flex-wrap gap-2">{(["view", "claim", "record"] as const).map(action => <button key={action} className={button} disabled={!mayWrite || !i.persistenceCurrent || !note.trim() || action !== "view" && i.event!.status !== "open"} onClick={() => void submit("act", { productKey: i.productKey, skuId: i.skuId, eventKey: i.event!.eventKey, expectedVersion: i.event!.version, action, note })}>{action === "view" ? "记录查看" : action === "claim" ? "本人认领" : "追加处置记录"}</button>)}</div></>}
      </article>)}
      <h4 className="font-semibold">责任、查看与处置记录</h4>{data.audits.length === 0 ? <p className="text-sm">当前范围尚无记录。</p> : data.audits.map(a => <p key={a.id} className="break-words text-sm">{a.eventType} · 操作人 {a.actorId} · {new Date(a.observedAt).toLocaleString()} · {a.note}</p>)}
    </>}
  </section>;
}
export function MibanD18PlatformPanel({ actorId, ready }: { actorId: string; ready: boolean }) {
  const [afterSupplierId, setAfter] = useState<string | undefined>();
  const query = api.platform.useQuery({ limit: 10, afterSupplierId }, { enabled: ready && !!actorId, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const data = ready && !query.error && query.data?.actorId === actorId ? query.data : undefined;
  return <section aria-label="缺货平台监督" className="min-w-0 space-y-2 rounded-2xl border p-3"><h3 className="font-semibold">长期未配置与持续售罄监督</h3><p className="text-sm">持续时间从首次可靠核对起算，不推测历史时长；未核对与未知库存不当作0。配置频率是内部约定，不是法律期限。</p>
    {query.error ? <p role="alert">监督读取失败，不能显示为暂无异常。</p> : query.isFetching ? <p role="status">正在核对平台监督范围。</p> : data?.items.map(s => <article key={s.supplierId} className="min-w-0 rounded-xl border p-2"><h4 className="break-all text-sm font-semibold">商家 {s.supplierId}</h4>{s.items.filter(i => i.attention.length).map(i => <p key={`${i.productKey}:${i.skuId}`} className="break-words text-sm">{i.productKey}/{i.skuId}：{i.attention.map(a => attention[a]).join("；")}；首次可靠观察 {i.stateSince === null ? "尚未核对" : new Date(i.stateSince).toLocaleString()}</p>)}</article>)}
    <div className="flex flex-wrap gap-2"><button className={button} disabled={query.isFetching} onClick={() => void query.refetch()}>重新核对</button>{data?.nextAfterSupplierId && <button className={button} disabled={query.isFetching} onClick={() => setAfter(data.nextAfterSupplierId!)}>下一批商家</button>}{afterSupplierId && <button className={button} onClick={() => setAfter(undefined)}>返回首批</button>}</div>
  </section>;
}
