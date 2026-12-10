import { useRef, useState, type InputHTMLAttributes } from "react";
import { MibanArchitectureD19PhysicalQuotaFields } from "./MibanArchitectureD19PhysicalQuotaFields";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, Edit3, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import D30PromiseFields from "./miban-architecture-d30-PromiseFields";
import {
  MIBAN_PRODUCT_BASICS_STOREFRONT,
  MIBAN_SHIPPING_COLLECT_NOTICE,
  MIBAN_SHIPPING_PROVINCES,
  PRODUCT_BASIC_INFORMATION_KEYS,
  PRODUCT_BASIC_INFORMATION_LABELS,
  formatMibanProductShipping,
  productBasicsSkuSchema,
  type ProductBasicsAdminRecord,
  type ProductBasicsSaveInput,
} from "@shared/miban-product-basics";
import {
  buildProductBasicsSaveInput,
  copyProductBasicsSku,
  createProductBasicsDraft,
  productBasicsSaveErrorCode,
  type ProductBasicsSkuDraft,
} from "./productBasicsEditorState";

import MibanArchitectureD15Review from "./MibanArchitectureD15Review";
import { D15_CRITICAL_KEYS } from "@shared/miban-architecture-d15";

const inputClass = "mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[16px] text-gray-800 outline-none focus:border-orange-400 disabled:opacity-50";
const sectionClass = "min-w-0 rounded-2xl border border-gray-100 bg-white p-3";
const catalogInput = { storefront: MIBAN_PRODUCT_BASICS_STOREFRONT };
function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="block min-w-0 text-[12px] font-medium text-gray-600">{label}<input {...props} className={inputClass} /></label>;
}
function Notice({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <div role={error ? "alert" : "status"} className={`flex min-w-0 items-start gap-2 rounded-xl p-3 text-[12px] leading-5 ${error ? "bg-red-50 text-red-700" : "bg-orange-50 text-orange-700"}`}><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><div className="min-w-0 break-words">{children}</div></div>;
}

/** The real typed root tRPC router; no untyped proxy, demo data or alternate transport. */
export default function ProductBasicsEditor({ record, onClose, onSaved, loadLatest }: { record: ProductBasicsAdminRecord; onClose: () => void; onSaved?: () => void; loadLatest?: () => Promise<ProductBasicsAdminRecord> }) {
  const [draft, setDraft] = useState(() => createProductBasicsDraft(record));
  const [version, setVersion] = useState(record.version);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [readingLatest, setReadingLatest] = useState(false);
  const [closing, setClosing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [copySource, setCopySource] = useState(record.skus[0]?.id ?? "");
  const submitGuard = useRef(false);
  const request = useRef<{ fingerprint: string; input: ProductBasicsSaveInput } | null>(null);
  const initialDraft = useRef(JSON.stringify(draft));
  const utils = trpc.useUtils();
  const saveMutation = trpc.productBasics.save.useMutation({ retry: false });
  const busy = saveMutation.isPending || finishing || readingLatest;
  const dirty = JSON.stringify(draft) !== initialDraft.current;
  const newSkus = draft.skus.filter(sku => !record.skus.some(existing => existing.id === sku.id));
  const wangkaProduct = record.baseProduct.brand === "旺咔";
  const wangkaCommission = trpc.commerce.productCommission.useQuery(
    { productKey: record.productKey },
    { enabled: wangkaProduct, retry: 1 }
  );
  const shippingValidation = (() => {
    try { return formatMibanProductShipping(draft.shipping, record.baseProduct); }
    catch { return "请选择至少一个省级地区，再保存配送范围。"; }
  })();
  function askClose() {
    if (submitGuard.current || busy) return;
    if (dirty && !saved) setClosing(true); else onClose();
  }
  function updateSku(id: string, patch: Partial<ProductBasicsSkuDraft>) {
    setDraft(current => ({ ...current, skus: current.skus.map(sku => sku.id === id ? { ...sku, ...patch } : sku) }));
    if (!conflict) setError("");
  }
  async function submit() {
    if (submitGuard.current || busy || conflict || saved) return;
    setClosing(false);
    setError("");
    let input: ProductBasicsSaveInput;
    try {
      const fingerprint = JSON.stringify({ version, draft });
      if (request.current?.fingerprint === fingerprint) input = request.current.input;
      else {
        input = buildProductBasicsSaveInput({ productKey: record.productKey, version }, draft, crypto.randomUUID());
        request.current = { fingerprint, input };
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "请核对填写内容");
      return;
    }
    submitGuard.current = true;
    try {
      await saveMutation.mutateAsync(input);
      setSaved(true);
      setFinishing(true);
      // Invalidate both resolved read models and the pre-existing inventory/benefits read models.
      // Refetch failures after a committed save must not invite a second save of stale input.
      const results = await Promise.allSettled([
        utils.productBasics.catalog.invalidate(),
        utils.productBasics.adminCatalog.invalidate(),
        utils.limitedProduct.adminCatalog.invalidate(),
        utils.limitedProduct.publicAvailability.invalidate(),
        utils.benefits.catalog.invalidate(),
      ]);
      toast.success(newSkus.length ? "基础信息已保存；新套餐需设置库存并上架后才可购买" : "商品基础信息已保存");
      if (results.some(result => result.status === "rejected")) toast.warning("资料已保存，部分目录刷新失败，请手动刷新管理页");
      onSaved?.();
      onClose();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "保存失败，请稍后重试";
      const errorCode = productBasicsSaveErrorCode(cause);
      const isConflict = errorCode === "CONFLICT";
      setConflict(isConflict);
      setError(isConflict ? "资料已被其他人员更新，未覆盖对方版本。您的输入仍完整保留，请读取最新版本后核对再保存。" : message);
      if (errorCode === "FORBIDDEN") await Promise.allSettled([utils.productBasics.managementCatalog.invalidate()]);
    } finally {
      submitGuard.current = false;
      setFinishing(false);
    }
  }
  async function readLatestVersion() {
    if (submitGuard.current || busy) return;
    setReadingLatest(true);
    try {
      const latest = loadLatest ? await loadLatest() : (await utils.productBasics.adminCatalog.fetch(catalogInput)).products.find(item => item.productKey === record.productKey);
      if (!latest) throw new Error("最新目录未找到此商品，请关闭后重试");
      setVersion(latest.version);
      // Preserve all local edits/UUIDs and append concurrently added SKUs instead of deleting them.
      const latestDraft = createProductBasicsDraft(latest);
      setDraft(current => ({ ...current, skus: [...current.skus, ...latestDraft.skus.filter(sku => !current.skus.some(local => local.id === sku.id))] }));
      request.current = null;
      setConflict(false);
      setError(`已读取版本 v${latest.version}（最新商品名：${latest.name}）。保留了您的全部输入；再次保存会以当前表单覆盖同名基础字段，请核对后保存。`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "读取最新版本失败，您的输入未丢失");
    } finally { setReadingLatest(false); }
  }
  function addPackage() {
    if (busy || draft.skus.length >= 100) return;
    const source = draft.skus.find(sku => sku.id === copySource);
    if (!source) { setError("请先选择本商品现有规格作为素材来源"); return; }
    const copied = copyProductBasicsSku(source, crypto.randomUUID());
    setDraft(current => ({ ...current, skus: [...current.skus, copied] }));
    if (!conflict) setError("");
  }

  return <Dialog.Root open onOpenChange={open => { if (!open) askClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/40" />
      <Dialog.Content className="fixed inset-y-0 left-1/2 z-[81] flex h-[100dvh] w-full max-w-[480px] -translate-x-1/2 flex-col overflow-hidden bg-[#f8f8f8] outline-none" onEscapeKeyDown={event => { event.preventDefault(); askClose(); }} onPointerDownOutside={event => { event.preventDefault(); askClose(); }}>
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-100 bg-white px-4 py-3">
          <div className="min-w-0">
            <Dialog.Title className="flex items-center gap-1.5 text-[15px] font-bold text-gray-900"><Edit3 className="h-4 w-4 text-orange-500" />编辑基础信息</Dialog.Title>
            <Dialog.Description className="mt-1 break-words text-[11px] leading-4 text-gray-500">{record.baseProduct.brand} · {record.baseProduct.category} · v{version}<br />{record.name}</Dialog.Description>
          </div>
          <button type="button" aria-label="关闭基础信息编辑" disabled={busy} onClick={askClose} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-400 disabled:opacity-50"><X className="h-4 w-4" /></button>
        </header>
        <form id="product-basics-form" onSubmit={event => { event.preventDefault(); void submit(); }} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6 pt-3">
          <fieldset disabled={busy || saved} className="min-w-0 space-y-3">
            <Notice>只修改名称、基础资料、套餐与配送规则。海报所有内容、商品图片、颜色和原前端风格不改；不能新增商品或编辑品牌、分类。</Notice>
            {error && <Notice error>{error}{conflict && <button type="button" disabled={busy} onClick={() => void readLatestVersion()} className="mt-2 min-h-11 w-full rounded-lg border border-red-200 bg-white px-2 font-semibold disabled:opacity-50">读取最新版本，保留我的输入</button>}</Notice>}
            <section className={sectionClass}>
              <h3 className="mb-3 text-[14px] font-bold text-gray-800">商品名称与底部基础资料</h3>
              <Field label="产品名称" value={draft.name} maxLength={100} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} />
              <p className="my-3 text-[11px] leading-5 text-gray-400">以下为底部固定基础信息，不是海报正文。未设置或留空均保留原说明，不会清除已有资料。</p>
              <div className="space-y-3">{PRODUCT_BASIC_INFORMATION_KEYS.map(key => <Field key={key} label={PRODUCT_BASIC_INFORMATION_LABELS[key]} disabled={(D15_CRITICAL_KEYS as readonly string[]).includes(key)} value={draft.information[key] ?? ""} maxLength={500} placeholder="未设置，沿用原说明" onChange={event => setDraft(current => ({ ...current, information: { ...current.information, [key]: event.target.value } }))} />)}</div>
            </section>
            <MibanArchitectureD15Review record={record} onPublished={() => { onSaved?.(); onClose(); }} />
            <section className={sectionClass}>
              <h3 className="text-[14px] font-bold text-gray-800">规格 / 型号 / 套餐与价格</h3>
              <p className="mt-2 text-[11px] leading-5 text-gray-500">若实际包装、内容量或组合发生变化，必须新增套餐并由另一位平台人员人工核对素材和可卖库存，禁止旧SKU改写，避免只改旧套餐名字造成误解。已有 SKU 保留稳定身份，只可停用，不物理删除。历史订单不改。</p>
              {wangkaProduct && <Notice>旺咔商品的售价会同步写回旺咔商品主表，米伴和代理店都按新价计算；参考价仅米伴展示。新增规格、调整库存请在旺咔后台操作。{wangkaCommission.data ? <> 当前分销比例 <strong>{((wangkaCommission.data.effectiveCommissionRateBps || 0) / 100).toFixed(2).replace(/\.?0+$/, "")}%</strong>（{wangkaCommission.data.isDefault ? "全局默认" : "旺咔单独设置"}），由旺咔设置，米伴不在此改佣金。</> : null}</Notice>}
              <div className="mt-3 space-y-3">{draft.skus.map((sku, index) => {
                const isNew = !record.skus.some(existing => existing.id === sku.id);
                return <div key={sku.id} className="min-w-0 rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <div className="mb-3 flex items-center justify-between gap-2"><h4 className="text-[13px] font-bold text-gray-700">套餐 {index + 1}{isNew && <span className="ml-1 text-orange-500">· 新增</span>}</h4><label className="flex min-h-11 shrink-0 items-center gap-2 text-[12px] text-gray-600"><input type="checkbox" className="h-4 w-4 accent-orange-500" checked={sku.active} onChange={event => updateSku(sku.id, { active: event.target.checked })} />{sku.active ? "启用资料" : "已停用"}</label></div>
                  <div className="space-y-3">
                    <Field label={`套餐${index + 1}名称 / 型号`} maxLength={100} value={sku.name} onChange={event => updateSku(sku.id, { name: event.target.value })} />
                    <Field label={`套餐${index + 1}规格 / 净含量`} disabled={!isNew} maxLength={500} value={sku.netContentText} onChange={event => updateSku(sku.id, { netContentText: event.target.value })} />
                    <Field label={`套餐${index + 1}实物包装声明`} disabled={!isNew} maxLength={500} value={sku.packagingText ?? ""} placeholder="已有SKU未登记则待人工核对，不推定实物" onChange={event => updateSku(sku.id, { packagingText: event.target.value })} />
                    <Field label={`套餐${index + 1}实物组成声明`} disabled={!isNew} maxLength={500} value={sku.compositionText ?? ""} placeholder="实际组成变化必须新SKU" onChange={event => updateSku(sku.id, { compositionText: event.target.value })} />
                    <Field label={`套餐${index + 1}副标题 / 套餐说明`} maxLength={500} value={sku.subtitle} onChange={event => updateSku(sku.id, { subtitle: event.target.value })} />
                    <div className="grid grid-cols-2 gap-2"><Field label={`套餐${index + 1}售价（元）`} inputMode="decimal" value={sku.priceCny} onChange={event => updateSku(sku.id, { priceCny: event.target.value })} /><Field label={`套餐${index + 1}参考价（可选）`} inputMode="decimal" value={sku.marketPriceCny} onChange={event => updateSku(sku.id, { marketPriceCny: event.target.value })} /></div>
                    <div className="grid grid-cols-2 gap-2"><Field label={`套餐${index + 1}每单单位数`} disabled={!isNew} inputMode="numeric" value={sku.quantityPerOrder} onChange={event => updateSku(sku.id, { quantityPerOrder: event.target.value })} /><label className="min-w-0 text-[12px] font-medium text-gray-600">计量单位<select aria-label={`套餐${index + 1}计量单位`} disabled={!isNew} className={inputClass} value={sku.unitLabel} onChange={event => updateSku(sku.id, { unitLabel: productBasicsSkuSchema.shape.unitLabel.parse(event.target.value) })}>{productBasicsSkuSchema.shape.unitLabel.options.map(unit => <option key={unit} value={unit}>{unit}</option>)}</select></label></div>
                    <Field label={`套餐${index + 1}单次限购（1–20）`} inputMode="numeric" value={sku.maxPurchaseQty} onChange={event => updateSku(sku.id, { maxPurchaseQty: event.target.value })} />
                    {(record.baseProduct.category.includes("鲜果") || sku.fruitCountPerUnit !== "") && <Field label={`套餐${index + 1}每单位颗数`} disabled={!isNew} inputMode="numeric" value={sku.fruitCountPerUnit} onChange={event => updateSku(sku.id, { fruitCountPerUnit: event.target.value })} />}
                  </div>
                  <MibanArchitectureD19PhysicalQuotaFields skuId={sku.id} quota={sku.physicalQuota} canReview={record.canReviewPhysicalQuota === true}
                    onChange={physicalQuota => updateSku(sku.id, { physicalQuota })}
                    review={draft.physicalQuotaReviews?.find(review => review.skuId === sku.id)}
                    onReview={review => setDraft(current => ({ ...current, physicalQuotaReviews: [...(current.physicalQuotaReviews ?? []).filter(item => item.skuId !== sku.id), ...(review ? [review] : [])] }))} />
                  <p className="mt-3 break-all text-[10px] leading-4 text-gray-400">SKU ID：{sku.id}{sku.sourceSkuId && <> · 继承素材：{sku.sourceSkuId}</>}</p>
                  {isNew && <p className="mt-2 text-[11px] font-semibold leading-5 text-orange-600">保存后须完成独立实物额度来源确认与平台核对、配置有限库存及人工素材与库存核对，最后人工启用并上架才开放购买。新增套餐初始库存为 0、运营下架，不支持共用组成库存或自动不限量。</p>}
                </div>;
              })}</div>
              {!wangkaProduct && <>
                <label className="mt-3 block min-w-0 text-[12px] text-gray-600">新增套餐的素材来源<select aria-label="新增套餐的素材来源" className={inputClass} value={copySource} onChange={event => setCopySource(event.target.value)}>{record.skus.map(sku => <option key={sku.id} value={sku.id}>{sku.name}</option>)}</select></label>
                <button type="button" disabled={busy || draft.skus.length >= 100} onClick={addPackage} className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 text-[13px] font-semibold text-orange-600 disabled:opacity-50"><Plus className="h-4 w-4" />复制现有规格，新增套餐</button>
                <p className="mt-2 text-[11px] leading-5 text-gray-400">只继承本商品现有图片和样式，不可修改图片 URL。套餐资料启用不等于运营上架；库存、奖金仍在原管理功能中设置。</p>
              </>}
            </section>
            <section className={sectionClass}>
              <h3 className="mb-3 text-[14px] font-bold text-gray-800">配送与运费</h3>
              <label className="block text-[12px] font-medium text-gray-600">运费模式<select aria-label="运费模式" className={inputClass} value={draft.shipping.mode} onChange={event => {
                const mode = event.target.value;
                if (mode === "inherit" || mode === "free" || mode === "collect") setDraft(current => ({ ...current, shipping: { ...current.shipping, mode } }));
              }}><option value="inherit">沿用原配送说明</option><option value="free">包邮</option><option value="collect">不包邮 / 运费到付</option></select></label>
              {draft.shipping.mode === "collect" && <div className="mt-3"><Notice><strong>运费到付</strong><p>{MIBAN_SHIPPING_COLLECT_NOTICE}。不在线收取未知运费，也不从用户钱包另扣运费；购买前需确认已知晓运费到付。</p></Notice></div>}
              <label className="mt-3 block text-[12px] font-medium text-gray-600">配送范围<select aria-label="配送范围" className={inputClass} value={draft.shipping.coverage} onChange={event => {
                const coverage = event.target.value;
                if (coverage === "all" || coverage === "exclude" || coverage === "only") setDraft(current => ({ ...current, shipping: { ...current.shipping, coverage, provinces: coverage === "all" ? [] : current.shipping.provinces } }));
              }}><option value="all">全国省级地区</option><option value="exclude">不配送指定地区</option><option value="only">仅配送指定地区</option></select></label>
              {draft.shipping.coverage !== "all" && <div className="mt-3"><p className="mb-2 text-[12px] font-semibold text-gray-700">{draft.shipping.coverage === "exclude" ? "选择不配送地区" : "选择仅配送地区"} · 已选 {draft.shipping.provinces.length} 个</p><div className="grid grid-cols-2 gap-1.5">{MIBAN_SHIPPING_PROVINCES.map(province => <label key={province} className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-gray-100 px-2 py-2 text-[12px] leading-4 text-gray-600"><input type="checkbox" className="h-4 w-4 shrink-0 accent-orange-500" checked={draft.shipping.provinces.includes(province)} onChange={event => setDraft(current => ({ ...current, shipping: { ...current.shipping, provinces: event.target.checked ? [...current.shipping.provinces, province] : current.shipping.provinces.filter(value => value !== province) } }))} /><span>{province}</span></label>)}</div></div>}
              <D30PromiseFields value={draft.shipping.dispatchPromise} onChange={dispatchPromise => setDraft(current => ({ ...current, shipping: { ...current.shipping, dispatchPromise } }))} />
              <div className="mt-3 rounded-xl bg-gray-50 p-3 text-[12px] leading-5 text-gray-600"><p className="mb-1 text-[11px] font-semibold text-gray-400">前台固定模板说明</p>{shippingValidation}</div>
            </section>
          </fieldset>
        </form>
        <footer className="shrink-0 border-t border-gray-100 bg-white px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          {closing && <div role="alert" className="mb-3 rounded-xl bg-orange-50 p-3 text-[12px] leading-5 text-orange-700"><p>放弃未保存的修改？取消不会写入任何商品资料。</p><div className="mt-2 flex gap-2"><button type="button" onClick={() => setClosing(false)} className="min-h-11 flex-1 rounded-lg border border-orange-200 bg-white font-semibold">继续编辑</button><button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-lg bg-gray-100 font-semibold text-gray-600">放弃修改</button></div></div>}
          <div className="flex gap-2"><button type="button" disabled={busy} onClick={askClose} className="min-h-12 flex-1 rounded-xl bg-gray-100 px-3 text-[14px] font-semibold text-gray-600 disabled:opacity-50">取消</button><button type="submit" form="product-basics-form" disabled={busy || conflict || saved || closing} className="flex min-h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-3 text-[14px] font-semibold text-white disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{readingLatest ? "读取最新版本…" : busy ? "保存中…" : "保存基础信息"}</button></div>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
