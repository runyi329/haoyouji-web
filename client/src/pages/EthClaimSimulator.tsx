/**
 * 时间元走势模拟器（52 号账本）：手指在 X（天数）/ Y（价格）画布上自由画出价格轨迹，
 * 第一次落点的价格即成本价；时间轴只能往前，价格可高高低低。
 * 按账本规则实时累计时间元：持有期间每天按贷款金额记 1 时元 × 倍数；
 * 前一天最低价跌破成本价，没补保证金（方案 B）每多跌 1% 多 1 倍，补了保证金（方案 A）按 1 倍记。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, Eraser, LineChart, Minus, Plus } from "lucide-react";
import { FullScreenSheet, fmtAmount } from "./EthClaimShared";

type Pt = { d: number; p: number };

const Y_SPAN = 0.2; // 纵轴：参考价上下各 20%
const DAY_STEP = 7;
const DAY_MIN = 7;
const DAY_MAX = 90;
const SAMPLE_PER_DAY = 8;
const hOf = (w: number) => Math.round(Math.min(330, Math.max(250, w * 0.68)));

const PRESETS: Array<{ label: string; pts: Array<[number, number]> }> = [
  { label: "横盘", pts: [[0, 1], [1, 1]] },
  { label: "慢涨", pts: [[0, 1], [1, 1.12]] },
  { label: "急跌回升", pts: [[0, 1], [0.3, 1], [0.42, 0.9], [0.55, 1.03], [1, 1.12]] },
  { label: "深跌破位", pts: [[0, 1], [0.2, 1], [0.45, 0.82], [0.7, 0.87], [1, 0.92]] },
  { label: "高位跳水", pts: [[0, 1], [0.5, 1.1], [0.62, 0.88], [1, 0.95]] },
];

/** 在折线点上取第 d 天（浮点）的价格。 */
function priceAt(pts: Pt[], d: number): number {
  if (pts.length === 0) return 1;
  if (d <= pts[0].d) return pts[0].p;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (d <= b.d) {
      const k = b.d === a.d ? 0 : (d - a.d) / (b.d - a.d);
      return a.p + (b.p - a.p) * k;
    }
  }
  return pts[pts.length - 1].p;
}

export function TimeSimulatorSheet({ open, onClose, entryPrice, entryPct, startDays, refLabel }: {
  open: boolean;
  onClose: () => void;
  /** 市场现价（U），作为纵轴参考和预设成本价 */
  entryPrice: number;
  /** 首付比例（%，如 10） */
  entryPct: number;
  /** 已持有天数：时间轴前段按横盘计算 */
  startDays?: number;
  refLabel?: string;
}) {
  if (!open) return null;
  return (
    <FullScreenSheet open onClose={onClose} title="时间元走势模拟">
      <SimulatorBody entryPrice={entryPrice} entryPct={entryPct} startDays={startDays} refLabel={refLabel} />
    </FullScreenSheet>
  );
}

function SimulatorBody({ entryPrice, entryPct, startDays, refLabel = "现价" }: { entryPrice: number; entryPct: number; startDays?: number; refLabel?: string }) {
  // 已持有较久时，时间轴上限随之放宽（至少再画 7 天，按 30 天取整）
  const dayMax = Math.max(DAY_MAX, Math.ceil(((startDays ?? 0) + 7) / 30) * 30);
  const [days, setDays] = useState(() => {
    const need = Math.ceil(((startDays ?? 0) + 7) / DAY_STEP) * DAY_STEP;
    return Math.min(dayMax, Math.max(DAY_MIN, need));
  });
  const [pts, setPts] = useState<Pt[]>([]);
  const [scheme, setScheme] = useState<"A" | "B">("B");
  const [dragging, setDragging] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ w: 320, h: 260 });

  const pad = useMemo(() => ({ l: 44, r: 12, t: 14, b: 26 }), []);
  const base = entryPrice > 0 ? entryPrice : 1; // 纵轴参考价
  const downPct = Math.min(90, Math.max(0, entryPct || 10));

  const cost = pts.length ? pts[0].p * base : 0; // 成本价 = 起点
  const startD = pts.length ? pts[0].d : 0;
  const drawnD = pts.length ? pts[pts.length - 1].d : 0;
  const loan = cost * (1 - downPct / 100);

  const toXY = useCallback((d: number, p: number) => {
    const { w, h } = sizeRef.current;
    const iw = w - pad.l - pad.r;
    const ih = h - pad.t - pad.b;
    const x = pad.l + (d / days) * iw;
    const y = pad.t + ((1 + Y_SPAN - p) / (2 * Y_SPAN)) * ih;
    return { x, y };
  }, [days, pad]);

  const toDP = useCallback((x: number, y: number) => {
    const { w, h } = sizeRef.current;
    const iw = w - pad.l - pad.r;
    const ih = h - pad.t - pad.b;
    const d = Math.min(days, Math.max(0, ((x - pad.l) / iw) * days));
    const p = Math.min(1 + Y_SPAN, Math.max(1 - Y_SPAN, 1 + Y_SPAN - ((y - pad.t) / ih) * 2 * Y_SPAN));
    return { d, p };
  }, [days, pad]);

  // 统计与时间元（实时）
  const calc = useMemo(() => {
    const rows: Array<{ day: number; low: number; high: number; mult: number; below: boolean }> = [];
    let total = 0;
    let belowDays = 0;
    let aboveDays = 0;
    let hi = 0;
    let lo = Infinity;
    let maxDd = 0;
    if (pts.length) {
      for (let day = 1; day <= days; day++) {
        const ws = Math.max(startD, day - 1);
        const we = Math.min(drawnD, day);
        if (we <= ws + 1e-9) continue; // 未持有该天
        let low = Infinity;
        let high = 0;
        for (let s = 0; s <= SAMPLE_PER_DAY; s++) {
          const p = priceAt(pts, ws + ((we - ws) * s) / SAMPLE_PER_DAY);
          low = Math.min(low, p);
          high = Math.max(high, p);
        }
        const below = low < 1 - 1e-9;
        const dd = Math.max(0, 1 - low);
        const mult = dd > 0 ? (scheme === "A" ? 1 : 1 + Math.max(1, Math.round(dd * 100))) : 1;
        if (below) belowDays++; else aboveDays++;
        maxDd = Math.max(maxDd, dd);
        hi = Math.max(hi, high);
        lo = Math.min(lo, low);
        total += loan * mult;
        rows.push({ day, low, high, mult, below });
      }
    }
    const held = Math.max(0, drawnD - startD);
    const endP = pts.length ? priceAt(pts, drawnD) : 0;
    const avgMult = loan > 0 && held > 0 ? total / (loan * held) : 0;
    return { rows, total, belowDays, aboveDays, hi, lo, maxDd, held, endP, avgMult };
  }, [pts, days, scheme, loan, startD, drawnD]);

  const draw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const { w, h } = sizeRef.current;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    const g = c.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const css = getComputedStyle(document.documentElement);
    const gold = css.getPropertyValue("--ec-gold").trim() || "#CBA471";
    const goldStrong = css.getPropertyValue("--ec-gold-strong").trim() || "#E6C28C";
    const muted = css.getPropertyValue("--ec-muted").trim() || "#98A2B3";
    const lineThin = css.getPropertyValue("--ec-line-thin").trim() || "rgba(203,164,113,0.13)";
    const surface2 = css.getPropertyValue("--ec-surface-2").trim() || "#1B2230";
    const border = css.getPropertyValue("--ec-border").trim() || "rgba(203,164,113,0.22)";
    const up = css.getPropertyValue("--ec-up").trim() || "#FF5C5C";
    const down = css.getPropertyValue("--ec-down").trim() || "#2FBF71";
    const font = "system-ui, -apple-system, 'PingFang SC', sans-serif";

    // 横线 + 价格刻度
    g.lineWidth = 1;
    g.strokeStyle = lineThin;
    g.font = `10px ${font}`;
    g.textAlign = "right";
    g.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
      const p = 1 + Y_SPAN - (i / 4) * 2 * Y_SPAN;
      const { y } = toXY(0, p);
      g.beginPath();
      g.moveTo(pad.l, y);
      g.lineTo(w - pad.r, y);
      g.stroke();
      g.fillStyle = muted;
      g.fillText((base * p).toFixed(base >= 100 ? 0 : 2), pad.l - 6, y);
    }
    // 竖线 + 天数刻度
    const step = days <= 14 ? 2 : days <= 30 ? 5 : days <= 60 ? 10 : days <= 120 ? 15 : 30;
    g.textAlign = "center";
    g.textBaseline = "top";
    for (let d = step; d <= days; d += step) {
      const { x } = toXY(d, 1);
      g.strokeStyle = lineThin;
      g.beginPath();
      g.moveTo(x, pad.t);
      g.lineTo(x, h - pad.b);
      g.stroke();
      g.fillStyle = muted;
      g.fillText(`D${d}`, x, h - pad.b + 6);
    }

    if (!pts.length) {
      g.fillStyle = muted;
      g.font = `12px ${font}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("点住画布开始画，落点价格就是成本价", w / 2, pad.t + 20);
      g.fillText("时间只能往前画，价格可高高低低", w / 2, pad.t + 40);
      return;
    }

    // 平均成本线（落点时出现）
    const costP = pts[0].p;
    const costY = toXY(0, costP).y;
    g.save();
    g.strokeStyle = "rgba(230,194,140,0.9)";
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(pad.l, costY);
    g.lineTo(w - pad.r, costY);
    g.stroke();
    g.restore();
    // 未画部分：淡虚线停在最后价格
    if (drawnD < days) {
      const a = toXY(drawnD, pts[pts.length - 1].p);
      const b = toXY(days, pts[pts.length - 1].p);
      g.strokeStyle = border;
      g.lineWidth = 1;
      g.setLineDash([3, 5]);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.setLineDash([]);
    }
    // 曲线与成本线之间的渐变阴影：成本线以上红色，以下绿色
    const areaPath = () => {
      g.beginPath();
      const f = toXY(pts[0].d, costP);
      g.moveTo(f.x, costY);
      pts.forEach(q => { const { x, y } = toXY(q.d, q.p); g.lineTo(x, y); });
      const l = toXY(drawnD, costP);
      g.lineTo(l.x, costY);
      g.closePath();
    };
    g.save();
    g.beginPath();
    g.rect(0, 0, w, costY);
    g.clip();
    const gradUp = g.createLinearGradient(0, costY, 0, pad.t);
    gradUp.addColorStop(0, "rgba(255,92,92,0.32)");
    gradUp.addColorStop(1, "rgba(255,92,92,0.02)");
    areaPath();
    g.fillStyle = gradUp;
    g.fill();
    g.restore();
    g.save();
    g.beginPath();
    g.rect(0, costY, w, h - costY);
    g.clip();
    const gradDown = g.createLinearGradient(0, costY, 0, h - pad.b);
    gradDown.addColorStop(0, "rgba(47,191,113,0.32)");
    gradDown.addColorStop(1, "rgba(47,191,113,0.02)");
    areaPath();
    g.fillStyle = gradDown;
    g.fill();
    g.restore();
    // 轨迹线：成本线以上红色，以下绿色（穿越成本线处精确断开）
    g.lineWidth = 2.6;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.shadowBlur = 7;
    const seg = (x1: number, p1: number, x2: number, p2: number) => {
      const a = toXY(x1, p1);
      const b = toXY(x2, p2);
      const mid = (p1 + p2) / 2;
      g.strokeStyle = mid > costP ? up : mid < costP ? down : goldStrong;
      g.shadowColor = mid > costP ? "rgba(255,92,92,0.45)" : "rgba(47,191,113,0.45)";
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    };
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if ((a.p - costP) * (b.p - costP) < 0 && b.d > a.d) {
        const k = (costP - a.p) / (b.p - a.p);
        const dm = a.d + (b.d - a.d) * k;
        seg(a.d, a.p, dm, costP);
        seg(dm, costP, b.d, b.p);
      } else {
        seg(a.d, a.p, b.d, b.p);
      }
    }
    g.shadowBlur = 0;
    // 成本线标签
    g.font = `600 10px ${font}`;
    g.fillStyle = gold;
    g.textAlign = "right";
    g.textBaseline = "bottom";
    g.fillText("平均成本", w - pad.r - 2, costY - 3);
    const first = toXY(pts[0].d, pts[0].p);
    const lastP = pts[pts.length - 1].p;
    const last = toXY(drawnD, lastP);
    // 起点：成本价
    g.fillStyle = gold;
    g.beginPath();
    g.arc(first.x, first.y, 4.5, 0, Math.PI * 2);
    g.fill();
    g.font = `10px ${font}`;
    g.textAlign = "left";
    g.textBaseline = "bottom";
    g.fillText("成本", first.x + 7, first.y - 5);
    // 终点
    g.fillStyle = lastP > pts[0].p ? up : lastP < pts[0].p ? down : goldStrong;
    g.beginPath();
    g.arc(last.x, last.y, 5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = surface2;
    g.lineWidth = 2;
    g.stroke();
    // 手指指示点
    if (dragging) {
      g.strokeStyle = "rgba(255,255,255,0.6)";
      g.lineWidth = 1;
      g.beginPath();
      g.arc(last.x, last.y, 10, 0, Math.PI * 2);
      g.stroke();
    }
    // 终点读数
    const label = `${fmtAmount(base * lastP, 2)} U`;
    g.font = `600 11px ${font}`;
    const tw = g.measureText(label).width + 12;
    let lx = last.x + 9;
    if (lx + tw > w - pad.r) lx = last.x - 9 - tw;
    const ly = Math.max(pad.t, Math.min(h - pad.b - 20, last.y - 30));
    g.fillStyle = "rgba(27,34,48,0.96)";
    g.strokeStyle = border;
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(lx, ly, tw, 19, 6);
    g.fill();
    g.stroke();
    g.fillStyle = goldStrong;
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText(label, lx + 6, ly + 9.5);
  }, [pts, days, base, pad, toXY, dragging]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      sizeRef.current = { w: el.clientWidth, h: hOf(el.clientWidth) };
      draw();
    });
    ro.observe(el);
    sizeRef.current = { w: el.clientWidth, h: hOf(el.clientWidth) };
    draw();
    return () => ro.disconnect();
  }, [draw]);

  useEffect(() => { draw(); }, [draw]);

  const localPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return toDP(e.clientX - rect.left, e.clientY - rect.top);
  };

  // 画线期间锁定外层滚动：拦截 touchmove，并固定滚动位置（兼容 iOS Safari）
  const lockRef = useRef<{ el: HTMLElement | null; top: number; prevTouch: string; prevOverflow: string; tm: (ev: TouchEvent) => void } | null>(null);
  const unlockScroll = useCallback(() => {
    const lk = lockRef.current;
    if (!lk) return;
    lk.el?.removeEventListener("touchmove", lk.tm);
    if (lk.el) {
      lk.el.style.overflowY = lk.prevOverflow;
      lk.el.style.touchAction = lk.prevTouch;
      lk.el.scrollTop = lk.top;
    }
    lockRef.current = null;
  }, []);
  const lockScroll = useCallback(() => {
    const c = canvasRef.current;
    const el = (c?.closest(".overflow-y-auto") as HTMLElement | null) ?? null;
    if (!el || lockRef.current) return;
    const top = el.scrollTop;
    const tm = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
      el.scrollTop = top;
    };
    lockRef.current = { el, top, prevTouch: el.style.touchAction, prevOverflow: el.style.overflowY, tm };
    el.style.overflowY = "hidden";
    el.style.touchAction = "none";
    el.scrollTop = top;
    el.addEventListener("touchmove", tm, { passive: false });
  }, []);
  useEffect(() => () => unlockScroll(), [unlockScroll]);

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    lockScroll();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { d, p } = localPos(e);
    if (!pts.length) {
      // 第一次落点 = 起点 = 成本价；已持仓的订单，前段按成本价横盘
      const s0 = startDays ?? 0;
      const pre: Pt[] = s0 > 0 ? [{ d: 0, p: 1 }, { d: s0, p: 1 }] : [];
      setPts([...pre, { d: Math.max(s0, d), p }]);
    } else {
      const last = pts[pts.length - 1];
      const nd = Math.max(last.d, d);
      if (nd - last.d < 1e-6) return; // 点在已画过的时间上，不处理
      setPts([...pts, { d: nd, p }]); // 续画：从上次终点接着往前
    }
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging) return;
    const { d, p } = localPos(e);
    setPts(prev => {
      const last = prev[prev.length - 1];
      if (d <= last.d + 1e-6) return prev; // 时间不能往回走
      return [...prev, { d, p }];
    });
  };
  const onUp = () => {
    setDragging(false);
    unlockScroll();
  };

  const adjustDays = (delta: number) => {
    setDays(prev => Math.min(dayMax, Math.max(DAY_MIN, prev + delta)));
  };
  const applyPreset = (p: Array<[number, number]>) => {
    const s0 = startDays ?? 0;
    const span = Math.max(1, days - s0);
    setPts([...(s0 > 0 ? [{ d: 0, p: 1 }] : []), ...p.map(([f, v]) => ({ d: s0 + f * span, p: v }))]);
  };

  const has = pts.length > 0;
  const num = { color: "var(--ec-gold-strong)", fontWeight: 600 } as const;
  const below = has && calc.lo < 1 - 1e-9;
  const pnl = has ? (calc.endP - pts[0].p) * base : 0;

  const Stat = ({ label, value, tone }: { label: string; value: string; tone?: string }) => (
    <div className="rounded-lg px-2.5 py-2" style={{ backgroundColor: "var(--ec-surface-2)" }}>
      <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>{label}</div>
      <div className="ec-num mt-0.5 text-[15px] font-bold leading-tight" style={{ color: tone ?? "var(--ec-text)" }}>{value}</div>
    </div>
  );

  return (
    <div className="space-y-3 pb-6">
      {/* 上方：统计 */}
      <section className="ec-panel-top px-4 pb-3.5 pt-3">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>累计产生时间元</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="ec-num text-[30px] font-bold leading-none" style={{ color: "var(--ec-gold-strong)" }}>{has ? fmtAmount(calc.total, 0) : "--"}</span>
              <span className="text-[13px] font-semibold" style={{ color: "var(--ec-gold)" }}>时元</span>
            </div>
          </div>
          <div className="text-right text-[11.5px] leading-snug" style={{ color: "var(--ec-muted)" }}>
            成本价 <b style={num}>{has ? `${fmtAmount(cost, 2)} U` : "--"}</b>
            <br />贷款 <b style={num}>{has ? `${fmtAmount(loan, 2)} U` : "--"}</b>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="持有时间" value={has ? `${fmtAmount(calc.held, 1)} 天` : "-- 天"} />
          <Stat label="最高价" value={has ? fmtAmount(base * calc.hi, 2) : "--"} tone="var(--ec-up)" />
          <Stat label="最低价" value={has ? fmtAmount(base * calc.lo, 2) : "--"} tone={below ? "var(--ec-down)" : "var(--ec-text)"} />
          <Stat label="成本价以上" value={has ? `${calc.aboveDays} 天` : "-- 天"} />
          <Stat label="成本价以下" value={has ? `${calc.belowDays} 天` : "-- 天"} tone={calc.belowDays ? "var(--ec-down)" : "var(--ec-text)"} />
          <Stat
            label="终点价格"
            value={has ? fmtAmount(base * calc.endP, 2) : "--"}
            tone={has ? (pnl > 0 ? "var(--ec-up)" : pnl < 0 ? "var(--ec-down)" : "var(--ec-text)") : "var(--ec-text)"}
          />
        </div>
        {has && scheme === "B" && calc.belowDays > 0 && (
          <div className="mt-2 text-[11.5px]" style={{ color: "var(--ec-muted)" }}>
            最大跌破 <b style={num}>{fmtAmount(calc.maxDd * 100, 1)}%</b>，未补保证金按倍数计，平均每天 <b style={num}>×{fmtAmount(calc.avgMult, 1)}</b>
          </div>
        )}
        {has && (
          <div className="mt-2 text-[11.5px]" style={{ color: "var(--ec-muted)" }}>
            浮动盈亏 <b className="ec-num" style={{ color: pnl > 0 ? "var(--ec-up)" : pnl < 0 ? "var(--ec-down)" : "var(--ec-text)" }}>{pnl >= 0 ? "+" : ""}{fmtAmount(pnl, 2)} U</b>
            （按 1 个计）
          </div>
        )}
      </section>

      {/* 下方：XY 走势图 */}
      <section className="ec-panel px-3 pb-3 pt-3">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[13px] font-bold" style={{ color: "var(--ec-gold)" }}>价格走势（纵轴 U）</span>
          <span className="text-[11px]" style={{ color: "var(--ec-muted)" }}>{refLabel} {fmtAmount(base, 2)} U</span>
        </div>
        <div ref={wrapRef} className="relative w-full">
          <canvas
            ref={canvasRef}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            className="block w-full rounded-lg select-none"
            style={{ touchAction: "none", overscrollBehavior: "contain", WebkitUserSelect: "none", backgroundColor: "var(--ec-surface-2)", cursor: dragging ? "grabbing" : "crosshair" }}
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PRESETS.map(pr => (
            <button
              key={pr.label}
              type="button"
              onClick={() => applyPreset(pr.pts)}
              className="rounded-md px-2.5 py-1 text-[12px] active:opacity-70"
              style={{ color: "var(--ec-text)", backgroundColor: "var(--ec-surface-3)", border: "1px solid var(--ec-border)" }}
            >
              {pr.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPts([])}
            className="ml-auto inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] active:opacity-70"
            style={{ color: "var(--ec-muted)", border: "1px solid var(--ec-border)" }}
          >
            <Eraser className="h-3.5 w-3.5" />清除
          </button>
        </div>
      </section>

      {/* 参数 */}
      <section className="ec-panel divide-y px-4" style={{ borderColor: "var(--ec-line-thin)" }}>
        <div className="flex items-center justify-between py-3">
          <span className="text-[13px]">时间轴长度</span>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="减少天数" onClick={() => adjustDays(-DAY_STEP)} className="rounded-md p-1.5 active:opacity-70" style={{ border: "1px solid var(--ec-border)" }}>
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="ec-num w-14 text-center text-[15px] font-bold">{days} 天</span>
            <button type="button" aria-label="增加天数" onClick={() => adjustDays(DAY_STEP)} className="rounded-md p-1.5 active:opacity-70" style={{ border: "1px solid var(--ec-border)" }}>
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between py-3">
          <div>
            <div className="text-[13px]">跌破成本价</div>
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>补了保证金按 1 倍；没补每多跌 1% 多 1 倍</div>
          </div>
          <div className="flex rounded-lg p-0.5" style={{ backgroundColor: "var(--ec-surface-2)" }}>
            {(["A", "B"] as const).map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setScheme(s)}
                className="rounded-md px-2.5 py-1 text-[12px] font-semibold"
                style={scheme === s ? { color: "#1a1a1a", background: "linear-gradient(180deg, var(--ec-gold-strong) 0%, var(--ec-gold) 100%)" } : { color: "var(--ec-muted)" }}
              >
                方案{s}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between py-3 text-[13px]">
          <span>首付比例</span>
          <span className="ec-num font-semibold">{fmtAmount(downPct, 0)}%</span>
        </div>
      </section>

      <p className="px-1 text-[11.5px] leading-relaxed" style={{ color: "var(--ec-muted)" }}>
        按 1 个币测算：从落点到手指所在的那天都算持有，每天按贷款金额记 1 时元 × 当天倍数（前一天最低价跌破成本价时）。实际以平台每日 00:00 结算为准。
      </p>
    </div>
  );
}

/** 小图标入口：点开时间元走势模拟。可传持仓成本价、首付比例与已持有天数。 */
export function TimeSimulatorEntry({ className, defaultPrice, defaultPct, startDays, refLabel }: {
  className?: string;
  defaultPrice?: number;
  defaultPct?: number;
  startDays?: number;
  refLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const needPrice = !(defaultPrice && defaultPrice > 0);
  const q = trpc.ethClaim.overview.useQuery(undefined, { enabled: enabled && needPrice, staleTime: 30_000, retry: 1 });
  const tickerQ = trpc.cryptoData.getEthPrice.useQuery(undefined, { enabled: enabled && needPrice, staleTime: 30_000, retry: 1 });
  const data = q.data as { price?: { price?: string | number | null }; config?: { tiers?: { standard?: { entryPct?: string | number }[] } } } | undefined;
  const overviewPrice = Number(data?.price?.price ?? 0);
  const price = defaultPrice && defaultPrice > 0 ? defaultPrice : overviewPrice > 0 ? overviewPrice : Number(tickerQ.data?.price ?? 0);
  const entryPct = defaultPct && defaultPct > 0 ? defaultPct : Number(data?.config?.tiers?.standard?.[0]?.entryPct ?? 10);
  const failed = needPrice && ((q.error && tickerQ.error) || (q.isFetched && tickerQ.isFetched && price <= 0));
  return (
    <>
      <button
        type="button"
        aria-label="时间元走势模拟"
        onClick={(e) => {
          e.stopPropagation();
          setEnabled(true);
          setOpen(true);
        }}
        className={className ?? "flex h-6 w-6 items-center justify-center rounded-full active:opacity-70"}
        style={{ color: "#6B7280", backgroundColor: "#F3F5FB", border: "1px solid #E0E8FF" }}
      >
        <LineChart className="h-3.5 w-3.5" />
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div className="eth-claim-theme" style={{ position: "fixed", inset: 0, zIndex: 2147483000, backgroundColor: "var(--ec-bg)", color: "var(--ec-text)" }}>
          {price > 0 ? (
            <TimeSimulatorSheet open onClose={() => setOpen(false)} entryPrice={price} entryPct={entryPct} startDays={startDays} refLabel={refLabel} />
          ) : (
            <div className="flex h-full flex-col" style={{ backgroundColor: "var(--ec-bg)" }}>
              <div className="flex h-12 flex-shrink-0 items-center justify-between px-4" style={{ borderBottom: "1px solid var(--ec-border)" }}>
                <button type="button" onClick={() => setOpen(false)} aria-label="返回" className="p-1" style={{ color: "var(--ec-text)" }}>
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <span className="text-base font-semibold">时间元走势模拟</span>
                <span className="w-7" />
              </div>
              <div className="flex flex-1 items-center justify-center text-[13px]" style={{ color: "var(--ec-muted)" }}>
                {failed ? "行情暂不可用，请稍后重试" : "行情加载中"}
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
