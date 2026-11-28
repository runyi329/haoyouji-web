import { useRef, useState } from "react";
import { AlertCircle, Check, History } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { PRODUCT_BASIC_INFORMATION_LABELS, type ProductBasicsAdminRecord } from "@shared/miban-product-basics";
import { D15_CRITICAL_KEYS, type D15Change } from "@shared/miban-architecture-d15";

/** Embedded in the existing editor; no public route, image viewer or alternate transport. */
export default function MibanArchitectureD15Review({ record, onPublished }: { record: ProductBasicsAdminRecord; onPublished?: () => void }) {
  const [actions, setActions] = useState<Partial<Record<(typeof D15_CRITICAL_KEYS)[number], "keep" | "set" | "remove">>>({});
  const [values, setValues] = useState({ ...record.information });
  const [note, setNote] = useState(""); const [error, setError] = useState(""); const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [lastRequestId, setLastRequestId] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const requests = useRef(new Map<string, string>());
  const lock = useRef(false);
  const input = { storefront: "miban-limited" as const, productKey: record.productKey };
  const history = trpc.productBasicsD15.history.useQuery(input, { retry: false });
  const submit = trpc.productBasicsD15.submit.useMutation({ retry: false });
  const review = trpc.productBasicsD15.review.useMutation({ retry: false });
  const checkSku = trpc.productBasicsD15.checkSku.useMutation({ retry: false });
  const directSave = trpc.productBasics.save.useMutation({ retry: false });
  const utils = trpc.useUtils();
  const busy = submit.isPending || review.isPending || checkSku.isPending || directSave.isPending;
  function uuid(payload: unknown, d15 = true) { const fingerprint = JSON.stringify(payload); if (!requests.current.has(fingerprint)) requests.current.set(fingerprint, crypto.randomUUID()); const requestId = requests.current.get(fingerprint)!; if (d15) setLastRequestId(requestId); return requestId; }
  async function run(work: () => Promise<unknown>, published = false) {
    if (lock.current || busy || uncertain) return; lock.current = true; setError(""); setMessage("");
    try { await work(); setMessage(published ? "核对完成，当前目录按新版本读取；请刷新编辑器后继续编辑。" : "已保存审核记录，待审不覆盖当前成交版本。"); await Promise.allSettled([history.refetch(), utils.productBasics.catalog.invalidate(), utils.productBasics.managementCatalog.invalidate(), utils.productBasics.adminCatalog.invalidate(), utils.limitedProduct.publicAvailability.invalidate()]); if (published) onPublished?.(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "操作结果待核对，请保留原编号，不要重复换号提交"); const code = (cause as { data?: { code?: string } })?.data?.code; if (!code || code === "INTERNAL_SERVER_ERROR") setUncertain(true); }
    finally { lock.current = false; }
  }
  async function readRequest() {
    try { const result = await utils.productBasicsD15.requestStatus.fetch({ ...input, requestId: lastRequestId }); setMessage(result.status === "confirmed" ? "原编号已有确认回执，请刷新当前资料与历史，不要再发新请求。" : "原编号结果仍未知，不自动重投或新建编号，请平台只读核对。"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "只读核对失败，保持阻断重复操作"); }
  }
  function propose() {
    const changes: D15Change[] = [];
    for (const key of D15_CRITICAL_KEYS) {
      if (actions[key] === "set") changes.push({ key, operation: "set", value: values[key]?.trim() ?? "" });
      if (actions[key] === "remove") changes.push({ key, operation: "remove" });
    }
    const payload = { ...input, expectedVersion: record.version, changes, note };
    void run(() => submit.mutateAsync({ ...payload, requestId: uuid(payload) }));
  }
  return <section aria-label="关键资料差异审核" className="min-w-0 space-y-3 rounded-2xl border border-orange-100 bg-white p-3">
    <h3 className="flex items-center gap-2 text-[14px] font-bold text-gray-800"><History className="h-4 w-4" />关键资料差异与历史</h3>
    <p className="text-[12px] leading-5 text-gray-600">名称、文案和价格继续直接编辑。产地、执行标准、储存、保质期、生产商改版由另一位平台审核人确认。留空或选择保持不会删除；删除错误资料必须显式选择“删除”，且待审核。海报内容与素材不改。</p>
    {error && <p role="alert" className="break-words text-[12px] text-red-700">{error}</p>}
    {message && <p role="status" className="text-[12px] text-orange-700">{message}</p>}
    {lastRequestId && <div className="space-y-1"><p className="break-all text-[11px] text-gray-500">原请求编号：{lastRequestId}</p><button type="button" disabled={busy} onClick={() => void readRequest()} className="min-h-11 w-full rounded-xl border px-2 text-[12px] text-gray-700">按原编号只读核对（不重投）</button></div>}
    <fieldset disabled={busy || uncertain} className="space-y-3">
      {D15_CRITICAL_KEYS.map(key => <div key={key} className="space-y-1">
        <label className="block text-[12px] text-gray-700">{PRODUCT_BASIC_INFORMATION_LABELS[key]} · 当前：{record.information[key] ?? "待完善"}
          <select aria-label={`${PRODUCT_BASIC_INFORMATION_LABELS[key]}变更方式`} value={actions[key] ?? "keep"} onChange={event => setActions(current => ({ ...current, [key]: event.target.value as "keep" | "set" | "remove" }))} className="mt-1 min-h-11 w-full rounded-xl border border-gray-200 bg-white px-2 text-[16px]">
            <option value="keep">保持当前资料（留空不改）</option><option value="set">提交更正值</option><option value="remove">明确删除错误资料</option>
          </select>
        </label>
        {actions[key] === "set" && <input aria-label={`${PRODUCT_BASIC_INFORMATION_LABELS[key]}更正值`} value={values[key] ?? ""} maxLength={500} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} className="min-h-11 w-full rounded-xl border px-2 text-[16px]" />}
        {actions[key] === "remove" && <p className="text-[12px] text-red-600">审核通过后删除，不回退到模板中的错误旧值。</p>}
      </div>)}
      <label className="block text-[12px] text-gray-700">申请 / 审核 / 核对说明（必填）<textarea aria-label="D15核对说明" value={note} maxLength={500} onChange={event => setNote(event.target.value)} className="mt-1 min-h-20 w-full rounded-xl border px-2 py-2 text-[16px]" /></label>
      <button type="button" onClick={propose} disabled={!note.trim() || !Object.values(actions).some(v => v !== "keep")} className="min-h-11 w-full rounded-xl bg-orange-50 text-[13px] font-semibold text-orange-700 disabled:opacity-50">提交关键资料差异（当前版本不变）</button>
      <button type="button" disabled={!record.information.dispatchLocation} onClick={() => { const payload = { ...input, version: record.version, patch: { removeInformation: ["dispatchLocation" as const] } }; void run(() => directSave.mutateAsync({ ...payload, requestId: uuid(payload, false) }), true); }} className="min-h-11 w-full rounded-xl border border-red-100 px-2 text-[12px] text-red-700 disabled:opacity-50">明确删除错误发货地（普通资料，立即生效）</button>
    </fieldset>
    {history.isPending && <p role="status" className="text-[12px] text-gray-500">读取审核记录…</p>}
    {history.error && <p role="alert" className="flex gap-1 break-words text-[12px] text-red-700"><AlertCircle className="h-4 w-4 shrink-0" />{history.error.message}（未初始化时不会在读取中建表）</p>}
    {history.data?.proposals.length === 0 && <p className="text-[12px] text-gray-500">暂无关键资料审核记录。</p>}
    {history.data?.proposals.map(p => <article key={p.id} className="min-w-0 rounded-xl bg-gray-50 p-3 text-[12px] leading-5">
      <p className="font-semibold">{p.status === "pending" ? "待审核" : p.status === "approved" ? "已发布" : "已驳回"} · 基于 v{p.expectedVersion}{p.publishedVersion !== null && ` → v${p.publishedVersion}`}</p>
      <p>{new Date(p.createdAtMs).toLocaleString()} · 申请人 {p.proposerId}</p>
      {p.changes.map(c => <p key={c.key}>{PRODUCT_BASIC_INFORMATION_LABELS[c.key]}：{p.before[c.key] ?? "待完善"} → {c.operation === "remove" ? "明确删除（待完善）" : c.value}</p>)}
      <p className="break-words">申请：{p.note}{p.reviewNote && `；审核：${p.reviewNote}`}</p>
      {p.status === "pending" && history.data?.canReview && p.proposerId !== history.data.actorId && <div className="mt-2 flex gap-2">{(["approve", "reject"] as const).map(decision => <button key={decision} type="button" disabled={busy || !note.trim()} onClick={() => { const payload = { ...input, proposalId: p.id, decision, note }; void run(() => review.mutateAsync({ ...payload, requestId: uuid(payload) }), decision === "approve"); }} className="min-h-11 flex-1 rounded-xl border border-orange-200 bg-white font-semibold text-orange-700 disabled:opacity-50">{decision === "approve" ? "确认差异并发布" : "驳回保留当前版"}</button>)}</div>}
    </article>)}
    {history.data?.canReview && history.data.pendingSkus.length > 0 && <div className="space-y-2 border-t pt-3">
      <p className="text-[12px] leading-5 text-gray-600">新增SKU必须人工核对实际包装、净含量、组成、继承素材与可卖库存。这里登记核对，不变更图片、不调库存、不自动上架。不限量不在本核对路径放行。</p>
      <label className="flex min-h-11 gap-2 text-[12px]"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />已人工核对上述实物、素材和库存证据</label>
      {history.data.pendingSkus.map(s => <button key={s.skuId} type="button" disabled={busy || !confirmed || !note.trim() || s.stockQty === null || s.stockQty < 0 || s.stockVersion === null} onClick={() => { const payload = { ...input, skuId: s.skuId, expectedVersion: s.currentVersion, expectedStockQty: s.stockQty!, expectedStockVersion: s.stockVersion!, materialsChecked: true as const, inventoryChecked: true as const, note }; void run(() => checkSku.mutateAsync({ ...payload, requestId: uuid(payload) }), true); }} className="flex min-h-11 w-full items-center justify-center gap-1 break-all rounded-xl border border-orange-200 px-2 text-[12px] text-orange-700 disabled:opacity-50"><Check className="h-4 w-4 shrink-0" />登记 {s.skuId} 核对 · 库存 {s.stockQty ?? "待配置"} · v{s.stockVersion ?? "未知"}</button>)}
    </div>}
    {history.data?.skuChecks.map(s => <p key={s.skuId} className="break-all text-[11px] leading-5 text-gray-500">SKU {s.skuId} · 核对人 {s.reviewerId} · {new Date(s.reviewedAtMs).toLocaleString()} · 库存快照 {s.stockQty} / v{s.stockVersion} · {s.note}</p>)}
  </section>;
}
