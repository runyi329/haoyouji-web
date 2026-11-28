import { trpc } from "@/lib/trpc";
import type { D29CorrectionFields, D29CorrectionKind } from "@shared/miban-architecture-d29-correction";
const input = "mt-1 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs outline-none focus:border-orange-400";
export function D29CorrectionEditor({ row, disabled, onChange }: {
  row: D29CorrectionFields; disabled: boolean; onChange: (fields: D29CorrectionFields) => void;
}) {
  return <div className="min-w-0 space-y-2 rounded-xl border border-orange-100 p-2">
    <label className="block">具体更正原因（必填，4至500字符）
      <textarea required rows={2} maxLength={500} value={row.correctionReason ?? ""} disabled={disabled}
        onChange={event => onChange({ correctionReason: event.target.value })}
        placeholder="说明哪个字段录错，以及核对了什么原始面单；不要填通用默认原因" className={input} />
    </label>
    <label className="block">更正类型
      <select value={row.correctionKind ?? "entry_error"} disabled={disabled} className={input}
        onChange={event => onChange({ correctionKind: event.target.value as D29CorrectionKind })}>
        <option value="entry_error">普通录入错误（不是重新寄件）</option>
        <option value="high_risk">高风险纠正（交平台人工复核）</option>
        <option value="reship">真实重新寄件（本入口拒绝，走独立补发）</option>
      </select>
    </label>
    <label className="block">平台人工复核依据（仅当前平台管理员可提交）
      <textarea rows={2} maxLength={500} value={row.platformReviewNote ?? ""} disabled={disabled}
        onChange={event => onChange({ platformReviewNote: event.target.value })}
        placeholder="高风险或第三次起纠正需平台填写8至500字符的核查依据；商家不能自行复核" className={input} />
    </label>
    <p className="break-words leading-5 text-orange-700">保留首次发货与原自动收货期限。反复纠正不产生多个包裹，真实重寄必须走既有售后独立补发流程。</p>
  </div>;
}
export function D29LatestCorrection({ orderNo, supplierId }: { orderNo: string; supplierId?: number }) {
  const query = trpc.supplier.fulfillmentLatestCorrection.useQuery(
    { orderNo, ...(supplierId !== undefined ? { supplierId } : {}) },
    { enabled: !!orderNo, retry: false, staleTime: 0 },
  );
  if (query.isLoading) return <p role="status">正在读取本订单最近纠正记录…</p>;
  if (query.error) return <p role="alert" className="break-words text-red-600">最近纠正记录暂不可核对：{query.error.message}</p>;
  const latest = query.data?.latest;
  if (!latest) return <p className="text-gray-500">暂无当前授权范围内的纠正记录。</p>;
  return <div className="min-w-0 break-words rounded-lg bg-white p-2 leading-5 text-gray-600" aria-label="本订单最近物流纠正审计">
    <p>最近纠正 #{latest.id} · {latest.occurredAtMs === null ? "时间待核对" : new Date(latest.occurredAtMs).toLocaleString()}</p>
    <p>原因：{latest.reason ?? "历史记录未留原因，待核对"}</p>
    <p className="break-all">前：{latest.beforeTrackingCompany ?? "待核对"} · {latest.beforeTrackingNo ?? "待核对"}</p>
    <p className="break-all">后：{latest.afterTrackingCompany ?? "待核对"} · {latest.afterTrackingNo ?? "待核对"}</p>
    {latest.reviewedBy && <p>平台复核人 #{latest.reviewedBy}：{latest.reviewNote}</p>}
  </div>;
}
