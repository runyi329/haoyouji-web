/**
 * CryptoPrediction.tsx
 * 布局：
 *   顶部导航栏（返回 + 币种名）
 *   K 线图区域（固定，不随 Tab 切换）
 *   两个业务入口：谷底增筹 / 融资付息
 */
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { FunderOrderCard } from "@/components/FunderOrderCard";
import { FunderOrderCardV2Silver, FunderLenderCardSilver } from "@/components/FunderOrderCardV2";
import { OkxCommissionPreview } from "@/components/OkxCommissionPreview";
import { useRoute, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { getAfManagementFeeStartAt } from "@shared/af-management-fee-start";
import { AF_5X_MARKET_PRICE_LIMIT, AF_5X_MULTIPLIER, AF_5X_MANAGEMENT_ANNUAL_RATE, AF_5X_HANDLING_RATE, isFiveXOrderType } from "@shared/af-five-x";
import {
  ChevronLeft, RefreshCw, TrendingUp, TrendingDown, Bitcoin,
  AlertCircle, WifiOff, CheckCircle2, Circle, Loader2, Users,
  Wallet, ChevronDown, ChevronUp, ChevronsUpDown, Search, XCircle,
} from "lucide-react";
import { toast } from "sonner";

// 与资金方订单页复用同一份只读 T+0 视图，避免普通成员与资金方出现两套口径。
const T0Journal = React.lazy(() => import("./T0Journal").then(module => ({ default: module.T0JournalView })));

// ─── 币种配置 ──────────────────────────────────────────────────
// 委买价格档位（低于市价，抄底用）
const BUY_PRICE_OPTIONS: Record<string, number[]> = {
  BTC: [70000, 69000, 68000, 67000, 66000, 65000, 64000, 63000, 62000, 61000, 60000, 59000, 58000, 57000, 56000, 55000, 54000, 53000, 52000, 51000, 50000],
  ETH: [2500, 2400, 2300, 2200, 2150, 2100, 2050, 2000, 1950, 1900, 1850, 1800, 1750, 1700, 1650, 1600, 1550, 1500, 1450, 1400, 1350, 1300],
  SOL: [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50],
};

// 委卖价格档位（高于市价，止盈用）
const SELL_PRICE_OPTIONS: Record<string, number[]> = {
  BTC: [100000, 99000, 98000, 97000, 96000, 95000, 94000, 93000, 92000, 91000, 90000, 89000, 88000, 87000, 86000, 85000, 84000, 83000, 82000, 81000, 80000, 79000, 78000, 77000, 76000, 75000],
  ETH: [5000, 4900, 4800, 4700, 4600, 4500, 4400, 4300, 4200, 4100, 4000, 3900, 3800, 3700, 3600, 3500, 3400, 3300, 3200, 3100, 3000, 2900, 2800, 2700, 2600, 2500, 2400, 2300, 2200, 2100, 2000],
  SOL: [150, 145, 140, 135, 130, 125, 120, 115, 110, 105, 100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50],
};

// 高级委托仅支持 ETH 的三档固定委托价。
const ADVANCED_ETH_PRICE_OPTIONS = [2200, 2100, 2000] as const;

const COIN_CONFIG: Record<string, {
  symbol: string; name: string; fullName: string; color: string; imgUrl: string;
}> = {
  BTC: {
    symbol: "BTCUSDT", name: "BTC", fullName: "比特币", color: "#F7931A",
    imgUrl: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/btc-official.png",
  },
  ETH: {
    symbol: "ETHUSDT", name: "ETH", fullName: "以太坊", color: "#627EEA",
    imgUrl: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/eth-official.png",
  },
  SOL: {
    symbol: "SOLUSDT", name: "SOL", fullName: "索拉纳", color: "#9945FF",
    imgUrl: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/sol-official.png",
  },
};

const INTERVALS = [
  { label: "15m", value: "15m" },
  { label: "1H", value: "1h" },
  { label: "4H", value: "4h" },
  { label: "1D", value: "1d" },
  { label: "1W", value: "1w" },
];

interface KlineBar {
  openTime: number; open: number; high: number; low: number; close: number; volume: number;
}

// ─── Canvas K 线图 ─────────────────────────────────────────────
function KlineChart({ bars, coinColor }: { bars: KlineBar[]; coinColor: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || bars.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const prices = bars.flatMap((b) => [b.high, b.low]);
    const minP = Math.min(...prices), maxP = Math.max(...prices);
    const range = maxP - minP || 1;
    const padL = 4, padR = 4, padT = 8, padB = 8;
    const chartW = W - padL - padR, chartH = H - padT - padB;
    const barW = Math.max(1, chartW / bars.length);
    const gap = Math.max(0.5, barW * 0.15);
    const bodyW = Math.max(1, barW - gap * 2);
    const toY = (p: number) => padT + chartH - ((p - minP) / range) * chartH;
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 0.5;
    for (let i = 1; i <= 3; i++) {
      const y = padT + (chartH / 4) * i;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    }
    bars.forEach((bar, i) => {
      const x = padL + i * barW;
      const isUp = bar.close >= bar.open;
      const color = isUp ? "#26a69a" : "#ef5350";
      ctx.strokeStyle = color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + barW / 2, toY(bar.high)); ctx.lineTo(x + barW / 2, toY(bar.low)); ctx.stroke();
      ctx.fillStyle = color;
      const bodyTop = Math.min(toY(bar.open), toY(bar.close));
      const bodyH = Math.max(1, Math.abs(toY(bar.open) - toY(bar.close)));
      ctx.fillRect(x + gap, bodyTop, bodyW, bodyH);
    });
    const last = bars[bars.length - 1];
    const lastY = toY(last.close);
    ctx.strokeStyle = last.close >= last.open ? "#26a69a" : "#ef5350";
    ctx.lineWidth = 0.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(padL, lastY); ctx.lineTo(W - padR, lastY); ctx.stroke();
    ctx.setLineDash([]);
  }, [bars, coinColor]);
  return <canvas ref={canvasRef} width={360} height={160} className="w-full" style={{ height: 160 }} />;
}

// ─── 工具函数 ──────────────────────────────────────────────────
// 整数型币种（单价较低，通常以整数计量）
const INTEGER_COINS_FIN = new Set(['SUI', 'ONDO', 'LOD', 'ENA', 'ARKM', 'AAVE']);

// ─── 美股辅助函数 ─────────────────────────────────────────────
// 美股七姐妹标识
const US_STOCK_KEYS = new Set(['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA', 'TSLA', 'META']);

// 美国法定节假日（2024~2026年，格式 YYYY-MM-DD，均为美东时间）
const US_HOLIDAYS = new Set([
  // 2024
  '2024-01-01','2024-01-15','2024-02-19','2024-03-29','2024-05-27',
  '2024-06-19','2024-07-04','2024-09-02','2024-11-28','2024-12-25',
  // 2025
  '2025-01-01','2025-01-20','2025-02-17','2025-04-18','2025-05-26',
  '2025-06-19','2025-07-04','2025-09-01','2025-11-27','2025-12-25',
  // 2026
  '2026-01-01','2026-01-19','2026-02-16','2026-04-03','2026-05-25',
  '2026-06-19','2026-07-03','2026-09-07','2026-11-26','2026-12-25',
]);

/** 判断给定日期（YYYY-MM-DD）是否为美股交易日（周一~周五且非节假日） */
function isUSTradingDay(dateStr: string): boolean {
  const d = new Date(dateStr + 'T12:00:00Z');
  const dow = d.getUTCDay(); // 0=周日, 6=周六
  if (dow === 0 || dow === 6) return false;
  if (US_HOLIDAYS.has(dateStr)) return false;
  return true;
}

/** 判断给定时间是否处于美国夏令时（3月第2个周日 ~ 11月第1个周日） */
function isUSDST(date: Date): boolean {
  const y = date.getUTCFullYear();
  // 3月第2个周日（美东 02:00 切换，UTC 07:00）
  const mar = new Date(Date.UTC(y, 2, 1));
  const marDow = mar.getUTCDay();
  const dstStart = new Date(Date.UTC(y, 2, (7 - marDow + 7) % 7 + 8, 7, 0, 0));
  // 11月第1个周日（美东 02:00 切换，UTC 06:00）
  const nov = new Date(Date.UTC(y, 10, 1));
  const novDow = nov.getUTCDay();
  const dstEnd = new Date(Date.UTC(y, 10, (7 - novDow) % 7 + 1, 6, 0, 0));
  return date >= dstStart && date < dstEnd;
}

/** 获取下一个美股交易日（YYYY-MM-DD），从 fromDate 的次日起算 */
function getNextUSTradingDay(fromDate: Date): string {
  const d = new Date(fromDate);
  d.setUTCDate(d.getUTCDate() + 1);
  for (let i = 0; i < 10; i++) {
    const s = d.toISOString().slice(0, 10);
    if (isUSTradingDay(s)) return s;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d.toISOString().slice(0, 10);
}

/** 获取美股下单截止时间（北京时间）：夏令时 21:29，冬令时 22:29 */
function getUSMarketCutoff(now: Date): { hour: number; minute: number } {
  return isUSDST(now) ? { hour: 21, minute: 29 } : { hour: 22, minute: 29 };
}

// ─── 历史概率数据（基于 Binance 全量日线，2017~2026，3164天）────
// 历史概率数据：各区间在所有时段切片（近1月~近12月+近1~5年+全量）中的最高命中概率
// 历史概率数据：基于数据库crypto_klines日线数据
// 口径：(close-open)/open * 100（当日开收比），统一口径，无隔夜涨跌
// 窗口：近1月~近12月 + 近1年~近5年 + 全量，共18个切片，取最优命中概率
// 最后更新：2026-04-17
const HIST_PROB: Record<string, { up: number[]; down: number[] }> = {
  // BTC: 3163根日线，最优概率（18切片取最大值，6位精度）
  BTC: {
    up:   [0.148148, 0.087719, 0.04521, 0.074074, 0.037037, 0.035088, 0.009801, 0.006323, 0.006661, 0.005691, 0.002845, 0.011494],
    down: [0.172414, 0.090395, 0.111111, 0.022989, 0.018969, 0.014227, 0.006007, 0.006007, 0.003162, 0.002845, 0.001647, 0.001176],
  },
  // ETH: 3163根日线，最优概率（18切片取最大值，6位精度）
  ETH: {
    up:   [0.110041, 0.111111, 0.056699, 0.040468, 0.028249, 0.037037, 0.020408, 0.037037, 0.007588, 0.006007, 0.017544, 0.011494],
    down: [0.105263, 0.111111, 0.074074, 0.091954, 0.037037, 0.020408, 0.022989, 0.010117, 0.011494, 0.005142, 0.003162, 0.003745],
  },
  // AAPL: 11427根日线，最优概率（18切片取最大值，6位精度）
  AAPL: {
    up:   [0.163347, 0.071429, 0.05, 0.018465, 0.010151, 0.006126, 0.002275, 0.001925, 0.0007, 0.000788, 0.000175, 0.00035],
    down: [0.15, 0.069922, 0.03448, 0.017327, 0.016393, 0.003763, 0.0021, 0.001575, 0.000525, 0.000788, 0.000175, 0.000088],
  },
  // MSFT: 10101根日线，最优概率（18切片取最大值，6位精度）
  MSFT: {
    up:   [0.166667, 0.071429, 0.05, 0.010791, 0.005346, 0.002574, 0.001485, 0.000797, 0.000792, 0.002, 0.000099, 0],
    down: [0.25, 0.1, 0.022869, 0.007227, 0.004356, 0.001188, 0.00099, 0.000495, 0.000099, 0.000099, 0, 0],
  },
  // GOOGL: 5449根日线，最优概率（18切片取最大值，6位精度）
  GOOGL: {
    up:   [0.25, 0.1, 0.05, 0.02381, 0.002, 0.016393, 0.000367, 0.000367, 0.002, 0, 0, 0],
    down: [0.170732, 0.1, 0.020717, 0.009901, 0.002936, 0.000184, 0.004016, 0.000367, 0.000184, 0, 0, 0],
  },
  // AMZN: 7275根日线，最优概率（18切片取最大值，6位精度）
  AMZN: {
    up:   [0.357143, 0.071429, 0.05, 0.019794, 0.010584, 0.007423, 0.005223, 0.004399, 0.002612, 0.001649, 0.002, 0.001649],
    down: [0.148515, 0.081301, 0.05, 0.017457, 0.012784, 0.006186, 0.004811, 0.003574, 0.001787, 0.0011, 0.001512, 0.000825],
  },
  // NVDA: 6850根日线，最优概率（18切片取最大值，6位精度）
  NVDA: {
    up:   [0.214286, 0.1, 0.050898, 0.05, 0.013577, 0.009781, 0.007007, 0.00438, 0.003212, 0.001898, 0.002336, 0.000438],
    down: [0.154472, 0.15, 0.048947, 0.028759, 0.01708, 0.012555, 0.009901, 0.006, 0.00292, 0.002044, 0.000584, 0.000292],
  },
  // TSLA: 3974根日线，最优概率（18切片取最大值，6位精度）
  TSLA: {
    up:   [0.168317, 0.119048, 0.056225, 0.033932, 0.028942, 0.05, 0.012, 0.004016, 0.00332, 0.002988, 0.002, 0.000664],
    down: [0.166667, 0.2, 0.05914, 0.04065, 0.05, 0.009462, 0.009106, 0.003097, 0.004, 0.000755, 0.004016, 0.002],
  },
  // META: 3497根日线，最优概率（18切片取最大值，6位精度）
  META: {
    up:   [0.169108, 0.098361, 0.028552, 0.05, 0.007984, 0.002994, 0.001328, 0.000797, 0, 0, 0.000286, 0],
    down: [0.1625, 0.065574, 0.029216, 0.012974, 0.006375, 0.05, 0.000858, 0.000286, 0.000286, 0, 0, 0],
  },
  // SOL: 暂用ETH数据代替
  SOL: {
    up:   [0.110041, 0.111111, 0.056699, 0.040468, 0.028249, 0.037037, 0.020408, 0.037037, 0.007588, 0.006007, 0.017544, 0.011494],
    down: [0.105263, 0.111111, 0.074074, 0.091954, 0.037037, 0.020408, 0.022989, 0.010117, 0.011494, 0.005142, 0.003162, 0.003745],
  },
};
// 全局概率（全量数据固定赔率，口径同上）
const GLOBAL_PROB: Record<string, { up: number[]; down: number[] }> = {
  BTC: {
    up:   [0.12172, 0.06987, 0.04521, 0.03288, 0.018653, 0.008852, 0.009801, 0.006323, 0.006639, 0.005691, 0.002845, 0.001581],
    down: [0.108441, 0.062915, 0.044894, 0.021815, 0.018969, 0.014227, 0.006007, 0.006007, 0.003162, 0.002845, 0.001581, 0.000948],
  },
  ETH: {
    up:   [0.098324, 0.071135, 0.054063, 0.040468, 0.025609, 0.023396, 0.013911, 0.010749, 0.007588, 0.006007, 0.005691, 0.003162],
    down: [0.100221, 0.072716, 0.053114, 0.032564, 0.022447, 0.017072, 0.016124, 0.010117, 0.003794, 0.004742, 0.003162, 0.003162],
  },
  AAPL: {
    up:   [0.123479, 0.062134, 0.031329, 0.018465, 0.010151, 0.006126, 0.002275, 0.001925, 0.0007, 0.000788, 0.000175, 0.00035],
    down: [0.124092, 0.069922, 0.03448, 0.017327, 0.009801, 0.003763, 0.0021, 0.001575, 0.000525, 0.000788, 0.000175, 0.000088],
  },
  MSFT: {
    up:   [0.141174, 0.055539, 0.024552, 0.010791, 0.005346, 0.002574, 0.001485, 0.000297, 0.000792, 0.000495, 0.000099, 0],
    down: [0.128007, 0.054351, 0.022869, 0.007227, 0.004356, 0.001188, 0.00099, 0.000495, 0.000099, 0.000099, 0, 0],
  },
  GOOGL: {
    up:   [0.145531, 0.044962, 0.014131, 0.006056, 0.001468, 0.001835, 0.000367, 0.000367, 0.000184, 0, 0, 0],
    down: [0.130116, 0.041292, 0.01615, 0.007891, 0.002936, 0.000184, 0.001101, 0.000367, 0.000184, 0, 0, 0],
  },
  AMZN: {
    up:   [0.135808, 0.06433, 0.032852, 0.019794, 0.010584, 0.007423, 0.005223, 0.004399, 0.002612, 0.001649, 0.001375, 0.001649],
    down: [0.127835, 0.061993, 0.035601, 0.017457, 0.012784, 0.006186, 0.004811, 0.003574, 0.001787, 0.0011, 0.001512, 0.000825],
  },
  NVDA: {
    up:   [0.127591, 0.07854, 0.044672, 0.026423, 0.013577, 0.009781, 0.007007, 0.00438, 0.003212, 0.001898, 0.002336, 0.000438],
    down: [0.12438, 0.073869, 0.047153, 0.028759, 0.01708, 0.012555, 0.005839, 0.00438, 0.00292, 0.002044, 0.000584, 0.000292],
  },
  TSLA: {
    up:   [0.120282, 0.086563, 0.050075, 0.028435, 0.018118, 0.008052, 0.005788, 0.00302, 0.001761, 0.002265, 0.000503, 0.000503],
    down: [0.130599, 0.081278, 0.050075, 0.030448, 0.017866, 0.007046, 0.006291, 0.002013, 0.001007, 0.000755, 0.001007, 0.000755],
  },
  META: {
    up:   [0.146125, 0.069202, 0.023449, 0.008865, 0.005719, 0.002574, 0.000572, 0.000286, 0, 0, 0.000286, 0],
    down: [0.138118, 0.05519, 0.028024, 0.01058, 0.004861, 0.003432, 0.000858, 0.000286, 0.000286, 0, 0, 0],
  },
  SOL: {
    up:   [0.098324, 0.071135, 0.054063, 0.040468, 0.025609, 0.023396, 0.013911, 0.010749, 0.007588, 0.006007, 0.005691, 0.003162],
    down: [0.100221, 0.072716, 0.053114, 0.032564, 0.022447, 0.017072, 0.016124, 0.010117, 0.003794, 0.004742, 0.003162, 0.003162],
  },
};
// ─── 4档竞猜概率数据（全量切片，6位精度，分界点X=涨幅中位数，Y=跌幅中位数）─────
// X: 涨幅分界点（小涨<X%，大涨≥X%）；Y: 跌幅分界点（小跌<Y%，大跌≥Y%）
const HIST_PROB_4TIER: Record<string, { X: number; Y: number; bigUp: number; smallUp: number; smallDown: number; bigDown: number }> = {
  BTC:   { X: 1.5447, Y: 1.4422, bigUp: 0.256086, smallUp: 0.256086, smallDown: 0.243756, bigDown: 0.244072 },
  ETH:   { X: 2.1494, Y: 2.0387, bigUp: 0.255138, smallUp: 0.255138, smallDown: 0.244388, bigDown: 0.244704 },
  AAPL:  { X: 0.9657, Y: 0.9527, bigUp: 0.257903, smallUp: 0.257903, smallDown: 0.24066,  bigDown: 0.240962 },
  MSFT:  { X: 0.7835, Y: 0.7501, bigUp: 0.250945, smallUp: 0.250794, smallDown: 0.243382, bigDown: 0.243382 },
  GOOGL: { X: 0.8211, Y: 0.7776, bigUp: 0.253074, smallUp: 0.253074, smallDown: 0.245733, bigDown: 0.246284 },
  AMZN:  { X: 1.1614, Y: 1.0868, bigUp: 0.252155, smallUp: 0.252004, smallDown: 0.245954, bigDown: 0.246105 },
  NVDA:  { X: 1.502,  Y: 1.5214, bigUp: 0.251097, smallUp: 0.250945, smallDown: 0.245651, bigDown: 0.245802 },
  TSLA:  { X: 1.647,  Y: 1.5569, bigUp: 0.248364, smallUp: 0.248113, smallDown: 0.250881, bigDown: 0.250881 },
  META:  { X: 1.0294, Y: 0.9801, bigUp: 0.253646, smallUp: 0.253646, smallDown: 0.245353, bigDown: 0.245353 },
  SOL:   { X: 2.1494, Y: 2.0387, bigUp: 0.255138, smallUp: 0.255138, smallDown: 0.244388, bigDown: 0.244704 },
};

const HOUSE_EDGE = 0.25;
const RANGE_LABELS = [
  '≥0%<1%','≥1%<2%','≥2%<3%','≥3%<4%','≥4%<5%','≥5%<6%',
  '≥6%<7%','≥7%<8%','≥8%<9%','≥9%<10%','≥10%<11%','≥11%<12%',
];

// ─── 行情评估9个标的配置（与BE数据页面保持一致）─────────────────
const CDN = 'https://d2xsxph8kpxj0f.cloudfront.net/310519663279996243/ivirPqo3t2YCdg32vqitTK/';
const MARKET_SYMBOLS = [
  { key: 'BTC',   label: 'BTC',   icon: '/btc-circle-icon.webp'   },
  { key: 'ETH',   label: 'ETH',   icon: '/eth-circle-icon.webp'   },
  { key: 'AAPL',  label: 'AAPL',  icon: CDN + 'aapl_3d0ebe4b.png'  },
  { key: 'MSFT',  label: 'MSFT',  icon: CDN + 'msft_6f03ba12.png'  },
  { key: 'GOOGL', label: 'GOOGL', icon: CDN + 'googl_f5e51fc9.png' },
  { key: 'AMZN',  label: 'AMZN',  icon: CDN + 'amzn_62fb91c5.png'  },
  { key: 'NVDA',  label: 'NVDA',  icon: CDN + 'nvda_027844b0.png'  },
  { key: 'TSLA',  label: 'TSLA',  icon: CDN + 'tsla_ce7ce165.png'  },
  { key: 'META',  label: 'META',  icon: CDN + 'meta_c6a365b1.png'  },
];

// ─── 明日涨跌竞猜面板 ─────────────────────────────────────────
export function MarketBetPanelWithTabs({ ledgerId }: { ledgerId: number }) {
  const [activeCoin, setActiveCoin] = useState('BTC');
  // 订单列表Tab：最近购买记录 / 持仓订单
  const [orderTab, setOrderTab] = useState<'recent' | 'position'>('recent');
  // 展开的订单ID
  const [expandedBetId, setExpandedBetId] = useState<number | null>(null);
  // 美股休市提示弹窗
  const [closedNotice, setClosedNotice] = useState<{ show: boolean; nextDay: string }>({ show: false, nextDay: '' });

  // 计算目标日期：BTC/ETH始终是明天；美股需要判断交易日和截止时间
  const targetDateStr = useMemo(() => {
    const now = new Date(Date.now() + 8 * 60 * 60 * 1000); // BJT now
    if (!US_STOCK_KEYS.has(activeCoin)) {
      // BTC/ETH: 始终是明天
      const tomorrow = new Date(now);
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
      return tomorrow.toISOString().slice(0, 10);
    }
    // 美股：判断当前是否已过截止时间
    const cutoff = getUSMarketCutoff(now);
    const bjtHour = now.getUTCHours();
    const bjtMin = now.getUTCMinutes();
    const pastCutoff = bjtHour > cutoff.hour || (bjtHour === cutoff.hour && bjtMin >= cutoff.minute);
    // 如果已过截止时间，展示下一个交易日（从明天起算）
    if (pastCutoff) {
      return getNextUSTradingDay(now);
    }
    // 未过截止时间：展示今天（如果是交易日）或下一个交易日
    const todayStr = now.toISOString().slice(0, 10);
    if (isUSTradingDay(todayStr)) return todayStr;
    // 今天是非交易日，展示下一个交易日
    return getNextUSTradingDay(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  }, [activeCoin]);

  // 展示用日期标签（X月X日）
  const tomorrowLabel = useMemo(() => {
    const d = new Date(targetDateStr + 'T12:00:00Z');
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    return `${m}月${day}日`;
  }, [targetDateStr]);

  // 交易时间段标签
  const timeRangeLabel = useMemo(() => {
    if (!US_STOCK_KEYS.has(activeCoin)) {
      // BTC/ETH：全天候
      return '00:00 ~ 23:59';
    }
    // 美股：判断目标日是否处于夏令时
    const targetDay = new Date(targetDateStr + 'T12:00:00Z');
    if (isUSDST(targetDay)) {
      // 夏令时：美东开盘 BJT 21:30，收盘 BJT次日 04:00
      return 'BJT 21:30 ~ 次日 04:00';
    } else {
      // 冬令时：美东开盘 BJT 22:30，收盘 BJT次日 05:00
      return 'BJT 22:30 ~ 次日 05:00';
    }
  }, [activeCoin, targetDateStr]);

  // 当前北京日期（YYYY-MM-DD）
  const todayBJ = useMemo(() => {
    const nowBJ = new Date(Date.now() + 8 * 60 * 60 * 1000);
    return nowBJ.toISOString().slice(0, 10);
  }, []);

  // 处理Tab点击：美股需检测休市日
  const handleTabClick = (sym: string) => {
    if (US_STOCK_KEYS.has(sym)) {
      const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
      const todayStr = now.toISOString().slice(0, 10);
      const cutoff = getUSMarketCutoff(now);
      const bjtHour = now.getUTCHours();
      const bjtMin = now.getUTCMinutes();
      const pastCutoff = bjtHour > cutoff.hour || (bjtHour === cutoff.hour && bjtMin >= cutoff.minute);
      // 如果今天是非交易日（且未开盘），显示休市提示
      if (!isUSTradingDay(todayStr) && !pastCutoff) {
        const nextDay = getNextUSTradingDay(new Date(now.getTime() - 24 * 60 * 60 * 1000));
        const d = new Date(nextDay + 'T12:00:00Z');
        const nextLabel = `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
        setClosedNotice({ show: true, nextDay: nextLabel });
      }
    }
    setActiveCoin(sym);
  };

  // 余额查询（父组件持有，撤单后实时刷新）
  const { refetch: refetchBalanceParent } = trpc.prediction.getBetBalance.useQuery(
    { ledgerId },
    { staleTime: 10000 }
  );

  // 订单列表（在父组件管理，不随币种切换重置）
  const { data: myBetsData, refetch: refetchBets } = trpc.prediction.getMyBets.useQuery(
    { ledgerId, limit: 20 },
    { staleTime: 0 }
  );
  const myBets: any[] = ((myBetsData as any)?.bets ?? []).filter((b: any) => b.status !== 'cancelled');

  // ETH持仓数据
  const { data: ethPositionData } = trpc.prediction.getMyEthPosition.useQuery(
    { ledgerId },
    { staleTime: 30000 }
  );
  const ethPos = ethPositionData as any;

  // 实时价格（吤24h涨跌幅）——用于订单卡片底部显示
  // 实时价格（走服务器tRPC，price-scanner缓存，3秒刷新）
  const { data: cryptoPricesRaw } = trpc.getCryptoPrices.useQuery(undefined, { refetchInterval: 3000, staleTime: 2000 });
  const betCardPrices = (cryptoPricesRaw as any)?.prices ?? {};
  const betCardChanges = (cryptoPricesRaw as any)?.changes ?? {};
  const betCardOpens = (cryptoPricesRaw as any)?.opens ?? {};

  // 全局倒计时状态（每秒更新）
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 撤销 mutation
  const cancelBetMutation = trpc.prediction.cancelBet.useMutation({
    onSuccess: (data: any) => {
      toast.success('撤销成功', { description: data.message });
      refetchBets();
      refetchBalanceParent();
    },
    onError: (e: any) => {
      toast.error('撤销失败', { description: e.message });
    },
  });

  return (
    <div>
      {/* 金色容器：下单操作区 */}
      <div className="rounded-2xl overflow-hidden mb-4" style={{
        background: 'linear-gradient(160deg, #7a5c00 0%, #b8860b 25%, #d4af37 50%, #b8860b 75%, #7a5c00 100%)',
        border: '2px solid #ffd700',
        boxShadow: '0 6px 32px rgba(212,175,55,0.5), 0 2px 8px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -1px 0 rgba(0,0,0,0.3)',
        isolation: 'isolate',
        WebkitMaskImage: '-webkit-radial-gradient(white, black)',
      }}>
        {/* 9个标的图标 Tab */}
        <div className="flex overflow-x-auto" style={{
          background: 'rgba(0,0,0,0.18)',
          borderBottom: '1px solid rgba(255,215,0,0.25)',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
        }}>
          {MARKET_SYMBOLS.map((sym, i) => {
            const isActive = activeCoin === sym.key;
            const isFirst = i === 0;
            const isLast = i === MARKET_SYMBOLS.length - 1;
            return (
              <button
                key={sym.key}
                onClick={() => handleTabClick(sym.key)}
                className="flex-shrink-0 flex flex-col items-center justify-center transition-all"
                style={{
                  minWidth: '52px',
                  padding: '8px 4px 6px',
                  background: isActive ? 'rgba(0,0,0,0.42)' : 'transparent',
                  borderBottom: isActive ? '3px solid #f5c842' : '3px solid transparent',
                  borderTopLeftRadius: isFirst ? '1rem' : 0,
                  borderTopRightRadius: isLast ? '1rem' : 0,
                  transition: 'all 0.2s',
                  outline: 'none',
                }}
              >
                <img
                  src={sym.icon}
                  alt={sym.label}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    border: isActive ? '2px solid #f5c842' : '2px solid rgba(255,215,0,0.25)',
                    boxShadow: isActive ? '0 0 8px rgba(245,200,66,0.7)' : 'none',
                    background: '#fff',
                    objectFit: 'cover',
                    transition: 'all 0.2s',
                  }}
                />
                <span style={{
                  fontSize: '0.6rem',
                  marginTop: 3,
                  color: isActive ? '#fff8e1' : 'rgba(255,220,100,0.45)',
                  fontWeight: isActive ? 700 : 400,
                  letterSpacing: '0.02em',
                  transition: 'all 0.2s',
                }}>{sym.label}</span>
              </button>
            );
          })}
        </div>
        {/* 下单操作区（传入tomorrowLabel用于幅度区间旁显示日期） */}
        <MarketBetPanelInner ledgerId={ledgerId} coinKey={activeCoin} onBetPlaced={refetchBets} tomorrowLabel={tomorrowLabel} targetDateStr={targetDateStr} timeRangeLabel={timeRangeLabel} />
      </div>

      {/* 订单列表：独立容器 */}
      <div className="rounded-2xl overflow-hidden mb-3" style={{
        background: '#ffffff',
        border: '1px solid #e5e7eb',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
      }}>
        {/* Tab切换标题行 */}
        <div className="flex items-center px-4 py-0" style={{ borderBottom: '1px solid #f0f0f0' }}>
          <button
            className="text-sm font-bold py-3 mr-4 relative"
            style={{
              color: orderTab === 'recent' ? '#1a1a1a' : '#999',
              borderBottom: orderTab === 'recent' ? '2px solid #e53935' : '2px solid transparent',
              marginBottom: '-1px',
            }}
            onClick={() => setOrderTab('recent')}
          >
            最近购买记录{myBets.length > 0 ? `（${myBets.length}）` : ''}
          </button>
          <button
            className="text-sm font-bold py-3 relative"
            style={{
              color: orderTab === 'position' ? '#1a1a1a' : '#999',
              borderBottom: orderTab === 'position' ? '2px solid #4F46E5' : '2px solid transparent',
              marginBottom: '-1px',
            }}
            onClick={() => setOrderTab('position')}
          >
            持仓订单{ethPos?.records?.length > 0 ? `（${ethPos.records.length}）` : ''}
          </button>
        </div>

        {orderTab === 'recent' ? (
        /* 最近购买记录 */
        myBets.length === 0 ? (
          <div className="text-sm text-center py-6" style={{ color: '#bbb' }}>暂无记录</div>
        ) : (
          <div>
            {myBets.map((bet: any, idx: number) => {
              const isEven = idx % 2 === 0;
              const isCancelled = bet.status === 'cancelled';
              const isPending = bet.status === 'pending';
              // 撤销条件：target_date 还未到（即北京时间今天 < target_date）
              // 例：今天 4-17 下单预测 4-18，则 4-17 内可撤销；到了4-18当天则不可撤销
              const canCancel = isPending && todayBJ < String(bet.target_date);
              // 日期简写：4-18
              const shortDate = String(bet.target_date).replace(/^\d{4}-0?(\d+)-0?(\d+)$/, '$1-$2');

              const rangeMatch = String(bet.range_label).match(/^≥([\d.]+%?)(<[\d.]+%?)$/);
                    const leftPart = rangeMatch ? `${rangeMatch[1]}≤` : bet.range_label;
                    const rightPart = rangeMatch ? rangeMatch[2] : '';
                    const dirColor = bet.direction === 'up' ? '#e53935' : '#43a047';
                    const bjTime = bet.created_at ? new Date(new Date(bet.created_at).getTime() + 8 * 60 * 60 * 1000) : null;
                    const timeStr = bjTime ? `${String(bjTime.getUTCHours()).padStart(2,'0')}:${String(bjTime.getUTCMinutes()).padStart(2,'0')}:${String(bjTime.getUTCSeconds()).padStart(2,'0')}` : '';

              // 实时价格信息（仅待结算订单显示）
              const liveCoin = String(bet.coin).toUpperCase();
              const liveCurPrice = betCardPrices?.[liveCoin];
              const liveTodayOpen = betCardOpens?.[liveCoin];
              const hasPriceInfo = isPending && liveCurPrice && liveCurPrice > 0;
              // 涨跌幅辅助显示
              const liveChangeVal = betCardChanges?.[liveCoin];
              const liveChangeNum = (liveChangeVal !== undefined && liveChangeVal !== null) ? Number(liveChangeVal) : 0;
              const liveChangeColor = liveChangeNum >= 0 ? '#e53935' : '#43a047';
              // 格式化价格（去掉1个小数位）
              const fmtP = (v: number) => v >= 1000 ? v.toFixed(0) : v >= 100 ? v.toFixed(1) : v.toFixed(2);

              // 开奖倒计时（仅待结算订单显示）
              let countdownStr: string | null = null;
              if (isPending && bet.target_date) {
                const isUSStock = US_STOCK_KEYS.has(liveCoin);
                const targetDateStr2 = String(bet.target_date);
                let deadlineMs: number;
                if (isUSStock) {
                  // 美股：判断目标日是否处于夏令时
                  const targetDayDate = new Date(targetDateStr2 + 'T12:00:00Z');
                  if (isUSDST(targetDayDate)) {
                    // 夏令时：美东收盘 BJT次日 04:00 = UTC次日 20:00
                    deadlineMs = new Date(targetDateStr2 + 'T20:00:00Z').getTime() + 24 * 60 * 60 * 1000;
                  } else {
                    // 冬令时：美东收盘 BJT次日 05:00 = UTC次日 21:00
                    deadlineMs = new Date(targetDateStr2 + 'T21:00:00Z').getTime() + 24 * 60 * 60 * 1000;
                  }
                } else {
                  // BTC/ETH：当日 BJT 23:59:59 = UTC 15:59:59
                  deadlineMs = new Date(targetDateStr2 + 'T15:59:59Z').getTime();
                }
                const diffMs = deadlineMs - nowMs;
                if (diffMs > 0) {
                  const totalSec = Math.floor(diffMs / 1000);
                  const h = Math.floor(totalSec / 3600);
                  const m = Math.floor((totalSec % 3600) / 60);
                  const s = totalSec % 60;
                  if (h > 0) {
                    countdownStr = `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
                  } else {
                    countdownStr = `${m}:${String(s).padStart(2,'0')}`;
                  }
                } else {
                  countdownStr = '待开奖';
                }
              }

              // 币种 Logo
              const coinImgUrl = COIN_CONFIG[bet.coin]?.imgUrl
                || MARKET_SYMBOLS.find(s => s.key === bet.coin)?.icon
                || `https://ui-avatars.com/api/?name=${bet.coin}&background=F7931A&color=fff&size=32`;

              // 订单编号
              const betDate = new Date(bet.created_at);
              const byy = String(betDate.getFullYear()).slice(2);
              const bmm = String(betDate.getMonth() + 1).padStart(2, '0');
              const bdd = String(betDate.getDate()).padStart(2, '0');
              const betOrderNo = bet.order_no || `AF${byy}${bmm}${bdd}${String(bet.id).padStart(6, '0')}`;

              // 状态标签
              const betStatusLabel = isCancelled ? '已撤销' : bet.status === 'won' ? '中奖' : bet.status === 'lost' ? '未中' : '待结算';
              const betStatusColor = isCancelled ? '#94A3B8' : bet.status === 'won' ? '#e53935' : bet.status === 'lost' ? '#43a047' : '#F59E0B';

              const isBetExpanded = expandedBetId === bet.id;

              return (
                <div key={bet.id} style={{ opacity: isCancelled ? 0.6 : 1 }}>
                  {/* 订单摘要行（谷间优筹风格） */}
                  <button
                    onClick={() => setExpandedBetId(isBetExpanded ? null : bet.id)}
                    className="w-full px-4 py-3 flex items-center gap-3 active:bg-gray-50 text-left"
                    style={{ borderBottom: isBetExpanded ? 'none' : (idx < myBets.length - 1 ? '1px solid #f5f5f5' : 'none') }}
                  >
                    <img
                      src={coinImgUrl}
                      alt={bet.coin}
                      className="w-8 h-8 rounded-full object-contain border border-gray-100 flex-shrink-0"
                      onError={(e) => { (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${bet.coin}&background=F7931A&color=fff&size=32`; }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-sm" style={{ color: '#1A2340' }}>{bet.coin}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ backgroundColor: `${betStatusColor}18`, color: betStatusColor }}>{betStatusLabel}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ backgroundColor: '#FFF7ED', color: '#D97706' }}>谷底</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ backgroundColor: dirColor + '18', color: dirColor }}>
                          {bet.direction === 'up' ? '涨' : '跌'} {leftPart}{rightPart}
                        </span>
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>
                        {shortDate} · {timeStr}
                        {hasPriceInfo && (
                          <span className="ml-2" style={{ color: liveChangeColor }}>
                            {fmtP(liveCurPrice!)} ({liveChangeNum >= 0 ? '+' : ''}{liveChangeNum.toFixed(2)}%)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-sm font-semibold" style={{ color: '#1A2340' }}>{parseFloat(bet.bet_amount).toFixed(0)} U</div>
                      <div className="text-xs" style={{ color: '#9CA3AF' }}>目标 {parseFloat(bet.expected_return).toFixed(0)}U</div>
                    </div>
                    <ChevronDown className={`w-4 h-4 flex-shrink-0 ml-1 transition-transform ${isBetExpanded ? 'rotate-180' : ''}`} style={{ color: '#9CA3AF' }} />
                  </button>

                  {/* 展开详情 */}
                  {isBetExpanded && (
                    <div className="px-4 pb-4 space-y-2" style={{ backgroundColor: '#FFFBF5', borderBottom: idx < myBets.length - 1 ? '1px solid #f5f5f5' : 'none' }}>
                      <div className="h-px" style={{ backgroundColor: '#FDE68A' }} />

                      {/* 订单编号 */}
                      <div className="flex justify-between items-center text-sm">
                        <span style={{ color: '#9CA3AF' }}>订单编号</span>
                        <span className="font-mono text-xs" style={{ color: '#1A2340' }}>{betOrderNo}</span>
                      </div>

                      {/* 币种 + 方向 */}
                      <div className="flex justify-between items-center text-sm">
                        <span style={{ color: '#9CA3AF' }}>币种 / 方向</span>
                        <span style={{ color: '#1A2340' }}>
                          <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold mr-1" style={{ backgroundColor: dirColor + '18', color: dirColor }}>
                            {bet.direction === 'up' ? '涨' : '跌'}
                          </span>
                          {bet.coin} · {leftPart}{rightPart}
                        </span>
                      </div>

                      {/* 开奖日期 */}
                      <div className="flex justify-between items-center text-sm">
                        <span style={{ color: '#9CA3AF' }}>开奖日期</span>
                        <span style={{ color: '#1A2340' }}>{shortDate}</span>
                      </div>

                      {/* 投入金额 */}
                      <div className="flex justify-between items-center text-sm">
                        <span style={{ color: '#9CA3AF' }}>投入金额</span>
                        <span style={{ color: '#1A2340' }}>{parseFloat(bet.bet_amount).toFixed(2)} USDT</span>
                      </div>

                      {/* 倍数 + 目标收益 */}
                      <div className="flex justify-between items-center text-sm">
                        <span style={{ color: '#9CA3AF' }}>倍数 / 目标</span>
                        <span style={{ color: '#1A2340' }}>
                          {parseFloat(bet.odds).toFixed(2)}x
                          <span className="mx-1" style={{ color: '#CBD5E1' }}>·</span>
                          <span style={{ color: '#e65100', fontWeight: 600 }}>{parseFloat(bet.expected_return).toFixed(0)} U</span>
                        </span>
                      </div>

                      {/* 实时价格 + 开奖倒计时 */}
                      {isPending && hasPriceInfo && (
                        <div className="rounded-xl p-3" style={{ backgroundColor: '#FFF7ED', border: '1px solid #FDE68A' }}>
                          <div className="text-xs font-semibold mb-1.5" style={{ color: '#D97706' }}>实时行情</div>
                          <div className="flex justify-between text-xs">
                            <span style={{ color: '#9CA3AF' }}>当前价格</span>
                            <span style={{ color: liveChangeColor, fontWeight: 600 }}>
                              {fmtP(liveCurPrice!)} ({liveChangeNum >= 0 ? '+' : ''}{liveChangeNum.toFixed(2)}%)
                            </span>
                          </div>
                          {countdownStr && (
                            <div className="flex justify-between text-xs mt-1">
                              <span style={{ color: '#9CA3AF' }}>开奖倒计时</span>
                              <span className="font-mono" style={{ color: '#D97706' }}>{countdownStr}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 已结算：实际涨跌幅 */}
                      {!isPending && !isCancelled && (bet.actual_change_pct != null || bet.actualChangePct != null) && (() => {
                        const actPct = parseFloat(bet.actual_change_pct ?? bet.actualChangePct);
                        const actColor = actPct >= 0 ? '#e53935' : '#43a047';
                        const td = String(bet.target_date || '');
                        const tdMatch = td.match(/^\d{4}-(\d{1,2})-(\d{1,2})/);
                        const dateLabel = tdMatch ? `${parseInt(tdMatch[1])}月${parseInt(tdMatch[2])}日` : td;
                        return (
                          <div className="flex justify-between items-center text-sm">
                            <span style={{ color: '#9CA3AF' }}>{dateLabel}涨跌幅</span>
                            <span style={{ color: actColor, fontWeight: 600 }}>{actPct >= 0 ? '+' : ''}{actPct.toFixed(2)}%</span>
                          </div>
                        );
                      })()}

                      {/* 状态 */}
                      <div className="flex justify-between items-center text-sm">
                        <span style={{ color: '#9CA3AF' }}>状态</span>
                        <span style={{ color: betStatusColor, fontWeight: 500 }}>{betStatusLabel}</span>
                      </div>

                      {/* 撤销按鈕 */}
                      {canCancel && (
                        <button
                          onClick={() => cancelBetMutation.mutate({ ledgerId, betId: bet.id })}
                          disabled={cancelBetMutation.isPending}
                          className="w-full mt-1 py-2 rounded-xl text-xs font-medium border active:opacity-80"
                          style={{ borderColor: '#FDE68A', color: '#D97706', backgroundColor: '#FFFBF5' }}
                        >
                          {cancelBetMutation.isPending ? '撤销中...' : '撤销委托'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
        ) : (
        /* 持仓订单 Tab */
        <div className="px-4 py-3">
          {/* 汇总统计卡片 */}
          {ethPos?.summary ? (
            <div className="rounded-xl p-3 mb-3" style={{ background: '#f8f7ff', border: '1px solid #e8e5ff' }}>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span style={{ color: '#888' }}>累计买入金额</span>
                  <div className="font-bold" style={{ color: '#1a1a1a' }}>{ethPos.summary.totalBuyAmount.toFixed(2)} U</div>
                </div>
                <div>
                  <span style={{ color: '#888' }}>累计买入ETH</span>
                  <div className="font-bold" style={{ color: '#1a1a1a' }}>{formatCoinQty(ethPos.summary.totalEthQty, 'ETH')} ETH</div>
                </div>
                <div>
                  <span style={{ color: '#888' }}>平均买入价</span>
                  <div className="font-bold" style={{ color: '#1a1a1a' }}>{ethPos.summary.avgBuyPrice.toFixed(2)} U</div>
                </div>
                <div>
                  <span style={{ color: '#888' }}>当前ETH价格</span>
                  <div className="font-bold" style={{ color: '#1a1a1a' }}>{ethPos.summary.currentEthPrice.toFixed(2)} U</div>
                </div>
              </div>
              <div className="mt-2 pt-2" style={{ borderTop: '1px solid #e8e5ff' }}>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span style={{ color: '#888' }}>预测错误金额</span>
                    <div className="font-bold" style={{ color: '#43a047' }}>{ethPos.summary.netLoss.toFixed(2)} U</div>
                  </div>
                  <div>
                    <span style={{ color: '#888' }}>实时持有</span>
                    <div className="font-bold" style={{ color: '#4F46E5' }}>
                      {ethPos.summary.avgBuyPrice > 0
                        ? formatCoinQty(ethPos.summary.netLoss / ethPos.summary.avgBuyPrice, 'ETH') + ' ETH'
                        : '0.00 ETH'}
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-2 pt-2" style={{ borderTop: '1px solid #e8e5ff' }}>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span style={{ color: '#888' }}>持仓市值</span>
                    <div className="font-bold" style={{ color: '#1a1a1a' }}>
                      {ethPos.summary.avgBuyPrice > 0
                        ? ((ethPos.summary.netLoss / ethPos.summary.avgBuyPrice) * ethPos.summary.currentEthPrice).toFixed(2) + ' U'
                        : '0.00 U'}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: '#888' }}>浮盈浮亏</span>
                    {(() => {
                      const holdQty = ethPos.summary.avgBuyPrice > 0 ? ethPos.summary.netLoss / ethPos.summary.avgBuyPrice : 0;
                      const marketVal = holdQty * ethPos.summary.currentEthPrice;
                      const pnl = marketVal - ethPos.summary.netLoss;
                      return (
                        <div className="font-bold" style={{ color: pnl >= 0 ? '#e53935' : '#43a047' }}>
                          {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)} U
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-center py-2" style={{ color: '#bbb' }}>加载中...</div>
          )}

          {/* 持仓明细列表 */}
          {ethPos?.records?.length > 0 ? (
            <div>
              <div className="text-xs font-semibold mb-2" style={{ color: '#666' }}>买入明细</div>
              {ethPos.records.map((rec: any, idx: number) => {
                const shortDate = String(rec.targetDate).replace(/^\d{4}-0?(\d+)-0?(\d+)$/, '$1-$2');
                return (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between py-2"
                    style={{
                      borderBottom: idx < ethPos.records.length - 1 ? '1px solid #f0f0f0' : 'none',
                      background: idx % 2 === 0 ? '#fff' : '#f9f9f9',
                      padding: '8px 4px',
                    }}
                  >
                    <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                      <div className="flex items-center gap-1" style={{ fontSize: '0.75rem', color: '#333' }}>
                        <span style={{ color: '#4F46E5', fontWeight: 600 }}>买入ETH</span>
                        <span>{shortDate}</span>
                        {rec.orderNo && <span style={{ color: '#999' }}>编号{rec.orderNo}</span>}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#999' }}>
                        价格 {rec.ethPrice.toFixed(2)} U · 数量 {formatCoinQty(rec.ethQty, 'ETH')} ETH
                      </div>
                    </div>
                    <div className="flex-shrink-0 text-right ml-2">
                      <div className="text-sm font-bold" style={{ color: '#43a047' }}>-{rec.lossAmount.toFixed(0)} U</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-sm text-center py-4" style={{ color: '#bbb' }}>暂无持仓记录</div>
          )}
        </div>
        )}
      </div>

      {/* 美股休市提示弹窗 */}
      {closedNotice.show && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
          onClick={() => setClosedNotice({ show: false, nextDay: '' })}
        >
          <div
            className="rounded-2xl px-6 py-5 mx-4 text-center"
            style={{
              background: 'linear-gradient(160deg, #1a1200 0%, #3d2e00 50%, #1a1200 100%)',
              border: '2px solid #d4af37',
              boxShadow: '0 8px 32px rgba(212,175,55,0.4)',
              maxWidth: 300,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-3xl mb-2" style={{ lineHeight: 1.2 }}>&#128197;</div>
            <div className="text-base font-bold mb-1" style={{ color: '#f5c842' }}>今日休市</div>
            <div className="text-sm mb-4" style={{ color: 'rgba(255,255,255,0.75)' }}>
              美股非交易日，下一交易日为<br />
              <span style={{ color: '#f5c842', fontWeight: 700 }}>{closedNotice.nextDay}</span>
            </div>
            <button
              className="w-full py-2 rounded-xl text-sm font-bold"
              style={{ background: '#d4af37', color: '#1a1200' }}
              onClick={() => setClosedNotice({ show: false, nextDay: '' })}
            >
              我知道了
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MarketBetPanelInner({ ledgerId, coinKey, onBetPlaced, tomorrowLabel, targetDateStr: targetDateStrProp, timeRangeLabel }: { ledgerId: number; coinKey: string; onBetPlaced?: () => void; tomorrowLabel?: string; targetDateStr?: string; timeRangeLabel?: string }) {

  // 4档竞猜：大跌/小跌/小涨/大涨
  type TierChoice = 'bigDown' | 'smallDown' | 'smallUp' | 'bigUp' | null;
  const [tierChoice, setTierChoice] = useState<TierChoice>(null);
  const dir: 'up' | 'down' | null = tierChoice === 'bigUp' || tierChoice === 'smallUp' ? 'up' : tierChoice === 'bigDown' || tierChoice === 'smallDown' ? 'down' : null;

  // 切换标的时自动重置选择
  const prevCoinKeyRef = useRef(coinKey);
  useEffect(() => {
    if (prevCoinKeyRef.current !== coinKey) {
      prevCoinKeyRef.current = coinKey;
      setTierChoice(null);
    }
  }, [coinKey]);
  const [betAmount, setBetAmount] = useState(100);
  const [inputValue, setInputValue] = useState('100'); // 控制输入框显示内容
  const [showConfirm, setShowConfirm] = useState(false);

  // 获取账本余额
  const { data: balanceData, refetch: refetchBalance } = trpc.prediction.getBetBalance.useQuery(
    { ledgerId },
    { staleTime: 10000 }
  );
  const balance = (balanceData as any)?.balance ?? 0;

  // 获取我的竞猜记录（由父组件传入，避免随币种切换重置）
  // myBets 和 refetchBets 通过 props 传入

  // 下单 mutation
  const placeBetMutation = trpc.prediction.placeBet.useMutation({
    onSuccess: (data: any) => {
      toast.success('下单成功！', { description: data.message });
      setShowConfirm(false);
      setTierChoice(null);
      setBetAmount(10);
      refetchBalance();
      onBetPlaced?.();
    },
    onError: (e: any) => {
      toast.error('下单失败', { description: e.message });
      setShowConfirm(false);
    },
  });

  // 4档数据
  const tier4 = HIST_PROB_4TIER[coinKey] || HIST_PROB_4TIER['BTC'];
  const prob = tierChoice ? tier4[tierChoice] : 0;
  const odds = (tierChoice !== null && prob > 0) ? parseFloat((1 / prob * (1 - HOUSE_EDGE)).toFixed(2)) : 0;
  const payout = odds > 0 ? parseFloat((betAmount * odds).toFixed(2)) : 0;
  const MAX_PAYOUT = 100000;
  const maxBetByPayout = odds > 0 ? Math.floor(MAX_PAYOUT / odds) : Infinity;
  const isAtPayoutLimit = payout >= MAX_PAYOUT - 0.5;
  // rangeLabel用于显示和下单
  const rangeLabel = tierChoice === 'bigUp' ? `大涨 ≥${tier4.X.toFixed(2)}%`
    : tierChoice === 'smallUp' ? `小涨 0~${tier4.X.toFixed(2)}%`
    : tierChoice === 'smallDown' ? `小跌 0~${tier4.Y.toFixed(2)}%`
    : tierChoice === 'bigDown' ? `大跌 ≥${tier4.Y.toFixed(2)}%`
    : '未选择';

  // 目标日期：优先使用父组件传入的targetDateStrProp（美股已考虑交易日和截止时间）
  const targetDate = useMemo(() => {
    if (targetDateStrProp) return targetDateStrProp;
    // 备用：如果没有传入，默认展示明天
    const nowBJ = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const tomorrow = new Date(nowBJ);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  }, [targetDateStrProp]);
  // 显示用的日期标签：X月X日
  const targetDateLabel = useMemo(() => {
    const d = new Date(targetDate + 'T12:00:00Z');
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    return `${m}月${day}日`;
  }, [targetDate]);

  const sliderBg = (val: number, min: number, max: number, color: string) =>
    `linear-gradient(to right, ${color} 0%, ${color} ${((val - min) / (max - min)) * 100}%, rgba(255,255,255,0.08) ${((val - min) / (max - min)) * 100}%, rgba(255,255,255,0.08) 100%)`;

  const neonUp = { main: '#ff4d4d', glow: 'rgba(255,77,77,0.6)', bg: 'linear-gradient(135deg,#3a0000,#8b0000)', border: '#ff4d4d' };
  const neonDown = { main: '#00e676', glow: 'rgba(0,230,118,0.6)', bg: 'linear-gradient(135deg,#003a1a,#006633)', border: '#00e676' };
  const neonGold = { main: '#d4af37', glow: 'rgba(212,175,55,0.6)', bg: 'linear-gradient(135deg,#1a1200,#3d2e00)', border: '#d4af37' };
  const neon = dir === 'down' ? neonDown : dir === 'up' ? neonUp : neonGold;

  const handleSubmit = () => {
    if (!tierChoice || !dir || odds === 0 || betAmount <= 0) return;
    if (betAmount > balance) {
      toast.error('余额不足', { description: `当前余额 ${balance.toFixed(2)} U` });
      return;
    }
    // 美股七姐妹：校验截止时间
    if (US_STOCK_KEYS.has(coinKey)) {
      const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
      const cutoff = getUSMarketCutoff(now);
      const bjtHour = now.getUTCHours();
      const bjtMin = now.getUTCMinutes();
      const pastCutoff = bjtHour > cutoff.hour || (bjtHour === cutoff.hour && bjtMin >= cutoff.minute);
      if (pastCutoff) {
        // 已过截止时间，提示已切换到下一交易日
        const nextDay = getNextUSTradingDay(now);
        const d = new Date(nextDay + 'T12:00:00Z');
        const nextLabel = `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
        toast.info(`今日下单已截止，已切换至下一交易日 ${nextLabel}`, { duration: 3000 });
        return;
      }
    }
    placeBetMutation.mutate({
      ledgerId,
      coin: coinKey,
      direction: dir,
      rangeIndex: 0, // 4档模式下不使用rangeIndex
      rangeLabel, // 例："大涨 ≥1.54%"
      betAmount,
      odds,
      expectedReturn: payout,
      houseEdge: HOUSE_EDGE,
      probability: prob,
      targetDate,
    });
  };

  return (
    <div>

      {/* 幅度区间标题行 */}
      <div className="mx-4 mt-3 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs" style={{ color: 'rgba(255,255,255,0.5)' }}>幅度区间</span>
          {tomorrowLabel && (
            <span className="text-xs px-1.5 py-0.5 rounded-full" style={{
              background: 'rgba(245,200,66,0.18)',
              color: '#f5c842',
              fontWeight: 600,
              fontSize: '0.65rem',
              border: '1px solid rgba(245,200,66,0.35)',
            }}>{tomorrowLabel}</span>
          )}
        </div>
        {timeRangeLabel && (
          <div className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.6rem' }}>{timeRangeLabel}</div>
        )}
      </div>

      {/* 4档选择按鈕：大涨 | 小涨 | 大跌 | 小跌 */}
      <div className="mx-4 mb-3 grid grid-cols-4 gap-2">
        {([
          { key: 'bigUp' as const,    label: '大涨', sub: `≥${tier4.X.toFixed(2)}%`, color: '#ff4d4d', glow: 'rgba(255,77,77,0.5)', bg: 'linear-gradient(135deg,#3a0000,#8b0000)', border: '#ff4d4d' },
          { key: 'smallUp' as const,  label: '小涨', sub: `0~${tier4.X.toFixed(2)}%`, color: '#ff7070', glow: 'rgba(255,112,112,0.4)', bg: 'linear-gradient(135deg,#1a0000,#4a1010)', border: '#ff7070' },
          { key: 'bigDown' as const,  label: '大跌', sub: `≥${tier4.Y.toFixed(2)}%`, color: '#00e676', glow: 'rgba(0,230,118,0.5)', bg: 'linear-gradient(135deg,#003a1a,#006633)', border: '#00e676' },
          { key: 'smallDown' as const, label: '小跌', sub: `0~${tier4.Y.toFixed(2)}%`, color: '#4caf50', glow: 'rgba(76,175,80,0.4)', bg: 'linear-gradient(135deg,#001a0a,#003318)', border: '#4caf50' },
        ] as const).map(btn => {
          const isSelected = tierChoice === btn.key;
          const tierOdds = parseFloat((1 / tier4[btn.key] * (1 - HOUSE_EDGE)).toFixed(2));
          return (
            <button
              key={btn.key}
              onClick={() => setTierChoice(isSelected ? null : btn.key)}
              className="rounded-xl py-2.5 px-1 flex flex-col items-center gap-0.5 transition-all active:scale-95"
              style={{
                background: isSelected ? btn.bg : 'rgba(0,0,0,0.4)',
                border: `1.5px solid ${isSelected ? btn.border : 'rgba(255,255,255,0.15)'}`,
                boxShadow: isSelected ? `0 0 14px ${btn.glow}` : 'none',
              }}
            >
              <span className="text-sm font-black" style={{ color: isSelected ? btn.color : 'rgba(255,255,255,0.6)' }}>{btn.label}</span>
              <span className="font-bold" style={{ color: isSelected ? btn.color : 'rgba(255,255,255,0.4)', fontSize: '0.6rem' }}>{btn.sub}</span>
              <span className="font-bold" style={{ color: isSelected ? '#ffffff' : 'rgba(255,255,255,0.35)', fontSize: '0.7rem' }}>{tierOdds}x</span>
            </button>
          );
        })}
      </div>

      {/* 已选择时显示当前赔率卡 */}
      {tierChoice && (
        <div className="mx-4 mb-3 rounded-2xl px-4 py-3" style={{
          background: 'rgba(0,0,0,0.65)',
          border: `1px solid ${neon.border}`,
          boxShadow: `inset 0 1px 3px rgba(0,0,0,0.5), 0 0 10px ${neon.glow}`,
        }}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs mb-1" style={{ color: 'rgba(255,255,255,0.5)' }}>已选区间</div>
              <div className="text-lg font-black" style={{ color: neon.main }}>{rangeLabel}</div>
            </div>
            <div className="text-right">
              <div className="text-xs mb-1" style={{ color: 'rgba(255,255,255,0.5)' }}>X</div>
              <div className="text-3xl font-black" style={{ color: neon.main, textShadow: `0 0 12px ${neon.glow}` }}>
                {odds > 0 ? `${odds}x` : '0'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 投入 → 预期获得 */}
          <div className="mx-4 mb-3 rounded-2xl px-4 py-3 flex items-center justify-between" style={{
            background: 'rgba(0,0,0,0.65)',
            border: '1px solid rgba(255,255,255,0.15)',
            boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.5)',
          }}>
            <div className="flex items-baseline gap-1">
              <div>
                <div className="text-xs mb-1" style={{ color: 'rgba(255,255,255,0.5)' }}>预算</div>
                <div className="flex items-baseline gap-1">
                  <input
                    type="number"
                    min={100}
                    max={Math.max(Math.floor(balance), 100)}
                    value={inputValue}
                    onChange={e => {
                      const raw = e.target.value;
                      setInputValue(raw);
                      const v = Number(raw);
                      if (!isNaN(v) && raw !== '') {
                        const maxByPayout = odds > 0 ? Math.floor(MAX_PAYOUT / odds) : Math.max(Math.floor(balance), 1);
                        setBetAmount(Math.min(Math.max(v, 100), Math.min(Math.max(Math.floor(balance), 100), maxByPayout)));
                      }
                    }}
                    onBlur={e => {
                      const v = Number(e.target.value);
                      const maxByPayout2 = odds > 0 ? Math.floor(MAX_PAYOUT / odds) : Math.max(Math.floor(balance), 1);
                    const clamped = isNaN(v) || e.target.value === '' ? 100 : Math.min(Math.max(v, 100), Math.min(Math.max(Math.floor(balance), 100), maxByPayout2));
                      setBetAmount(clamped);
                      setInputValue(String(clamped));
                    }}
                    className="text-xl font-bold bg-transparent border-b outline-none w-20 text-right"
                    style={{
                      color: '#ffffff',
                      borderColor: 'rgba(255,255,255,0.3)',
                      MozAppearance: 'textfield',
                    }}
                  />
                  <span className="text-xs font-normal" style={{ color: 'rgba(255,255,255,0.5)' }}>U</span>
                </div>
              </div>
            </div>

              <div className="text-right">
              <div className="flex items-center justify-end gap-1 mb-1">
                <div className="text-xs" style={{ color: 'rgba(255,255,255,0.5)' }}>预期获得</div>
                {isAtPayoutLimit && <div className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'rgba(255,80,80,0.25)', color: '#ff6b6b', fontSize: '0.6rem', fontWeight: 700 }}>已达上限</div>}
              </div>
              <div className="text-2xl font-black" style={{ color: neon.main, textShadow: `0 0 12px ${neon.glow}` }}>
                {payout > 0 ? payout : '-'}<span className="text-sm font-normal ml-1" style={{ color: 'rgba(255,255,255,0.4)' }}>U</span>
              </div>
            </div>
          </div>

          {/* 投注金额滑动条 */}
          <div className="mx-4 mb-4">
            <input
              type="range" min={100} max={Math.min(Math.max(Math.floor(balance), 100), maxBetByPayout > 0 ? maxBetByPayout : Math.max(Math.floor(balance), 100))} step={1} value={betAmount}
              onChange={e => { const v = Number(e.target.value); setBetAmount(v); setInputValue(String(v)); }}
              className="slider w-full h-3 rounded-full appearance-none cursor-pointer"
              style={{ background: sliderBg(betAmount, 100, Math.min(Math.max(Math.floor(balance), 100), maxBetByPayout > 0 ? maxBetByPayout : Math.max(Math.floor(balance), 100)), '#d4af37'), accentColor: '#d4af37' }}
            />
            <div className="flex justify-between text-xs mt-1" style={{ color: 'rgba(255,255,255,0.5)' }}>
              <span>100 U</span>
              <span>余额 {Math.floor(balance).toLocaleString()} U &nbsp;/&nbsp; 可用 {Math.min(Math.max(Math.floor(balance), 100), maxBetByPayout > 0 && isFinite(maxBetByPayout) ? maxBetByPayout : Math.max(Math.floor(balance), 100)).toLocaleString()} U</span>
            </div>
          </div>

          {/* 确认按钮 */}
          <div className="mx-4 mb-4">
            {!showConfirm ? (
              <button
                onClick={() => setShowConfirm(true)}
                disabled={tierChoice === null || odds === 0 || betAmount <= 0 || betAmount > balance}
                className="w-full py-3.5 rounded-2xl text-white text-base font-black transition-all active:scale-95 disabled:opacity-30"
                style={{
                  background: neon.bg,
                  border: `2px solid ${neon.border}`,
                  boxShadow: `0 0 20px ${neon.glow}, inset 0 1px 0 rgba(255,255,255,0.15)`,
                  letterSpacing: 1,
                }}
              >
                确认提交
              </button>
            ) : (
              <div className="rounded-2xl p-4" style={{ background: 'rgba(0,0,0,0.18)', border: '1px solid rgba(255,255,255,0.35)' }}>
                <div className="text-sm mb-3 text-center" style={{ color: '#3d2000' }}>
                  确认买入 <span style={{ color: '#d4af37' }}>{betAmount} U</span>，{coinKey} 明日 <span style={{ color: neon.main }}>{rangeLabel}</span>？
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setShowConfirm(false)}
                    className="py-2.5 rounded-xl text-sm font-medium"
                    style={{ background: 'rgba(0,0,0,0.15)', color: '#3d2000', border: '1px solid rgba(255,255,255,0.3)' }}
                  >
                    取消
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={placeBetMutation.isPending}
                    className="py-2.5 rounded-xl text-sm font-black transition-all active:scale-95 disabled:opacity-60"
                    style={{ background: neon.bg, border: `1px solid ${neon.border}`, color: 'white', boxShadow: `0 0 12px ${neon.glow}` }}
                  >
                    {placeBetMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : '确认'}
                  </button>
                </div>
              </div>
            )}
          </div>




    </div>
  );
}

function formatCoinQty(qty: number, coin: string): string {
  if (coin === 'ETH') return (Number.isFinite(qty) ? qty : 0).toFixed(2);
  if (qty === 0) return '0';
  if (INTEGER_COINS_FIN.has(coin)) return Math.round(qty).toLocaleString('en-US');
  if (coin === 'BTC') return parseFloat(qty.toFixed(6)).toString();
  return parseFloat(qty.toFixed(4)).toString();
}

function formatPrice(p: string | number | undefined) {
  if (p === undefined || p === null) return "--";
  const n = typeof p === "string" ? parseFloat(p) : p;
  if (isNaN(n)) return "--";
  if (n >= 10000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 100) return n.toFixed(2);
  return n.toFixed(4);
}
function formatVol(v: string | undefined) {
  if (!v) return "--";
  const n = parseFloat(v);
  if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(2) + "K";
  return n.toFixed(2);
}
function fmtProb(price: string): string {
  const num = parseFloat(price);
  if (isNaN(num)) return "0%";
  return `${(num * 100).toFixed(1)}%`;
}
function fmtEndDate(dateStr: string | null): string {
  if (!dateStr) return "长期";
  const d = new Date(dateStr);
  const diff = d.getTime() - Date.now();
  if (diff < 0) return "已截止";
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "今天截止";
  if (days < 30) return `${days}天后截止`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}个月后截止`;
  return `${Math.floor(months / 12)}年后截止`;
}

// ─── 竞猜骨架屏 ───────────────────────────────────────────────
function EventCardSkeleton() {
  return (
    <div className="bg-[#1C2127] rounded-2xl overflow-hidden mb-3 p-4">
      <div className="h-4 bg-[#2A2E39] rounded-full w-full animate-pulse mb-2" />
      <div className="h-4 bg-[#2A2E39] rounded-full w-3/4 animate-pulse mb-3" />
      <div className="h-12 bg-[#2A2E39] rounded-xl animate-pulse mb-2" />
      <div className="h-12 bg-[#2A2E39] rounded-xl animate-pulse" />
    </div>
  );
}

// ─── 竞猜卡片 ─────────────────────────────────────────────────
interface PredictionEvent {
  id: number; question: string; outcomes: string[]; outcomePrices: string[];
  volume: string | null; endDate: string | null; imageUrl: string | null;
  myPrediction: { selectedOutcome: string; selectedIndex: number } | null;
}

function EventCard({ event, ledgerId, onPredicted }: {
  event: PredictionEvent; ledgerId: number; onPredicted: () => void;
}) {
  const [selected, setSelected] = useState<number | null>(
    event.myPrediction ? event.myPrediction.selectedIndex : null
  );
  const [expanded, setExpanded] = useState(false);
  const submitMutation = trpc.prediction.submitPrediction.useMutation({
    onSuccess: () => { toast.success("预测已提交", { description: "你的观点已记录" }); onPredicted(); },
    onError: (e) => toast.error("提交失败", { description: e.message }),
  });
  const { data: statsData } = trpc.prediction.getEventStats.useQuery(
    { ledgerId, eventId: event.id }, { enabled: expanded }
  );
  function handleSelect(idx: number) {
    if (submitMutation.isPending) return;
    setSelected(idx);
    submitMutation.mutate({ ledgerId, eventId: event.id, selectedOutcome: event.outcomes[idx], selectedIndex: idx });
  }
  return (
    <div className="bg-[#1C2127] rounded-2xl overflow-hidden mb-3 relative">
      <div className="px-4 pt-4 pb-3">
        <p className="text-sm font-medium text-white leading-relaxed">{event.question}</p>
        <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
          {event.volume && (
            <span className="flex items-center gap-1">
              <TrendingUp className="w-3 h-3" />{formatVol(event.volume)} 交易量
            </span>
          )}
          <span>{fmtEndDate(event.endDate)}</span>
        </div>
      </div>
      <div className="px-4 pb-3 space-y-2">
        {event.outcomes.map((outcome, idx) => {
          const prob = event.outcomePrices[idx];
          const probNum = parseFloat(prob || "0");
          const isSelected = selected === idx;
          const isYes = idx === 0;
          return (
            <button key={idx} onClick={() => handleSelect(idx)} disabled={submitMutation.isPending}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-colors ${
                isSelected
                  ? isYes ? "bg-[#26a69a]/20 border-[#26a69a]" : "bg-[#ef5350]/20 border-[#ef5350]"
                  : "bg-[#131722] border-[#2A2E39]"
              }`}>
              <div className="flex items-center gap-2">
                {submitMutation.isPending && isSelected
                  ? <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                  : isSelected
                    ? <CheckCircle2 className={`w-4 h-4 ${isYes ? "text-[#26a69a]" : "text-[#ef5350]"}`} />
                    : <Circle className="w-4 h-4 text-gray-600" />}
                <span className={`text-sm font-medium ${isSelected ? (isYes ? "text-[#26a69a]" : "text-[#ef5350]") : "text-gray-300"}`}>
                  {outcome === "Yes" ? "会" : outcome === "No" ? "不会" : outcome}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 rounded-full w-16 bg-[#2A2E39] overflow-hidden">
                  <div className={`h-full rounded-full ${isYes ? "bg-[#26a69a]" : "bg-[#ef5350]"}`}
                    style={{ width: `${Math.round(probNum * 100)}%` }} />
                </div>
                <span className={`text-xs font-semibold w-10 text-right ${isYes ? "text-[#26a69a]" : "text-[#ef5350]"}`}>
                  {fmtProb(prob)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
      {selected !== null && (
        <div className="border-t border-[#2A2E39]">
          <button onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-center gap-1.5 py-2.5 text-xs text-gray-500">
            <Users className="w-3.5 h-3.5" />
            {expanded ? "收起成员预测" : "查看成员预测分布"}
          </button>
          {expanded && statsData && (
            <div className="px-4 pb-3">
              <div className="text-xs text-gray-500 mb-2">共 {statsData.total} 人预测</div>
              {event.outcomes.map((outcome, idx) => {
                const displayName = outcome === "Yes" ? "会" : outcome === "No" ? "不会" : outcome;
                const count = statsData.distribution[outcome] || 0;
                const pct = statsData.total > 0 ? Math.round((count / statsData.total) * 100) : 0;
                return (
                  <div key={idx} className="mb-2">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-gray-400">{displayName}</span>
                      <span className="text-gray-500">{count}人 ({pct}%)</span>
                    </div>
                    <div className="h-1.5 bg-[#2A2E39] rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${idx === 0 ? "bg-[#D32F2F]" : "bg-gray-500"}`}
                        style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {submitMutation.isPending && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/30 rounded-2xl">
          <Loader2 className="w-5 h-5 animate-spin text-white" />
        </div>
      )}
    </div>
  );
}

// ─── 收益权档位详情组件 ──────────────────────────────────────
// 收益权计算逻辑：
// 基准(第0档) = 100 × 0.75 × 0.7 = 52.5 → 对客户显示 100%
// 第N档(N≥2) = 100 ÷ N × 0.7，再除以52.5得到对客户百分比
const TIER_LABELS = [
  { tier: 1, drop: '-10%', ratio: '1/2', pct: '66.7%' },
  { tier: 2, drop: '-20%', ratio: '1/3', pct: '44.4%' },
  { tier: 3, drop: '-30%', ratio: '1/4', pct: '33.3%' },
  { tier: 4, drop: '-40%', ratio: '1/5', pct: '26.7%' },
  { tier: 5, drop: '-50%', ratio: '1/6', pct: '22.2%' },
  { tier: 6, drop: '-60%', ratio: '1/7', pct: '19.0%' },
  { tier: 7, drop: '-70%', ratio: '1/8', pct: '16.7%' },
  { tier: 8, drop: '-80%', ratio: '1/9', pct: '14.8%' },
  { tier: 9, drop: '-90%', ratio: '1/10', pct: '13.3%' },
];

export function OrderDetail({ order, timeStr, ledgerId, viewAsUserId, orderMultiplier = 5.25 }: {
  order: any; timeStr: string; ledgerId: number; viewAsUserId?: number; orderMultiplier?: number;
}) {
  const { data: tierData, isLoading: tierLoading } = trpc.ledger.afGetTierData.useQuery(
    { orderId: order.id, ledgerId, ...(viewAsUserId ? { viewAsUserId } : {}) },
    { enabled: order.side === 'buy', staleTime: 8000, refetchInterval: 3000, refetchOnWindowFocus: false } // 每3秒刷新，与 crypto-price-unified 规范一致
  );
  // 实时价格（走服务器tRPC，price-scanner缓存，3秒刷新）
  const { data: cryptoPricesRaw } = trpc.getCryptoPrices.useQuery(undefined, { refetchInterval: 3000, staleTime: 2000 });
  const _pricesForOrder = (cryptoPricesRaw as any)?.prices ?? {};
  const livePrice = _pricesForOrder?.[order.coin] ?? 0;
  const cancelMutation = trpc.ledger.afCancelOrder.useMutation({
    onSuccess: () => { toast.success('委托已撒销'); },
    onError: (e) => toast.error('撒单失败', { description: e.message }),
  });
  const orderUtils = trpc.useUtils();
  // 每分钟刷新一次详情中的委托时长与累计预估收益；实时行情查询仍保持原有3秒刷新。
  const [advancedDetailNowMs, setAdvancedDetailNowMs] = useState(() => Date.now());
  const [showMibanSource, setShowMibanSource] = useState(false);
  const [mibanInfoOpen, setMibanInfoOpen] = useState(false);
  const [mibanFeeOpen, setMibanFeeOpen] = useState(false);
  const { data: detailMe } = trpc.auth.me.useQuery();
  const mibanOrdererName = order.userName || order.userUsername || order.username
    || (detailMe as any)?.name || (detailMe as any)?.username || '--';
  useEffect(() => {
    const timer = window.setInterval(() => setAdvancedDetailNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const cancelAdvancedMutation = trpc.ledger.afCancelAdvancedOrder.useMutation({
    onSuccess: (result) => {
      if (result.success) toast.success('高级委托已撤销', { description: '冻结金额已退回钱包可用余额。' });
      else toast.error('暂不可撤单', { description: result.reason || '当前订单不满足撤单条件' });
      orderUtils.ledger.afGetOrders.invalidate({ ledgerId });
      orderUtils.ledger.afGetMyTotalAsset.invalidate({ ledgerId });
    },
    onError: (e) => toast.error('撤单失败', { description: e.message }),
  });

  // 计算当前所在档位
  const triggeredTiers = new Set((tierData?.triggers || []).map((t: any) => t.tier));
  const maxTriggered = triggeredTiers.size > 0 ? Math.max(...Array.from(triggeredTiers)) : 0;
  const currentTier = maxTriggered; // 0 = 未触发任何档

  // 模拟订单复用真实的谷底增筹详情、费用和收益权展示，但不参与真实资金及汇总。
  const isAdvanced = Boolean((order as any).isAdvanced || order.orderType === '高级委托');
  const is5X = isFiveXOrderType(order.orderType);
  const isCompleted = order.status === 'completed';
  const isCompletedAdvancedContract = ledgerId === 52 && isAdvanced && isCompleted && order.advancedStatus === 'fulfilled';
  const isContract = (!isAdvanced && (!!(order as any).isSimulated || !order.orderType || order.orderType === '无损合约'))
    || isCompletedAdvancedContract;
  const feeStartAt = getAfManagementFeeStartAt({ ...order, isAdvanced });
  const showFulfillmentFeeStart = isAdvanced || order.advancedOrderId || !feeStartAt
    || new Date(feeStartAt).getTime() !== new Date(order.createdAt).getTime();
  // MySQL时间按北京时间写入；tRPC可能还原为Date对象，展示时使用UTC字段避免重复加8小时。
  const formatOrderDateTime = (value: any): string => {
    if (!value) return '(无数据)';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return String(value);
    const yyyy = dt.getUTCFullYear();
    const mm2 = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd2 = String(dt.getUTCDate()).padStart(2, '0');
    const hh = String(dt.getUTCHours()).padStart(2, '0');
    const mi = String(dt.getUTCMinutes()).padStart(2, '0');
    const ss = String(dt.getUTCSeconds()).padStart(2, '0');
    return `${yyyy}-${mm2}-${dd2} ${hh}:${mi}:${ss}`;
  };

  // 生成订单编号
  const orderDate = new Date(order.createdAt);
  const yy = String(orderDate.getFullYear()).slice(2);
  const mm = String(orderDate.getMonth() + 1).padStart(2, '0');
  const dd = String(orderDate.getDate()).padStart(2, '0');
  const orderNo = ((order as any).isSimulated && (order as any).simulationOrderNo)
    ? (order as any).simulationOrderNo
    : `AF${yy}${mm}${dd}${String(order.id).padStart(6, '0')}`;

  // 米单是米伴商城付款后赠送的ETH订单：不参与档位/收益权/管理费展示，只保留成交与来源。
  if (order.orderType === '米单') {
    const mibanSource = (order as any).mibanSource as {
      orderNo?: string; productName?: string; productImage?: string; purchaseCny?: number;
      purchaseAt?: string | null; orderCount?: number; isAnnual?: boolean; mibanOrderIds?: number[];
    } | null;
    const purchaseCny = Number(mibanSource?.purchaseCny || 0);
    // afGetOrders 的 createdAt 是北京时间原始字符串（无时区）；米伴 purchaseAt 是 ISO(UTC)。
    const formatTradeTime = (value: any): string => {
      if (!value) return "--";
      const raw = String(value);
      const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
      if (m && !/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
        return `${m[1]}年${Number(m[2])}月${Number(m[3])}日 ${m[4]}:${m[5]}`;
      }
      const dt = new Date(raw);
      if (Number.isNaN(dt.getTime())) return raw;
      return new Intl.DateTimeFormat("zh-CN", {
        timeZone: "Asia/Shanghai", year: "numeric", month: "long", day: "numeric",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      }).format(dt);
    };
    const tradeTimeLabel = formatTradeTime(order.createdAt);
    const purchaseTimeLabel = formatTradeTime(mibanSource?.purchaseAt);
    return (
      <>
      {(() => {
        const qty = parseFloat(order.quantity);
        const cost = parseFloat(order.amount);
        const buyPrice = parseFloat(order.limitPrice);
        const sellPrice = order.sellPrice ? parseFloat(order.sellPrice) : 0;
        const statusLabel = order.sellStatus === 'sold' ? '已卖出' : order.sellStatus === 'selling' ? '委卖中' : order.status === 'completed' ? '持仓中' : '已撤单';
        const statusColor = order.sellStatus === 'sold' ? '#6B7280' : order.status === 'completed' ? '#0EA56A' : '#94A3B8';
        const feeEndDate = order.sellStatus === 'sold' && order.sellConfirmedAt ? new Date(order.sellConfirmedAt) : new Date();
        const feeStartDate = feeStartAt ? new Date(feeStartAt) : null;
        const feeStartDay = feeStartDate ? new Date(feeStartDate.getFullYear(), feeStartDate.getMonth(), feeStartDate.getDate()) : null;
        const feeEndDay = new Date(feeEndDate.getFullYear(), feeEndDate.getMonth(), feeEndDate.getDate());
        const holdDays = feeStartDay ? Math.max(1, Math.floor((feeEndDay.getTime() - feeStartDay.getTime()) / 86400000) + 1) : 0;
        const dailyFee = cost * 0.16 / 365;
        const managementFee = dailyFee * holdDays;
        const prepaidFee = Math.max(0, parseFloat(String((order as any).prepaidFee || 0)) || 0);
        const dueManagementFee = Math.max(0, managementFee - prepaidFee);
        const sellRefPrice = sellPrice > 0 ? sellPrice : Number(livePrice || 0);
        const handlingFee = cost * 0.001 + qty * sellRefPrice * 0.001;
        const grossProfit = sellPrice > 0 ? Math.max(0, (sellPrice - buyPrice) * qty) : 0;
        const netReturn = Math.max(0, grossProfit - dueManagementFee - handlingFee);
        const fmtDay = (d: Date | null) => d ? `${d.getMonth() + 1}月${d.getDate()}日` : '--';
        const buyDayMatch = String(order.createdAt || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        const buyDayLabel = buyDayMatch ? `${Number(buyDayMatch[2])}月${Number(buyDayMatch[3])}日` : '';
        const isSold = order.sellStatus === 'sold' && sellPrice > 0;
        return (
          <div className="mt-2 rounded-xl overflow-hidden text-[13px]" style={{ backgroundColor: '#FFFFFF', border: '1px solid #E5E7EB' }}>
            {/* 订单数据（固定展开） */}
            <div className="px-3 py-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold" style={{ color: '#E53935' }}>订单数据</span>
                <span className="inline-flex items-center rounded-[2px] px-1.5 py-0.5 text-[10px] font-medium leading-none text-white" style={{ backgroundColor: '#BE185D' }}>米单</span>
                <span className="inline-flex items-center rounded-[2px] px-1.5 py-0.5 text-[10px] font-medium leading-none text-white" style={{ backgroundColor: '#374151' }}>{order.coin}</span>
                <span className="inline-flex items-center rounded-[2px] px-1.5 py-0.5 text-[10px] font-medium leading-none text-white" style={{ backgroundColor: statusColor }}>{statusLabel}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0" style={{ color: '#111827' }}>米伴实付</span>
                <span className="font-medium" style={{ color: '#111827' }}>¥{purchaseCny.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0" style={{ color: '#111827' }}>赠送价值</span>
                <span className="font-medium" style={{ color: '#111827' }}>{cost.toFixed(2)} u</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0" style={{ color: '#111827' }}>买入价{buyDayLabel && <span className="ml-1 text-[10px]" style={{ color: '#9CA3AF' }}>{buyDayLabel}</span>}</span>
                <span className="font-medium" style={{ color: '#111827' }}>{buyPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })} u</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0" style={{ color: '#111827' }}>数量</span>
                <span className="flex shrink-0 items-baseline gap-1 font-medium" style={{ color: '#111827' }}>
                  <span className="whitespace-nowrap font-normal text-[11px]" style={{ color: '#9CA3AF' }}>{cost.toFixed(2)} ÷ {buyPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })} =</span>
                  <span>{order.coin === 'ETH' ? qty.toFixed(4) : formatCoinQty(qty, order.coin)} {order.coin}</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0" style={{ color: '#111827' }}>开仓时间</span>
                <span className="font-medium" style={{ color: '#111827' }}>{tradeTimeLabel}</span>
              </div>
              {livePrice > 0 && !isSold && (
                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0" style={{ color: '#111827' }}>当前价格</span>
                  <span className="font-medium" style={{ color: Number(livePrice) >= buyPrice ? '#EF4444' : '#0EA56A' }}>{Number(livePrice).toLocaleString('en-US', { maximumFractionDigits: 2 })} u</span>
                </div>
              )}
              {isSold && (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0" style={{ color: '#111827' }}>卖出价</span>
                    <span className="font-medium" style={{ color: '#EF4444' }}>{sellPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })} u</span>
                  </div>
                  {order.sellConfirmedAt && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="shrink-0" style={{ color: '#111827' }}>卖出时间</span>
                      <span style={{ color: '#6B7280' }}>{formatTradeTime(order.sellConfirmedAt)}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 订单信息（含订单来源与订单号，默认收起） */}
            <div className="border-t px-3 py-2.5" style={{ borderColor: '#E5E7EB' }}>
              <button type="button" onClick={() => setMibanInfoOpen(v => !v)} aria-expanded={mibanInfoOpen} className="flex w-full items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: '#E53935' }}>
                  订单信息
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${mibanInfoOpen ? '' : '-rotate-90'}`} />
                </span>
                {!mibanInfoOpen && <span className="min-w-0 truncate text-right text-[11px] font-medium" style={{ color: '#111827' }}>{mibanSource?.productName || '米伴订单'}</span>}
              </button>
              {mibanInfoOpen && (
                <div className="mt-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="inline-flex shrink-0 items-center rounded-[2px] px-1.5 py-0.5 text-[10px] font-medium leading-none text-white" style={{ backgroundColor: '#BE185D' }}>来源</span>
                      <button type="button" onClick={() => setShowMibanSource(true)} className="min-w-0 truncate text-left font-medium underline decoration-dotted underline-offset-2" style={{ color: '#BE185D' }}>
                        {mibanSource?.productName || '米伴商品'}
                      </button>
                    </span>
                    <span className="shrink-0 font-medium" style={{ color: '#111827' }}>{cost.toFixed(2)} u</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0" style={{ color: '#111827' }}>下单人</span>
                    <span className="min-w-0 truncate text-right font-medium" style={{ color: '#374151' }}>{mibanOrdererName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0" style={{ color: '#111827' }}>下单时间</span>
                    <span style={{ color: '#374151' }}>{purchaseTimeLabel}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0" style={{ color: '#111827' }}>本单编号</span>
                    <span className="font-mono" style={{ color: '#374151' }}>{orderNo}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0" style={{ color: '#111827' }}>米伴订单编号</span>
                    <span className="min-w-0 truncate font-mono" style={{ color: '#374151' }}>{mibanSource?.orderNo || '--'}</span>
                  </div>
                  <button type="button" onClick={() => setShowMibanSource(true)} className="w-full rounded-lg py-1.5 text-[11px] font-semibold" style={{ backgroundColor: '#FDF2F8', color: '#BE185D' }}>
                    查看米伴订单详情 →
                  </button>
                </div>
              )}
            </div>

            {/* 管理费（默认收起，覆盖原结算明细） */}
            <div className="border-t px-3 py-2.5" style={{ borderColor: '#E5E7EB' }}>
              <button type="button" onClick={() => setMibanFeeOpen(v => !v)} aria-expanded={mibanFeeOpen} className="flex w-full items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: '#E53935' }}>
                  管理费
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${mibanFeeOpen ? '' : '-rotate-90'}`} />
                </span>
                {!mibanFeeOpen && <span className="shrink-0 text-[11px]" style={{ color: '#6B7280' }}>{fmtDay(feeStartDay)}至{fmtDay(feeEndDay)}，共{holdDays}天</span>}
              </button>
              {mibanFeeOpen && (
                <div className="mt-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0" style={{ color: '#111827' }}>计费区间</span>
                    <span className="font-medium" style={{ color: '#111827' }}>{fmtDay(feeStartDay)}至{fmtDay(feeEndDay)}，共{holdDays}天</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0" style={{ color: '#111827' }}>每日费用</span>
                    <span className="flex shrink-0 items-baseline gap-1 font-medium" style={{ color: '#111827' }}>
                      <span className="whitespace-nowrap font-normal text-[11px]" style={{ color: '#9CA3AF' }}>{cost.toFixed(2)} × 年化16% ÷ 365 =</span>
                      <span>{dailyFee.toFixed(2)} u</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0" style={{ color: '#111827' }}>手续费</span>
                    <span className="flex shrink-0 items-baseline gap-1 font-medium" style={{ color: '#111827' }}>
                      <span className="whitespace-nowrap font-normal text-[11px]" style={{ color: '#9CA3AF' }}>买入0.1% + 卖出0.1% =</span>
                      <span>{handlingFee.toFixed(2)} u</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0" style={{ color: '#111827' }}>{isSold ? '已扣管理费' : '应付管理费'}</span>
                    <span className="font-medium" style={{ color: '#111827' }}>{dueManagementFee.toFixed(2)} u</span>
                  </div>
                  {isSold && (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <span className="shrink-0" style={{ color: '#111827' }}>收益</span>
                        <span className="font-semibold" style={{ color: '#0EA56A' }}>+{grossProfit.toFixed(2)} u</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 border-t pt-2" style={{ borderColor: '#E5E7EB' }}>
                        <span className="font-semibold" style={{ color: '#111827' }}>净收益<span className="ml-1 text-[10px] font-normal" style={{ color: '#9CA3AF' }}>（本金不返）</span></span>
                        <span className="text-base font-bold" style={{ color: '#0EA56A' }}>+{netReturn.toFixed(2)} u</span>
                      </div>
                    </>
                  )}
                  {!isSold && (
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t pt-2" style={{ borderColor: '#E5E7EB' }}>
                      <span style={{ color: '#111827' }}>应付费用</span>
                      <span className="ml-auto text-right" style={{ color: '#9CA3AF' }}>
                        管理费 {dueManagementFee.toFixed(2)} u + 手续费 {handlingFee.toFixed(2)} u =
                        <span className="ml-1 font-medium" style={{ color: '#111827' }}>{(dueManagementFee + handlingFee).toFixed(2)} u</span>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}
      {showMibanSource && mibanSource && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }} onClick={() => setShowMibanSource(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold" style={{ color: '#1E293B' }}>米伴订单详情</span>
              <button type="button" onClick={() => setShowMibanSource(false)} className="text-[#9CA3AF] text-xl leading-none px-1">×</button>
            </div>
            <div className="flex gap-3">
              {mibanSource.productImage ? (
                <img src={mibanSource.productImage} alt="" className="w-20 h-20 rounded-xl object-cover shrink-0" style={{ border: '1px solid #F9D5E5' }} />
              ) : (
                <div className="w-20 h-20 rounded-xl shrink-0 flex items-center justify-center text-xs" style={{ backgroundColor: '#FCE7F3', color: '#BE185D' }}>米伴</div>
              )}
              <div className="min-w-0">
                <div className="text-[13px] font-medium" style={{ color: '#1E293B' }}>{mibanSource.productName || '米伴商品'}</div>
                <div className="mt-1 font-mono text-[12px] break-all" style={{ color: '#64748B' }}>{mibanSource.orderNo}</div>
                <div className="mt-1 text-[11px]" style={{ color: '#64748B' }}>{purchaseTimeLabel}</div>
                {mibanSource.isAnnual && <div className="mt-1 text-[11px]" style={{ color: '#BE185D' }}>年单 · 共{mibanSource.orderCount || 1}笔</div>}
              </div>
            </div>
            <div className="mt-3 space-y-1.5 text-[13px]">
              <div className="flex justify-between"><span className="text-[#9CA3AF]">下单人</span><span className="font-medium" style={{ color: '#1E293B' }}>{mibanOrdererName}</span></div>
              <div className="flex justify-between"><span className="text-[#9CA3AF]">实付金额</span><span className="font-semibold" style={{ color: '#1E293B' }}>{purchaseCny.toFixed(2)} 元</span></div>
              <div className="flex justify-between"><span className="text-[#9CA3AF]">赠送米单</span><span className="font-semibold" style={{ color: '#BE185D' }}>{parseFloat(order.amount).toFixed(2)} u</span></div>
            </div>
            {Array.isArray(mibanSource.mibanOrderIds) && mibanSource.mibanOrderIds.length > 0 && (
              <a href={`/p/proj_hzxm2t/my-orders?orderId=${mibanSource.mibanOrderIds[0]}&tab=orders`} className="mt-3 block w-full rounded-xl py-2 text-center text-[13px] font-semibold text-white" style={{ backgroundColor: '#BE185D' }}>查看米伴订单 →</a>
            )}
          </div>
        </div>
      )}
      </>
    );
  }

  return (
    <div className="mt-2 rounded-xl p-3 space-y-2 text-[13px]" style={{ backgroundColor: '#FFFFFF', border: '1px solid #E0E8FF', boxShadow: '0 2px 8px rgba(26,86,219,0.06)' }}>
      {/* 基本信息 - 统一风格：左侧标签灰色，右侧数値深色，强调数据用品牌色 */}
      <div className="space-y-2">

        {/* 币种：带买/卖标签 */}
        <div className="flex justify-between items-center">
          <span className="text-[#9CA3AF]">币种</span>
          <span className="text-[#1E293B] font-medium">
            <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold mr-1.5"
              style={{ backgroundColor: order.side === 'buy' ? '#EFF6FF' : '#FEF2F2', color: order.side === 'buy' ? '#1A56DB' : '#EF4444' }}>
              {order.side === 'buy' ? '买' : '卖'}
            </span>
            {order.coin}
          </span>
        </div>

        {isAdvanced && (() => {
          const currentAdvancedPrice = Number((order as any).currentMarketPrice || livePrice || 0);
          const advancedStatus = (order as any).advancedStatus || 'active';
          const submittedAtMs = new Date(order.createdAt).getTime();
          const finalizedAtRaw = advancedStatus === 'fulfilled'
            ? ((order as any).fulfilledAt || order.updatedAt)
            : advancedStatus === 'cancelled'
              ? ((order as any).cancelledAt || order.updatedAt)
              : null;
          const calculationEndMs = finalizedAtRaw ? new Date(finalizedAtRaw).getTime() : advancedDetailNowMs;
          const elapsedMs = Number.isFinite(submittedAtMs) ? Math.max(0, calculationEndMs - submittedAtMs) : 0;
          // 委托时长按天向上取整：提交当天即记为第1天，不足一天也按一天计。
          const chargedDays = Math.max(1, Math.ceil(elapsedMs / (24 * 60 * 60 * 1000)));
          const entrustDuration = `${chargedDays}天`;
          const advancedLimitPrice = Number((order as any).advancedLimitPrice || (order as any).originalLimitPrice || order.limitPrice || 0);
          const isProtectionZone = advancedStatus === 'active'
            && !(order as any).advancedCancelable
            && currentAdvancedPrice > advancedLimitPrice;
          const priceStatusLabel = advancedStatus === 'reached'
            ? '已到价·待确认'
            : isProtectionZone ? '保护区·不可撤销' : null;
          return <>
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">订单类型</span>
              <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold" style={{ backgroundColor: '#F1EEFF', color: '#5B47C9' }}>高级委托</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">提交时现货价 S</span>
              <span className="text-[#1E293B]">{Number((order as any).submittedSpotPrice || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT</span>
            </div>
            <div className="flex justify-between items-center gap-3">
              <span className="text-[#9CA3AF] shrink-0">当前ETH价格 P</span>
              <div className="flex items-center justify-end gap-1.5 min-w-0">
                {priceStatusLabel && (
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${advancedStatus === 'reached' ? 'bg-amber-50 text-amber-700' : 'bg-orange-50 text-orange-700'}`}>
                    {priceStatusLabel}
                  </span>
                )}
                <span className="font-medium text-[#1E293B] whitespace-nowrap">{currentAdvancedPrice > 0 ? `${currentAdvancedPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT` : '行情暂不可用'}</span>
              </div>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">委托时长</span>
              <span className="text-[#1E293B] font-medium">{entrustDuration}</span>
            </div>
          </>;
        })()}

        {/* 赠送订单：类型 + 来源 */}
        {order.isGift && (() => {
          const multiplier = (order as any).giftMultiplier || '1.5';
          const is10 = multiplier === '1.0';
          return (
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">订单类型</span>
              <span className="text-[#1E293B] font-medium">
                {order.sourceUsername && (
                  <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold mr-1.5"
                    style={{ backgroundColor: is10 ? '#FFFBEB' : '#EFF6FF', color: is10 ? '#D97706' : '#1A56DB' }}>
                    {order.sourceUsername}
                  </span>
                )}
                {is10 ? '间接推荐奖励' : '推荐人奖励'}
              </span>
            </div>
          );
        })()}

        {/* 价格信息 */}
        {order.isGift ? (
          <>
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">成交价格</span>
              <span className="text-[#1E293B]">{parseFloat(order.limitPrice).toLocaleString()} USDT</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">实际投入</span>
              <span className="text-[#1E293B]">{(order as any).sourceAmount ? parseFloat((order as any).sourceAmount).toFixed(2) : '--'} USDT</span>
            </div>
            {/* 赠送订单的成交价値（赠送市値）移到持仓数量上方 */}
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">赠送市値</span>
              <span className="font-semibold" style={{ color: (order as any).giftMultiplier === '1.0' ? '#D97706' : '#EF4444' }}>
                {parseFloat(order.amount).toFixed(2)} USDT
                <span className="ml-1 text-[11px] font-normal opacity-70">({((order as any).sourceAmount ? (parseFloat(order.amount) / parseFloat((order as any).sourceAmount)).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') : (order as any).giftMultiplier || '1.5')}倍)</span>
              </span>
            </div>
            {/* 持仓数量：计算过程小灰字 + 等号和结果同行显示 */}
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">持仓数量</span>
              <span>
                <span className="text-[11px] text-[#9CA3AF]">{parseFloat(order.amount).toFixed(2)} ÷ {parseFloat(order.limitPrice).toLocaleString()} = </span>
                <span className="text-[#1E293B] font-medium">{formatCoinQty(parseFloat(order.quantity), order.coin)} {order.coin}</span>
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">{isAdvanced ? '高级委托价 L' : ((order as any).originalLimitPrice && (order as any).originalLimitPrice !== order.limitPrice ? '委托价格' : '成交价格')}</span>
              <span className="text-[#1E293B]">{parseFloat((order as any).originalLimitPrice || order.limitPrice).toLocaleString()} USDT</span>
            </div>
            {(order as any).originalLimitPrice && (order as any).originalLimitPrice !== order.limitPrice && (
              <div className="flex justify-between items-center">
                <span className="text-[#9CA3AF]">实际成交价</span>
                <span className="font-semibold text-[#1A56DB]">{parseFloat(order.limitPrice).toLocaleString()} USDT</span>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span className="text-[#9CA3AF]">实际投入</span>
              <span className="text-[#1E293B]">{parseFloat(order.amount).toFixed(2)} USDT</span>
            </div>
            {/* 成交价値：移到持仓数量上方 */}
            {(() => {
              const _amt = parseFloat(order.amount);
              const _qty = parseFloat(order.quantity);
              const _prc = parseFloat(order.limitPrice);
              // 从 quantity*price/amount 反推实际倍数（历史订单可能是5.25，开关开启后是5）
              const _multiplier = (_qty > 0 && _prc > 0 && _amt > 0) ? parseFloat((_qty * _prc / _amt).toFixed(2)) : orderMultiplier;
              const _tradeVal = _amt * _multiplier;
              return (
                <>
                  <div className="flex justify-between items-center">
                    <span className="text-[#9CA3AF]">成交价値</span>
                    <span className="font-semibold text-[#1A56DB]">
                      {_tradeVal.toFixed(2)} USDT
                      <span className="ml-1 text-[11px] font-normal opacity-60">(×{_multiplier})</span>
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#9CA3AF]">持仓数量</span>
                    <span>
                      <span className="text-[11px] text-[#9CA3AF]">{_tradeVal.toFixed(2)} ÷ {_prc.toLocaleString()} = </span>
                      <span className="text-[#1E293B] font-medium">{formatCoinQty(_qty, order.coin)} {order.coin}</span>
                    </span>
                  </div>
                </>
              );
            })()}
          </>
        )}

        {/* 管理费：高级委托成交后开始计费，普通订单规则不变 */}
        {order.side === 'buy' && (isContract || isAdvanced || is5X) && (() => {
          // 成交价値：普通订单按当前开关倍率计算，赠送订单直接使用自身市值
          const amount = parseFloat(order.amount);
          const tradeValue = order.isGift ? amount : amount * orderMultiplier;
          const dailyFee = is5X ? tradeValue * AF_5X_MANAGEMENT_ANNUAL_RATE / 365 : tradeValue / 0.75 * 0.12 / 365;
          // 已撤单的委买订单：管理费为0（撤单时全额退回本金，未实际收取管理费）
          const isCancelledBuy = order.status === 'cancelled';
          // 持仓天数：已卖出锁定到卖出成交日，否则实时到今天
          const startDate = feeStartAt ? new Date(feeStartAt) : null;
          const startDay = startDate ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()) : null;
          const endDate = order.sellStatus === 'sold' && order.sellConfirmedAt ? new Date(order.sellConfirmedAt) : new Date();
          const endDay = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
          endDay.setHours(0,0,0,0);
          const holdDays = isCancelledBuy || !startDay ? 0 : Math.max(1, Math.floor((endDay.getTime() - startDay.getTime()) / (1000*60*60*24)) + 1);
          const totalFee = isCancelledBuy || !startDay ? 0 : dailyFee * holdDays;
          return (
            <>
              <div className="flex justify-between items-center">
                <span className="text-[#9CA3AF]">管理费</span>
                <span className="text-[#1E293B] font-medium">
                  {isCancelledBuy ? '0 u（已撤单）' : `${dailyFee.toFixed(4)}u × ${holdDays}天 = ${totalFee.toFixed(4)}u`}
                </span>
              </div>
              {showFulfillmentFeeStart && (
                <div className="flex justify-between items-center text-[11px] text-[#9CA3AF]">
                  <span>成交日起计费</span>
                  <span>{feeStartAt ? formatOrderDateTime(feeStartAt) : order.status === 'pending' ? '成交后开始计费' : '成交时间待核对'}</span>
                </div>
              )}
              {is5X && (
                <div className="flex justify-between items-start">
                  <span className="text-[#9CA3AF]">手续费</span>
                  <span className="text-[#1E293B] font-medium text-right">买卖各 0.1%（按 {AF_5X_MULTIPLIER}× 成交价值），结算时从利润扣除</span>
                </div>
              )}
            </>
          );
        })()}

        {/* 类型 + 状态 */}
        <div className="flex justify-between items-center">
          <span className="text-[#9CA3AF]">类型 / 状态</span>
          <span className="text-[#1E293B]">
            {order.orderType === '无损合约' ? '谷底增筹' : (order.orderType || '谷底增筹')}
            <span className="mx-1.5 text-[#CBD5E1]">·</span>
            <span style={{ color: 
              order.sellStatus === 'sold' ? '#6B7280' :
              order.sellStatus === 'selling' ? '#EF4444' :
              order.status === 'completed' ? '#0EA56A' : 
              order.status === 'cancelled' ? '#94A3B8' : '#F59E0B' 
            }}>
              {order.sellStatus === 'sold' ? '已卖出' :
               order.sellStatus === 'selling' ? '委卖中' :
               order.status === 'completed' ? '持仓中' : 
               order.status === 'cancelled' ? '已撒单' : '委买中'}
            </span>
          </span>
        </div>

        {/* 卖出信息（委卖中或已卖出时显示） */}
        {(order.sellStatus === 'selling' || order.sellStatus === 'sold') && (
          <div className="flex justify-between items-center">
            <span className="text-[#9CA3AF]">委卖价格</span>
            <span className="text-[#EF4444] font-medium">{parseFloat(order.sellPrice).toLocaleString()} USDT</span>
          </div>
        )}

        {/* 净利润和回报率（已卖出时显示，净利润 = 差价收益 - 管理费） */}
        {order.sellStatus === 'sold' && order.sellPrice && order.limitPrice && (() => {
          const buyPrice = parseFloat(order.limitPrice);
          const sellPrice = parseFloat(order.sellPrice);
          const quantity = parseFloat(order.quantity);
          const actualInvestment = parseFloat(order.amount);
          const grossProfit = (sellPrice - buyPrice) * quantity; // 差价收益（未扣管理费）
          // 重新计算管理费（与上方管理费区块保持一致）
          const tradeValue2 = order.isGift ? actualInvestment : actualInvestment * orderMultiplier;
          const dailyFee2 = is5X ? tradeValue2 * AF_5X_MANAGEMENT_ANNUAL_RATE / 365 : tradeValue2 / 0.75 * 0.12 / 365;
          const startDate2 = feeStartAt ? new Date(feeStartAt) : null;
          const startDay2 = startDate2 ? new Date(startDate2.getFullYear(), startDate2.getMonth(), startDate2.getDate()) : null;
          const endDate2 = order.sellConfirmedAt ? new Date(order.sellConfirmedAt) : new Date();
          const endDay2 = new Date(endDate2.getFullYear(), endDate2.getMonth(), endDate2.getDate());
          endDay2.setHours(0,0,0,0);
          const holdDays2 = !startDay2 ? 0 : Math.max(1, Math.floor((endDay2.getTime() - startDay2.getTime()) / (1000*60*60*24)) + 1);
          const totalFee2 = startDay2 ? dailyFee2 * holdDays2 : 0;
          const handlingFee2 = is5X ? actualInvestment * AF_5X_MULTIPLIER * AF_5X_HANDLING_RATE + quantity * sellPrice * AF_5X_HANDLING_RATE : 0;
          const netProfit = grossProfit - totalFee2 - handlingFee2; // 净利润 = 差价收益 - 管理费 - 手续费
          const profitRatio = actualInvestment > 0 ? (netProfit / actualInvestment) * 100 : 0;
          const priceGrowth = buyPrice > 0 ? ((sellPrice - buyPrice) / buyPrice) * 100 : 0;
          const isPositive = netProfit >= 0;
          // 页面“利润 / 净利润”继续按上方原始持仓数量展示；下面单列出服务器钱包结算口径，
          // 使客户无需自行在“收益权”和“管理费”之间反复换算。
          let settlementRate = 1;
          let settlementRateLabel = '100.00%';
          if (tierData?.tierMode === 'linear') {
            const allTimeLow = parseFloat(String(tierData?.allTimeLowPrice || '0'));
            settlementRate = buyPrice > 0 && allTimeLow > 0
              ? Math.max(0, 1 - (buyPrice - allTimeLow) / buyPrice)
              : 1;
            settlementRateLabel = `${(settlementRate * 100).toFixed(2)}%`;
          } else {
            const tier = TIER_LABELS.find((item) => item.tier === currentTier);
            if (tier) {
              // 与服务端卖出结算表完全一致；标签的 66.7% 是展示四舍五入值。
              settlementRate = [0.6667, 0.4444, 0.3333, 0.2667, 0.2222, 0.1905, 0.1667, 0.1481, 0.1333][tier.tier - 1] ?? 1;
              settlementRateLabel = `${(settlementRate * 100).toFixed(2)}%`;
            }
          }
          const settlementQuantity = quantity * settlementRate;
          const settlementProfit = Math.max(0, (sellPrice - buyPrice) * settlementQuantity);
          const prepaidFee = Math.max(0, parseFloat(String((order as any).prepaidFee || 0)) || 0);
          const dueManagementFee = Math.max(0, totalFee2 - prepaidFee);
          const walletReturn = Math.max(0, (order.isGift ? 0 : actualInvestment) + settlementProfit - dueManagementFee - handlingFee2);
          const multiplier = actualInvestment > 0 && buyPrice > 0
            ? (quantity * buyPrice / actualInvestment)
            : (order.isGift ? 1 : orderMultiplier);
          return (
            <>
              <div className="flex justify-between items-start">
                <span className="text-[#9CA3AF]">利润</span>
                <div className="flex flex-col items-end">
                  <span className={`font-bold ${grossProfit >= 0 ? 'text-[#0EA56A]' : 'text-[#EF4444]'}`}>{grossProfit >= 0 ? '+' : ''}{grossProfit.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} USDT</span>
                  <span className="text-[10px] text-[#9CA3AF] mt-0.5">({sellPrice.toLocaleString()} - {buyPrice.toLocaleString()}) × {quantity.toFixed(4)} B</span>
                </div>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#9CA3AF]">净利润</span>
                <span className={`font-bold ${isPositive ? 'text-[#0EA56A]' : 'text-[#EF4444]'}`}>{isPositive ? '+' : ''}{netProfit.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} USDT</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#9CA3AF]">利润比</span>
                <span className={`font-bold ${isPositive ? 'text-[#0EA56A]' : 'text-[#EF4444]'}`}>{isPositive ? '+' : ''}{profitRatio.toFixed(2)}%</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#9CA3AF]">涨幅</span>
                <span className={`font-bold ${priceGrowth >= 0 ? 'text-[#0EA56A]' : 'text-[#EF4444]'}`}>{priceGrowth >= 0 ? '+' : ''}{priceGrowth.toFixed(2)}%</span>
              </div>
              <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2.5 text-xs text-[#475569]">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-[#1A56DB]">成交结算明细</span>
                  <span className="text-[10px] text-[#64748B]">卖出价按管理员确认价</span>
                </div>
                <div className="space-y-1.5 leading-5">
                  <div>1. 成交价值：{actualInvestment.toFixed(4)} × {multiplier.toFixed(2)} = <span className="font-semibold text-[#1E293B]">{tradeValue2.toFixed(4)} U</span></div>
                  <div>2. 名义持仓：{tradeValue2.toFixed(4)} ÷ {buyPrice.toFixed(4)} = <span className="font-semibold text-[#1E293B]">{quantity.toFixed(4)} {order.coin}</span></div>
                  <div>3. 页面价差利润：({sellPrice.toFixed(4)} − {buyPrice.toFixed(4)}) × {quantity.toFixed(4)} = <span className="font-semibold text-[#1E293B]">{grossProfit.toFixed(4)} U</span></div>
                  <div>4. 管理费：{dailyFee2.toFixed(4)} × {holdDays2} 天 = <span className="font-semibold text-[#1E293B]">{totalFee2.toFixed(4)} U</span></div>
                  {is5X && <div>4b. 手续费：{actualInvestment.toFixed(4)} × {AF_5X_MULTIPLIER} × 0.1% + {quantity.toFixed(4)} × {sellPrice.toFixed(2)} × 0.1% = <span className="font-semibold text-[#1E293B]">{handlingFee2.toFixed(4)} U</span></div>}
                  <div>5. 页面净利润：{grossProfit.toFixed(4)} − {totalFee2.toFixed(4)}{is5X ? ` − ${handlingFee2.toFixed(4)}` : ''} = <span className="font-semibold text-[#1E293B]">{netProfit.toFixed(4)} U</span></div>
                </div>
                <div className="my-2 border-t border-[#BFDBFE]" />
                <div className="space-y-1.5 leading-5">
                  <div>6. 结算收益权：{quantity.toFixed(4)} × {settlementRateLabel} = <span className="font-semibold text-[#1E293B]">{settlementQuantity.toFixed(4)} {order.coin}</span></div>
                  <div className="font-medium text-[#1A56DB]">7. 实际钱包回款：{order.isGift ? '0' : actualInvestment.toFixed(4)} + ({sellPrice.toFixed(4)} − {buyPrice.toFixed(4)}) × {settlementQuantity.toFixed(4)} − {dueManagementFee.toFixed(4)}{is5X ? ` − ${handlingFee2.toFixed(4)}` : ''} = {walletReturn.toFixed(4)} U</div>
                  <div className="text-[10px] leading-4 text-[#64748B]">{order.isGift ? '赠单未从钱包扣除本金，因此仅结算折后价差收益减管理费。' : '普通订单回款包含原始投入本金；收益权仅影响价差收益的结算数量。'}</div>
                </div>
              </div>
            </>
          );
        })()}

        {/* 开仓时间 */}
        <div className="flex justify-between items-center">
          <span className="text-[#9CA3AF]">开仓时间</span>
          <span className="text-[#64748B]">{formatOrderDateTime(order.createdAt)}</span>
        </div>
        {/* 登记时间（管理员确认成交的时间） */}
        <div className="flex justify-between items-center">
          <span className="text-[#9CA3AF]">登记时间</span>
          <span className="text-[#64748B]">{order.confirmedAt ? formatOrderDateTime(order.confirmedAt) : '暂未登记'}</span>
        </div>
        {/* 委卖时间（仅挂单委卖中显示） */}
        {order.sellStatus === 'selling' && (
          <div className="flex justify-between items-center">
            <span className="text-[#9CA3AF]">委卖时间</span>
            <span className="text-[#64748B]">{formatOrderDateTime(order.sellAt)}</span>
          </div>
        )}
        {/* 卖出时间（已卖出时显示） */}
        {order.sellStatus === 'sold' && order.sellConfirmedAt && (
          <div className="flex justify-between items-center">
            <span className="text-[#9CA3AF]">卖出时间</span>
            <span className="text-[#64748B]">{formatOrderDateTime(order.sellConfirmedAt)}</span>
          </div>
        )}
        {/* 订单编号 */}
        <div className="flex justify-between items-center">
          <span className="text-[#9CA3AF]">订单编号</span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[12px] text-[#64748B] tracking-wide">{orderNo}</span>
            {isAdvanced ? (
              order.status === 'pending' && (order as any).advancedCancelable && (
                <button
                  onClick={() => {
                    if (window.confirm('确认撤销该高级委托？服务端将再次按当前ETH价格判断是否可撤。')) {
                      cancelAdvancedMutation.mutate({ ledgerId: 52, orderId: order.id });
                    }
                  }}
                  disabled={cancelAdvancedMutation.isPending}
                  className="text-xs font-medium px-2 py-0.5 rounded border"
                  style={{ color: '#EF4444', borderColor: '#FECACA', backgroundColor: '#FEF2F2' }}>
                  {cancelAdvancedMutation.isPending ? '撤销中...' : '撤销'}
                </button>
              )
            ) : ((order.status === 'pending' || order.sellStatus === 'selling') && (
              <button
                onClick={() => {
                  const msg = order.sellStatus === 'selling' ? '确认撒销委托卖出？' : '确认撒销该委托单？';
                  if (window.confirm(msg)) { cancelMutation.mutate({ ledgerId, orderId: order.id }); }
                }}
                disabled={cancelMutation.isPending}
                className="text-xs font-medium px-2 py-0.5 rounded border"
                style={{ color: '#EF4444', borderColor: '#FECACA', backgroundColor: '#FEF2F2' }}>
                {cancelMutation.isPending ? '撒销中...' : order.sellStatus === 'selling' ? '撒卖' : '撒单'}
              </button>
            ))}
          </div>
        </div>

      </div>

      {/* 收益权档位表：普通无损合约沿用原展示；高级委托在真实履约成交后共用同一权益区。 */}
      {isContract && order.side === 'buy' && (
        <div className="pt-2" style={{ borderTop: '1px solid #E0E8FF' }}>
          {/* 扫描状态栏 */}
          <div className="flex items-center justify-between mb-2">
            <span className="font-semibold" style={{ color: '#1A56DB' }}>收益权扫描</span>
            {order.sellStatus === 'sold' ? (
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: '#6B7280' }} />
                <span style={{ color: '#6B7280' }}>已结束</span>
              </div>
            ) : tierData?.scanStatus ? (
              <div className="flex items-center gap-1">
                {tierData.scanStatus.scanning ? (
                  <><Loader2 className="w-2.5 h-2.5 animate-spin" style={{ color: '#F59E0B' }} />
                  <span style={{ color: '#F59E0B' }}>扫描中...</span></>
                ) : (
                  <><span className="w-1.5 h-1.5 rounded-full inline-block animate-pulse" style={{ backgroundColor: '#0EA56A' }} />
                  <span style={{ color: '#0EA56A' }}>实时扫描中</span></>
                )}
              </div>
            ) : tierLoading ? (
              <span style={{ color: '#9CA3AF' }}>加载中...</span>
            ) : (
              <span style={{ color: '#9CA3AF' }}>等待扫描</span>
            )}
          </div>

          {/* 扫描信息 */}
          {(tierData?.scanStatus?.lastScanAt || (tierData?.scanCount ?? 0) > 0) ? (
            <div className="rounded-lg px-3 py-2 mb-2 text-[12px]" style={{ backgroundColor: '#F5F7FF' }}>

              {/* 用 grid 布局：标签列 | 价格列 | 时间列 */}
              <div className="grid gap-y-1.5" style={{ gridTemplateColumns: '3.5rem 1fr auto' }}>

                {/* 累计扫描行 */}
                <span className="text-[#9CA3AF]">累计扫描</span>
                <span className="font-semibold text-[#1A56DB]">{tierData?.scanCount ?? 0} 次</span>
                <span className="text-[#94A3B8] text-right">每10秒一次</span>

                {/* 上次扫描行 */}
                {(tierData?.latestLowPrice || tierData?.scanStatus?.lastScanAt) && (
                  <>
                    <span className="text-[#9CA3AF]">上次扫描</span>
                    <span className="font-semibold text-[#EF4444]">
                      {tierData?.latestLowPrice ? `${parseFloat(tierData.latestLowPrice).toLocaleString()} USDT` : '--'}
                    </span>
                    <span className="text-[#94A3B8] text-right">
                      {tierData?.scanStatus?.lastScanAt
                        ? new Date(tierData.scanStatus.lastScanAt).toLocaleString('zh-CN', { month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' })
                        : '--'}
                    </span>
                  </>
                )}

                {/* 历史最低行 */}
                {tierData?.allTimeLowPrice && (
                  <>
                    <span className="text-[#9CA3AF]">历史最低</span>
                    <span className="font-semibold text-[#EF4444]">
                      {parseFloat(tierData.allTimeLowPrice).toLocaleString()} USDT
                    </span>
                    <span className="text-[#94A3B8] text-right">
                      {tierData?.allTimeLowAt
                        ? new Date(tierData.allTimeLowAt).toLocaleString('zh-CN', { month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' })
                        : '--'}
                    </span>
                  </>
                )}

              </div>
            </div>
          ) : !tierLoading && (
            <div className="rounded-lg px-3 py-2 mb-2 text-[12px]" style={{ backgroundColor: '#F5F7FF' }}>
              <div className="flex justify-between items-center">
                <span className="text-[#9CA3AF] w-14 shrink-0">累计扫描</span>
                <span>
                  <span className="text-[#CBD5E1]">0 次</span>
                  <span className="text-[#CBD5E1] mx-1.5">·</span>
                  <span className="text-[#94A3B8]">每10秒一次</span>
                </span>
              </div>
            </div>
          )}

          {/* 收益权档位表 */}
          <div className="mb-1.5 flex items-center gap-2" style={{ color: '#6B7A9A' }}>
            <span>收益权档位表</span>
            {tierData?.tierMode === 'linear'
              ? <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium" style={{ backgroundColor: '#EFF6FF', color: '#3B82F6', border: '1px solid #BFDBFE' }}>线性档位</span>
              : <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium" style={{ backgroundColor: '#FFF7ED', color: '#D97706', border: '1px solid #FED7AA' }}>阶梯档位</span>
            }
          </div>

          {tierData?.tierMode === 'linear' ? (() => {
            // ===== 线性模式档位表 =====
            const buyPrice = parseFloat(order.limitPrice);
            const allTimeLow = tierData?.allTimeLowPrice ? parseFloat(String(tierData.allTimeLowPrice)) : 0;
            // 精确到0.01%的实际跌幅
            const currentDropPct = (allTimeLow > 0 && buyPrice > 0) ? (buyPrice - allTimeLow) / buyPrice * 100 : 0;
            const currentEquityPct = Math.max(0, 100 - currentDropPct);
            // 只生成已触发的节点：每1%一行，从-1%到当前跌幅（向下取整到0.01%）
            const maxDropFloor = Math.floor(currentDropPct * 100) / 100; // 精确到0.01%
            // 生成节点：每1%一个整数节点，只到已触发的最大整数跌幅
            const maxDropInt = Math.floor(currentDropPct); // 已触发的最大整数跌幅
            const nodes1pct = Array.from({ length: maxDropInt }, (_, i) => i + 1);
            return (
              <>
                <div className="grid grid-cols-4 text-xs mb-1 px-1" style={{ color: '#9CA3AF' }}>
                  <span>跌幅</span>
                  <span className="text-center">收益权</span>
                  <span className="text-center">触发时间</span>
                  <span className="text-right">触发价格</span>
                </div>
                {/* 基准行 */}
                <div className="grid grid-cols-4 items-center py-1 px-1 rounded-lg mb-0.5"
                  style={currentDropPct < 1
                    ? { backgroundColor: 'rgba(14,165,106,0.1)', border: '1px solid rgba(14,165,106,0.4)' }
                    : { backgroundColor: '#F8FAFF' }}>
                  <span style={{ color: currentDropPct < 1 ? '#0EA56A' : '#9CA3AF', fontWeight: currentDropPct < 1 ? 600 : 400 }}>基准</span>
                  <span className="text-center font-semibold" style={{ color: currentDropPct < 1 ? '#0EA56A' : '#9CA3AF' }}>100%</span>
                  <span className="text-center" style={{ color: '#C0C8D8' }}>--</span>
                  <span className="text-right" style={{ color: '#C0C8D8' }}>{buyPrice > 0 ? buyPrice.toLocaleString() : '--'}</span>
                </div>
                {/* 每1%一行，只显示已触发的整数节点 */}
                {nodes1pct.map((dropInt) => {
                  const triggerPrice = buyPrice > 0 ? buyPrice * (1 - dropInt / 100) : 0;
                  const equityAtNode = 100 - dropInt;
                  const isCurrentNode = dropInt === maxDropInt && currentDropPct % 1 < 0.01;
                  const isLastNode = dropInt === maxDropInt;
                  return (
                    <div key={dropInt} className="grid grid-cols-4 items-center py-1 px-1 rounded-lg mb-0.5"
                      style={isLastNode
                        ? { backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)' }
                        : { backgroundColor: '#EEF2FF' }}>
                      <span style={{ color: isLastNode ? '#EF4444' : '#6B7A9A', fontWeight: isLastNode ? 600 : 400 }}>-{dropInt}%</span>
                      <span className="text-center font-semibold" style={{ color: isLastNode ? '#EF4444' : '#1A56DB' }}>{equityAtNode}%</span>
                      <span className="text-center text-xs" style={{ color: '#D0DBFF' }}>--</span>
                      <span className="text-right" style={{ color: '#EF4444' }}>
                        {triggerPrice > 0 ? triggerPrice.toFixed(2) : '--'}
                      </span>
                    </div>
                  );
                })}
                {/* 当前精确节点行（如果跌幅有小数部分，额外显示一行精确值） */}
                {currentDropPct > 0 && currentDropPct % 1 > 0.005 && (
                  <div className="grid grid-cols-4 items-center py-1 px-1 rounded-lg mb-0.5"
                    style={{ backgroundColor: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.5)' }}>
                    <span style={{ color: '#EF4444', fontWeight: 700 }}>-{currentDropPct.toFixed(2)}%</span>
                    <span className="text-center font-bold" style={{ color: '#EF4444' }}>{currentEquityPct.toFixed(2)}%</span>
                    <span className="text-center text-xs" style={{ color: '#D0DBFF' }}>当前</span>
                    <span className="text-right" style={{ color: '#EF4444' }}>
                      {allTimeLow > 0 ? allTimeLow.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : '--'}
                    </span>
                  </div>
                )}
              </>
            );
          })() : (
            <>
              {/* 表头 */}
              <div className="grid grid-cols-4 text-xs mb-1 px-1" style={{ color: '#9CA3AF' }}>
                <span>跌幅档</span>
                <span className="text-center">收益权</span>
                <span className="text-center">触发时间</span>
                <span className="text-right">触发价格</span>
              </div>
              {/* 第0档：未触发，收益权100% */}
              <div className="grid grid-cols-4 items-center py-1 px-1 rounded-lg mb-0.5"
                style={currentTier === 0
                  ? { backgroundColor: 'rgba(14,165,106,0.1)', border: '1px solid rgba(14,165,106,0.4)' }
                  : { backgroundColor: '#F8FAFF' }}>
                <span style={{ color: currentTier === 0 ? '#0EA56A' : '#9CA3AF', fontWeight: currentTier === 0 ? 600 : 400 }}>基准</span>
                <span className="text-center font-semibold" style={{ color: currentTier === 0 ? '#0EA56A' : '#9CA3AF' }}>100%</span>
                <span className="text-center" style={{ color: '#C0C8D8' }}>--</span>
                <span className="text-right" style={{ color: '#C0C8D8' }}>{parseFloat(order.limitPrice).toLocaleString()}</span>
              </div>
              {/* 9档 */}
              {TIER_LABELS.map(({ tier, drop, ratio, pct }) => {
                const trigger = (tierData?.triggers || []).find((t: any) => t.tier === tier);
                const isCurrentTier = currentTier === tier;
                const isTriggered = triggeredTiers.has(tier);
                return (
                  <div key={tier} className="grid grid-cols-4 items-center py-1 px-1 rounded-lg mb-0.5"
                    style={isCurrentTier
                      ? { backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)' }
                      : isTriggered
                      ? { backgroundColor: '#EEF2FF' }
                      : { backgroundColor: '#F8FAFF' }}>
                    <span style={{ color: isCurrentTier ? '#EF4444' : isTriggered ? '#6B7A9A' : '#C0C8D8', fontWeight: isCurrentTier ? 600 : 400 }}>{drop}</span>
                    <span className="text-center font-semibold" style={{ color: isCurrentTier ? '#EF4444' : isTriggered ? '#1A56DB' : '#C0C8D8' }}>{pct}</span>
                    <span className="text-center text-xs" style={{ color: isTriggered ? '#9CA3AF' : '#D0DBFF' }}>
                      {trigger ? new Date(trigger.triggeredAt).toLocaleString('zh-CN', { month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' }) : '--'}
                    </span>
                    <span className="text-right" style={{ color: isTriggered ? '#EF4444' : '#C0C8D8' }}>
                      {trigger
                        ? parseFloat(trigger.triggerPrice).toLocaleString()
                        : parseFloat(order.limitPrice) > 0
                          ? (parseFloat(order.limitPrice) * (1 - tier * 0.1)).toFixed(2)
                          : '--'
                      }
                    </span>
                  </div>
                );
              })}
            </>
          )}
          {/* 当前收益权摘要 + 市值 + 管理费 */}
          <div className="mt-2 rounded-lg p-3" style={{ backgroundColor: '#EEF2FF' }}>
            {(() => {
              const qty = parseFloat(order.quantity);
              let pct: number;
              let pctStr: string;
              if (tierData?.tierMode === 'linear') {
                const buyP = parseFloat(order.limitPrice);
                const allLow = tierData?.allTimeLowPrice ? parseFloat(String(tierData.allTimeLowPrice)) : 0;
                pct = (buyP > 0 && allLow > 0) ? Math.max(0, 1 - (buyP - allLow) / buyP) : 1.0;
                pctStr = (pct * 100).toFixed(2) + '%';
              } else {
                pctStr = currentTier === 0 ? '100%' : (TIER_LABELS[currentTier - 1]?.pct || '100%');
                pct = parseFloat(pctStr) / 100;
              }
              const remaining = qty * pct;
              const displayRemaining = formatCoinQty(remaining, order.coin);
              const displayQty = formatCoinQty(qty, order.coin);
              const scanPrice = tierData?.scanStatus?.lowestPrice ? parseFloat(String(tierData.scanStatus.lowestPrice))
                : (tierData?.latestLowPrice ? parseFloat(String(tierData.latestLowPrice)) : 0);
              const refPrice = livePrice > 0 ? livePrice : scanPrice;
              const refPriceLabel = livePrice > 0 ? '' : (scanPrice > 0 ? '扫描价' : '');
              const marketValue = refPrice > 0 ? remaining * refPrice : null;
              const amount = parseFloat(order.amount);
              const tradeValue = order.isGift ? amount : amount * orderMultiplier;
              const dailyFee = tradeValue / 0.75 * 0.12 / 365;
              // 已撤单的委买订单：管理费为0
              const isCancelledBuy = order.status === 'cancelled';
              const startDate = feeStartAt ? new Date(feeStartAt) : null;
              const startDay = startDate ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()) : null;
              const endDate = order.sellStatus === 'sold' && order.sellConfirmedAt ? new Date(order.sellConfirmedAt) : new Date();
              const endDay = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
              endDay.setHours(0,0,0,0);
              const holdDays = isCancelledBuy || !startDay ? 0 : Math.max(1, Math.floor((endDay.getTime() - startDay.getTime()) / (1000*60*60*24)) + 1);
              const totalFee = isCancelledBuy || !startDay ? 0 : dailyFee * holdDays;
              const tierColor = currentTier === 0 ? '#0EA56A' : '#EF4444';
              const labelStyle = { color: '#6B7A9A' } as React.CSSProperties;
              const dimStyle = { color: '#9CA3AF' } as React.CSSProperties;
              return (
                <>
                  <div className="flex justify-between items-center text-xs">
                    <span style={labelStyle}>当前收益权</span>
                    <span className="font-semibold" style={{ color: tierData?.tierMode === 'linear' ? (pct < 1 ? '#EF4444' : '#0EA56A') : tierColor }}>
                      {tierData?.tierMode === 'linear'
                        ? <>{pctStr}<span className="font-normal ml-1" style={dimStyle}>(线性)</span></>
                        : <>{currentTier === 0 ? '100%' : TIER_LABELS[currentTier - 1]?.pct || '--'}<span className="font-normal ml-1" style={dimStyle}>({currentTier === 0 ? '1/1' : TIER_LABELS[currentTier - 1]?.ratio || '--'})</span></>
                      }
                    </span>
                  </div>
                  <div className="my-1.5" style={{ borderTop: '1px solid #D1D9F0' }} />
                  <div className="flex justify-between items-center text-xs">
                    <span style={labelStyle} className="shrink-0 mr-2">当前持仓数量</span>
                    <span style={dimStyle} className="text-right">{displayQty} × {pctStr} = <span className="font-semibold" style={{ color: '#1A2340' }}>{displayRemaining} {order.coin}</span></span>
                  </div>
                  <div className="flex justify-between items-center text-xs mt-1">
                    <span style={labelStyle} className="shrink-0 mr-2">当前市値{refPriceLabel ? <span style={dimStyle}> ({refPriceLabel})</span> : null}</span>
                    {marketValue !== null
                      ? <span style={dimStyle} className="text-right">{displayRemaining} × {refPrice.toLocaleString('zh-CN', { maximumFractionDigits: 2 })} = <span className="font-semibold" style={{ color: '#1A56DB' }}>{marketValue.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} u</span></span>
                      : <span style={dimStyle}>--</span>}
                  </div>
                  <div className="flex justify-between items-center text-xs mt-1">
                    <span style={labelStyle} className="shrink-0 mr-2">管理费</span>
                    <span style={dimStyle} className="text-right">
                      {isCancelledBuy
                        ? <span className="font-semibold" style={{ color: '#1A2340' }}>0 u（已撤单）</span>
                        : <>{dailyFee.toFixed(4)}u × {holdDays}天 = <span className="font-semibold" style={{ color: '#1A2340' }}>{totalFee.toFixed(4)}u</span>{parseFloat(order.prepaidFee || '0') > 0 && <span style={{ color: '#0EA56A' }}>（已付 {parseFloat(order.prepaidFee).toFixed(2)}u）</span>}</>
                      }
                    </span>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 主页面 ───────────────────────────────────────────────

// ─── 备注折叠面板（与资方管理 FunderNoteRow 一致）────────────────
interface FinanceNoteItem { text: string; time: string; userId?: number; userName?: string; userAvatar?: string; }

function parseFinanceNotes(raw: string): FinanceNoteItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as FinanceNoteItem[];
  } catch {}
  return [{ text: raw, time: '' }];
}
function CPNoteAvatar({ name, avatar }: { name?: string; avatar?: string }) {
  if (avatar) return <img src={avatar} alt={name || ''} className="w-5 h-5 rounded-full object-cover shrink-0" style={{ border: '1px solid #E0E7FF' }} />;
  if (!name) return <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center" style={{ backgroundColor: '#E5E7EB' }}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>;
  const initials = name.slice(0, 1).toUpperCase();
  const colors = ['#6366F1','#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6'];
  const color = colors[name.charCodeAt(0) % colors.length] || '#6366F1';
  return <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold text-white" style={{ backgroundColor: color }}>{initials}</div>;
}

function formatFinanceNoteTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${m}月${day}日 ${h}:${min}:${s}`;
}

const FinanceEditIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5 }}>
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
);

function NoteRow({ orderId, ledgerId, initialNote, onSaved, currentUser, ownerUser, isAdmin }: {
  orderId: number;
  ledgerId: number;
  initialNote: string;
  onSaved: (note: string) => void;
  currentUser?: { id: number; name?: string; username?: string; avatar?: string };
  ownerUser?: { name?: string; avatar?: string };
  isAdmin?: boolean;
}) {
  const [notes, setNotes] = useState<FinanceNoteItem[]>(() => parseFinanceNotes(initialNote));
  const [expanded, setExpanded] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const updateNote = trpc.ledger.financeUpdatePublicNote.useMutation();
  const updateFunderNote = trpc.ledger.funderUpdatePublicNote.useMutation();
  const canEdit = (note: FinanceNoteItem) => isAdmin || (currentUser && note.userId && note.userId === currentUser.id);

  const saveNotes = async (newNotes: FinanceNoteItem[]) => {
    setSaving(true);
    try {
      const raw = JSON.stringify(newNotes);
      const canonical = ledgerId === 52
        ? (await updateFunderNote.mutateAsync({ id: orderId, ledgerId, publicNote: raw })).publicNote || ''
        : (await updateNote.mutateAsync({ id: orderId, ledgerId, publicNote: raw }), raw);
      setNotes(parseFinanceNotes(canonical));
      onSaved(canonical);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (idx: number) => {
    if (!editValue.trim()) return;
    const newNotes = notes.map((n, i) =>
      i === idx ? { ...n, text: editValue.trim(), time: new Date().toISOString() } : n
    );
    await saveNotes(newNotes);
    setEditingIdx(null);
  };

  const handleAddNote = () => {
    const newNotes = [...notes, { text: '', time: new Date().toISOString(), userId: currentUser?.id, userName: currentUser?.name || currentUser?.username, userAvatar: currentUser?.avatar || undefined }];
    setNotes(newNotes);
    setEditingIdx(newNotes.length - 1);
    setEditValue('');
    setExpanded(true);
  };

  const handleDelete = async (idx: number) => {
    await saveNotes(notes.filter((_, i) => i !== idx));
  };

  const handleSaveNew = async (idx: number) => {
    if (!editValue.trim()) {
      setNotes(notes.filter((_, i) => i !== idx));
      setEditingIdx(null);
      return;
    }
    const newNotes = notes.map((n, i) =>
      i === idx ? { ...n, text: editValue.trim(), time: new Date().toISOString() } : n
    );
    await saveNotes(newNotes);
    setEditingIdx(null);
  };

  return (
    <div className="px-4 py-2 text-xs" style={{ borderTop: '1px solid #E8EFFF' }} onClick={e => e.stopPropagation()}>
      {/* 标题行：备注（左）+ 展开箭头（右） */}
      <div
        className="flex items-center justify-between cursor-pointer select-none"
        onClick={() => setExpanded(v => !v)}
      >
        <div className="flex items-center gap-1.5">
          <span className="shrink-0" style={{ color: '#9CA3AF' }}>备注</span>
          {notes.length > 0 && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full" style={{ backgroundColor: '#EEF2FF', color: '#6366F1' }}>{notes.length}</span>
          )}
        </div>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', flexShrink: 0 }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>

      {/* 展开状态：显示所有条目，条目间用横线分隔，最后一条下方有添加按钮 */}
      {expanded && (
        <div className="mt-1.5">
          {notes.length === 0 && (
            <div style={{ color: '#C0C8D8' }} className="py-1">暂无备注</div>
          )}
          {notes.map((note, idx) => (
            <div key={idx}>
              {idx > 0 && <div style={{ borderTop: '1px solid #E8EFFF' }} className="my-1" />}
              {editingIdx === idx ? (
                <div className="flex items-center gap-1 py-0.5">
                  <input
                    autoFocus
                    className="flex-1 text-xs border rounded px-1.5 py-0.5 outline-none"
                    style={{ borderColor: '#C7D7FF', color: '#1A2340', minWidth: 0 }}
                    value={editValue}
                    onChange={e => setEditValue(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') { note.text ? handleSaveEdit(idx) : handleSaveNew(idx); }
                      if (e.key === 'Escape') { setEditingIdx(null); if (!note.text) setNotes(notes.filter((_, i) => i !== idx)); }
                    }}
                    placeholder="输入备注..."
                    maxLength={200}
                  />
                  <button
                    onClick={() => note.text ? handleSaveEdit(idx) : handleSaveNew(idx)}
                    disabled={saving}
                    className="shrink-0 text-xs px-2 py-0.5 rounded"
                    style={{ background: '#3B82F6', color: '#fff' }}
                  >{saving ? '...' : '保存'}</button>
                  <button
                    onClick={() => { setEditingIdx(null); if (!note.text) setNotes(notes.filter((_, i) => i !== idx)); }}
                    className="shrink-0 text-xs px-1.5 py-0.5 rounded"
                    style={{ background: '#F3F4F6', color: '#6B7280' }}
                  >取消</button>
                </div>
              ) : (
                <div className="py-0.5">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <CPNoteAvatar name={note.userId ? note.userName : (ownerUser?.name || currentUser?.name || currentUser?.username)} avatar={note.userId ? note.userAvatar : (ownerUser?.avatar || currentUser?.avatar)} />
                    {(note.userId ? note.userName : (ownerUser?.name || currentUser?.name || currentUser?.username)) && <span className="text-[10px] font-medium" style={{ color: '#6B7280' }}>{note.userId ? note.userName : (ownerUser?.name || currentUser?.name || currentUser?.username)}</span>}
                    {note.time && <span className="text-[10px]" style={{ color: '#C0C8D8' }}>{formatFinanceNoteTime(note.time)}</span>}
                    {canEdit(note) && (
                      <div className="ml-auto flex items-center gap-1">
                        <button onClick={() => { setEditingIdx(idx); setEditValue(note.text); }} className="p-0.5" title="编辑">
                          <FinanceEditIcon />
                        </button>
                        <button onClick={() => handleDelete(idx)} className="p-0.5" title="删除">
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="pl-6 break-all" style={{ color: '#4B5563' }}>{note.text}</div>
                </div>
              )}
            </div>
          ))}
          {/* 添加按钮在最后一条下方 */}
          <div style={{ borderTop: notes.length > 0 ? '1px solid #E8EFFF' : 'none' }} className="mt-1 pt-1">
            <button
              type="button"
              onClick={handleAddNote}
              className="flex items-center gap-1"
              style={{ color: '#9CA3AF' }}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span style={{ fontSize: '11px' }}>添加备注</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CryptoPrediction() {
  const [, params] = useRoute("/ledger/:id/crypto-prediction");
  const [, setLocation] = useLocation();
  const ledgerId = parseInt(params?.id || "0");

  const urlParams = new URLSearchParams(window.location.search);
  const viewAsUserId = urlParams.get("viewAs") ? parseInt(urlParams.get("viewAs")!) : undefined;
  const initialCoin = (urlParams.get("coin") || "ETH").toUpperCase();
  const [coinKey, setCoinKey] = useState<string>(COIN_CONFIG[initialCoin] ? initialCoin : "ETH");
  const coin = COIN_CONFIG[coinKey];

  const [interval, setIntervalVal] = useState("1h");
  const initialTab = (() => {
    const t = urlParams.get("tab");
    if (t === "market" || t === "spot" || t === "contract" || t === "finance" || t === "gujian") return t;
    return "contract";
  })() as "contract" | "spot" | "market" | "finance" | "gujian";
  const [tab, setTab] = useState<"contract" | "spot" | "market" | "finance" | "gujian">(initialTab);
  // 首页分流进入时隐藏 Tab 切换区（hideTab=1）
  const hideTab = urlParams.get("hideTab") === "1";
  // 交易所佣金仅在52号账本启用；C入口仍由服务端返回的真实业务资格决定是否显示。
  const showExchangeCommissionPreview = ledgerId === 52;
  const requestedFinanceSection = urlParams.get('section');
  // 谷底增筹建仓表单抽屉状态
  const [showOrderForm, setShowOrderForm] = useState(false);
  // 谷底增筹订单列表筛选
  const [contractStatusFilter, setContractStatusFilter] = useState<'all'|'pending'|'holding'|'selling'|'sold'|'cancelled'>('holding');
  const [contractCoinFilter, setContractCoinFilter] = useState<'all'|'BTC'|'ETH'|'SOL'>('all');
  // 米伴活动订单可与状态、币种叠加；从米伴结算页带 miban=1 进入时默认开启。
  const [contractActivityFilter, setContractActivityFilter] = useState<boolean>(() => urlParams.get('miban') === '1');
  // 5X订单筛选（与米单互斥）
  const [contractFiveXFilter, setContractFiveXFilter] = useState<boolean>(() => urlParams.get('fivex') === '1');
  // 下单抽屉：谷底增筹 / 5X 切换（仅52号）；5X市价（时间元价）
  const [fiveXMode, setFiveXMode] = useState(false);
  const [fiveXMarket, setFiveXMarket] = useState(false);
  // 新建订单类型下拉（谷底增筹 / 米单 / 5X）
  const [showNewOrderMenu, setShowNewOrderMenu] = useState(false);
  const [mibanMode, setMibanMode] = useState(false);
  // 从米伴订单页“优惠”进入：只聚焦该米伴订单对应的米单，并自动展开详情。
  const [mibanFocusOrderId, setMibanFocusOrderId] = useState<number | null>(() => {
    const raw = Number(urlParams.get('mibanOrderId'));
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  });

  // 委托交易面板状态
  const [orderSide, setOrderSide] = useState<"buy" | "sell" | "advanced">("buy");
  const [orderAmount, setOrderAmount] = useState("");
  const [orderPrice, setOrderPrice] = useState("");
  const [priceMode, setPriceMode] = useState<'market' | 'limit'>('market'); // 委买价格模式：市价 or 限价
  // 预览阶段仅展示高级委托确认信息，绝不调用真实下单接口。
  const [showAdvancedPreviewConfirm, setShowAdvancedPreviewConfirm] = useState(false);
  // 高级委托价格滚轮默认展开到2200 / 2100 / 2000三档，2100位于中间。
  const [isAdvancedPriceWheelOpen, setIsAdvancedPriceWheelOpen] = useState(false);
  const advancedPriceWheelRef = useRef<HTMLDivElement>(null);
  const [sliderPct, setSliderPct] = useState(0);
  useEffect(() => {
    if (!isAdvancedPriceWheelOpen || !advancedPriceWheelRef.current) return;
    const selectedPrice = Number(orderPrice || 2100);
    const selectedIndex = Math.max(0, ADVANCED_ETH_PRICE_OPTIONS.indexOf(selectedPrice as typeof ADVANCED_ETH_PRICE_OPTIONS[number]));
    const frame = requestAnimationFrame(() => advancedPriceWheelRef.current?.scrollTo({ top: selectedIndex * 40, behavior: 'auto' }));
    return () => cancelAnimationFrame(frame);
  }, [isAdvancedPriceWheelOpen, orderPrice]);
  // 委卖时选中的买入订单 id（支持多选批量卖出）
  const [selectedSellOrderIds, setSelectedSellOrderIds] = useState<Set<number>>(new Set());
  // 订单详情展开状态
  const [orderDetailId, setOrderDetailId] = useState<number | null>(null);
  // 日期气泡展开状态
  const [expandedDateId, setExpandedDateId] = useState<number | null>(null);
  // 订单列表排序状态
  const [orderSortKey, setOrderSortKey] = useState<'time' | 'coin' | 'amount' | 'status'>('time');
  const [orderSortDir, setOrderSortDir] = useState<'desc' | 'asc'>('desc');
  const [showFeeModal, setShowFeeModal] = useState(false);
  // 账本信息（用于判断类型，定制 Tab 名称）
  const { data: ledgerInfo } = trpc.ledger.getById.useQuery(
    { ledgerId },
    { enabled: !!ledgerId, staleTime: 60000 }
  );
  const isCustomAF = (ledgerInfo as any)?.type === 'custom_af';
  const isOwner = (ledgerInfo as any)?.userRole === 'owner';
  const isLedgerCommissionManager = ['owner', 'admin'].includes(String((ledgerInfo as any)?.userRole || '').toLowerCase());
  const commissionAdminWorkspaceRequested = showExchangeCommissionPreview && urlParams.get('commissionAdmin') === '1';
  // 管理员从账本首页进入的是独立工作页；代入用户视角时回到融资付息页内的 C 标签。
  const isCommissionAdminWorkspace = commissionAdminWorkspaceRequested && !viewAsUserId && isLedgerCommissionManager;
  // 管理员从佣金工作台明确选择成员后，必须直接进入该成员的C页，不受融资订单角色判断影响。
  const isCommissionMemberViewRequested = Boolean(viewAsUserId) && requestedFinanceSection === 'commission';
  // 即使用户尚未具备业务资格，也先读取一次本人的佣金摘要；C入口据此决定是否显示。
  // 服务端的hasCommissionBusiness仅在「本人已登记」或「存在实际团队分佣」时为true。
  const commissionTabDashboardQuery = trpc.ledger.okxCommissionGetDashboard.useQuery(
    {
      ledgerId: 52,
      viewAsUserId: viewAsUserId || undefined,
      viewerScopeUserId: viewAsUserId || undefined,
    },
    { enabled: showExchangeCommissionPreview && !isCommissionAdminWorkspace, staleTime: 10_000, refetchOnWindowFocus: false },
  );
  const hasCommissionBusiness = Boolean((commissionTabDashboardQuery.data as any)?.hasCommissionBusiness);
  const canShowCommissionFinanceTab = showExchangeCommissionPreview
    && !isCommissionAdminWorkspace
    && (isLedgerCommissionManager || hasCommissionBusiness || isCommissionMemberViewRequested);
  // C入口旁的团队人数与佣金页采用同一服务端口径：仅统计当前用户实际有分佣关系的成员，不含本人。
  const commissionTeamMemberCount = Number((commissionTabDashboardQuery.data as any)?.team?.summary?.customerCount || 0);
  // 退出佣金用户视角时必须回到固定的管理员工作台地址，不能沿用成员页的
  // viewAs、二级页签或其他查询状态，否则可能短暂显示刚才成员的个人数据。
  const exitCommissionMemberView = () => {
    const currentParams = new URLSearchParams(window.location.search);
    const nextParams = new URLSearchParams({
      tab: 'finance',
      hideTab: '1',
      commissionAdmin: '1',
      section: 'commission',
    });
    const preview = currentParams.get('preview');
    if (preview) nextParams.set('preview', preview);
    setLocation(`/ledger/${ledgerId}/crypto-prediction?${nextParams.toString()}`);
  };
  // 非管理员成员的 T+0 入口统一放在融资付息的“本人 / 参与 / T”二级页签中。
  // 服务端仍按当前用户（或经校验的代入用户）强制隔离为个人只读数据。
  const canLoadMemberT0Tab = ledgerId === 52
    && tab === 'finance'
    && Boolean((ledgerInfo as any)?.userRole)
    && !isOwner;
  const t0MemberJournalQuery = trpc.ledger.t0GetJournal.useQuery(
    { ledgerId: 52 },
    { enabled: canLoadMemberT0Tab, retry: false, staleTime: 30_000 },
  );
  const memberT0OrderCount = Array.isArray((t0MemberJournalQuery.data as any)?.entries)
    ? (t0MemberJournalQuery.data as any).entries.length
    : 0;
  const memberHasT0Orders = (t0MemberJournalQuery.data as any)?.viewerMode === 'member'
    && memberT0OrderCount > 0;

  // 融资付息：所有自定义账本成员均可在融资付息 Tab 查询自己的订单与参与订单
  // 52号账本是固定的 custom_af。普通成员首次进入时，getById 还会执行自动准入检查；
  // 不应让这项元数据检查阻塞订单列表请求，否则会长期停在骨架屏。
  const canLoadFinanceOrders = !!ledgerId && tab === 'finance' && (isCustomAF || ledgerId === 52);
  const {
    data: financeOrdersData,
    refetch: refetchFinanceOrders,
    isPending: financeOrdersPending,
    error: financeOrdersError,
  } = trpc.ledger.financeGetOrders.useQuery(
    { ledgerId, ...(viewAsUserId ? { viewAsUserId } : {}) },
    // 订单页以列表优先；短暂缓存避免从「卡片 / 订单」或返回页面时重复拉取同一份数据。
    { enabled: canLoadFinanceOrders, retry: 1, staleTime: 30000, refetchOnWindowFocus: false }
  );
  const financeOrders: any[] = (financeOrdersData as any)?.orders ?? [];
  const [sharedOrdersExpanded, setSharedOrdersExpanded] = useState(false);
  const [mySharedCollExpanded, setMySharedCollExpanded] = useState(true);
  const [mySoloCollExpanded, setMySoloCollExpanded] = useState(true);
  // 融资订单子tab：全部 / 股 / 币 / 共享
  // 融资订单三层筛选
  const [financeL2Tab, setFinanceL2Tab] = useState<'mine' | 'shared' | 't0' | 'commission'>(
    () => canShowCommissionFinanceTab && requestedFinanceSection === 'commission' ? 'commission' : 'mine',
  );
  const [financeL3Tab, setFinanceL3Tab] = useState<'all' | 'stock' | 'crypto' | 'settled'>('all');
  useEffect(() => {
    if (requestedFinanceSection === 'commission' && canShowCommissionFinanceTab) setFinanceL2Tab('commission');
    if (financeL2Tab === 't0' && !memberHasT0Orders) setFinanceL2Tab('mine');
    if (financeL2Tab === 'commission' && !canShowCommissionFinanceTab) setFinanceL2Tab('mine');
  }, [canShowCommissionFinanceTab, financeL2Tab, memberHasT0Orders, requestedFinanceSection]);
  const [financeOrderSearch, setFinanceOrderSearch] = useState('');
  const financeOrderSearchTokens = useMemo(
    () => financeOrderSearch.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean),
    [financeOrderSearch],
  );
  // 融资付息统一使用订单模式，避免同一订单在不同展示模式下出现不同信息口径。
  const [financeViewMode] = useState<'card' | 'order'>('order');
  // 共享担保弹窗不得另起一套简化公式；直接复用每张订单卡已经展示的最终担保缺口。
  const [financeExposureGapMap, setFinanceExposureGapMap] = useState<Record<number, number>>({});
  const handleFinanceExposureGapChange = useCallback((orderId: number, gap: number) => {
    const canonicalOrderId = Number(orderId);
    if (!Number.isFinite(canonicalOrderId) || !Number.isFinite(gap)) return;
    setFinanceExposureGapMap(previous => previous[canonicalOrderId] === gap ? previous : { ...previous, [canonicalOrderId]: gap });
  }, []);
  // 融资付息：资产汇总
  const { data: financeAssetSummary } = trpc.ledger.financeGetAssetSummary.useQuery(
    { ledgerId },
    // 行情仅用于订单卡片的估值辅助展示；先显示订单，再补充实时价格。
    { enabled: canLoadFinanceOrders && financeOrdersData !== undefined, retry: 1, staleTime: 30000, refetchOnWindowFocus: false }
  );
  // 融资付息：实时价格（与资金方共用同一个 localStorage key）
  const FINANCE_PRICE_CACHE_KEY = `funder_live_prices_${ledgerId}`;
  const freshFinancePrices: Record<string, number> = (financeAssetSummary as any)?.livePrices ?? {};
  // 先读缓存，再用新鲜价格覆盖（保证某个币种价格获取失败时仍显示上次的值）
  let cachedFinancePrices: Record<string, number> = {};
  try { cachedFinancePrices = JSON.parse(localStorage.getItem(FINANCE_PRICE_CACHE_KEY) || '{}'); } catch {}
  const financeLivePrices: Record<string, number> = { ...cachedFinancePrices, ...freshFinancePrices };
  // 有新鲜价格时更新缓存（合并写入，保留未刷新到的币种旧价格）
  if (Object.keys(freshFinancePrices).length > 0) {
    try { localStorage.setItem(FINANCE_PRICE_CACHE_KEY, JSON.stringify(financeLivePrices)); } catch {}
  }

  // 当前登录用户（用于权限判断）
  const { data: meData } = trpc.auth.me.useQuery();
  const currentUserId = (meData as any)?.id;
  const canSeeQQ = currentUserId === 870413 || currentUserId === 4957151;

  // 5.25 定向开关：按账本ID立即读取，不能依赖普通成员可能延迟返回的账本类型元数据。
  const { data: switch525Data } = trpc.ledger.af525GetSwitch.useQuery(
    { ledgerId },
    { enabled: ledgerId === 52, staleTime: 30000, refetchOnWindowFocus: true }
  );
  // 当前有效倍数：52号账本开关开启时用 5，其他情况用 5.25
  const orderMultiplier = (ledgerId === 52 && (switch525Data as any)?.enabled) ? 5 : 5.25;
  // 5X：与时间元下单同源的ETH时间元价（服务端取价）；5X固定×5，不跟随5.25开关。
  const { data: fiveXPriceData } = trpc.ledger.afGet5XPrice.useQuery(
    { ledgerId },
    { enabled: ledgerId === 52 && (showOrderForm || contractFiveXFilter), refetchInterval: 3000, staleTime: 2000, refetchOnWindowFocus: false }
  );
  const fiveXPrice = Number((fiveXPriceData as any)?.price || 0);
  const fiveXCanBuy = !!(fiveXPriceData as any)?.canBuy;
  // 5X市价跳动：价格变化时短暂放大并按涨跌着色。
  const fiveXPrevPriceRef = useRef(0);
  const [fiveXTickDir, setFiveXTickDir] = useState(0);
  const [fiveXTicking, setFiveXTicking] = useState(false);
  useEffect(() => {
    if (!(fiveXPrice > 0)) return;
    const prev = fiveXPrevPriceRef.current;
    fiveXPrevPriceRef.current = fiveXPrice;
    if (prev > 0 && fiveXPrice !== prev) {
      setFiveXTickDir(fiveXPrice > prev ? 1 : -1);
      setFiveXTicking(true);
      const timer = setTimeout(() => setFiveXTicking(false), 800);
      return () => clearTimeout(timer);
    }
  }, [fiveXPrice]);

// 52号账本谷底增筹只允许限价委托；直接用账本ID判断，避免ledgerInfo加载状态导致市价入口漏出。
  const isGuDiZengChouLedger = ledgerId === 52;
  const isYJHOrAdmin = currentUserId === 4957151 || currentUserId === 870413;
  const { data: myMarketPermData } = trpc.ledger.afGetMyMarketOrderPermission.useQuery(
    { ledgerId },
    { enabled: isCustomAF && !isYJHOrAdmin, staleTime: 60000 }
  );
  const canUseMarketOrder = !isGuDiZengChouLedger && (isYJHOrAdmin || (myMarketPermData as any)?.enabled === true);

  // 谷底增筹强制限价；其他页面沿用既有的市价权限限制。
  useEffect(() => {
    if (isGuDiZengChouLedger && priceMode === 'market' && !fiveXMode) {
      setPriceMode('limit');
      setOrderPrice('');
      return;
    }
    if (!isGuDiZengChouLedger && !isYJHOrAdmin && myMarketPermData !== undefined && !(myMarketPermData as any)?.enabled) {
      setPriceMode('limit');
      setOrderPrice('');
    }
  }, [isGuDiZengChouLedger, priceMode, isYJHOrAdmin, myMarketPermData, fiveXMode]);

  // 可用余额（账本总资产）
  const { data: assetData } = trpc.ledger.afGetMyTotalAsset.useQuery(
    { ledgerId, ...(viewAsUserId ? { viewAsUserId } : {}) },
    // 融资付息列表不依赖谷底增筹的钱包汇总；避免切入融资页时与订单读取争抢数据库连接。
    { enabled: !!ledgerId && tab !== 'finance', staleTime: 30000 }
  );
  const availableUsdt = (assetData as any)?.available ?? (assetData as any)?.total ?? 0;
  // 委托订单
  const utils = trpc.useUtils();
  const { data: ordersData, isLoading: ordersLoading } = trpc.ledger.afGetOrders.useQuery(
    { ledgerId, ...(viewAsUserId ? { viewAsUserId } : {}) },
    { enabled: !!ledgerId && tab !== 'finance', staleTime: 30000, refetchOnWindowFocus: false, refetchOnMount: 'always' }
  );
  const orders: any[] = (ordersData as any[]) || [];
  // 订单列表排序计算
  const sortedOrders = useMemo(() => {
    // 先按状态和币种过滤
    const arr = orders.filter((o: any) => {
      // 米伴聚焦：只保留来源为该米伴订单的米单，忽略状态/币种筛选。
      if (mibanFocusOrderId) {
        const ids = Array.isArray(o.mibanSource?.mibanOrderIds) ? o.mibanSource.mibanOrderIds : [];
        return ids.map(Number).includes(mibanFocusOrderId);
      }
      const statusMatch = contractStatusFilter === 'all' ? true
        : contractStatusFilter === 'pending' ? (o.status === 'pending' && !o.sellStatus)
        : contractStatusFilter === 'holding' ? (o.status === 'completed' && (!o.sellStatus || o.sellStatus === 'sell_cancelled'))
        : contractStatusFilter === 'selling' ? (o.sellStatus === 'selling')
        : contractStatusFilter === 'sold' ? (o.sellStatus === 'sold')
        : contractStatusFilter === 'cancelled' ? (o.status === 'cancelled')
        : true;
      const coinMatch = contractCoinFilter === 'all' ? true : (o.coin === contractCoinFilter || o.coinKey === contractCoinFilter);
      const activityMatch = (!contractActivityFilter && !contractFiveXFilter)
        || (contractActivityFilter ? o.orderType === '米单' : isFiveXOrderType(o.orderType));
      return statusMatch && coinMatch && activityMatch;
    });
    arr.sort((a, b) => {
      // 已撤单永远排在最后
      const aCancelled = a.status === 'cancelled' ? 1 : 0;
      const bCancelled = b.status === 'cancelled' ? 1 : 0;
      if (aCancelled !== bCancelled) return aCancelled - bCancelled;
      let va: any, vb: any;
      if (orderSortKey === 'time') { va = a.createdAt; vb = b.createdAt; }
      else if (orderSortKey === 'coin') { va = a.coin || ''; vb = b.coin || ''; }
      else if (orderSortKey === 'amount') { va = parseFloat(a.quantity || a.amount || '0'); vb = parseFloat(b.quantity || b.amount || '0'); }
      else if (orderSortKey === 'status') { va = a.sellStatus || a.status || ''; vb = b.sellStatus || b.status || ''; }
      if (va < vb) return orderSortDir === 'asc' ? -1 : 1;
      if (va > vb) return orderSortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return arr;
  }, [orders, orderSortKey, orderSortDir, contractStatusFilter, contractCoinFilter, contractActivityFilter, contractFiveXFilter, mibanFocusOrderId]);
  // 聚焦米单时自动展开一次订单详情（用户手动关闭后不再自动弹开）。
  const mibanFocusOpenedRef = useRef(false);
  useEffect(() => {
    if (!mibanFocusOrderId || mibanFocusOpenedRef.current) return;
    const target = orders.find((o: any) =>
      (Array.isArray(o.mibanSource?.mibanOrderIds) ? o.mibanSource.mibanOrderIds : []).map(Number).includes(mibanFocusOrderId)
    );
    if (target) {
      setOrderDetailId(target.id);
      mibanFocusOpenedRef.current = true;
    }
  }, [mibanFocusOrderId, orders]);
  // 退出米伴聚焦（不显示提示条；用户点击任意筛选时自动恢复全部订单）。
  const clearMibanFocus = () => {
    if (!mibanFocusOrderId) return;
    setMibanFocusOrderId(null);
    setOrderDetailId(null);
    mibanFocusOpenedRef.current = false;
    const params = new URLSearchParams(window.location.search);
    params.delete('mibanOrderId');
    const qs = params.toString();
    setLocation(`/ledger/${ledgerId}/crypto-prediction${qs ? '?' + qs : ''}`);
  };
  const handleOrderSort = (key: typeof orderSortKey) => {
    if (orderSortKey === key) {
      setOrderSortDir(prev => prev === 'desc' ? 'asc' : 'desc');
    } else {
      setOrderSortKey(key);
      setOrderSortDir('desc');
    }
  };
  // 可卖数量（已成交买入 - 已成交卖出）
  const { data: availableSellData } = trpc.ledger.afGetAvailableSell.useQuery(
    { ledgerId, coin: coin.name, ...(viewAsUserId ? { viewAsUserId } : {}) },
    { enabled: !!ledgerId && tab !== 'finance', staleTime: 30000, refetchOnWindowFocus: false, refetchOnMount: 'always' }
  );
  const availableSellQty = (availableSellData as any)?.available ?? 0;
  const submitOrderMutation = trpc.ledger.afSubmitOrder.useMutation({
    onSuccess: () => {
      toast.success("委托已提交");
      setOrderAmount("");
      setOrderPrice("");
      setSliderPct(0);
      utils.ledger.afGetOrders.invalidate({ ledgerId });
      utils.ledger.afGetAvailableSell.invalidate({ ledgerId, coin: coin.name });
      utils.ledger.afGetMyTotalAsset.invalidate({ ledgerId });
    },
    onError: (e) => toast.error("提交失败", { description: e.message }),
  });

  // 高级委托真实提交：服务端会再次校验余额、价格档位与提交时ETH现货价，并在同一事务内冻结金额。
  const submitAdvancedOrderMutation = trpc.ledger.afSubmitAdvancedOrder.useMutation({
    onSuccess: (result) => {
      setShowAdvancedPreviewConfirm(false);
      setOrderAmount("");
      setSliderPct(0);
      toast.success("高级委托已提交", { description: `已冻结 ${Number(result.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} USDT，订单等待价格保护与管理员确认。` });
      utils.ledger.afGetOrders.invalidate({ ledgerId });
      utils.ledger.afGetMyTotalAsset.invalidate({ ledgerId });
    },
    onError: (e) => toast.error("高级委托提交失败", { description: e.message }),
  });

  // 用户自助撤单
  const cancelOrderMutation = trpc.ledger.afCancelOrder.useMutation({
    onSuccess: () => {
      utils.ledger.afGetOrders.invalidate({ ledgerId });
      utils.ledger.afGetAvailableSell.invalidate({ ledgerId, coin: coin.name });
      utils.ledger.afGetMyTotalAsset.invalidate({ ledgerId });
    },
    onError: (e) => toast.error("撤单失败", { description: e.message }),
  });

  const cancelAdvancedOrderMutation = trpc.ledger.afCancelAdvancedOrder.useMutation({
    onSuccess: (result) => {
      if (result.success) toast.success("高级委托已撤销", { description: "冻结金额已退回钱包可用余额。" });
      else toast.error("暂不可撤单", { description: result.reason || "当前订单不满足撤单条件" });
      utils.ledger.afGetOrders.invalidate({ ledgerId });
      utils.ledger.afGetMyTotalAsset.invalidate({ ledgerId });
    },
    onError: (e) => toast.error("撤单失败", { description: e.message }),
  });

  // Binance 行情（后端代理）- 仅用于涨跌幅、最高最低价、成交量等完整行情数据
  const { data: tickerData, isLoading: tickerLoading, refetch: refetchTicker } =
    trpc.ledger.getBinanceTicker.useQuery({ symbol: coin.symbol }, { staleTime: 30000, refetchInterval: 30000 });
  const { data: klinesData, isLoading: klinesLoading, refetch: refetchKlines } =
    trpc.ledger.getBinanceKlines.useQuery({ symbol: coin.symbol, interval, limit: 60 }, { staleTime: 30000 });
  // 当前价格（走服务器统一行情缓存，3秒读取一次）
  const { data: cryptoPricesRaw } = trpc.getCryptoPrices.useQuery(undefined, { refetchInterval: 3000, staleTime: 2000 });
  // 高级委托只需要 ETH，额外使用轻量的 ETH 专用接口以缩短首次报价等待；两者共享同一服务端行情缓存。
  const { data: advancedEthTicker } = trpc.cryptoData.getEthPrice.useQuery(undefined, {
    enabled: isGuDiZengChouLedger && (orderSide === 'advanced' || coinKey === 'ETH'),
    refetchInterval: 3000,
    staleTime: 1000,
    refetchIntervalInBackground: true,
  });
  const cryptoPrices = (cryptoPricesRaw as any)?.prices ?? {};
  const cryptoChanges = (cryptoPricesRaw as any)?.changes ?? {};

  const bars: KlineBar[] = (klinesData as KlineBar[] | undefined) || [];
  const ticker = tickerData as any;
  // 涨跌幅优先用 price-scanner 缓存（已包含24h涨跌幅），回落到 ticker.priceChangePercent
  const priceChange = (coinKey && cryptoChanges?.[coinKey] !== undefined) ? cryptoChanges[coinKey] : (ticker ? parseFloat(ticker.priceChangePercent) : 0);
  const isUp = priceChange >= 0;
  // 当前价格优先用 getCryptoPrices，回落到 ticker.lastPrice
  const currentPrice = (coinKey && cryptoPrices?.[coinKey]) ? cryptoPrices[coinKey] : (ticker?.lastPrice ? parseFloat(ticker.lastPrice) : 0);
  // 高级委托价格在接口短暂刷新时保留最后一笔有效 ETH 报价，避免界面反复显示“加载中”。
  const [lastAdvancedEthPrice, setLastAdvancedEthPrice] = useState(0);
  useEffect(() => {
    const directEthPrice = (advancedEthTicker as any)?.success ? Number((advancedEthTicker as any)?.price) : 0;
    const fallbackEthPrice = Number(cryptoPrices?.ETH || 0);
    const nextPrice = directEthPrice > 0 ? directEthPrice : fallbackEthPrice;
    if (nextPrice > 0) setLastAdvancedEthPrice(nextPrice);
  }, [advancedEthTicker, cryptoPrices]);
  const advancedCurrentPrice = lastAdvancedEthPrice > 0 ? lastAdvancedEthPrice : currentPrice;

  // 市价模式下，实时同步 currentPrice 到 orderPrice
  useEffect(() => {
    if (currentPrice > 0 && priceMode === 'market' && orderSide === 'buy') {
      setOrderPrice(currentPrice.toFixed(2));
    }
  }, [currentPrice, priceMode, orderSide]);

  // 5X市价：实时同步时间元价到委托价（实际成交价由服务端现取复核）。
  useEffect(() => {
    if (fiveXMode && priceMode === 'market' && orderSide === 'buy' && fiveXPrice > 0) {
      setOrderPrice(fiveXPrice.toFixed(2));
    }
  }, [fiveXMode, fiveXPrice, priceMode, orderSide]);

  // 新建订单：先选类型，再直接打开对应下单抽屉（抽屉内不再切换类型）。
  const openNewOrderDrawer = (kind: 'gdbc' | 'miban' | '5x') => {
    setShowNewOrderMenu(false);
    setFiveXMarket(false);
    setPriceMode('limit');
    setOrderAmount('');
    setSliderPct(0);
    setSelectedSellOrderIds(new Set());
    if (kind === '5x') {
      setFiveXMode(true);
      setMibanMode(false);
      setOrderSide('buy');
      setCoinKey('ETH');
      setFiveXMarket(true);
      setPriceMode('market');
      setOrderPrice(fiveXPrice > 0 ? fiveXPrice.toFixed(2) : '');
    } else if (kind === 'miban') {
      setFiveXMode(false);
      setMibanMode(true);
      setOrderSide('sell');
      setCoinKey('ETH');
      const sellable = ((ordersData as any[]) || []).filter((o: any) => o.orderType === '米单' && o.status === 'completed'
        && o.sellStatus !== 'selling' && o.sellStatus !== 'sold');
      const q = sellable.reduce((sum: number, o: any) => sum + Number(o.quantity || 0), 0);
      const a = sellable.reduce((sum: number, o: any) => sum + Number(o.amount || 0), 0);
      setOrderPrice(q > 0 ? (a / q).toFixed(2) : '');
      setSelectedSellOrderIds(new Set(sellable.map((o: any) => o.id)));
    } else {
      setFiveXMode(false);
      setMibanMode(false);
      setOrderSide('buy');
      setOrderPrice('');
    }
    setShowOrderForm(true);
  };
  // 切换币种时，市价模式重置为市价
  useEffect(() => {
    if (priceMode === 'market') {
      setOrderPrice(currentPrice > 0 ? currentPrice.toFixed(2) : '');
    }
  }, [coinKey]);

  // 竞猜（行情评估 Tab）- 从数据库缓存读取，不依赖外网
  const predCoin = (coinKey === "SOL" ? "BTC" : coinKey) as "BTC" | "ETH";

  const { data: eventsData, isLoading: predLoading, error: predErrorRaw, refetch: refetchPredQuery } = trpc.prediction.listEvents.useQuery(
    { ledgerId: ledgerId!, coin: predCoin, limit: 20 },
    { enabled: !!ledgerId && tab === "market", staleTime: 30000, retry: 1 }
  );
  const predError = predErrorRaw ? (predErrorRaw instanceof Error ? predErrorRaw : new Error(predErrorRaw.message)) : null;
  const predFetching = false;

  // 把后端返回的事件格式转为前端 PredictionEvent 格式
  const events: PredictionEvent[] = ((eventsData as any)?.events || []).map((e: any) => ({
    id: e.id,
    question: e.question,
    outcomes: e.outcomes || [],
    outcomePrices: e.outcomePrices || [],
    volume: e.volume || null,
    endDate: e.endDate || null,
    imageUrl: e.imageUrl || null,
    myPrediction: null,
  }));

  // 可见事件列表（通过管理员设置控制）
  const { data: visibleData } = trpc.prediction.getVisibleQuestions.useQuery(
    { ledgerId: ledgerId!, coin: predCoin },
    { enabled: !!ledgerId && tab === "market", staleTime: 30000 }
  );
  const visibleQuestions: string[] = visibleData?.visibleQuestions || [];

  const refetchPred = () => { refetchPredQuery(); };

  // 技术指标
  const analysis = (() => {
    if (bars.length < 20) return null;
    const closes = bars.map((b) => b.close);
    const last = closes[closes.length - 1];
    const ma5 = closes.slice(-5).reduce((a, b) => a + b, 0) / 5;
    const ma20 = closes.slice(-20).reduce((a, b) => a + b, 0) / 20;
    const n = 14;
    const gains: number[] = [], losses: number[] = [];
    for (let i = closes.length - n; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff > 0) gains.push(diff); else losses.push(Math.abs(diff));
    }
    const avgGain = gains.reduce((a, b) => a + b, 0) / n;
    const avgLoss = losses.reduce((a, b) => a + b, 0) / n;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    const variance = closes.slice(-20).reduce((a, b) => a + Math.pow(b - ma20, 2), 0) / 20;
    const volatility = (Math.sqrt(variance) / ma20) * 100;
    let score = 50;
    if (last > ma5) score += 10;
    if (last > ma20) score += 10;
    if (ma5 > ma20) score += 10;
    if (rsi < 30) score += 15;
    if (rsi > 70) score -= 15;
    if (volatility < 2) score += 5;
    score = Math.min(95, Math.max(5, score));
    const sentiment = score >= 70 ? "偏多" : score >= 50 ? "中性偏多" : score >= 35 ? "中性偏空" : "偏空";
    return { ma5, ma20, rsi, volatility, score, sentiment, last };
  })();

  return (
    <div className="min-h-screen pb-20" style={{ background: '#F0F4FF', color: '#1A2340' }}>
      {!isCommissionAdminWorkspace && <>
        {/* 顶部导航 */}
        <div className="sticky top-0 z-50 px-4 pt-3 pb-2 flex items-center justify-between" style={{ background: 'linear-gradient(135deg, #1A56DB 0%, #3B82F6 100%)' }}>
          <div className="flex items-center gap-2">
            <button onClick={() => setLocation(`/ledger/${ledgerId}${viewAsUserId ? `?viewAs=${viewAsUserId}` : ''}`)} className="p-1 -ml-1">
              <ChevronLeft className="w-5 h-5 text-white" />
            </button>
            <img src={coin.imgUrl} alt={coin.name} className="w-6 h-6 object-contain"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
            <span className="text-base font-semibold truncate">{coin.fullName}（{coin.name}）</span>
          </div>
          {/* 谷底增筹：产品演示 + 新建订单按钮 */}
          {tab === 'contract' && (
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={() => setLocation(`/ledger/${ledgerId}/product-demo${viewAsUserId ? `?viewAs=${viewAsUserId}` : ''}`)}
                className="px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap"
                style={{ background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.85)', border: '1px solid rgba(255,255,255,0.25)' }}
              >
                产品演示
              </button>
              <div className="relative">
                <button
                  onClick={() => setShowNewOrderMenu(v => !v)}
                  className="px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                  style={{ background: 'rgba(255,255,255,0.22)', color: '#fff', border: '1px solid rgba(255,255,255,0.4)' }}
                >
                  新建订单
                  <svg className="w-3 h-3 transition-transform" style={{ transform: showNewOrderMenu ? 'rotate(180deg)' : 'none' }} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 9l6 6 6-6" /></svg>
                </button>
                {showNewOrderMenu && (
                  <>
                    <div className="fixed inset-0 z-[49]" onClick={() => setShowNewOrderMenu(false)} />
                    <div className="absolute right-0 top-full mt-2 z-[60] w-32 rounded-xl overflow-hidden" style={{ background: '#FFFFFF', border: '1px solid #D0DBFF', boxShadow: '0 8px 24px rgba(26,35,64,0.18)' }}>
                      {([
                        { key: 'gdbc', label: '谷底增筹', color: '#1A56DB' },
                        { key: 'miban', label: '米单', color: '#BE185D' },
                        { key: '5x', label: '5X', color: '#B45309' },
                      ] as const).map((it, idx) => (
                        <button
                          key={it.key}
                          type="button"
                          onClick={() => openNewOrderDrawer(it.key)}
                          className="w-full px-4 py-2.5 text-left text-sm font-semibold flex items-center gap-2 active:opacity-70"
                          style={{ color: it.color, borderTop: idx > 0 ? '1px solid #EEF2FF' : 'none' }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: it.color }} />
                          {it.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </>}

      {/* 视角切换横幅（固定底部） */}
      {viewAsUserId && (
        <div className="fixed bottom-0 left-0 right-0 z-[60] px-4 py-3 flex items-center justify-between text-sm safe-area-bottom" style={{ backgroundColor: '#F59E0B', color: '#1A2340' }}>
          <span className="font-medium">正在查看他人视角的订单</span>
          <button
            onClick={() => {
              const params = new URLSearchParams(window.location.search);
              params.delete('viewAs');
              const qs = params.toString();
              setLocation(`/ledger/${ledgerId}/crypto-prediction${qs ? '?' + qs : ''}`);
            }}
            className="px-3 py-1 rounded-full text-xs font-medium bg-white/90 text-gray-800"
          >
            切回我的视角
          </button>
        </div>
      )}

{/* Tab 切换：首页分流与查看他人视角均隐藏一级业务标签，仅保留内容区的本人 / 参与分组。 */}
      {!hideTab && !viewAsUserId && (
      <div className="px-4 pt-3">
        <div className="flex rounded p-1 gap-1" style={{ backgroundColor: '#E8EEFF' }}>
          {(isCustomAF ? [
            { key: "contract", label: "谷底增筹" },
            { key: "finance", label: "融资付息" },
          ] : [
            { key: "contract", label: isCustomAF ? "谷底增瘨" : "无损合约" },
          ]).map((t) => (
            <button key={t.key} onClick={() => {
              if (t.key === "gujian") {
                setLocation(`/ledger/${ledgerId}/gujian${viewAsUserId ? `?viewAs=${viewAsUserId}` : ''}`);
                return;
              }
              setTab(t.key as any);
            }}
              className={`flex-1 py-2 rounded text-base font-bold transition-all ${
                tab === t.key ? "text-white shadow-sm" : "text-gray-500"
              }`}
              style={tab === t.key ? { backgroundColor: '#1A56DB' } : {}}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      )}

      {/* Tab 内容 */}
      <div className="px-4 pt-3">

        {/* 无损合约 */}
        {tab === "contract" && (
          <div className="space-y-3 pb-4">
            {/* 建仓表单底部抽屉遮罩层 */}
            {showOrderForm && (
              <div
                className="fixed inset-0 z-[70]"
                style={{ background: 'rgba(0,0,0,0.45)' }}
                onClick={() => setShowOrderForm(false)}
              />
            )}
            {/* 建仓表单底部抽屉 */}
            <div
              className="fixed left-0 right-0 bottom-0 z-[80] rounded-t-3xl overflow-y-auto"
              style={{
                background: '#F0F4FF',
                maxHeight: '85vh',
                transform: showOrderForm ? 'translateY(0)' : 'translateY(100%)',
                transition: 'transform 0.3s cubic-bezier(0.32,0.72,0,1)',
                paddingBottom: 'env(safe-area-inset-bottom, 16px)',
              }}
            >
              {/* 抽屉指示条 */}
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-10 h-1 rounded-full" style={{ background: '#CBD5E1' }} />
              </div>
              {/* 抽屉标题行 */}
              <div className="flex items-center justify-between px-4 py-2 mb-1">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold" style={{ color: '#1A2340' }}>{mibanMode ? '委卖米单' : '新建订单'}</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded" style={mibanMode ? { backgroundColor: '#FDF2F8', color: '#BE185D', border: '1px solid #FBCFE8' } : fiveXMode ? { backgroundColor: '#FFFBEB', color: '#B45309', border: '1px solid #FCD34D' } : { backgroundColor: '#EFF6FF', color: '#1A56DB', border: '1px solid #BFDBFE' }}>
                    {mibanMode ? '米单' : fiveXMode ? '5X' : '谷底增筹'}
                  </span>
                </div>
                <button onClick={() => setShowOrderForm(false)} className="p-1 rounded-full" style={{ background: 'rgba(26,35,64,0.08)' }}>
                  <svg className="w-4 h-4" style={{ color: '#6B7A9A' }} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
              <div className="px-4 pb-6 space-y-3">
            {/* 委买 / 委卖 / 高级委托切换（米单仅可委卖，不显示） */}
            {!mibanMode && (<div className="flex rounded-xl overflow-hidden" style={{ border: '1px solid #D0DBFF' }}>
              <button
                onClick={() => { setOrderSide("buy"); setOrderAmount(""); setSliderPct(0); if (fiveXMode) { setFiveXMarket(true); setPriceMode('market'); setOrderPrice(fiveXPrice > 0 ? fiveXPrice.toFixed(2) : ''); } else { setOrderPrice(""); } }}
                className={`flex-1 py-2.5 text-sm font-semibold transition-all ${orderSide === "buy" ? "text-white" : "text-gray-500"}`}
                style={orderSide === "buy" ? { backgroundColor: '#1A56DB' } : { backgroundColor: '#F0F4FF' }}>
                {fiveXMode ? '买入' : '委买'}
              </button>
              <button
                onClick={() => { setOrderSide("sell"); setOrderAmount(""); setSliderPct(0); setSelectedSellOrderIds(new Set()); setOrderPrice(""); }}
                className={`flex-1 py-2.5 text-sm font-semibold transition-all ${orderSide === "sell" ? "text-white" : "text-gray-500"}`}
                style={orderSide === "sell" ? { backgroundColor: '#EF4444' } : { backgroundColor: '#F0F4FF' }}>
                {fiveXMode ? '卖出' : '委卖'}
              </button>
              {/* 5X 订单没有高级委托，只有买入和卖出 */}
              {!fiveXMode && (
              <button
                onClick={() => { setOrderSide("advanced"); setCoinKey("ETH"); setOrderAmount(""); setSliderPct(0); setOrderPrice("2100"); setPriceMode('limit'); setIsAdvancedPriceWheelOpen(false); }}
                className={`flex-1 py-2.5 text-sm font-semibold transition-all ${orderSide === "advanced" ? "text-white" : "text-gray-500"}`}
                style={orderSide === "advanced" ? { backgroundColor: '#5B47C9' } : { backgroundColor: '#F0F4FF' }}>
                高级委托
              </button>
              )}
            </div>)}

            {orderSide !== 'advanced' && (
              <>
                {/* 币种选择下拉 */}
                <div className="rounded-xl px-4 py-3 flex items-center gap-3" style={{ backgroundColor: '#FFFFFF', border: '1px solid #D0DBFF' }}>
                  <img src={coin.imgUrl} alt={coin.name} className="w-5 h-5 rounded-full flex-shrink-0" />
                  <select
                    value={fiveXMode ? 'ETH' : coinKey}
                    disabled={fiveXMode}
                    onChange={(e) => { setCoinKey(e.target.value); setOrderPrice(""); setOrderAmount(""); setSliderPct(0); }}
                    className="flex-1 min-w-0 bg-transparent text-sm outline-none"
                    style={{ color: '#1A2340', appearance: 'none', WebkitAppearance: 'none' }}
                  >
                    <option value="ETH">{fiveXMode ? '以太坊 ETH' : 'ETH'}</option>
                    {!fiveXMode && <option value="BTC">BTC</option>}
                    {!fiveXMode && <option value="SOL">SOL</option>}
                  </select>
                  {/* 5X 仅支持以太坊，不显示下拉箭头 */}
                  {!fiveXMode && <svg className="w-4 h-4 flex-shrink-0" style={{ color: '#9CA3AF' }} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>}
                  {/* 5X 买入：标的全是市价委托，价格与本行合并实时跳动 */}
                  {fiveXMode && orderSide === 'buy' && (
                    <span className="flex items-center gap-1.5 flex-shrink-0">
                      <span className="text-sm" style={{ color: '#6B7A9A' }}>市价委托</span>
                      <span className="text-base font-bold tabular-nums" style={{ color: fiveXTicking ? (fiveXTickDir > 0 ? '#EF4444' : '#0EA56A') : '#1A2340' }}>
                        {fiveXPrice > 0 ? fiveXPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '加载中'}
                      </span>
                      {fiveXPrice > 0 && <span className="text-xs" style={{ color: '#9CA3AF' }}>USDT</span>}
                    </span>
                  )}
                </div>

                {/* 委托价格选择器：委买时第一档为市价，委卖时仅限价；5X 买入只有市价，不显示 */}
                {!(fiveXMode && orderSide === 'buy') && (
                <div className="rounded-xl px-4 py-3 flex items-center gap-3" style={{ backgroundColor: '#FFFFFF', border: '1px solid #D0DBFF' }}>
                  <span className="text-sm flex-shrink-0" style={{ color: '#6B7A9A', minWidth: '4rem' }}>
                    {fiveXMode && fiveXMarket && orderSide === 'buy' ? '市价委托' : isGuDiZengChouLedger || !(orderSide === 'buy' && priceMode === 'market') ? '限价委托' : '市价委托'}
                  </span>
                  <div className="relative flex-1 min-w-0">
                  {/* 5X市价：价格直接显示在本行内，实时跳动；原生下拉文本隐藏，下拉展开仍可选限价 */}
                  {fiveXMode && fiveXMarket && orderSide === 'buy' && (
                    <div className="absolute inset-0 flex items-center pointer-events-none overflow-hidden">
                      <span className="text-base font-bold tabular-nums inline-block"
                        style={{ color: fiveXTicking ? (fiveXTickDir > 0 ? '#EF4444' : '#0EA56A') : '#1A2340' }}>
                        {fiveXPrice > 0 ? fiveXPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '加载中'}
                      </span>
                      {fiveXPrice > 0 && <span className="text-xs ml-1" style={{ color: '#9CA3AF' }}>USDT</span>}
                    </div>
                  )}
                  <select
                    value={fiveXMode && fiveXMarket && orderSide === 'buy' ? '__5xmarket__' : !isGuDiZengChouLedger && orderSide === 'buy' && priceMode === 'market' ? '__market__' : orderPrice}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (fiveXMode && val === '__5xmarket__') {
                        setFiveXMarket(true);
                        setPriceMode('market');
                        setOrderPrice(fiveXPrice > 0 ? fiveXPrice.toFixed(2) : '');
                        return;
                      }
                      setFiveXMarket(false);
                      if (!isGuDiZengChouLedger && val === '__market__') {
                        setPriceMode('market');
                        setOrderPrice(currentPrice > 0 ? currentPrice.toFixed(2) : '');
                      } else {
                        setPriceMode('limit');
                        setOrderPrice(val);
                      }
                    }}
                    className="w-full pr-6 bg-transparent text-sm outline-none"
                    style={{ color: fiveXMode && fiveXMarket && orderSide === 'buy' ? 'transparent' : ((orderSide === 'buy' && priceMode === 'market') || orderPrice ? '#1A2340' : '#9CA3AF'), appearance: 'none', WebkitAppearance: 'none' }}
                  >
                    {orderSide === 'buy' ? (
                      <>
                        {fiveXMode && (
                          <option value="__5xmarket__">市价委托</option>
                        )}
                        {!isGuDiZengChouLedger && canUseMarketOrder && (
                          <option value="__market__">市价· {currentPrice > 0 ? `$${currentPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '加载中...'}</option>
                        )}
                        {(BUY_PRICE_OPTIONS[coin.name] || []).map((p) => (
                          <option key={p} value={p.toString()}>限价· {p.toLocaleString()} USDT</option>
                        ))}
                      </>
                    ) : (
                      <>
                        <option value="">选择价格</option>
                        {orderPrice && !(SELL_PRICE_OPTIONS[coin.name] || []).map(String).includes(orderPrice) && (
                          <option value={orderPrice}>平均成本· {Number(orderPrice).toLocaleString('en-US', { maximumFractionDigits: 2 })} u</option>
                        )}
                        {(SELL_PRICE_OPTIONS[coin.name] || []).map((p) => (
                          <option key={p} value={p.toString()}>{p.toLocaleString()} USDT</option>
                        ))}
                      </>
                    )}
                  </select>
                  {/* 箭头放进可点击区域：整行（含箭头）点击都能展开下拉 */}
                  <span className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 flex items-center" style={{ color: '#9CA3AF' }}><svg className="w-4 h-4 flex-shrink-0" style={{ color: '#9CA3AF' }} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg></span>
                  </div>
                </div>
                )}
                {fiveXMode && orderSide !== 'buy' && (
                  <div className="rounded-xl px-4 py-3 flex items-center gap-3" style={{ backgroundColor: '#FFFFFF', border: '1px solid #FDE68A' }}>
                    <span className="text-sm flex-shrink-0" style={{ color: '#92400E', minWidth: '4rem' }}>自定义价</span>
                    <input type="number" inputMode="decimal" placeholder="输入委托价格"
                      value={fiveXMarket && orderSide === 'buy' ? '' : orderPrice}
                      disabled={fiveXMarket && orderSide === 'buy'}
                      onChange={(e) => { setFiveXMarket(false); setPriceMode('limit'); setOrderPrice(e.target.value); }}
                      className="flex-1 min-w-0 bg-transparent text-sm outline-none" style={{ color: '#1A2340' }} />
                    <span className="text-sm" style={{ color: '#9CA3AF' }}>USDT</span>
                  </div>
                )}
                {fiveXMode && fiveXPrice > 0 && !fiveXCanBuy && (
                  <p className="text-[11px] px-1" style={{ color: '#DC2626' }}>当前ETH价格超过{AF_5X_MARKET_PRICE_LIMIT}，无法市价购买</p>
                )}
              </>
            )}

            {/* 委买模式：金额输入 + 进度条 + 可用余额 */}
            {orderSide === "buy" && (
              <>
                {/* 投资额输入框 */}
                <div className="rounded-xl px-4 py-3 flex items-center gap-3" style={{ backgroundColor: '#FFFFFF', border: '1px solid #D0DBFF' }}>
                  <span className="text-sm w-14" style={{ color: '#6B7A9A' }}>投资额</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    placeholder={availableUsdt > 0 ? `可用 ${availableUsdt.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : '0.00'}
                    value={orderAmount}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOrderAmount(val);
                      const num = parseFloat(val);
                      if (!isNaN(num) && availableUsdt > 0) {
                        setSliderPct(Math.min(100, Math.round((num / availableUsdt) * 100)));
                      } else {
                        setSliderPct(0);
                      }
                    }}
                    className="flex-1 min-w-0 bg-transparent text-sm outline-none placeholder:text-[#B8C2D8]"
                    style={{ color: '#1A2340' }}
                  />
                  <span className="text-sm" style={{ color: '#9CA3AF' }}>USDT</span>
                </div>
                {/* 名义交易本金 = 投资额 × 当前倍数 */}
                {(() => {
                  const investment = parseFloat(orderAmount);
                  const effMult = fiveXMode ? AF_5X_MULTIPLIER : orderMultiplier;
                  const notionalPrincipal = !isNaN(investment) && investment > 0
                    ? investment * effMult
                    : null;
                  return (
                    <>
                    <div className="flex items-center justify-between px-4 py-2 rounded-xl" style={{ backgroundColor: '#F7F9FF', border: '1px solid #E1E8FF' }}>
                      <span className="text-xs" style={{ color: '#6B7A9A' }}>{fiveXMode ? '5X成交价值' : '名义交易本金'}</span>
                      <div className="text-right">
                        <span className="text-sm font-semibold" style={{ color: notionalPrincipal !== null ? '#1A2340' : '#9CA3AF' }}>
                          {notionalPrincipal !== null
                            ? notionalPrincipal.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
                            : '--'} USDT
                        </span>
                        <span className="ml-1.5 text-[10px]" style={{ color: '#9CA3AF' }}>
                          投资额 × {fiveXMode ? AF_5X_MULTIPLIER : orderMultiplier}倍
                        </span>
                        {(() => {
                          const px = parseFloat(orderPrice) || 0;
                          const qty = notionalPrincipal !== null && px > 0 ? notionalPrincipal / px : 0;
                          return qty > 0 ? (
                            <div className="text-[11px] mt-0.5" style={{ color: '#6B7A9A' }}>
                              ≈ <span className="font-semibold tabular-nums" style={{ color: '#1A2340' }}>{qty.toFixed(4)}</span> {coin.name}
                            </div>
                          ) : null;
                        })()}
                      </div>
                    </div>
                    
                    </>
                  );
                })()}
                {/* 可用余额：紧跟投资额，突出显示 */}
                <div className="flex items-center justify-between px-4 py-2.5 rounded-xl" style={{ backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                  <span className="text-xs font-medium" style={{ color: '#1A56DB' }}>可用余额</span>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold tabular-nums" style={{ color: '#1A56DB' }}>
                      {availableUsdt > 0 ? availableUsdt.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "--"} <span className="text-xs font-normal">USDT</span>
                    </span>
                    <button onClick={() => setLocation(`/recharge?from=ledger&ledgerId=${ledgerId}${viewAsUserId ? `&viewAs=${viewAsUserId}` : ''}`)}
                      className="w-5 h-5 rounded-full flex items-center justify-center transition-colors" style={{ backgroundColor: '#1A56DB', color: '#FFFFFF' }} title="充值">
                      <span className="text-xs leading-none">+</span>
                    </button>
                  </div>
                </div>
                {/* 可买数量 - 实时计算公式展示 */}
                <div className="rounded-xl px-4 py-3" style={{ backgroundColor: '#EEF2FF', border: '1px solid #D0DBFF' }}>
                  {(() => {
                    const amt = parseFloat(orderAmount);
                    const price = parseFloat(orderPrice);
                    const hasAmt = !isNaN(amt) && amt > 0;
                    const hasPrice = !isNaN(price) && price > 0;
                    const effMult = fiveXMode ? AF_5X_MULTIPLIER : orderMultiplier;
                    const qty = hasAmt && hasPrice ? ((amt / price) * effMult) : null;
                    return (
                      <>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-semibold" style={{ color: '#1A56DB' }}>可买数量（{fiveXMode ? AF_5X_MULTIPLIER : orderMultiplier}倍收益）</span>
                          <span className="text-sm font-bold" style={{ color: qty !== null ? '#1A2340' : '#9CA3AF' }}>
                            {qty !== null ? `${coin.name === 'ETH' ? qty.toFixed(2) : qty.toFixed(6)} ${coin.name}` : `-- ${coin.name}`}
                          </span>
                        </div>
                        <div className="text-xs" style={{ color: '#6B7A9A' }}>
                          {hasAmt && hasPrice ? (
                            <span>
                              {amt.toLocaleString('en-US', { maximumFractionDigits: 2 })} ÷ {price.toLocaleString()} × {fiveXMode ? AF_5X_MULTIPLIER : orderMultiplier} = <span className="font-semibold" style={{ color: '#1A56DB' }}>{coin.name === 'ETH' ? qty!.toFixed(2) : qty!.toFixed(6)} {coin.name}</span>
                            </span>
                          ) : hasAmt && !hasPrice ? (
                            <span style={{ color: '#EF4444' }}>请先选择委托价格</span>
                          ) : !hasAmt && hasPrice ? (
                            <span>请滑动选择金额</span>
                          ) : (
                            <span>选择价格并滑动金额后自动计算</span>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
                {/* 5档进度条 */}
                <div className="px-0">
                  <div className="relative h-8 flex items-center select-none">
                    <div className="absolute left-0 right-0 h-0.5 rounded-full" style={{ backgroundColor: '#D0DBFF' }} />
                    <div className="absolute left-0 h-0.5 rounded-full" style={{ width: `${sliderPct}%`, backgroundColor: "#1A56DB" }} />
                    {[0, 25, 50, 75, 100].map((pct, idx) => {
                      let leftPx: string;
                      if (idx === 0) leftPx = '0px';
                      else if (idx === 4) leftPx = 'calc(100% - 6px)';
                      else leftPx = `calc(${pct}% - 3px)`;
                      return (
                        <div key={pct} className="absolute w-1.5 h-1.5 rounded-full z-10 pointer-events-none"
                          style={{ left: leftPx, backgroundColor: sliderPct >= pct ? "#1A56DB" : "#D0DBFF" }} />
                      );
                    })}
                    <div className="absolute w-4 h-4 rounded-full shadow-lg z-20 pointer-events-none"
                      style={{ backgroundColor: '#1A56DB', left: sliderPct === 0 ? '0px' : sliderPct === 100 ? 'calc(100% - 16px)' : `calc(${sliderPct}% - 8px)` }} />
                    <input type="range" min={0} max={100} step={1} value={sliderPct}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        setSliderPct(val);
                        const amt = availableUsdt > 0 ? (availableUsdt * val / 100) : 0;
                        setOrderAmount(amt > 0 ? amt.toFixed(2) : "");
                      }}
                      className="absolute inset-0 w-full opacity-0 cursor-pointer z-30" />
                  </div>
                  <div className="flex justify-between mt-1">
                    {["0%", "25%", "50%", "75%", "100%"].map((label) => (
                      <span key={label} className="text-xs text-gray-600">{label}</span>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* 高级委托预览：仅展示界面与确认文案，不调用真实下单接口。 */}
            {orderSide === 'advanced' && (() => {
              const amount = parseFloat(orderAmount);
              const limitPrice = parseFloat(orderPrice);
              const hasAmount = !Number.isNaN(amount) && amount > 0;
              const hasLimitPrice = !Number.isNaN(limitPrice) && limitPrice > 0;
              const canPreview = hasAmount && hasLimitPrice && amount <= availableUsdt && advancedCurrentPrice > 0 && limitPrice < advancedCurrentPrice;
              return (
                <>
                  <div className="rounded-xl px-4 py-4 flex items-center gap-3" style={{ backgroundColor: '#FFFFFF', border: '1px solid #D0DBFF' }}>
                    <img src={COIN_CONFIG.ETH.imgUrl} alt="ETH" className="w-6 h-6 rounded-full flex-shrink-0" />
                    <select
                      value="ETH"
                      onChange={(e) => setCoinKey(e.target.value)}
                      className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                      style={{ color: '#1A2340', appearance: 'none', WebkitAppearance: 'none' }}
                    >
                      <option value="ETH">ETH</option>
                    </select>
                    <span className="text-sm font-semibold whitespace-nowrap" style={{ color: advancedCurrentPrice > 0 ? '#1A2340' : '#9CA3AF' }}>
                      <span className="mr-1 font-normal" style={{ color: '#8A84AA' }}>实时价格</span>
                      {advancedCurrentPrice > 0 ? `${advancedCurrentPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT` : '加载中...'}
                    </span>
                  </div>

                  <div className="relative">
                    <button type="button" onClick={() => setIsAdvancedPriceWheelOpen((open) => !open)} aria-expanded={isAdvancedPriceWheelOpen}
                      className="w-full rounded-xl px-4 py-4 flex items-center gap-3 text-left"
                      style={{ backgroundColor: '#FFFFFF', border: '1px solid #D0DBFF' }}>
                      <span className="text-sm flex-shrink-0" style={{ color: '#6B7A9A', minWidth: '5.5rem' }}>高级委托价</span>
                      <span className="flex-1 text-right text-sm font-semibold" style={{ color: orderPrice ? '#1A2340' : '#9CA3AF' }}>{orderPrice ? `${Number(orderPrice).toLocaleString()} USDT` : '选择价格'}</span>
                      <svg className={`w-5 h-5 flex-shrink-0 transition-transform ${isAdvancedPriceWheelOpen ? 'rotate-180' : ''}`} style={{ color: '#9CA3AF' }} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </button>
                    {isAdvancedPriceWheelOpen && (
                      <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-xl overflow-hidden" style={{ background: '#FFFFFF', border: '1px solid #D0DBFF', boxShadow: '0 12px 28px rgba(35, 27, 91, 0.16)', touchAction: 'pan-y', overscrollBehaviorX: 'none' }}>
                        <div className="relative h-[120px]">
                          <div ref={advancedPriceWheelRef} onScroll={(event) => {
                            const nextIndex = Math.min(ADVANCED_ETH_PRICE_OPTIONS.length - 1, Math.max(0, Math.round(event.currentTarget.scrollTop / 40)));
                            const nextPrice = ADVANCED_ETH_PRICE_OPTIONS[nextIndex];
                            if (nextPrice && orderPrice !== nextPrice.toString()) setOrderPrice(nextPrice.toString());
                          }}
                            className="h-[120px] overflow-x-hidden overflow-y-auto snap-y snap-mandatory py-10 [&::-webkit-scrollbar]:hidden"
                            style={{ scrollbarWidth: 'none', touchAction: 'pan-y', overscrollBehaviorX: 'none' }}>
                            {ADVANCED_ETH_PRICE_OPTIONS.map((price) => {
                              const selected = orderPrice === price.toString();
                              return (
                                <button key={price} type="button" onClick={() => { setOrderPrice(price.toString()); setIsAdvancedPriceWheelOpen(false); }}
                                  className={`block w-full h-10 snap-center transition-all duration-150 ${selected ? 'text-base' : 'text-xs'}`}
                                  style={{ color: selected ? '#38298D' : '#9A94B7', fontWeight: selected ? 700 : 500, opacity: selected ? 1 : 0.68, transform: selected ? 'scale(1.06)' : 'scale(0.92)' }}>
                                  {price.toLocaleString()} USDT
                                </button>
                              );
                            })}
                          </div>
                          <div className="pointer-events-none absolute left-2 right-2 top-10 h-10 rounded-lg" style={{ borderTop: '1px solid #B7ACF1', borderBottom: '1px solid #B7ACF1', background: 'rgba(91, 71, 201, 0.045)' }} />
                          <div className="pointer-events-none absolute inset-x-0 top-0 h-8" style={{ background: 'linear-gradient(180deg, #FFFFFF 0%, rgba(255,255,255,0.25) 100%)' }} />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8" style={{ background: 'linear-gradient(0deg, #FFFFFF 0%, rgba(255,255,255,0.25) 100%)' }} />
                        </div>
                      </div>
                    )}
                  </div>
                  {hasLimitPrice && advancedCurrentPrice > 0 && limitPrice >= advancedCurrentPrice && (
                    <p className="px-1 text-[11px]" style={{ color: '#DC2626' }}>高级委托价需低于当前现货价，才可进入预览确认。</p>
                  )}

                  <div className="rounded-xl px-4 py-4 flex items-center gap-2" style={{ backgroundColor: '#FFFFFF', border: '1px solid #D0DBFF' }}>
                    <span className="text-sm flex-shrink-0" style={{ color: '#6B7A9A' }}>投资额</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="请输入"
                      value={orderAmount}
                      onChange={(e) => setOrderAmount(e.target.value)}
                      className="w-20 flex-none bg-transparent text-sm placeholder:text-xs outline-none"
                      style={{ color: '#1A2340' }}
                    />
                    <div className="ml-auto flex items-center gap-1 whitespace-nowrap flex-shrink-0">
                      <span className="text-sm font-normal" style={{ color: '#8A84AA' }}>可用余额</span>
                      <span className="text-sm font-semibold" style={{ color: '#1A2340' }}>{availableUsdt > 0 ? `${availableUsdt.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDT` : '--'}</span>
                    </div>
                  </div>


                  <div className="rounded-xl px-4 py-3 space-y-2.5" style={{ backgroundColor: '#FFF9ED', border: '1px solid #F5D58A' }}>
                    <p className="text-xs font-semibold" style={{ color: '#915B00' }}>高级委托说明</p>
                    <div className="flex items-start gap-2 text-[11px] leading-5" style={{ color: '#80632C' }}><span className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#D59A20' }} /><span><strong>提交记录：</strong>下单时记录 ETH 实时价格 S、委托价 L 与投资额。</span></div>
                    <div className="flex items-start gap-2 text-[11px] leading-5" style={{ color: '#80632C' }}><span className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#D59A20' }} /><span><strong>可以撤单：</strong>当前币价 P 高于提交时实时价格 S 时，可撤销并退回冻结金额。</span></div>
                    <div className="flex items-start gap-2 text-[11px] leading-5" style={{ color: '#80632C' }}><span className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#D59A20' }} /><span><strong>不可撤单：</strong>当币价低于或等于提交时实时价格 S、但仍高于委托价 L 时（L &lt; P ≤ S），订单进入谷底增筹保护区。</span></div>
                    <div className="flex items-start gap-2 text-[11px] leading-5" style={{ color: '#80632C' }}><span className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#D59A20' }} /><span><strong>到达委托价：</strong>当 P ≤ L，订单必须买进，用户不可撤销，并进入管理员手动确认成交流程。</span></div>
                  </div>

                  <button type="button" disabled={!canPreview} onClick={() => setShowAdvancedPreviewConfirm(true)}
                    className={`w-full py-3.5 rounded-2xl text-white font-semibold text-base transition-opacity ${canPreview ? 'opacity-100' : 'opacity-50'}`}
                    style={{ background: 'linear-gradient(135deg, #5140B8 0%, #7663DB 100%)' }}>
                    买入以太坊
                  </button>
                  {!canPreview && <p className="text-center text-[11px]" style={{ color: '#8A84AA' }}>请选择低于现货价的委托档位，并输入不超过可用余额的投资额。</p>}
                </>
              );
            })()}

            {/* 委卖模式：已成交买入订单列表选择 */}
            {orderSide === "sell" && (() => {
              const completedBuyOrders = (ordersData as any[] || []).filter(
                (o: any) => (o.status === 'completed' || o.status === 'pending') && o.coin === coin.name
                  && (fiveXMode
                    ? (o.status === 'completed' && isFiveXOrderType(o.orderType))
                    : mibanMode
                      ? (o.status === 'completed' && o.orderType === '米单')
                      : (!isFiveXOrderType(o.orderType) && o.orderType !== '米单'))
                  && o.sellStatus !== 'selling'   // 排除委卖中（已挂单）
                  && o.sellStatus !== 'sold'       // 排除已卖出
                  // sell_cancelled（已撤销）和 null（未委卖过）都允许再次委卖
              );
              // 显示未卖出且未委托卖的订单（包括委托中和已成交的买单，含撤销后可重新委卖的）
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1 mb-1">
                  <p className="text-xs text-gray-500">{mibanMode ? '选择要委卖的米单（可多选批量委卖）' : '选择要卖出的订单（可多选批量卖出）'}</p>
                  {completedBuyOrders.length > 1 && (
                    <button
                      onClick={() => {
                        const availableIds = completedBuyOrders.map((o: any) => o.id);
                        if (selectedSellOrderIds.size === availableIds.length) {
                          setSelectedSellOrderIds(new Set());
                        } else {
                          setSelectedSellOrderIds(new Set(availableIds));
                        }
                      }}
                      className="text-[10px] text-[#1A56DB] underline"
                    >
                      {selectedSellOrderIds.size === completedBuyOrders.length ? '取消全选' : '全选'}
                    </button>
                  )}
                </div>
                  {fiveXMode && <p className="text-[11px] px-1" style={{ color: '#F59E0B' }}>5X 仅可委卖，管理员确认后成交；卖出价不得低于买入价，浮亏期间不可卖。</p>}
                  {mibanMode && <p className="text-[11px] px-1" style={{ color: '#F9A8D4' }}>米单来自米伴商城，只能委卖，管理员确认后成交。</p>}
                  {completedBuyOrders.length === 0 ? (
                    <p className="text-xs text-gray-600 px-1">{mibanMode ? '暂无可委卖的米单' : fiveXMode ? '暂无可委卖的5X订单' : '暂无已成交的买入订单'}</p>
                  ) : (
                    completedBuyOrders.map((o: any) => {
                      const isSelected = selectedSellOrderIds.has(o.id);
                      const itemIs5X = isFiveXOrderType(o.orderType);
                      const itemBuyPrice = parseFloat(o.limitPrice) || 0;
                      const itemFloatingLoss = itemIs5X && fiveXPrice > 0 && fiveXPrice < itemBuyPrice;
                      return (
                        <div
                          key={o.id}
                          onClick={() => {
                            if (itemFloatingLoss) { toast.error('当前ETH价格低于买入价，5X订单浮亏期间不允许卖出'); return; }
                            const next = new Set(selectedSellOrderIds);
                            if (isSelected) { next.delete(o.id); } else { next.add(o.id); }
                            setSelectedSellOrderIds(next);
                          }}
                          className={`rounded-xl px-4 py-3 border transition-colors ${
                            isSelected
                              ? 'bg-[#2A1A1A] border-[#ef5350] cursor-pointer'
                              : 'bg-[#1C2127] border-transparent cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                                isSelected ? 'bg-[#ef5350] border-[#ef5350]' : 'border-gray-500'
                              }`}>
                                {isSelected && <span className="text-white text-[10px] font-bold">✓</span>}
                              </div>
                              <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs text-white font-medium">{o.coin}</span>
                                  {itemIs5X && <span className="text-[9px] px-1 py-0.5 rounded font-semibold" style={{backgroundColor:'rgba(180,83,9,0.35)',color:'#FDBA74'}}>5X</span>}
                                  {!itemIs5X && o.orderType === '米单' && <span className="text-[9px] px-1 py-0.5 rounded font-semibold" style={{backgroundColor:'rgba(190,24,93,0.35)',color:'#F9A8D4'}}>米单</span>}
                                  {itemFloatingLoss && <span className="text-[9px] px-1 py-0.5 rounded" style={{backgroundColor:'rgba(16,185,129,0.25)',color:'#34D399'}}>浮亏·不可卖</span>}
                                  {o.status === 'pending' && <span className="text-[9px] px-1 py-0.5 rounded" style={{backgroundColor:'rgba(245,158,11,0.2)',color:'#F59E0B'}}>委托中</span>}
                                </div>
                                <span className="text-[10px] text-gray-500">买入价 {parseFloat(o.limitPrice).toLocaleString()} USDT</span>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-0.5">
                              <span className="text-xs text-white">{(() => { const q = parseFloat(o.quantity); if (mibanMode) return q.toFixed(4); return o.coin === 'ETH' ? q.toFixed(2) : (q % 1 === 0 ? q.toString() : q.toFixed(8).replace(/0+$/, '').replace(/\.$/, '')); })()} {o.coin}</span>
                              <span className="text-[10px] text-gray-500">金额 {parseFloat(o.amount).toFixed(2)} USDT</span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  {selectedSellOrderIds.size > 0 && (
                    <p className="text-[10px] text-[#ef5350] px-1">已选 {selectedSellOrderIds.size} 笔，将以相同价格批量委托卖出</p>
                  )}
                </div>
              );
            })()}

            {/* 普通委买 / 委卖确认按钮 */}
            {orderSide !== 'advanced' && (
            <button
              style={orderSide === "buy" ? { background: 'linear-gradient(135deg, #1A56DB 0%, #3B82F6 100%)' } : { backgroundColor: '#EF4444' }}
              onClick={async () => {
                const price = parseFloat(orderPrice);
                if (!price || price <= 0) { toast.error("请输入委托价格"); return; }
                if (orderSide === "buy") {
                  const amt = parseFloat(orderAmount);
                  if (!amt || amt <= 0) { toast.error("请输入金额"); return; }
                  if (amt > availableUsdt) { toast.error("金额超过可用余额"); return; }
                  if (isCustomAF && priceMode === 'market') { toast.error('谷底增筹仅支持限价委托'); return; }
                  // 市价单限额校验：仅允许 3000 USDT 以内的市价单
                  if (priceMode === 'market' && amt > 3000) {
                    toast.error('市价单最高 3,000 USDT，请改用限价委托');
                    return;
                  }
                  const is5XBuy = fiveXMode && ledgerId === 52;
                  if (is5XBuy && priceMode === 'market' && !fiveXCanBuy) { toast.error(`当前ETH价格超过${AF_5X_MARKET_PRICE_LIMIT}，无法进行购买`); return; }
                  const qty = ((amt / price) * (is5XBuy ? AF_5X_MULTIPLIER : orderMultiplier)).toFixed(8);
                  submitOrderMutation.mutate({
                    ledgerId,
                    coin: coin.name,
                    side: 'buy',
                    limitPrice: price.toString(),
                    amount: amt.toFixed(2),
                    quantity: qty,
                    orderType: is5XBuy ? '5X' : '无损合约',
                    isMarketOrder: priceMode === 'market',
                  });
                } else {
                  // 委卖：批量提交选中的所有订单
                  if (selectedSellOrderIds.size === 0) { toast.error("请选择要卖出的订单"); return; }
                  const selectedOrders = (ordersData as any[] || []).filter((o: any) => selectedSellOrderIds.has(o.id));
                  if (selectedOrders.length === 0) { toast.error("订单不存在"); return; }
                  // 逐条提交（复用现有单条接口）
                  let successCount = 0;
                  let failCount = 0;
                  let failMsg = '';
                  for (const selectedOrder of selectedOrders) {
                    try {
                      const isSel5X = isFiveXOrderType(selectedOrder.orderType);
                      if (isSel5X) {
                        const buyP = parseFloat(selectedOrder.limitPrice) || 0;
                        if (price < buyP) throw new Error(`委托价 ${price} 低于买入价 ${buyP}，5X订单浮亏期间不允许卖出`);
                        if (!(fiveXPrice > 0) || fiveXPrice < buyP) throw new Error('当前ETH价格低于买入价，5X订单浮亏期间不允许卖出');
                      }
                      await submitOrderMutation.mutateAsync({
                        ledgerId,
                        coin: coin.name,
                        side: 'sell',
                        limitPrice: price.toString(),
                        amount: parseFloat(selectedOrder.amount).toFixed(2),
                        quantity: parseFloat(selectedOrder.quantity).toFixed(8),
                        orderType: isSel5X ? '5X' : selectedOrder.orderType === '米单' ? '米单' : '无损合约',
                        sourceOrderId: selectedOrder.id,
                      });
                      successCount++;
                    } catch (e: any) {
                      failCount++;
                      failMsg = e?.message || failMsg;
                      console.error('[批量卖出] 订单', selectedOrder.id, '失败:', e.message);
                    }
                  }
                  if (successCount > 0 && failCount === 0) {
                    toast.success(`成功委托卖出 ${successCount} 笔订单`);
                  } else if (successCount > 0 && failCount > 0) {
                    toast.success(`${successCount} 笔成功，${failCount} 笔失败（可能已有委托）`);
                  } else {
                    toast.error(failMsg ? `委托失败：${failMsg}` : `委托失败，请检查是否已有委托卖出记录`);
                  }
                  setSelectedSellOrderIds(new Set());
                  return;
                }
              }}
              disabled={(orderSide === "sell" && selectedSellOrderIds.size === 0) || (fiveXMode && orderSide === "buy" && priceMode === 'market' && !fiveXCanBuy)}
              className={`w-full py-3.5 rounded-2xl text-white font-semibold text-base transition-opacity ${(
                orderSide === "buy"
                  ? (!orderAmount || parseFloat(orderAmount) <= 0)
                  : selectedSellOrderIds.size === 0
              ) || (fiveXMode && orderSide === "buy" && priceMode === 'market' && !fiveXCanBuy) ? "opacity-50" : "opacity-100"}`}
            >
              {submitOrderMutation.isPending ? "提交中..." : orderSide === "buy" ? (fiveXMode ? `5X 买入 ${coin.name}` : `买入 ${coin.name}`) : mibanMode ? (selectedSellOrderIds.size > 1 ? `批量委卖 ${selectedSellOrderIds.size} 笔米单` : '委卖米单') : selectedSellOrderIds.size > 1 ? `批量卖出 ${selectedSellOrderIds.size} 笔` : `卖出 ${coin.name}`}
            </button>
            )}
              </div>{/* end px-4 pb-6 space-y-3 */}
            </div>{/* end 建仓表单底部抽屉 */}

            {/* 高级委托真实提交确认：确认后由服务端再次校验行情和余额，并原子冻结金额。 */}
            {showAdvancedPreviewConfirm && (() => {
              const previewAmount = parseFloat(orderAmount) || 0;
              const previewLimitPrice = parseFloat(orderPrice) || 0;
              return (
                <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4" style={{ background: 'rgba(20, 16, 48, 0.56)' }}>
                  <div className="w-full max-w-md rounded-3xl overflow-hidden" style={{ background: '#FCFBFF', boxShadow: '0 18px 60px rgba(32, 24, 82, 0.35)' }}>
                    <div className="px-5 pt-5 pb-4" style={{ background: 'linear-gradient(135deg, #5140B8 0%, #7562D9 100%)' }}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-base font-bold text-white">确认提交高级委托</p>
                          <p className="text-[11px] mt-1" style={{ color: 'rgba(255,255,255,0.82)' }}>ETH · 管理员手动确认成交</p>
                        </div>
                        <span className="text-[10px] px-2 py-1 rounded-full font-semibold" style={{ background: 'rgba(255,255,255,0.16)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.24)' }}>真实提交</span>
                      </div>
                    </div>
                    <div className="p-5 space-y-3">
                      <div className="rounded-2xl p-3.5 space-y-2" style={{ background: '#F6F4FF', border: '1px solid #E3DFFF' }}>
                        <div className="flex justify-between text-sm"><span style={{ color: '#6B648C' }}>提交时现货价 S</span><span className="font-semibold" style={{ color: '#292149' }}>{advancedCurrentPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT</span></div>
                        <div className="flex justify-between text-sm"><span style={{ color: '#6B648C' }}>高级委托价 L</span><span className="font-semibold" style={{ color: '#292149' }}>{previewLimitPrice.toLocaleString('en-US')} USDT</span></div>
                        <div className="flex justify-between text-sm"><span style={{ color: '#6B648C' }}>冻结投资额</span><span className="font-semibold" style={{ color: '#292149' }}>{previewAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT</span></div>
                      </div>
                      <div className="rounded-2xl p-3.5 space-y-1.5" style={{ background: '#FFF9ED', border: '1px solid #F3D48E' }}>
                        <p className="text-xs font-bold" style={{ color: '#8B5B08' }}>请确认撤销与成交规则</p>
                        <p className="text-[11px] leading-5" style={{ color: '#775D2C' }}>当 P &gt; S 时可撤销并退回冻结金额；当 L &lt; P ≤ S 时不可撤销；当 P ≤ L 时订单仅等待管理员手动确认成交，不会自动成交。</p>
                      </div>
                      <div className="rounded-xl px-3 py-2.5 text-[11px] leading-5" style={{ background: '#EEF6FF', color: '#2F5F91', border: '1px solid #CFE4FF' }}>
                        点击“确认提交”后将创建真实高级委托并立即冻结以上投资额；后续撤销资格和成交将由服务端按规则判断。
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <button type="button" disabled={submitAdvancedOrderMutation.isPending} onClick={() => setShowAdvancedPreviewConfirm(false)} className="py-3 rounded-xl text-sm font-semibold disabled:opacity-50" style={{ color: '#5D567F', background: '#F0EFF6' }}>返回修改</button>
                        <button type="button" disabled={submitAdvancedOrderMutation.isPending} onClick={() => submitAdvancedOrderMutation.mutate({ ledgerId: 52, limitPrice: previewLimitPrice, amount: previewAmount.toFixed(8) })} className="py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-50" style={{ background: '#5B47C9' }}>{submitAdvancedOrderMutation.isPending ? '提交中...' : '确认提交'}</button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 当前委托订单列表 - 独立渲染，不依赖 K 线图加载状态 */}
            {/* 点击详情区域外关闭详情：透明覆盖层 */}
            {orderDetailId !== null && (
              <div
                className="fixed inset-0 z-10"
                onClick={() => setOrderDetailId(null)}
              />
            )}
            <div className="mt-4 relative z-20">
              {/* 筛选栏：状态 + 币种全部在同一容器 */}
              <div className="mb-3 rounded-lg p-2.5 flex flex-wrap gap-1.5" style={{ background: '#fff', border: '1px solid #DDE5F5' }}>
                {([
                  { type: 'status', key: 'all', label: '全部' },
                  { type: 'status', key: 'pending', label: '委买中' },
                  { type: 'status', key: 'holding', label: '持仓中' },
                  { type: 'status', key: 'selling', label: '委卖中' },
                  { type: 'status', key: 'sold', label: '已卖出' },
                  { type: 'status', key: 'cancelled', label: '已撤单' },
                  { type: 'coin', key: 'all', label: '全币种' },
                  { type: 'coin', key: 'BTC', label: 'BTC' },
                  { type: 'coin', key: 'ETH', label: 'ETH' },
                  { type: 'coin', key: 'SOL', label: 'SOL' },
                ] as const).filter(({ type, key }) => !((mibanFocusOrderId || contractActivityFilter || contractFiveXFilter) && type === 'coin' && (key === 'BTC' || key === 'SOL'))).map(({ type, key, label }) => {
                  const isActive = type === 'status'
                    ? contractStatusFilter === key
                    : contractCoinFilter === (key as any);
                  // 米伴活动开启后为排他筛选：仅“全部 / 已卖出”可叠加，币种筛选禁用。
                  const isExclusiveDisabled = (contractActivityFilter || contractFiveXFilter)
                    && ((type === 'status' && key !== 'all' && key !== 'sold') || type === 'coin');
                  return (
                    <button
                      key={`${type}-${key}`}
                      disabled={isExclusiveDisabled}
                      onClick={() => {
                        if (isExclusiveDisabled) return;
                        clearMibanFocus();
                        if (type === 'status') setContractStatusFilter(key as any);
                        else setContractCoinFilter(key as any);
                      }}
                      className={`px-2.5 py-1 text-xs font-medium transition-all ${isExclusiveDisabled ? 'cursor-not-allowed opacity-40' : ''}`}
                      style={isActive && !isExclusiveDisabled
                        ? { background: '#1A56DB', color: '#fff', borderRadius: 4 }
                        : { background: '#F0F4FF', color: '#6B7A9A', borderRadius: 4, border: '1px solid #D0DBFF' }}
                    >
                      {label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={contractActivityFilter}
                  onClick={() => {
                    clearMibanFocus();
                    setContractFiveXFilter(false);
                    setContractActivityFilter(prev => {
                      const next = !prev;
                      if (next) {
                        // 只允许与“全部 / 已卖出”叠加，开启时重置其他筛选。
                        setContractStatusFilter(cur => (cur === 'sold' ? cur : 'all'));
                        setContractCoinFilter('all');
                      }
                      return next;
                    });
                  }}
                  className="px-2.5 py-1 text-xs font-medium transition-all"
                  style={contractActivityFilter
                    ? { background: '#5B47C9', color: '#fff', borderRadius: 4 }
                    : { background: '#F5F3FF', color: '#6B5A9A', borderRadius: 4, border: '1px solid #D9CCFF' }}
                >
                  米单
                </button>
                <button
                  type="button"
                  aria-pressed={contractFiveXFilter}
                  onClick={() => {
                    clearMibanFocus();
                    setContractActivityFilter(false);
                    setContractFiveXFilter(prev => {
                      const next = !prev;
                      if (next) {
                        setContractStatusFilter(cur => (cur === 'sold' ? cur : 'all'));
                        setContractCoinFilter('all');
                      }
                      return next;
                    });
                  }}
                  className="px-2.5 py-1 text-xs font-semibold transition-all"
                  style={contractFiveXFilter
                    ? { background: '#B45309', color: '#fff', borderRadius: 4 }
                    : { background: '#FFFBEB', color: '#92400E', borderRadius: 4, border: '1px solid #FCD34D' }}
                >
                  5X
                </button>
              </div>
              {contractActivityFilter && !ordersLoading && (() => {
                const list = sortedOrders.filter((o: any) => o.orderType === '米单');
                if (list.length === 0) return null;
                const totalQty = list.reduce((sum: number, o: any) => sum + Number(o.quantity || 0), 0);
                const totalAmount = list.reduce((sum: number, o: any) => sum + Number(o.amount || 0), 0);
                const avgCost = totalQty > 0 ? totalAmount / totalQty : 0;
                const sellableList = orders.filter((o: any) => o.orderType === '米单' && o.status === 'completed'
                  && o.sellStatus !== 'selling' && o.sellStatus !== 'sold');
                const marketPrice = Number((cryptoPrices as any)?.ETH || 0);
                const avgColor = marketPrice > avgCost ? '#EF4444' : marketPrice < avgCost ? '#0EA56A' : '#BE185D';
                return (
                  <div className="mb-3 rounded-xl px-3.5 py-3" style={{ background: '#FFF7FB', border: '1px solid #FBCFE8' }}>
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-bold" style={{ color: '#9D174D' }}>米单汇总</span>
                        <span className="text-[11px]" style={{ color: '#BE185D' }}>共 {list.length} 单</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (sellableList.length === 0) { toast.error('暂无可委卖的米单'); return; }
                          openNewOrderDrawer('miban');
                        }}
                        className="rounded-full px-3 py-1 text-[11px] font-semibold text-white active:opacity-80"
                        style={{ backgroundColor: '#EF4444' }}
                      >
                        一键委卖
                      </button>
                    </div>
                    <div className="grid grid-cols-3 divide-x divide-[#F9D5E5]">
                      <div className="text-center px-1">
                        <div className="text-[11px] mb-1" style={{ color: '#9CA3AF' }}>总数量</div>
                        <div className="text-sm font-semibold" style={{ color: '#1E293B' }}>{totalQty.toFixed(4)} <span className="text-[11px]">ETH</span></div>
                      </div>
                      <div className="text-center px-1">
                        <div className="text-[11px] mb-1" style={{ color: '#9CA3AF' }}>总金额</div>
                        <div className="text-sm font-semibold" style={{ color: '#1E293B' }}>{totalAmount.toFixed(2)} <span className="text-[11px]">u</span></div>
                      </div>
                      <div className="text-center px-1">
                        <div className="text-[11px] mb-1" style={{ color: '#9CA3AF' }}>平均成本</div>
                        <div className="text-sm font-bold" style={{ color: avgColor }}>{avgCost.toLocaleString('en-US', { maximumFractionDigits: 2 })} <span className="text-[11px]">u</span></div>
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-semibold" style={{ color: '#1A2340' }}>
                  {`当前订单${!ordersLoading && sortedOrders.length > 0 ? `（${sortedOrders.length}单）` : ''}`}
                </span>
              </div>
              {ordersLoading ? (
                <div className="space-y-2 pt-1">
                  {[1,2,3].map(i => (
                    <div key={i} className="grid items-center gap-1 py-1.5" style={{gridTemplateColumns:'10fr 3fr 2fr 3fr 3fr 2fr'}}>
                      {[90,60,55,65,55,40].map((w, j) => (
                        <div key={j} className={`h-2.5 bg-[#2A2E39] rounded-full animate-pulse ${j > 0 ? 'ml-auto' : ''}`} style={{width:`${w}%`}} />
                      ))}
                    </div>
                  ))}
                </div>
              ) : orders.length === 0 ? (
                <div className="text-center py-5 text-gray-500 text-xs">暂无委托记录</div>
              ) : sortedOrders.length === 0 ? (
                <div className="text-center py-5 text-gray-500 text-xs">{mibanFocusOrderId ? '未找到对应的米单' : contractFiveXFilter ? '暂无5X订单' : contractActivityFilter ? '暂无米单' : '暂无符合条件的订单'}</div>
              ) : (
                <div>
                  {/* 表头+数据行合并为同一个 table，列宽自动对齐 */}
                  <table className="w-full text-xs" style={{ borderCollapse: 'collapse', tableLayout: 'auto' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #E0E8FF' }}>
                        <th className="text-left pb-1.5 pr-2" style={{ color: orderSortKey === 'time' ? '#2563EB' : '#9CA3AF', fontWeight: orderSortKey === 'time' ? 600 : 400, whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF', paddingLeft: 0 }}>
                          <button onClick={() => handleOrderSort('time')} className="flex items-center gap-0.5">日期 {orderSortKey === 'time' ? (orderSortDir === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />) : <ChevronsUpDown className="w-3 h-3 opacity-40" />}</button>
                        </th>
                        <th className="text-center pb-1.5 px-2" style={{ color: orderSortKey === 'coin' ? '#2563EB' : '#9CA3AF', fontWeight: orderSortKey === 'coin' ? 600 : 400, whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF' }}>
                          <button onClick={() => handleOrderSort('coin')} className="flex items-center gap-0.5 mx-auto">币 {orderSortKey === 'coin' ? (orderSortDir === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />) : <ChevronsUpDown className="w-3 h-3 opacity-40" />}</button>
                        </th>
                        <th className="text-center pb-1.5 px-1" style={{ color: '#9CA3AF', whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF' }}>类型</th>
                        <th className="text-center pb-1.5 px-1" style={{ color: '#9CA3AF', whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF' }}>{mibanFocusOrderId || contractActivityFilter || contractFiveXFilter ? '成本' : '档'}</th>
                        <th className="text-right pb-1.5 px-2" style={{ color: orderSortKey === 'amount' ? '#2563EB' : '#9CA3AF', fontWeight: orderSortKey === 'amount' ? 600 : 400, whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF' }}>
                          <button onClick={() => handleOrderSort('amount')} className="flex items-center gap-0.5 ml-auto">数量 {orderSortKey === 'amount' ? (orderSortDir === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />) : <ChevronsUpDown className="w-3 h-3 opacity-40" />}</button>
                        </th>
                        <th className="text-center pb-1.5 px-2" style={{ color: orderSortKey === 'status' ? '#2563EB' : '#9CA3AF', fontWeight: orderSortKey === 'status' ? 600 : 400, whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF' }}>
                          <button onClick={() => handleOrderSort('status')} className="flex items-center gap-0.5">状态 {orderSortKey === 'status' ? (orderSortDir === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />) : <ChevronsUpDown className="w-3 h-3 opacity-40" />}</button>
                        </th>
                        <th className="pb-1.5 pl-2" style={{ whiteSpace: 'nowrap', color: '#9CA3AF' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                    {sortedOrders.map((order) => {
                      const createdAt = order.createdAt ? new Date(order.createdAt) : null;
                      const shortDate = createdAt ? (() => {
                        const yy = String(createdAt.getFullYear()).slice(2);
                        const mo = String(createdAt.getMonth()+1).padStart(2,'0');
                        const d = String(createdAt.getDate()).padStart(2,'0');
                        return `${yy}.${mo}.${d}`;
                      })() : '--';
                      const timeStr = createdAt ? (() => {
                        const y = createdAt.getFullYear();
                        const mo = String(createdAt.getMonth()+1).padStart(2,'0');
                        const d = String(createdAt.getDate()).padStart(2,'0');
                        const h = String(createdAt.getHours()).padStart(2,'0');
                        const mi = String(createdAt.getMinutes()).padStart(2,'0');
                        const s = String(createdAt.getSeconds()).padStart(2,'0');
                        return `${y}-${mo}-${d} ${h}:${mi}:${s}`;
                      })() : '--';
                      const isDateOpen = expandedDateId === order.id;
                      return (
                        <>
                          <tr key={order.id} style={{ borderBottom: '1px solid #EEF2FF', backgroundColor: (order as any).sellStatus === 'sold' ? '#E8EDF5' : undefined }}>
                            {/* 日期列 */}
                            <td className="py-2 pr-2" style={{ whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF', paddingLeft: 0, verticalAlign: 'middle' }}>
                              <div className="relative inline-block">
                                <button
                                  onClick={(e) => { e.stopPropagation(); setExpandedDateId(isDateOpen ? null : order.id); }}
                                  style={{ color: '#6B7A9A', borderBottom: '1px dashed #CBD5E1', whiteSpace: 'nowrap' }}
                                >
                                  {shortDate}
                                </button>
                                {isDateOpen && (
                                  <div
                                    className="absolute z-50 left-0 top-full mt-1 px-2.5 py-1.5 rounded-lg shadow-md whitespace-nowrap"
                                    style={{ fontSize: 11, backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', color: '#374151', minWidth: 148 }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {timeStr}
                                    <div className="absolute -top-1.5 left-3 w-0 h-0" style={{ borderLeft: '6px solid transparent', borderRight: '6px solid transparent', borderBottom: '6px solid #E5E7EB' }} />
                                    <div className="absolute -top-[5px] left-3 w-0 h-0" style={{ borderLeft: '6px solid transparent', borderRight: '6px solid transparent', borderBottom: '6px solid #F9FAFB' }} />
                                  </div>
                                )}
                              </div>
                            </td>
                            {/* 币种列 */}
                            <td className="py-2 px-2 text-center" style={{ whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF', verticalAlign: 'middle' }}>
                              <span className="font-medium" style={{ color: (order as any).sellStatus === 'sold' ? '#9CA3AF' : '#1A2340' }}>{order.coin?.charAt(0) || ''}</span>
                            </td>
                            {/* 赠列 */}
                            <td className="py-2 px-1 text-center" style={{ whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF', verticalAlign: 'middle' }}>
                              {isFiveXOrderType((order as any).orderType) ? <span className="font-bold" style={{ color: '#B45309' }}>5X</span> : (order as any).orderType === '米单' ? <span className="font-bold" style={{ color: '#BE185D' }}>米</span> : (order as any).isAdvanced ? <span className="font-bold" style={{ color: '#5B47C9' }}>高</span> : ((order as any).isGift ? <span className="text-[#ef5350] font-bold">赠</span> : <span className="text-[#1A56DB] font-bold">买</span>)}
                            </td>
                            {/* 档位列 */}
                            <td className="py-2 px-1 text-center" style={{ whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF', verticalAlign: 'middle' }}>
                              {(() => {
                                if (order.status !== 'completed') return null;
                                // 5X不参与收益权档位，成本列显示买入价（对照时间元价）。
                                if (isFiveXOrderType((order as any).orderType)) {
                                  const costPrice = parseFloat(order.limitPrice);
                                  const refPrice = fiveXPrice > 0 ? fiveXPrice : Number((cryptoPrices as any)?.[order.coin] || 0);
                                  const costColor = refPrice > costPrice ? '#EF4444' : refPrice < costPrice ? '#0EA56A' : '#B45309';
                                  return <span className="font-bold text-[11px]" style={{ color: costColor }}>{costPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>;
                                }
                                // 米单不参与收益权档位，成本列显示买入价。
                                if ((order as any).orderType === '米单') {
                                  const costPrice = parseFloat(order.limitPrice);
                                  const marketPrice = Number((cryptoPrices as any)?.[order.coin] || 0);
                                  // 现价高于成本显示红色，低于成本显示绿色。
                                  const costColor = marketPrice > costPrice ? '#EF4444' : marketPrice < costPrice ? '#0EA56A' : '#BE185D';
                                  return <span className="font-bold text-[11px]" style={{ color: costColor }}>{costPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>;
                                }
                                // 线性模式显示L
                                if ((order as any).tierMode === 'linear') {
                                  return <span className="font-bold text-[11px]" style={{ color: '#3B82F6' }}>L</span>;
                                }
                                const tier = (order as any).currentTier ?? 0;
                                // 阶梯模式：颜色从绳(0档)到红(9档)渐变
                                const tierColors = ['#0EA56A', '#4CAF50', '#8BC34A', '#CDDC39', '#FFC107', '#FF9800', '#FF5722', '#F44336', '#D32F2F', '#B71C1C'];
                                const color = tierColors[Math.min(tier, 9)];
                                return <span className="font-bold text-[11px]" style={{ color }}>{tier}</span>;
                              })()}
                            </td>
                            {/* 数量列（占满剩余宽度，靠右） */}
                            <td className="py-2 px-2 text-right" style={{ borderRight: '1px solid #E8EEFF', verticalAlign: 'middle', overflow: 'hidden' }}>
                              <span className="tabular-nums" style={{ color: (order as any).sellStatus === 'sold' ? '#9CA3AF' : '#1A2340' }}>
                                {(() => {
                                  const q = parseFloat(order.quantity);
                                  if ((order as any).orderType === '米单') return q.toFixed(4);
                                  if (isFiveXOrderType((order as any).orderType)) return q.toFixed(2);
                                  if ((order as any).coin === 'ETH') return q.toFixed(2);
                                  if (q === 0) return '0';
                                  const intDigits = Math.max(1, Math.floor(Math.abs(q)).toString().length);
                                  const decDigits = Math.max(0, 4 - intDigits);
                                  return decDigits > 0 ? q.toFixed(decDigits) : Math.round(q).toString();
                                })()}
                              </span>
                            </td>
                            {/* 状态列 */}
                            <td className="py-2 px-2 text-center" style={{ whiteSpace: 'nowrap', borderRight: '1px solid #E8EEFF', verticalAlign: 'middle' }}>
                              <span className={`${
                                (order as any).isAdvanced && (order as any).advancedStatus === 'reached' ? 'text-[#D97706]' :
                                (order as any).isAdvanced && (order as any).advancedStatus === 'active' && (order as any).advancedCancelable ? 'text-[#1A56DB]' :
                                (order as any).sellStatus === 'sold' ? 'text-[#6B7280]' :
                                (order as any).sellStatus === 'selling' ? 'text-[#EF4444]' :
                                order.status === 'completed' ? 'text-[#0EA56A]' :
                                order.status === 'cancelled' ? 'text-gray-400' :
                                'text-[#F59E0B]'
                              }`}>
                                {(order as any).isAdvanced && (order as any).advancedStatus === 'reached' ? '待确认' :
                                 (order as any).isAdvanced && (order as any).advancedStatus === 'active' && (order as any).advancedCancelable ? '可撤' :
                                 (order as any).isAdvanced && (order as any).advancedStatus === 'active' ? '保护中' :
                                 (order as any).sellStatus === 'sold' ? '已卖' :
                                 (order as any).sellStatus === 'selling' ? '委卖' :
                                 order.status === 'completed' ? '持仓' :
                                 order.status === 'cancelled' ? '已撤' :
                                 '委买'}
                              </span>
                            </td>
                            {/* 详情列 */}
                            <td className="py-2 pl-2 text-center" style={{ whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                              <button
                                onClick={() => setOrderDetailId(order.id === orderDetailId ? null : order.id)}
                                className="font-medium" style={{ color: '#1A56DB' }}>
                                {(order as any).isSimulated ? '模拟' : '详情'}
                              </button>
                            </td>
                          </tr>
                          {orderDetailId === order.id && (
                            <tr key={`detail-${order.id}`}>
                              <td colSpan={7} style={{ padding: 0 }}>
                                <OrderDetail order={order} timeStr={timeStr} ledgerId={ledgerId} viewAsUserId={viewAsUserId} orderMultiplier={orderMultiplier} />
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })}
                    </tbody>
                  </table>
                </div>
              )}
              {/* 管理费虚线触发区 */}
              {(!ordersLoading && orders.length > 0) && (() => {
                const feeOrders = orders.filter((o: any) => !(o as any).isSimulated && o.side === 'buy' && o.status === 'completed' && (o.orderType === '无损合约' || !o.orderType || o.orderType === '谷底增筹' || o.isAdvanced || o.advancedOrderId || o.orderType === '高级委托' || o.orderType === '米单' || isFiveXOrderType(o.orderType)));
                const activeFeeOrders = feeOrders.filter((o: any) => o.sellStatus !== 'sold');
                if (activeFeeOrders.length === 0) return null;
                let totalManagementFee = 0;
                let totalHandlingFee = 0;
                activeFeeOrders.forEach((o: any) => {
                  const amount = parseFloat(o.amount);
                  const isMiban = o.orderType === '米单';
                  const is5XFee = isFiveXOrderType(o.orderType);
                  const tradeValue = o.isGift ? amount : amount * (is5XFee ? AF_5X_MULTIPLIER : orderMultiplier);
                  const dailyFee = isMiban ? amount * 0.16 / 365 : is5XFee ? tradeValue * AF_5X_MANAGEMENT_ANNUAL_RATE / 365 : tradeValue / 0.75 * 0.12 / 365;
                  const feeStartAt = getAfManagementFeeStartAt(o);
                  const startDate = feeStartAt ? new Date(feeStartAt) : null;
                  const startDay = startDate ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()) : null;
                  const endDay = new Date(); endDay.setHours(0,0,0,0);
                  const holdDays = !startDay ? 0 : Math.max(1, Math.floor((endDay.getTime() - startDay.getTime()) / (1000*60*60*24)) + 1);
                  totalManagementFee += startDay ? dailyFee * holdDays : 0;
                  if (isMiban) {
                    const qty = parseFloat(String(o.quantity || '0'));
                    totalHandlingFee += amount * 0.001 + qty * Number(cryptoPrices?.[o.coin] || 0) * 0.001;
                  }
                });
                const totalFee = totalManagementFee + totalHandlingFee;
                return (
                  <button
                    onClick={() => setShowFeeModal(true)}
                    className="w-full mt-3 flex items-center justify-center gap-1.5 py-2"
                    style={{ borderTop: '1px dashed #CBD5E1' }}
                  >
                    <span className="text-xs" style={{ color: '#9CA3AF' }}>管理费明细</span>
                    <span className="text-xs font-semibold" style={{ color: '#1A56DB' }}>{totalFee.toFixed(2)}u</span>
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M4.5 3L7.5 6L4.5 9" stroke="#9CA3AF" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  </button>
                );
              })()}
              {/* 管理费小票弹窗 */}
              {showFeeModal && (() => {
                const feeOrders = orders.filter((o: any) => !(o as any).isSimulated && o.side === 'buy' && o.status === 'completed' && (o.orderType === '无损合约' || !o.orderType || o.orderType === '谷底增筹' || o.isAdvanced || o.advancedOrderId || o.orderType === '高级委托' || o.orderType === '米单' || isFiveXOrderType(o.orderType)) && o.sellStatus !== 'sold');
                const feeItems = feeOrders.map((o: any) => {
                  const amount = parseFloat(o.amount);
                  const isMiban = o.orderType === '米单';
                  const is5XFee = isFiveXOrderType(o.orderType);
                  const tradeValue = o.isGift ? amount : amount * (is5XFee ? AF_5X_MULTIPLIER : orderMultiplier);
                  const dailyFee = isMiban ? amount * 0.16 / 365 : is5XFee ? tradeValue * AF_5X_MANAGEMENT_ANNUAL_RATE / 365 : tradeValue / 0.75 * 0.12 / 365;
                  const feeStartAt = getAfManagementFeeStartAt(o);
                  const startDate = feeStartAt ? new Date(feeStartAt) : null;
                  const startDay = startDate ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()) : null;
                  const endDay = new Date(); endDay.setHours(0,0,0,0);
                  const holdDays = !startDay ? 0 : Math.max(1, Math.floor((endDay.getTime() - startDay.getTime()) / (1000*60*60*24)) + 1);
                  const fee = startDay ? dailyFee * holdDays : 0;
                  const qty = parseFloat(String(o.quantity || '0'));
                  const sellRefPrice = Number(cryptoPrices?.[o.coin] || 0);
                  const handlingFee = isMiban ? amount * 0.001 + qty * sellRefPrice * 0.001 : is5XFee ? amount * AF_5X_MULTIPLIER * AF_5X_HANDLING_RATE + qty * sellRefPrice * AF_5X_HANDLING_RATE : 0;
                  const dateStr = (() => {
                    if (!startDate) return o.status === 'pending' ? '成交后开始计费' : '成交时间待核对';
                    const d = startDate;
                    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
                  })();
                  const showFulfillmentFeeStart = o.isAdvanced || o.advancedOrderId || o.orderType === '高级委托' || !feeStartAt
                    || new Date(feeStartAt).getTime() !== new Date(o.createdAt).getTime();
                  return { id: o.id, coin: o.coin, amount, dateStr, holdDays, dailyFee, fee, handlingFee, isMiban, is5X: is5XFee, showFulfillmentFeeStart };
                });
                const totalManagementFee = feeItems.reduce((s: number, i: any) => s + i.fee, 0);
                const totalHandlingFee = feeItems.reduce((s: number, i: any) => s + i.handlingFee, 0);
                const totalFee = totalManagementFee + totalHandlingFee;
                return (
                  <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }} onClick={() => setShowFeeModal(false)}>
                    <div className="w-full max-w-md rounded-t-3xl pb-8 pt-5 px-5" style={{ backgroundColor: '#FAFBFF', boxShadow: '0 -4px 32px rgba(26,86,219,0.12)' }} onClick={(e: React.MouseEvent) => e.stopPropagation()}>
                      {/* 拖动条 */}
                      <div className="w-10 h-1 rounded-full mx-auto mb-4" style={{ backgroundColor: '#D1D5DB' }} />
                      {/* 标题 */}
                      <div className="text-center mb-4">
                        <div className="text-base font-bold" style={{ color: '#1A2340' }}>管理费明细</div>
                        <div className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>持仓中订单 · 普通年化12% / 米单年化16% / 5X年化12%+双向0.1%</div>
                      </div>
                      {/* 小票内容 */}
                      <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid #E0E8FF', backgroundColor: '#fff' }}>
                        {/* 表头 */}
                        <div className="grid text-xs py-2.5 px-4" style={{ gridTemplateColumns: '3fr 2fr 2fr 3fr', backgroundColor: '#F0F4FF', color: '#6B7A9A', borderBottom: '1px dashed #CBD5E1' }}>
                          <span>日期</span>
                          <span className="text-center">币种</span>
                          <span className="text-center">天数</span>
                          <span className="text-right">管理费</span>
                        </div>
                        {/* 明细行 */}
                        {feeItems.map((item: any, idx: number) => (
                          <div key={item.id} className="grid text-xs py-2.5 px-4 items-center" style={{ gridTemplateColumns: '3fr 2fr 2fr 3fr', borderBottom: idx < feeItems.length - 1 ? '1px dashed #EEF2FF' : 'none' }}>
                            <span style={{ color: '#6B7A9A' }}>{item.dateStr}{item.showFulfillmentFeeStart && <span className="block text-[10px] mt-0.5" style={{ color: '#9CA3AF' }}>成交日起计费</span>}</span>
                            <span className="text-center font-medium" style={{ color: '#1A2340' }}>{item.coin}{item.isMiban && <span className="block text-[10px] mt-0.5" style={{ color: '#1A56DB' }}>米单</span>}{item.is5X && <span className="block text-[10px] mt-0.5" style={{ color: '#B45309' }}>5X</span>}</span>
                            <span className="text-center" style={{ color: '#6B7A9A' }}>{item.holdDays}天</span>
                            <span className="text-right font-semibold" style={{ color: '#1A2340' }}>{item.fee.toFixed(4)}u{(item.isMiban || item.is5X) && <span className="block text-[10px] mt-0.5" style={{ color: '#EF4444' }}>手续费 {item.handlingFee.toFixed(4)}u</span>}</span>
                          </div>
                        ))}
                        {/* 合计行 */}
                        <div className="py-3 px-4" style={{ borderTop: '1px solid #E0E8FF', backgroundColor: '#F8FAFF' }}>
                          {totalHandlingFee > 0 && (
                            <div className="flex justify-between items-center text-[11px] mb-1" style={{ color: '#6B7A9A' }}>
                              <span>管理费 {totalManagementFee.toFixed(4)}u · 手续费 {totalHandlingFee.toFixed(4)}u</span>
                            </div>
                          )}
                          <div className="flex justify-between items-center">
                            <span className="text-sm font-bold" style={{ color: '#1A2340' }}>合计</span>
                            <span className="text-base font-bold" style={{ color: '#0EA56A' }}>{totalFee.toFixed(4)} u</span>
                          </div>
                        </div>
                      </div>
                      {/* 说明 */}
                      <div className="mt-3 text-center text-xs space-y-0.5" style={{ color: '#9CA3AF' }}>
                        <div>普通管理费 = 本金 × {orderMultiplier} ÷ 0.75 × 12% ÷ 365 × 持有天数</div>
                        <div>米单管理费 = 本金 × 16% ÷ 365 × 持有天数；手续费 = 买入0.1% + 卖出0.1%（按现价估算）</div>
                      </div>
                      {/* 关闭按钮 */}
                      <button onClick={() => setShowFeeModal(false)} className="w-full mt-4 py-3 rounded-2xl text-sm font-semibold" style={{ backgroundColor: '#1A56DB', color: '#fff' }}>
                        关闭
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
        {/* 无损现货 */}
        {tab === "spot" && (
          <div className="space-y-3">
            <div className="bg-[#131722] rounded-2xl p-4">
              <div className="text-sm font-semibold text-white mb-2">无损现货策略</div>
              <div className="text-xs text-gray-400 leading-relaxed">
                通过网格交易与定投结合，在现货市场中分批建仓，利用价格波动自动低买高卖，降低持仓成本，实现无损增持。
              </div>
            </div>
            <div className="bg-[#131722] rounded-2xl p-4">
              <div className="text-xs text-gray-400 mb-3">实时行情</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-gray-500 mb-1">当前价</div>
                  <div className={`text-base font-bold ${isUp ? "text-[#26a69a]" : "text-[#ef5350]"}`}>{formatPrice(currentPrice || ticker?.lastPrice)}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">24H涨跌</div>
                  <div className={`text-base font-bold ${isUp ? "text-[#26a69a]" : "text-[#ef5350]"}`}>{isUp ? "+" : ""}{priceChange.toFixed(2)}%</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">24H最高</div>
                  <div className="text-sm text-white">{formatPrice(ticker?.highPrice)}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">24H最低</div>
                  <div className="text-sm text-white">{formatPrice(ticker?.lowPrice)}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">成交量</div>
                  <div className="text-sm text-white">{formatVol(ticker?.volume)}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">加权均价</div>
                  <div className="text-sm text-white">{formatPrice(ticker?.weightedAvgPrice)}</div>
                </div>
              </div>
            </div>
            {analysis && (
              <div className="bg-[#131722] rounded-2xl p-4">
                <div className="text-xs text-gray-400 mb-3">综合评分</div>
                <div className="flex items-center gap-4">
                  <div className="relative w-14 h-14 flex-shrink-0">
                    <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90">
                      <circle cx="32" cy="32" r="26" fill="none" stroke="#2A2E39" strokeWidth="6" />
                      <circle cx="32" cy="32" r="26" fill="none"
                        stroke={analysis.score >= 60 ? "#26a69a" : analysis.score >= 40 ? "#FFA000" : "#ef5350"}
                        strokeWidth="6"
                        strokeDasharray={`${(analysis.score / 100) * 163.4} 163.4`}
                        strokeLinecap="round" />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-sm font-bold text-white">{Math.round(analysis.score)}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-base font-semibold text-white">{analysis.sentiment}</div>
                    <div className="text-xs text-gray-400 mt-1">波动率 {analysis.volatility.toFixed(2)}%</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 融资付息 */}
        {tab === "finance" && (
          <div className="pb-4">
            {isCommissionAdminWorkspace ? (
              <OkxCommissionPreview
                ledgerId={ledgerId}
                ledgerInfo={ledgerInfo}
                currentUser={meData}
                viewAsUserId={viewAsUserId}
                onEnterUserView={(userId) => {
                  const nextParams = new URLSearchParams(window.location.search);
                  nextParams.set('tab', 'finance');
                  nextParams.set('hideTab', '1');
                  nextParams.set('section', 'commission');
                  nextParams.set('viewAs', String(userId));
                  setLocation(`/ledger/${ledgerId}/crypto-prediction?${nextParams.toString()}`);
                }}
                onExitUserView={exitCommissionMemberView}
              />
            ) : financeOrdersPending ? (
              /* 加载中骨架屏，避免误以为暂无订单 */
              <div className="space-y-3 mt-2">
                {[1, 2, 3].map(i => (
                  <div key={i} className="rounded-2xl overflow-hidden" style={{ background: 'linear-gradient(135deg, #e8e8e8 0%, #d0d0d0 40%, #e8e8e8 100%)', border: '1.5px solid rgba(0,0,0,0.08)', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', minHeight: '120px', position: 'relative', animation: 'pulse 1.5s ease-in-out infinite' }}>
                    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.4) 50%, transparent 100%)', animation: 'shimmer 1.5s infinite' }} />
                    <div className="px-4 pt-3 pb-2" style={{ borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
                      <div style={{ height: '12px', width: '40%', background: 'rgba(0,0,0,0.10)', borderRadius: '6px' }} />
                    </div>
                    <div className="px-4 py-3">
                      <div style={{ height: '28px', width: '30%', background: 'rgba(0,0,0,0.10)', borderRadius: '6px', marginBottom: '10px' }} />
                      <div className="flex gap-3">
                        <div style={{ height: '10px', flex: 1, background: 'rgba(0,0,0,0.07)', borderRadius: '4px' }} />
                        <div style={{ height: '10px', flex: 1, background: 'rgba(0,0,0,0.07)', borderRadius: '4px' }} />
                        <div style={{ height: '10px', flex: 1, background: 'rgba(0,0,0,0.07)', borderRadius: '4px' }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : financeOrdersError ? (
              <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-6 text-center">
                <div className="text-sm font-semibold text-amber-900">订单暂时加载失败</div>
                <div className="mt-1 text-xs leading-5 text-amber-700">未显示任何订单数据；请重试，不会修改订单或钱包。</div>
                <button
                  type="button"
                  onClick={() => { void refetchFinanceOrders(); }}
                  className="mt-3 rounded-full bg-amber-500 px-4 py-2 text-xs font-semibold text-white active:scale-[0.98]"
                >重新加载</button>
              </div>
            ) : (() => {
              // 前端现有两类位置：本人 / 参与。
              // 共同拥有者虽带有个人配置快照 participantInfo，但与主拥有者平级，必须归入“本人”。
              // 只有 funder / broker 等实际参与角色才归入“参与”Tab。
              const financeViewerId = Number(viewAsUserId ?? currentUserId ?? 0);
              const isCoOwnerOrder = (o: any) => (
                String(o?.participantInfo?.role ?? o?._collaborator_role ?? '').toLowerCase() === 'owner'
                || o?.participantInfo?.isPersonalOwnerView === true
              );
              const isOwnedOrder = (o: any) => isCoOwnerOrder(o)
                || (financeViewerId > 0 && Number(o?.user_id) === financeViewerId);
              const isParticipantOrder = (o: any) => !isOwnedOrder(o)
                && (!!o.participantInfo || !!o._isParticipant || !!o._fromFunder);
              const isOtherPerspective = (o: any) => !isOwnedOrder(o)
                && (o.order_perspective || 'self') === 'other';
              // 管理员可为52号融资复息订单强制指定用户前端的列表位置。
              // 强制值仅改变“本人 / 参与”分栏，优先级高于本人/他人和真实拥有者/参与者关系；
              // 绝不改变订单实际身份、结息、担保、权限或卡片的参与者绿色视觉。
              const forcedFrontendPlacement = (o: any): 'self' | 'participant' | null => {
                const value = String(o?.frontend_placement || '').toLowerCase();
                return value === 'self' || value === 'participant' ? value : null;
              };
              const isSettledOrder = (o: any) => o.status === 'settled' || o.status === 'completed';
              const mineOrders = financeOrders.filter((o: any) => {
                const placement = forcedFrontendPlacement(o);
                if (placement === 'self') return true;
                if (placement === 'participant') return false;
                return isOwnedOrder(o) || (!isParticipantOrder(o) && !isOtherPerspective(o));
              });
              const sharedOrders = financeOrders.filter((o: any) => {
                const placement = forcedFrontendPlacement(o);
                if (placement === 'participant') return true;
                if (placement === 'self') return false;
                return !isOwnedOrder(o) && (isParticipantOrder(o) || isOtherPerspective(o));
              });
              // 本人和参与使用同一套第3层分类；默认分类仅展示进行中订单，已结单独收纳历史记录。
              const l2Pool = financeL2Tab === 'shared' ? sharedOrders : mineOrders;
              const activePool = l2Pool.filter((o: any) => o.status === 'active');
              const settledPool = l2Pool.filter(isSettledOrder);
              const l3Pool = financeL3Tab === 'settled'
                ? settledPool
                : activePool.filter((o: any) => {
                    if (financeL3Tab === 'stock') return o.asset_type === 'stock';
                    if (financeL3Tab === 'crypto') return o.asset_type !== 'stock';
                    return true;
                  });
              // 第2层计数保持进行中口径；已结清数量在低调的第3层入口单独显示。
              const cntMine = mineOrders.filter((o: any) => o.status === 'active').length;
              const cntShared = sharedOrders.filter((o: any) => o.status === 'active').length;
              const cntL3All = activePool.length;
              const cntL3Stock = activePool.filter((o: any) => o.asset_type === 'stock').length;
              const cntL3Crypto = activePool.filter((o: any) => o.asset_type !== 'stock').length;
              const cntL3Settled = settledPool.length;

              // 查询覆盖订单全部可展示文字（订单号、币种、拥有者/参与者、备注、类型、金额等），但不改变本人/参与和分类筛选范围。
              const doesFinanceOrderMatchSearch = (order: any) => {
                if (financeOrderSearchTokens.length === 0) return false;
                let searchableText = '';
                try { searchableText = JSON.stringify(order).toLocaleLowerCase(); }
                catch { searchableText = String(order ?? '').toLocaleLowerCase(); }
                return financeOrderSearchTokens.every(token => searchableText.includes(token));
              };
              const matchedFinanceOrderCount = financeOrderSearchTokens.length === 0
                ? 0
                : l3Pool.filter(doesFinanceOrderMatchSearch).length;

              // 查询命中仍置顶；其余订单只按实际时间排序，避免担保物估值或实时行情变化
              // 把新创建的订单挤到旧订单中间。进行中按创建时间，已结清按结清时间。
              const getFinanceSortTime = (order: any) => {
                const raw = financeL3Tab === 'settled'
                  ? (order.settled_at || order.interest_end_date || order.updated_at || order.created_at)
                  : (order.created_at || order.createdAt || order.updated_at || order.buy_date);
                const timestamp = new Date(String(raw || '')).getTime();
                return Number.isFinite(timestamp) ? timestamp : 0;
              };
              const sortedOrders = [...l3Pool].sort((a: any, b: any) => {
                if (financeOrderSearchTokens.length > 0) {
                  const aMatches = doesFinanceOrderMatchSearch(a);
                  const bMatches = doesFinanceOrderMatchSearch(b);
                  if (aMatches !== bMatches) return Number(bMatches) - Number(aMatches);
                }
                const timeDifference = getFinanceSortTime(b) - getFinanceSortTime(a);
                if (timeDifference !== 0) return timeDifference;
                return Number(b.id || 0) - Number(a.id || 0);
              });

              const tabBtnStyle = (active: boolean) => ({
                flex: 1,
                padding: '6px 0',
                borderRadius: '4px',
                fontSize: '15px',
                fontWeight: 700,
                transition: 'all 0.15s',
                backgroundColor: active ? '#1A56DB' : 'transparent',
                color: active ? '#fff' : '#6B7280',
                boxShadow: active ? '0 1px 3px rgba(26,86,219,0.3)' : 'none',
              } as React.CSSProperties);

              const financeLevelTwoTabs = [
                { key: 'mine' as const, label: '本人', count: cntMine },
                { key: 'shared' as const, label: '参与', count: cntShared },
                ...(canShowCommissionFinanceTab ? [{ key: 'commission' as const, label: 'C', count: commissionTeamMemberCount }] : []),
                ...(memberHasT0Orders ? [{ key: 't0' as const, label: 'T', count: memberT0OrderCount }] : []),
              ];

              if (financeL2Tab === 'commission' && canShowCommissionFinanceTab) {
                return (
                  <>
                    <div className="mb-3 flex rounded p-1 gap-1" style={{ backgroundColor: '#E8EEFF', border: '1px solid #C7D7FF' }}>
                      {financeLevelTwoTabs.map(({ key, label, count }) => (
                        <button key={key} onClick={() => { setFinanceL2Tab(key); setFinanceL3Tab('all'); }} style={tabBtnStyle(financeL2Tab === key)}>
                          {label}{count !== undefined && <span style={{ marginLeft: '5px', opacity: 0.75, fontSize: '11px' }}>{count}</span>}
                        </button>
                      ))}
                    </div>
                    <OkxCommissionPreview
                      ledgerId={ledgerId}
                      ledgerInfo={ledgerInfo}
                      currentUser={meData}
                      viewAsUserId={viewAsUserId}
                      onEnterUserView={(userId) => {
                        const nextParams = new URLSearchParams(window.location.search);
                        nextParams.set('tab', 'finance');
                        nextParams.set('hideTab', '1');
                        nextParams.set('section', 'commission');
                        nextParams.set('viewAs', String(userId));
                        setLocation(`/ledger/${ledgerId}/crypto-prediction?${nextParams.toString()}`);
                      }}
                      onExitUserView={exitCommissionMemberView}
                    />
                  </>
                );
              }

              if (financeL2Tab === 't0' && memberHasT0Orders) {
                return (
                  <>
                    <div className="mb-3 flex rounded p-1 gap-1" style={{ backgroundColor: '#E8EEFF', border: '1px solid #C7D7FF' }}>
                      {financeLevelTwoTabs.map(({ key, label, count }) => (
                        <button key={key} onClick={() => { setFinanceL2Tab(key); setFinanceL3Tab('all'); }} style={tabBtnStyle(financeL2Tab === key)}>
                          {label}{count !== undefined && <span style={{ marginLeft: '5px', opacity: 0.75, fontSize: '11px' }}>{count}</span>}
                        </button>
                      ))}
                    </div>
                    <React.Suspense fallback={<div className="rounded bg-white p-5 text-center text-sm text-slate-400">正在加载 T+0 仓位…</div>}>
                      <div className="-mx-4"><T0Journal embedded allowAdminViewAs /></div>
                    </React.Suspense>
                  </>
                );
              }

              const subBtnStyle = (active: boolean) => ({
                flex: 1,
                padding: '5px 0',
                borderRadius: '4px',
                fontSize: '14px',
                fontWeight: 700,
                transition: 'all 0.15s',
                backgroundColor: active ? '#1A56DB' : 'transparent',
                color: active ? '#fff' : '#6B7280',
                boxShadow: active ? '0 1px 3px rgba(26,86,219,0.25)' : 'none',
              } as React.CSSProperties);

              return (
                <>
                  {/* 第2层展示本人、参与，以及具备对应资格的 C、T 页签。 */}
                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex min-w-0 flex-1 rounded p-1 gap-1" style={{ backgroundColor: '#E8EEFF', border: '1px solid #C7D7FF' }}>
                      {financeLevelTwoTabs.map(({ key, label, count }) => (
                        <button key={key} onClick={() => { setFinanceL2Tab(key as any); setFinanceL3Tab('all'); }}
                          style={tabBtnStyle(financeL2Tab === key)}>
                          {label}{count !== undefined && <span style={{ marginLeft: '5px', opacity: 0.75, fontSize: '11px' }}>{count}</span>}
                        </button>
                      ))}
                    </div>
                    <div className="relative flex-shrink-0" style={{ width: '92px' }}>
                      <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: '#94A3B8' }} />
                      <input
                        value={financeOrderSearch}
                        onChange={(event) => setFinanceOrderSearch(event.target.value)}
                        placeholder="查询"
                        aria-label="智能查询当前融资订单"
                        className="h-[34px] w-full rounded border bg-white pl-7 pr-5 text-xs outline-none"
                        style={{ borderColor: '#C7D7FF', color: '#1A2340' }}
                      />
                      {financeOrderSearch && (
                        <button
                          type="button"
                          onClick={() => setFinanceOrderSearch('')}
                          aria-label="清空融资订单查询"
                          className="absolute right-1 top-1/2 -translate-y-1/2 p-0.5"
                          style={{ color: '#94A3B8' }}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 第3层：本人和参与统一显示；已结清作为低调的历史入口。 */}
                  <div className="flex rounded p-1 gap-1 mb-4" style={{ backgroundColor: '#EEF2FF', border: '1px solid #C7D7FF' }}>
                    {([
                      ['all',     '全部',   cntL3All],
                      ['stock',   '股票',   cntL3Stock],
                      ['crypto',  '数字币', cntL3Crypto],
                      ['settled', '已结',   cntL3Settled],
                    ] as const).map(([key, label, cnt]) => (
                      <button key={key} onClick={() => setFinanceL3Tab(key)}
                        style={subBtnStyle(financeL3Tab === key)}>
                        {label} <span style={{ opacity: 0.75, fontSize: '11px' }}>{cnt}</span>
                      </button>
                    ))}
                  </div>

                  {financeOrderSearch.trim() && (
                    <div className="mb-2 text-right text-[11px]" style={{ color: '#2F6F85' }}>匹配 {matchedFinanceOrderCount} 笔已置顶</div>
                  )}

                  {/* 订单列表 */}
                  {sortedOrders.length === 0 ? (
                    <div className="text-center py-12">
                      <div className="text-gray-400 text-sm">{financeL3Tab === 'settled' ? '暂无已结清订单' : '该分类下暂无进行中订单'}</div>
                    </div>
                  ) : financeViewMode === 'card' ? (
                    <div className="space-y-3">
                      {sortedOrders.map((order: any) => {
                        // 按利率符号判断布局：正号（rate>=0）→付息型（突出利息，股票金色），负号（rate<0）→权益型（突出持仓，銀色）
                        // 利率为负或为0 → 权益型（突出资产）；利率为正 → 付息型（突出利息）
                        const _rateNum = parseFloat(String(order.interest_rate_annual ?? '0'));
                        const _isRateNeg = _rateNum <= 0;
                        // 参与者视角：内部已处理绿色主题，无需在此强制切换
                        return !_isRateNeg ? (
                          <FunderLenderCardSilver
                            key={order.id}
                            order={order}
                            ledgerId={ledgerId ? Number(ledgerId) : undefined}
                            livePrices={financeLivePrices}
                            priceDirection={{}}
                            membersData={(ledgerInfo as any)?.members || []}
                            currentUser={meData ? { id: (meData as any).id, name: (meData as any).name, username: (meData as any).username, avatar: (meData as any).avatar } : undefined}
                          />
                        ) : (
                          <FunderOrderCardV2Silver
                            key={order.id}
                            order={order}
                            ledgerId={ledgerId ? Number(ledgerId) : undefined}
                            livePrices={financeLivePrices}
                            priceDirection={{}}
                            membersData={(ledgerInfo as any)?.members || []}
                            currentUser={meData ? { id: (meData as any).id, name: (meData as any).name, username: (meData as any).username, avatar: (meData as any).avatar } : undefined}
                            allOrders={financeOrders}
                            sharedGapMap={financeExposureGapMap}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {sortedOrders.map((order: any) => (
                        <FunderOrderCard
                          key={order.id}
                          order={order}
                          ledgerId={ledgerId}
                          livePrices={financeLivePrices}
                          priceDirection={{}}
                          currentUser={meData ? { id: (meData as any).id, name: (meData as any).name, username: (meData as any).username, avatar: (meData as any).avatar } : undefined}
                          isAdmin={false}
                          membersData={(ledgerInfo as any)?.members || []}
                          isInvited={!!(order._isParticipant || order._fromFunder)}
                          allOrders={financeOrders}
                          onExposureGapChange={handleFinanceExposureGapChange}
                          sharedGapMap={financeExposureGapMap}
                        />
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
