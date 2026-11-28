import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import type { MibanInventoryAudit, MibanInventoryCatalog, MibanInventoryCommandResult, MibanInventoryGrantInput, MibanInventoryPermissions, MibanInventoryRuleInput, MibanInventoryScope, MibanInventoryStockInput } from "@shared/miban-inventory";
import { inventoryDraft, inventoryIntegerInput, InventoryRequestGuard, type InventoryDraft } from "./SupplierInventoryPanelState";
import MibanArchitectureD16StockPanel from "./MibanArchitectureD16StockPanel";
// A structural bridge only until parent attaches the real root namespace. All hooks
// invoke real tRPC procedures; there is no success/empty-data fallback.
type Query<T> = { data?: T; error: unknown; isSuccess: boolean; isFetching: boolean; refetch(): Promise<{ error?: unknown }> };
type Mutation<I> = { mutateAsync(input: I): Promise<MibanInventoryCommandResult>; isPending: boolean };
type Hooks = {
  catalog: { useQuery(input: MibanInventoryScope, options: unknown): Query<MibanInventoryCatalog> };
  permissions: { useQuery(input: MibanInventoryScope, options: unknown): Query<{ actorId: string; supplierId: string; permissions: MibanInventoryPermissions; version: string; canAdminister: boolean }> };
  audits: { useQuery(input: MibanInventoryScope & { beforeId?: string; limit: number }, options: unknown): Query<{ actorId: string; supplierId: string; audits: MibanInventoryAudit[]; nextBeforeId: string | null }> };
  updateStock: { useMutation(options: unknown): Mutation<MibanInventoryStockInput> };
  saveLowStockRule: { useMutation(options: unknown): Mutation<MibanInventoryRuleInput> };
  adminSavePermissions: { useMutation(options: unknown): Mutation<MibanInventoryGrantInput> };
};
const inventory = (trpc as unknown as { mibanInventory: Hooks }).mibanInventory;
const button = "min-h-11 rounded-xl border px-3 py-2 font-semibold disabled:opacity-50";
const field = "min-h-11 w-full min-w-0 rounded-xl border p-2 text-base";
const names = { unknown: "待核对", unconfigured: "阈值未配置", unlimited: "不限量", sold_out: "售罄", low: "低库存", normal: "高于阈值" };
export default function SupplierInventoryPanel(props: { actorId: string; supplierId: string; ready: boolean; readOnly: boolean; admin?: boolean }) {
  // Keyed remount clears drafts, UUIDs, notices, cursors and mutation callbacks
  // synchronously on actor/subject/readiness change, not one render later.
  return <InventoryWorkspace key={`${props.actorId}:${props.supplierId}:${props.ready ? 1 : 0}`} {...props} />;
}
function InventoryWorkspace({ actorId, supplierId, ready, readOnly, admin = false }: { actorId: string; supplierId: string; ready: boolean; readOnly: boolean; admin?: boolean }) {
  const scope: MibanInventoryScope = { storefront: "miban-limited", supplierId };
  const enabled = ready && !!actorId && /^[1-9][0-9]*$/.test(supplierId);
  const options = { enabled, retry: false, staleTime: 0, refetchOnWindowFocus: true };
  const catalog = inventory.catalog.useQuery(scope, options);
  const permissions = inventory.permissions.useQuery(scope, options);
  const [beforeId, setBeforeId] = useState<string | undefined>();
  const audits = inventory.audits.useQuery({ ...scope, beforeId, limit: 30 }, options);
  const stockMutation = inventory.updateStock.useMutation({ retry: false });
  const ruleMutation = inventory.saveLowStockRule.useMutation({ retry: false });
  const grantMutation = inventory.adminSavePermissions.useMutation({ retry: false });
  const [drafts, setDrafts] = useState<Record<string, InventoryDraft>>({});
  const [notice, setNotice] = useState(""); const [error, setError] = useState("");
  const [busy, setBusy] = useState(false); const [grantChecked, setGrantChecked] = useState<boolean | null>(null); const [grantNote, setGrantNote] = useState("");
  const [grantScope, setGrantScope] = useState<"products" | "series" | null>(null);
  const [grantKeys, setGrantKeys] = useState<string[] | null>(null);
  const [grantFutureConfirmed, setGrantFutureConfirmed] = useState(false);
  const guard = useRef(new InventoryRequestGuard()); const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; guard.current.clear(); }; }, []);
  const bound = (data: { actorId: string; supplierId: string } | undefined) => data?.actorId === actorId && data.supplierId === supplierId;
  const permissionReady = enabled && permissions.isSuccess && !permissions.error && !permissions.isFetching && bound(permissions.data);
  const currentGrant = permissions.data?.permissions.canManageInventory === true || permissions.data?.canAdminister === true;
  const catalogReady = enabled && catalog.isSuccess && !catalog.error && !catalog.isFetching && permissionReady && currentGrant && bound(catalog.data);
  const mayWrite = catalogReady && !readOnly && !busy && !stockMutation.isPending && !ruleMutation.isPending && !grantMutation.isPending;
  const skus = enabled && currentGrant && !catalog.error && !permissions.error && bound(catalog.data) && bound(permissions.data) ? catalog.data?.skus ?? [] : [];
  const auditRows = enabled && currentGrant && !audits.error && !permissions.error && bound(audits.data) && bound(permissions.data) ? audits.data?.audits ?? [] : [];
  async function submit(kind: "stock" | "rule" | "grant", raw: Record<string, unknown>) {
    if (readOnly || !permissionReady || busy || (kind !== "grant" && !catalogReady)) return;
    let requestId: string | null;
    try { requestId = guard.current.begin(JSON.stringify({ kind, ...raw })); } catch (e) { setError((e as Error).message); return; }
    if (!requestId) return;
    setBusy(true); setError(""); setNotice("");
    let committed = false;
    try {
      if (kind === "stock") await stockMutation.mutateAsync({ ...raw, requestId } as MibanInventoryStockInput);
      else if (kind === "rule") await ruleMutation.mutateAsync({ ...raw, requestId } as MibanInventoryRuleInput);
      else await grantMutation.mutateAsync({ ...raw, requestId } as MibanInventoryGrantInput);
      committed = true; guard.current.finish(true);
      if (!alive.current) return;
      setNotice("已保存。正在刷新实际库存与审计。");
      const results = await Promise.allSettled([catalog.refetch(), permissions.refetch(), audits.refetch()]);
      if (!alive.current) return;
      const failed = results.some(r => r.status === "rejected" || (r.status === "fulfilled" && r.value.error));
      setNotice(failed ? "已保存，但刷新失败。请手动刷新核对，不要重复调整。" : "已保存并刷新实际数据。输入保留供核对。");
    } catch (e: any) {
      const code = e?.data?.code ?? e?.shape?.data?.code;
      guard.current.finish(false, ["CONFLICT", "BAD_REQUEST", "FORBIDDEN", "UNAUTHORIZED", "PRECONDITION_FAILED"].includes(code));
      if (alive.current) setError(e?.message ?? "操作结果待核对，请保留原输入与请求编号");
    } finally { if (!committed) guard.current.busy = false; if (alive.current) setBusy(false); }
  }
  function change(key: string, base: InventoryDraft, fieldName: keyof InventoryDraft, value: string) { setDrafts(old => ({ ...old, [key]: { ...(old[key] ?? base), [fieldName]: value } })); }
  if (!enabled) return <section aria-label="商家库存"><p role="status">库存身份或工作台未就绪。</p></section>;
  return <section aria-label="商家库存" className="min-w-0 space-y-3 rounded-2xl border bg-white p-3">
    <header className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">授权库存与低库存提醒</h3><button type="button" className={button} disabled={busy || catalog.isFetching} onClick={() => { void catalog.refetch(); void permissions.refetch(); void audits.refetch(); }}>刷新核对（保留输入）</button></header>
    <p className="text-sm">仅维护稳定SKU件数；不改变商品资料或上下架。商家不能自行设-1，实体不限量需平台显式许可。人工数量变更后须重新留存实物盘点；空阈值为未配置，无短信或自动补货。</p>
    {notice && <p role="status" className="break-words text-sm text-green-700">{notice}</p>}
    {!!(error || catalog.error || permissions.error) && <p role="alert" className="break-words text-sm text-red-700">{error || "库存或授权无法读取，当前不可提交。未知不是0。"}</p>}
    {readOnly && <p role="status">当前为只读，不能调整库存或授权。</p>}
    {catalog.isFetching && <p role="status">正在核对库存版本，暂不可保存。</p>}
    {admin && permissionReady && permissions.data?.canAdminister && <div className="space-y-2 rounded-xl border p-3">
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" disabled={readOnly || busy} checked={grantChecked ?? permissions.data.permissions.canManageInventory} onChange={e => setGrantChecked(e.target.checked)} />独立授予商家库存维护（旧资料/上下架权限不自动授予）</label>
      <label className="block text-sm">库存授权范围<select aria-label="库存授权范围" className={field} disabled={readOnly || busy} value={grantScope ?? permissions.data.permissions.scopeMode} onChange={e => { setGrantScope(e.target.value === "series" ? "series" : "products"); setGrantFutureConfirmed(false); }}><option value="products">指定商品（默认不继承未来新增）</option><option value="series">整类商品（须明确确认未来新增）</option></select></label>
      {(grantScope ?? permissions.data.permissions.scopeMode) === "series" ? <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={readOnly || busy} checked={grantFutureConfirmed} onChange={e => setGrantFutureConfirmed(e.target.checked)} />我明确确认库存整类授权继承未来新增商品</label> : Array.from(new Map((catalog.data?.skus ?? []).map(s => [s.productKey, s.productName])).entries()).map(([key, title]) => <label key={key} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={readOnly || busy} checked={(grantKeys ?? permissions.data!.permissions.productKeys).includes(key)} onChange={e => { const keys = grantKeys ?? permissions.data!.permissions.productKeys; setGrantKeys(e.target.checked ? [...keys, key] : keys.filter(k => k !== key)); }} />{title}</label>)}
      <input aria-label="库存授权原因" className={field} value={grantNote} disabled={readOnly || busy} onChange={e => setGrantNote(e.target.value)} placeholder="必填授权或撤权原因" />
      <button type="button" className={button} disabled={readOnly || busy || !grantNote.trim()} onClick={() => void submit("grant", { ...scope, expectedVersion: permissions.data!.version, permissions: { ...permissions.data!.permissions, canManageInventory: grantChecked ?? permissions.data!.permissions.canManageInventory, scopeMode: grantScope ?? permissions.data!.permissions.scopeMode, productKeys: (grantScope ?? permissions.data!.permissions.scopeMode) === "series" ? [] : grantKeys ?? permissions.data!.permissions.productKeys }, confirmFutureProducts: grantFutureConfirmed, note: grantNote })}>保存独立库存授权</button>
    </div>}
    <MibanArchitectureD16StockPanel actorId={actorId} supplierId={supplierId} ready={catalogReady} readOnly={readOnly || busy} />
    <div className="grid min-w-0 gap-3 md:grid-cols-2">
      {skus.map(sku => { const key = `${sku.productKey}:${sku.skuId}`; const base = inventoryDraft(sku); const draft = drafts[key] ?? base; return <article key={key} className="min-w-0 space-y-2 rounded-xl border p-3">
        <h4 className="break-words font-semibold">{sku.productName} · {sku.skuName}</h4>
        <p className="text-sm">实际库存：{sku.stockQty === null ? "待核对" : sku.stockQty === -1 ? "不限量" : `${sku.stockQty}件`} · {names[sku.lowState]} · {sku.isActive ? "运营上架" : "运营下架"}{sku.baseActive ? "" : " / 基础资料停用"}</p>
        <p className="break-all text-xs">库存版本{sku.stockVersion} / 规则版本{sku.ruleVersion}</p>
        <label className="block text-sm">库存件数<input aria-label={`${sku.skuId}库存件数`} className={field} inputMode="numeric" value={draft.stock} disabled={readOnly || busy} onChange={e => change(key, base, "stock", e.target.value)} /></label>
        <label className="block text-sm">低库存阈值（空=未配置）<input aria-label={`${sku.skuId}低库存阈值`} className={field} inputMode="numeric" value={draft.threshold} disabled={readOnly || busy} onChange={e => change(key, base, "threshold", e.target.value)} /></label>
        <input aria-label={`${sku.skuId}变更原因`} className={field} placeholder="必填变更原因" value={draft.note} disabled={readOnly || busy} onChange={e => change(key, base, "note", e.target.value)} />
        <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={!mayWrite || !sku.canManageInventory || !sku.baseActive || !draft.note.trim()} onClick={() => { try { void submit("stock", { ...scope, productKey: sku.productKey, skuId: sku.skuId, stockQty: inventoryIntegerInput(draft.stock), expectedStockQty: sku.stockQty, expectedVersion: sku.stockVersion, note: draft.note }); } catch (e) { setError((e as Error).message); } }}>保存库存</button>
        <button type="button" className={button} disabled={!mayWrite || !sku.canManageInventory || !draft.note.trim()} onClick={() => { try { void submit("rule", { ...scope, productKey: sku.productKey, skuId: sku.skuId, threshold: inventoryIntegerInput(draft.threshold, true), expectedVersion: sku.ruleVersion, note: draft.note }); } catch (e) { setError((e as Error).message); } }}>保存阈值</button></div>
      </article>; })}
    </div>
    {catalogReady && !skus.length && <p role="status">授权范围内没有可维护规格。</p>}
    <h4 className="font-semibold">变更审计（按当时商家归属）</h4>
    {audits.error ? <p role="alert">审计读取失败，未知不是无记录。</p> : auditRows.map(row => <div key={row.id} className="min-w-0 rounded-xl border p-2 text-sm"><p className="break-words">{row.eventType} · {row.productKey ?? "独立授权"} / {row.skuId ?? ""}</p><p className="break-words">{row.note}</p><time dateTime={new Date(row.observedAt).toISOString()}>{new Date(row.observedAt).toLocaleString()}</time></div>)}
    {enabled && !audits.error && audits.data?.nextBeforeId && <button type="button" className={button} disabled={audits.isFetching || busy} onClick={() => setBeforeId(audits.data!.nextBeforeId!)}>较早记录</button>}
  </section>;
}
