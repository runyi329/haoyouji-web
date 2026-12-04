import { ArrowUpRight, Gem } from "lucide-react";
import { getCryptoAssetIconSrc } from "@/lib/cryptoAssetIcons";
import { formatMibanUsdtAmount } from "../../../../shared/miban-wallet-payment";

/** 结算页只提示活动去向，不展示尚未生成的米单明细。 */
export function MibanAfGiftCheckoutNotice({
  className = "",
  actionLabel = "去52号账本查看",
  onOpenLedger,
  payableCny,
  usdtCnyRate,
}: {
  className?: string;
  actionLabel?: string;
  onOpenLedger?: () => void;
  payableCny?: number;
  usdtCnyRate?: number;
}) {
  const ethIcon = getCryptoAssetIconSrc("ETH");
  const showPayable = Number.isFinite(payableCny) && (payableCny ?? 0) > 0 &&
    Number.isFinite(usdtCnyRate) && (usdtCnyRate ?? 0) > 0;
  return (
    <section
      aria-label="米伴 × 以太坊活动提示"
      className={`overflow-hidden rounded-[4px] border border-[#D9CCFF] bg-[linear-gradient(135deg,#F8F4FF_0%,#FFFFFF_72%)] p-4 ${className}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        {ethIcon ? (
          <img src={ethIcon} alt="以太坊" className="h-9 w-9 shrink-0 object-contain" />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EEE8FF] text-[#5B47C9]">
            <Gem className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold text-[#3B2A7A]">
            本单已参加米伴 × 以太坊活动
          </p>
          {showPayable && (
            <p className="mt-1 text-[13px] font-extrabold tabular-nums text-[#3B2A7A]">
              本次应付 ¥{payableCny!.toFixed(2)}
              <span className="ml-1 text-[11px] font-semibold text-[#6B5A9A]">
                （≈ {formatMibanUsdtAmount(payableCny! / usdtCnyRate!)} USDT）
              </span>
            </p>
          )}
          <p className="mt-1 text-[11px] leading-5 text-[#6B5A9A]">
            完成支付提交后，系统会自动在52号账本生成本单对应的米单；米单详情可在「52号账本 → 谷底增筹 → 米伴活动」查看。
          </p>
          {onOpenLedger && (
            <button
              type="button"
              onClick={onOpenLedger}
              className="mt-2 inline-flex items-center gap-1 text-[12px] font-bold text-[#5B47C9]"
            >
              {actionLabel}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
