/**
 * T0GridLivePreview.tsx
 * 网格实时模拟（对齐交易所网格挂单页）：区间按等差分成 N 格，开始价以下每格挂买单、以上每格挂卖单；
 * 每格固定币量 = 有效资金 / 网格数 ÷ 开始价；跌穿买单即买入一格，涨穿卖单即卖出一格。
 * 做多网格开始时持币 = 卖单格数 × 每格币量；做空网格开始时全部 USDT。
 * 合约网格用合约（永续）价格，现货网格用现货价格。仅作策略模拟，不产生订单或流水。
 */
import { useEffect, useMemo, useRef, useState } from "react";

export type T0GridPreviewMode = "spot" | "contract";

export interface T0GridLivePreviewProps {
  mode: T0GridPreviewMode;
  direction: "long" | "short";
  leverage: number;
  rangeMin: number;
  rangeMax: number;
  count: number;
  capital: number;
  factor?: number;
  /** 实时价格：合约网格传合约（永续）价格，现货网格传现货价格。 */
  livePrice: number | null;
  /** 进场价：进场价以上档位按进场价建仓；未填时默认取打开表单时的实时价。 */
  entryPrice?: number | null;
  /** 单格买卖量（币）覆盖值；未填时按投入自动计算。 */
  perGridCoinOverride?: number | null;
}

interface Order {
  price: number;
  side: "buy" | "sell";
  filled: boolean;
}

/** 合约网格满仓保证金系数：OKX 做多网格跌到区间最低价时约 92.5%（两单实测 92.3% / 92.9%）。 */
export const T0_GRID_CONTRACT_FUND_FACTOR = 0.925;

const fmt2 = (n: number) => (Number.isFinite(n) ? n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "--");
const fmtPx = (n: number) => (Number.isFinite(n) ? n.toLocaleString("zh-CN", { maximumFractionDigits: n >= 100 ? 2 : 4 }) : "--");
const fmtQty = (n: number) => (Number.isFinite(n) ? n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : "--");
const formatSignedSmall = (n: number) => `${n >= 0 ? "+" : "-"}${fmt2(Math.abs(n))}`;
const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;

/** 等差网格：区间内生成“网格数 + 1”条价位线（含上下限）。 */
export function buildGridLines(rangeMin: number, rangeMax: number, count: number): { lines: number[]; stepSize: number } | null {
  if (!(rangeMin > 0) || !(rangeMax > rangeMin) || !Number.isSafeInteger(count) || count < 1) return null;
  // 与交易所一致：N 格 = N 个挂单 = 区间内 N+1 条价位线。
  const stepSize = (rangeMax - rangeMin) / count;
  const lines: number[] = [];
  for (let i = 0; i <= count; i += 1) {
    const p = rangeMin + i * stepSize;
    lines.push(stepSize >= 1 ? Number(p.toFixed(2)) : Number(p.toFixed(6)));
  }
  return { lines, stepSize };
}

export interface T0GridSimParams {
  mode: T0GridPreviewMode;
  direction: "long" | "short";
  leverage: number;
  rangeMin: number;
  rangeMax: number;
  count: number;
  /** 投入资金（合约网格为保证金，现货网格为本金）。 */
  capital: number;
  startPrice: number;
  marketPrice: number;
  /** 合约网格仓位系数，默认 0.925。 */
  factor?: number;
  /** 单格买卖量（币）覆盖值（OKX 单网格买卖量）；有效时直接使用。 */
  perGridCoin?: number | null;
}

export interface T0GridSimResult {
  effectiveLeverage: number;
  effectiveUsdt: number;
  marketPrice: number;
  stepSize: number;
  perGridUsdt: number;
  perGridCoin: number;
  initialCoin: number;
  coin: number;
  usdt: number;
  avgCost: number | null;
  value: number;
  pnl: number;
  pnlPct: number;
  /** 网格收益：已配对买卖穿越赚到的价差；未配对收益：持仓按均价计的浮动盈亏。 */
  gridProfit: number;
  unmatchedPnl: number;
  cycles: number;
  /** 预估强平价（全仓近似，维持保证金率约 0.55%）。 */
  liqPrice: number | null;
  startPrice: number;
  pendingBuys: number;
  pendingSells: number;
  filledBuys: number;
  filledSells: number;
  nextBuy: Order | null;
  nextSell: Order | null;
  distance: (p: number) => number;
  windowBuys: Order[];
  windowSells: Order[];
  total: number;
}

/**
 * 网格实时模拟（只看现价，与开始价无关）：
 * 现价以下的档位视为已买入（做多持有），现价以上的档位视为已卖出（挂卖单待成交）；
 * 价格涨跌时，持仓量 = 已买入档数 × 每格币量，随现价实时增减。
 */
/**
 * OKX 等差现货网格单格买卖量（由 OKX 实盘参数倒推，误差 <0.02%）：
 * 单格 = 投入 ÷ (卖出档数 × 进场价 + 下方买入档位价格之和)。
 * 进场价所在小区间的上下两条线不挂单（对应 OKX 示例 60,100 时卖单从 62,000、买单到 60,000）。
 */
export function okxSpotGridPerGridCoin(input: { rangeMin: number; rangeMax: number; count: number; capital: number; startPrice: number }): number | null {
  const { rangeMin, rangeMax, count, capital } = input;
  const grid = buildGridLines(rangeMin, rangeMax, count);
  if (!grid || !(capital > 0)) return null;
  const p0 = input.startPrice > rangeMax ? rangeMax : input.startPrice < rangeMin ? rangeMin : input.startPrice;
  const lines = grid.lines;
  const step = grid.stepSize;
  let lower = lines[0];
  for (const line of lines) if (line <= p0 + step / 1000) lower = line;
  const upper = lower + step;
  const buySum = lines.filter((line) => line <= lower + step / 1000).reduce((sum, line) => sum + line, 0);
  const sellCount = lines.filter((line) => line >= upper + step - step / 1000).length;
  if (sellCount <= 0) return capital / count / p0;
  const denom = sellCount * p0 + buySum;
  return denom > 0 ? capital / denom : null;
}

export function simulateT0Grid(params: T0GridSimParams): T0GridSimResult | null {
  const { mode, direction, leverage, rangeMin, rangeMax, count, capital, marketPrice: rawMarket } = params;
  const factor = Number.isFinite(params.factor) && (params.factor as number) > 0 && (params.factor as number) <= 1 ? (params.factor as number) : T0_GRID_CONTRACT_FUND_FACTOR;
  const grid = buildGridLines(rangeMin, rangeMax, count);
  const entryPrice = params.startPrice;
  const marketPrice = rawMarket > 0 ? rawMarket : entryPrice;
  if (!grid || !(capital > 0) || !(entryPrice > 0) || !(marketPrice > 0)) return null;
  const effectiveLeverage = mode === "contract" ? Math.max(1, leverage || 1) : 1;
  // 每格数量 = 入账数量 ÷ 格数；投入 × 杠杆 × 仓位系数 ÷ 格数 ÷ 区间最低价（做空对称用区间最高价）。
  const sizingPrice = direction === "long" ? rangeMin : rangeMax;
  const perGridCoin = mode === "contract"
    ? (capital * effectiveLeverage * factor) / count / sizingPrice
    : (okxSpotGridPerGridCoin({ rangeMin, rangeMax, count, capital, startPrice: entryPrice }) ?? capital / count / entryPrice);
  const perGridOverride = params.perGridCoin !== undefined && params.perGridCoin !== null && Number.isFinite(Number(params.perGridCoin)) && Number(params.perGridCoin) > 0
    ? Number(params.perGridCoin)
    : null;
  const perGridUsdt = (perGridOverride ?? perGridCoin) * sizingPrice;
  const eff = perGridCoin * count * sizingPrice;
  const nearestLine = grid.lines.reduce((best, line) => (Math.abs(line - entryPrice) < Math.abs(best - entryPrice) ? line : best), grid.lines[0]);
  const orderLines = grid.lines.filter((line) => line !== nearestLine);
  const buyLines = orderLines.filter((line) => line < marketPrice).sort((a, b) => b - a);
  const sellLines = orderLines.filter((line) => line > marketPrice).sort((a, b) => a - b);
  const buys: Order[] = buyLines.map((price) => ({ price, side: "buy" as const, filled: false }));
  const sells: Order[] = sellLines.map((price) => ({ price, side: "sell" as const, filled: false }));
  // 做多：进场价以上的档位按进场价建仓；价格跌破后，逐档按该档价位买入。
  // 做空：进场价以下的档位按进场价卖出建仓；价格涨破后，逐档按该档价位买回。
  const heldLines: number[] = direction === "long" ? sellLines : buyLines;
  const costOf = (line: number) => (direction === "long"
    ? (line > entryPrice ? entryPrice : line)
    : (line < entryPrice ? entryPrice : line));
  const gridCoin = perGridOverride ?? perGridCoin;
  const coin = gridCoin * heldLines.length;
  const spent = gridCoin * heldLines.reduce((sum, line) => sum + costOf(line), 0);
  const avgCost = coin > 0 ? spent / coin : null;
  const value = coin * marketPrice;
  const pnl = value - spent;
  // 合约网格持 U 显示保证金权益（投入 + 浮动盈亏）；现货网格显示剩余本金。
  const usdt = mode === "contract" ? capital + pnl : capital - spent;
  const liqBase = avgCost ?? entryPrice;
  const liqPrice = direction === "long"
    ? liqBase * (1 - 1 / effectiveLeverage + 0.0055)
    : liqBase * (1 + 1 / effectiveLeverage - 0.0055);
  return {
    gridProfit: 0, unmatchedPnl: pnl, cycles: 0, liqPrice, startPrice: entryPrice,
    effectiveLeverage, effectiveUsdt: eff, marketPrice, stepSize: grid.stepSize, perGridUsdt, perGridCoin: gridCoin, initialCoin: direction === "long" ? perGridCoin * orderLines.filter((l) => (direction === "long" ? l > entryPrice : l < entryPrice)).length : 0,
    coin, usdt, avgCost, value, pnl, pnlPct: capital > 0 ? (pnl / capital) * 100 : 0,
    pendingBuys: buys.length, pendingSells: sells.length, filledBuys: direction === "long" ? sells.length : 0, filledSells: direction === "long" ? 0 : buys.length,
    nextBuy: buys[0] ?? null, nextSell: sells[0] ?? null,
    distance: (p: number) => ((p - marketPrice) / marketPrice) * 100,
    windowBuys: buys.slice(0, 12),
    windowSells: sells.slice(0, 12),
    total: orderLines.length,
  };
}

export function T0GridLivePreview(props: T0GridLivePreviewProps) {
  const { mode, direction, leverage, rangeMin, rangeMax, count, capital, factor, livePrice, entryPrice: entryPriceProp, perGridCoinOverride, symbol = "ETH" } = props;
  const grid = useMemo(() => buildGridLines(rangeMin, rangeMax, count), [rangeMin, rangeMax, count]);
  const configKey = `${direction}|${rangeMin}|${rangeMax}|${count}`;
  const [startPrice, setStartPrice] = useState<number | null>(null);
  const startRef = useRef<{ key: string; price: number } | null>(null);

  useEffect(() => {
    if (!grid) return;
    const live = livePrice && Number.isFinite(livePrice) && livePrice > 0 ? livePrice : null;
    if (!live) return;
    if (startRef.current?.key !== configKey) {
      startRef.current = { key: configKey, price: live };
      setStartPrice(live);
    }
  }, [configKey, grid, livePrice]);
  // 管理员填写进场价后以进场价为准，否则沿用打开表单时的实时价。
  const manualEntry = entryPriceProp !== undefined && entryPriceProp !== null && Number(entryPriceProp) > 0 ? Number(entryPriceProp) : null;

  const effectiveLeverage = mode === "contract" ? Math.max(1, leverage || 1) : 1;
  const eff = capital > 0 ? capital * effectiveLeverage : 0;
  const priceLabel = mode === "contract" ? "标记价格" : "现货价格";

  const effectiveEntry = manualEntry ?? startPrice;
  const sim = useMemo(() => (effectiveEntry
    ? simulateT0Grid({ mode, direction, leverage, rangeMin, rangeMax, count, capital, factor, perGridCoin: perGridCoinOverride, startPrice: effectiveEntry, marketPrice: livePrice && livePrice > 0 ? livePrice : effectiveEntry })
    : null), [capital, count, direction, factor, leverage, livePrice, mode, rangeMax, rangeMin, effectiveEntry, perGridCoinOverride]);

  if (!grid) {
    return (
      <div className="mt-3 rounded-lg border border-dashed border-cyan-200 bg-white px-3 py-3 text-[11px] text-cyan-800">
        填写区间上下限和网格数量后，这里会按实时价显示网格挂单。
      </div>
    );
  }
  if (!sim) {
    return (
      <div className="mt-3 rounded-lg border border-cyan-200 bg-white p-3">
        <div className="text-[11px] font-semibold text-cyan-900">网格挂单</div>
        <div className="mt-2 text-[11px] text-cyan-800">{!(capital > 0) ? "填写投入资金后自动计算每格买卖量。" : "等待实时价，稍候自动开始模拟。"}</div>
      </div>
    );
  }

  const pnlColor = sim.pnl >= 0 ? "text-rose-600" : "text-emerald-600";
  const pnlPct = eff > 0 ? (sim.pnl / eff) * 100 : 0;
  const totalPending = sim.pendingBuys + sim.pendingSells;
  const buyWidth = totalPending > 0 ? (sim.pendingBuys / totalPending) * 100 : 50;
  const next = sim.nextBuy && (!sim.nextSell || sim.nextBuy.price >= sim.marketPrice)
    ? { o: sim.nextBuy, label: "下一档买入" }
    : sim.nextSell ? { o: sim.nextSell, label: "下一档卖出" } : null;

  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-cyan-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-cyan-100 bg-cyan-50/70 px-3 py-2">
        <span className="text-[11px] font-semibold text-cyan-900">网格挂单（{sim.total}）</span>
        <span className="text-[10px] font-medium text-cyan-700">
          {mode === "contract" ? `${symbol}USDT 永续` : `${symbol}USDT 现货`} · {direction === "long" ? "做多" : "做空"}
          {mode === "contract" ? ` ${effectiveLeverage}×` : ""} · 等差 {fmtPx(grid.stepSize)}
        </span>
      </div>
      <div className="px-3 pb-2 pt-2.5 text-[11px] tabular-nums">
        <div className="flex items-start justify-between gap-3">
          <div><div className="text-[10px] text-slate-400">名义持仓 (USDT)</div><div className="mt-0.5 font-semibold text-slate-800">{fmt2(eff)}</div></div>
          <div className="text-right"><div className="text-[10px] text-slate-400">持仓涨跌 (USDT)</div><div className={`mt-0.5 text-sm font-bold ${pnlColor}`}>{sim.pnl >= 0 ? "+" : "-"}{fmt2(Math.abs(sim.pnl))} <span className="text-xs">({fmtPct(pnlPct)})</span></div></div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-x-2">
          <div className="min-w-0"><div className="text-[10px] text-slate-400">持币均价</div><div className="whitespace-nowrap font-semibold text-slate-800">{sim.avgCost === null ? "--" : fmtPx(sim.avgCost)}</div></div>
          <div className="min-w-0"><div className="text-[10px] text-slate-400">进场价</div><div className="whitespace-nowrap font-semibold text-slate-800">{fmtPx(sim.startPrice)}</div></div>
          <div className="min-w-0 text-right"><div className="text-[10px] text-slate-400">挂单数</div><div className="whitespace-nowrap font-semibold text-slate-800">{sim.total}</div></div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-x-2">
          <div className="min-w-0"><div className="text-[10px] text-slate-400">当前价格</div><div className="whitespace-nowrap font-semibold text-slate-800">{fmtPx(sim.marketPrice)}</div></div>
          <div className="min-w-0 text-center"><div className="text-[10px] text-slate-400">进场价</div><div className="whitespace-nowrap font-semibold text-slate-800">{fmtPx(sim.startPrice)}</div></div>
          <div className="min-w-0 text-right"><div className="text-[10px] text-slate-400">预估强平价</div><div className="whitespace-nowrap font-semibold text-slate-800">{mode === "contract" && sim.liqPrice ? fmtPx(sim.liqPrice) : "--"}</div></div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-x-2">
          <div className="min-w-0"><div className="text-[10px] text-slate-400">持仓量 ({symbol})</div><div className="whitespace-nowrap font-semibold text-slate-800">{fmtQty(sim.coin)}</div></div>
          <div className="min-w-0 text-center"><div className="text-[10px] text-slate-400">持仓价值 (USDT)</div><div className="whitespace-nowrap font-semibold text-slate-800">{fmt2(sim.value)}</div></div>
          <div className="min-w-0 text-right"><div className="text-[10px] text-slate-400">{mode === "contract" ? "保证金权益" : "剩余 USDT"}</div><div className="whitespace-nowrap font-semibold text-slate-800">{fmt2(sim.usdt)}</div></div>
        </div>
      </div>
      <div className="mx-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] tabular-nums">
        <div className="flex items-center justify-between"><span className="text-slate-400">市场价</span><span className="font-semibold text-slate-700">{fmtPx(sim.marketPrice)}</span></div>
        <div className="mt-1 flex items-center justify-between"><span className="text-slate-400">单网格买卖量</span><span className="font-semibold text-slate-700">{fmtQty(sim.perGridCoin)} {symbol} <span className="text-[10px] text-slate-400">≈ {fmt2(sim.perGridUsdt)} U</span></span></div>
        {next && (
          <div className={`mt-1 flex items-center justify-between font-semibold ${next.o.side === "buy" ? "text-emerald-600" : "text-rose-600"}`}>
            <span>{next.label}</span>
            <span>{fmtPx(next.o.price)} <span className="text-[10px] font-medium">{fmtPct(sim.distance(next.o.price))}</span> · {fmtQty(sim.perGridCoin)} {symbol}</span>
          </div>
        )}
      </div>
      <div className="mt-2.5 px-3">
        <div className="flex h-5 overflow-hidden rounded-full text-[10px] font-semibold text-white">
          <div className="flex items-center justify-center bg-rose-500" style={{ width: `${buyWidth}%` }}>买单 {sim.pendingBuys}</div>
          <div className="flex items-center justify-center bg-emerald-500" style={{ width: `${100 - buyWidth}%` }}>卖单 {sim.pendingSells}</div>
        </div>
        <div className="mt-1 text-[9px] text-slate-400">持币档位 {sim.filledBuys} 档 · 空档 {sim.pendingSells} 档</div>
      </div>
      <div className="mt-2 grid grid-cols-[auto_1fr_1fr_1fr_1fr_1fr_auto] items-center gap-x-1.5 px-3 pb-1 text-[10px] tabular-nums">
        <span className="text-slate-400"> </span>
        <span className="text-center text-slate-400">委托价</span>
        <span className="text-center text-slate-400">距离成交</span>
        <span className="text-center text-slate-400"> </span>
        <span className="text-center text-slate-400">距离成交</span>
        <span className="text-center text-slate-400">委托价</span>
        <span> </span>
        {Array.from({ length: 12 }).map((_, i) => {
          const b = sim.windowBuys[i];
          const s = sim.windowSells[i];
          return (
            <div key={i} className="contents">
              <span className="w-4 text-right font-semibold text-rose-500">{b ? i + 1 : ""}</span>
              <span className="py-[3px] text-center font-semibold text-rose-500">{b ? fmtPx(b.price) : ""}</span>
              <span className="py-[3px] text-center text-slate-600">{b ? fmtPct(sim.distance(b.price)) : ""}</span>
              <span className="py-[3px] text-center text-slate-300">|</span>
              <span className="py-[3px] text-center text-slate-600">{s ? fmtPct(sim.distance(s.price)) : ""}</span>
              <span className="py-[3px] text-center font-semibold text-emerald-600">{s ? fmtPx(s.price) : ""}</span>
              <span className="w-4 font-semibold text-emerald-600">{s ? i + 1 : ""}</span>
            </div>
          );
        })}
      </div>
      <div className="border-t border-cyan-100 px-3 py-1.5 text-[10px] leading-4 text-slate-400">
        {direction === "long" ? "做多：进场价以上档位按进场价建仓，跌破后逐档买入；" : "做空：进场价以下档位按进场价建仓，涨破后逐档买回；"}盈亏 = 持币 ×（现价 − 持币均价）。
        {mode === "contract" ? "合约按杠杆放大资金，未计资金费、手续费与强平。" : "现货无杠杆，未计手续费。"}
      </div>
    </div>
  );
}
