import { ArrowUpRight, Gem } from "lucide-react";
import { getCryptoAssetIconSrc } from "@/lib/cryptoAssetIcons";

/** 结算页只提示活动去向，不展示金额与尚未生成的米单明细。 */
export function MibanAfGiftCheckoutNotice({
  className = "",
  actionLabel = "去52号账本查看",
  onOpenLedger,
}: {
  className?: string;
  actionLabel?: string;
  onOpenLedger?: () => void;
}) {
  const ethIcon = getCryptoAssetIconSrc("ETH");
  return (
    <section
      aria-label="米伴 × 以太坊活动提示"
      className={`overflow-hidden rounded-[4px] bg-[#C62828] p-3 text-white ${className}`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {ethIcon ? (
          <img src={ethIcon} alt="以太坊" className="h-8 w-8 shrink-0 rounded-full bg-white object-contain" />
        ) : (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
            <Gem className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold text-white">
            本单已参加米伴 × 以太坊活动
          </p>
          <p className="mt-0.5 text-[11px] leading-5 text-white/90">
            完成订单支付后请留意你的以太坊订单。
          </p>
          {onOpenLedger && (
            <button
              type="button"
              onClick={onOpenLedger}
              className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-bold text-white underline underline-offset-2"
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
