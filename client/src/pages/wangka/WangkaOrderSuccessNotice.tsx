import { CheckCircle2 } from "lucide-react";
import { money, WK } from "./wangka-theme";

type WangkaOrderSuccessNoticeProps = {
  orderNo: string;
  totalCny: number;
  paid: boolean;
  walletSummary: string | null;
};

/**
 * 下单成功后的常驻反馈卡，放在订单详情内容最上方。
 * 不依赖 toast，避免跳转后用户看不到提交结果。
 * 仅在从结算页携带 submitted=1 跳转时展示，普通查看历史订单不展示。
 */
export function WangkaOrderSuccessNotice({
  orderNo,
  totalCny,
  paid,
  walletSummary,
}: WangkaOrderSuccessNoticeProps) {
  const detail = paid
    ? walletSummary
      ? `支付成功，已从旺咔钱包扣款 ${walletSummary}，商家将尽快安排发货。`
      : "支付已确认，商家将尽快安排发货。"
    : "订单已提交，请按页面说明完成付款。";

  return (
    <section
      role="status"
      aria-live="polite"
      data-testid="wangka-order-success"
      className="rounded-[22px] p-4"
      style={{ background: WK.successSoft, border: "1px solid rgba(46,158,107,0.18)" }}
    >
      <div className="flex items-start gap-3">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white"
          style={{ background: WK.success }}
        >
          <CheckCircle2 size={22} strokeWidth={2.4} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-black" style={{ color: WK.ink }}>订单提交成功</h2>
          <p className="mt-1 text-[11px] leading-5" style={{ color: WK.text }}>{detail}</p>
          <p className="mt-1 text-[10px]" style={{ color: WK.muted }}>
            订单号 {orderNo} · 合计 {money(totalCny)}
          </p>
        </div>
      </div>
    </section>
  );
}
