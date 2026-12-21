import { useState } from "react";
import { CircleCheck, Lock } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { ErrorPanel, FullScreenSheet, LoadingPanel, fmtAmount } from "./EthClaimShared";

/** “12月22日 01:10”。 */
function monthDayTime(ms: number | null | undefined): string {
  if (!ms) return "--";
  const d = new Date(Number(ms));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** “26-12-20” 这样的短日期（年份后两位 + 月日）。 */
function shortDay(date: string): string {
  return date.length >= 10 ? `${date.slice(2, 4)}-${date.slice(5, 10)}` : date;
}

/**
 * 时间元账本：带返回的全屏弹出框。
 * 顶部：一共还欠公司多少时元；下面按天一行：公司贷出 − 客户已付 = 当天剩余欠款。
 * 有追加还款的日子醒目标出。
 */
export function TimeDailySheet({ claimId, onClose }: { claimId: number | null; onClose: () => void }) {
  // 点还款日绿色数字，显示当天还款了多少。
  const [tipDate, setTipDate] = useState<string | null>(null);
  const q = trpc.ethClaim.timeDaily.useQuery(
    { claimId: claimId ?? 1 },
    { enabled: claimId != null, refetchOnWindowFocus: false },
  );
  const data = q.data;
  const gap = data ? Math.max(0, data.claim.gap) : 0;
  const cleared = data ? gap <= 1e-9 && data.claim.fullPaidAt != null : false;
  const tone = cleared ? "var(--ec-success)" : "var(--ec-gold-strong)";
  const trade = (data as any)?.trade as {
    openAt: number; openPrice: number; closeAt: number | null; closePrice: number | null;
    buyFee: number; sellFee: number | null; profit: number | null;
  } | undefined;
  return (
    <FullScreenSheet open={claimId != null} onClose={onClose} title="时间元账本">
      {q.isLoading ? (
        <LoadingPanel text="加载时间元账本" />
      ) : q.error ? (
        <ErrorPanel message={q.error.message} onRetry={() => q.refetch()} />
      ) : data ? (
        <div className="space-y-4">
          {/* 一共还欠多少时间元 */}
          <section className="ec-panel-top px-4 py-4">
            {/* 左：还欠多少（大数字）；右：公司贷出 / 已付时间 */}
            <div className="flex items-stretch justify-between gap-3">
              <div className="flex min-w-0 flex-col">
                <div className="flex items-center justify-between gap-2 text-[12px]" style={{ color: "var(--ec-muted)" }}>
                  <span className="flex items-center gap-1.5">
                    {cleared
                      ? <CircleCheck className="h-4 w-4" style={{ color: "var(--ec-success)" }} />
                      : <Lock className="h-3.5 w-3.5" style={{ color: "var(--ec-gold)" }} />}
                    {cleared ? "时间元已还清" : "尚欠"}
                  </span>
                  <span className="ec-num shrink-0">订单号 {data.claim.orderNo}</span>
                </div>
                <div className="ec-num mt-1 text-[28px] font-bold leading-tight" style={{ color: tone }}>
                  {fmtAmount(gap)}
                  <span className="ml-1 text-sm font-semibold" style={{ color: "var(--ec-muted)" }}>时元</span>
                </div>
              </div>
              <div
                className="flex shrink-0 flex-col items-end justify-between border-l pl-4 text-right"
                style={{ borderColor: "var(--ec-border)" }}
              >
                <div className="-mt-0.5">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>公司贷出</div>
                  <div className="ec-num mt-1 text-[15px] font-bold leading-tight" style={{ color: "var(--ec-gold-strong)" }}>
                    {fmtAmount(data.claim.companyTime)}
                    <span className="ml-0.5 text-[11px] font-normal" style={{ color: "var(--ec-muted)" }}>时元</span>
                  </div>
                </div>
                <div className="-mb-0.5">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>客户已还</div>
                  <div className="ec-num mt-1 text-[15px] font-bold leading-tight">
                    {fmtAmount(data.claim.clientTime)}
                    <span className="ml-0.5 text-[11px] font-normal" style={{ color: "var(--ec-muted)" }}>时元</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 交易信息：开仓/平仓时间与价格、手续费（买卖各千分之一）、本单利润 */}
            {trade && (
              <div
                className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t pt-3"
                style={{ borderColor: "var(--ec-border)" }}
              >
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>开仓</div>
                  <div className="ec-num mt-0.5 text-[13px] font-semibold">{monthDayTime(trade.openAt)}</div>
                  <div className="ec-num text-[12px]" style={{ color: "var(--ec-gold-strong)" }}>{fmtAmount(trade.openPrice)} U</div>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>平仓</div>
                  {trade.closeAt != null ? (
                    <>
                      <div className="ec-num mt-0.5 text-[13px] font-semibold">{monthDayTime(trade.closeAt)}</div>
                      <div className="ec-num text-[12px]" style={{ color: "var(--ec-gold-strong)" }}>{trade.closePrice != null ? `${fmtAmount(trade.closePrice)} U` : "--"}</div>
                    </>
                  ) : (
                    <div className="mt-0.5 text-[13px]" style={{ color: "var(--ec-muted)" }}>未平仓</div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>手续费</div>
                  <div className="ec-num mt-0.5 text-[13px] font-semibold">−{fmtAmount(trade.buyFee + (trade.sellFee ?? 0))} U</div>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>本单利润</div>
                  {trade.profit != null ? (
                    <div className="ec-num mt-0.5 text-[13px] font-bold" style={{ color: trade.profit >= 0 ? "var(--ec-up)" : "var(--ec-down)" }}>
                      {trade.profit >= 0 ? "+" : ""}{fmtAmount(trade.profit)} U
                    </div>
                  ) : (
                    <div className="mt-0.5 text-[13px]" style={{ color: "var(--ec-muted)" }}>平仓后显示</div>
                  )}
                </div>
                <div className="col-span-2 text-[11px]" style={{ color: "var(--ec-muted)" }}>单位：时元，1 时元 = 1 U × 1 天</div>
              </div>
            )}
          </section>

          {/* 每日一行：公司贷出 − 已付 = 剩余欠 */}
          <section className="ec-panel overflow-hidden">
            <div
              className="ec-num grid grid-cols-[1fr_1.2fr_1.2fr_1.3fr] px-3 py-2 text-[11px] font-semibold"
              style={{ color: "var(--ec-muted)", borderBottom: "1px solid var(--ec-border)", backgroundColor: "var(--ec-surface-2)" }}
            >
              <span className="flex items-center">日期</span>
              <span className="flex items-center justify-end border-l pl-2" style={{ borderColor: "var(--ec-line-thin)" }}>公司贷出</span>
              <span className="flex items-center justify-end border-l pl-2" style={{ borderColor: "var(--ec-line-thin)" }}>客户已还</span>
              <span className="flex items-center justify-end border-l pl-2" style={{ borderColor: "var(--ec-line-thin)" }}>剩余欠</span>
            </div>
            {data.days.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px]" style={{ color: "var(--ec-muted)" }}>
                每天 00:00（北京时间）自动记账
              </div>
            ) : (
              <div>
                {data.days.map((d) => {
                  const paidToday = d.payAdd > 0;
                  return (
                    <div key={d.date}>
                      <div
                        className="ec-num grid grid-cols-[1fr_1.2fr_1.2fr_1.3fr] items-stretch px-3 py-1.5 text-[13px]"
                        style={{
                          borderTop: "1px solid var(--ec-border)",
                        }}
                      >
                        <div className="flex items-center font-semibold">{shortDay(d.date)}</div>
                        <div className="flex items-center justify-end border-l pl-2" style={{ borderColor: "var(--ec-line-thin)", color: "var(--ec-gold-strong)" }}>+{fmtAmount(d.companyAdd)}</div>
                        {/* 当天有还款：数字绿色 + 虚线，点虚线看当天还款多少 */}
                        <div
                          className="flex items-center justify-end border-l pl-2"
                          style={{
                            borderColor: "var(--ec-line-thin)",
                            color: paidToday ? "var(--ec-success)" : undefined,
                            fontWeight: paidToday ? 600 : undefined,
                          }}
                        >
                          {paidToday ? (
                            <button
                              type="button"
                              onClick={() => setTipDate(tipDate === d.date ? null : d.date)}
                              className="border-b border-dashed"
                              style={{ borderColor: "var(--ec-success-line)", color: "var(--ec-success)" }}
                              aria-label="查看当天还款金额"
                            >
                              {fmtAmount(d.clientAdd)}
                            </button>
                          ) : (
                            fmtAmount(d.clientAdd)
                          )}
                        </div>
                        <div
                          className="flex items-center justify-end border-l pl-2 font-bold"
                          style={{
                            borderColor: "var(--ec-line-thin)",
                            color: d.remaining <= 1e-9 ? "var(--ec-success)" : "var(--ec-text)",
                          }}
                        >
                          {fmtAmount(d.remaining)}
                        </div>
                      </div>
                      {paidToday && tipDate === d.date && (
                        <div
                          className="ec-num px-3 py-1.5 text-[12px] font-semibold"
                          style={{ backgroundColor: "var(--ec-success-soft)", color: "var(--ec-success)" }}
                        >
                          当天还款 +{fmtAmount(d.payAdd)} U
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </FullScreenSheet>
  );
}
