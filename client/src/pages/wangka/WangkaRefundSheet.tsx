import { useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { Button } from "./WangkaUi";
import { money, WK } from "./wangka-theme";

const REFUND_REASONS = ["不想要了", "地址填错了", "商品选错了", "其他原因"];

export function WangkaRefundSheet({
  orderNo,
  totalCny,
  submitting,
  onClose,
  onSubmit,
}: {
  orderNo: string;
  totalCny: number;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState(REFUND_REASONS[0]);
  const [detail, setDetail] = useState("");
  const finalReason = detail.trim() ? `${reason}：${detail.trim()}` : reason;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wangka-refund-title"
        className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 pb-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: WK.warningSoft, color: WK.warning }}>
              <RotateCcw size={20} />
            </span>
            <div className="min-w-0">
              <h2 id="wangka-refund-title" className="text-[16px] font-black" style={{ color: WK.ink }}>申请取消</h2>
              <p className="mt-0.5 truncate text-[10px]" style={{ color: WK.muted }}>{orderNo} · {money(totalCny)}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: WK.canvas }} aria-label="关闭">
            <X size={16} style={{ color: WK.muted }} />
          </button>
        </div>

        <div className="mt-4 text-[12px] font-semibold" style={{ color: WK.text }}>取消原因</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {REFUND_REASONS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setReason(item)}
              className="rounded-full px-3 py-1.5 text-[11px] font-semibold"
              style={{
                background: reason === item ? WK.primarySoft : WK.canvas,
                color: reason === item ? WK.primaryDark : WK.muted,
                border: `1px solid ${reason === item ? WK.primary : WK.line}`,
              }}
            >
              {item}
            </button>
          ))}
        </div>

        <textarea
          value={detail}
          onChange={(event) => setDetail(event.target.value)}
          placeholder="补充说明（选填）"
          maxLength={200}
          rows={3}
          className="mt-3 w-full resize-none rounded-2xl px-3 py-2.5 text-[12px] leading-5 outline-none"
          style={{ border: `1px solid ${WK.line}`, color: WK.ink, background: "#FFFFFF" }}
        />

        <p className="mt-2 text-[10px] leading-5" style={{ color: WK.subtle }}>
          提交后商家会尽快审核。审核期间订单将暂停发货；审核通过后，旺咔钱包支付的款项会原币退回，非钱包付款由商家原路退款。
        </p>

        <div className="mt-4 flex gap-2">
          <Button kind="quiet" className="flex-1" onClick={onClose}>暂不申请</Button>
          <Button className="flex-1" loading={submitting} onClick={() => onSubmit(finalReason)}>提交申请</Button>
        </div>
      </div>
    </div>
  );
}
