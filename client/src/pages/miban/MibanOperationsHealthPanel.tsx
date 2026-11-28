import { useEffect, useRef, useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { MibanArchitectureD42Metrics } from "./miban-architecture-d42-metrics";
import { trpc } from "@/lib/trpc";
import {
  MIBAN_HEALTH_DISCLAIMER, type MibanHealthSection, type MibanHealthNavigation,
  type MibanOperationsHealthInput, type MibanQualificationHealthState,
} from "@shared/miban-operations-health";
import { phase2ButtonClass, phase2CardClass, phase2InputClass, phase2IdentityAllowed, phase2ScopeReady } from "./mibanPhase2State";
import { phase2IsAuthorizationFailure } from "./mibanPhase2Hooks";

export type MibanOperationsHealthPanelProps = {
  ready: boolean; actorId: number | null; supplierId?: number | null; readOnly?: boolean;
  onNavigate?: (link: MibanHealthNavigation) => void;
};
const stateText: Record<MibanQualificationHealthState, string> = {
  valid: "有效", expiring: "临期", expired: "已过期", not_started: "尚未生效", unverified: "未核验",
  unknown: "未知 / 待核对", inactive: "主体停用", not_applicable: "已核验不适用",
};
const time = (value: number | null) => value === null ? "源时间未知" : new Date(value).toLocaleString("zh-CN");
function HealthSection<T>({ title, section, children }: { title: string; section: MibanHealthSection<T>; children: (data: T) => ReactNode }) {
  return <article className={`${phase2CardClass} space-y-3`} aria-label={title}>
    <h3 className="text-sm font-semibold">{title} · {section.state === "known" ? "已读取事实" : section.state === "unknown" ? "未知 / 待核对" : "读取失败"}</h3>
    <p className="break-all text-xs text-gray-500">观察：{time(section.observedAt)} · 来源：{section.source} · {time(section.sourceAt)}</p>
    {section.state === "known" && section.data !== null ? children(section.data) : <p className="text-sm leading-6 text-amber-800">此来源未就绪或无法可靠读取，不显示 0，不代表正常；请核对现有源或授权。</p>}
  </article>;
}
function HealthPage({ page, total, pageSize, busy, onPage, label }: { page: number; total: string; pageSize: number; busy: boolean; onPage: (page: number) => void; label: string }) {
  return <nav className="flex flex-wrap items-center gap-2" aria-label={`${label}分页`}>
    <button type="button" className={phase2ButtonClass} disabled={busy || page <= 1} onClick={() => onPage(page - 1)}>上一页</button>
    <span className="text-xs">第 {page} 页 · 来源总数 {total}</span>
    <button type="button" className={phase2ButtonClass} disabled={busy || page >= 10000 || BigInt(page) * BigInt(pageSize) >= BigInt(total)} onClick={() => onPage(page + 1)}>下一页</button>
  </nav>;
}
function HealthWorkspace({ actorId, onNavigate }: MibanOperationsHealthPanelProps & { actorId: number }) {
  const [windowDraft, setWindowDraft] = useState("30"), [input, setInput] = useState<MibanOperationsHealthInput>({ qualificationWindowDays: 30, notificationPage: 1, qualificationPage: 1, shipmentPage: 1, refundPage: 1, inventoryPage: 1, pageSize: 20 });
  const [invalid, setInvalid] = useState(false), [revoked, setRevoked] = useState(false), [refreshing, setRefreshing] = useState(false);
  const pending = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const query = trpc.mibanOperationsHealth.adminHealth.useQuery(input, {
    enabled: !revoked, retry: false, staleTime: 0, refetchOnMount: "always",
    refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  useEffect(() => { if (phase2IsAuthorizationFailure(query.error)) setRevoked(true); }, [query.error]);
  const denied = revoked || phase2IsAuthorizationFailure(query.error);
  async function refresh() {
    if (pending.current || query.isFetching || denied) return;
    pending.current = true; setRefreshing(true);
    try { await query.refetch(); } finally { pending.current = false; if (alive.current) setRefreshing(false); }
  }
  function applyWindow() {
    if (!/^\d{1,3}$/.test(windowDraft) || Number(windowDraft) > 365) { setInvalid(true); return; }
    setInvalid(false); setInput(before => ({ ...before, qualificationWindowDays: Number(windowDraft), qualificationPage: 1 }));
  }
  const busy = query.isFetching || refreshing;
  const data = !denied && !query.error && !query.isFetching && query.data?.actorId === actorId ? query.data : undefined;
  const navigate = (link: MibanHealthNavigation) => { if (data && !busy && !denied) onNavigate?.(link); };
  function pages(key: "notificationPage" | "qualificationPage" | "shipmentPage" | "refundPage" | "inventoryPage", page: number) { setInput(before => ({ ...before, [key]: page })); }
  return <section className="min-w-0 max-w-full space-y-4" data-health-read-only="true">
    <header className={`${phase2CardClass} space-y-3`}>
      <h2 className="text-base font-semibold">运营健康 · 只读</h2><p className="text-xs leading-6 text-gray-600">{MIBAN_HEALTH_DISCLAIMER}</p>
      <div className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-sm">资质临期窗口（0—365天，非法律期限）<input aria-label="资质临期窗口" type="text" inputMode="numeric" className={phase2InputClass} value={windowDraft} onChange={e => setWindowDraft(e.target.value)} disabled={denied} /></label>
        <button type="button" className={phase2ButtonClass} disabled={busy || denied} onClick={applyWindow}>应用窗口</button>
        <button type="button" className={phase2ButtonClass} disabled={busy || denied} onClick={() => void refresh()}><RefreshCw size={14} />只读刷新</button></div>
      {invalid && <p role="alert" className="text-sm text-red-700">请输入0—365的整数天数，输入已保留。</p>}
    </header>
    {denied ? <p role="alert" className={phase2CardClass}>本人授权失效，已清屏；请重新核验身份，不自动重试。</p> : query.error ? <p role="alert" className={phase2CardClass}>健康读取失败，旧数据已隐藏；不代表正常，查询输入仍保留。</p> : !data ? <p className={phase2CardClass}>等待当前本人权限及真实来源，不显示旧身份数据。</p> : <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
      <MibanArchitectureD42Metrics metrics={data.readMetrics} />
      <HealthSection title="通知事件积压" section={data.notifications}>{d => <>
        <div className="grid grid-cols-2 gap-2 text-sm"><p>待投递 {d.pending}</p><p>失败 {d.failed}</p><p>已到期可处理 {d.due}</p><p>重试耗尽 {d.exhausted}</p></div>
        <p className="text-xs">事件积压 {d.backlog} · 最早 {time(d.oldestBacklogAt)}。按outbox事件计数，不是未读收件箱；站内写入不等于外发或已读。</p>
        {d.items.map((r, i) => <p key={`${r.orderId}:${i}`} className="break-all text-xs">{r.orderId === null ? "非订单资源提醒" : `订单 ${r.orderId}`} · 尝试 {r.attempts} · {r.errorCode} · 下次 {time(r.nextAttemptAt)}</p>)}
        <HealthPage label="通知失败" {...d} busy={busy} onPage={p => pages("notificationPage", p)} />
      </>}</HealthSection>
      <HealthSection title="商家资质" section={data.qualifications}>{d => <>
        <p className="text-xs">UTC自然日，首尾日有效；当前窗口 {d.windowDays} 天。总数为商家数，各状态仅当前页，不修改交易资格。</p>
        {d.items.map(r => <div key={r.supplierId} className="min-w-0 space-y-2 border-t py-2"><p className="break-all text-sm">商家 {r.supplierId} · {stateText[r.state]} · 版本 {r.version ?? "未知"}</p>
          {r.qualifications.map((q, i) => <p key={i} className="break-words text-xs">{q.validFrom}—{q.validUntil} · {stateText[q.state]} · {q.productKeys.length ? q.productKeys.join("、") : "全部商品适用"}</p>)}
          {onNavigate && <button type="button" className={phase2ButtonClass} onClick={() => navigate({ target: "merchant_profile", supplierId: r.supplierId })}>到原商家核验</button>}</div>)}
        <HealthPage label="商家资质" {...d} busy={busy} onPage={p => pages("qualificationPage", p)} />
      </>}</HealthSection>
      <HealthSection title="当前运单缓存" section={data.shipments}>{d => <>
        <p className="text-xs">候选已发货订单总数 {d.total}；本页可信 {d.pageKnown} / 未知或失败 {d.pageUnknown} / 陈旧 {d.pageStale} / 可信异常 {d.pageExceptions}。不是全商城异常总数。</p>
        {d.items.map(r => <div key={r.orderId} className="min-w-0 space-y-2 border-t py-2"><p className="break-all text-sm">订单 {r.orderId} · {r.cache.trackingNoMasked ?? "运单未知"}</p><p className="text-xs">{r.cache.state === "known" ? `${r.cache.carrierStateLabel}${r.cache.stale ? " · 陈旧，仅历史事实" : r.cache.exception ? " · 可信承运商异常" : " · 非异常事实"}` : "缓存未知 / 读取失败，不生成物流异常"} · {time(r.cache.sourceAt)} · {r.cache.source ?? "无可信源"}</p>
          {!r.ownershipTrusted && <p className="text-xs text-amber-800">商家归属待核对，不猜归属。</p>}
          {onNavigate && <button type="button" className={phase2ButtonClass} onClick={() => navigate({ target: "admin_order", orderId: r.orderId })}>到原订单核对</button>}</div>)}
        <HealthPage label="当前运单" {...d} busy={busy} onPage={p => pages("shipmentPage", p)} />
      </>}</HealthSection>
      <HealthSection title="物流服务观察" section={data.logisticsService}>{d => <>
        <p className="text-sm">查询配置 {d.queryConfigured ? "已配置" : "未配置"} · 余额未知</p><p className="text-xs">配置不是可用性证明，不进行provider试查或订阅，不推断生产调度运行。</p>
        {d.recent.map((r, i) => <p key={i} className="break-all text-xs">{r.at} · {r.operation} · {r.code} · {r.message} · {r.trackingNoMasked}</p>)}
        {onNavigate && <button type="button" className={phase2ButtonClass} onClick={() => navigate({ target: "logistics_setup" })}>到原物流配置</button>}
      </>}</HealthSection>
      <HealthSection title="退款待核对投影" section={data.refundReview}>{d => <>
        <p className="text-sm">待核对投影 {d.total}</p><p className="text-xs">现有持久待办，可能等待原有限reconcile；不是实际账本核验、余额或退款终局，缺证据必须核对，不自动重退或追回。</p>
        {d.items.map((r, i) => <p key={`${r.orderId}:${i}`} className="break-all text-xs">订单 {r.orderId} · {time(r.sourceAt)}</p>)}
        <HealthPage label="退款核对" {...d} busy={busy} onPage={p => pages("refundPage", p)} />
        {onNavigate && <button type="button" className={phase2ButtonClass} onClick={() => navigate({ target: "operations_refund_review" })}>到原退款核对待办</button>}
      </>}</HealthSection>
      <HealthSection title="新增售后只读源" section={data.aftersaleReview}>{d => <p className="text-sm">已接可信只读源 {d.total}</p>}</HealthSection>
      <HealthSection title="库存只读源" section={data.inventory}>{d => <>
        <p className="text-sm">真实库存异常 / 低库存规则命中 {d.total}</p>
        <p className="text-xs">只读SKU唯一数量源；未配置阈值或不限量不是低库存，不生成虚构订单导航。</p>
        {d.items.map((r, i) => <div key={`${r.supplierId}:${r.productKey}:${r.skuId}:${i}`} className="min-w-0 space-y-1 border-t py-2">
          <p className="break-all text-sm">商家 {r.supplierId} · 商品 {r.productKey} · SKU {r.skuId}</p>
          <p className="text-xs">{r.state === "sold_out" ? "售罄" : r.state === "low" ? "低库存" : "未知 / 待核对"} · 数量 {r.stockQty === null ? "未知" : r.stockQty === -1 ? "不限量" : r.stockQty} · 阈值 {r.threshold === null ? "未配置" : r.threshold} · {time(r.sourceAt)}</p>
        </div>)}
        <HealthPage label="库存健康" {...d} busy={busy} onPage={p => pages("inventoryPage", p)} />
      </>}</HealthSection>
    </div>}
  </section>;
}
export function MibanOperationsHealthPanel(props: MibanOperationsHealthPanelProps) {
  const scope = { mode: "platform" as const, ready: props.ready, actorId: props.actorId };
  const valid = phase2ScopeReady(scope) && props.supplierId == null && props.readOnly !== false;
  const identity = trpc.auth.me.useQuery(undefined, { enabled: valid, retry: false, staleTime: 15000, refetchOnMount: false, refetchOnWindowFocus: true });
  if (!valid || !phase2IdentityAllowed(scope, identity)) return <p className={phase2CardClass}>请核验当前本人平台管理员身份；只读健康未展示旧数据。</p>;
  return <HealthWorkspace key={`health:${props.actorId}`} {...props} actorId={props.actorId!} />;
}
export default MibanOperationsHealthPanel;
