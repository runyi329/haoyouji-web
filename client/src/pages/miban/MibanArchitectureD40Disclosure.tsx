import { useState } from "react";
import { trpc } from "@/lib/trpc";
const input = "min-h-11 w-full rounded-xl border border-gray-200 bg-white p-3 text-base";
const button = "min-h-11 rounded-xl border border-orange-200 bg-white px-3 py-2 text-xs font-semibold text-orange-600 disabled:opacity-50";
/** Mutation response stays local; never merges full address into the cached order list. Parent keys by current actor/supplier/order. */
export default function MibanArchitectureD40Disclosure({ supplierId, orderIds, allowExport = false }: { supplierId: string; orderIds: string[]; allowExport?: boolean }) {
  const view = trpc.mibanPrivacy.view.useMutation(), download = trpc.mibanPrivacy.export.useMutation();
  const [purpose, setPurpose] = useState<"fulfillment" | "aftersale">("fulfillment"), [reason, setReason] = useState(""), [error, setError] = useState("");
  const [rows, setRows] = useState<Array<{ orderId: string; orderNo: string; receiverName: string; receiverPhone: string; receiverAddress: string }>>([]);
  async function disclose(exporting: boolean) {
    setRows([]); setError(""); const data = { supplierId, orderIds, purpose, reason };
    try {
      if (exporting) { const result = await download.mutateAsync(data); const url = URL.createObjectURL(new Blob(["\uFEFF", result.csv], { type: "text/csv;charset=utf-8;" })); const a = document.createElement("a"); a.href = url; a.download = "fulfillment-receivers.csv"; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
      else { const result = await view.mutateAsync(data); setRows(result.rows); }
    } catch (e) { setError(e instanceof Error ? e.message : "资料访问未完成，请重新核对授权"); }
  }
  return <div className="space-y-2 rounded-xl border border-orange-100 p-3 text-xs">
    <p className="leading-5 text-gray-500">完整姓名、电话及地址仅限必要履约或售后。查看与导出分别校验岗位权限并留访问记录；终结或删除申请受限资料不返回。最多100单，导出仅含必要收货字段，编号及电话请以文本导入。</p>
    <label className="block">用途<select className={input} value={purpose} onChange={e => { setPurpose(e.target.value as typeof purpose); setRows([]); }}><option value="fulfillment">履约发货</option><option value="aftersale">必要售后</option></select></label>
    <label className="block">本次必要理由<input className={input} value={reason} maxLength={500} onChange={e => { setReason(e.target.value); setRows([]); }} /></label>
    <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={!orderIds.length || orderIds.length > 100 || reason.trim().length < 4 || view.isPending || download.isPending} onClick={() => void disclose(false)}>留痕查看完整收货资料</button>
      {allowExport && <button type="button" className={button} disabled={!orderIds.length || orderIds.length > 100 || reason.trim().length < 4 || view.isPending || download.isPending} onClick={() => void disclose(true)}>独立授权导出本页收货资料</button>}
      {!!rows.length && <button type="button" className={button} onClick={() => setRows([])}>立即隐藏</button>}
    </div>
    {error && <p role="alert" className="break-words text-red-700">{error}</p>}
    {rows.map(r => <p key={r.orderId} className="break-words rounded-xl bg-gray-50 p-3">{r.orderNo}<br />{r.receiverName} · {r.receiverPhone}<br />{r.receiverAddress}</p>)}
  </div>;
}
export function MibanArchitectureD40Policy({ supplierId }: { supplierId: string }) {
  const policy = trpc.mibanPrivacy.policy.useQuery({ supplierId }, { retry: false }), logs = trpc.mibanPrivacy.logs.useQuery({ supplierId }, { retry: false });
  const save = trpc.mibanPrivacy.savePolicy.useMutation();
  const [days, setDays] = useState("0"), [reason, setReason] = useState(""), [message, setMessage] = useState(""), [requestId, setRequest] = useState(() => crypto.randomUUID());
  const [pending, setPending] = useState<{ supplierId: string; expectedVersion: string; necessaryWindowMs: number; reason: string; requestId: string } | null>(null);
  async function persist() { if (!policy.data) return; const original = pending ?? { supplierId, expectedVersion: policy.data.version, necessaryWindowMs: Number(days) * 86400000, reason, requestId }; setPending(original); try { await save.mutateAsync(original); setPending(null); setRequest(crypto.randomUUID()); setMessage("必要窗口已保存（非法律保留期限）；取消单无可靠终结时间，仍隐藏。"); await policy.refetch(); } catch (e) { setMessage(e instanceof Error ? e.message : "结果待核对，原编号重查"); } }
  return <div className="space-y-3 rounded-xl border border-gray-200 p-3 text-xs"><h3 className="font-semibold">D40 必要披露窗口与最近访问记录（平台内部）</h3>
    {policy.error ? <p role="alert">政策读取失败：{policy.error.message}。未建表时先由已授权部署迁移。</p> : <p>当前必要窗口：{policy.data?.necessaryWindowMs ?? "待读取"}毫秒；未配置为0，终结即隐藏，不是自动删除日期。</p>}
    <label className="block">终结后必要天数（0—90）<input type="number" min={0} max={90} className={input} value={days} disabled={!!pending} onChange={e => { setDays(e.target.value); setRequest(crypto.randomUUID()); }} /></label>
    <label className="block">经过核对的必要理由<input className={input} value={reason} disabled={!!pending} onChange={e => { setReason(e.target.value); setRequest(crypto.randomUUID()); }} /></label>
    <button className={button} disabled={!policy.data || reason.trim().length < 4 || save.isPending} onClick={() => void persist()}>{pending ? "按原请求编号核对并重放" : "保存必要窗口"}</button>
    {message && <p role="status">{message}</p>}
    {logs.error ? <p role="alert">访问记录读取失败：{logs.error.message}</p> : logs.data?.rows.map((r: { id: string; operatorId: string; orderId: string; accessKind: string; purpose: string; createdAtMs: number }) => <p key={r.id} className="break-all">订单{r.orderId} · 操作者{r.operatorId} · {r.accessKind}/{r.purpose} · {new Date(Number(r.createdAtMs)).toLocaleString()}</p>)}
  </div>;
}
