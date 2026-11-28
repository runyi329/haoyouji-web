import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { D16Catalog, D16CommandResult, D16CountInput, D16PermitInput, D16Readiness } from "@shared/miban-architecture-d16-stock-readiness";
import { InventoryRequestGuard } from "./SupplierInventoryPanelState";
type Query = { data?: D16Catalog; error: unknown; isSuccess: boolean; isFetching: boolean; refetch(): Promise<{ error?: unknown }> };
type Mutation<T> = { mutateAsync(input: T): Promise<D16CommandResult>; isPending: boolean };
type Hooks = { catalog: { useQuery(input: { storefront: "miban-limited"; supplierId: string }, options: unknown): Query }; recordCount: { useMutation(options: unknown): Mutation<D16CountInput> }; platformPermitUnlimited: { useMutation(options: unknown): Mutation<D16PermitInput> } };
const api = (trpc as unknown as { mibanD16: Hooks }).mibanD16;
const field = "min-h-11 w-full min-w-0 rounded-xl border p-2 text-base";
const button = "min-h-11 rounded-xl border px-3 py-2 font-semibold disabled:opacity-50";
type Draft = { countTime: string; qty: string; evidence: string; ref: string; channel: "exclusive" | "non_overlapping_quota"; explanation: string; note: string; physical: boolean };
export default function MibanArchitectureD16StockPanel(props: { actorId: string; supplierId: string; ready: boolean; readOnly: boolean }) { return <Workspace key={`${props.actorId}:${props.supplierId}:${props.ready}`} {...props} />; }
function Workspace({ actorId, supplierId, ready, readOnly }: { actorId: string; supplierId: string; ready: boolean; readOnly: boolean }) {
  const enabled = ready && !!actorId && /^[1-9][0-9]*$/.test(supplierId);
  const catalog = api.catalog.useQuery({ storefront: "miban-limited", supplierId }, { enabled, retry: false, staleTime: 0 });
  const count = api.recordCount.useMutation({ retry: false }); const permit = api.platformPermitUnlimited.useMutation({ retry: false });
  const [drafts, setDrafts] = useState<Record<string, Draft>>({}); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const request = useRef(new InventoryRequestGuard()); const alive = useRef(true); const running = useRef(false);
  const pending = useRef<{ kind: "count" | "permit"; input: D16CountInput | D16PermitInput } | null>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; request.current.clear(); pending.current = null; }; }, []);
  const bound = catalog.data?.actorId === actorId && catalog.data.supplierId === supplierId;
  const current = enabled && bound && catalog.isSuccess && !catalog.error && !catalog.isFetching;
  const writable = current && !readOnly && !busy && !count.isPending && !permit.isPending;
  function draft(sku: D16Readiness): Draft { return drafts[`${sku.productKey}:${sku.skuId}`] ?? { countTime: "", qty: "", evidence: "", ref: "", channel: "exclusive", explanation: "", note: "", physical: false }; }
  function change(sku: D16Readiness, patch: Partial<Draft>) { if (pending.current) return; setDrafts(old => ({ ...old, [`${sku.productKey}:${sku.skuId}`]: { ...draft(sku), ...patch } })); }
  async function submit(kind: "count" | "permit", raw: Omit<D16CountInput, "requestId"> | Omit<D16PermitInput, "requestId">) {
    if (!writable) return;
    let id: string | null;
    try { id = request.current.begin(JSON.stringify({ kind, raw })); } catch (e) { setNotice((e as Error).message); return; }
    if (!id) return;
    pending.current = { kind, input: { ...raw, requestId: id } as D16CountInput | D16PermitInput };
    await executePending();
  }
  async function executePending() {
    const saved = pending.current; if (!saved || running.current || busy || !current || readOnly) return;
    running.current = true; setBusy(true); setNotice("");
    try {
      if (saved.kind === "count") await count.mutateAsync(saved.input as D16CountInput); else await permit.mutateAsync(saved.input as D16PermitInput);
      request.current.finish(true); pending.current = null;
      if (!alive.current) return; setNotice("已留存真实盘点/许可记录。没有自动上架；不限量也不代表无限实物。");
      try { const refreshed = await catalog.refetch(); if (alive.current && refreshed.error) setNotice("已保存但刷新失败，请核对原回执，不要重复提交。"); } catch { if (alive.current) setNotice("已保存但刷新失败，请核对原回执，不要重复提交。"); }
    } catch (e: any) {
      const code = e?.data?.code ?? e?.shape?.data?.code;
      const known = ["CONFLICT", "BAD_REQUEST", "FORBIDDEN", "UNAUTHORIZED", "PRECONDITION_FAILED"].includes(code);
      request.current.finish(false, known); if (known) pending.current = null;
      if (alive.current) setNotice(e?.message ?? "结果待核对，保留原号原输入，不换号提交。");
    } finally { running.current = false; if (alive.current) setBusy(false); }
  }
  const frozen = readOnly || busy || pending.current !== null;
  return <section aria-label="上线库存确认" className="min-w-0 space-y-3 rounded-2xl border bg-white p-3">
    <header className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">上线盘点与不限量许可</h3><button type="button" className={button} disabled={!enabled || busy} onClick={() => void catalog.refetch()}>刷新核对</button></header>
    <p className="text-sm">生产实物未经盘点均为待核对。商家只能登记有限可卖件数，不能自行设-1。多渠道须留存互不重叠额度说明；本系统不双向同步其他渠道。</p>
    {!enabled && <p role="status">当前本人身份或商家范围未就绪。</p>}
    {!!catalog.error && <p role="alert">盘点/许可读取失败，未知不是已确认，当前不可提交。</p>}
    {notice && <p role="status" className="break-words">{notice}</p>}
    {pending.current && <div><p className="break-all text-sm">待核对原请求：{pending.current.input.requestId}</p><button type="button" className={button} disabled={!writable} onClick={() => void executePending()}>按原号原输入核对重放</button></div>}
    {enabled && bound && !catalog.error && catalog.data?.skus.map(sku => {
      const d = draft(sku); const identity = { storefront: "miban-limited" as const, supplierId, productKey: sku.productKey, skuId: sku.skuId, expectedEvidenceVersion: sku.evidenceVersion, note: d.note };
      return <article key={`${sku.productKey}:${sku.skuId}`} className="min-w-0 space-y-2 rounded-xl border p-3">
        <h4 className="font-semibold">{sku.productName} · {sku.skuName}</h4><p className="text-sm">{sku.status === "pending_check" ? "待核对" : sku.status === "ready_unlimited" ? "平台已许可不限量" : "已记录有限库存盘点"}：{sku.reason}</p>
        <p className="text-sm">当前件数 {sku.stockQty === null ? "未知" : sku.stockQty === -1 ? "不限量声明" : sku.stockQty} / 证据版本 {sku.evidenceVersion}</p>
        {sku.count && <p className="break-words text-sm">盘点 {new Date(sku.count.countedAtMs).toLocaleString()} · 可卖 {sku.count.sellableQty}件 · 责任人#{sku.count.responsibleId} · 证据 {sku.count.evidenceVersion} / {sku.count.evidenceRef}<br />{sku.count.channelExplanation}</p>}
        {sku.permit && <p className="break-words text-sm">平台许可：{sku.permit.permitted ? "有效" : "已撤销"} · 责任人#{sku.permit.responsibleId} · {sku.permit.evidenceVersion} / {sku.permit.evidenceRef}</p>}
        <label className="block text-sm">实际盘点时间<input aria-label={`${sku.skuId}盘点时间`} className={field} type="datetime-local" value={d.countTime} disabled={frozen} onChange={e => change(sku, { countTime: e.target.value })} /></label>
        <label className="block text-sm">独立渠道可卖件数<input aria-label={`${sku.skuId}可卖件数`} className={field} inputMode="numeric" value={d.qty} disabled={frozen} onChange={e => change(sku, { qty: e.target.value })} /></label>
        <input aria-label={`${sku.skuId}证据版本`} className={field} placeholder="真实证据版本（必填）" value={d.evidence} disabled={frozen} onChange={e => change(sku, { evidence: e.target.value })} />
        <input aria-label={`${sku.skuId}证据引用`} className={field} placeholder="真实盘点/批准证据引用（必填）" value={d.ref} disabled={frozen} onChange={e => change(sku, { ref: e.target.value })} />
        <label className="block text-sm">渠道额度模式<select className={field} value={d.channel} disabled={frozen} onChange={e => change(sku, { channel: e.target.value as Draft["channel"] })}><option value="exclusive">米伴独占额度</option><option value="non_overlapping_quota">多渠道互不重叠额度</option></select></label>
        <textarea aria-label={`${sku.skuId}渠道说明`} className={field} placeholder="说明独占或互不重叠额度的依据，不代表双向同步" value={d.explanation} disabled={frozen} onChange={e => change(sku, { explanation: e.target.value })} />
        <input aria-label={`${sku.skuId}记录原因`} className={field} placeholder="记录/许可/撤销原因" value={d.note} disabled={frozen} onChange={e => change(sku, { note: e.target.value })} />
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={d.physical} disabled={frozen} onChange={e => change(sku, { physical: e.target.checked })} />本人已核对实际实物及独立可卖额度</label>
        <button type="button" className={button} disabled={!writable || frozen || !d.physical || !d.countTime || !/^(0|[1-9][0-9]{0,6})$/.test(d.qty) || !d.evidence.trim() || !d.ref.trim() || !d.explanation.trim() || !d.note.trim() || sku.stockQty === null} onClick={() => void submit("count", { ...identity, countedAtMs: new Date(d.countTime).getTime(), sellableQty: Number(d.qty), expectedStockQty: sku.stockQty!, expectedStockVersion: sku.stockVersion, evidenceVersion: d.evidence, evidenceRef: d.ref, channelMode: d.channel, channelExplanation: d.explanation, confirmedPhysicalCount: true })}>记录有限可卖数（不自动上架）</button>
        {catalog.data?.canPermitUnlimited && <div className="flex flex-wrap gap-2">{[true, false].map(permitted => <button key={String(permitted)} type="button" className={button} disabled={!writable || frozen || !d.evidence.trim() || !d.ref.trim() || !d.note.trim()} onClick={() => void submit("permit", { ...identity, permitted, evidenceVersion: d.evidence, evidenceRef: d.ref })}>{permitted ? "平台显式许可不限量" : "撤销不限量许可"}</button>)}<p className="text-sm">许可只存批准证据，平台另用受控库存入口设-1；撤销时已不限量的规格同步下架。</p></div>}
      </article>;
    })}
  </section>;
}
