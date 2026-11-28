import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { ClipboardList, Loader2 } from "lucide-react";
import { d10SaveSchema, type D10Assignment, type D10SaveInput, type D10ServiceScope } from "@shared/miban-architecture-d10";

const inputClass = "w-full min-w-0 min-h-11 rounded-xl border border-gray-200 bg-white p-3 text-[16px] disabled:opacity-50";
const scopeLabels: Record<D10ServiceScope, string> = { fulfillment: "旧单履约", aftersale: "售后", settlement: "商家侧对账（仅商家成员）" };
const empty = () => ({ reason: "", announcementReference: "", unshippedChecklist: "", aftersaleChecklist: "", reconciliationChecklist: "", assignments: [] as D10Assignment[] });

/** Internal supplier-admin child only; no new public storefront or avatar-menu entry. */
export default function MibanArchitectureD10Panel({ supplierId }: { supplierId: string }) {
  const utils = trpc.useUtils();
  const detail = trpc.mibanD10.detail.useQuery({ supplierId }, { retry: false, refetchOnWindowFocus: false });
  const [form, setForm] = useState(empty);
  const [version, setVersion] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const request = useRef<D10SaveInput | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const save = trpc.mibanD10.save.useMutation();
  async function recover() {
    const original = request.current; if (!original) return;
    try {
      const result = await utils.mibanD10.result.fetch({ supplierId, requestId: original.requestId });
      if (result.status !== "recorded" || !result.response) { setError("原请求结果仍未知，请平台继续只读核对，不换号重做。"); return; }
      request.current = null; setUncertain(false); setVersion(result.response.version); setError("");
      setReceipt(`已找到原回执版本 ${result.response.version}，请刷新后核对最新范围。`);
      await utils.mibanD10.detail.invalidate({ supplierId });
    } catch (e) { setError(e instanceof Error ? e.message : "原请求核对不可用，结果仍未知"); }
  }
  useEffect(() => {
    if (!detail.data || request.current) return;
    const p = detail.data.plan;
    setVersion(detail.data.version);
    setForm(p ? { reason: p.reason, announcementReference: p.announcementReference, unshippedChecklist: p.unshippedChecklist, aftersaleChecklist: p.aftersaleChecklist, reconciliationChecklist: p.reconciliationChecklist, assignments: p.assignments.map(a => ({ ...a, scopes: [...a.scopes] })) } : empty());
  }, [detail.data, supplierId]);
  function field(key: "reason" | "announcementReference" | "unshippedChecklist" | "aftersaleChecklist" | "reconciliationChecklist", value: string) { setForm(prev => ({ ...prev, [key]: value })); }
  function assignment(index: number, next: Partial<D10Assignment>) { setForm(prev => ({ ...prev, assignments: prev.assignments.map((a,i) => i === index ? { ...a, ...next } : a) })); }
  async function submit() {
    if (save.isPending || uncertain || request.current || version === null) return;
    setError(""); setReceipt("");
    try {
      const input = d10SaveSchema.parse({ supplierId, ...form, requestId: crypto.randomUUID(), expectedVersion: version });
      request.current = input;
      const response = await save.mutateAsync(input);
      request.current = null;
      setVersion(response.version);
      setReceipt(`已保存版本 ${response.version}；已停止新销售。${response.handoverStatus === "pending_assignment" ? "仍有待交接项目，不表示平台已接管。" : "仅列出的旧单、范围和期限授权有效。"}`);
      await utils.mibanD10.detail.invalidate({ supplierId });
    } catch (e) {
      // Never retry with another UUID after an uncertain response. Keep exact body/UUID for authorized server reconciliation.
      if (request.current) setUncertain(true);
      setError(e instanceof Error ? e.message : "保存失败，请保留原请求核对");
    }
  }
  if (detail.isLoading) return <p role="status" className="p-3 text-sm"><Loader2 className="inline h-4 w-4 animate-spin" /> 读取退出计划…</p>;
  if (detail.error || !detail.data) return <p role="alert" className="break-words p-3 text-sm text-red-700">退出计划读取失败：{detail.error?.message ?? "数据不可用"}；不会按正常经营处理。</p>;
  const disabled = save.isPending || uncertain;
  return <section className="mt-3 min-w-0 space-y-3 rounded-xl border border-orange-100 bg-orange-50/30 p-3 text-gray-800">
    <h4 className="flex items-center gap-2 text-sm font-semibold"><ClipboardList className="h-4 w-4 text-orange-600" /> 停新单与旧单服务</h4>
    <p className="break-words text-xs leading-5">{detail.data.emergencyRevoked ? "紧急停用中，所有商家委托立即失效；本计划不会重新启用商家。" : detail.data.plan ? "已停止接新单；旧单仅按明确范围继续服务。" : "尚无退出计划。保存后立即停止接新单，不改历史卖家。"} 计划版本 {detail.data.version}。平台协调人不是商家结算签署人。</p>
    {detail.data.plan && <p className="text-xs">停止时间：{new Date(detail.data.plan.stoppedAtMs).toLocaleString()}；当前处理人见逐单清单，原卖家不变。</p>}
    <fieldset disabled={disabled} className="min-w-0 space-y-3">
      {([ ["reason", "停止接单原因"], ["announcementReference", "公告/告知证据引用（须真实）"], ["unshippedChecklist", "未发货及交接清单"], ["aftersaleChecklist", "售后责任清单"], ["reconciliationChecklist", "对账、未到期与待扣回事项（不自动追款）"] ] as const).map(([key,label]) => <label key={key} className="block space-y-1 text-xs"><span>{label}</span><textarea rows={2} className={inputClass} value={form[key]} maxLength={key === "reason" || key === "announcementReference" ? 1000 : 3000} onChange={e => field(key,e.target.value)} /></label>)}
      <p className="text-xs leading-5">逐旧单指定期限与服务范围。负责人留空即“待交接”，不会赋权。只支持当前活动商家成员或现任平台管理员，不启用第三方代售后。</p>
      {form.assignments.map((a,index) => <div key={index} className="min-w-0 space-y-2 rounded-xl border border-gray-200 bg-white p-3">
        <label className="block text-xs">旧订单ID<input inputMode="numeric" className={inputClass} value={a.orderId} onChange={e => assignment(index,{ orderId: e.target.value })} /></label>
        <label className="block text-xs">负责人用户ID（留空待交接）<input inputMode="numeric" className={inputClass} value={a.responsibleUserId ?? ""} onChange={e => assignment(index,{ responsibleUserId: e.target.value || null })} /></label>
        <label className="block text-xs">处理身份<select className={inputClass} value={a.responsibleKind} onChange={e => assignment(index,{ responsibleKind: e.target.value as D10Assignment["responsibleKind"] })}><option value="supplier_member">商家活动成员</option><option value="platform_coordinator">平台协调人（不代商家签结算）</option></select></label>
        <label className="block text-xs">受限截止时间<input type="datetime-local" className={inputClass} value={Number.isSafeInteger(a.expiresAtMs) && a.expiresAtMs > 0 ? new Date(a.expiresAtMs - new Date(a.expiresAtMs).getTimezoneOffset()*60000).toISOString().slice(0,16) : ""} onChange={e => assignment(index,{ expiresAtMs: e.target.value ? new Date(e.target.value).getTime() : 0 })} /></label>
        <div className="space-y-2">{(Object.keys(scopeLabels) as D10ServiceScope[]).map(scope => <label key={scope} className="flex min-h-10 items-center gap-2 text-xs"><input type="checkbox" checked={a.scopes.includes(scope)} onChange={e => assignment(index,{ scopes: e.target.checked ? [...a.scopes,scope] : a.scopes.filter(s => s !== scope) })} />{scopeLabels[scope]}</label>)}</div>
        <label className="block text-xs">委托理由<textarea className={inputClass} value={a.reason} onChange={e => assignment(index,{ reason: e.target.value })} maxLength={1000} /></label>
        <button type="button" className="min-h-11 text-xs text-red-700" onClick={() => setForm(p => ({ ...p, assignments: p.assignments.filter((_,i) => i !== index) }))}>移除此项委托（保存后撤销）</button>
      </div>)}
      <button type="button" className="min-h-11 rounded-xl border border-orange-200 px-3 text-sm text-orange-700" disabled={form.assignments.length >= 500} onClick={() => setForm(p => ({ ...p, assignments: [...p.assignments,{ orderId: "", responsibleUserId: null, responsibleKind: "supplier_member", scopes: ["aftersale"], expiresAtMs: 0, reason: "" }] }))}>增加旧单服务项</button>
      <button type="button" className="min-h-11 w-full rounded-xl bg-[#FF6900] px-3 text-sm font-semibold text-white disabled:opacity-50" disabled={disabled || version === null} onClick={submit}>{save.isPending ? "保存中…" : "停止接新单并保存范围"}</button>
    </fieldset>
    {!form.assignments.length && <p className="text-xs text-orange-700">未指定接手人；保存只会停止新单，不代表任何人已接管旧单。</p>}
    {receipt && <p role="status" className="break-words text-xs text-orange-700">{receipt}</p>}
    {error && <p role="alert" className="break-words text-xs text-red-700">{error}</p>}
    {uncertain && request.current && <div className="space-y-2 text-xs"><p className="break-all">原请求编号：{request.current.requestId}。结果尚未确认，已锁定新提交。请平台按原编号只读核对；不会自动换号重做。</p><button type="button" className="min-h-11 rounded-xl border px-3" onClick={recover}>按原编号只读核对</button></div>}
  </section>;
}
