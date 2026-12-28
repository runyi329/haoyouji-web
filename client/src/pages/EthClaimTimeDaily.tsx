import { useState } from "react";
import { CircleAlert, CircleCheck, Lock } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { ErrorPanel, FullScreenSheet, LoadingPanel, fmtAmount } from "./EthClaimShared";
import { TimeSimulatorEntry } from "./EthClaimSimulator";

type MraDay = {
  date: string; low: number; dropPct: number; ratio: number; required: number;
  enough: boolean; shortfall: number; days: number; mode: string;
};

/** 按位数收字号：整数位超过 7 位时每多 1 位减 2px，避免换行（数字与千分位合计按字符算）。 */
function fitSize(text: string, base: number, min: number): number {
  const extra = Math.max(0, text.replace(/[.,\s]/g, "").replace(/^[+-]/, "").length - 7);
  return Math.max(min, base - extra * 2);
}

function pct(v: number, digits = 2): string {
  return `${(v * 100).toFixed(digits)}%`;
}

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

/** 点日期后面的 MRA 标签：在账本这一行下面展开当天最低价、跌破多少、保证金够不够、当天怎么算。 */
function MraDetail({ day, companyAdd }: { day: MraDay; companyAdd: number }) {
  const dropFloor = Math.floor(day.dropPct + 1e-9);
  const rows: [string, string, string?][] = [
    ["当天最低价", `${fmtAmount(day.low)} U`],
    ["跌破买入价", `${day.dropPct.toFixed(2)}%`, "var(--ec-down)"],
    ["首付比例要求", "10%"],
    ["当前首付比例", day.enough ? pct(Math.max(0, day.ratio)) : "不足", day.enough ? "var(--ec-success)" : "var(--ec-down)"],
  ];
  rows.push(["缺口", day.enough ? "0 U" : `${fmtAmount(day.shortfall)} U`, day.enough ? "var(--ec-success)" : undefined]);
  return (
    <div
      className="ec-num px-3 py-2.5 text-[12px]"
      style={{ backgroundColor: "var(--ec-surface-2)" }}
    >
      <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: "var(--ec-gold-strong)" }}>
        <span className="font-bold">MRA 实时保证金重估</span>
        <span style={{ color: "var(--ec-muted)" }}>保证金只影响后面的账</span>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5">
        {rows.map(([k, v, c]) => (
          <div key={k} className="flex items-center justify-between gap-2">
            <span style={{ color: "var(--ec-muted)" }}>{k}</span>
            <span className="font-semibold" style={{ color: c ?? "var(--ec-text)" }}>{v}</span>
          </div>
        ))}
      </div>
      {!day.enough && (
        <div className="mt-2 border-t pt-1.5 leading-6" style={{ borderColor: "var(--ec-border)" }}>
          <div className="text-[12px] font-semibold">当天补偿计算 <span style={{ color: "var(--ec-gold-strong)" }}>MRA 补偿值 {day.days}</span></div>
          <div className="font-semibold" style={{ color: "var(--ec-gold-strong)" }}>1 U × 1 天 × {day.days} = {day.days} 时元</div>
          {companyAdd > 0 && <div>当日贷出 = {fmtAmount(companyAdd)} 时元</div>}
        </div>
      )}
    </div>
  );
}

export function TimeDailySheet({ claimId, onClose }: { claimId: number | null; onClose: () => void }) {
  // 点还款日绿色数字，显示当天还款了多少。
  const [tipDate, setTipDate] = useState<string | null>(null);
  const [mraDate, setMraDate] = useState<string | null>(null);
  // 点“手工”标签：显示当天手工加时元的原因。
  const [manualDate, setManualDate] = useState<string | null>(null);
  const q = trpc.ethClaim.timeDaily.useQuery(
    { claimId: claimId ?? 1 },
    { enabled: claimId != null, refetchOnWindowFocus: false },
  );
  // 实时价格：持仓中显示浮动利润（与平仓弹窗口径一致）。
  const ov = trpc.ethClaim.overview.useQuery(undefined, {
    enabled: claimId != null,
    refetchOnWindowFocus: false,
    refetchInterval: 15_000,
  });
  const data = q.data;
  const mraDays = ((data as any)?.mraDays ?? []) as MraDay[];
  const mraMap = new Map(mraDays.map((m) => [m.date, m]));
  const dayRowMap = new Map((data?.days ?? []).map((x) => [x.date, x]));
  const daysMapCompanyAdd = (date: string) => dayRowMap.get(date)?.companyAdd ?? 0;
  const gap = data ? Math.max(0, data.claim.gap) : 0;
  const cleared = data ? gap <= 1e-9 && data.claim.fullPaidAt != null : false;
  const tone = cleared ? "var(--ec-success)" : "var(--ec-gold-strong)";
  const trade = (data as any)?.trade as {
    openAt: number; openPrice: number; closeAt: number | null; closePrice: number | null;
    buyFee: number; sellFee: number | null; profit: number | null;
  } | undefined;
  const livePrice = data
    ? Number(((data.claim.symbol === "SOL" ? (ov.data as any)?.sol?.price : (ov.data as any)?.price?.price) ?? 0))
    : 0;
  const liveProfit = trade && trade.closeAt == null && livePrice > 0 && data
    ? (livePrice - trade.openPrice) * data.claim.qty - trade.buyFee
    : null;
  return (
    <FullScreenSheet
      open={claimId != null}
      onClose={onClose}
      title="时间元账本"
      headerExtra={trade && trade.openPrice > 0 ? (
        <TimeSimulatorEntry
          defaultPrice={trade.openPrice}
          defaultPct={Number((data as any)?.claim?.entryPct ?? 0) > 0 ? Number((data as any).claim.entryPct) * 100 : undefined}
          startDays={trade.openAt ? Math.max(0, ((trade.closeAt ?? Date.now()) - trade.openAt) / 86400000) : 0}
          refLabel="开仓价"
          className="flex h-7 w-7 items-center justify-center rounded-full active:opacity-70"
        />
      ) : null}
    >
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
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-center justify-between gap-2 text-[12px]" style={{ color: "var(--ec-muted)" }}>
                  <span className="flex items-center gap-1.5">
                    {cleared
                      ? <CircleCheck className="h-4 w-4" style={{ color: "var(--ec-success)" }} />
                      : <Lock className="h-3.5 w-3.5" style={{ color: "var(--ec-gold)" }} />}
                    {cleared ? "时间元已还清" : "贷款"}
                  </span>
                  <span className="ec-num shrink-0">订单号 {data.claim.orderNo}</span>
                </div>
                <div className="ec-num mt-1 min-w-0 whitespace-nowrap overflow-visible font-bold leading-tight" style={{ color: tone }}>
                  <span style={{ fontSize: fitSize(fmtAmount(gap), 28, 18) }}>{fmtAmount(gap)}</span>
                  <span className="ml-1 text-sm font-semibold" style={{ color: "var(--ec-muted)" }}>时元</span>
                </div>
                <div className="mt-1 flex items-center gap-1 text-[11px]" style={{ color: "var(--ec-muted)" }}>
                  <CircleAlert className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--ec-gold)" }} />
                  1 时元 = 1 U × 1 天
                </div>
              </div>
              <div
                className="flex min-w-[118px] shrink-0 flex-col items-end justify-between border-l pl-4 text-right"
                style={{ borderColor: "var(--ec-border)" }}
              >
                <div className="-mt-0.5">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>贷款总额</div>
                  <div className="ec-num mt-1 whitespace-nowrap font-bold leading-tight" style={{ color: "var(--ec-gold-strong)" }}>
                    <span style={{ fontSize: fitSize(fmtAmount(data.claim.companyTime), 15, 11) }}>{fmtAmount(data.claim.companyTime)}</span>
                    <span className="ml-0.5 text-[11px] font-normal" style={{ color: "var(--ec-muted)" }}>时元</span>
                  </div>
                </div>
                <div className="-mb-0.5">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>已结清</div>
                  <div className="ec-num mt-1 whitespace-nowrap font-bold leading-tight">
                    <span style={{ fontSize: fitSize(fmtAmount(data.claim.clientTime), 15, 11) }}>{fmtAmount(data.claim.clientTime)}</span>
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
                  <div className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
                    <span className="text-[11px] shrink-0" style={{ color: "var(--ec-muted)" }}>开仓价</span>
                    <span className="ec-num truncate text-[11px]" style={{ color: "var(--ec-muted)" }}>{monthDayTime(trade.openAt)}</span>
                  </div>
                  <div className="ec-num mt-1 text-[13px] font-semibold">{fmtAmount(trade.openPrice)} U</div>
                </div>
                <div className="min-w-0">
                  <div className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
                    <span className="text-[11px] shrink-0" style={{ color: "var(--ec-muted)" }}>平仓价</span>
                    {trade.closeAt != null ? (
                      <span className="ec-num truncate text-[11px]" style={{ color: "var(--ec-muted)" }}>{monthDayTime(trade.closeAt)}</span>
                    ) : (
                      <span className="text-[11px]" style={{ color: "var(--ec-gold-strong)" }}>（持仓中）</span>
                    )}
                  </div>
                  {trade.closeAt != null ? (
                    <div className="ec-num mt-1 text-[13px] font-semibold">{trade.closePrice != null ? `${fmtAmount(trade.closePrice)} U` : "--"}</div>
                  ) : (
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="ec-num text-[13px] font-semibold">{livePrice > 0 ? `${fmtAmount(livePrice)} U` : "--"}</span>
                      <span className="text-[11px]" style={{ color: "var(--ec-muted)" }}>现价</span>
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>手续费</div>
                  <div className="ec-num mt-1 text-[13px] font-semibold">−{fmtAmount(trade.buyFee + (trade.sellFee ?? 0))} U</div>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>{trade.closeAt == null ? "未实现利润" : "利润"}</div>
                  {(trade.profit ?? liveProfit) != null ? (
                    <div className="ec-num mt-1 text-[13px] font-bold" style={{ color: (trade.profit ?? liveProfit)! >= 0 ? "var(--ec-up)" : "var(--ec-down)" }}>
                      {(trade.profit ?? liveProfit)! >= 0 ? "+" : ""}{fmtAmount((trade.profit ?? liveProfit)!)} U
                    </div>
                  ) : (
                    <div className="mt-1 text-[13px]" style={{ color: "var(--ec-muted)" }}>--</div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 每日一行：当日贷出 − 当日结清 = 剩余贷款 */}
          <section className="ec-panel overflow-hidden">
            <div
              className="ec-num grid grid-cols-[1fr_1.2fr_1.2fr_1.3fr] px-3 py-2 text-[11px] font-semibold"
              style={{ color: "var(--ec-muted)", borderBottom: "1px solid var(--ec-border)", backgroundColor: "var(--ec-surface-2)" }}
            >
              <span className="flex items-center">日期</span>
              <span className="flex items-center justify-end border-l pl-2" style={{ borderColor: "var(--ec-line-thin)" }}>当日贷出</span>
              <span className="flex items-center justify-end border-l pl-2" style={{ borderColor: "var(--ec-line-thin)" }}>当日结清</span>
              <span className="flex items-center justify-end border-l pl-2" style={{ borderColor: "var(--ec-line-thin)" }}>剩余时元</span>
            </div>
            {data.days.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px]" style={{ color: "var(--ec-muted)" }}>
                每天 00:00（北京时间）自动记账
              </div>
            ) : (
              <div>
                {data.days.map((d) => {
                  const paidToday = d.payAdd > 0;
                  if ((d as any).isManual) {
                    const noteOpen = manualDate === `${d.date}#${d.manualAdd}`;
                    return (
                      <div key={`${d.date}-manual`}>
                        <div
                          className="ec-num grid grid-cols-[1fr_1.2fr_1.2fr_1.3fr] items-stretch px-3 py-1.5 text-[13px]"
                          style={{ borderTop: "1px dashed var(--ec-gold)", backgroundColor: "var(--ec-gold-soft)" }}
                        >
                          <div className="flex min-w-0 items-center gap-1 whitespace-nowrap font-semibold">
                            <span className="shrink-0">{shortDay(d.date)}</span>
                            <button
                              type="button"
                              onClick={() => setManualDate(noteOpen ? null : `${d.date}#${d.manualAdd}`)}
                              className="shrink-0 rounded px-1 text-[10px] font-bold leading-4"
                              style={{ color: "var(--ec-gold-strong)", border: "1px solid var(--ec-gold)" }}
                              aria-label="查看手工时间元原因"
                            >
                              手工
                            </button>
                          </div>
                          <div className="flex items-center justify-end border-l pl-2" style={{ borderColor: "var(--ec-line-thin)", color: "var(--ec-gold-strong)" }}>+{fmtAmount(d.companyAdd)}</div>
                          <div className="flex items-center justify-end border-l pl-2" style={{ borderColor: "var(--ec-line-thin)", color: "var(--ec-muted)" }}>—</div>
                          <div className="flex items-center justify-end border-l pl-2 font-bold" style={{ borderColor: "var(--ec-line-thin)" }}>{fmtAmount(d.remaining)}</div>
                        </div>
                        {noteOpen && (
                          <div className="ec-num px-3 py-1.5 text-[12px] font-semibold" style={{ backgroundColor: "var(--ec-surface-2)", color: "var(--ec-gold-strong)" }}>
                            手工加时元 +{fmtAmount(d.manualAdd)}
                            {(d.manualNotes ?? []).length > 0 ? ` · ${(d.manualNotes ?? []).join("；")}` : ""}
                          </div>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div key={d.date}>
                      <div
                        className="ec-num grid grid-cols-[1fr_1.2fr_1.2fr_1.3fr] items-stretch px-3 py-1.5 text-[13px]"
                        style={{
                          borderTop: "1px solid var(--ec-border)",
                        }}
                      >
                        {mraMap.has(d.date) ? (
                          <div className="flex min-w-0 items-center gap-1 whitespace-nowrap font-semibold">
                            <span className="ec-num shrink-0">{d.date.slice(5, 10)}</span>
                            <button
                              type="button"
                              onClick={() => setMraDate(d.date)}
                              className="shrink-0 border-b border-dashed text-[10px] font-bold tracking-tight"
                              style={{ borderColor: "var(--ec-gold-strong)", color: "var(--ec-gold-strong)" }}
                              aria-label="查看当天 MRA 实时保证金重估"
                            >
                              MRA
                            </button>
                          </div>
                        ) : (
                          <div className="flex min-w-0 items-center whitespace-nowrap font-semibold">
                            <span className="shrink-0">{shortDay(d.date)}</span>
                          </div>
                        )}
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
                            color: d.companyAdd - d.clientAdd <= 1e-9 ? "var(--ec-success)" : "var(--ec-text)",
                          }}
                        >
                          {fmtAmount(d.companyAdd - d.clientAdd)}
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
      {mraMap.has(mraDate ?? "") && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 px-5" onClick={() => setMraDate(null)}>
          <div
            className="w-full max-w-sm overflow-hidden rounded-md border"
            style={{ borderColor: "var(--ec-gold)", backgroundColor: "var(--ec-surface, #fff)" }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between border-b px-3 py-2" style={{ borderColor: "var(--ec-border)", backgroundColor: "var(--ec-surface-2)" }}>
              <span className="ec-num text-[12px] font-semibold">{mraDate} 时间元账目</span>
              <button type="button" onClick={() => setMraDate(null)} className="rounded-[4px] border px-1.5 text-[12px]" style={{ borderColor: "var(--ec-border)", color: "var(--ec-muted)" }}>关闭</button>
            </div>
            <MraDetail day={mraMap.get(mraDate!)!} companyAdd={daysMapCompanyAdd(mraDate!)} />
            <div className="border-t px-3 py-2 text-[11px] leading-5" style={{ borderColor: "var(--ec-border)", color: "var(--ec-muted)" }}>
              MRA：当天最低价跌破买入价时，系统按实时价格重新评估首付比例；首付比例低于要求时，当天时元按 1 U × 1 天 × 天数 计算，并显示缺口 U。
            </div>
          </div>
        </div>
      )}
    </FullScreenSheet>
  );
}
