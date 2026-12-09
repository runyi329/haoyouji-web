import { CheckCircle2, Clock3, Loader2 } from "lucide-react";
import {
  AUTO_CONFIRM_DAYS,
  autoConfirmDeadline,
  autoConfirmRemainingDays,
} from "@shared/auto-confirm";

export type AutoConfirmCountdownProps = {
  /** 发货时间；没有时显示“发货后 15 天自动确认收货” */
  shippedAt?: string | number | Date | null;
  /** 个别商城已有精确的自动确认时间（如米伴 autoConfirmAt），优先使用 */
  autoConfirmAt?: string | number | Date | null;
  completed?: boolean;
  days?: number;
  onConfirm?: () => void;
  confirming?: boolean;
  confirmLabel?: string;
  className?: string;
  accent?: string;
  accentSoft?: string;
};

/**
 * 已发货订单的自动确认收货倒计时。
 * 默认 15 天；管理员可点“手动确认完成”提前结束。
 */
export function AutoConfirmCountdown({
  shippedAt,
  autoConfirmAt,
  completed = false,
  days = AUTO_CONFIRM_DAYS,
  onConfirm,
  confirming = false,
  confirmLabel = "手动确认完成",
  className = "",
  accent = "#0891B2",
  accentSoft = "#ECFEFF",
}: AutoConfirmCountdownProps) {
  if (completed) return null;

  const deadline = autoConfirmDeadline(autoConfirmAt || shippedAt, days);
  const remaining = autoConfirmRemainingDays(autoConfirmAt || shippedAt, new Date(), days);
  const expired = deadline != null && deadline.getTime() <= Date.now();
  const dayText =
    remaining == null
      ? `发货后 ${days} 天自动确认收货`
      : expired
        ? "已满确认期限，系统将自动完成"
        : `还剩 ${remaining} 天自动确认收货`;

  return (
    <section
      className={`min-w-0 rounded-xl border bg-white p-3 ${className}`}
      style={{ borderColor: accentSoft }}
      aria-label="自动确认收货倒计时"
    >
      <div className="flex items-start gap-2.5">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
          style={{ background: accentSoft, color: accent }}
        >
          <Clock3 className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium" style={{ color: accent }}>
            自动确认收货
          </p>
          <p className="mt-0.5 break-words text-sm font-bold text-gray-800">{dayText}</p>
          <p className="mt-1 break-words text-[10px] leading-4 text-gray-400">
            发货满 {days} 天后系统自动完成；管理员也可以提前手动确认完成。
          </p>
        </div>
      </div>
      {onConfirm ? (
        <button
          type="button"
          onClick={onConfirm}
          disabled={confirming}
          className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold disabled:opacity-50"
          style={{ borderColor: accent, color: accent }}
        >
          {confirming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          {confirmLabel}
        </button>
      ) : null}
    </section>
  );
}
