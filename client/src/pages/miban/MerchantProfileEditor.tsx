import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { merchantProfileSchema, type MibanMerchantProfile, type MibanMerchantProfileDTO } from "@shared/miban-merchant";
import { mibanMerchantApi } from "./MibanSellerInfo";

const inputClass = "mt-2 w-full min-h-11 min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[16px] outline-none focus:border-orange-400 disabled:opacity-50";
const buttonClass = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#FF6900] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
export function emptyMerchantProfile(): MibanMerchantProfile {
  return { legalName: "", entityType: "company", unifiedCreditCode: null, businessAddress: "", qualifications: [], qualificationsNotApplicableReason: null,
    reviewStatus: "pending", reviewNote: null, aftersalesContact: { name: "", phone: "", email: null, serviceHours: "" } };
}
export function MerchantProfileReadOnly({ data }: { data: MibanMerchantProfileDTO }) {
  if (!data.profile) return <p className="text-xs leading-6 text-gray-500">经营档案尚未建立，请联系米伴管理员核验；授权设置不等于经营资质已核验。</p>;
  const p = data.profile;
  return <div className="space-y-1 break-words text-xs leading-6">
    <p>法定销售主体：{p.legalName}</p><p>主体类型：{p.entityType === "company" ? "企业" : p.entityType === "sole_proprietor" ? "个体工商户" : "自然人"}</p>
    <p>经营地址：{p.businessAddress}</p><p>统一社会信用代码：{p.unifiedCreditCode ?? "未登记（自然人）"}</p>
    <p>审核状态：{p.reviewStatus === "approved" && data.reviewedAt !== null ? "管理员已核验（资质有效期另行核对）" : p.reviewStatus === "rejected" ? "审核未通过" : "待核验"} · 版本 {data.version}</p>
    {p.qualifications.map((item, i) => <p key={i}>资质：{item.name} · 内部引用 {item.reference} · {item.validFrom} 至 {item.validUntil} · 范围 {item.productKeys.join("、") || "商家全部已分配商品"}</p>)}
    {p.qualificationsNotApplicableReason && <p>资质不适用核验理由：{p.qualificationsNotApplicableReason}</p>}
    {p.reviewNote && <p>审核说明：{p.reviewNote}</p>}
    <p>商家售后：{p.aftersalesContact.name} · {p.aftersalesContact.phone} · {p.aftersalesContact.email ?? "未设置邮箱"}</p><p>服务时间：{p.aftersalesContact.serviceHours}</p>
  </div>;
}
/** self mode is query-only: merchants cannot mutate operating profiles or grant themselves permissions. */
export default function MerchantProfileEditor({ supplierId, mode = "admin", onClose }: { supplierId: number; mode?: "admin" | "self"; onClose?: () => void }) {
  const admin = mibanMerchantApi.adminProfile.useQuery({ supplierId }, { enabled: mode === "admin", retry: false, refetchOnWindowFocus: true });
  const self = mibanMerchantApi.myProfile.useQuery({ supplierId }, { enabled: mode === "self", retry: false, refetchOnWindowFocus: true });
  const query = mode === "admin" ? admin : self;
  const catalog = trpc.supplier.adminCatalog.useQuery(undefined, { enabled: mode === "admin", retry: false });
  const supplier = catalog.data?.suppliers.find(item => item.id === supplierId);
  const productOptions = (catalog.data?.products ?? []).filter(item => supplier?.seriesKeys.includes(item.seriesKey));
  const [form, setForm] = useState<MibanMerchantProfile>(emptyMerchantProfile);
  const [version, setVersion] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const guard = useRef(false);
  const request = useRef<{ fingerprint: string; requestId: string } | null>(null);
  const utils = trpc.useUtils();
  useEffect(() => {
    setVersion(null); setForm(emptyMerchantProfile()); setDirty(false); setError(""); setNotice(""); request.current = null;
  }, [supplierId, mode]);
  useEffect(() => {
    if (query.data && !dirty && !guard.current) { setForm(query.data.profile ?? emptyMerchantProfile()); setVersion(query.data.version); }
  }, [query.data, dirty]);
  const save = mibanMerchantApi.adminSaveProfile.useMutation({
    onSuccess: async data => {
      setVersion(data.version); setForm(data.profile ?? emptyMerchantProfile()); setDirty(false); request.current = null;
      setNotice("经营档案已保存并记录审核版本。商品授权开关和范围未改变。旧订单销售商家快照不会迁移。");
      await Promise.all([utils.mibanMerchant.adminProfile.invalidate({ supplierId }), utils.mibanMerchant.productSeller.invalidate(), utils.mibanMerchant.myProfile.invalidate({ supplierId })]);
    },
    onError: cause => setError(cause.message),
    onSettled: () => { guard.current = false; },
  });
  const patch = (value: Partial<MibanMerchantProfile>) => { setForm(previous => ({ ...previous, ...value })); setDirty(true); setNotice(""); };
  function submit() {
    if (guard.current || save.isPending || mode !== "admin" || query.error || !query.data || query.isFetching || version === null) return;
    const parsed = merchantProfileSchema.safeParse(form);
    if (!parsed.success) { setError(parsed.error.issues.map(issue => issue.message).join("；")); return; }
    const fingerprint = JSON.stringify([supplierId, version, parsed.data]);
    // Network-error retry with the same exact body retains the idempotency request ID.
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, requestId: crypto.randomUUID() };
    setError(""); guard.current = true;
    save.mutate({ supplierId, expectedVersion: version, requestId: request.current.requestId, profile: parsed.data });
  }
  return <section className="min-w-0 space-y-3 rounded-2xl border border-orange-100 bg-white p-4" aria-label={mode === "self" ? "本人商家经营档案" : "商家经营档案核验"}>
    <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{mode === "self" ? "本人商家经营档案（只读）" : "商家经营档案 · 管理员核验"}</h3>{onClose && <button type="button" disabled={save.isPending} onClick={onClose} className="min-h-11 px-2 text-xs text-gray-500">关闭</button>}</div>
    <p className="text-xs leading-6 text-gray-500">商家独立承担销售与售后责任，米伴聚合与监督。经营资料核验与员工、商品权限授权分开；不代表官方认证。</p>
    {query.error ? <><p role="alert" className="text-xs text-red-600">{query.error.message}</p><button type="button" className={buttonClass} onClick={() => query.refetch()}>重新读取档案</button></> : !query.data || version === null ? <p role="status" className="text-xs text-gray-500">正在读取真实经营档案…</p> : mode === "self" ? <MerchantProfileReadOnly data={query.data} /> : <>
      <p className="text-xs text-gray-400">当前版本 {version}{dirty && query.data.version !== version ? " · 服务端已有新版本，请刷新后重新核验" : ""}</p>
      <fieldset disabled={save.isPending || query.isFetching} className="min-w-0 space-y-3">
        <label className="block text-xs font-medium">法定销售主体名称<input className={inputClass} maxLength={120} value={form.legalName} onChange={e => patch({ legalName: e.target.value })} /></label>
        <label className="block text-xs font-medium">主体类型<select className={inputClass} value={form.entityType} onChange={e => patch({ entityType: e.target.value as MibanMerchantProfile["entityType"] })}><option value="company">企业</option><option value="sole_proprietor">个体工商户</option><option value="individual">自然人（仅适用经营范围）</option></select></label>
        <label className="block text-xs font-medium">统一社会信用代码（非自然人必填）<input className={inputClass} maxLength={18} value={form.unifiedCreditCode ?? ""} onChange={e => patch({ unifiedCreditCode: e.target.value.toUpperCase() || null })} /></label>
        <label className="block text-xs font-medium">真实经营地址<textarea className={inputClass} maxLength={300} value={form.businessAddress} onChange={e => patch({ businessAddress: e.target.value })} /></label>
        <div className="space-y-3"><p className="text-xs font-semibold">适用资质（内部核验引用不会公开）</p>{form.qualifications.map((item, index) => {
          const update = (change: Partial<typeof item>) => patch({ qualifications: form.qualifications.map((q, i) => i === index ? { ...q, ...change } : q) });
          return <div key={index} className="space-y-2 rounded-xl bg-gray-50 p-3">
            <label className="block text-xs">资质名称<input className={inputClass} maxLength={100} value={item.name} onChange={e => update({ name: e.target.value })} /></label>
            <label className="block text-xs">内部核验引用（非文件地址）<input className={inputClass} maxLength={160} value={item.reference} onChange={e => update({ reference: e.target.value })} /></label>
            <label className="block text-xs">有效期开始<input type="date" className={inputClass} value={item.validFrom} onChange={e => update({ validFrom: e.target.value })} /></label>
            <label className="block text-xs">有效期结束<input type="date" className={inputClass} value={item.validUntil} onChange={e => update({ validUntil: e.target.value })} /></label>
            <fieldset className="space-y-2"><legend className="text-xs">适用商品（不勾选表示商家全部已分配商品）</legend>
              {catalog.error ? <p role="alert" className="text-xs text-red-600">商品范围读取失败，请重新读取后核验。</p> : catalog.isLoading ? <p className="text-xs text-gray-500">读取已分配商品…</p> : productOptions.map(product => <label key={product.productKey} className="flex min-h-11 items-center gap-2 text-xs leading-5"><input type="checkbox" checked={item.productKeys.includes(product.productKey)} onChange={e => update({ productKeys: e.target.checked ? [...item.productKeys, product.productKey] : item.productKeys.filter(key => key !== product.productKey) })} className="h-4 w-4 shrink-0 accent-orange-500" /><span>{product.name}</span></label>)}
              {item.productKeys.filter(key => !productOptions.some(product => product.productKey === key)).map(key => <button key={key} type="button" className="min-h-11 text-xs text-red-600" onClick={() => update({ productKeys: item.productKeys.filter(value => value !== key) })}>已选范围不再属于本商家，点击移除</button>)}
            </fieldset>
            <button type="button" onClick={() => patch({ qualifications: form.qualifications.filter((_, i) => i !== index) })} className="flex min-h-11 items-center gap-1 text-xs text-red-600"><Trash2 className="h-4 w-4" />移除此资质</button>
          </div>;
        })}<button type="button" className="flex min-h-11 items-center gap-1 text-xs text-orange-600" onClick={() => patch({ qualifications: [...form.qualifications, { name: "", reference: "", validFrom: "", validUntil: "", productKeys: [] }], qualificationsNotApplicableReason: null })}><Plus className="h-4 w-4" />新增适用资质</button></div>
        {!form.qualifications.length && <label className="block text-xs font-medium">无需适用资质的管理员核验理由<textarea className={inputClass} maxLength={300} value={form.qualificationsNotApplicableReason ?? ""} onChange={e => patch({ qualificationsNotApplicableReason: e.target.value || null })} /></label>}
        <label className="block text-xs font-medium">审核状态<select className={inputClass} value={form.reviewStatus} onChange={e => patch({ reviewStatus: e.target.value as MibanMerchantProfile["reviewStatus"] })}><option value="pending">待核验（不得新交易）</option><option value="approved">管理员已核验（另校验资质有效期）</option><option value="rejected">核验未通过（不得新交易）</option></select></label>
        <label className="block text-xs font-medium">审核说明<textarea className={inputClass} maxLength={500} value={form.reviewNote ?? ""} onChange={e => patch({ reviewNote: e.target.value || null })} /></label>
        {([['name', '售后联系人'], ['phone', '售后电话'], ['email', '售后邮箱（可选）'], ['serviceHours', '售后服务时间']] as const).map(([key, label]) => <label key={key} className="block text-xs font-medium">{label}<input className={inputClass} maxLength={key === 'email' ? 160 : key === 'phone' ? 32 : 100} value={form.aftersalesContact[key] ?? ""} onChange={e => patch({ aftersalesContact: { ...form.aftersalesContact, [key]: key === 'email' ? e.target.value || null : e.target.value } })} /></label>)}
      </fieldset>
      <button type="button" className={`${buttonClass} w-full`} disabled={save.isPending || query.isFetching || !!query.error || query.data.version !== version} onClick={submit}>{save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{save.isPending ? "保存核验中…" : "确认保存经营档案"}</button>
      <button type="button" disabled={save.isPending} className="min-h-11 w-full text-xs text-gray-500" onClick={() => { setDirty(false); request.current = null; setError(""); void query.refetch(); }}>放弃未保存修改并刷新档案</button>
    </>}
    {error && <p role="alert" className="break-words text-xs leading-6 text-red-600">{error}</p>}{notice && <p role="status" className="break-words text-xs leading-6 text-orange-700">{notice}</p>}
  </section>;
}
export { MerchantProfileEditor };
