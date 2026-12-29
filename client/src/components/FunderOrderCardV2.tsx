import { finitePositive, getUsdtCnyRateFromPrices, formatFxEstimate } from '@shared/usdt-cny-display';
import { funderNoteScope, resolveSavedFunderNote, selectFunderNotesForScope } from "@/lib/funder-note-scope";
import { createFunderDisplayFormatter, getFunderUnknownEstimateText, selectFunderHistoricalDisplay, readFunderHistoricalNumber, readFunderHistoricalOptionQuote, hasValidFunderHistoricalGreeks, getFunderRegisteredPaidDisplay, getFunderRegisteredCommissionDisplay, getFunderRegisteredCurrencyUnit } from '@shared/funder-settled-display';
import { readLedgerTagHoldingValue } from '@/lib/ledgerTagHoldingValue';
import type { Ledger37OrderReferenceScope } from '@shared/ledger37-order-reference';
import type { FunderOnchainProofDraft } from '@shared/funder-onchain-proof';
// FunderOrderCardV2 —— OKX 深色风格订单卡片（资产感优先，服务费弱化）
// 仅用于对比展示，不影响原有 FunderOrderCard
import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { calcExpiryPnL } from '../../../shared/blackScholes';
import { useOptionGreeks } from "@/hooks/useOptionGreeks";
import { ChevronDown, ChevronUp, Copy } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { formatFunderAnnualRate } from "@/lib/funderAnnualRate";
import { FunderOnchainProofView } from "@/components/FunderOnchainProof";
import { resolveFunderInterestEndDate } from "@shared/funder-interest-period";
import { RightMarginDetail } from "./RightMarginDetail";
import { RightInterestDetail } from "./RightInterestDetail";
import { OrderCardImageDownload } from "./OrderCardImageDownload";
import { SelfFundedOptionPnlDisclosure } from "./SelfFundedOptionPnlDisclosure";
import { FinancedOptionPnlDisclosure } from "./FinancedOptionPnlDisclosure";
import {
  COIN_COLORS,
  CoinType,
  fmtDate,
  formatSettledTimestamp,
  formatCoinQtyFunder,
  formatOptionPremium,
  useAccruedInterestFunder,
  FunderNoteRow,
  parseNotes,
  formatNoteTime,
  copyFunderNoteText,
  NoteAvatar,
  FunderOrderCard,
  formatFunderCollateralGap,
  getFunderCollateralRiskFormulaForDisplay,
  getFunderOrderAssetQuantityLabel,
  formatFunderCollateralPopupAmount,
  formatFunderCollateralPopupQuantity,
  FunderCollateralAssetTypeBadge,
  findFunderCollateralPopupSourceOrder,
  FunderSharedHoldingSectionHeading,
  FunderSharedCollateralCalculationNotes,
  FunderSharedCollateralSectionHeading,
  OwnerCollaborationInfoButton,
} from "./FunderOrderCard";

function isPrincipalLentOutForDisplay(order: any): boolean {
  const rawPrincipalLentOut = order?.principal_lent_out === 1 || order?.principal_lent_out === true;
  if (!rawPrincipalLentOut) return false;
  try {
    const rawConfig = order?.display_config;
    const displayConfig = rawConfig ? (typeof rawConfig === 'string' ? JSON.parse(rawConfig) : rawConfig) : {};
    const isSelfFunded = displayConfig?.assetFundingType === 'self'
      || displayConfig?.selfFundedAsset === true
      || displayConfig?.selfFundedAsset === 'true';
    return !isSelfFunded;
  } catch {
    return rawPrincipalLentOut;
  }
}

/** 用户端卡片的结清状态标识：与订单模式同等比例，居中但保持半透明。 */
function SettledCardStamp({ settledAt }: { settledAt?: string | Date | null }) {
  const settledTime = formatSettledTimestamp(settledAt);
  return (
    <div
      aria-label={settledTime ? `已结清，结清时间 ${settledTime}` : '已结清'}
      style={{ position: 'absolute', inset: 0, zIndex: 12, pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <div style={{ border: '3px solid rgba(220,38,38,0.35)', color: 'rgba(220,38,38,0.35)', borderRadius: '8px', padding: '8px 24px', fontSize: '28px', fontWeight: 800, letterSpacing: '6px', lineHeight: '1.4', whiteSpace: 'nowrap', transform: 'rotate(-15deg)', textAlign: 'center' }}>
        <div>已结清</div>
        {settledTime && <div style={{ marginTop: '2px', fontSize: '9px', fontWeight: 700, letterSpacing: '0.6px', lineHeight: 1.25 }}>结清 {settledTime}</div>}
      </div>
    </div>
  );
}

/**
 * 卡片模式专用的资金属性标识。它采用低对比度材质色与细小色点区分属性，
 * 避免把订单模式的白底高饱和标签直接放入金属、金色或紫色卡片中。
 */
function CardFundingAttributeBadge({
  type,
  surface,
}: {
  type: 'self' | 'financing' | 'lent';
  surface: 'silver' | 'gold' | 'purple' | 'green';
}) {
  const label = type === 'self' ? '自' : type === 'lent' ? '借' : '融';
  const styles: Record<typeof surface, React.CSSProperties> = {
    silver: {
      color: type === 'self' ? 'rgba(13, 99, 78, 0.92)' : 'rgba(35, 71, 108, 0.92)',
      background: 'rgba(255,255,255,0.15)',
      border: '1px solid rgba(65, 80, 96, 0.25)',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.52), 0 1px 0 rgba(42,54,68,0.08)',
    },
    gold: {
      color: type === 'self' ? 'rgba(23, 82, 65, 0.95)' : 'rgba(77, 54, 12, 0.94)',
      background: 'rgba(255, 235, 153, 0.14)',
      border: '1px solid rgba(87, 58, 4, 0.28)',
      boxShadow: 'inset 0 1px 0 rgba(255,245,181,0.48), 0 1px 0 rgba(91,60,0,0.11)',
    },
    purple: {
      color: type === 'self' ? 'rgba(225, 255, 244, 0.98)' : 'rgba(242, 235, 255, 0.98)',
      background: 'rgba(255,255,255,0.10)',
      border: '1px solid rgba(255,255,255,0.26)',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.19), 0 1px 0 rgba(42,14,101,0.16)',
    },
    green: {
      color: type === 'self' ? 'rgba(233, 255, 246, 0.98)' : 'rgba(240, 255, 248, 0.98)',
      background: 'rgba(255,255,255,0.09)',
      border: '1px solid rgba(227,255,242,0.30)',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 1px 0 rgba(3,68,49,0.16)',
    },
  };
  const dotColor = type === 'self'
    ? (surface === 'purple' || surface === 'green' ? 'rgba(150, 255, 214, 0.92)' : '#2D8C70')
    : type === 'lent'
      ? (surface === 'purple' || surface === 'green' ? 'rgba(255, 220, 150, 0.96)' : '#D97706')
    : (surface === 'purple' || surface === 'green' ? 'rgba(231, 210, 255, 0.96)' : '#697A92');

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-[1px] text-[10px] font-semibold leading-[14px] whitespace-nowrap"
      style={{ ...styles[surface], letterSpacing: '0.01em' }}
    >
      <span aria-hidden="true" className="h-1 w-1 shrink-0 rounded-full" style={{ backgroundColor: dotColor, boxShadow: `0 0 0 1px ${surface === 'purple' || surface === 'green' ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.10)'}` }} />
      {label}
    </span>
  );
}

// ===== P&L 曲线图组件（复用自 OptionAnalysisPage）=====
function OptionPnlCanvas({
  data,
  strikePrice,
  currentPrice,
}: {
  data: { price: number; pnl: number }[];
  strikePrice: number;
  currentPrice?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dragPrice, setDragPrice] = React.useState<number | null>(null);
  const isDraggingRef = useRef(false);
  const priceRangeRef = useRef<{ minP: number; maxP: number; W: number; padL: number; padR: number } | null>(null);
  const displayPrice = dragPrice ?? currentPrice;

  const xToPrice = useCallback((clientX: number) => {
    const range = priceRangeRef.current;
    const canvas = canvasRef.current;
    if (!range || !canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const { minP, maxP, W, padL, padR } = range;
    const logMin = Math.log(Math.max(minP, 1));
    const logMax = Math.log(Math.max(maxP, 1));
    const ratio = (x - padL) / (W - padL - padR);
    const p = Math.exp(logMin + ratio * (logMax - logMin));
    return Math.max(minP, Math.min(maxP, p));
  }, []);

  const toggleDragMode = useCallback(() => {
    if (isDraggingRef.current || dragPrice !== null) {
      isDraggingRef.current = false;
      setDragPrice(null);
    } else {
      isDraggingRef.current = true;
      if (currentPrice != null) setDragPrice(currentPrice);
    }
  }, [dragPrice, currentPrice]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length < 2) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    const pad = { top: 24, right: 10, bottom: 28, left: 8 };
    const prices = data.map(d => d.price);
    const pnls = data.map(d => d.pnl);
    const minP = Math.min(...prices), maxP = Math.max(...prices);
    const rawMinV = Math.min(...pnls, 0);
    const rawMaxV = Math.max(...pnls, 0);
    // Y 轴：固定上限 50k，分五档，亏损区下方留白 35%
    const maxLossAbs = Math.abs(rawMinV) || 1000;
    const bottomMargin = Math.max(maxLossAbs * 0.35, 500);
    const minV = rawMinV - bottomMargin;
    const maxV = 52000; // 固定上限，稍大于 50k 让标签不被截断
    const vRange = maxV - minV || 1;
    const logMinP = Math.log(Math.max(minP, 1));
    const logMaxP = Math.log(Math.max(maxP, 1));
    const logPRange = logMaxP - logMinP || 1;
    const toX = (p: number) => pad.left + ((Math.log(Math.max(p, 1)) - logMinP) / logPRange) * (W - pad.left - pad.right);
    const toY = (v: number) => pad.top + ((maxV - v) / vRange) * (H - pad.top - pad.bottom);
    const zeroY = toY(0);
    priceRangeRef.current = { minP, maxP, W, padL: pad.left, padR: pad.right };

    // 背景：半透明深色覆盖，继承卡片紫色渐变背景
    ctx.fillStyle = 'rgba(30, 10, 60, 0.55)';
    ctx.fillRect(0, 0, W, H);

    // 网格线
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 3; i++) {
      const y = pad.top + (i / 3) * (H - pad.top - pad.bottom);
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(W - pad.right, y); ctx.stroke();
    }

    // 行权价处 P&L 插値
    const strikeInterp = (() => {
      for (let i = 1; i < data.length; i++) {
        const a = data[i - 1], b = data[i];
        if (a.price <= strikePrice && b.price >= strikePrice) {
          const t = (strikePrice - a.price) / (b.price - a.price);
          return a.pnl + t * (b.pnl - a.pnl);
        }
      }
      return data.find(d => d.price <= strikePrice)?.pnl ?? 0;
    })();
    const sX = toX(strikePrice);
    const sY = toY(strikeInterp);

    // 盈利区（红色）
    const profitGrad = ctx.createLinearGradient(0, pad.top, 0, zeroY);
    profitGrad.addColorStop(0, 'rgba(246,70,93,0.42)');
    profitGrad.addColorStop(1, 'rgba(246,70,93,0.05)');
    ctx.fillStyle = profitGrad;
    ctx.beginPath();
    ctx.moveTo(pad.left, zeroY);
    data.forEach(d => ctx.lineTo(toX(d.price), toY(d.pnl)));
    ctx.lineTo(W - pad.right, zeroY);
    ctx.closePath();
    ctx.fill();

    // 亏损区（绿色）
    const lossGrad = ctx.createLinearGradient(0, zeroY, 0, H - pad.bottom);
    lossGrad.addColorStop(0, 'rgba(14,203,129,0.05)');
    lossGrad.addColorStop(1, 'rgba(14,203,129,0.42)');
    ctx.fillStyle = lossGrad;
    ctx.beginPath();
    ctx.moveTo(pad.left, zeroY);
    data.filter(d => d.price <= strikePrice).forEach(d => ctx.lineTo(toX(d.price), toY(d.pnl)));
    ctx.lineTo(sX, sY);
    ctx.lineTo(sX, zeroY);
    ctx.closePath();
    ctx.fill();

    // 过渡区（灰色）
    const grayGrad = ctx.createLinearGradient(0, zeroY, 0, H - pad.bottom);
    grayGrad.addColorStop(0, 'rgba(160,160,160,0.05)');
    grayGrad.addColorStop(1, 'rgba(160,160,160,0.35)');
    ctx.fillStyle = grayGrad;
    ctx.beginPath();
    ctx.moveTo(sX, zeroY);
    ctx.lineTo(sX, sY);
    const negAfter = data.filter(d => d.price >= strikePrice && d.pnl < 0);
    negAfter.forEach(d => ctx.lineTo(toX(d.price), toY(d.pnl)));
    const beIdx = data.findIndex((d, i) => i > 0 && data[i-1].pnl < 0 && d.pnl >= 0);
    if (beIdx > 0) {
      const prev = data[beIdx - 1], curr = data[beIdx];
      const ratio = Math.abs(prev.pnl) / (Math.abs(prev.pnl) + Math.abs(curr.pnl));
      ctx.lineTo(toX(prev.price + ratio * (curr.price - prev.price)), zeroY);
    } else if (negAfter.length > 0) {
      ctx.lineTo(toX(negAfter[negAfter.length - 1].price), zeroY);
    }
    ctx.closePath();
    ctx.fill();

    // 零轴线
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(pad.left, zeroY);
    ctx.lineTo(W - pad.right, zeroY);
    ctx.stroke();

    // Y 轴：固定 10k 步长，与期权分析总览一致
    ctx.font = 'bold 10px Inter, -apple-system, sans-serif';
    const yStep = 10000;
    const yTickStart = Math.ceil(minV / yStep) * yStep;
    let lastYBottom = Infinity;
    for (let v = yTickStart; v <= maxV; v += yStep) {
      const rawY = toY(v);
      if (rawY < pad.top + 4 || rawY > H - pad.bottom - 4) continue;
      // 每个刻度画分割线
      if (v !== 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 0.5;
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(pad.left, rawY);
        ctx.lineTo(W - pad.right, rawY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // 负値（亏损区）不显示数字标签
      if (v < 0) continue;
      // 避免标签与上一个重叠
      if (rawY > lastYBottom - 12) continue;
      const absV = Math.abs(v);
      const label = v === 0 ? '0'
        : absV >= 1000 ? `+${Math.round(v / 1000)}k`
        : `+${Math.round(v)}`;
      ctx.fillStyle = v > 0 ? 'rgba(246,70,93,0.9)' : 'rgba(255,255,255,0.6)';
      ctx.textAlign = 'left';
      ctx.fillText(label, pad.left + 2, v === 0 ? rawY - 4 : rawY + 3.5);
      lastYBottom = rawY;
    }

    // P&L 曲线（分段着色）
    ctx.lineWidth = 2;
    for (let i = 0; i < data.length - 1; i++) {
      const a = data[i], b = data[i + 1];
      if (a.pnl < 0 && b.pnl >= 0) {
        const ratio = Math.abs(a.pnl) / (Math.abs(a.pnl) + Math.abs(b.pnl));
        const cx = toX(a.price + ratio * (b.price - a.price));
        const segColorA = a.price > strikePrice ? 'rgba(160,160,160,0.85)' : '#0ECB81';
        ctx.strokeStyle = segColorA; ctx.beginPath(); ctx.moveTo(toX(a.price), toY(a.pnl)); ctx.lineTo(cx, zeroY); ctx.stroke();
        ctx.strokeStyle = '#F6465D'; ctx.beginPath(); ctx.moveTo(cx, zeroY); ctx.lineTo(toX(b.price), toY(b.pnl)); ctx.stroke();
        continue;
      }
      let segColor: string;
      if (a.pnl >= 0) segColor = '#F6465D';
      else if (a.price > strikePrice) segColor = 'rgba(160,160,160,0.85)';
      else segColor = '#0ECB81';
      ctx.strokeStyle = segColor;
      ctx.beginPath();
      ctx.moveTo(toX(a.price), toY(a.pnl));
      ctx.lineTo(toX(b.price), toY(b.pnl));
      ctx.stroke();
    }

    // BE 点
    ctx.font = 'bold 10px Inter, -apple-system, sans-serif';
    for (let i = 1; i < data.length; i++) {
      const prev = data[i - 1], curr = data[i];
      if ((prev.pnl < 0 && curr.pnl >= 0) || (prev.pnl >= 0 && curr.pnl < 0)) {
        const ratio = Math.abs(prev.pnl) / (Math.abs(prev.pnl) + Math.abs(curr.pnl));
        const bePrice = prev.price + ratio * (curr.price - prev.price);
        const bx = toX(bePrice);
        ctx.fillStyle = '#F0B90B';
        ctx.beginPath();
        ctx.arc(bx, zeroY, 3, 0, Math.PI * 2);
        ctx.fill();
        const label = `${Math.round(bePrice)}U`;
        const tw = ctx.measureText(label).width;
        const lx = Math.min(bx + 5, W - pad.right - tw - 4);
        const ly = Math.min(zeroY + 14, H - pad.bottom - 2);
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(lx - 2, ly - 10, tw + 6, 13);
        ctx.fillStyle = '#F0B90B';
        ctx.textAlign = 'left';
        ctx.fillText(label, lx, ly);
      }
    }

    // X 轴刻度（动态生成）
    // X 轴：固定稀疏刻度，与期权分析总览一致
    ctx.font = '9px Inter, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(132,142,156,0.8)';
    ctx.textAlign = 'center';
    const xTicks = [1400, 1600, 1800, 2000, 2500, 3000, 3500];
    let lastXRight = -Infinity;
    for (const p of xTicks) {
      if (p < minP || p > maxP) continue;
      const x = toX(p);
      if (x < pad.left + 10 || x > W - pad.right - 10) continue;
      const tw = ctx.measureText(String(p)).width;
      if (x - tw / 2 < lastXRight + 4) continue; // 避免重叠
      ctx.fillText(String(p), x, H - pad.bottom + 10);
      lastXRight = x + tw / 2;
    }

    // 行权价竖线
    if (strikePrice >= minP && strikePrice <= maxP) {
      const kx = toX(strikePrice);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 0.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(kx, pad.top);
      ctx.lineTo(kx, H - pad.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '9px Inter, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const klabel = `K${Math.round(strikePrice)}`;
      const ktw = ctx.measureText(klabel).width;
      const klx = Math.min(kx - ktw / 2, W - pad.right - ktw - 2);
      ctx.fillRect(klx - 2, pad.top + 2, ktw + 6, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.textAlign = 'left';
      ctx.fillText(klabel, klx, pad.top + 12);
    }

    // 黄色竖线（实时价格）
    if (displayPrice != null && displayPrice >= minP && displayPrice <= maxP) {
      const cx = toX(displayPrice);
      ctx.strokeStyle = '#F0B90B';
      ctx.lineWidth = 0.8;
      ctx.setLineDash([]);
      const gap = 3;
      if (zeroY - gap > pad.top) {
        ctx.beginPath(); ctx.moveTo(cx, pad.top); ctx.lineTo(cx, zeroY - gap); ctx.stroke();
      }
      if (zeroY + gap < H - pad.bottom) {
        ctx.beginPath(); ctx.moveTo(cx, zeroY + gap); ctx.lineTo(cx, H - pad.bottom); ctx.stroke();
      }
      ctx.font = 'bold 9px Inter, -apple-system, sans-serif';
      const clabel = `${Math.round(displayPrice)}U`;
      const ctw = ctx.measureText(clabel).width;
      const clx = Math.min(cx - ctw / 2, W - pad.right - ctw - 2);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(clx - 2, H - pad.bottom - 14, ctw + 6, 12);
      ctx.fillStyle = '#F0B90B';
      ctx.textAlign = 'left';
      ctx.fillText(clabel, clx, H - pad.bottom - 4);

      if (dragPrice !== null) {
        let pnlAtDrag = 0;
        for (let i = 1; i < data.length; i++) {
          if (data[i - 1].price <= displayPrice && data[i].price >= displayPrice) {
            const t = (displayPrice - data[i - 1].price) / (data[i].price - data[i - 1].price);
            pnlAtDrag = data[i - 1].pnl + t * (data[i].pnl - data[i - 1].pnl);
            break;
          }
        }
        const pnlLabel = pnlAtDrag >= 0 ? `+${Math.round(pnlAtDrag)}U` : `${Math.round(pnlAtDrag)}U`;
        const pnlColor = pnlAtDrag >= 0 ? '#F6465D' : '#0ECB81';
        ctx.font = 'bold 10px Inter, -apple-system, sans-serif';
        const ptw = ctx.measureText(pnlLabel).width;
        const plx = Math.max(pad.left + 2, Math.min(cx - ptw / 2, W - pad.right - ptw - 4));
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(plx - 3, pad.top + 4, ptw + 8, 15);
        ctx.fillStyle = pnlColor;
        ctx.textAlign = 'left';
        ctx.fillText(pnlLabel, plx, pad.top + 15);
      }
    }
  }, [data, strikePrice, displayPrice]);

  const isDragMode = dragPrice !== null;
  return (
    <div style={{ position: 'relative', width: '100%', height: 260 }}>
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: 260, display: 'block', touchAction: isDragMode ? 'none' : 'auto' }}
        onTouchMove={isDragMode ? (e) => { e.preventDefault(); const p = xToPrice(e.touches[0].clientX); if (p !== null) setDragPrice(p); } : undefined}
        onTouchEnd={isDragMode ? () => { isDraggingRef.current = false; } : undefined}
        onMouseMove={isDragMode ? (e) => { const p = xToPrice(e.clientX); if (p !== null) setDragPrice(p); } : undefined}
        onMouseUp={isDragMode ? () => { isDraggingRef.current = false; } : undefined}
        onMouseLeave={isDragMode ? () => { isDraggingRef.current = false; } : undefined}
      />
      <button
        onClick={toggleDragMode}
        style={{
          position: 'absolute', bottom: 28, right: 6, width: 28, height: 28,
          borderRadius: '50%',
          border: isDragMode ? '1.5px solid #F6C90E' : '1.5px solid rgba(255,255,255,0.25)',
          background: isDragMode ? 'rgba(246,201,14,0.18)' : 'rgba(0,0,0,0.45)',
          color: isDragMode ? '#F6C90E' : 'rgba(255,255,255,0.5)',
          fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', zIndex: 10, lineHeight: 1, padding: 0,
        }}
      >⇔</button>
    </div>
  );
}

// OKX 风格颜色系统
const OKX_BG = "#0B0E11";
const OKX_CARD = "#161A1E";
const OKX_CARD2 = "#1C2128";       // 次要行背景
const OKX_BORDER = "rgba(255,255,255,0.08)";
const OKX_TEXT_PRI = "#EAECEF";    // 主文字
const OKX_TEXT_SEC = "rgba(255,255,255,0.40)"; // 次要文字
const OKX_TEXT_DIM = "rgba(255,255,255,0.18)"; // 极弱文字（服务费）
const OKX_YELLOW = "#F0B90B";      // 金黄主色
const OKX_GREEN = "#F6465D";       // 涨 = 红（中国习惯）
const OKX_RED = "#0ECB81";         // 跌 = 绿（中国习惯）
const FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', Arial, 'PingFang SC', sans-serif";

// 结清显示只认历史快照；缺失历史FX/报价保持未知，绝不能用当前行情补齐。
function getFunderCardDisplayInputs(order: any, prices: Record<string, number>, rate: unknown) {
  const { frozen, snapshot } = selectFunderHistoricalDisplay(order);
  const frozenPrices: Record<string, number> = { USDT: 1, CNY: 1 };
  for (const [coin, price] of Object.entries(snapshot?.priceBySymbol ?? {})) {
    const numericPrice = finitePositive(price);
    if (numericPrice !== null) frozenPrices[coin.toUpperCase()] = numericPrice;
  }
  const primaryPrice = finitePositive(snapshot?.primaryPriceUsdt);
  if (primaryPrice !== null) frozenPrices[String(order?.coin || '').toUpperCase()] = primaryPrice;
  return { frozen, snapshot, livePrices: frozen ? frozenPrices : { ...prices, USDT: 1 },
    cnyRate: finitePositive(frozen ? snapshot?.usdtCnyRate : rate) ?? Number.NaN };
}

function getFunderFrozenExternalTag(inputs: ReturnType<typeof getFunderCardDisplayInputs>, tag: string) {
  return inputs.snapshot?.external37?.tags?.[tag] ?? null;
}

// 读取利率字符串，当利率为0时从 display_config.rate_negative 判断符号
function getDisplayMode(order: any, key: string, fallback = 'U'): string {
  try {
    const raw = order?.display_config;
    const parsed = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
    return typeof parsed?.[key] === 'string' ? parsed[key] : fallback;
  } catch {
    return fallback;
  }
}

function getBooleanDisplayFlag(order: any, key: string, fallback = false): boolean {
  try {
    const raw = order?.display_config;
    const parsed = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
    return typeof parsed?.[key] === 'boolean' ? parsed[key] : fallback;
  } catch {
    return fallback;
  }
}

function getExactFinancingDisplayAmount(order: any, amountCurrency: string, calculatedAmount: number): number {
  try {
    const raw = order?.display_config;
    const parsed = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
    const savedAmount = Number(parsed?.financingInputAmount);
    const savedCurrencyRaw = String(parsed?.financingInputCurrency || '').toUpperCase();
    const savedCurrency = savedCurrencyRaw === 'U' ? 'USDT' : savedCurrencyRaw === 'RMB' ? 'CNY' : savedCurrencyRaw;
    if (savedAmount > 0 && savedCurrency === amountCurrency) return savedAmount;
  } catch {}
  // 老订单可能尚未保存融资输入快照；买入价格和币数均为订单固定值，优先于按实时汇率反算。
  const nativeStockAmount = Number(order?.amount);
  if (order?.asset_type === 'stock' && Number.isFinite(nativeStockAmount) && nativeStockAmount > 0) return nativeStockAmount;
  const linkedAmount = Number(order?.buy_price || 0) * Number(order?.buy_quantity || 0);
  if (linkedAmount > 0) return linkedAmount;
  const interestBase = Number(order?.interest_base || 0);
  const interestCurrencyRaw = String(order?.interest_base_currency || '').toUpperCase();
  const interestCurrency = interestCurrencyRaw === 'U' ? 'USDT' : interestCurrencyRaw === 'RMB' ? 'CNY' : interestCurrencyRaw;
  if (interestBase > 0 && interestCurrency === amountCurrency) return interestBase;
  return calculatedAmount;
}

function normalizeFunderCurrency(value: unknown): 'CNY' | 'USDT' {
  const currency = String(value || '').trim().toUpperCase();
  return ['CNY', 'RMB', '人民币'].includes(currency) ? 'CNY' : 'USDT';
}

type PeriodInterestTotalPeriod = 'week' | 'month' | 'quarter' | 'halfYear' | 'year';

// 周期总息只做展示预测：以订单约定的年化利率、计息基数和计息币种换算，
// 不参与待结、已结、担保缺口或任何订单金额的计算。
function getPeriodInterestTotal(
  config: Record<string, unknown> | null | undefined,
  interestBase: unknown,
  annualRate: unknown,
  baseCurrency: 'CNY' | 'USDT',
  rateCurrency: 'CNY' | 'USDT',
  cnyRate: number,
): { label: string; value: number } | null {
  if (config?.periodInterestTotal !== true) return null;

  const period = ['week', 'month', 'quarter', 'halfYear', 'year'].includes(String(config?.periodInterestTotalPeriod))
    ? String(config?.periodInterestTotalPeriod) as PeriodInterestTotalPeriod
    : 'month';
  const definition: Record<PeriodInterestTotalPeriod, { label: string; fractionOfYear: number }> = {
    week: { label: '一周总息', fractionOfYear: 7 / 365 },
    month: { label: '整月总息', fractionOfYear: 1 / 12 },
    quarter: { label: '整季总息', fractionOfYear: 1 / 4 },
    halfYear: { label: '半年总息', fractionOfYear: 1 / 2 },
    year: { label: '整年总息', fractionOfYear: 1 },
  };
  const base = Number(interestBase);
  const rate = Number(annualRate);
  if (!(base > 0) || !Number.isFinite(rate)) return null;

  const rawValue = base * (rate / 100) * definition[period].fractionOfYear;
  const safeCnyRate = finitePositive(cnyRate) ?? Number.NaN;
  const value = baseCurrency === rateCurrency
    ? rawValue
    : baseCurrency === 'CNY'
      ? rawValue / safeCnyRate
      : rawValue * safeCnyRate;
  return { label: definition[period].label, value };
}

// 实时行情中的 CNY=1 是“1 元”，不是“1 U”。融资订单内部风控统一以 U 计，
// 因而数字币标的为 CNY 时必须先把数量折算为 U，再与买入价值相减。
function getSpotCurrentValueUsdt(
  coin: unknown,
  quantity: number,
  livePrice: number | null,
  cnyRate: number,
  isStockOrder = false,
): number | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  const normalizedCoin = String(coin || '').trim().toUpperCase();
  if (!isStockOrder && ['CNY', 'RMB', '人民币', '元'].includes(normalizedCoin)) {
    return cnyRate > 0 ? quantity / cnyRate : null;
  }
  return livePrice !== null && Number.isFinite(livePrice) && livePrice > 0 ? livePrice * quantity : null;
}

function getRateStr(order: any): string {
  const r = String(order.interest_rate_annual ?? '');
  if (r.startsWith('-')) return r;
  // 利率为0或空时，检查 display_config.rate_negative
  const rNum = parseFloat(r);
  if (rNum === 0 || r === '' || r === '0') {
    try {
      const dc = order.display_config;
      const parsed = dc ? (typeof dc === 'string' ? JSON.parse(dc) : dc) : null;
      if (parsed?.rate_negative === true) return '-0';
    } catch {}
  }
  return r;
}

interface FunderOrderCardV2Props {
  order: any;
  livePrices: Record<string, number>;
  priceDirection?: Record<string, "up" | "down" | "same">;
  cnyRate?: number;
  membersData?: any[];
  ledgerId?: number;
  currentUser?: { id: number; name?: string; username?: string; avatar?: string };
  /** 管理员订单列表始终显示下载按钮；普通用户仍受逐单权限控制 */
  isAdmin?: boolean;
  /** 共享担保弹窗点击订单号时，用于打开订单模式详情 */
  allOrders?: any[];
  /** 订单模式已算出的最终缺口；卡片模式共享弹窗直接复用，不重算。 */
  sharedGapMap?: Record<number, number>;
  /** 卡片已确认的最终担保缺口（统一为 U），供同一拥有者的共享担保弹窗直接复用。 */
  onExposureGapChange?: (orderId: number, gap: number) => void;
  onchainProofDraft?: FunderOnchainProofDraft | null;
}

// `Number(null) === 0` 会把尚未到齐的订单缺口错误伪装成 +0.00 U。
// 第⑤项需要严格区分真实零值和未加载值，未确认前只显示“加载中”。
function readConfirmedExposureGap(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '' || typeof value === 'boolean') return null;
  const gap = Number(value);
  return Number.isFinite(gap) ? gap : null;
}

// 同一融资订单允许多位拥有者分别冻结钱包资产。展示与担保计算只信任冻结台账，
// 因此先剔除个人快照中的钱包条目，再合并订单返回的全体拥有者冻结明细，避免重复计入。
function mergeOrderWalletCollateralAssets(order: any, assets: Array<{ coin: string; qty: string; note?: string; source?: string }>) {
  const contributors = Array.isArray(order?.wallet_collateral_contributors) ? order.wallet_collateral_contributors : [];
  if (contributors.length === 0) return assets;
  const manualAssets = assets.filter((asset: any) => asset?.source !== 'wallet' && !String(asset?.note || '').startsWith('钱包担保冻结'));
  const walletAssets = contributors.flatMap((contributor: any) => (Array.isArray(contributor?.assets) ? contributor.assets : []).flatMap((asset: any) => {
    const coin = String(asset?.coin || '').trim().toUpperCase();
    const qty = String(asset?.qty ?? '').trim();
    return coin && Number(qty) > 0 ? [{ coin, qty, source: 'wallet', note: `钱包担保冻结 · ${String(contributor?.name || '拥有者')}` }] : [];
  }));
  return [...manualAssets, ...walletAssets];
}

export function FunderOrderCardV2({
  order,
  livePrices: sourceLivePrices,
  priceDirection = {},
  cnyRate: sourceCnyRate,
}: FunderOrderCardV2Props) {
  const displayInputs = getFunderCardDisplayInputs(order, sourceLivePrices, sourceCnyRate);
  const { livePrices, cnyRate } = displayInputs;
  const unknownEstimateText = getFunderUnknownEstimateText(displayInputs.frozen, cnyRate);
  const formatFxEstimate = createFunderDisplayFormatter(displayInputs.frozen, cnyRate);
  const [feeExpanded, setFeeExpanded] = useState(false);

  const coin = (order.coin || "ETH") as CoinType;
  const coinColor = COIN_COLORS[coin] || "#F0B90B";
  const qty = parseFloat(order.buy_quantity || "0");
  const buyPrice = parseFloat(order.buy_price || "0");
  const liveP = livePrices[coin] ?? null;

  // 当前市值 & 浮盈
  const currentValue = liveP !== null && qty > 0 ? liveP * qty : null;
  const buyValue = qty > 0 && buyPrice > 0 ? qty * buyPrice : parseFloat(order.amount || "0");
  const _isShort = (order as any).trade_direction === 'short';
  // 做空时取反：跌了是盈，涨了是亏
  const floatPnl = currentValue !== null && buyValue > 0
    ? (_isShort ? buyValue - currentValue : currentValue - buyValue)
    : null;
  const floatPct = floatPnl !== null && buyValue > 0 ? (floatPnl / buyValue) * 100 : null;
  const pnlColor = floatPnl === null ? OKX_TEXT_SEC : floatPnl >= 0 ? OKX_GREEN : OKX_RED;

  // 当前价涨跌
  const dir = priceDirection?.[coin] ?? "same";
  const priceDiff = liveP !== null && buyPrice > 0 ? liveP - buyPrice : null;
  const priceColor = priceDiff === null ? OKX_TEXT_PRI : priceDiff >= 0 ? OKX_GREEN : OKX_RED;

  // 利息计算
  const rateStr = getRateStr(order);
  const rateAbs = formatFunderAnnualRate(rateStr);
  // 已结订单按保存的结息截止日冻结；旧单回退实际结清时点，避免继续计算到今天。
  const interestEndAt = resolveFunderInterestEndDate(order);
  const hasInterestEnd = order.status === "active" || !!interestEndAt;
  const accrued = useAccruedInterestFunder(
    hasInterestEnd ? order.interest_base : null,
    hasInterestEnd ? order.interest_rate_annual : null,
    hasInterestEnd ? order.interest_start_date : null,
    interestEndAt
  );
  const baseCur = normalizeFunderCurrency(order.interest_base_currency);
  const rateCur = normalizeFunderCurrency(order.interest_rate_currency);
  const interestUnit = rateCur === "CNY" ? "元" : "U";
  const baseUnit = baseCur === "CNY" ? "元" : "U";
  const convertAccrued = (val: number): number => {
    if (baseCur === rateCur) return val;
    if (baseCur === "USDT" && rateCur === "CNY") return val * cnyRate;
    if (baseCur === "CNY" && rateCur === "USDT") return val / cnyRate;
    return val;
  };
  const displayAccrued = convertAccrued(accrued);

  // 持有时长
  const holdDurationLabel = (() => {
    if (!order.buy_date) return "--";
    const endTs = order.settled_at ? new Date(order.settled_at).getTime() : Date.now();
    const elapsed = endTs - new Date(order.buy_date + "T00:00:00+08:00").getTime();
    if (elapsed <= 0) return "0小时";
    const totalHours = Math.floor(elapsed / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return days > 0 ? `${days}天 ${hours}小时` : `${hours}小时`;
  })();

  // 担保物
  let collateralAssets: { coin: string; qty: string }[] = [];
  try {
    const rawCA = order.collateral_assets;
    if (rawCA) {
      const parsed = typeof rawCA === "string" ? JSON.parse(rawCA) : rawCA;
      if (Array.isArray(parsed)) collateralAssets = parsed;
    }
  } catch {}
  collateralAssets = mergeOrderWalletCollateralAssets(order, collateralAssets);

  const fmt = (v: number | null, digits = 2) =>
    v == null ? "--" : !Number.isFinite(v) ? unknownEstimateText : v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        background: OKX_CARD,
        border: `1px solid rgba(192,192,192,0.12)`,
        boxShadow: "0 2px 16px rgba(0,0,0,0.4)",
        fontFamily: FONT,
      }}
    >
      {/* ── 行1：标签行 ── */}
      <div className="flex items-center gap-1.5 px-3 pt-2.5 pb-2 flex-wrap">
        {/* 币种标签 */}
        <span
          className="text-xs font-bold px-2 py-0.5 rounded"
          style={{ backgroundColor: "rgba(255,255,255,0.10)", color: OKX_TEXT_PRI }}
        >
          {coin}
        </span>
        {/* 数字币标签 */}
        <span
          className="text-xs px-1.5 py-0.5 rounded"
          style={{ backgroundColor: "rgba(255,255,255,0.05)", color: OKX_TEXT_SEC }}
        >
          数字币
        </span>
        {/* 持有时长 */}
        <span className="text-[10px]" style={{ color: OKX_TEXT_SEC }}>
          {holdDurationLabel}
        </span>
        {/* 订单号 */}
        {order.order_no && (
          <span
            className="ml-auto text-[10px] font-mono"
            style={{ color: "rgba(255,255,255,0.25)", letterSpacing: "0.05em" }}
          >
            {order.order_no}
          </span>
        )}
      </div>

      {displayInputs.frozen && finitePositive(cnyRate) === null && <p className="px-4 py-2 text-xs text-amber-700">未保存结算汇率；原币金额和数量保留，历史换汇估值未知。</p>}
      {/* ── 行2：主数据行（4列）—— 持有量 / 买入价 / 当前价 / 浮盈 ── */}
      <div
        className="grid grid-cols-4 gap-0 px-3 py-3"
        style={{ borderTop: `1px solid ${OKX_BORDER}` }}
      >
        {/* 持有数量 */}
        <div>
          <div className="text-[10px] mb-1" style={{ color: OKX_TEXT_SEC }}>
            {isPrincipalLentOutForDisplay(order) ? `借出本金 (${coin})` : '持有数量'}
          </div>
          <div className="flex items-baseline gap-1" style={{ lineHeight: 1 }}>
            <span
              style={{
                fontSize: "1.15rem",
                fontWeight: 800,
                color: OKX_TEXT_PRI,
                fontVariantNumeric: "tabular-nums",
                letterSpacing: "-0.02em",
              }}
            >
              {formatCoinQtyFunder(qty, coin)}
            </span>
            <span style={{ fontSize: "0.65rem", color: OKX_TEXT_SEC, fontWeight: 600 }}>{coin}</span>
          </div>
        </div>

        {/* 买入价 */}
        <div className="text-center">
          <div className="text-[10px] mb-1" style={{ color: OKX_TEXT_SEC }}>买入价</div>
          <div className="flex items-baseline justify-center gap-1" style={{ lineHeight: 1 }}>
            <span
              style={{
                fontSize: "0.9rem",
                fontWeight: 700,
                color: OKX_TEXT_PRI,
                fontVariantNumeric: "tabular-nums",
                letterSpacing: "-0.01em",
              }}
            >
              {buyPrice > 0 ? fmt(buyPrice, 0) : "--"}
            </span>
            <span style={{ fontSize: "0.6rem", color: OKX_TEXT_SEC }}>U</span>
          </div>
        </div>

        {/* 当前价 */}
        <div className="text-center">
          <div className="text-[10px] mb-1" style={{ color: OKX_TEXT_SEC }}>当前价</div>
          <div className="flex items-baseline justify-center gap-1" style={{ lineHeight: 1 }}>
            <span
              style={{
                fontSize: "0.9rem",
                fontWeight: 700,
                color: OKX_TEXT_PRI,
                fontVariantNumeric: "tabular-nums",
                letterSpacing: "-0.01em",
              }}
            >
              {liveP != null ? fmt(liveP, 0) : "--"}
            </span>
            <span style={{ fontSize: "0.6rem", color: OKX_TEXT_SEC }}>U</span>
          </div>
          {priceDiff !== null && (
            <div
              className="text-[9px] mt-0.5"
              style={{ color: priceColor, fontVariantNumeric: "tabular-nums", fontWeight: 600 }}
            >
              {dir === "up" ? "▲" : dir === "down" ? "▼" : ""}
              {priceDiff >= 0 ? "+" : ""}{fmt(priceDiff, 0)}
            </div>
          )}
        </div>

        {/* 浮动盈亏 */}
        <div className="text-right">
          <div className="text-[10px] mb-1" style={{ color: OKX_TEXT_SEC }}>浮动盈亏</div>
          {(order as any).order_fill_status === 'pending' ? (
            <div className="flex items-baseline justify-end" style={{ lineHeight: 1 }}>
              <span style={{ fontSize: "0.85rem", fontWeight: 800, color: '#F97316', letterSpacing: "-0.01em" }}>挂单中</span>
            </div>
          ) : (
            <>
              <div className="flex items-baseline justify-end gap-1" style={{ lineHeight: 1 }}>
                <span
                  style={{
                    fontSize: "0.9rem",
                    fontWeight: 800,
                    color: pnlColor,
                    fontVariantNumeric: "tabular-nums",
                    letterSpacing: "-0.02em",
                  }}
                >
                  {floatPnl != null
                    ? `${floatPnl >= 0 ? "+" : ""}${fmt(floatPnl, 0)}`
                    : "--"}
                </span>
                {floatPnl != null && <span style={{ fontSize: "0.6rem", color: OKX_TEXT_SEC }}>U</span>}
              </div>
              {floatPct != null && (
                <div
                  className="text-[9px] mt-0.5"
                  style={{ color: pnlColor, fontVariantNumeric: "tabular-nums" }}
                >
                  {floatPct >= 0 ? "+" : ""}{floatPct.toFixed(2)}%
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── 行3：次要数据行（3列）—— 当前市值 / 开仓日期 / 担保物 ── */}
      <div
        className="grid grid-cols-3 gap-0 px-3 py-2"
        style={{ borderTop: `1px solid ${OKX_BORDER}`, background: "rgba(0,0,0,0.18)" }}
      >
        <div>
          <div className="text-[10px] mb-0.5" style={{ color: OKX_TEXT_SEC }}>当前市值</div>
          <div
            className="text-sm"
            style={{ color: OKX_TEXT_PRI, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em" }}
          >
            {currentValue != null ? fmt(currentValue, 0) : "--"}
            <span style={{ fontSize: "0.6rem", color: OKX_TEXT_SEC, marginLeft: 2 }}>U</span>
          </div>
        </div>
        <div className="text-center">
          <div className="text-[10px] mb-0.5" style={{ color: OKX_TEXT_SEC }}>开仓日期</div>
          <div
            className="text-sm"
            style={{ color: OKX_TEXT_PRI, fontVariantNumeric: "tabular-nums" }}
          >
            {order.buy_date ? fmtDate(order.buy_date) : "--"}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] mb-0.5" style={{ color: OKX_TEXT_SEC }}>担保资产</div>
          <div className="text-sm" style={{ color: (order as any).collateral_share_mode === 'self' ? '#A80000' : OKX_TEXT_PRI }}>
            {(order as any).collateral_share_mode === 'self'
              ? '共享担保'
              : collateralAssets.length > 0
                ? <>{collateralAssets.map((c, i) => <div key={i}>{c.qty} {c.coin}</div>)}</>
                : "--"}
          </div>
        </div>
      </div>

      {/* ── 行4：服务费（极弱化，可折叠）── */}
      <button
        className="w-full flex items-center justify-between px-3 py-2"
        style={{ borderTop: `1px solid ${OKX_BORDER}` }}
        onClick={() => setFeeExpanded((v) => !v)}
      >
        <div className="flex items-center gap-2">
          <span className="text-[10px]" style={{ color: OKX_TEXT_DIM }}>
            服务费
          </span>
          {rateAbs && (
            <span
              className="text-[9px] px-1 py-0.5 rounded"
              style={{ background: "rgba(255,255,255,0.04)", color: OKX_TEXT_DIM }}
            >
              年化 {rateAbs}%
            </span>
          )}
          <span
            className="text-[10px] tabular-nums"
            style={{ color: OKX_TEXT_DIM, fontVariantNumeric: "tabular-nums" }}
          >
            待付 {fmt(displayAccrued, 2)} {interestUnit}
          </span>
        </div>
        {feeExpanded
          ? <ChevronUp className="w-3 h-3" style={{ color: OKX_TEXT_DIM }} />
          : <ChevronDown className="w-3 h-3" style={{ color: OKX_TEXT_DIM }} />}
      </button>

      {/* 服务费详情（展开） */}
      {feeExpanded && (
        <div
          className="px-3 pb-3 space-y-1.5 text-[10px]"
          style={{ background: "rgba(0,0,0,0.12)" }}
        >
          <div className="flex justify-between">
            <span style={{ color: OKX_TEXT_DIM }}>计息基数</span>
            <span style={{ color: OKX_TEXT_DIM }}>
              {order.interest_base
                ? parseFloat(order.interest_base).toLocaleString(undefined, { maximumFractionDigits: 2 })
                : "--"} {baseUnit}
            </span>
          </div>
          {order.interest_start_date && (
            <div className="flex justify-between">
              <span style={{ color: OKX_TEXT_DIM }}>计息日期</span>
              <span style={{ color: OKX_TEXT_DIM }}>{fmtDate(order.interest_start_date)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span style={{ color: OKX_TEXT_DIM }}>付息方式</span>
            <span style={{ color: OKX_TEXT_DIM }}>
              {({'monthly_pre':'月付先付','monthly_post':'月付后付','semi_pre':'半年付先付','semi_post':'半年付后付','annual_pre':'年付先付','annual_post':'年付后付','end_post':'结束后付','monthly_prepaid':'月付先付','monthly_postpaid':'月付后付','quarterly':'季付','maturity':'到期付','profit_post':'盈利后付','profit_pre':'盈利先付'} as any)[order.interest_payment_type] || order.interest_payment_type || '--'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 浅色版（白天模式）─────────────────────────────────────────────────────────
const LT_CARD = "#FFFFFF";
const LT_CARD2 = "#F8FAFC";
const LT_BORDER = "rgba(0,0,0,0.07)";
const LT_TEXT_PRI = "#0F1923";    // 主文字
const LT_TEXT_SEC = "rgba(0,0,0,0.40)"; // 次要文字
const LT_TEXT_DIM = "rgba(0,0,0,0.18)"; // 极弱文字（服务费）
const LT_GREEN = "#F6465D";  // 涨 = 红
const LT_RED = "#0ECB81";    // 跌 = 绿

export function FunderOrderCardV2Light({
  order,
  livePrices: sourceLivePrices,
  priceDirection = {},
  cnyRate: sourceCnyRate,
}: FunderOrderCardV2Props) {
  const displayInputs = getFunderCardDisplayInputs(order, sourceLivePrices, sourceCnyRate);
  const { livePrices, cnyRate } = displayInputs;
  const unknownEstimateText = getFunderUnknownEstimateText(displayInputs.frozen, cnyRate);
  const formatFxEstimate = createFunderDisplayFormatter(displayInputs.frozen, cnyRate);
  const [feeExpanded, setFeeExpanded] = useState(false);

  const coin = (order.coin || "ETH") as CoinType;
  const qty = parseFloat(order.buy_quantity || "0");
  const buyPrice = parseFloat(order.buy_price || "0");
  const liveP = livePrices[coin] ?? null;

  const currentValue = liveP !== null && qty > 0 ? liveP * qty : null;
  const buyValue = qty > 0 && buyPrice > 0 ? qty * buyPrice : parseFloat(order.amount || "0");
  const _isShortLt = (order as any).trade_direction === 'short';
  const floatPnl = currentValue !== null && buyValue > 0
    ? (_isShortLt ? buyValue - currentValue : currentValue - buyValue)
    : null;
  const floatPct = floatPnl !== null && buyValue > 0 ? (floatPnl / buyValue) * 100 : null;
  const pnlColor = floatPnl === null ? LT_TEXT_SEC : floatPnl >= 0 ? LT_GREEN : LT_RED;

  const dir = priceDirection?.[coin] ?? "same";
  const priceDiff = liveP !== null && buyPrice > 0 ? liveP - buyPrice : null;
  const priceColor = priceDiff === null ? LT_TEXT_PRI : priceDiff >= 0 ? LT_GREEN : LT_RED;

  const rateStr = getRateStr(order);
  const rateAbs = formatFunderAnnualRate(rateStr);
  // 已结订单按保存的结息截止日冻结；旧单回退实际结清时点，避免继续计算到今天。
  const interestEndAt = resolveFunderInterestEndDate(order);
  const hasInterestEnd = order.status === "active" || !!interestEndAt;
  const accrued = useAccruedInterestFunder(
    hasInterestEnd ? order.interest_base : null,
    hasInterestEnd ? order.interest_rate_annual : null,
    hasInterestEnd ? order.interest_start_date : null,
    interestEndAt
  );
  const baseCur = normalizeFunderCurrency(order.interest_base_currency);
  const rateCur = normalizeFunderCurrency(order.interest_rate_currency);
  const interestUnit = rateCur === "CNY" ? "元" : "U";
  const baseUnit = baseCur === "CNY" ? "元" : "U";
  const convertAccrued = (val: number): number => {
    if (baseCur === rateCur) return val;
    if (baseCur === "USDT" && rateCur === "CNY") return val * cnyRate;
    if (baseCur === "CNY" && rateCur === "USDT") return val / cnyRate;
    return val;
  };
  const displayAccrued = convertAccrued(accrued);

  const holdDurationLabel = (() => {
    if (!order.buy_date) return "--";
    const endTs = order.settled_at ? new Date(order.settled_at).getTime() : Date.now();
    const elapsed = endTs - new Date(order.buy_date + "T00:00:00+08:00").getTime();
    if (elapsed <= 0) return "0小时";
    const totalHours = Math.floor(elapsed / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return days > 0 ? `${days}天 ${hours}小时` : `${hours}小时`;
  })();

  let collateralAssets: { coin: string; qty: string }[] = [];
  try {
    const rawCA = order.collateral_assets;
    if (rawCA) {
      const parsed = typeof rawCA === "string" ? JSON.parse(rawCA) : rawCA;
      if (Array.isArray(parsed)) collateralAssets = parsed;
    }
  } catch {}
  collateralAssets = mergeOrderWalletCollateralAssets(order, collateralAssets);

  const fmt = (v: number | null, digits = 2) =>
    v == null ? "--" : !Number.isFinite(v) ? unknownEstimateText : v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        background: LT_CARD,
        border: `1px solid rgba(0,0,0,0.10)`,
        boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
        fontFamily: FONT,
      }}
    >
      {/* 行1：标签行 */}
      <div className="flex items-center gap-1.5 px-3 pt-2.5 pb-2 flex-wrap">
        <span className="text-xs font-bold px-2 py-0.5 rounded" style={{ backgroundColor: "rgba(0,0,0,0.07)", color: LT_TEXT_PRI }}>
          {coin}
        </span>
        <span className="text-xs px-1.5 py-0.5 rounded" style={{ backgroundColor: "rgba(0,0,0,0.04)", color: LT_TEXT_SEC }}>
          数字币
        </span>

        <span className="text-[10px]" style={{ color: LT_TEXT_SEC }}>{holdDurationLabel}</span>
        {order.order_no && (
          <span className="ml-auto text-[10px] font-mono" style={{ color: LT_TEXT_DIM, letterSpacing: "0.05em" }}>
            {order.order_no}
          </span>
        )}
      </div>

      {displayInputs.frozen && finitePositive(cnyRate) === null && <p className="px-4 py-2 text-xs text-amber-700">未保存结算汇率；原币金额和数量保留，历史换汇估值未知。</p>}
      {/* 行2：主数据行（4列） */}
      <div className="grid grid-cols-4 gap-0 px-3 py-3" style={{ borderTop: `1px solid ${LT_BORDER}` }}>
        <div>
          <div className="text-[10px] mb-1" style={{ color: LT_TEXT_SEC }}>
            {isPrincipalLentOutForDisplay(order) ? `借出本金 (${coin})` : '持有数量'}
          </div>
          <div className="flex items-baseline gap-1" style={{ lineHeight: 1 }}>
            <span style={{ fontSize: "1.15rem", fontWeight: 800, color: LT_TEXT_PRI, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
              {fmt(qty, 2)}
            </span>
            <span style={{ fontSize: "0.65rem", color: LT_TEXT_SEC, fontWeight: 600 }}>{coin}</span>
          </div>
        </div>
        <div className="text-center">
          <div className="text-[10px] mb-1" style={{ color: LT_TEXT_SEC }}>买入价</div>
          <div className="flex items-baseline justify-center gap-1" style={{ lineHeight: 1 }}>
            <span style={{ fontSize: "0.9rem", fontWeight: 700, color: LT_TEXT_PRI, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em" }}>
              {buyPrice > 0 ? fmt(buyPrice, 0) : "--"}
            </span>
            <span style={{ fontSize: "0.6rem", color: LT_TEXT_SEC }}>U</span>
          </div>
        </div>
        <div className="text-center">
          <div className="text-[10px] mb-1" style={{ color: LT_TEXT_SEC }}>当前价</div>
          <div className="flex items-baseline justify-center gap-1" style={{ lineHeight: 1 }}>
            <span style={{ fontSize: "0.9rem", fontWeight: 700, color: LT_TEXT_PRI, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em" }}>
              {liveP != null ? fmt(liveP, 0) : "--"}
            </span>
            <span style={{ fontSize: "0.6rem", color: LT_TEXT_SEC }}>U</span>
          </div>
          {priceDiff !== null && (
            <div className="text-[9px] mt-0.5" style={{ color: priceColor, fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
              {dir === "up" ? "▲" : dir === "down" ? "▼" : ""}{priceDiff >= 0 ? "+" : ""}{fmt(priceDiff, 0)}
            </div>
          )}
        </div>
        <div className="text-right">
          <div className="text-[10px] mb-1" style={{ color: LT_TEXT_SEC }}>浮动盈亏</div>
          {(order as any).order_fill_status === 'pending' ? (
            <div className="flex items-baseline justify-end" style={{ lineHeight: 1 }}>
              <span style={{ fontSize: "0.85rem", fontWeight: 800, color: '#F97316', letterSpacing: "-0.01em" }}>挂单中</span>
            </div>
          ) : (
            <>
              <div className="flex items-baseline justify-end gap-1" style={{ lineHeight: 1 }}>
                <span style={{ fontSize: "0.9rem", fontWeight: 800, color: pnlColor, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
                  {floatPnl != null ? `${floatPnl >= 0 ? "+" : ""}${fmt(floatPnl, 0)}` : "--"}
                </span>
                {floatPnl != null && <span style={{ fontSize: "0.6rem", color: LT_TEXT_SEC }}>U</span>}
              </div>
              {floatPct != null && (
                <div className="text-[9px] mt-0.5" style={{ color: pnlColor, fontVariantNumeric: "tabular-nums" }}>
                  {floatPct >= 0 ? "+" : ""}{floatPct.toFixed(2)}%
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* 行3：次要数据行（3列） */}
      <div className="grid grid-cols-3 gap-0 px-3 py-2" style={{ borderTop: `1px solid ${LT_BORDER}`, background: "rgba(0,0,0,0.02)" }}>
        <div>
          <div className="text-[10px] mb-0.5" style={{ color: LT_TEXT_SEC }}>当前市值</div>
          <div className="text-sm" style={{ color: LT_TEXT_PRI, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em" }}>
            {currentValue != null ? fmt(currentValue, 0) : "--"}
            <span style={{ fontSize: "0.6rem", color: LT_TEXT_SEC, marginLeft: 2 }}>U</span>
          </div>
        </div>
        <div className="text-center">
          <div className="text-[10px] mb-0.5" style={{ color: LT_TEXT_SEC }}>开仓日期</div>
          <div className="text-sm" style={{ color: LT_TEXT_PRI }}>
            {order.buy_date ? fmtDate(order.buy_date) : "--"}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] mb-0.5" style={{ color: LT_TEXT_SEC }}>担保资产</div>
          <div className="text-sm" style={{ color: (order as any).collateral_share_mode === 'self' ? '#A80000' : LT_TEXT_PRI }}>
            {(order as any).collateral_share_mode === 'self'
              ? '共享担保'
              : collateralAssets.length > 0 ? <>{collateralAssets.map((c, i) => <div key={i}>{c.qty} {c.coin}</div>)}</> : "--"}
          </div>
        </div>
      </div>

      {/* 行4：服务费（极弱化，可折叠） */}
      <button
        className="w-full flex items-center justify-between px-3 py-2"
        style={{ borderTop: `1px solid ${LT_BORDER}` }}
        onClick={() => setFeeExpanded((v) => !v)}
      >
        <div className="flex items-center gap-2">
          <span className="text-[10px]" style={{ color: LT_TEXT_DIM }}>服务费</span>
          {rateAbs && (
            <span className="text-[9px] px-1 py-0.5 rounded" style={{ background: "rgba(0,0,0,0.04)", color: LT_TEXT_DIM }}>
              年化 {rateAbs}%
            </span>
          )}
          <span className="text-[10px] tabular-nums" style={{ color: LT_TEXT_DIM, fontVariantNumeric: "tabular-nums" }}>
            待付 {fmt(displayAccrued, 2)} {interestUnit}
          </span>
        </div>
        {feeExpanded
          ? <ChevronUp className="w-3 h-3" style={{ color: LT_TEXT_DIM }} />
          : <ChevronDown className="w-3 h-3" style={{ color: LT_TEXT_DIM }} />}
      </button>

      {feeExpanded && (
        <div className="px-3 pb-3 space-y-1.5 text-[10px]" style={{ background: "rgba(0,0,0,0.02)" }}>
          <div className="flex justify-between">
            <span style={{ color: LT_TEXT_DIM }}>计息基数</span>
            <span style={{ color: LT_TEXT_DIM }}>
              {order.interest_base ? parseFloat(order.interest_base).toLocaleString(undefined, { maximumFractionDigits: 2 }) : "--"} {baseUnit}
            </span>
          </div>
          {order.interest_start_date && (
            <div className="flex justify-between">
              <span style={{ color: LT_TEXT_DIM }}>计息日期</span>
              <span style={{ color: LT_TEXT_DIM }}>{fmtDate(order.interest_start_date)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span style={{ color: LT_TEXT_DIM }}>付息方式</span>
            <span style={{ color: LT_TEXT_DIM }}>
              {({'monthly_pre':'月付先付','monthly_post':'月付后付','semi_pre':'半年付先付','semi_post':'半年付后付','annual_pre':'年付先付','annual_post':'年付后付','end_post':'结束后付','monthly_prepaid':'月付先付','monthly_postpaid':'月付后付','quarterly':'季付','maturity':'到期付','profit_post':'盈利后付','profit_pre':'盈利先付'} as any)[order.interest_payment_type] || order.interest_payment_type || '--'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 银色拉丝版（名牌金属风格）────────────────────────────────────────────────
// 銀色磨砂底色：左上亮、右下暗，模拟左上方光源
const SL_BG = [
  // 层1：强烈斜向高光（左上角极亮，右下角极暗）
  'linear-gradient(135deg, rgba(255,255,255,0.80) 0%, rgba(255,255,255,0.30) 25%, rgba(255,255,255,0.0) 50%, rgba(0,0,0,0.0) 65%, rgba(0,0,0,0.20) 100%)',
  // 层2：水平光影分层（左亮右暗，增加纵深感）
  'linear-gradient(90deg, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0.05) 40%, rgba(0,0,0,0.0) 60%, rgba(0,0,0,0.12) 100%)',
  // 层3：垂直光影（中间微亮，上下稍暗，模拟弧面金属）
  'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(255,255,255,0.18) 35%, rgba(255,255,255,0.22) 50%, rgba(255,255,255,0.10) 70%, rgba(0,0,0,0.08) 100%)',
  // 层4：冷銀底色（更饱和的銀色）
  'linear-gradient(160deg, #d8dadf 0%, #b8bcc4 20%, #cdd0d6 45%, #b0b4bc 65%, #c8cbd2 80%, #d2d5da 100%)',
].join(', ');
const SL_EXPORT_BG = '#C5C8CE';
const SL_BORDER = '1.5px solid rgba(200,205,210,0.9)';
const SL_SHADOW = [
  '0 6px 20px rgba(0,0,0,0.30)',          // 外部阴影
  '0 1px 3px rgba(0,0,0,0.20)',            // 近处阴影
  'inset 0 1.5px 0 rgba(255,255,255,0.90)', // 顶部亮边（模拟金属上边反光）
  'inset 0 -1.5px 0 rgba(100,105,115,0.50)', // 底部暗边（增加厚度感）
  'inset 1.5px 0 rgba(255,255,255,0.30)',   // 左侧亮边
  'inset -1.5px 0 rgba(0,0,0,0.10)',        // 右侧暗边
].join(', ');
const SL_RIVET_BG = 'radial-gradient(circle at 35% 35%, #ffffff 0%, #d8dadd 35%, #a0a4aa 65%, #707478 100%)';
// 期权紫色磨砂主题
const OPT_BG = [
  'linear-gradient(135deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.18) 22%, rgba(255,255,255,0.0) 45%, rgba(0,0,0,0.0) 60%, rgba(0,0,0,0.22) 100%)',
  'linear-gradient(90deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.05) 38%, rgba(0,0,0,0.0) 58%, rgba(0,0,0,0.14) 100%)',
  'linear-gradient(180deg, rgba(0,0,0,0.08) 0%, rgba(255,255,255,0.16) 35%, rgba(255,255,255,0.22) 50%, rgba(255,255,255,0.08) 70%, rgba(0,0,0,0.10) 100%)',
  'linear-gradient(160deg, #5b21b6 0%, #7c3aed 18%, #8b5cf6 40%, #6d28d9 62%, #7c3aed 80%, #5b21b6 100%)',
].join(', ');
const OPT_EXPORT_BG = '#7C3AED';
const OPT_BORDER = '1.5px solid rgba(109,40,217,0.90)';
const OPT_SHADOW = [
  '0 6px 20px rgba(91,33,182,0.35)',
  '0 1px 3px rgba(0,0,0,0.25)',
  'inset 0 1.5px 0 rgba(216,180,254,0.88)',
  'inset 0 -1.5px 0 rgba(46,16,101,0.62)',
  'inset 1.5px 0 rgba(167,139,250,0.28)',
  'inset -1.5px 0 rgba(0,0,0,0.16)',
].join(', ');
const OPT_RIVET_BG = 'radial-gradient(circle at 35% 35%, #ede9fe 0%, #a78bfa 35%, #6d28d9 65%, #3b0764 100%)';
// 期权紫色卡片专属白色文字常量（深紫背景上使用）
const OPT_TEXT_PRI = 'rgba(255,255,255,0.95)';    // 主文字：亮白
const OPT_TEXT_SEC = 'rgba(255,255,255,0.65)';    // 次要文字：半透明白
const OPT_TEXT_DIM = 'rgba(255,255,255,0.45)';    // 弱化文字：更透明白
const OPT_TEXT_SHADOW = '0 1px 2.5px rgba(0,0,0,0.60), 0 -0.5px 1px rgba(255,255,255,0.22)'; // 黑白反射渐变光泽字
const OPT_TEXT_SHADOW_LG = '0 1px 3px rgba(0,0,0,0.65), 0 -0.5px 1.5px rgba(255,255,255,0.25)'; // 大字加强版
const OPT_DIVIDER = 'rgba(255,255,255,0.15)';     // 分隔线：白色半透明
const SL_TEXT_PRI = '#1A1A1A';
const SL_NUM_FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', Arial, 'PingFang SC', sans-serif";
// G柔光凹刻（强度减半）：下方白色柔光 + 上方深影
const SL_TEXT_SHADOW = '0 1px 1.5px rgba(255,255,255,0.48), 0 -0.5px 1px rgba(0,0,0,0.18)';
// 大字加强版
const SL_TEXT_SHADOW_LG = '0 1px 2px rgba(255,255,255,0.48), 0 -0.5px 1.5px rgba(0,0,0,0.20)';
// 凹刻同款（年化利率区域用）
const SL_TEXT_ENGRAVE = '0 1px 1.5px rgba(255,255,255,0.48), 0 -0.5px 1px rgba(0,0,0,0.18)';
// 凹刻大字加强版
const SL_TEXT_ENGRAVE_LG = '0 1px 2px rgba(255,255,255,0.48), 0 -0.5px 1.5px rgba(0,0,0,0.20)';
const SL_TEXT_SEC = 'rgba(0,0,0,0.45)';
const SL_TEXT_DIM = 'rgba(0,0,0,0.38)';  // 弱化但在銀色背景上可见
const SL_GOLD = SL_TEXT_PRI;     // 去掉金色，改用主文字色
const SL_DIVIDER = 'rgba(0,0,0,0.08)';
const SL_GREEN = '#A80000';      // 涨 = 深红（中国习惯）
const SL_RED = '#16A34A';        // 跌 = 绿色
const LN_EARN = '#C00000';       // 收益型卡片应收利息颜色（深红）
// 参与者绿色磨砂主题
const GRN_BG = [
  'linear-gradient(135deg, rgba(255,255,255,0.50) 0%, rgba(255,255,255,0.15) 22%, rgba(255,255,255,0.0) 45%, rgba(0,0,0,0.0) 60%, rgba(0,0,0,0.20) 100%)',
  'linear-gradient(90deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.05) 38%, rgba(0,0,0,0.0) 58%, rgba(0,0,0,0.12) 100%)',
  'linear-gradient(180deg, rgba(0,0,0,0.06) 0%, rgba(255,255,255,0.14) 35%, rgba(255,255,255,0.20) 50%, rgba(255,255,255,0.06) 70%, rgba(0,0,0,0.08) 100%)',
  'linear-gradient(160deg, #064e3b 0%, #065f46 18%, #047857 40%, #059669 62%, #047857 80%, #064e3b 100%)',
].join(', ');
const GRN_EXPORT_BG = '#047857';
const GOLD_EXPORT_BG = '#C89E32';
const GRN_BORDER = '1.5px solid rgba(4,120,87,0.90)';
const GRN_SHADOW = [
  '0 6px 20px rgba(4,120,87,0.35)',
  '0 1px 3px rgba(0,0,0,0.25)',
  'inset 0 1.5px 0 rgba(167,243,208,0.88)',
  'inset 0 -1.5px 0 rgba(2,44,34,0.62)',
  'inset 1.5px 0 rgba(110,231,183,0.28)',
  'inset -1.5px 0 rgba(0,0,0,0.16)',
].join(', ');
const GRN_RIVET_BG = 'radial-gradient(circle at 35% 35%, #d1fae5 0%, #6ee7b7 35%, #059669 65%, #064e3b 100%)';
const GRN_TEXT_PRI = 'rgba(255,255,255,0.95)';
const GRN_TEXT_SEC = 'rgba(255,255,255,0.65)';
const GRN_TEXT_DIM = 'rgba(255,255,255,0.45)';
const GRN_TEXT_SHADOW = '0 1px 2.5px rgba(0,0,0,0.60), 0 -0.5px 1px rgba(255,255,255,0.22)';
const GRN_TEXT_SHADOW_LG = '0 1px 3px rgba(0,0,0,0.65), 0 -0.5px 1.5px rgba(255,255,255,0.25)';
const GRN_DIVIDER = 'rgba(255,255,255,0.15)';

export function FunderOrderCardV2Silver({
  order,
  livePrices: sourceLivePrices,
  priceDirection = {},
  cnyRate: sourceCnyRate,
  membersData = [],
  ledgerId,
  currentUser,
  isAdmin = false,
  allOrders,
  sharedGapMap,
  onExposureGapChange,
  onchainProofDraft = null,
}: FunderOrderCardV2Props) {
  const displayInputs = getFunderCardDisplayInputs(order, sourceLivePrices, sourceCnyRate);
  const { livePrices, cnyRate } = displayInputs;
  const unknownEstimateText = getFunderUnknownEstimateText(displayInputs.frozen, cnyRate);
  const formatFxEstimate = createFunderDisplayFormatter(displayInputs.frozen, cnyRate);
  const cardExportRef = useRef<HTMLDivElement>(null);
  const allowImageDownload = isAdmin || getBooleanDisplayFlag(order, 'allowUserImageDownload', true);
  const [activeTab, setActiveTab] = useState<'detail' | 'note' | null>(null);
  const feeExpanded = activeTab === 'detail';
  const noteExpanded = activeTab === 'note';
  const toggleTab = (tab: 'detail' | 'note') => setActiveTab(v => v === tab ? null : tab);
  const [showCollateralInfo, setShowCollateralInfo] = useState(false);
  // 卡片模式共享担保弹窗：点击订单号后打开订单详情
  const [clickedOrderNo, setClickedOrderNo] = useState<string | null>(null);
  const [collateralDetail, setCollateralDetail] = useState<{
    orderNo: string;
    assets: Array<{ coin: string; qty: string; valueU: number | null }>;
  } | null>(null);
  const [showInterestDetail, setShowInterestDetail] = useState(false);
  const [showInterestHistory, setShowInterestHistory] = useState(false);
  const _v2HasParticipantView = !!(order as any).participantInfo || !!(order as any)._isParticipant || !!(order as any)._fromFunder || (order as any).order_perspective === 'other';
  const _v2ParticipantRole = String((order as any).participantInfo?.role || '');
  const _v2ParticipantId = Number((order as any).participantInfo?.userId || (order as any).participantInfo?.user_id || 0);
  const _v2OwnerId = Number((order as any).user_id || 0);
  const _v2IsParticipantOrder = _v2HasParticipantView && _v2ParticipantId > 0
    && (_v2ParticipantId !== _v2OwnerId || _v2ParticipantRole !== 'owner');
  const _v2IsOtherPerspective = String((order as any).order_perspective || 'self') === 'other';
  const _v2ParticipantUserId = _v2IsParticipantOrder ? _v2ParticipantId : undefined;
  const { data: interestPaymentsData } = trpc.ledger.funderGetInterestPayments.useQuery(
    { orderId: order.id as number, ledgerId: ledgerId as number, participantUserId: _v2ParticipantUserId },
    { enabled: showInterestHistory && !!ledgerId, staleTime: 10000 }
  );
  // 备注相关 state
  const [noteItems, setNoteItems] = useState(() => parseNotes(order.public_note || ''));
  const [noteEditingIdx, setNoteEditingIdx] = useState<number | null>(null);
  const [noteEditValue, setNoteEditValue] = useState('');
  const noteEditValueRef = useRef('');
  const canManageNoteItem = (note: ReturnType<typeof parseNotes>[number]) => Boolean(
    isAdmin || (currentUser && note.userId && Number(note.userId) === Number(currentUser.id))
  );
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteDeleteConfirmIdx, setNoteDeleteConfirmIdx] = useState<number | null>(null);
  // 当order.public_note从服务器加载完成后同步更新noteItems
  useEffect(() => {
    setNoteItems(parseNotes(order.public_note || ''));
  }, [order.public_note]);
  const updateNoteM = trpc.ledger.funderUpdatePublicNote.useMutation();
  const saveNoteItems = async (newItems: ReturnType<typeof parseNotes>) => {
    if (!ledgerId) { toast.error('账本ID缺失，无法保存备注'); return; }
    setNoteSaving(true);
    try {
      const raw = JSON.stringify(selectFunderNotesForScope(newItems, funderNoteScope(_v2ParticipantUserId)));
      const saved = await updateNoteM.mutateAsync({ id: order.id as number, ledgerId, publicNote: raw, participantUserId: _v2ParticipantUserId });
      const canonical = resolveSavedFunderNote(saved);
      setNoteItems(parseNotes(canonical));
      order.public_note = canonical;
      toast.success('备注已保存');
    } catch (e: any) {
      toast.error('备注保存失败：' + (e?.message || '未知错误'));
    } finally { setNoteSaving(false); }
  };
  const handleNoteEditChange = (val: string) => {
    noteEditValueRef.current = val;
    setNoteEditValue(val);
  };

  // 期权订单：标的资产以 option_info.coin 为准（order.coin 可能是旧数据遗留的错误值）
  const _optInfo = (() => { try { const oi = (order as any).option_info; return typeof oi === 'string' ? JSON.parse(oi) : (oi || null); } catch { return null; } })();
  const _isOptCard = order.asset_type === 'crypto_option';
  const coin = (_isOptCard && _optInfo?.coin ? _optInfo.coin : (order.coin || 'ETH')) as CoinType;
  const qty = _isOptCard && _optInfo?.buyQty ? parseFloat(_optInfo.buyQty) : parseFloat(order.buy_quantity || '0');
  const buyPrice = parseFloat(order.buy_price || '0');
  const liveP = livePrices[coin] ?? null;
  const rawAmountCurrency = String((order as any).amount_currency || (order.asset_type === 'stock' ? 'CNY' : 'USDT')).toUpperCase();
  const amountCurrency = rawAmountCurrency === 'U' ? 'USDT' : rawAmountCurrency;
  const cardDisplayConfig = (() => {
    try {
      const raw = (order as any).display_config;
      return raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
    } catch { return {}; }
  })();
  const isSelfFundedOption = _isOptCard && (
    cardDisplayConfig.assetFundingType === 'self'
    || cardDisplayConfig.selfFundedAsset === true
    || cardDisplayConfig.selfFundedAsset === 'true'
  );
  // 多笔担保总值单独配置。未保存新字段的历史订单默认显示 USD；
  // 仅保留旧“显示元”作为兼容映射，避免默认 hidden 导致总值空白。
  const cardCollateralTotalApprox = ['hidden', 'U', 'CNY'].includes(cardDisplayConfig.approxCollateralTotal)
    ? cardDisplayConfig.approxCollateralTotal
    : cardDisplayConfig.approxCollateralValue === 'CNY' ? 'CNY' : 'U';
  // 主缺口值固定随资产类型显示；该字段只控制下方“≈”折算行。
  const cardCollateralGapApprox = ['hidden', 'U', 'CNY'].includes(cardDisplayConfig.approxCollateralGap)
    ? cardDisplayConfig.approxCollateralGap
    : 'hidden';
  // “融”只表达资金属性；担保缺口使用管理员选定的独立公式。
  const cardHasExplicitPrincipalLentOut = isPrincipalLentOutForDisplay(order);
  const cardCollateralRiskFormula = getFunderCollateralRiskFormulaForDisplay(order);
  const cardUsesPrincipalCoverage = cardCollateralRiskFormula === 'principal_coverage';
  const cardUsesFloatingPnl = cardCollateralRiskFormula === 'floating_pnl';
  const cardUsesInitialPrincipal = cardCollateralRiskFormula === 'initial_principal';
  const cardUsesCoinNativeCollateral = cardCollateralRiskFormula === 'coin_native_collateral';
  // 左上角主展示独立于“借出本金”开关：新字段优先，未配置订单沿用旧默认口径。
  const cardConfiguredPrimaryDisplay = cardDisplayConfig.primaryAssetDisplay === 'financing' || cardDisplayConfig.primaryAssetDisplay === 'quantity'
    ? cardDisplayConfig.primaryAssetDisplay
    : null;
  const cardLegacyPrimaryDisplay = cardDisplayConfig.principalLentOutPrimary === 'quantity'
    ? 'quantity'
    : cardDisplayConfig.principalLentOutPrimary === 'principal'
      ? 'financing'
      : (cardHasExplicitPrincipalLentOut || cardDisplayConfig.assetFundingType === 'financing' || order.asset_type === 'stock' || amountCurrency === 'CNY' ? 'financing' : 'quantity');
  const storedAmount = parseFloat(order.amount || '0');
  const amountCurrencyPrice = livePrices[amountCurrency as CoinType];
  const storedAmountUsdt = order.asset_type === 'stock'
    ? amountCurrency === 'CNY'
      ? storedAmount / cnyRate
      : amountCurrency === 'USDT'
        ? storedAmount
        : (amountCurrencyPrice && amountCurrencyPrice > 0 ? storedAmount * amountCurrencyPrice : storedAmount)
    : storedAmount;
  const buyPriceUsdt = amountCurrency === 'CNY'
    ? buyPrice / cnyRate
    : amountCurrency === 'USDT'
      ? buyPrice
      : (amountCurrencyPrice && amountCurrencyPrice > 0 ? buyPrice * amountCurrencyPrice : buyPrice);
  const calculatedFinancingDisplayAmount = amountCurrency === 'CNY'
    ? storedAmountUsdt * cnyRate
    : amountCurrency === 'USDT'
      ? storedAmountUsdt
      : (amountCurrencyPrice && amountCurrencyPrice > 0 ? storedAmountUsdt / amountCurrencyPrice : storedAmountUsdt);
  const financingDisplayAmount = getExactFinancingDisplayAmount(order, amountCurrency, calculatedFinancingDisplayAmount);
  const buyQuoteUnit = amountCurrency === 'CNY' ? '元' : amountCurrency === 'USDT' ? 'U' : amountCurrency;
  const displayFinancingAsPrimary = (cardConfiguredPrimaryDisplay ?? cardLegacyPrimaryDisplay) === 'financing';

  // BTC/ETH期权使用真实合约标记价；无可信合约报价时不以标的现货替代。
  const optionGreeksSupported = coin === 'BTC' || coin === 'ETH';
  const optionGreeksCurrency = (coin === 'ETH' ? 'ETH' : 'BTC') as 'BTC' | 'ETH';
  const optionPremiumCurrencyRaw = String(_optInfo?.denomination || 'USDT').toUpperCase();
  const optionPremiumCurrency = optionPremiumCurrencyRaw === 'B'
    ? coin
    : optionPremiumCurrencyRaw === 'U'
      ? 'USDT'
      : optionPremiumCurrencyRaw;
  const optionPremiumDisplayUnit = optionPremiumCurrency === 'USDT'
    ? 'U'
    : optionPremiumCurrency === 'CNY'
      ? '元'
      : optionPremiumCurrency;
  const optionPremiumUnitPrice = livePrices[optionPremiumCurrency as CoinType];
  const optionPremiumUsdt = _optInfo?.premium
    ? optionPremiumCurrency === 'CNY'
      ? parseFloat(_optInfo.premium) / cnyRate
      : optionPremiumCurrency === 'USDT'
        ? parseFloat(_optInfo.premium)
        : (optionPremiumUnitPrice && optionPremiumUnitPrice > 0 ? parseFloat(_optInfo.premium) * optionPremiumUnitPrice : null)
    : null;
  const optionPremiumTotalFromUnit = _isOptCard && optionPremiumUsdt !== null && qty > 0
    ? optionPremiumUsdt * qty
    : null;
  // 新旧订单均以已保存的USDT总投入优先，避免历史单位标记不一致时错误折算权利金成本。
  const optPremiumTotal = _isOptCard
    ? (storedAmountUsdt > 0 ? storedAmountUsdt : optionPremiumTotalFromUnit)
    : null;
  const greeksResult = useOptionGreeks({
    currency: optionGreeksCurrency,
    exerciseDate: _optInfo?.exerciseDate || '',
    strikePrice: _optInfo?.strikePrice ? Number(_optInfo.strikePrice) : 0,
    direction: (_optInfo?.direction || 'long_call') as 'long_call' | 'long_put' | 'short_call' | 'short_put',
    enabled: !displayInputs.frozen && _isOptCard && optionGreeksSupported && !!_optInfo?.exerciseDate && !!_optInfo?.strikePrice,
  });
  // Gate.io主源和Deribit备用均由接口统一为USDT/张。
  const optionDisplayQuote = displayInputs.frozen ? readFunderHistoricalOptionQuote(displayInputs.snapshot) : greeksResult.data;
  const historicalGreeksMissing = displayInputs.frozen && !hasValidFunderHistoricalGreeks(optionDisplayQuote);
  const optMarkPrice = optionDisplayQuote?.markPrice ?? null;
  // 期权价格只和同一合约的上一笔标记价比较，不能引用 ETH/BTC 现货涨跌。
  const optMarkPriceDirection = greeksResult.markPriceDirection;
  const optCurrentValue = optMarkPrice !== null && qty > 0 ? optMarkPrice * qty : null;
  const optIsShort = _optInfo?.direction === 'short_call' || _optInfo?.direction === 'short_put';
  // 融资付息期权使用（合约标记价 − 权利金）× 张数；
  // 自有资产期权仅展示当前合约价值，不能重复扣减自有权利金。
  // 行权价仅用于到期收益/风险敞口，不能进入实时浮盈。
  const optionFloatPnl = _isOptCard && optCurrentValue !== null && optPremiumTotal !== null && optPremiumTotal > 0
    ? (optIsShort ? optPremiumTotal - optCurrentValue : optCurrentValue - optPremiumTotal)
    : null;
  const currentValue = _isOptCard
    ? optCurrentValue
    : getSpotCurrentValueUsdt(coin, qty, liveP, cnyRate, order.asset_type === 'stock');
  const buyValue = _isOptCard ? optPremiumTotal : (qty > 0 && buyPrice > 0 ? qty * buyPriceUsdt : storedAmountUsdt);
  const _isShortSl = _isOptCard ? optIsShort : (order as any).trade_direction === 'short';
  const floatPnl = _isOptCard
    ? (isSelfFundedOption ? optCurrentValue : optionFloatPnl)
    : (currentValue !== null && buyValue !== null && buyValue > 0
      ? (_isShortSl ? buyValue - currentValue : currentValue - buyValue)
      : null);
  const floatPct = !isSelfFundedOption && floatPnl !== null && buyValue !== null && buyValue > 0 ? (floatPnl / buyValue) * 100 : null;
  const dir = priceDirection?.[coin] ?? 'same';
  const pnlColor = floatPnl === null ? (_isOptCard ? OPT_TEXT_SEC : SL_TEXT_SEC) : floatPnl >= 0 ? SL_GREEN : SL_RED;
  const priceDiff = liveP !== null && buyPriceUsdt > 0 ? liveP - buyPriceUsdt : null;
  const priceColor = priceDiff === null ? (_isOptCard ? OPT_TEXT_PRI : SL_TEXT_PRI) : priceDiff >= 0 ? SL_GREEN : SL_RED;

  const rateStr = getRateStr(order);
  const rateAbs = formatFunderAnnualRate(rateStr);
  // 已结订单按保存的结息截止日冻结；旧单回退实际结清时点，避免继续计算到今天。
  const interestEndAt = resolveFunderInterestEndDate(order);
  const hasInterestEnd = order.status === 'active' || !!interestEndAt;
  const accrued = useAccruedInterestFunder(
    hasInterestEnd ? order.interest_base : null,
    hasInterestEnd ? order.interest_rate_annual : null,
    hasInterestEnd ? order.interest_start_date : null,
    interestEndAt
  );
  const baseCur = normalizeFunderCurrency(order.interest_base_currency);
  const rateCur = normalizeFunderCurrency(order.interest_rate_currency);
  const interestUnit = rateCur === 'CNY' ? '元' : 'U';
  const convertAccrued = (val: number): number => {
    if (baseCur === rateCur) return val;
    if (baseCur === 'USDT' && rateCur === 'CNY') return val * cnyRate;
    if (baseCur === 'CNY' && rateCur === 'USDT') return val / cnyRate;
    return val;
  };
  const displayAccrued = convertAccrued(accrued);
  const totalPaid = (order as any).paidTotal ? parseFloat((order as any).paidTotal.amount || '0') : 0;
  const displayPaid = convertAccrued(totalPaid);
  const registeredPaidDisplay = getFunderRegisteredPaidDisplay(order.paidTotal, baseCur, displayPaid, rateCur);
  const paidRowValue = registeredPaidDisplay.value;
  const paidRowUnit = getFunderRegisteredCurrencyUnit(registeredPaidDisplay.currency);
  const registeredCommissionDisplay = getFunderRegisteredCommissionDisplay(order);
  const approxPaidMode = getDisplayMode(order, 'approxPaid', 'U');
  const approxPaidValue = approxPaidMode === 'U'
    ? (interestUnit === 'U' ? displayPaid : displayPaid / cnyRate)
    : (interestUnit === 'U' ? displayPaid * cnyRate : displayPaid);
  const approxPaidUnit = approxPaidMode === 'U' ? 'U' : '元';
  const periodInterestTotal = getPeriodInterestTotal(
    cardDisplayConfig,
    order.interest_base,
    rateStr,
    baseCur,
    rateCur,
    cnyRate,
  );

  // 风险敞口内部统一使用 U。资产类型可能为“币”，但利息仍可按人民币约定，
  // 因此必须按实际利息币种折算，不能将人民币待结利息直接当作 U 扣除。
  const silverRiskCnyRate = finitePositive(cnyRate) ?? Number.NaN;
  const silverAccruedInterestU = interestUnit === '元' ? displayAccrued / silverRiskCnyRate : displayAccrued;
  const silverPaidInterestU = interestUnit === '元' ? displayPaid / silverRiskCnyRate : displayPaid;
  // 担保减值口径必须扣真实买入价值；买入价缺失时才回退保存金额。
  const silverCoverageBaseU = readConfirmedExposureGap(buyValue ?? storedAmountUsdt) ?? Number.NaN;

  const holdDurationLabel = (() => {
    if (!order.buy_date) return '--';
    const endTs = order.settled_at ? new Date(order.settled_at).getTime() : Date.now();
    const elapsed = endTs - new Date(order.buy_date + 'T00:00:00').getTime();
    if (elapsed <= 0) return '0小时';
    const totalHours = Math.floor(elapsed / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return days > 0 ? `${days}天 ${hours}小时` : `${hours}小时`;
  })();

  let collateralAssets: { coin: string; qty: string }[] = [];
  try {
    const rawCA = order.collateral_assets;
    if (rawCA) {
      const parsed = typeof rawCA === 'string' ? JSON.parse(rawCA) : rawCA;
      if (Array.isArray(parsed)) collateralAssets = parsed;
    }
  } catch {}
  collateralAssets = mergeOrderWalletCollateralAssets(order, collateralAssets);

  // 担保物与共享池按订单拥有者隔离；参与者或归属「他人」的订单不能建立担保桥梁。
  const isSharedMode = !_v2IsParticipantOrder && !_v2IsOtherPerspective && (order as any).collateral_share_mode === 'self';
  // 动态解析 collateral_source（调用其他账本担保物）
  const _parsedCollateralSource = useMemo(() => {
    try {
      const cs = (order as any).collateral_source;
      if (!cs) return null;
      const parsed = typeof cs === 'string' ? JSON.parse(cs) : cs;
      if (parsed && parsed.ledgerId && parsed.tagName) return parsed as {
        ledgerId: number;
        tagName: string;
        collateralTagName?: string;
        useCollateral?: boolean;
        floatingPnlTagName?: string;
        useFloatingPnl?: boolean;
        floatingPnlCalculationMode?: 'raw_net_pnl' | 'initial_minus_latest' | 'leveraged_net_pnl';
        marginRateTagName?: string;
        useMarginRate?: boolean;
      };
    } catch {}
    return null;
  }, [(order as any).collateral_source]);
  const reference52UserId = Number(order.joint_segment_owner_user_id || order._jointSnapshotUserId || _v2ParticipantId || _v2OwnerId || 0);
  const reference52: Ledger37OrderReferenceScope | undefined = Number(ledgerId ?? order.ledger_id) === 52
    && Number(_parsedCollateralSource?.ledgerId) === 37 && Number.isInteger(Number(order.id)) && Number(order.id) > 0
    && Number.isInteger(reference52UserId) && reference52UserId > 0
    ? { orderId: Number(order.id), userId: reference52UserId }
    : undefined;
  const reference52Input = reference52 ? { reference52 } : {};
  // 新订单可单独选择引用37号担保、浮盈和利息。旧订单没有开关时保持原有“引用即担保”兼容。
  const externalCollateralTagName = Number(_parsedCollateralSource?.ledgerId) !== 37 || _parsedCollateralSource?.useCollateral === false
    ? ''
    : String(_parsedCollateralSource?.collateralTagName || _parsedCollateralSource?.tagName || '').trim();
  const hasExternalCollateral = !!externalCollateralTagName;
  const marginRateReferenceTagName = _parsedCollateralSource?.useMarginRate === true
    ? String(_parsedCollateralSource?.marginRateTagName || '').trim()
    : '';
  const hasExternalMarginRateReference = !!marginRateReferenceTagName;
  const externalFloatingPnlCalculationMode = _parsedCollateralSource?.floatingPnlCalculationMode === 'leveraged_net_pnl'
    ? 'leveraged_net_pnl'
    : 'raw_net_pnl';
  // 兼容别名，保留下游代码不变
  const isFC2977 = hasExternalCollateral;
  const { data: _fc2977TagConfigLive, error: collateralConfigError } = trpc.ledger.getTagConfig.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: externalCollateralTagName, ...reference52Input },
    { enabled: !displayInputs.frozen && hasExternalCollateral, staleTime: 3000 }
  );
  const _fc2977TagConfig = displayInputs.frozen ? getFunderFrozenExternalTag(displayInputs, externalCollateralTagName)?.config : _fc2977TagConfigLive;
  const { data: _fc2977TagSummaryLive, error: collateralSummaryError } = (trpc.ledger as any).getTagSummary.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: externalCollateralTagName, ...reference52Input },
    { enabled: !displayInputs.frozen && hasExternalCollateral, staleTime: 3000 }
  );
  const _fc2977TagSummary = displayInputs.frozen ? getFunderFrozenExternalTag(displayInputs, externalCollateralTagName)?.summary : _fc2977TagSummaryLive;
  const { data: _marginRateTagConfigLive, error: marginRateConfigError } = trpc.ledger.getTagConfig.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: marginRateReferenceTagName, ...reference52Input },
    { enabled: !displayInputs.frozen && hasExternalMarginRateReference, staleTime: 3000 }
  );
  const _marginRateTagConfig = displayInputs.frozen ? getFunderFrozenExternalTag(displayInputs, marginRateReferenceTagName)?.config : _marginRateTagConfigLive;
  const { data: _marginRateTagSummaryLive, error: marginRateSummaryError } = (trpc.ledger as any).getTagSummary.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: marginRateReferenceTagName, ...reference52Input },
    { enabled: !displayInputs.frozen && hasExternalMarginRateReference, staleTime: 3000 }
  );
  const _marginRateTagSummary = displayInputs.frozen ? getFunderFrozenExternalTag(displayInputs, marginRateReferenceTagName)?.summary : _marginRateTagSummaryLive;
  const { data: _canonicalMarginRateValuationLive, error: marginRateValuationError } = (trpc.ledger as any).getTagMarginValuation.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: marginRateReferenceTagName, ...reference52Input },
    { enabled: !displayInputs.frozen && hasExternalMarginRateReference, staleTime: 25_000, refetchInterval: 30_000, refetchIntervalInBackground: true }
  );
  const _canonicalMarginRateValuation = displayInputs.frozen ? getFunderFrozenExternalTag(displayInputs, marginRateReferenceTagName)?.marginValuation : _canonicalMarginRateValuationLive;
  // 规则G：数字币价格前端直连（老方案已封存：trpc.getCryptoPrices）
  const { data: _fc2977CollateralValuationLive, error: collateralValuationError } = (trpc.ledger as any).getTagMarginValuation.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: externalCollateralTagName, ...reference52Input },
    { enabled: !displayInputs.frozen && hasExternalCollateral, staleTime: 25_000, refetchInterval: 30_000 }
  );
  const externalCollateralReadError = !displayInputs.frozen && hasExternalCollateral && !!(collateralConfigError || collateralSummaryError || collateralValuationError);
  const externalMarginRateReadError = !displayInputs.frozen && hasExternalMarginRateReference && !!(marginRateConfigError || marginRateSummaryError || marginRateValuationError);
  const external37ReadError = externalCollateralReadError || externalMarginRateReadError;
  const _fc2977CollateralValuation = displayInputs.frozen ? getFunderFrozenExternalTag(displayInputs, externalCollateralTagName)?.marginValuation : _fc2977CollateralValuationLive;
  const { data: _fc2977CryptoPricesRaw } = trpc.getCryptoPrices.useQuery(undefined, { enabled: !displayInputs.frozen && hasExternalCollateral, refetchInterval: 3000, staleTime: 2000 });
  const { fc2977RemainingMarginU, fc2977MarginBasePct, fc2977CnyRate, fc2977CollateralValueU, fc2977FloatingPnlU } = (() => {
    if (!isFC2977 || !_fc2977TagConfig) return { fc2977RemainingMarginU: null as number | null, fc2977MarginBasePct: null as number | null, fc2977CnyRate: null as number | null, fc2977CollateralValueU: null as number | null, fc2977FloatingPnlU: null as number | null };
    const _cnyR = displayInputs.frozen ? (finitePositive(_fc2977CollateralValuation?.usdtCnyRate) ?? finitePositive(cnyRate) ?? Number.NaN) : (getUsdtCnyRateFromPrices(_fc2977CryptoPricesRaw) ?? finitePositive(cnyRate) ?? Number.NaN);
    const rightTotalCNY = readConfirmedExposureGap(_fc2977CollateralValuation?.totalCny) ?? Number.NaN;
    const balanceNum = readLedgerTagHoldingValue(_fc2977TagSummary);
    const initialNum = parseFloat((_fc2977TagConfig as any).initial_amount || '0') || 0;
    const multiplierNum = parseFloat((_fc2977TagConfig as any).account_multiplier || '1') || 1;
    if (balanceNum === null) return { fc2977RemainingMarginU: null, fc2977MarginBasePct: null, fc2977CnyRate: _cnyR, fc2977CollateralValueU: readConfirmedExposureGap(_cnyR > 0 ? rightTotalCNY / _cnyR : null), fc2977FloatingPnlU: null };
    const pnl = externalFloatingPnlCalculationMode === 'leveraged_net_pnl'
      ? (balanceNum - initialNum) * multiplierNum
      : balanceNum - initialNum;
    const remainingCNY = pnl + rightTotalCNY;
    const remainingU = _cnyR > 0 ? remainingCNY / _cnyR : null;
    const marginBaseNum = parseFloat((_fc2977TagConfig as any).margin_base || '0') || 0;
    const pct = marginBaseNum > 0 ? (remainingCNY / marginBaseNum * 100) : (balanceNum > 0 ? rightTotalCNY / balanceNum * 100 : null);
    return {
      fc2977RemainingMarginU: readConfirmedExposureGap(remainingU),
      fc2977MarginBasePct: readConfirmedExposureGap(pct),
      fc2977CnyRate: _cnyR,
      fc2977CollateralValueU: readConfirmedExposureGap(_cnyR > 0 ? rightTotalCNY / _cnyR : null),
      fc2977FloatingPnlU: readConfirmedExposureGap(_cnyR > 0 ? pnl / _cnyR : null),
    };
  })();
  const fc2977CollateralValueCny = readConfirmedExposureGap(_fc2977CollateralValuation?.totalCny);
  const referencedMarginRatePct = useMemo(() => {
    if (!hasExternalMarginRateReference) return null;
    const totalCny = readConfirmedExposureGap((_canonicalMarginRateValuation as any)?.totalCny) ?? Number.NaN;
    const latestBalance = readLedgerTagHoldingValue(_marginRateTagSummary) ?? Number.NaN;
    if (_canonicalMarginRateValuation === undefined || !Number.isFinite(totalCny) || !Number.isFinite(latestBalance)) return null;
    const initialAmount = Number((_marginRateTagConfig as any)?.initial_amount ?? 0) || 0;
    const accountMultiplier = Number((_marginRateTagConfig as any)?.account_multiplier ?? 1) || 1;
    const remainingMargin = (latestBalance - initialAmount) * accountMultiplier + totalCny;
    const marginBase = Number((_marginRateTagConfig as any)?.margin_base ?? 0) || 0;
    return marginBase > 0
      ? remainingMargin / marginBase * 100
      : (latestBalance > 0 ? totalCny / latestBalance * 100 : null);
  }, [hasExternalMarginRateReference, _canonicalMarginRateValuation, _marginRateTagConfig, _marginRateTagSummary]);
  // 外部37号的担保物与浮盈拆分保存，按本订单选择的三种口径重新组合。
  const fc2977InterestCnyRate = fc2977CnyRate && fc2977CnyRate > 0 ? fc2977CnyRate : cnyRate;
  const fc2977AccruedInterestU = interestUnit === '元' ? displayAccrued / fc2977InterestCnyRate : displayAccrued;
  const fc2977PaidInterestU = interestUnit === '元' ? displayPaid / fc2977InterestCnyRate : displayPaid;
  const sharedCollateralViewUserId = Number(order.user_id);
  const { data: sharedPoolInfo } = trpc.ledger.funderGetSharedCollateralPool.useQuery(
    { ledgerId: (order as any).ledger_id ?? 0, userId: sharedCollateralViewUserId },
    {
      // 完整共享池只在打开担保说明后读取，避免卡片列表并发请求。
      enabled: isSharedMode && !!((order as any).ledger_id) && showCollateralInfo,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    }
  );
  // 第⑤项只能消费订单卡已确认的最终担保缺口。服务端摘要是简化口径，
  // 对37号/手工股票/结息订单会漏项，因此数值尚未就绪时必须明确加载，绝不能回退显示它。
  const nonSharedOwnerOrders = (() => {
    const serverCalculatedOrders = (sharedPoolInfo as any)?.nonSharedOrders;
    if (Array.isArray(serverCalculatedOrders)) return serverCalculatedOrders.map((candidate: any) => {
      const orderId = Number(candidate.orderId ?? candidate.id);
      const cardGap = readConfirmedExposureGap(sharedGapMap?.[orderId]);
      return { ...candidate, collateralGap: cardGap };
    });
    const sharedOrderIds = new Set<number>(((sharedPoolInfo as any)?.orders ?? []).map((poolOrder: any) => Number(poolOrder.orderId)));
    const currentLedgerId = Number((order as any).ledger_id ?? ledgerId ?? 0);
    return (allOrders ?? []).filter((candidate: any) => {
      const ownerId = Number(candidate.user_id ?? candidate.owner_user_id ?? candidate.userId);
      const candidateId = Number(candidate.id ?? candidate.orderId);
      const isParticipantSnapshot = candidate._isParticipant === true || candidate.order_perspective === 'other' || candidate.participantInfo?.role === 'participant';
      return ownerId === sharedCollateralViewUserId
        && Number(candidate.ledger_id ?? candidate.ledgerId) === currentLedgerId
        && candidate.status === 'active'
        && !isParticipantSnapshot
        && !sharedOrderIds.has(candidateId)
        && String(candidate.collateral_share_mode ?? candidate.collateralShareMode ?? 'none') !== 'self';
    }).map((candidate: any) => {
      const orderId = Number(candidate.id ?? candidate.orderId);
      const cardGap = readConfirmedExposureGap(sharedGapMap?.[orderId]);
      return { ...candidate, collateralGap: cardGap };
    });
  })();
  const nonSharedGapReady = nonSharedOwnerOrders.every((candidate: any) => readConfirmedExposureGap(candidate.collateralGap) !== null);
  const nonSharedGapTotal = nonSharedOwnerOrders.reduce((sum: number, candidate: any) => {
    const gap = readConfirmedExposureGap(candidate.collateralGap);
    return gap !== null ? sum + gap : sum;
  }, 0);

  // 卡片模式共享担保弹窗：点击订单号后打开订单详情（先从 allOrders 找，找不到则从 sharedPoolInfo 构造）
  const clickedOrder = clickedOrderNo ? (
    (allOrders ?? []).find((o: any) => o.order_no === clickedOrderNo)
    || (() => {
      const poolOrder = ((sharedPoolInfo as any)?.orders ?? []).find((o: any) => o.orderNo === clickedOrderNo);
      if (!poolOrder) return null;
      return {
        id: poolOrder.orderId,
        order_no: poolOrder.orderNo,
        coin: poolOrder.coin,
        amount: poolOrder.principal,
        buy_price: poolOrder.buyPrice,
        buy_quantity: poolOrder.quantity,
        interest_base: poolOrder.principal,
        interest_rate_annual: 0,
        collateral_assets: JSON.stringify(poolOrder.collateralAssets ?? []),
        collateral_share_mode: poolOrder.shareMode || 'self',
        principal_lent_out: poolOrder.principalLentOut ? 1 : 0,
        asset_type: poolOrder.assetType || 'crypto',
        status: 'active',
        user_id: sharedCollateralViewUserId,
        ledger_id: ledgerId,
      };
    })()
  ) : null;

  // 担保物价値计算（非共享担保模式）
  let collateralValue = 0;
  let collateralValueKnown = true;
  const collateralItemValues: (number | null)[] = [];
  for (const item of collateralAssets) {
    const iq = parseFloat(item.qty);
    if (!item.coin || !Number.isFinite(iq)) { collateralItemValues.push(null); collateralValueKnown = false; continue; }
    if (item.coin === 'USDT') { collateralValue += iq; collateralItemValues.push(iq); }
    else if (item.coin === 'CNY') { if (finitePositive(cnyRate) === null) { collateralItemValues.push(null); collateralValueKnown = false; continue; } const cv = iq / cnyRate; collateralValue += cv; collateralItemValues.push(cv); }
    else {
      const p = livePrices[item.coin as CoinType] ?? null;
      if (p !== null && Number.isFinite(p) && p > 0) { collateralValue += iq * p; collateralItemValues.push(iq * p); }
      else { collateralItemValues.push(null); collateralValueKnown = false; }
    }
  }
  const localWalletCollateralValueU = collateralValueKnown ? collateralValue : null;
  const combinedCollateralValueU = localWalletCollateralValueU === null || (hasExternalCollateral && fc2977CollateralValueU === null)
    ? null
    : localWalletCollateralValueU + (hasExternalCollateral ? (fc2977CollateralValueU ?? 0) : 0);
  // 五种口径分别计算；“初始本金”直接取订单原始融资金额；币本位担保暂只读取真实担保物。
  const cardInitialFinancingPrincipalU = Number.isFinite(storedAmountUsdt) && storedAmountUsdt > 0 ? storedAmountUsdt : null;
  const exposure = readConfirmedExposureGap(cardUsesCoinNativeCollateral
    ? localWalletCollateralValueU
    : cardUsesInitialPrincipal
    ? (cardInitialFinancingPrincipalU === null ? null : -cardInitialFinancingPrincipalU - silverAccruedInterestU + silverPaidInterestU)
    : _isOptCard
    ? (isSelfFundedOption
      ? optCurrentValue
      : (cardUsesPrincipalCoverage
        ? (localWalletCollateralValueU === null ? null : localWalletCollateralValueU - silverCoverageBaseU - silverAccruedInterestU + silverPaidInterestU)
        : cardUsesFloatingPnl
          ? (localWalletCollateralValueU === null || floatPnl === null ? null : localWalletCollateralValueU + floatPnl - silverAccruedInterestU + silverPaidInterestU)
          : -silverCoverageBaseU - silverAccruedInterestU + silverPaidInterestU))
    : (cardUsesPrincipalCoverage
      ? (localWalletCollateralValueU === null ? null : localWalletCollateralValueU - silverCoverageBaseU - silverAccruedInterestU + silverPaidInterestU)
      : cardUsesFloatingPnl
        ? (localWalletCollateralValueU === null || floatPnl === null ? null : localWalletCollateralValueU + floatPnl - silverAccruedInterestU + silverPaidInterestU)
        : -silverCoverageBaseU - silverAccruedInterestU + silverPaidInterestU));
  const fc2977FinalGapU = readConfirmedExposureGap(!hasExternalCollateral
    ? null
    : cardUsesCoinNativeCollateral
      ? combinedCollateralValueU
    : cardUsesInitialPrincipal
      ? (cardInitialFinancingPrincipalU === null ? null : -cardInitialFinancingPrincipalU - fc2977AccruedInterestU + fc2977PaidInterestU)
      : cardUsesPrincipalCoverage
      ? (combinedCollateralValueU === null ? null : combinedCollateralValueU - silverCoverageBaseU - fc2977AccruedInterestU + fc2977PaidInterestU)
      : cardUsesFloatingPnl
        ? (combinedCollateralValueU === null || fc2977FloatingPnlU === null ? null : combinedCollateralValueU + fc2977FloatingPnlU - fc2977AccruedInterestU + fc2977PaidInterestU)
        : -silverCoverageBaseU - fc2977AccruedInterestU + fc2977PaidInterestU);
  const finalExposureGapU = readConfirmedExposureGap(hasExternalCollateral ? fc2977FinalGapU : exposure);
  useEffect(() => {
    if (!onExposureGapChange || !Number.isFinite(finalExposureGapU)) return;
    onExposureGapChange(Number(order.id), Number(finalExposureGapU));
  }, [onExposureGapChange, finalExposureGapU, order.id]);
  const isSufficient = finalExposureGapU !== null && finalExposureGapU >= 0;

  const fmt = (v: number | null, digits = 2) =>
    v == null ? '--' : !Number.isFinite(v) ? unknownEstimateText : v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  // 动态小数位：有小数显两位，整数不显小数点
  const fmtQty = (v: number | null) =>
    v == null ? '--' : !Number.isFinite(v) ? unknownEstimateText : v % 1 === 0 ? v.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 }) : v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // 四角铆钉位置
  const rivets = [
    { top: '6px', left: '7px' },
    { top: '6px', right: '7px' },
    { bottom: '6px', left: '7px' },
    { bottom: '6px', right: '7px' },
  ];

  // 金/银色：股票类用金色，数字币用银色
  const isStockCard = order.asset_type === 'stock';
  const isOptionCard = order.asset_type === 'crypto_option';
  // 期权合约价格、总投入和盈亏已在通用浮动盈亏分支中统一计算。
  // 内在价值：不依赖 Deribit，纯本地计算
  const optStrike = _optInfo?.strikePrice ? Number(_optInfo.strikePrice) : null;
  const optIsCall = !_optInfo?.direction || _optInfo.direction === 'long_call' || _optInfo.direction === 'short_call';
  const optIntrinsic = isOptionCard && optStrike !== null && liveP !== null && qty > 0
    ? Math.max(0, optIsCall ? (liveP - optStrike) * qty : (optStrike - liveP) * qty)
    : null;
  const GOLD_BG_SV = [
    'linear-gradient(135deg, rgba(255,255,255,0.50) 0%, rgba(255,255,255,0.15) 22%, rgba(255,255,255,0.0) 45%, rgba(0,0,0,0.0) 60%, rgba(0,0,0,0.28) 100%)',
    'linear-gradient(90deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.04) 35%, rgba(0,0,0,0.0) 55%, rgba(0,0,0,0.18) 100%)',
    'linear-gradient(180deg, rgba(0,0,0,0.10) 0%, rgba(255,255,255,0.18) 35%, rgba(255,255,255,0.25) 50%, rgba(255,255,255,0.08) 70%, rgba(0,0,0,0.14) 100%)',
    'linear-gradient(160deg, #9e7c28 0%, #c89e32 18%, #ddb545 40%, #c49030 62%, #ceA03c 80%, #9e7c28 100%)',
  ].join(', ');
  const GOLD_BORDER_SV = '1.5px solid rgba(150,108,12,0.95)';
  const GOLD_SHADOW_SV = [
    '0 6px 20px rgba(0,0,0,0.35)',
    '0 1px 3px rgba(0,0,0,0.25)',
    'inset 0 1.5px 0 rgba(255,228,100,0.88)',
    'inset 0 -1.5px 0 rgba(80,48,0,0.62)',
    'inset 1.5px 0 rgba(245,205,65,0.28)',
    'inset -1.5px 0 rgba(0,0,0,0.16)',
  ].join(', ');
  // 本人 / 他人仅决定列表归属；绿色主题仅表达真实参与者身份。
  // 主拥有者加入协作组仅用于独立视图保存，不应被显示为参与者卡片。
  const collaboratorRole = String((order as any).participantInfo?.role || '');
  const collaboratorUserId = Number((order as any).participantInfo?.userId || (order as any).participantInfo?.user_id || 0);
  const isPrimaryOwnerProjection = collaboratorRole === 'owner' && collaboratorUserId > 0 && collaboratorUserId === Number(order.user_id || 0);
  const isOwnerView = collaboratorRole === 'owner' && !isPrimaryOwnerProjection;
  const isParticipant = collaboratorRole !== 'owner' && (!!(order as any).participantInfo || !!(order as any)._isParticipant || !!(order as any)._fromFunder);
  const isSettledCard = order.status === 'settled' || order.status === 'completed';
  const cardBg = isParticipant ? GRN_BG : isStockCard ? GOLD_BG_SV : isOptionCard ? OPT_BG : SL_BG;
  const cardExportBackground = isParticipant ? GRN_EXPORT_BG : isStockCard ? GOLD_EXPORT_BG : isOptionCard ? OPT_EXPORT_BG : SL_EXPORT_BG;
  const cardBorder = isParticipant ? GRN_BORDER : isStockCard ? GOLD_BORDER_SV : isOptionCard ? OPT_BORDER : SL_BORDER;
  const showTradeDirection = cardDisplayConfig.showTradeDirection !== false;
  const fundingBadgeSurface: 'silver' | 'gold' | 'purple' | 'green' = isParticipant
    ? 'green'
    : isStockCard ? 'gold' : isOptionCard ? 'purple' : 'silver';
  // 仅用于前端资产标题旁的展示标签，不影响订单、利息或担保计算。
  // 旧订单的 selfFundedAsset 继续视为“自有资产”。
  const assetFundingType = cardDisplayConfig.assetFundingType === 'financing'
    ? 'financing'
    : cardDisplayConfig.assetFundingType === 'self' || cardDisplayConfig.selfFundedAsset === true || cardDisplayConfig.selfFundedAsset === 'true'
      ? 'self'
      // 编辑器默认选择“融资金额”。未保存该字段的历史订单也按此默认值展示，
      // 使卡片模式与订单模式、实时预览保持一致。
      : 'financing';
  const primaryAmountLabel = cardHasExplicitPrincipalLentOut ? '借出本金' : assetFundingType === 'self' ? '自有资金' : '融资金额';
  // 52号账本的手续费只有在订单控制区明确开启后才向前端展示
  const isLedger52 = Number(ledgerId ?? (order as any).ledger_id) === 52;
  const showTradingFee = isLedger52 && cardDisplayConfig.tradingFee === true;
  const tradingFeeRatePerMille = (() => {
    const value = Number((order as any).trading_fee_rate_per_mille ?? 2);
    return Number.isFinite(value) && value >= 0 ? value : 2;
  })();
  const tradingFeeStatus = (['unpaid', 'half_paid', 'paid'].includes((order as any).trading_fee_status)
    ? (order as any).trading_fee_status
    : 'unpaid') as 'unpaid' | 'half_paid' | 'paid';
  const tradingFeeStatusLabel = ({ unpaid: '已付0%', half_paid: '已付50%', paid: '已付100%' } as const)[tradingFeeStatus];
  const cardShadow = isParticipant ? GRN_SHADOW : isStockCard ? GOLD_SHADOW_SV : isOptionCard ? OPT_SHADOW : SL_SHADOW;
  // 动态文字颜色：参与者和期权卡片用白色系列，其他用黑色系列
  const TXT_PRI = (isParticipant || isOptionCard) ? (isParticipant ? GRN_TEXT_PRI : OPT_TEXT_PRI) : SL_TEXT_PRI;
  const TXT_SEC = (isParticipant || isOptionCard) ? (isParticipant ? GRN_TEXT_SEC : OPT_TEXT_SEC) : SL_TEXT_SEC;
  const TXT_DIM = (isParticipant || isOptionCard) ? (isParticipant ? GRN_TEXT_DIM : OPT_TEXT_DIM) : SL_TEXT_DIM;
  const TXT_SHADOW = (isParticipant || isOptionCard) ? (isParticipant ? GRN_TEXT_SHADOW : OPT_TEXT_SHADOW) : SL_TEXT_SHADOW;
  const TXT_SHADOW_LG = (isParticipant || isOptionCard) ? (isParticipant ? GRN_TEXT_SHADOW_LG : OPT_TEXT_SHADOW_LG) : SL_TEXT_SHADOW_LG;
  const optMarkPriceTone = optMarkPriceDirection === 'up'
    ? '#DC2626'
    : optMarkPriceDirection === 'down'
      ? '#16A34A'
      : TXT_PRI;
  const DIVIDER = (isParticipant || isOptionCard) ? (isParticipant ? GRN_DIVIDER : OPT_DIVIDER) : SL_DIVIDER;
  const rivetBg = isParticipant ? GRN_RIVET_BG
    : isStockCard
    ? 'radial-gradient(circle at 35% 35%, #fff8d0 0%, #e8c050 35%, #a07010 65%, #6a4800 100%)'
    : isOptionCard ? OPT_RIVET_BG : SL_RIVET_BG;
  const rivetShadow = isParticipant
    ? '0 1px 2px rgba(0,0,0,0.55), inset 0 1px 1px rgba(167,243,208,0.9)'
    : isStockCard
    ? '0 1px 2px rgba(0,0,0,0.55), inset 0 1px 1px rgba(255,240,140,0.9)'
    : isOptionCard
      ? '0 1px 2px rgba(0,0,0,0.55), inset 0 1px 1px rgba(216,180,254,0.9)'
      : '0 1px 2px rgba(0,0,0,0.5), inset 0 1px 1px rgba(255,255,255,0.8)';

  return (
    <div
      ref={cardExportRef}
      className="rounded-2xl overflow-hidden silver-card"
      style={{
        position: 'relative',
        background: cardBg,
        border: cardBorder,
        boxShadow: cardShadow,
      }}
    >
      {external37ReadError && <div role="alert" className="px-4 py-2 text-xs text-red-600 bg-red-50">37号数据读取失败，请稍后重试</div>}
      {/* SVG 磨砂噪点滤镜定义（隐藏） */}
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <defs>
          <filter id="brushed-metal-noise" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.65 0.015" numOctaves="4" seed="2" result="noise" />
            <feColorMatrix type="saturate" values="0" in="noise" result="grayNoise" />
            <feBlend in="SourceGraphic" in2="grayNoise" mode="overlay" result="blended" />
            <feComposite in="blended" in2="SourceGraphic" operator="in" />
          </filter>
        </defs>
      </svg>
      {/* 磨砂噪点覆盖层 */}
      <div
        style={{
          position: 'absolute', inset: 0, zIndex: 1, borderRadius: 'inherit', pointerEvents: 'none',
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75 0.02' numOctaves='4' seed='5'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)' opacity='0.18'/%3E%3C/svg%3E")`,
          backgroundSize: '200px 200px',
          mixBlendMode: 'overlay',
        }}
      />
      {/* 已结清订单保留原卡片内容，以轻微中性色遮罩和红色印章区分历史状态。 */}
      {isSettledCard && <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none', background: 'rgba(86, 74, 64, 0.16)' }} />}
      {isSettledCard && <SettledCardStamp settledAt={order.settled_at} />}
      {/* 四角铆钉 */}
      {rivets.map((pos, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            zIndex: 10,
            ...pos,
            background: rivetBg,
            boxShadow: rivetShadow,
          }}
        />
      ))}

      {/* ── 页眉：身份、日期/行情与订单号同一行，左右预留铆钉安全距离 ── */}
      <div className="px-5 pt-2 pb-1.5" style={{ borderBottom: `1px solid ${DIVIDER}` }}>
        {(() => {
          const member = (membersData as any[])?.find((m: any) => Number(m.userId) === Number(order.user_id));
          const normalOwnerName = member?.nickname || (order as any).nickname || member?.username || order.owner_label || null;
          const orderOwnerName = isParticipant
            ? ((order as any).order_owner_name || (order as any).nickname || (order as any).username || normalOwnerName)
            : normalOwnerName;
          const participantName = isParticipant
            ? ((order as any).participant_name || order.owner_label || null)
            : null;
          const personalHeaderLabel = typeof (order as any).personal_header_label === 'string'
            ? (order as any).personal_header_label.trim().slice(0, 32)
            : '';
          const buyDateStr = order.buy_date ? fmtDate(order.buy_date) : null;
          const brokerText = isStockCard
            ? [order.broker_name, order.broker_account].filter(Boolean).join(' · ')
            : null;
          const showLivePrice = !isStockCard && coin !== 'CNY' && coin !== 'USDT';
          const livePriceColor = dir === 'up' ? SL_GREEN : dir === 'down' ? SL_RED : TXT_PRI;
          const ownerNameClass = String(orderOwnerName ?? '').length > 10 ? 'text-[8px]' : String(orderOwnerName ?? '').length > 6 ? 'text-[9px]' : 'text-[10px]';
          const participantNameClass = String(participantName ?? '').length > 10 ? 'text-[8px]' : String(participantName ?? '').length > 6 ? 'text-[9px]' : 'text-[10px]';
          const metadataLength = String(personalHeaderLabel).length + String(buyDateStr ?? '').length + String(brokerText ?? '').length + (showLivePrice ? String(coin).length + 10 : 0);
          const metadataClass = metadataLength > 28 ? 'text-[9px]' : 'text-[11px]';
          const identityMaxWidth = metadataLength > 24 ? '58px' : '70px';
          const hasMetadata = !!(personalHeaderLabel || buyDateStr || brokerText || showLivePrice);
          return (
            <div className="flex min-w-0 items-center">
              {orderOwnerName && (
                <div className="min-w-0" style={{ flex: '0 1 auto', maxWidth: (isParticipant || isOwnerView) ? identityMaxWidth : '108px' }}>
                  <div className="text-[8px] leading-none" style={{ color: TXT_SEC }}>拥有者</div>
                  <div className={`mt-0.5 flex items-center gap-1 truncate font-semibold leading-tight ${ownerNameClass}`} style={{ color: TXT_PRI }} title={String(orderOwnerName)}>
                    <span className="truncate">{orderOwnerName}</span>{isOwnerView && <OwnerCollaborationInfoButton order={order} ledgerId={Number(ledgerId ?? (order as any).ledger_id)} />}
                  </div>
                </div>
              )}
              {(isParticipant || isOwnerView) && participantName && (
                <div
                  className="ml-0.5 min-w-0 pl-1"
                  style={{ flex: '0 1 auto', maxWidth: identityMaxWidth, borderLeft: orderOwnerName ? '1px solid rgba(255,255,255,0.5)' : undefined }}
                >
                  <div className="text-[8px] leading-none" style={{ color: TXT_SEC }}>{isOwnerView ? '共同拥有者' : '参与者'}</div>
                  <div className={`mt-0.5 truncate font-semibold leading-tight ${participantNameClass}`} style={{ color: TXT_PRI }} title={String(participantName)}>
                    {participantName}
                  </div>
                </div>
              )}
              {hasMetadata && (
                <div className={`ml-1.5 flex min-w-0 flex-1 items-center gap-x-1 overflow-hidden whitespace-nowrap leading-tight ${metadataClass}`} style={{ color: TXT_SEC }}>
                  {personalHeaderLabel && <span className="min-w-0 shrink truncate rounded px-1 py-0.5 text-[9px] font-semibold" style={isParticipant ? { color: '#ECFDF5', background: 'rgba(255,255,255,0.16)', border: `1px solid ${DIVIDER}` } : { color: TXT_PRI, background: 'rgba(255,255,255,0.16)', border: `1px solid ${DIVIDER}` }} title={personalHeaderLabel}>{personalHeaderLabel}</span>}
                  {buyDateStr && <span className="shrink-0 whitespace-nowrap">{buyDateStr}</span>}
                  {brokerText && <span className="min-w-0 flex-1 truncate" title={brokerText}>{brokerText}</span>}
                  {showLivePrice && (
                    <span className="inline-flex min-w-0 items-center gap-0.5 whitespace-nowrap font-medium">
                      {dir === 'up' && <span className="inline-flex items-center" style={{ color: SL_GREEN, animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▲</span>}
                      {dir === 'down' && <span className="inline-flex items-center" style={{ color: SL_RED, animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▼</span>}
                      <span style={{ color: TXT_PRI }}>{coin}</span>
                      <span className="truncate" style={{ marginLeft: '2px', color: livePriceColor }}>{liveP != null ? liveP.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '---'}</span>
                    </span>
                  )}
                </div>
              )}
              {allowImageDownload && (
                <OrderCardImageDownload
                  targetRef={cardExportRef}
                  currentUser={currentUser}
                  orderNo={order.order_no || order.id}
                  color={TXT_DIM}
                  outerPadding={0}
                  captureFullContent
                  exportBackground={cardExportBackground}
                  variant="bare"
                />
              )}
              {order.order_no && (
                <span className="ml-1 max-w-[58px] shrink-0 truncate text-[10px] font-mono leading-tight" style={{ color: TXT_DIM, letterSpacing: '0.03em' }} title={String(order.order_no)}>
                  {order.order_no}
                </span>
              )}
            </div>
          );
        })()}
      </div>

      {displayInputs.frozen && finitePositive(cnyRate) === null && <p className="px-4 py-2 text-xs text-amber-700">未保存结算汇率；原币金额和数量保留，历史换汇估值未知。</p>}
      {/* ── 行2：主数据行（持有数量占宽，其侙3列均分）── */}
      <div className="flex gap-0 px-5" style={{ borderBottom: `1px solid ${DIVIDER}`, paddingTop: isOptionCard ? '8px' : '12px', paddingBottom: isOptionCard ? '8px' : '12px' }}>
        {/* 持有数量/持有资产：占 40% */}
        <div style={{ flex: '0 0 40%' }}>
          {isStockCard ? (
            // 股票类：显示持有资产（计息基数，单位元）
            <>
              <div className="text-[10px] mb-1 flex items-center gap-1" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>
                <span className="shrink-0 whitespace-nowrap">{isPrincipalLentOutForDisplay(order)
                  ? `借出本金 (${baseCur === 'CNY' ? '元' : 'U'})`
                  : '仓位额度 (元)'}</span>
                {isParticipant && (
                  <span className="text-[10px] font-bold px-1.5 py-0" style={{ borderRadius: '4px', color: '#fff', backgroundColor: 'transparent', border: '1px solid rgba(255,255,255,0.7)' }}>参与</span>
                )}
                {assetFundingType && <CardFundingAttributeBadge type={cardHasExplicitPrincipalLentOut ? 'lent' : assetFundingType} surface={fundingBadgeSurface} />}
              </div>
              <div style={{ lineHeight: 1 }}>
                <span style={{ fontSize: '1.6rem', fontWeight: 700, color: TXT_PRI, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em', textShadow: TXT_SHADOW_LG }}>
                  {order.interest_base ? parseFloat(order.interest_base).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 }) : '--'}
                </span>
              </div>
            </>
          ) : (
            // 数字币：按订单独立展示偏好显示融资金额或币种数量。
            <>
              <div className="text-[10px] mb-1 flex items-center gap-1" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>
                <span className="shrink-0 whitespace-nowrap">{displayFinancingAsPrimary ? `${primaryAmountLabel} (${amountCurrency})` : `币种数量 (${_isOptCard ? '张' : coin})`}</span>
                {isParticipant && (
                  <span className="text-[10px] font-bold px-1.5 py-0" style={{ borderRadius: '4px', color: '#fff', backgroundColor: 'transparent', border: '1px solid rgba(255,255,255,0.7)' }}>参与</span>
                )}
                {assetFundingType && <CardFundingAttributeBadge type={cardHasExplicitPrincipalLentOut ? 'lent' : assetFundingType} surface={fundingBadgeSurface} />}
                {showTradeDirection && ((order as any).trade_direction === 'long' || (order as any).trade_direction === 'short') && (
                  <span
                    className="text-[10px] font-bold px-1 py-0"
                    style={{ borderRadius: '3px', color: '#fff', backgroundColor: (order as any).trade_direction === 'long' ? '#DC2626' : '#16A34A' }}
                  >
                    {(order as any).trade_direction === 'long' ? '多' : '空'}
                  </span>
                )}
              </div>
              <div style={{ lineHeight: 1 }}>
                <span style={{ fontSize: '1.6rem', fontWeight: 700, color: TXT_PRI, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em', textShadow: TXT_SHADOW_LG }}>
                  {displayFinancingAsPrimary ? fmt(financingDisplayAmount, 2) : fmt(qty, 2)}
                </span>
                {displayFinancingAsPrimary && storedAmountUsdt > 0 && amountCurrency === 'CNY' && (
                  <div className="mt-1 text-[10px]" style={{ color: TXT_SEC }}>≈{fmt(storedAmountUsdt, 2)} U</div>
                )}
              </div>
            </>
          )}

        </div>

        {/* 股票类：担保资产显示在右侧（行2） */}
        {isStockCard && (
          <div className="text-right" style={{ flex: 1 }}>
            {(order as any).collateral_share_mode === 'self' ? (
              <>
                <div className="text-[10px] mb-1" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>担保资产</div>
                <div className="text-sm font-semibold" style={{ color: '#A80000' }}>共享担保</div>
              </>
            ) : (
              <>
                <div className="text-[10px] mb-1" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>担保资产</div>
                <div className="text-sm text-right" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                  {isFC2977 ? (
                    externalCollateralReadError ? <span className="text-xs text-red-600">37号担保数据读取失败</span> : fc2977MarginBasePct !== null ? (
                      <span>
                        <span style={{ display: 'inline-block', backgroundColor: 'rgba(60,35,0,0.75)', color: '#F5C842', fontSize: '0.55rem', padding: '1.5px 5px', borderRadius: 8, fontWeight: 700, lineHeight: 1.2, verticalAlign: 'middle', marginRight: 3 }}>
                          {fc2977MarginBasePct >= 0 ? '余' : '缺'}
                        </span>
                        <span style={{ fontWeight: 400, color: TXT_PRI }}>
                          {fc2977MarginBasePct >= 0 ? '+' : '-'}{Math.abs(fc2977MarginBasePct).toFixed(1)}%
                        </span>
                      </span>
                    ) : <span style={{ color: TXT_DIM }}>加载中...</span>
                  ) : collateralAssets.length > 0
                    ? collateralAssets.map((c, i) => <div key={i}>{parseFloat(c.qty).toLocaleString()} {c.coin === 'CNY' ? '元' : c.coin}</div>)
                    : '--'}
                </div>
              </>
            )}
          </div>
        )}
        {/* 开仓价 / 当前价：股票类隐藏 */}
        {!isStockCard && (
          <>

            {/* 开仓价/权利金单价：靠右对齐；币本位权利金显示四位小数。 */}
            <div className="text-right" style={{ flex: 1 }}>
              <div className="text-[10px] mb-1" style={{ color: TXT_SEC }}>{isOptionCard ? `权利金 (${optionPremiumDisplayUnit})` : `开仓价 (${buyQuoteUnit})`}</div>
              <div style={{ lineHeight: 1 }}>
                <span className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
                  {isOptionCard
                    ? (_optInfo?.premium ? formatOptionPremium(_optInfo.premium, optionPremiumCurrency) : '--')
                    : (buyPrice > 0 ? fmt(buyPrice, 2) : '--')}
                </span>
              </div>
            </div>

            {/* 当前价：靠右对齐 */}
            <div className="text-right" style={{ flex: 1 }}>
              <div className="text-[10px] mb-1" style={{ color: TXT_SEC }}>{isOptionCard ? (displayInputs.frozen ? '结算期权价 (U)' : '期权现价 (U)') : '当前价 (U)'}</div>
              <div style={{ lineHeight: 1 }}>
                <span className="text-sm font-semibold inline-flex items-center justify-end gap-0.5" style={{ color: isOptionCard ? optMarkPriceTone : TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
                  {isOptionCard && optMarkPriceDirection === 'up' && <span className="text-[10px] inline-flex items-center self-center" style={{ color: '#DC2626', animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▲</span>}
                  {isOptionCard && optMarkPriceDirection === 'down' && <span className="text-[10px] inline-flex items-center self-center" style={{ color: '#16A34A', animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▼</span>}
                  {isOptionCard
                    ? (optMarkPrice != null ? fmt(optMarkPrice, 2) : (displayInputs.frozen ? '未保存结算合约价' : greeksResult.loading ? '...' : '--'))
                    : (liveP != null ? fmt(liveP, 2) : '--')}
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {Number(ledgerId) === 52 && order.asset_type === 'crypto' && (
        <div className="px-4 pb-3">
          <FunderOnchainProofView ledgerId={52} orderId={Number(order.id)}
            segmentId={order.joint_segment_id || '__primary__'} compact draftConfig={onchainProofDraft} />
        </div>
      )}

      {/* ── 行3：次要数据行（3列）── */}
      <div className="flex gap-0 px-5" style={{ fontFamily: SL_NUM_FONT, paddingTop: isOptionCard ? '6px' : '8px', paddingBottom: isOptionCard ? '6px' : '8px' }}>
        {isStockCard ? (
          // 股票类：交易周期居左（开仓日期 ~ 今天北京时间，单行显示）
          <div style={{ flex: '0 0 60%' }}>
            <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>
              交易周期{order.buy_date && (() => {
                const startDay = new Date(order.buy_date + 'T00:00:00+08:00').getTime();
                const nowBJStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
                const nowDay = new Date(nowBJStr + 'T00:00:00+08:00').getTime();
                const days = nowDay < startDay ? 0 : Math.floor((nowDay - startDay) / (1000 * 60 * 60 * 24)) + 1;
                return <span> ({days}天)</span>;
              })()}
            </div>
            <div className="text-sm" style={{ color: TXT_PRI, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontVariantNumeric: 'tabular-nums' }}>
              {order.buy_date ? (() => {
                const todayBJ = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
                return `${fmtDate(order.buy_date)} ~ ${fmtDate(todayBJ)}`;
              })() : '--'}
            </div>
          </div>
        ) : (
          // 数字币类：期权卡片显示到期日，普通数字币显示开仓日期
          <div style={{ flex: isOptionCard ? '0 0 40%' : '0 0 auto', marginRight: isOptionCard ? 0 : 8 }}>
            {isOptionCard ? (
              <>
                <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>
                  到期日{_optInfo?.exerciseDate ? ` ${fmtDate(_optInfo.exerciseDate)}` : ''}
                </div>
                <div className="text-sm font-semibold" style={{ color: TXT_PRI, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
                  {_optInfo?.exerciseDate ? (() => {
                    const expDay = new Date(_optInfo.exerciseDate + 'T00:00:00+08:00').getTime();
                    const nowBJStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
                    const nowDay = new Date(nowBJStr + 'T00:00:00+08:00').getTime();
                    const daysLeft = Math.ceil((expDay - nowDay) / (1000 * 60 * 60 * 24));
                    const start = order.buy_date ? new Date(order.buy_date + 'T00:00:00+08:00').getTime() : null;
                    const totalDays = start ? Math.max(1, Math.ceil((expDay - start) / (1000 * 60 * 60 * 24))) : null;
                    const pct = totalDays ? Math.min(100, Math.max(0, ((totalDays - Math.max(0, daysLeft)) / totalDays) * 100)) : null;
                    const urgentColor = daysLeft <= 7 ? '#DC2626' : daysLeft <= 30 ? '#F97316' : TXT_PRI;
                    return (
                      <>
                        <span style={{ color: urgentColor }}>
                          {daysLeft > 0 ? `剩 ${daysLeft} 天` : daysLeft === 0 ? '今天到期' : '已到期'}
                        </span>
                        {pct !== null && (
                          <div style={{ width: '100%', height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden', marginTop: 4 }}>
                            <div style={{ width: `${pct}%`, height: '100%', borderRadius: 2, background: daysLeft <= 7 ? '#DC2626' : daysLeft <= 30 ? '#F97316' : 'linear-gradient(90deg, #a855f7, #c084fc)', transition: 'width 0.3s' }} />
                          </div>
                        )}
                      </>
                    );
                  })() : '--'}
                </div>
              </>
            ) : (
              <>
                <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>
                  开仓日期{order.buy_date && (() => {
                    const startDay = new Date(order.buy_date + 'T00:00:00+08:00').getTime();
                    const nowBJStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
                    const nowDay = new Date(nowBJStr + 'T00:00:00+08:00').getTime();
                    const days = nowDay < startDay ? 0 : Math.floor((nowDay - startDay) / (1000 * 60 * 60 * 24)) + 1;
                    return <span> ({days}天)</span>;
                  })()}
                </div>
                <div className="text-sm font-semibold" style={{ color: TXT_PRI, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontVariantNumeric: 'tabular-nums' }}>
                  {order.buy_date ? fmtDate(order.buy_date) : '--'}
                </div>
              </>
            )}
          </div>
        )}
        {!isStockCard && isOptionCard && (
          // 期权卡片：总投入（权利金单价xd7张数）
          <div className="text-right" style={{ flex: 1 }}>
            <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>总投入 (U)</div>
            <div className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW, whiteSpace: 'nowrap' }}>
              {optPremiumTotal !== null ? fmt(optPremiumTotal, 0) : '--'}
            </div>
          </div>
        )}
        {!isStockCard && (
          // 期权卡片展示可点开的浮盈；融资付息订单同步披露权利金和利息口径。
          <div className="text-right" style={{ flex: 1, minWidth: 0 }}>
            <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>
              浮动盈亏 (U)
            </div>
            {isOptionCard ? (
              isSelfFundedOption && optCurrentValue !== null ? (
                <SelfFundedOptionPnlDisclosure
                  optionMarkPrice={optMarkPrice}
                  quantity={qty}
                  currentValue={optCurrentValue}
                  color="#F5E9FF"
                  textShadow={TXT_SHADOW}
                  className="text-sm font-semibold"
                  maximumFractionDigits={0}
                  unit="U"
                />
              ) : optCurrentValue !== null && optPremiumTotal !== null && optionFloatPnl !== null ? (
                <FinancedOptionPnlDisclosure
                  optionMarkPrice={optMarkPrice}
                  quantity={qty}
                  currentValue={optCurrentValue}
                  premiumTotal={optPremiumTotal}
                  floatPnl={optionFloatPnl}
                  isShort={optIsShort}
                  collateralValue={collateralValue}
                  accruedInterest={silverAccruedInterestU}
                  settledInterest={silverPaidInterestU}
                  color={pnlColor}
                  textShadow={TXT_SHADOW}
                  className="text-sm font-semibold"
                  maximumFractionDigits={0}
                  unit="U"
                />
              ) : (
                <div className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW, whiteSpace: 'nowrap' }}>
                  {displayInputs.frozen && optMarkPrice === null ? '未保存结算合约价' : '--'}
                </div>
              )
            ) : (order as any).order_fill_status === 'pending' ? (
              <div className="text-sm font-semibold" style={{ color: '#F97316', textShadow: TXT_SHADOW, whiteSpace: 'nowrap' }}>挂单中</div>
            ) : (
              <div className="text-sm font-semibold" style={{ color: pnlColor, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW, whiteSpace: 'nowrap' }}>
                {floatPnl !== null
                  ? `${floatPnl >= 0 ? '+' : ''}${fmt(floatPnl, 0)}${floatPct !== null ? ` (${floatPct >= 0 ? '+' : ''}${floatPct.toFixed(2)}%)` : ''}`
                  : '--'}
              </div>
            )}
          </div>
        )}
        {/* 股票类：利息居右（行3） */}
        {isStockCard ? (
          <div className="text-right" style={{ flex: 1 }}>
            <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>利息</div>
            <div className="text-sm" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
              {rateAbs ? `${(parseFloat(rateAbs) / 12).toFixed(2)}%` : '--'}
            </div>
          </div>
        ) : isOptionCard ? null : (
          // 数字币类：担保资产居右（期权订单不显示）
          <div className="text-right" style={{ flex: '0 0 auto', marginLeft: 8 }}>
            <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>
              担保资产{(order as any).collateral_share_mode !== 'self' && collateralAssets.length > 0 && collateralAssets.length === 1 ? ` (${collateralAssets[0].coin})` : ''}
            </div>
            <div className="text-sm font-semibold" style={{ color: (order as any).collateral_share_mode === 'self' ? '#A80000' : TXT_PRI }}>
              {(order as any).collateral_share_mode === 'self'
                ? '共享担保'
                : collateralAssets.length > 0
                  ? collateralAssets.length === 1
                    ? `${formatCoinQtyFunder(collateralAssets[0].qty, collateralAssets[0].coin)} ${collateralAssets[0].coin === 'CNY' ? '元' : collateralAssets[0].coin}`
                    : collateralAssets.map((c, i) => <div key={i}>{formatCoinQtyFunder(c.qty, c.coin)} {c.coin === 'CNY' ? '元' : c.coin}</div>)
                  : '--'}
            </div>
          </div>
        )}
      </div>

      {/* ── 行4：期权专属——时间价值 / 内在价值 / 总价值 ── */}
      {isOptionCard && (() => {
        const optQty = qty > 0 ? qty : 0;
        // 单张内在价值
        const intrinsicPerUnit = optStrike !== null && liveP !== null
          ? Math.max(0, optIsCall ? (liveP - optStrike) : (optStrike - liveP))
          : null;
        // 单张时间价值
        const timeValuePerUnit = optMarkPrice != null && intrinsicPerUnit != null
          ? optMarkPrice - intrinsicPerUnit
          : null;
        // 单张总价值
        const totalPerUnit = optMarkPrice;
        // 总计
        const intrinsicTotal = intrinsicPerUnit !== null && optQty > 0 ? intrinsicPerUnit * optQty : null;
        const timeValueTotal = timeValuePerUnit !== null && optQty > 0 ? timeValuePerUnit * optQty : null;
        const totalValue = totalPerUnit !== null && optQty > 0 ? totalPerUnit * optQty : null;
        return (
          <div className="flex gap-0 px-5" style={{ fontFamily: SL_NUM_FONT, paddingTop: '5px', paddingBottom: '6px', borderTop: `1px solid ${DIVIDER}` }}>
            {/* 时间价值 */}
            <div style={{ flex: '0 0 40%' }}>
              <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>时间价值 (U)</div>
              <div className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
                {timeValuePerUnit !== null ? fmt(timeValuePerUnit, 2) : '--'}
              </div>
              <div className="text-[10px]" style={{ color: TXT_DIM, fontVariantNumeric: 'tabular-nums' }}>
                {timeValueTotal !== null ? `×${fmt(optQty, 2)}=${fmt(timeValueTotal, 0)}` : ''}
              </div>
            </div>
            {/* 内在价值 */}
            <div className="text-right" style={{ flex: 1 }}>
              <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>内在价值 (U)</div>
              <div className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
                {intrinsicPerUnit !== null ? fmt(intrinsicPerUnit, 2) : '--'}
              </div>
              <div className="text-[10px]" style={{ color: TXT_DIM, fontVariantNumeric: 'tabular-nums' }}>
                {intrinsicTotal !== null ? `×${fmt(optQty, 2)}=${fmt(intrinsicTotal, 0)}` : ''}
              </div>
            </div>
            {/* 总价值 */}
            <div className="text-right" style={{ flex: 1 }}>
              <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>总价值 (U)</div>
              <div className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
                {totalPerUnit !== null ? fmt(totalPerUnit, 2) : '--'}
              </div>
              <div className="text-[10px]" style={{ color: TXT_DIM, fontVariantNumeric: 'tabular-nums' }}>
                {totalValue !== null ? `×${fmt(optQty, 2)}=${fmt(totalValue, 0)}` : ''}
              </div>
            </div>
          </div>
        );
      })()}

      {(registeredCommissionDisplay || (order.paidTotal != null && (registeredPaidDisplay.nativeFallback || !Number.isFinite(paidRowValue)))) && (
        <div className="px-4 py-2 space-y-1 text-xs" style={{ borderTop: `1px solid ${DIVIDER}` }}>
          {order.paidTotal != null && (registeredPaidDisplay.nativeFallback || !Number.isFinite(paidRowValue)) && <div className="flex justify-between gap-2"><span style={{ color: TXT_SEC }}>已结利息（原登记）</span><span style={{ color: TXT_PRI }}>{fmt(paidRowValue, 2)} {paidRowUnit}</span></div>}
          {registeredCommissionDisplay && <div className="flex justify-between gap-2"><span style={{ color: TXT_SEC }}>已登记分成</span><span style={{ color: TXT_PRI }}>{fmt(registeredCommissionDisplay.value, 2)} {getFunderRegisteredCurrencyUnit(registeredCommissionDisplay.currency)}</span></div>}
        </div>
      )}
      {/* ── Tab栏：详情 | 备注 ── */}
      <div className="flex" style={{ borderTop: `1px solid ${DIVIDER}` }}>
        <button
          className="flex-1 flex items-center justify-center gap-1 py-2 relative"
          style={{ background: feeExpanded ? 'rgba(0,0,0,0.03)' : 'transparent' }}
          onClick={() => toggleTab('detail')}
        >
          <span style={{ color: feeExpanded ? TXT_PRI : TXT_DIM, fontSize: '0.7rem', fontWeight: feeExpanded ? 600 : 400 }}>详情</span>
          {feeExpanded
            ? <ChevronUp className="w-3 h-3" style={{ color: TXT_DIM }} />
            : <ChevronDown className="w-3 h-3" style={{ color: TXT_DIM }} />}
          {/* 不顶天立地的垂直分隔线 */}
          <span style={{ position: 'absolute', right: 0, top: '20%', height: '60%', width: 1, background: DIVIDER }} />
        </button>
        <div
          className="relative flex-1 flex items-center justify-center gap-1 py-0.5"
          style={{ background: noteExpanded ? 'rgba(0,0,0,0.03)' : 'transparent' }}
        >
          <button
            type="button"
            className="absolute inset-0"
            onClick={() => toggleTab('note')}
            aria-label={noteExpanded ? '收起备注' : '展开备注'}
          />
          <span className="relative pointer-events-none" style={{ color: noteExpanded ? TXT_PRI : TXT_DIM, fontSize: '0.7rem', fontWeight: noteExpanded ? 600 : 400 }}>备注</span>
          {(() => { const cnt = parseNotes(order.public_note || '').length; return cnt > 0 ? <span className="relative pointer-events-none" style={{ color: TXT_DIM, fontSize: '0.65rem' }}>({cnt})</span> : null; })()}
          {noteExpanded
            ? <ChevronUp className="relative pointer-events-none w-3 h-3" style={{ color: TXT_DIM }} />
            : <ChevronDown className="relative pointer-events-none w-3 h-3" style={{ color: TXT_DIM }} />}
        </div>
      </div>

      {feeExpanded && (() => {
        const interestBase = order.interest_base ? parseFloat(order.interest_base) : 0;
        // 参考手续费按费率（‰）计算；计息基数为空时回退使用订单金额。
        const feeBase = interestBase > 0 ? interestBase : (parseFloat(order.amount || '0') || 0);
        const referenceTradingFee = showTradingFee ? feeBase * tradingFeeRatePerMille / 1000 : 0;
        const payableTradingFee = referenceTradingFee * (tradingFeeStatus === 'paid' ? 0 : tradingFeeStatus === 'half_paid' ? 0.5 : 1);
        // 计息基数单位按 interest_base_currency 判断
        const baseUnit2 = (order.interest_base_currency || 'USDT') === 'CNY' ? '元' : 'u';
        // 天数算法与 hook 一致：北京时间自然日，开始日算第1天
        const calcDays = (startDateStr: string, endTs: number): number => {
          // 直接用 startDateStr 构造北京时间零点，避免 toISOString() 转 UTC 导致日期偏移
          const startDay = new Date(startDateStr + 'T00:00:00+08:00').getTime();
          // 用 toLocaleString 获取北京时间日期字符串，再构造北京时间零点
          const endDateBJStr = new Date(endTs).toLocaleString('sv', { timeZone: 'Asia/Shanghai' }).slice(0, 10);
          const endDay = new Date(endDateBJStr + 'T00:00:00+08:00').getTime();
          return Math.max(0, Math.floor((endDay - startDay) / (1000 * 60 * 60 * 24)) + 1);
        };
        if (isOptionCard) {
          // 期权卡片详情：展示 P&L 曲线 + 最大亏损/盈利 + 希腊字母
          const d = optionDisplayQuote;
          const fmtG = (v: any, dp = 4) => { const number = readFunderHistoricalNumber(v); return number !== null ? number.toFixed(dp) : '--'; };
          const historicalIv = readFunderHistoricalNumber(d?.iv);
          const loadingVal = <span style={{ color: TXT_DIM }}>--</span>;

          // 计算 P&L 曲线数据
          const optStrikeNum = _optInfo?.strikePrice ? Number(_optInfo.strikePrice) : null;
          const optPremiumNum = optionPremiumUsdt;
          const optQtyNum = _optInfo?.buyQty ? parseFloat(_optInfo.buyQty) : 1;
          const optDirRaw = _optInfo?.direction || 'long_call';
          const optContractType: 'call' | 'put' = optDirRaw.includes('put') ? 'put' : 'call';
          const optDirection: 'long' | 'short' = optDirRaw.startsWith('short') ? 'short' : 'long';
          const isLong = optDirection === 'long';
          const isCall = optContractType === 'call';

          const payoffData = (() => {
            if (!optStrikeNum || !optPremiumNum) return [];
            // X轴范围：与期权分析总览完全一致，固定 1200~4000
            const minP = 1200;
            const maxP = 4000;
            return calcExpiryPnL([{
              id: 0, label: '', color: '#a855f7',
              strikePrice: optStrikeNum,
              entryPrice: optPremiumNum, // 权利金单价（U/张）
              quantity: optQtyNum,
              contractType: optContractType,
              direction: optDirection,
              expiryDate: _optInfo?.exerciseDate || '',
            }], [minP, maxP], 100);
          })();

          // 最大亏损 / 最大盈利
          // 最大亏损 = 权利金总额（单价 xd7 张数）
          const optPremiumTotal2 = optPremiumNum != null ? optPremiumNum * optQtyNum : null;
          const maxLoss = isLong ? (optPremiumTotal2 != null ? Math.round(optPremiumTotal2) : null) : null;
          let maxProfit: number | null | '无限' = null;
          if (isLong && optStrikeNum != null && optPremiumTotal2 != null) {
            maxProfit = isCall ? '无限' : Math.round(optStrikeNum * optQtyNum - optPremiumTotal2);
          } else if (!isLong && optPremiumTotal2 != null) {
            maxProfit = Math.round(optPremiumTotal2);
          }

          return (
            <div className="text-[10px]">

              {/* 第1行：最大亏损 / 最大盈利 / IV —— 3列网格 */}
              <div className="grid grid-cols-3 gap-0 px-4 py-2" style={{ borderBottom: `1px solid ${DIVIDER}`, background: 'rgba(0,0,0,0.15)' }}>
                <div>
                  <div className="text-[9px] mb-0.5" style={{ color: TXT_SEC }}>最大亏损</div>
                  <div className="text-xs font-semibold" style={{ color: '#0ECB81', fontVariantNumeric: 'tabular-nums' }}>
                    {isLong ? (maxLoss != null ? `-${maxLoss.toLocaleString()}` : '--') : <span style={{ fontSize: '0.65rem' }}>无限</span>}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-[9px] mb-0.5" style={{ color: TXT_SEC }}>最大盈利</div>
                  <div className="text-xs font-semibold" style={{ color: '#F6465D', fontVariantNumeric: 'tabular-nums' }}>
                    {maxProfit === '无限' ? <span style={{ fontSize: '0.65rem' }}>无限</span> : maxProfit != null ? `+${(maxProfit as number).toLocaleString()}` : '--'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] mb-0.5" style={{ color: TXT_SEC }}>IV 波动率</div>
                  <div className="text-xs font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                    {historicalIv !== null ? `${(historicalIv * 100).toFixed(1)}%` : '--'}
                  </div>
                </div>
              </div>

              {/* 第2行： Delta / Gamma / Theta / Vega —— 4列网格 */}
              {historicalGreeksMissing ? (
                <details className="px-4 py-2" style={{ color: TXT_SEC }}>
                  <summary className="cursor-pointer">历史 Greeks 未保存</summary>
                  <p className="mt-1">结算时未保存有效 Greeks，不使用当前行情补历史。</p>
                </details>
              ) : <div className="grid grid-cols-4 gap-0 px-4 py-2" style={{ borderBottom: `1px solid ${DIVIDER}` }}>
                <div>
                  <div className="text-[9px] mb-0.5" style={{ color: TXT_SEC }}>Delta</div>
                  <div className="text-xs font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>{d ? fmtG(d.delta) : '--'}</div>
                </div>
                <div className="text-center">
                  <div className="text-[9px] mb-0.5" style={{ color: TXT_SEC }}>Gamma</div>
                  <div className="text-xs font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>{d ? fmtG(d.gamma) : '--'}</div>
                </div>
                <div className="text-center">
                  <div className="text-[9px] mb-0.5" style={{ color: TXT_SEC }}>Theta</div>
                  <div className="text-xs font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>{d ? fmtG(d.theta) : '--'}</div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] mb-0.5" style={{ color: TXT_SEC }}>Vega</div>
                  <div className="text-xs font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>{d ? fmtG(d.vega) : '--'}</div>
                </div>
              </div>}

              {/* P&L 曲线图 */}
              {payoffData.length > 1 && optStrikeNum && (
                <OptionPnlCanvas
                  data={payoffData}
                  strikePrice={optStrikeNum}
                  currentPrice={liveP ?? undefined}
                />
              )}

              {greeksResult.error && (
                <div className="px-4 pt-1" style={{ color: '#DC2626', fontSize: '0.65rem' }}>数据获取失败</div>
              )}
            </div>
          );
        }
        return (
          <div className="px-4 pb-3 space-y-1.5 text-[10px]">
            <div className="flex justify-between">
              <span style={{ color: TXT_SEC }}>计息基数</span>
              <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                {buyPrice > 0 && qty > 0
                  ? `${fmt(buyPrice, 0)}(U) × ${fmt(qty, qty % 1 === 0 ? 0 : 2)}(${coin}) = ${fmt(interestBase, 0)} ${baseUnit2}`
                  : interestBase ? `${fmt(interestBase, 0)} ${baseUnit2}` : '--'
                }
              </span>
            </div>
            {order.interest_start_date && (() => {
              const startD = new Date(order.interest_start_date + 'T00:00:00+08:00');
              const interestEndAt = resolveFunderInterestEndDate(order);
              const endD = interestEndAt ? new Date(interestEndAt) : new Date();
              const toBeijing = (d: Date) => new Date(d.getTime() + (8 * 60 - (-d.getTimezoneOffset())) * 60000);
              const s = toBeijing(startD);
              const e = toBeijing(endD);
              const fmtBJ = (d: Date) => `${String(d.getFullYear()).slice(2)}年${d.getMonth()+1}月${d.getDate()}日`;
              const days = calcDays(order.interest_start_date, endD.getTime());
              // 还没到开仓日（结束日 < 开始日），显示「未开始」
              const notStarted = endD.getTime() < startD.getTime();
              return (
                <div className="flex justify-between">
                  <span style={{ color: TXT_SEC }}>计息日期{order.interest_payment_type ? `（${({'monthly_pre':'月付先付','monthly_post':'月付后付','semi_pre':'半年付先付','semi_post':'半年付后付','annual_pre':'年付先付','annual_post':'年付后付','end_post':'结束后付','monthly_prepaid':'月付先付','monthly_postpaid':'月付后付','quarterly':'季付','maturity':'到期付','profit_post':'盈利后付','profit_pre':'盈利先付'} as any)[order.interest_payment_type] || order.interest_payment_type}）` : ''}</span>
                  <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>{notStarted ? `${fmtBJ(s)} 未开始` : `${fmtBJ(s)} ~ ${fmtBJ(e)}  ${days}天`}</span>
                </div>
              );
            })()}
            <div className="flex justify-between items-center">
              <span style={{ color: TXT_SEC }}>待付利息{rateAbs ? `（年化${rateAbs}%）` : ''}</span>
              <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                {rateAbs && interestBase > 0 ? (() => {
                  const interestEndAt = resolveFunderInterestEndDate(order);
                  const endTs = interestEndAt ? new Date(interestEndAt).getTime() : Date.now();
                  const days = order.interest_start_date ? calcDays(order.interest_start_date, endTs) : null;
                  return (
                    <>
                      <span style={{ color: TXT_PRI }}>{fmt(interestBase, 0)}×{rateAbs}%÷365{days != null ? `×${days}天` : ''} = </span>
                      <span style={{ color: TXT_PRI }}>{displayAccrued > 0 ? '-' : ''}{fmt(displayAccrued, 2)} {interestUnit}</span>
                    </>
                  );
                })() : <span style={{ color: TXT_PRI }}>{displayAccrued > 0 ? '-' : ''}{fmt(displayAccrued, 2)} {interestUnit}</span>}
              </span>
            </div>
            {/* 52号账本：仅在订单控制区开启“手续费”后显示参考手续费 */}
            {showTradingFee && (
              <div className="flex justify-between items-center">
                <span style={{ color: TXT_SEC }}>参考手续费 ({tradingFeeRatePerMille}‰)</span>
                <span className="flex items-center gap-1.5" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                  <span>{referenceTradingFee > 0 ? '-' : ''}{fmt(referenceTradingFee, 2)} {interestUnit}</span>
                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold" style={{
                    background: tradingFeeStatus === 'paid' ? '#DCFCE7' : tradingFeeStatus === 'half_paid' ? '#FEF3C7' : '#FEE2E2',
                    color: tradingFeeStatus === 'paid' ? '#15803D' : tradingFeeStatus === 'half_paid' ? '#B45309' : '#B91C1C',
                  }}>{tradingFeeStatusLabel}</span>
                </span>
              </div>
            )}
            {/* 已结利息：始终显示 */}
            <div className="flex justify-between items-center">
              <span className="flex items-center gap-1" style={{ color: TXT_SEC }}>
                已结利息
                <button
                  type="button"
                  onClick={e => { e.stopPropagation(); if (isFC2977 && _parsedCollateralSource) { setShowInterestDetail(true); } else { setShowInterestHistory(true); } }}
                  className="w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 text-[9px] font-bold leading-none"
                  style={{ background: '#8B6914', color: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.18)' }}
                >!</button>
              </span>
              <span className="flex flex-col items-end" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                <span>{Number.isFinite(paidRowValue) && paidRowValue > 0 ? '+' : ''}{fmt(paidRowValue, 2)} {paidRowUnit}</span>
                {approxPaidMode !== 'hidden' && (
                  <span className="text-[10px]" style={{ color: TXT_DIM }}>≈{fmt(approxPaidValue, 2)} {approxPaidUnit}</span>
                )}
              </span>
            </div>
            {periodInterestTotal && (
              <div className="flex justify-between items-center">
                <span style={{ color: TXT_SEC }}>{periodInterestTotal.label}</span>
                <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                  {periodInterestTotal.value >= 0 ? '+' : ''}{fmt(periodInterestTotal.value, 2)} {interestUnit}
                </span>
              </div>
            )}
            {/* 合计待付 = 待付利息 + 手续费 - 已结利息 */}
            {(() => {
              // 已付50%或100%的手续费不再计入本次待付合计。
              const gross = displayAccrued + payableTradingFee;
              const net = gross - displayPaid;
              return (
                <div className="flex justify-between" style={{ borderTop: `1px solid ${DIVIDER}`, paddingTop: 4, marginTop: 4 }}>
                  <span style={{ color: TXT_SEC }}>合计待付</span>
                  <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {net > 0 ? '-' : ''}{fmt(Math.abs(net), 2)} {interestUnit}
                  </span>
                </div>
              );
            })()}
            {/* 担保资产行（股票类订单，非共享模式） */}
            {isStockCard && !isSharedMode && (
              <div className="flex justify-between items-start" style={{ borderTop: `1px solid ${DIVIDER}`, paddingTop: 4, marginTop: 4 }}>
                <span className="flex items-center gap-1" style={{ color: TXT_SEC }}>
                  担保资产
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); setShowCollateralInfo(true); }}
                    className="w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 text-[9px] font-bold leading-none"
                    style={{ backgroundColor: '#8B6914', color: '#FFFFFF', border: 'none', cursor: 'pointer', lineHeight: 1, boxShadow: '0 1px 2px rgba(0,0,0,0.3)' }}
                  >!</button>
                </span>
                {isFC2977 ? (
                  externalCollateralReadError ? <span className="text-xs text-red-600">37号担保数据读取失败</span> : fc2977FinalGapU !== null ? (
                    <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <span style={{ backgroundColor: 'rgba(60,35,0,0.75)', color: '#F5C842', fontSize: '0.55rem', padding: '1.5px 5px', borderRadius: 8, fontWeight: 700, lineHeight: 1.2 }}>{fc2977FinalGapU >= 0 ? '余' : '缺'}</span>
                      <span style={{ color: TXT_PRI }}>{Math.abs(fc2977FinalGapU).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} U</span>
                    </span>
                  ) : (
                    <span style={{ color: TXT_DIM, fontSize: '0.75rem' }}>加载中...</span>
                  )
                ) : collateralAssets.length > 0 ? (
                  <div className="text-right" style={{ color: TXT_PRI }}>
                    {collateralAssets.map((c, i) => <div key={i}>{c.qty} {c.coin}</div>)}
                  </div>
                ) : (
                  <span style={{ color: TXT_DIM, fontSize: '0.75rem' }}>暂无 <span style={{ color: '#F59E0B', fontWeight: 700 }}>!</span></span>
                )}
              </div>
            )}
            {/* 保证金率行：只有显式选择37号比例引用时，才显示37号“剩余保证金占基数比”。 */}
            {cardDisplayConfig.marginRate === true && hasExternalMarginRateReference && isStockCard && !isSharedMode && (
              <div className="flex justify-between items-center" style={{ borderTop: `1px solid ${DIVIDER}`, paddingTop: 4, marginTop: 4 }}>
                <span style={{ color: TXT_SEC }}>保证金率</span>
                {externalMarginRateReadError ? <span className="text-xs text-red-600">37号担保数据读取失败</span> : referencedMarginRatePct !== null ? (
                  <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: TXT_PRI }}>
                    {referencedMarginRatePct >= 0 ? '+' : '-'}{Math.abs(referencedMarginRatePct).toFixed(1)}%
                  </span>
                ) : (
                  <span style={{ color: TXT_DIM, fontSize: '0.75rem' }}>--</span>
                )}
              </div>
            )}
            {/* 共享担保标记行（共享担保模式才显示） */}
            {cardDisplayConfig.collateral !== false && isSharedMode && (
              <>
                {/* 共享担保缺口弹窗 */}
                {showCollateralInfo && (
                  <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowCollateralInfo(false)}>
                    <div className="rounded-2xl p-5 mx-4 w-full max-w-xs overflow-y-auto" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)', maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-bold" style={{ color: '#1A2340' }}>担保缺口计算说明</span>
                        <button onClick={() => setShowCollateralInfo(false)} className="text-gray-400 text-lg leading-none">×</button>
                      </div>
                      <div className="text-xs space-y-2.5" style={{ color: '#4B5563' }}>
                        {/* ①② 总计风险敞口 + 保证金比例：与订单模式使用同一口径 */}
                        {sharedPoolInfo && (() => {
                          // 共享池缺口由服务端按订单逐笔统一计算：借出本金时只计本金负债，
                          // 未借出时才计标的浮盈亏。前端不得用实时市值再次扣本金。
                          const totalRequired = Number((sharedPoolInfo as any).totalCollateralRequired);
                          const totalColl = Number((sharedPoolInfo as any).totalCollateralValue ?? 0);
                          const diff = Number((sharedPoolInfo as any).totalGap);
                          const allHaveGap = Number.isFinite(totalRequired) && Number.isFinite(totalColl) && Number.isFinite(diff);
                          const totalBuyValue = (sharedPoolInfo as any).totalBuyValue ?? 0;
                          const marginRatio = totalBuyValue > 0 ? (diff / totalBuyValue) * 100 : null;
                          const diffColor = diff < 0 ? '#16A34A' : '#DC2626';
                          const ratioColor = marginRatio === null ? '#9CA3AF' : (marginRatio < 0 ? '#16A34A' : '#DC2626');
                          return (
                            <>
                              <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                <div className="font-semibold mb-1" style={{ color: '#374151' }}>① 总计风险敞口</div>
                                <div className="font-mono text-xs mb-1.5" style={{ color: '#6B7280' }}>担保物合计 + 净缺口合计</div>
                                <div className="font-mono text-xs mb-1" style={{ color: '#6B7280' }}>
                                  {allHaveGap
                                    ? <>{formatFunderCollateralPopupAmount(totalColl)} + ({totalRequired >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(totalRequired)}) = <span className="font-bold text-sm" style={{ color: diffColor }}>{diff >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(diff)} u</span></>
                                    : <span style={{ color: '#9CA3AF' }}>订单缺口加载中...</span>}
                                </div>
                              </div>
                              <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                <div className="font-semibold mb-1" style={{ color: '#374151' }}>② 保证金比例</div>
                                <div className="font-mono text-xs mb-1.5" style={{ color: '#6B7280' }}>风险敞口 ÷ 总订单买入价値</div>
                                <div className="font-mono text-xs mb-1" style={{ color: '#6B7280' }}>
                                  {allHaveGap
                                    ? <>{diff >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(diff)} ÷ {formatFunderCollateralPopupAmount(totalBuyValue)} = <span className="font-bold text-sm" style={{ color: ratioColor }}>{marginRatio !== null ? `${marginRatio >= 0 ? '+' : ''}${marginRatio.toFixed(2)}%` : '--'}</span></>
                                    : <span style={{ color: '#9CA3AF' }}>订单缺口加载中...</span>}
                                </div>
                                <div className="text-xs" style={{ color: '#9CA3AF' }}>总买入价値 {formatFunderCollateralPopupAmount(totalBuyValue)} u（各订单买入价 × 数量之和，不随币价变动）</div>
                              </div>
                            </>
                          );
                        })()}

                        {/* ③ 共享订单缺口汇总 */}
                        <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                          <FunderSharedHoldingSectionHeading />
                          {sharedPoolInfo ? (
                            <>
                              <div className="space-y-0">
                                {((sharedPoolInfo as any).orders ?? []).map((o: any, _idx: number, _arr: any[]) => {
                                  const isCoinNativeCollateral = o.collateralRiskFormula === 'coin_native_collateral';
                                  const gap = Number(o.collateralRequired);
                                  const gapKnown = Number.isFinite(gap);
                                  return (
                                    <div key={o.orderId} className="flex justify-between items-center py-1" style={_idx < _arr.length - 1 ? { borderBottom: '1px dashed #E5E7EB' } : undefined}>
                                      <div>
                                        <span className="mr-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none" style={{ backgroundColor: '#E5E7EB', color: '#4B5563' }}>{_idx + 1}</span>
                                        <button type="button" onClick={() => setClickedOrderNo(o.orderNo)} className="font-mono font-medium underline underline-offset-2 cursor-pointer" style={{ color: '#1A56DB', background: 'none', border: 'none', padding: 0 }}>{o.orderNo}</button>
                                        <FunderCollateralAssetTypeBadge assetType={o.assetType} />
                                        {isCoinNativeCollateral && <span className="ml-1.5 inline-flex items-center rounded-sm bg-blue-600 px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-white whitespace-nowrap" title="币本位担保：利息与订单盈亏不计入本项">除息</span>}
                                        <span className="ml-1.5 text-xs" style={{ color: '#9CA3AF' }}>{getFunderOrderAssetQuantityLabel(o, findFunderCollateralPopupSourceOrder(sharedPoolInfo, o))}</span>
                                      </div>
                                      <div className="text-right">
                                        {gapKnown
                                          ? <span className="font-mono font-semibold" style={{ color: gap >= 0 ? '#DC2626' : '#16A34A' }}>{gap >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(gap)} u</span>
                                          : <span className="font-mono" style={{ color: '#9CA3AF' }}>计算中...</span>}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              {(() => {
                                const totalRequired = Number((sharedPoolInfo as any).totalCollateralRequired);
                                const allKnown = Number.isFinite(totalRequired);
                                return (
                                  <div className="mt-2 pt-1.5 flex justify-between font-semibold" style={{ borderTop: '1px solid #E5E7EB' }}>
                                    <span style={{ color: '#374151' }}>合计持仓差额</span>
                                    {allKnown
                                      ? <span className="font-mono" style={{ color: totalRequired >= 0 ? '#DC2626' : '#16A34A' }}>{totalRequired >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(totalRequired)} u</span>
                                      : <span className="font-mono" style={{ color: '#9CA3AF' }}>计算中...</span>}
                                  </div>
                                );
                              })()}
                            </>
                          ) : <div className="text-gray-400">加载中...</div>}
                        </div>
                        {/* ④ 共享担保物汇总 */}
                        <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                          <FunderSharedCollateralSectionHeading />
                          {sharedPoolInfo ? (
                            <>
                              <div className="space-y-0">
                                {((sharedPoolInfo as any).orders ?? []).map((o: any, idx: number, arr: any[]) => {
                                  const collateralAssets = Array.isArray(o.collateralAssets) ? o.collateralAssets : [];
                                  const collateralItems = collateralAssets.map((asset: any) => {
                                    const coin = String(asset?.coin || '').trim().toUpperCase();
                                    const qty = String(asset?.qty ?? asset?.amount ?? '').trim();
                                    const quantity = Number(qty);
                                    const priceU = ['CNY', 'RMB', '人民币'].includes(coin)
                                      ? 1 / cnyRate
                                      : ['USDT', 'USDC', 'USDE', 'USD', 'DAI'].includes(coin)
                                        ? 1
                                        : Number(livePrices[coin as CoinType] ?? NaN);
                                    const valueU = Number.isFinite(quantity) && Number.isFinite(priceU) && priceU > 0
                                      ? quantity * priceU
                                      : null;
                                    return { coin, qty, valueU };
                                  });
                                  const primaryCollateral = collateralItems.slice().sort((a: { valueU: number | null }, b: { valueU: number | null }) => (b.valueU ?? -Infinity) - (a.valueU ?? -Infinity))[0];
                                  return (
                                      <div key={o.orderId} className="flex justify-between items-center gap-2 py-1" style={idx < arr.length - 1 ? { borderBottom: '1px dashed #E5E7EB' } : undefined}>
                                      <div className="min-w-0 flex flex-wrap items-baseline">
                                        <span className="mr-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none" style={{ backgroundColor: '#E5E7EB', color: '#4B5563' }}>{idx + 1}</span>
                                        <button
                                          type="button"
                                          onClick={() => setClickedOrderNo(o.orderNo)}
                                          className="font-mono underline underline-offset-2 cursor-pointer shrink-0"
                                          style={{ color: '#1A56DB', border: 'none', background: 'transparent', padding: 0 }}
                                        >{o.orderNo}</button>
                                        <FunderCollateralAssetTypeBadge assetType={o.assetType} />
                                        {o.collateralRiskFormula === 'coin_native_collateral' && <span className="ml-1.5 inline-flex items-center rounded-sm bg-blue-600 px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-white whitespace-nowrap" title="币本位担保：利息与订单盈亏不计入本项">除息</span>}
                                        {collateralItems.length > 1 ? (
                                          <button
                                            type="button"
                                            onClick={() => setCollateralDetail({ orderNo: String(o.orderNo), assets: collateralItems })}
                                            className="ml-1.5 text-xs cursor-pointer"
                                            style={{ color: '#9CA3AF', border: 'none', borderBottom: '1px dashed #9CA3AF', background: 'transparent', padding: 0 }}
                                            title="查看全部担保物"
                                          >
                                            {primaryCollateral?.coin || '担保物'}{primaryCollateral?.qty ? ` × ${formatFunderCollateralPopupQuantity(primaryCollateral.coin, primaryCollateral.qty)}` : ''} ···
                                          </button>
                                        ) : collateralItems.length === 1
                                          ? <span className="ml-1.5 text-xs" style={{ color: '#9CA3AF' }}>{primaryCollateral?.coin || '担保物'}{primaryCollateral?.qty ? ` × ${formatFunderCollateralPopupQuantity(primaryCollateral.coin, primaryCollateral.qty)}` : ''}</span>
                                          : <span className="ml-1.5 text-xs" style={{ color: '#9CA3AF' }}>无担保物</span>}
                                      </div>
                                      <span className="font-mono font-semibold shrink-0" style={{ color: '#DC2626' }}>{collateralAssets.length > 0 && o.collateralValue > 0 ? `+${formatFunderCollateralPopupAmount(o.collateralValue)} u` : '0 u'}</span>
                                    </div>
                                  );
                                })}
                              </div>
                              <div className="mt-2 pt-1.5 flex justify-between font-semibold" style={{ borderTop: '1px solid #E5E7EB' }}>
                                <span style={{ color: '#374151' }}>合计担保物价値</span>
                                <span className="font-mono" style={{ color: '#DC2626' }}>+{formatFunderCollateralPopupAmount(((sharedPoolInfo as any).totalCollateralValue ?? 0))} u</span>
                              </div>
                            </>
                          ) : <div className="text-gray-400">加载中...</div>}
                        </div>
                        {/* ⑤ 非共享担保订单：单独容器，绝不计入第④项共享担保 */}
                        {nonSharedOwnerOrders.length > 0 && (
                          <div className="mt-2 p-2.5 rounded-lg" style={{ background: '#F7F7F8', border: '1px solid #E5E7EB' }}>
                            <div className="font-semibold mb-1" style={{ color: '#374151' }}>⑤ 非共享担保订单</div>
                            <div className="mb-2 text-xs" style={{ color: '#9CA3AF' }}>以下订单独立计算，不计入共享担保合计</div>
                            <div className="space-y-1.5">
                              {nonSharedOwnerOrders.map((nonSharedOrder: any, index: number) => {
                                const assetType = nonSharedOrder.assetType ?? nonSharedOrder.asset_type;
                                const orderNo = nonSharedOrder.orderNo ?? nonSharedOrder.order_no;
                                const assetQuantityLabel = getFunderOrderAssetQuantityLabel(nonSharedOrder, findFunderCollateralPopupSourceOrder(sharedPoolInfo, nonSharedOrder));
                                const gap = readConfirmedExposureGap(nonSharedOrder.collateralGap);
                                const gapLabel = gap !== null ? `${gap >= 0 ? '+' : ''}${formatFunderCollateralPopupAmount(gap)} u` : '加载中...';
                                return <div key={nonSharedOrder.orderId ?? nonSharedOrder.id} className="flex items-center justify-between gap-2">
                                  <div className="min-w-0 flex-1">
                                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none" style={{ backgroundColor: '#E5E7EB', color: '#4B5563' }}>{index + 1}</span>
                                    <button type="button" onClick={() => setClickedOrderNo(orderNo)} className="font-mono underline underline-offset-2 cursor-pointer truncate" style={{ color: '#1A56DB', border: 'none', background: 'transparent', padding: 0 }}>{orderNo}</button>
                                    <FunderCollateralAssetTypeBadge assetType={assetType} />
                                    {nonSharedOrder.collateralRiskFormula === 'coin_native_collateral' && <span className="ml-1.5 inline-flex items-center rounded-sm bg-blue-600 px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-white whitespace-nowrap" title="币本位担保：利息与订单盈亏不计入本项">除息</span>}
                                    <span className="text-xs shrink-0" style={{ color: '#9CA3AF' }}>{assetQuantityLabel}</span>
                                  </div>
                                  <span className="font-mono font-semibold shrink-0" style={{ color: gap === null ? '#9CA3AF' : gap < 0 ? '#16A34A' : '#DC2626' }}>{gapLabel}</span>
                                </div>;
                              })}
                            </div>
                            <div className="mt-2 pt-1.5 flex justify-between gap-3 font-semibold text-xs" style={{ borderTop: '1px dashed #D1D5DB' }}>
                              <span style={{ color: '#6B7280' }}>非共享订单担保缺口合计（不计入共享担保）</span>
                              {nonSharedGapReady
                                ? <span className="font-mono shrink-0" style={{ color: nonSharedGapTotal < 0 ? '#16A34A' : '#DC2626' }}>{nonSharedGapTotal >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(nonSharedGapTotal)} u</span>
                                : <span className="font-mono shrink-0" style={{ color: '#9CA3AF' }}>加载中...</span>}
                            </div>
                          </div>
                        )}
                        {/* 共享担保计算说明：与订单模式保持一致 */}
                        <FunderSharedCollateralCalculationNotes />

                        {/* 已在弹窗顶部按订单模式统一展示总计风险敞口与保证金比例，隐藏旧的重复计算区。 */}
                        {false && sharedPoolInfo && (() => {
                          const orders = (sharedPoolInfo as any).orders ?? [];
                          let totalRequired = 0; let allHaveGap = true;
                          for (const o of orders) {
                            const oQty = Number(o.quantity ?? 0); const oPrincipal = Number(o.principal ?? 0);
                            const oCoin = (o.coin || '').toUpperCase();
                            const isCNYr = oCoin === 'CNY';
                            const oLiveP = livePrices[oCoin as CoinType] ?? (o.currentPrice !== null ? Number(o.currentPrice) : null);
                            if (!isCNYr && oLiveP === null) { allHaveGap = false; continue; }
                            const oCurrentValueR = isCNYr ? oQty / cnyRate : oLiveP! * oQty;
                            const oPrincipalUR = isCNYr ? oPrincipal / cnyRate : oPrincipal;
                            const oPendingInterestR = isCNYr ? Number(o.pendingInterest ?? 0) / cnyRate : Number(o.pendingInterest ?? 0);
                            const oPrincipalLentOutR = o.principalLentOut === true || o.principalLentOut === 1;
                            totalRequired += oCurrentValueR - oPrincipalUR - oPendingInterestR - (oPrincipalLentOutR ? oPrincipalUR : 0);
                          }
                          const totalColl = (sharedPoolInfo as any).totalCollateralValue ?? 0;
                          const totalBuyValue = (sharedPoolInfo as any).totalBuyValue ?? 0;
                          const diff = totalColl + totalRequired;
                          const diffColor = diff < 0 ? '#16A34A' : '#DC2626';
                          const marginRatio = totalBuyValue > 0 ? (diff / totalBuyValue) * 100 : null;
                          const ratioColor = marginRatio === null ? '#9CA3AF' : (marginRatio < 0 ? '#16A34A' : '#DC2626');
                          return (
                            <>
                              <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                <div className="font-semibold mb-1" style={{ color: '#374151' }}>③ 总计风险敎口</div>
                                <div className="font-mono text-xs mb-1" style={{ color: '#6B7280' }}>担保物合计 + 净缺口合计</div>
                                <div className="font-mono text-xs" style={{ color: '#6B7280' }}>
                                  {allHaveGap
                                    ? <>{formatFunderCollateralPopupAmount(totalColl)} + ({totalRequired >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(totalRequired)}) = <span className="font-bold text-sm" style={{ color: diffColor }}>{diff >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(diff)} u</span></>
                                    : <span style={{ color: '#9CA3AF' }}>订单缺口加载中...</span>}
                                </div>
                              </div>
                              <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                <div className="font-semibold mb-1" style={{ color: '#374151' }}>④ 保证金比例</div>
                                <div className="font-mono text-xs mb-1.5" style={{ color: '#6B7280' }}>风险敎口 ÷ 总订单买入价値</div>
                                <div className="font-mono text-xs mb-1" style={{ color: '#6B7280' }}>
                                  {allHaveGap
                                    ? <>{diff >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(diff)} ÷ {formatFunderCollateralPopupAmount(totalBuyValue)} = <span className="font-bold text-sm" style={{ color: ratioColor }}>{marginRatio !== null ? `${marginRatio >= 0 ? '+' : ''}${marginRatio.toFixed(2)}%` : '--'}</span></>
                                    : <span style={{ color: '#9CA3AF' }}>订单缺口加载中...</span>}
                                </div>
                                <div className="text-xs" style={{ color: '#9CA3AF' }}>总买入价値 {formatFunderCollateralPopupAmount(totalBuyValue)} u（各订单买入价 × 数量之和，不随币价变动）</div>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                )}
                <div className="flex justify-between" style={{ marginTop: 6 }}>
                  <span className="flex items-center gap-1" style={{ color: TXT_SEC }}>
                    担保资产
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); setShowCollateralInfo(true); }}
                      className="w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 text-[9px] font-bold leading-none"
                      style={{ backgroundColor: '#E5E7EB', color: '#6B7280', border: 'none', cursor: 'pointer', lineHeight: 1 }}
                    >!</button>
                  </span>
                  <span className="font-semibold" style={{ color: '#A80000' }}>共享担保</span>
                </div>
              </>
            )}
            {/* 非共享担保：担保货币 / 担保总值 / 担保缺口 */}
            {cardDisplayConfig.collateral !== false && !isSharedMode && !isStockCard && (collateralAssets.length > 0 || hasExternalCollateral) && (
              <>
                {hasExternalCollateral && (
                  <div className="flex justify-between" style={{ marginTop: 6 }}>
                    <span className="flex items-center gap-1" style={{ color: TXT_SEC }}>37号引用担保</span>
                    <span style={{ color: TXT_PRI }}>{getDisplayMode(order, 'externalCollateralValueDisplay', 'CNY') === 'CNY' ? `${formatFxEstimate(fc2977CollateralValueCny, 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元` : fc2977CollateralValueU === null ? unknownEstimateText : `≈ ${formatFxEstimate(fc2977CollateralValueU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u`}</span>
                  </div>
                )}
                {collateralAssets.map((a, idx) => (
                  <div key={idx}>
                    <div className="flex justify-between" style={{ marginTop: 6 }}>
                      <span className="flex items-center gap-1" style={{ color: TXT_SEC }}>
                        {(a as any).source === 'wallet' ? '钱包冻结担保' : (collateralAssets.length > 1 ? `手工担保${idx + 1}` : '手工担保')}
                      </span>
                      <span style={{ color: TXT_PRI }}>{parseFloat(a.qty).toLocaleString()} {a.coin === 'CNY' ? '元' : a.coin}</span>
                    </div>
                    {collateralItemValues[idx] !== null && (
                      <div className="flex justify-between">
                        <span></span>
                        <span style={{ color: TXT_SEC }}>≈ {(collateralItemValues[idx] as number).toLocaleString(undefined, { maximumFractionDigits: 2 })} u</span>
                      </div>
                    )}
                  </div>
                ))}
                {(hasExternalCollateral || collateralAssets.length > 1) && cardCollateralTotalApprox !== 'hidden' && (
                  <div className="flex justify-between" style={{ marginTop: 4 }}>
                    <span style={{ color: TXT_SEC }}>{hasExternalCollateral ? '担保总值（合并）' : '担保总值'}</span>
                    <span style={{ color: TXT_PRI }}>{combinedCollateralValueU !== null
                      ? (cardCollateralTotalApprox === 'CNY'
                        ? `≈ ${formatFxEstimate((combinedCollateralValueU * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元`
                        : `≈ ${combinedCollateralValueU.toLocaleString(undefined, { maximumFractionDigits: 2 })} u`)
                      : '实时价加载中...'}</span>
                  </div>
                )}
                <div className="flex justify-between" style={{ marginTop: 4 }}>
                  <span className="flex items-center gap-1" style={{ color: TXT_SEC }}>
                    担保缺口
                    <button type="button" onClick={e => { e.stopPropagation(); setShowCollateralInfo(true); }}
                      className="w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 text-[9px] font-bold leading-none"
                      style={{ backgroundColor: '#E5E7EB', color: '#6B7280', border: 'none', cursor: 'pointer', lineHeight: 1 }}>!</button>
                  </span>
                  <span className="inline-block text-right leading-tight" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {finalExposureGapU === null ? <span className="block text-[10px]" style={{ color: TXT_SEC }}>加载中...</span> : <><span className="block">{isSufficient ? '+' : '-'}{formatFunderCollateralGap(Math.abs(finalExposureGapU))} u</span>
                    {cardCollateralGapApprox !== 'hidden' && (
                      <span className="block mt-0.5 text-[10px] font-medium" style={{ color: '#9CA3AF' }}>≈ {cardCollateralGapApprox === 'CNY'
                        ? `${formatFxEstimate((finalExposureGapU * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元`
                        : `${finalExposureGapU.toLocaleString(undefined, { maximumFractionDigits: 2 })} u`}</span>
                    )}</>}
                  </span>
                </div>
                {showCollateralInfo && (
                  <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowCollateralInfo(false)}>
                    <div className="rounded-2xl p-5 mx-4 w-full max-w-xs" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-bold" style={{ color: '#1A2340' }}>担保缺口计算说明</span>
                        <button onClick={() => setShowCollateralInfo(false)} className="text-gray-400 text-lg leading-none">×</button>
                      </div>
                      <div className="text-xs space-y-2" style={{ color: '#4B5563' }}>
                        {isSelfFundedOption ? (
                          <>
                            <div>自有资产期权：担保缺口只采用期权实时价值，不扣权利金、不叠加利息或担保物</div>
                            <div className="font-mono p-2 rounded" style={{ background: '#F9FAFB' }}>
                              = {(optCurrentValue ?? 0).toFixed(2)}（期权标记价 × 持有张数） = <strong style={{ color: '#16A34A' }}>+{(finalExposureGapU ?? 0).toFixed(2)} u</strong>
                            </div>
                          </>
                        ) : cardUsesCoinNativeCollateral ? (
                          <>
                            <div>币本位担保：只计真实担保物；订单盈亏与正负利息均固定为 0</div>
                            <div className="font-mono p-2 rounded" style={{ background: '#F9FAFB' }}>
                              = {finalExposureGapU === null ? '---' : formatFunderCollateralGap(finalExposureGapU)}（真实担保物） + 0.00（订单盈亏；利息暂不计入） = <strong style={{ color: isSufficient ? '#16A34A' : '#DC2626' }}>{finalExposureGapU === null ? '加载中...' : `${finalExposureGapU >= 0 ? '+' : ''}${formatFunderCollateralGap(finalExposureGapU)} u`}</strong>
                            </div>
                          </>
                        ) : (
                          <>
                            <div>担保缺口 = 担保总值 + 浮动盈亏 − 待结利息 + 已结利息</div>
                            <div className="font-mono p-2 rounded" style={{ background: '#F9FAFB' }}>
                              = {combinedCollateralValueU === null ? '---' : combinedCollateralValueU.toFixed(2)}
                              {(hasExternalCollateral ? fc2977FloatingPnlU : floatPnl) !== null ? ` + (${(hasExternalCollateral ? fc2977FloatingPnlU! : floatPnl!) >= 0 ? '+' : ''}${(hasExternalCollateral ? fc2977FloatingPnlU! : floatPnl!).toFixed(2)})` : ' + ---'}
                              {` − ${formatFxEstimate(displayAccrued, 'toFixed', 2)}`}
                              {` + ${formatFxEstimate(displayPaid, 'toFixed', 2)}`}
                              {` = `}
                              <strong style={{ color: isSufficient ? '#16A34A' : '#DC2626' }}>{finalExposureGapU === null ? '加载中...' : `${finalExposureGapU >= 0 ? '+' : ''}${formatFunderCollateralGap(finalExposureGapU)} u`}</strong>
                            </div>
                          </>
                        )}
                        <div style={{ color: '#9CA3AF' }}>正数表示担保充足，负数表示担保缺口</div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })()}
      {/* 担保资产专属弹窗 —— 动态联动外部账本担保物 */}
      {hasExternalCollateral && _parsedCollateralSource && showCollateralInfo && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowCollateralInfo(false)}>
          <div className="rounded-2xl p-5 mx-4 w-full max-w-xs overflow-y-auto" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)', maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold" style={{ color: '#1A2340' }}>{_parsedCollateralSource.tagName}</span>
              <button onClick={() => setShowCollateralInfo(false)} className="text-gray-400 text-lg leading-none">×</button>
            </div>
            {displayInputs.frozen ? <div className="text-xs text-amber-700 py-4">订单已结清，担保数据使用保存的历史快照，不再读取当前37号明细。</div> : <RightMarginDetail ledgerId={_parsedCollateralSource.ledgerId} tagName={externalCollateralTagName} reference52={reference52} />}
          </div>
        </div>
      )}
      {/* ── 已结利息详情弹窗 ── */}
      {showInterestHistory && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowInterestHistory(false)}>
          <div className="rounded-2xl p-5 mx-4 w-full max-w-xs overflow-y-auto" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)', maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold" style={{ color: '#1A2340' }}>已结利息记录</span>
              <button onClick={() => setShowInterestHistory(false)} className="text-gray-400 text-lg leading-none">×</button>
            </div>
            {(!interestPaymentsData || (interestPaymentsData as any[]).length === 0) ? (
              <div className="text-center py-6 text-gray-400 text-sm">暂无结息记录</div>
            ) : (
              <div className="space-y-2">
                {(interestPaymentsData as any[]).map((p: any, i: number) => (
                  <div key={i} className="flex justify-between items-start py-1.5" style={{ borderBottom: '1px solid #F3F4F6' }}>
                    <div>
                      <div className="text-xs" style={{ color: '#6B7280' }}>{p.pay_date ? String(p.pay_date).slice(0, 10) : '--'}</div>
                      {p.note && <div className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>{p.note}</div>}
                    </div>
                    <div className="text-sm font-semibold" style={{ color: '#16A34A' }}>+{parseFloat(p.amount || '0').toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {p.currency || interestUnit}</div>
                  </div>
                ))}
                <div className="flex justify-between items-center pt-2">
                  <span className="text-xs" style={{ color: '#6B7280' }}>共 {(interestPaymentsData as any[]).length} 笔</span>
                  <span className="text-sm font-bold" style={{ color: '#1A2340' }}>合计 +{(interestPaymentsData as any[]).reduce((s: number, p: any) => s + parseFloat(p.amount || '0'), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {interestUnit}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {showInterestDetail && isFC2977 && _parsedCollateralSource && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowInterestDetail(false)}>
          <div className="rounded-2xl p-5 mx-4 w-full max-w-xs overflow-y-auto" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)', maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold" style={{ color: '#1A2340' }}>利息明细 · {(_parsedCollateralSource as any).interestTagName || _parsedCollateralSource.tagName}</span>
              <button onClick={() => setShowInterestDetail(false)} className="text-gray-400 text-lg leading-none">×</button>
            </div>
            {displayInputs.frozen ? <div className="text-xs text-amber-700 py-4">订单已结清，利息数据使用保存的历史快照，不再读取当前37号明细。</div> : <RightInterestDetail
              ledgerId={_parsedCollateralSource.ledgerId}
              tagName={(_parsedCollateralSource as any).interestTagName || _parsedCollateralSource.tagName}
              reference52={reference52}
            />}
          </div>
        </div>
      )}
      {/* ── 备注展开区 ── */}
      {noteExpanded && (
        <div className="px-4 pb-3 pt-2 text-xs" style={{ borderTop: `1px dashed ${DIVIDER}`, position: 'relative', zIndex: 2 }} onClick={e => e.stopPropagation()}>
          {noteItems.length === 0 && noteEditingIdx === null && (
            <div style={{ color: TXT_DIM }} className="py-1">暂无备注</div>
          )}
          {noteItems.map((note, idx) => (
            <div key={idx}>
              {idx > 0 && <div style={{ borderTop: `1px solid ${DIVIDER}` }} className="my-1.5" />}
              {noteEditingIdx === idx ? (
                <div className="flex items-center gap-1 py-0.5">
                  <input
                    autoFocus
                    className="flex-1 text-xs border rounded px-1.5 py-0.5 outline-none"
                    style={{ borderColor: '#C7D7FF', color: '#1A2340', minWidth: 0 }}
                    value={noteEditValue}
                    onChange={e => setNoteEditValue(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        if (!noteEditValue.trim()) return;
                        saveNoteItems(noteItems.map((n, i) => i === idx ? { ...n, text: noteEditValue.trim() } : n));
                        setNoteEditingIdx(null);
                      }
                      if (e.key === 'Escape') { setNoteEditingIdx(null); if (!note.text) setNoteItems(noteItems.filter((_, i) => i !== idx)); }
                    }}
                    placeholder="输入备注..."
                    maxLength={200}
                  />
                  <button
                    onClick={() => {
                      if (!noteEditValue.trim()) return;
                      saveNoteItems(noteItems.map((n, i) => i === idx ? { ...n, text: noteEditValue.trim() } : n));
                      setNoteEditingIdx(null);
                    }}
                    disabled={noteSaving}
                    className="shrink-0 text-xs px-2 py-0.5 rounded"
                    style={{ background: '#3B82F6', color: '#fff' }}
                  >{noteSaving ? '...' : '保存'}</button>
                  <button
                    onClick={() => { setNoteEditingIdx(null); if (!note.text) setNoteItems(noteItems.filter((_, i) => i !== idx)); }}
                    className="shrink-0 text-xs px-1.5 py-0.5 rounded"
                    style={{ background: '#F3F4F6', color: '#6B7280' }}
                  >取消</button>
                </div>
              ) : (
                <div className="flex gap-2 py-0.5">
                  <div className="shrink-0 self-start mt-0.5">
                    {(() => {
                      const avatarUrl = note.userAvatar || (note.userId ? (membersData as any[])?.find((m: any) => m.userId === note.userId)?.avatar : null);
                      const ownerMember = !note.userId ? (membersData as any[])?.find((m: any) => m.role === 'owner') : null;
                      const finalAvatar = avatarUrl || (!note.userId ? ownerMember?.avatar : null);
                      const name = note.userName || (!note.userId ? (ownerMember?.username || ownerMember?.nickname || '') : '');
                      if (finalAvatar) return <img src={finalAvatar} alt="" className="w-6 h-6 rounded-full object-cover" style={{ border: `1px solid ${DIVIDER}` }} />;
                      if (!name) return <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ backgroundColor: '#E5E7EB' }}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>;
                      const initials = name.slice(0, 1).toUpperCase();
                      const colors = ['#6366F1','#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6'];
                      const color = colors[name.charCodeAt(0) % colors.length] || '#6366F1';
                      return <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white" style={{ backgroundColor: color }}>{initials}</div>;
                    })()}
                  </div>
                  <div className="flex-1 min-w-0">
                    {note.time && <div className="text-[10px] mb-0.5" style={{ color: TXT_DIM }}>{formatNoteTime(note.time)}</div>}
                    <div className="break-all" style={{ color: TXT_PRI, fontSize: '11px', lineHeight: '1.5' }}>{note.text}</div>
                  </div>
                  <div className="shrink-0 flex flex-row gap-1.5 self-start mt-0.5 items-center">
                    <button
                      type="button"
                      onClick={() => copyFunderNoteText(note.text)}
                      className="p-1 rounded"
                      style={{ background: 'transparent', color: TXT_PRI, border: `1px solid ${TXT_PRI}` }}
                      title="复制备注"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    {!isSettledCard && canManageNoteItem(note) && <>
                    {/* 编辑图标 */}
                    <button
                      type="button"
                      onClick={() => { setNoteEditingIdx(idx); setNoteEditValue(note.text); setNoteDeleteConfirmIdx(null); }}
                      className="p-1 rounded"
                      style={{ background: 'transparent', color: TXT_PRI, border: `1px solid ${TXT_PRI}` }}
                      title="编辑"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                    </button>
                    {/* 删除：两次确认 */}
                    {noteDeleteConfirmIdx === idx ? (
                      <button
                        type="button"
                        onClick={() => { saveNoteItems(noteItems.filter((_, i) => i !== idx)); setNoteDeleteConfirmIdx(null); }}
                        className="p-1 rounded text-[10px] font-bold px-1.5"
                        style={{ background: 'transparent', color: TXT_PRI, border: `1px solid ${TXT_PRI}` }}
                        title="再次点击确认删除"
                      >确认?</button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setNoteDeleteConfirmIdx(idx)}
                        className="p-1 rounded"
                        style={{ background: 'transparent', color: TXT_PRI, border: `1px solid ${TXT_PRI}` }}
                        title="删除"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                      </button>
                    )}
                    </>}
                  </div>
                </div>
              )}
            </div>
          ))}
          <div style={{ borderTop: noteItems.length > 0 ? `1px solid ${DIVIDER}` : 'none' }} className="mt-1 pt-1">
            <button
              type="button"
              onClick={() => {
                const newItems = [...noteItems, { text: '', time: new Date().toISOString(), userId: currentUser?.id, userName: currentUser?.username || currentUser?.name, userAvatar: currentUser?.avatar }];
                setNoteItems(newItems);
                setNoteEditingIdx(newItems.length - 1);
                setNoteEditValue('');
              }}
              className="flex items-center gap-1"
              style={{ color: TXT_PRI }}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
              <span style={{ fontSize: '11px' }}>添加备注</span>
            </button>
          </div>
        </div>
      )}

      {/* 第二层弹窗：卡片模式的共享担保订单号以订单模式打开详情 */}
      {clickedOrderNo && clickedOrder && (
        <div className="fixed inset-0 z-[220] flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setClickedOrderNo(null)}>
          <div className="w-full max-w-lg bg-white rounded-t-2xl overflow-y-auto" style={{ maxHeight: '85vh' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <span className="text-sm font-bold" style={{ color: '#1A2340' }}>{clickedOrderNo} 订单详情</span>
              <button type="button" onClick={() => setClickedOrderNo(null)} className="text-gray-400 text-xl leading-none">×</button>
            </div>
            <div className="pb-4">
              <FunderOrderCard
                order={clickedOrder}
                livePrices={livePrices}
                priceDirection={priceDirection}
                currentUser={currentUser}
                isAdmin={false}
                membersData={membersData}
                ledgerId={ledgerId}
                previewMode={true}
                allOrders={allOrders}
              />
            </div>
          </div>
        </div>
      )}
      {collateralDetail && (
        <div className="fixed inset-0 z-[230] flex items-center justify-center px-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setCollateralDetail(null)}>
          <div className="w-full max-w-md max-h-[80vh] overflow-y-auto bg-white rounded-2xl px-4 pt-4 pb-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3" style={{ borderBottom: '1px solid #E5E7EB' }}>
              <div>
                <div className="text-sm font-bold" style={{ color: '#1A2340' }}>{collateralDetail.orderNo} 担保物详情</div>
                <div className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>按实时市值从高到低展示</div>
              </div>
              <button type="button" onClick={() => setCollateralDetail(null)} className="text-gray-400 text-xl leading-none">×</button>
            </div>
            <div className="py-2 space-y-1.5">
              {collateralDetail.assets.slice().sort((a, b) => (b.valueU ?? -Infinity) - (a.valueU ?? -Infinity)).map((asset, index) => (
                <div key={`${asset.coin}-${index}`} className="flex items-center justify-between py-1.5">
                  <span className="font-mono text-sm" style={{ color: '#374151' }}>{asset.coin || '未知资产'}{asset.qty ? ` × ${formatFunderCollateralPopupQuantity(asset.coin, asset.qty)}` : ''}</span>
                  <span className="font-mono text-sm font-semibold" style={{ color: '#DC2626' }}>{asset.valueU === null ? '实时价加载中' : `≈ ${formatFunderCollateralPopupAmount(asset.valueU)} u`}</span>
                </div>
              ))}
            </div>
            {(() => {
              const allKnown = collateralDetail.assets.every(asset => asset.valueU !== null);
              const totalValue = collateralDetail.assets.reduce((sum, asset) => sum + (asset.valueU ?? 0), 0);
              return <div className="pt-3 flex items-center justify-between font-semibold" style={{ borderTop: '1px solid #E5E7EB' }}>
                <span style={{ color: '#374151' }}>担保物合计</span>
                <span className="font-mono" style={{ color: '#DC2626' }}>{allKnown ? `≈ ${formatFunderCollateralPopupAmount(totalValue)} u` : '实时价加载中'}</span>
              </div>;
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 银色铭牌·收益型（出借方）────────────────────────────────────────────────
// 适用于 interest_rate_annual 为正数的订单（jennypu 等出借方）
// 突出应收利息，展开区分利息块和担保物块

export function FunderLenderCardSilver({
  order,
  livePrices: sourceLivePrices,
  priceDirection = {},
  cnyRate: sourceCnyRate,
  membersData = [],
  ledgerId,
  currentUser,
  isAdmin = false,
  onExposureGapChange,
  onchainProofDraft = null,
}: FunderOrderCardV2Props) {
  const displayInputs = getFunderCardDisplayInputs(order, sourceLivePrices, sourceCnyRate);
  const { livePrices, cnyRate } = displayInputs;
  const unknownEstimateText = getFunderUnknownEstimateText(displayInputs.frozen, cnyRate);
  const formatFxEstimate = createFunderDisplayFormatter(displayInputs.frozen, cnyRate);
  const cardExportRef = useRef<HTMLDivElement>(null);
  const allowImageDownload = isAdmin || getBooleanDisplayFlag(order, 'allowUserImageDownload', true);
  const [activeTab, setActiveTab] = useState<'detail' | 'note' | null>(null);
  const feeExpanded = activeTab === 'detail';
  const noteExpanded = activeTab === 'note';
  const toggleTab = (tab: 'detail' | 'note') => setActiveTab(v => v === tab ? null : tab);
  // 备注相关 state
  const [noteItems, setNoteItems] = useState(() => parseNotes(order.public_note || ''));
  const [noteEditingIdx, setNoteEditingIdx] = useState<number | null>(null);
  const [noteEditValue, setNoteEditValue] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  // 当order.public_note从服务器加载完成后同步更新noteItems
  useEffect(() => {
    setNoteItems(parseNotes(order.public_note || ''));
  }, [order.public_note]);
  const updateNoteM = trpc.ledger.funderUpdatePublicNote.useMutation();
  const saveNoteItems = async (newItems: ReturnType<typeof parseNotes>) => {
    if (!ledgerId) { toast.error('账本ID缺失，无法保存备注'); return; }
    setNoteSaving(true);
    try {
      const raw = JSON.stringify(selectFunderNotesForScope(newItems, funderNoteScope(_lnParticipantUserId)));
      const saved = await updateNoteM.mutateAsync({ id: order.id as number, ledgerId, publicNote: raw, participantUserId: _lnParticipantUserId });
      const canonical = resolveSavedFunderNote(saved);
      setNoteItems(parseNotes(canonical));
      order.public_note = canonical;
      toast.success('备注已保存');
    } catch (e: any) {
      toast.error('备注保存失败：' + (e?.message || '未知错误'));
    } finally { setNoteSaving(false); }
  };
  const [showInterestHistory, setShowInterestHistory] = useState(false);
  const [showCollateralInfo, setShowCollateralInfo] = useState(false);
  const _lnHasParticipantView = !!(order as any).participantInfo || !!(order as any)._isParticipant || !!(order as any)._fromFunder || (order as any).order_perspective === 'other';
  const _lnParticipantRole = String((order as any).participantInfo?.role || '');
  const _lnParticipantId = Number((order as any).participantInfo?.userId || (order as any).participantInfo?.user_id || 0);
  const _lnOwnerId = Number((order as any).user_id || 0);
  const _lnIsParticipantOrder = _lnHasParticipantView && _lnParticipantId > 0
    && (_lnParticipantId !== _lnOwnerId || _lnParticipantRole !== 'owner');
  const _lnIsOtherPerspective = String((order as any).order_perspective || 'self') === 'other';
  const _lnParticipantUserId = _lnIsParticipantOrder ? _lnParticipantId : undefined;
  const interestHistoryQuery = trpc.ledger.funderGetInterestPayments.useQuery(
    { ledgerId: ledgerId ?? 0, orderId: order.id as number, participantUserId: _lnParticipantUserId },
    { enabled: showInterestHistory && !!ledgerId, staleTime: 0 }
  );
  // 共享担保池查询仅适用于归属为本人的订单；参与者与「他人」订单均不得进入。
  const orderShareMode = (_lnIsParticipantOrder || _lnIsOtherPerspective) ? 'none' : (order as any).collateral_share_mode;
  const isSharedMode = orderShareMode === 'self';
  const sharedCollateralViewUserId = Number(order.user_id);
  const { data: sharedPoolInfo } = trpc.ledger.funderGetSharedCollateralPool.useQuery(
    { ledgerId: ledgerId ?? 0, userId: sharedCollateralViewUserId },
    {
      // 完整共享池只在打开担保说明后读取，避免卡片列表并发请求。
      enabled: !!ledgerId && isSharedMode && showCollateralInfo,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    }
  );

  // 37号外部担保：正利率收息卡片也必须与订单模式、负利率卡片读取同一份标签数据。
  const _lnParsedCollateralSource = useMemo(() => {
    try {
      const raw = (order as any).collateral_source;
      if (!raw) return null;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (parsed?.ledgerId && parsed?.tagName) {
        return parsed as {
          ledgerId: number;
          tagName: string;
          collateralTagName?: string;
          useCollateral?: boolean;
          floatingPnlTagName?: string;
          useFloatingPnl?: boolean;
          interestTagName?: string;
          floatingPnlCalculationMode?: 'raw_net_pnl' | 'initial_minus_latest' | 'leveraged_net_pnl';
        };
      }
    } catch {}
    return null;
  }, [(order as any).collateral_source]);
  // ln与借入卡解析同一个保存的collateral_source，不能授权另一份临时来源。
  const reference52UserId = Number(order.joint_segment_owner_user_id || order._jointSnapshotUserId || _lnParticipantId || _lnOwnerId || 0);
  const reference52: Ledger37OrderReferenceScope | undefined = Number(ledgerId ?? order.ledger_id) === 52
    && Number(_lnParsedCollateralSource?.ledgerId) === 37 && Number.isInteger(Number(order.id)) && Number(order.id) > 0
    && Number.isInteger(reference52UserId) && reference52UserId > 0
    ? { orderId: Number(order.id), userId: reference52UserId }
    : undefined;
  const reference52Input = reference52 ? { reference52 } : {};
  const lnExternalCollateralTagName = Number(_lnParsedCollateralSource?.ledgerId) !== 37 || _lnParsedCollateralSource?.useCollateral === false
    ? ''
    : String(_lnParsedCollateralSource?.collateralTagName || _lnParsedCollateralSource?.tagName || '').trim();
  const hasExternalCollateral = !!lnExternalCollateralTagName;
  const lnExternalFloatingPnlCalculationMode = _lnParsedCollateralSource?.floatingPnlCalculationMode === 'leveraged_net_pnl'
    ? 'leveraged_net_pnl'
    : 'raw_net_pnl';
  const { data: _lnExtTagConfigLive, error: collateralConfigError } = trpc.ledger.getTagConfig.useQuery(
    { ledgerId: _lnParsedCollateralSource?.ledgerId ?? 0, tagName: lnExternalCollateralTagName, ...reference52Input },
    { enabled: !displayInputs.frozen && hasExternalCollateral, staleTime: 3000 }
  );
  const _lnExtTagConfig = displayInputs.frozen ? getFunderFrozenExternalTag(displayInputs, lnExternalCollateralTagName)?.config : _lnExtTagConfigLive;
  const { data: _lnExtTagSummaryLive, error: collateralSummaryError } = (trpc.ledger as any).getTagSummary.useQuery(
    { ledgerId: _lnParsedCollateralSource?.ledgerId ?? 0, tagName: lnExternalCollateralTagName, ...reference52Input },
    { enabled: !displayInputs.frozen && hasExternalCollateral, staleTime: 3000 }
  );
  const _lnExtTagSummary = displayInputs.frozen ? getFunderFrozenExternalTag(displayInputs, lnExternalCollateralTagName)?.summary : _lnExtTagSummaryLive;
  const { data: _lnExtCollateralValuationLive, error: collateralValuationError } = (trpc.ledger as any).getTagMarginValuation.useQuery(
    { ledgerId: _lnParsedCollateralSource?.ledgerId ?? 0, tagName: lnExternalCollateralTagName, ...reference52Input },
    { enabled: !displayInputs.frozen && hasExternalCollateral, staleTime: 25_000, refetchInterval: 30_000 }
  );
  const externalCollateralReadError = !displayInputs.frozen && hasExternalCollateral && !!(collateralConfigError || collateralSummaryError || collateralValuationError);
  const external37ReadError = externalCollateralReadError;
  const _lnExtCollateralValuation = displayInputs.frozen ? getFunderFrozenExternalTag(displayInputs, lnExternalCollateralTagName)?.marginValuation : _lnExtCollateralValuationLive;
  const { data: _lnExtPricesRaw } = trpc.getCryptoPrices.useQuery(undefined, {
    enabled: !displayInputs.frozen && hasExternalCollateral,
    refetchInterval: 3000,
    staleTime: 2000,
  });
  const { lnExtRemainingMarginU, lnExtCollateralValueU, lnExtFloatingPnlU } = useMemo(() => {
    if (!hasExternalCollateral || !_lnExtTagConfig) {
      return { lnExtRemainingMarginU: null as number | null, lnExtMarginBasePct: null as number | null, lnExtCollateralValueU: null as number | null, lnExtFloatingPnlU: null as number | null };
    }
    const extCnyRate = displayInputs.frozen ? (finitePositive(_lnExtCollateralValuation?.usdtCnyRate) ?? finitePositive(cnyRate) ?? Number.NaN) : (getUsdtCnyRateFromPrices(_lnExtPricesRaw) ?? finitePositive(cnyRate) ?? Number.NaN);
    const externalMarginCny = readConfirmedExposureGap(_lnExtCollateralValuation?.totalCny) ?? Number.NaN;
    const balance = readLedgerTagHoldingValue(_lnExtTagSummary);
    if (balance === null || !Number.isFinite(balance)) {
      return { lnExtRemainingMarginU: null, lnExtMarginBasePct: null, lnExtCollateralValueU: readConfirmedExposureGap(extCnyRate > 0 ? externalMarginCny / extCnyRate : null), lnExtFloatingPnlU: null };
    }
    const initial = Number((_lnExtTagConfig as any).initial_amount || 0);
    const multiplier = Number((_lnExtTagConfig as any).account_multiplier || 1);
    const floatingPnlCny = lnExternalFloatingPnlCalculationMode === 'leveraged_net_pnl'
      ? (balance - initial) * multiplier
      : balance - initial;
    const remainingCny = floatingPnlCny + externalMarginCny;
    const marginBase = Number((_lnExtTagConfig as any).margin_base || 0);
    return {
      lnExtRemainingMarginU: readConfirmedExposureGap(extCnyRate > 0 ? remainingCny / extCnyRate : null),
      lnExtMarginBasePct: readConfirmedExposureGap(marginBase > 0 ? remainingCny / marginBase * 100 : null),
      lnExtCollateralValueU: readConfirmedExposureGap(extCnyRate > 0 ? externalMarginCny / extCnyRate : null),
      lnExtFloatingPnlU: readConfirmedExposureGap(extCnyRate > 0 ? floatingPnlCny / extCnyRate : null),
    };
  }, [hasExternalCollateral, lnExternalFloatingPnlCalculationMode, _lnExtTagConfig, _lnExtTagSummary, _lnExtPricesRaw, _lnExtCollateralValuation, displayInputs.frozen, displayInputs.snapshot, cnyRate]);

  // 期权订单：标的资产以 option_info.coin 为准（此处 isOption 尚未定义，直接用 order.asset_type 判断）
  const _lnIsOpt = order.asset_type === 'crypto_option';
  const _lnOptInfo = (() => { try { const oi = (order as any).option_info; return typeof oi === 'string' ? JSON.parse(oi) : (oi || null); } catch { return null; } })();
  const coin = (_lnIsOpt && _lnOptInfo?.coin ? _lnOptInfo.coin : (order.coin || 'ETH')) as CoinType;
  const qty = _lnIsOpt && _lnOptInfo?.buyQty ? parseFloat(_lnOptInfo.buyQty) : parseFloat(order.buy_quantity || '0');
  const buyPrice = parseFloat(order.buy_price || '0');
  const liveP = livePrices[coin] ?? null;
  const rawAmountCurrency = String((order as any).amount_currency || (order.asset_type === 'stock' ? 'CNY' : 'USDT')).toUpperCase();
  const amountCurrency = rawAmountCurrency === 'U' ? 'USDT' : rawAmountCurrency;
  const storedAmount = parseFloat(order.amount || '0');
  const amountCurrencyPrice = livePrices[amountCurrency as CoinType];
  const storedAmountUsdt = order.asset_type === 'stock'
    ? amountCurrency === 'CNY'
      ? storedAmount / cnyRate
      : amountCurrency === 'USDT'
        ? storedAmount
        : (amountCurrencyPrice && amountCurrencyPrice > 0 ? storedAmount * amountCurrencyPrice : storedAmount)
    : storedAmount;
  const buyPriceUsdt = amountCurrency === 'CNY'
    ? buyPrice / cnyRate
    : amountCurrency === 'USDT'
      ? buyPrice
      : (amountCurrencyPrice && amountCurrencyPrice > 0 ? buyPrice * amountCurrencyPrice : buyPrice);
  const calculatedFinancingDisplayAmount = amountCurrency === 'CNY'
    ? storedAmountUsdt * cnyRate
    : amountCurrency === 'USDT'
      ? storedAmountUsdt
      : (amountCurrencyPrice && amountCurrencyPrice > 0 ? storedAmountUsdt / amountCurrencyPrice : storedAmountUsdt);
  const financingDisplayAmount = getExactFinancingDisplayAmount(order, amountCurrency, calculatedFinancingDisplayAmount);
  const buyQuoteUnit = amountCurrency === 'CNY' ? '元' : amountCurrency === 'USDT' ? 'U' : amountCurrency;

  const lenderDisplayConfig: Record<string, boolean | string> | null = (() => {
    try {
      const raw = order.display_config;
      if (!raw) return null;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch { return null; }
  })();
  const lenderIsSelfFundedOption = _lnIsOpt && (
    lenderDisplayConfig?.assetFundingType === 'self'
    || lenderDisplayConfig?.selfFundedAsset === true
    || lenderDisplayConfig?.selfFundedAsset === 'true'
  );

  // BTC/ETH期权仅在已有可靠合约报价时计算；无报价时不使用标的现货价格替代。
  const optionGreeksSupported = coin === 'BTC' || coin === 'ETH';
  const optionGreeksCurrency = (coin === 'ETH' ? 'ETH' : 'BTC') as 'BTC' | 'ETH';
  const optionPremiumCurrencyRaw = String(_lnOptInfo?.denomination || 'USDT').toUpperCase();
  const optionPremiumCurrency = optionPremiumCurrencyRaw === 'B'
    ? coin
    : optionPremiumCurrencyRaw === 'U'
      ? 'USDT'
      : optionPremiumCurrencyRaw;
  const optionPremiumUnitPrice = livePrices[optionPremiumCurrency as CoinType];
  const optionPremiumUsdt = _lnOptInfo?.premium
    ? optionPremiumCurrency === 'CNY'
      ? parseFloat(_lnOptInfo.premium) / cnyRate
      : optionPremiumCurrency === 'USDT'
        ? parseFloat(_lnOptInfo.premium)
        : (optionPremiumUnitPrice && optionPremiumUnitPrice > 0 ? parseFloat(_lnOptInfo.premium) * optionPremiumUnitPrice : null)
    : null;
  const optionPremiumTotalFromUnit = _lnIsOpt && optionPremiumUsdt !== null && qty > 0
    ? optionPremiumUsdt * qty
    : null;
  const optionPremiumTotal = _lnIsOpt
    ? (storedAmountUsdt > 0 ? storedAmountUsdt : optionPremiumTotalFromUnit)
    : null;
  const optionGreeksResult = useOptionGreeks({
    currency: optionGreeksCurrency,
    exerciseDate: _lnOptInfo?.exerciseDate || '',
    strikePrice: _lnOptInfo?.strikePrice ? Number(_lnOptInfo.strikePrice) : 0,
    direction: (_lnOptInfo?.direction || 'long_call') as 'long_call' | 'long_put' | 'short_call' | 'short_put',
    enabled: !displayInputs.frozen && _lnIsOpt && optionGreeksSupported && !!_lnOptInfo?.exerciseDate && !!_lnOptInfo?.strikePrice,
  });
  // 接口返回的期权标记价统一为USDT/张。
  const optionMarkPrice = displayInputs.frozen ? (readFunderHistoricalOptionQuote(displayInputs.snapshot)?.markPrice ?? null) : (optionGreeksResult.data?.markPrice ?? null);
  const optionCurrentValue = optionMarkPrice !== null && qty > 0 ? optionMarkPrice * qty : null;
  const optionIsShort = _lnOptInfo?.direction === 'short_call' || _lnOptInfo?.direction === 'short_put';
  // 融资付息期权使用合约标记价与权利金成本差额；自有资产期权只显示当前合约价值。
  // 行权价不参与实时浮盈。
  const optionFloatPnl = _lnIsOpt && optionCurrentValue !== null && optionPremiumTotal !== null && optionPremiumTotal > 0
    ? (optionIsShort ? optionPremiumTotal - optionCurrentValue : optionCurrentValue - optionPremiumTotal)
    : null;
  const currentValue = _lnIsOpt
    ? optionCurrentValue
    : getSpotCurrentValueUsdt(coin, qty, liveP, cnyRate, order.asset_type === 'stock');
  const buyValue = _lnIsOpt ? optionPremiumTotal : (qty > 0 && buyPrice > 0 ? qty * buyPriceUsdt : storedAmountUsdt);
  const floatPnl = _lnIsOpt
    ? (lenderIsSelfFundedOption ? optionCurrentValue : optionFloatPnl)
    : (currentValue !== null && buyValue !== null && buyValue > 0
      ? ((optionIsShort ? buyValue - currentValue : currentValue - buyValue))
      : null);
  const floatPct = !lenderIsSelfFundedOption && floatPnl !== null && buyValue !== null && buyValue > 0 ? (floatPnl / buyValue) * 100 : null;
  const dir = priceDirection?.[coin] ?? 'same';
  const isStock = order.asset_type === 'stock';
  const isOption = order.asset_type === 'crypto_option';
  const pnlColor = floatPnl === null ? (isOption ? OPT_TEXT_SEC : SL_TEXT_SEC) : floatPnl >= 0 ? SL_GREEN : SL_RED;
  const priceDiff = liveP !== null && buyPriceUsdt > 0 ? liveP - buyPriceUsdt : null;
  const priceColor = priceDiff === null ? (isOption ? OPT_TEXT_PRI : SL_TEXT_PRI) : priceDiff >= 0 ? SL_GREEN : SL_RED;

  const _isParticipantLn = (order as any).order_perspective === 'other';
  const _participantInterestRateValue = _isParticipantLn ? (order as any).participantInfo?.interestRate : undefined;
  const _hasParticipantInterestRate = _participantInterestRateValue !== undefined && _participantInterestRateValue !== null && _participantInterestRateValue !== '';
  const _participantInterestRate = _hasParticipantInterestRate ? String(_participantInterestRateValue) : '';
  const rateStr = _isParticipantLn && _hasParticipantInterestRate ? _participantInterestRate : getRateStr(order);
  const isNegRate = rateStr.startsWith('-');
  const rateAbs = formatFunderAnnualRate(rateStr);
  const _effectiveInterestBase = _isParticipantLn ? ((order as any).participantInfo?.commissionBase || order.interest_base) : order.interest_base;
  const _effectiveInterestRate = _isParticipantLn && _hasParticipantInterestRate ? _participantInterestRate : order.interest_rate_annual;
  // 参与者已结订单同样使用主订单同步的结息截止日。
  const interestEndAt = resolveFunderInterestEndDate(order);
  const hasInterestEnd = order.status === 'active' || !!interestEndAt;
  const accrued = useAccruedInterestFunder(
    hasInterestEnd ? _effectiveInterestBase : null,
    hasInterestEnd ? _effectiveInterestRate : null,
    hasInterestEnd ? order.interest_start_date : null,
    interestEndAt
  );
  const baseCur = normalizeFunderCurrency(order.interest_base_currency);
  const rateCur = normalizeFunderCurrency(order.interest_rate_currency);
  const interestUnit = rateCur === 'CNY' ? '元' : 'U';
  const baseUnit = baseCur === 'CNY' ? '元' : 'U';
  const convertAccrued = (val: number): number => {
    if (baseCur === rateCur) return val;
    if (baseCur === 'USDT' && rateCur === 'CNY') return val * cnyRate;
    if (baseCur === 'CNY' && rateCur === 'USDT') return val / cnyRate;
    return val;
  };
  const displayAccrued = convertAccrued(accrued);
  const totalPaid = (order as any).paidTotal ? parseFloat((order as any).paidTotal.amount || '0') : 0;
  const displayPaid = convertAccrued(totalPaid);
  const registeredPaidDisplay = getFunderRegisteredPaidDisplay(order.paidTotal, baseCur, displayPaid, rateCur);
  const paidRowValue = registeredPaidDisplay.value;
  const paidRowUnit = getFunderRegisteredCurrencyUnit(registeredPaidDisplay.currency);
  const registeredCommissionDisplay = getFunderRegisteredCommissionDisplay(order);
  const approxInterestMode = getDisplayMode(order, 'approxInterest', 'U');
  const approxInterestValue = approxInterestMode === 'U'
    ? (interestUnit === 'U' ? displayAccrued : displayAccrued / cnyRate)
    : (interestUnit === 'U' ? displayAccrued * cnyRate : displayAccrued);
  const approxInterestUnit = approxInterestMode === 'U' ? 'U' : '元';
  const approxPaidMode = getDisplayMode(order, 'approxPaid', 'U');
  const approxPaidValue = approxPaidMode === 'U'
    ? (interestUnit === 'U' ? displayPaid : displayPaid / cnyRate)
    : (interestUnit === 'U' ? displayPaid * cnyRate : displayPaid);
  const approxPaidUnit = approxPaidMode === 'U' ? 'U' : '元';
  const periodInterestTotal = getPeriodInterestTotal(
    lenderDisplayConfig,
    _effectiveInterestBase,
    _effectiveInterestRate,
    baseCur,
    rateCur,
    cnyRate,
  );

  let collateralAssets: { coin: string; qty: string }[] = [];
  try {
    const rawCA = order.collateral_assets;
    if (rawCA) {
      const parsed = typeof rawCA === 'string' ? JSON.parse(rawCA) : rawCA;
      if (Array.isArray(parsed)) collateralAssets = parsed;
    }
  } catch {}
  collateralAssets = mergeOrderWalletCollateralAssets(order, collateralAssets);

  // 担保价值计算
  const collateralItemValues: (number | null)[] = collateralAssets.map((a) => {
    const qty = Number(a.qty || '0');
    const coin = String(a.coin || '').trim().toUpperCase();
    if (!Number.isFinite(qty)) return null;
    if (['USDT', 'U', 'USDC', 'USDE', 'DAI'].includes(coin)) return qty;
    if (['CNY', 'RMB', '人民币', '元'].includes(coin)) return cnyRate > 0 ? qty / cnyRate : null;
    const p = livePrices[coin as CoinType] ?? null;
    return p !== null && Number.isFinite(p) && p > 0 ? p * qty : null;
  });
  const collateralValueKnown = collateralItemValues.every((v) => v !== null && Number.isFinite(v));
  const collateralValue = collateralValueKnown
    ? collateralItemValues.reduce<number>((s, v) => s + (v ?? 0), 0)
    : null;
  const combinedCollateralValueU = collateralValue === null || (hasExternalCollateral && lnExtCollateralValueU === null)
    ? null
    : collateralValue + (hasExternalCollateral ? (lnExtCollateralValueU ?? 0) : 0);
  // 利息如果是元，需先除以cnyRate换算成U
  const effectiveCnyRate = finitePositive(cnyRate) ?? Number.NaN;
  const accruedInU = interestUnit === '元' ? displayAccrued / effectiveCnyRate : displayAccrued;
  const paidInU = interestUnit === '元' ? displayPaid / effectiveCnyRate : displayPaid;
  const lenderHasExplicitPrincipalLentOut = isPrincipalLentOutForDisplay(order);
  const lenderCollateralRiskFormula = getFunderCollateralRiskFormulaForDisplay(order);
  const lenderUsesPrincipalCoverage = lenderCollateralRiskFormula === 'principal_coverage';
  const lenderUsesFloatingPnl = lenderCollateralRiskFormula === 'floating_pnl';
  const lenderUsesInitialPrincipal = lenderCollateralRiskFormula === 'initial_principal';
  const lenderUsesCoinNativeCollateral = lenderCollateralRiskFormula === 'coin_native_collateral';
  // 担保减值口径扣真实买入价值；买入价缺失时才回退保存金额。
  const lenderCoverageBaseU = readConfirmedExposureGap(buyValue ?? storedAmountUsdt) ?? Number.NaN;
  // 四种口径：担保差值、担保物+浮盈、买入价值全额、初始融资金额。
  // 初始本金始终直接使用订单原始 amount 的统一U值，不读取担保物、行情或浮盈。
  const initialFinancingPrincipalU = Number.isFinite(storedAmountUsdt) && storedAmountUsdt > 0 ? storedAmountUsdt : null;
  const collateralGap = readConfirmedExposureGap(lenderUsesCoinNativeCollateral
    ? collateralValue
    : lenderUsesInitialPrincipal
    ? (initialFinancingPrincipalU === null ? null : -initialFinancingPrincipalU - accruedInU + paidInU)
    : _lnIsOpt
    ? (lenderIsSelfFundedOption
      ? optionCurrentValue
      : (lenderUsesPrincipalCoverage
        ? (collateralValue === null ? null : collateralValue - lenderCoverageBaseU - accruedInU + paidInU)
        : lenderUsesFloatingPnl
          ? (collateralValue === null || floatPnl === null ? null : collateralValue + floatPnl - accruedInU + paidInU)
          : -lenderCoverageBaseU - accruedInU + paidInU))
    : (collateralValue !== null
      ? (lenderUsesPrincipalCoverage
        ? collateralValue - lenderCoverageBaseU - accruedInU + paidInU
        : lenderUsesFloatingPnl
          ? (floatPnl === null ? null : collateralValue + floatPnl - accruedInU + paidInU)
        : -lenderCoverageBaseU - accruedInU + paidInU)
      : null));
  // 外部37号担保物与浮盈按已选口径组合，不能一律当作“浮盈+担保物”。
  const lnExternalFinalGapU = readConfirmedExposureGap(!hasExternalCollateral
    ? null
    : lenderUsesCoinNativeCollateral
      ? combinedCollateralValueU
    : lenderUsesInitialPrincipal
      ? (initialFinancingPrincipalU === null ? null : -initialFinancingPrincipalU - accruedInU + paidInU)
      : lenderUsesPrincipalCoverage
      ? (combinedCollateralValueU === null ? null : combinedCollateralValueU - lenderCoverageBaseU - accruedInU + paidInU)
      : lenderUsesFloatingPnl
        ? (combinedCollateralValueU === null || lnExtFloatingPnlU === null ? null : combinedCollateralValueU + lnExtFloatingPnlU - accruedInU + paidInU)
        : -lenderCoverageBaseU - accruedInU + paidInU);
  const lenderFinalGapU = readConfirmedExposureGap(hasExternalCollateral ? lnExternalFinalGapU : collateralGap);
  useEffect(() => {
    if (!onExposureGapChange || !Number.isFinite(lenderFinalGapU)) return;
    onExposureGapChange(Number(order.id), Number(lenderFinalGapU));
  }, [onExposureGapChange, lenderFinalGapU, order.id]);
  const isSufficient = lenderFinalGapU !== null && lenderFinalGapU >= 0;

  // 读取 display_config 开关（与订单模式一致）
  const dc = lenderDisplayConfig;
  const showField = (key: string) => key === 'marginRate'
    ? dc?.marginRate === true
    : dc ? (dc[key] !== false) : true;
  const lenderConfiguredPrimaryDisplay = dc?.primaryAssetDisplay === 'financing' || dc?.primaryAssetDisplay === 'quantity'
    ? dc.primaryAssetDisplay
    : null;
  const lenderLegacyPrimaryDisplay = dc?.principalLentOutPrimary === 'quantity'
    ? 'quantity'
    : dc?.principalLentOutPrimary === 'principal'
      ? 'financing'
      : (lenderHasExplicitPrincipalLentOut || lenderDisplayConfig?.assetFundingType === 'financing' || isStock || amountCurrency === 'CNY' ? 'financing' : 'quantity');
  const lenderShowsPrincipal = (lenderConfiguredPrimaryDisplay ?? lenderLegacyPrimaryDisplay) === 'financing';
  const lenderFinancingUnit = amountCurrency === 'USDT' ? 'U' : amountCurrency === 'CNY' ? '元' : amountCurrency;
  // 仅用于前端资产标题旁的展示标签，不影响订单、利息或担保计算。
  // 旧订单的 selfFundedAsset 继续视为“自有资产”。
  const assetFundingType = dc?.assetFundingType === 'financing'
    ? 'financing'
    : dc?.assetFundingType === 'self' || dc?.selfFundedAsset === true || dc?.selfFundedAsset === 'true'
      ? 'self'
      // 与编辑器默认值一致：历史空值表示未单独标记，但仍按融资金额展示。
      : 'financing';
  const lenderPrimaryAmountLabel = lenderHasExplicitPrincipalLentOut ? '借出本金' : assetFundingType === 'self' ? '自有资金' : '融资金额';

  // 天数算法与 hook 一致：北京时间自然日，开始日算第1天
  const calcDays = (startDateStr: string, endTs: number): number => {
    // 直接用 startDateStr 构造北京时间零点，避免 toISOString() 转 UTC 导致日期偏移
    const startDay = new Date(startDateStr + 'T00:00:00+08:00').getTime();
    // 用 toLocaleString 获取北京时间日期字符串，再构造北京时间零点
    const endDateBJStr = new Date(endTs).toLocaleString('sv', { timeZone: 'Asia/Shanghai' }).slice(0, 10);
    const endDay = new Date(endDateBJStr + 'T00:00:00+08:00').getTime();
    return Math.max(0, Math.floor((endDay - startDay) / (1000 * 60 * 60 * 24)) + 1);
  };

  const fmt = (v: number | null, digits = 2) =>
    v == null ? '--' : !Number.isFinite(v) ? unknownEstimateText : v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const fmtQty = (v: number | null) =>
    v == null ? '--' : !Number.isFinite(v) ? unknownEstimateText : v % 1 === 0
      ? v.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })
      : v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const rivets = [
    { top: '6px', left: '7px' },
    { top: '6px', right: '7px' },
    { bottom: '6px', left: '7px' },
    { bottom: '6px', right: '7px' },
  ];

  // 本人 / 他人仅决定列表归属；绿色主题仅表达真实参与者身份。
  // 主拥有者加入协作组仅用于独立视图保存，不应被显示为参与者卡片。
  const collaboratorRole = String((order as any).participantInfo?.role || '');
  const collaboratorUserId = Number((order as any).participantInfo?.userId || (order as any).participantInfo?.user_id || 0);
  const isPrimaryOwnerProjection = collaboratorRole === 'owner' && collaboratorUserId > 0 && collaboratorUserId === Number(order.user_id || 0);
  const isOwnerView = collaboratorRole === 'owner' && !isPrimaryOwnerProjection;
  const isParticipant = collaboratorRole !== 'owner' && (!!(order as any).participantInfo || !!(order as any)._isParticipant || !!(order as any)._fromFunder);
  const isSettledCard = order.status === 'settled' || order.status === 'completed';
  const GRN_POSITIVE_COLOR = LN_EARN;  // 暂时恢复原始颜色
  // 动态文字颜色：参与者和期权卡片用白色系列，其他用黑色系列
  const TXT_PRI = (isParticipant || isOption) ? (isParticipant ? GRN_TEXT_PRI : OPT_TEXT_PRI) : SL_TEXT_PRI;
  const TXT_SEC = (isParticipant || isOption) ? (isParticipant ? GRN_TEXT_SEC : OPT_TEXT_SEC) : SL_TEXT_SEC;
  const TXT_DIM = (isParticipant || isOption) ? (isParticipant ? GRN_TEXT_DIM : OPT_TEXT_DIM) : SL_TEXT_DIM;
  const TXT_SHADOW = (isParticipant || isOption) ? (isParticipant ? GRN_TEXT_SHADOW : OPT_TEXT_SHADOW) : SL_TEXT_SHADOW;
  const TXT_SHADOW_LG = (isParticipant || isOption) ? (isParticipant ? GRN_TEXT_SHADOW_LG : OPT_TEXT_SHADOW_LG) : SL_TEXT_SHADOW_LG;
  const DIVIDER = (isParticipant || isOption) ? (isParticipant ? GRN_DIVIDER : OPT_DIVIDER) : SL_DIVIDER;
  const GOLD_BG = [
    // 层1：左上角高光（稍弱）
    'linear-gradient(135deg, rgba(255,255,255,0.50) 0%, rgba(255,255,255,0.15) 22%, rgba(255,255,255,0.0) 45%, rgba(0,0,0,0.0) 60%, rgba(0,0,0,0.28) 100%)',
    // 层2：左亮右暗（加强纵深感）
    'linear-gradient(90deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.04) 35%, rgba(0,0,0,0.0) 55%, rgba(0,0,0,0.18) 100%)',
    // 层3：垂直弧面光影（中间亮上下暗）
    'linear-gradient(180deg, rgba(0,0,0,0.10) 0%, rgba(255,255,255,0.18) 35%, rgba(255,255,255,0.25) 50%, rgba(255,255,255,0.08) 70%, rgba(0,0,0,0.14) 100%)',
    // 层4：黄金底色（上一版基础上饱和度+20%）
    'linear-gradient(160deg, #9e7c28 0%, #c89e32 18%, #ddb545 40%, #c49030 62%, #ceA03c 80%, #9e7c28 100%)',
  ].join(', ');
  const GOLD_BORDER = '1.5px solid rgba(150,108,12,0.95)';
  const GOLD_SHADOW = [
    '0 6px 20px rgba(0,0,0,0.35)',
    '0 1px 3px rgba(0,0,0,0.25)',
    'inset 0 1.5px 0 rgba(255,228,100,0.88)',
    'inset 0 -1.5px 0 rgba(80,48,0,0.62)',
    'inset 1.5px 0 rgba(245,205,65,0.28)',
    'inset -1.5px 0 rgba(0,0,0,0.16)',
  ].join(', ');
  const cardExportBackground = isParticipant ? GRN_EXPORT_BG : isStock ? GOLD_EXPORT_BG : isOption ? OPT_EXPORT_BG : SL_EXPORT_BG;

  return (
    <div
      ref={cardExportRef}
      className="rounded-2xl overflow-hidden silver-card"
      style={{
        position: 'relative',
        background: isParticipant ? GRN_BG : isStock ? GOLD_BG : isOption ? OPT_BG : SL_BG,
        border: isParticipant ? GRN_BORDER : isStock ? GOLD_BORDER : isOption ? OPT_BORDER : SL_BORDER,
        boxShadow: isParticipant ? GRN_SHADOW : isStock ? GOLD_SHADOW : isOption ? OPT_SHADOW : SL_SHADOW,
      }}
    >
      {external37ReadError && <div role="alert" className="px-4 py-2 text-xs text-red-600 bg-red-50">37号数据读取失败，请稍后重试</div>}
      {/* SVG 磨砂噪点滤镜 */}
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <defs>
          <filter id="brushed-metal-noise-ln" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.65 0.015" numOctaves="4" seed="3" result="noise" />
            <feColorMatrix type="saturate" values="0" in="noise" result="grayNoise" />
            <feBlend in="SourceGraphic" in2="grayNoise" mode="overlay" result="blended" />
            <feComposite in="blended" in2="SourceGraphic" operator="in" />
          </filter>
        </defs>
      </svg>
      {/* 磨砂噪点覆盖层 */}
      <div
        style={{
          position: 'absolute', inset: 0, zIndex: 1, borderRadius: 'inherit', pointerEvents: 'none',
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75 0.02' numOctaves='4' seed='7'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)' opacity='0.18'/%3E%3C/svg%3E")`,
          backgroundSize: '200px 200px',
          mixBlendMode: 'overlay',
        }}
      />
      {/* 已结清订单保留原卡片内容，以轻微中性色遮罩和红色印章区分历史状态。 */}
      {isSettledCard && <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none', background: 'rgba(86, 74, 64, 0.16)' }} />}
      {isSettledCard && <SettledCardStamp settledAt={order.settled_at} />}
      {/* 四角铆钉 */}
      {rivets.map((pos, i) => (
        <div
          key={i}
          style={{
            position: 'absolute', width: '6px', height: '6px', borderRadius: '50%', zIndex: 10,
            ...pos,
            background: isParticipant ? GRN_RIVET_BG
              : isStock
              ? 'radial-gradient(circle at 35% 35%, #fff8d0 0%, #e8c050 35%, #a07010 65%, #6a4800 100%)'
              : SL_RIVET_BG,
            boxShadow: isParticipant
              ? '0 1px 2px rgba(0,0,0,0.55), inset 0 1px 1px rgba(167,243,208,0.9)'
              : isStock
              ? '0 1px 2px rgba(0,0,0,0.55), inset 0 1px 1px rgba(255,240,140,0.9)'
              : '0 1px 2px rgba(0,0,0,0.5), inset 0 1px 1px rgba(255,255,255,0.8)',
          }}
        />
      ))}

      {/* ── 页眉：身份、日期/行情与订单号同一行，左右预留铆钉安全距离 ── */}
      <div className="px-5 pt-2 pb-1.5" style={{ borderBottom: `1px solid ${DIVIDER}` }}>
        {(() => {
          const member = (membersData as any[])?.find((m: any) => Number(m.userId) === Number(order.user_id));
          const normalOwnerName = member?.nickname || (order as any).nickname || member?.username || order.owner_label || null;
          const orderOwnerName = isParticipant
            ? ((order as any).order_owner_name || (order as any).nickname || (order as any).username || normalOwnerName)
            : normalOwnerName;
          const participantName = isParticipant
            ? ((order as any).participant_name || order.owner_label || null)
            : null;
          const personalHeaderLabel = typeof (order as any).personal_header_label === 'string'
            ? (order as any).personal_header_label.trim().slice(0, 32)
            : '';
          const buyDateStr = order.buy_date ? fmtDate(order.buy_date) : null;
          const brokerText = order.asset_type === 'stock'
            ? [order.broker_name, order.broker_account].filter(Boolean).join(' · ')
            : null;
          const showLivePrice = coin !== 'CNY' && coin !== 'USDT';
          const livePriceColor = dir === 'up' ? SL_GREEN : dir === 'down' ? SL_RED : TXT_PRI;
          const ownerNameClass = String(orderOwnerName ?? '').length > 10 ? 'text-[8px]' : String(orderOwnerName ?? '').length > 6 ? 'text-[9px]' : 'text-[10px]';
          const participantNameClass = String(participantName ?? '').length > 10 ? 'text-[8px]' : String(participantName ?? '').length > 6 ? 'text-[9px]' : 'text-[10px]';
          const metadataLength = String(personalHeaderLabel).length + String(buyDateStr ?? '').length + String(brokerText ?? '').length + (showLivePrice ? String(coin).length + 10 : 0);
          const metadataClass = metadataLength > 28 ? 'text-[9px]' : 'text-[11px]';
          const identityMaxWidth = metadataLength > 24 ? '58px' : '70px';
          const hasMetadata = !!(personalHeaderLabel || buyDateStr || brokerText || showLivePrice);
          return (
            <div className="flex min-w-0 items-center">
              {orderOwnerName && (
                <div className="min-w-0" style={{ flex: '0 1 auto', maxWidth: (isParticipant || isOwnerView) ? identityMaxWidth : '108px' }}>
                  <div className="text-[8px] leading-none" style={{ color: TXT_SEC }}>拥有者</div>
                  <div className={`mt-0.5 flex items-center gap-1 truncate font-semibold leading-tight ${ownerNameClass}`} style={{ color: TXT_PRI }} title={String(orderOwnerName)}>
                    <span className="truncate">{orderOwnerName}</span>{isOwnerView && <OwnerCollaborationInfoButton order={order} ledgerId={Number(ledgerId ?? (order as any).ledger_id)} />}
                  </div>
                </div>
              )}
              {(isParticipant || isOwnerView) && participantName && (
                <div
                  className="ml-0.5 min-w-0 pl-1"
                  style={{ flex: '0 1 auto', maxWidth: identityMaxWidth, borderLeft: orderOwnerName ? '1px solid rgba(255,255,255,0.5)' : undefined }}
                >
                  <div className="text-[8px] leading-none" style={{ color: TXT_SEC }}>{isOwnerView ? '共同拥有者' : '参与者'}</div>
                  <div className={`mt-0.5 truncate font-semibold leading-tight ${participantNameClass}`} style={{ color: TXT_PRI }} title={String(participantName)}>
                    {participantName}
                  </div>
                </div>
              )}
              {hasMetadata && (
                <div className={`ml-1.5 flex min-w-0 flex-1 items-center gap-x-1 overflow-hidden whitespace-nowrap leading-tight ${metadataClass}`} style={{ color: TXT_SEC }}>
                  {personalHeaderLabel && <span className="min-w-0 shrink truncate rounded px-1 py-0.5 text-[9px] font-semibold" style={isParticipant ? { color: '#ECFDF5', background: 'rgba(255,255,255,0.16)', border: `1px solid ${DIVIDER}` } : { color: TXT_PRI, background: 'rgba(255,255,255,0.16)', border: `1px solid ${DIVIDER}` }} title={personalHeaderLabel}>{personalHeaderLabel}</span>}
                  {buyDateStr && <span className="shrink-0 whitespace-nowrap">{buyDateStr}</span>}
                  {brokerText && <span className="min-w-0 flex-1 truncate" title={brokerText}>{brokerText}</span>}
                  {showLivePrice && (
                    <span className="inline-flex min-w-0 items-center gap-0.5 whitespace-nowrap font-medium">
                      {dir === 'up' && <span className="inline-flex items-center" style={{ color: SL_GREEN, animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▲</span>}
                      {dir === 'down' && <span className="inline-flex items-center" style={{ color: SL_RED, animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▼</span>}
                      <span style={{ color: TXT_PRI }}>{coin}</span>
                      <span className="truncate" style={{ marginLeft: '2px', color: livePriceColor }}>{liveP != null ? liveP.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '---'}</span>
                    </span>
                  )}
                </div>
              )}
              {allowImageDownload && (
                <OrderCardImageDownload
                  targetRef={cardExportRef}
                  currentUser={currentUser}
                  orderNo={order.order_no || order.id}
                  color={TXT_DIM}
                  outerPadding={0}
                  captureFullContent
                  exportBackground={cardExportBackground}
                  variant="bare"
                />
              )}
              {order.order_no && (
                <span className="ml-1 max-w-[58px] shrink-0 truncate text-[10px] font-mono leading-tight" style={{ color: TXT_DIM, letterSpacing: '0.03em' }} title={String(order.order_no)}>
                  {order.order_no}
                </span>
              )}
            </div>
          );
        })()}
      </div>

      {displayInputs.frozen && finitePositive(cnyRate) === null && <p className="px-4 py-2 text-xs text-amber-700">未保存结算汇率；原币金额和数量保留，历史换汇估值未知。</p>}
      {/* ── 行2：应收利息大字（左）+ 年化利率（右）── */}
      <div className="flex gap-0 px-5 py-3" style={{ borderBottom: `1px solid ${DIVIDER}` }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="flex items-center gap-1.5 mb-1">
            <span className="text-[10px]" style={{ color: TXT_SEC }}>应收利息 ({interestUnit})</span>
            {!isStock && !isOption && showField('showTradeDirection') && ((order as any).trade_direction === 'long' || (order as any).trade_direction === 'short') && (
              <span
                className="text-[10px] font-bold px-1.5 rounded"
                style={(order as any).trade_direction === 'long'
                  ? { backgroundColor: 'rgba(16,185,129,0.18)', color: '#10B981', border: '1px solid rgba(16,185,129,0.4)' }
                  : { backgroundColor: 'rgba(239,68,68,0.18)', color: '#EF4444', border: '1px solid rgba(239,68,68,0.4)' }}
              >{(order as any).trade_direction === 'long' ? '多' : '空'}</span>
            )}
          </div>
          <div style={{ lineHeight: 1, display: 'flex', alignItems: 'baseline', gap: '6px' }}>
            <span style={{ fontSize: '1.6rem', fontWeight: 700, color: GRN_POSITIVE_COLOR, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em', textShadow: TXT_SHADOW_LG }}>
              {displayAccrued > 0 ? '+' : ''}{fmt(displayAccrued, 2)}
            </span>
            {approxInterestMode !== 'hidden' && (
              <span className="text-[10px]" style={{ color: TXT_SEC, whiteSpace: 'nowrap' }}>
                ≈{fmt(approxInterestValue, 2)} {approxInterestUnit}
              </span>
            )}
          </div>
          {_lnIsOpt && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-md px-2 py-1" style={{ fontSize: '0.7rem', background: 'rgba(255,255,255,0.11)', border: `1px solid ${DIVIDER}` }}>
              <span style={{ color: TXT_SEC }}>浮动盈亏 (U)</span>
              {lenderIsSelfFundedOption && optionCurrentValue !== null ? (
                <SelfFundedOptionPnlDisclosure
                  optionMarkPrice={optionMarkPrice}
                  quantity={qty}
                  currentValue={optionCurrentValue}
                  color={TXT_PRI}
                  textShadow={TXT_SHADOW}
                  className="font-semibold"
                  maximumFractionDigits={2}
                  unit="U"
                />
              ) : optionCurrentValue !== null && optionPremiumTotal !== null && optionFloatPnl !== null ? (
                <FinancedOptionPnlDisclosure
                  optionMarkPrice={optionMarkPrice}
                  quantity={qty}
                  currentValue={optionCurrentValue}
                  premiumTotal={optionPremiumTotal}
                  floatPnl={optionFloatPnl}
                  isShort={optionIsShort}
                  collateralValue={collateralValue}
                  accruedInterest={accruedInU}
                  settledInterest={paidInU}
                  color={pnlColor}
                  textShadow={TXT_SHADOW}
                  className="font-semibold"
                  maximumFractionDigits={2}
                  unit="U"
                />
              ) : (
                <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                  {displayInputs.frozen && optionMarkPrice === null ? '未保存结算合约价' : '--'}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="text-right" style={{ flex: 1 }}>
          <div className="text-[10px] mb-1" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>年化利率</div>
          <div style={{ lineHeight: 1 }}>
            <span style={{ fontSize: '1.1rem', fontWeight: 700, color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW_LG }}>
              {rateAbs ? `${rateAbs}%` : '--'}
            </span>
          </div>
        </div>
      </div>

      {Number(ledgerId) === 52 && order.asset_type === 'crypto' && (
        <div className="px-4 pb-3">
          <FunderOnchainProofView ledgerId={52} orderId={Number(order.id)}
            segmentId={order.joint_segment_id || '__primary__'} compact draftConfig={onchainProofDraft} />
        </div>
      )}

      {/* ── 行3：计息基数 / 计息天数 / 担保缺口 ── */}
      <div className="grid grid-cols-3 gap-0 px-4 py-2" style={{ fontFamily: SL_NUM_FONT }}>
        <div>
          <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>{isStock ? `仓位额度 (${baseUnit})` : `计息基数 (${baseUnit})`}</div>
          <div className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
            {order.interest_base ? fmt(parseFloat(order.interest_base), 0) : '--'}
          </div>
        </div>
        <div className="text-center">
          <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>计息天数 (天)</div>
          <div className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
            {order.interest_start_date
              ? calcDays(order.interest_start_date, resolveFunderInterestEndDate(order) ? new Date(resolveFunderInterestEndDate(order) as string).getTime() : Date.now())
              : '--'}
          </div>
        </div>
        <div className="text-right">
          {!isNegRate ? (
            <>
              <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>已收利息 ({paidRowUnit})</div>
              <div className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
                {fmt(paidRowValue)}
              </div>
            </>
          ) : showField('collateral') ? (
            <>
              <div className="text-[10px] mb-0.5" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>担保缺口</div>
              <div className="text-sm font-semibold" style={{ textShadow: TXT_SHADOW, color: TXT_PRI }}>
                {collateralGap !== null ? (collateralGap >= 0 ? '充足' : '不足') : '--'}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {periodInterestTotal && (
        <div className="flex items-center justify-between px-4 py-2" style={{ fontFamily: SL_NUM_FONT, borderTop: `1px solid ${DIVIDER}` }}>
          <span className="text-[10px]" style={{ color: TXT_SEC, textShadow: TXT_SHADOW }}>{periodInterestTotal.label} ({interestUnit})</span>
          <span className="text-sm font-semibold" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums', textShadow: TXT_SHADOW }}>
            {periodInterestTotal.value >= 0 ? '+' : ''}{fmt(periodInterestTotal.value, 2)}
          </span>
        </div>
      )}

      {(registeredCommissionDisplay || (order.paidTotal != null && (registeredPaidDisplay.nativeFallback || !Number.isFinite(paidRowValue)))) && (
        <div className="px-4 py-2 space-y-1 text-xs" style={{ borderTop: `1px solid ${DIVIDER}` }}>
          {order.paidTotal != null && (registeredPaidDisplay.nativeFallback || !Number.isFinite(paidRowValue)) && <div className="flex justify-between gap-2"><span style={{ color: TXT_SEC }}>已结利息（原登记）</span><span style={{ color: TXT_PRI }}>{fmt(paidRowValue, 2)} {paidRowUnit}</span></div>}
          {registeredCommissionDisplay && <div className="flex justify-between gap-2"><span style={{ color: TXT_SEC }}>已登记分成</span><span style={{ color: TXT_PRI }}>{fmt(registeredCommissionDisplay.value, 2)} {getFunderRegisteredCurrencyUnit(registeredCommissionDisplay.currency)}</span></div>}
        </div>
      )}
      {/* ── Tab 栏：详情 | 备注 ── */}
      <div className="flex" style={{ borderTop: `1px solid ${DIVIDER}` }}>
        <button
          className="flex-1 flex items-center justify-center gap-1 py-2 relative"
          style={{ background: feeExpanded ? 'rgba(0,0,0,0.03)' : 'transparent' }}
          onClick={() => toggleTab('detail')}
        >
          <span style={{ color: feeExpanded ? TXT_PRI : TXT_DIM, fontSize: '0.7rem', fontWeight: feeExpanded ? 600 : 400 }}>详情</span>
          {feeExpanded
            ? <ChevronUp className="w-3 h-3" style={{ color: TXT_DIM }} />
            : <ChevronDown className="w-3 h-3" style={{ color: TXT_DIM }} />}
          {/* 不顶天立地的垂直分隔线 */}
          <span style={{ position: 'absolute', right: 0, top: '20%', height: '60%', width: 1, background: DIVIDER }} />
        </button>
        <div
          className="relative flex-1 flex items-center justify-center gap-1 py-0.5"
          style={{ background: noteExpanded ? 'rgba(0,0,0,0.03)' : 'transparent' }}
        >
          <button
            type="button"
            className="absolute inset-0"
            onClick={() => toggleTab('note')}
            aria-label={noteExpanded ? '收起备注' : '展开备注'}
          />
          <span className="relative pointer-events-none" style={{ color: noteExpanded ? TXT_PRI : TXT_DIM, fontSize: '0.7rem', fontWeight: noteExpanded ? 600 : 400 }}>备注</span>
          {(() => { const cnt = parseNotes(order.public_note || '').length; return cnt > 0 ? <span className="relative pointer-events-none" style={{ color: TXT_DIM, fontSize: '0.65rem' }}>({cnt})</span> : null; })()}
          {noteExpanded
            ? <ChevronUp className="relative pointer-events-none w-3 h-3" style={{ color: TXT_DIM }} />
            : <ChevronDown className="relative pointer-events-none w-3 h-3" style={{ color: TXT_DIM }} />}
        </div>
      </div>

      {/* ── 展开区 ── */}
      {feeExpanded && (() => {
        const interestBase = order.interest_base ? parseFloat(order.interest_base) : 0;
        return (
          <div className="px-4 pt-4 pb-3 space-y-1.5 text-[10px]">
            {/* ── 利息块 ── */}
            {/* 计息基数 */}
            <div className="flex justify-between">
              <span style={{ color: TXT_SEC }}>{isStock ? '仓位额度' : '计息基数'}</span>
              <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                {buyPrice > 0 && qty > 0
                  ? `${fmt(buyPrice, 0)}U（开仓币价）× ${fmtQty(qty)}${coin} = ${fmt(interestBase, 0)} ${baseUnit}`
                  : interestBase ? `${fmt(interestBase, 0)} ${baseUnit}` : '--'
                }
              </span>
            </div>
            {/* 计息日期 */}
{(() => {
              const startStr = order.interest_start_date || order.buy_date;
              if (!startStr) return null;
              const startD = new Date(startStr + 'T00:00:00+08:00');
              const interestEndAt = resolveFunderInterestEndDate(order);
              const endD = interestEndAt ? new Date(interestEndAt) : new Date();
              const toBeijing = (d: Date) => new Date(d.getTime() + (8 * 60 - (-d.getTimezoneOffset())) * 60000);
              const s = toBeijing(startD);
              const e = toBeijing(endD);
              const fmtBJ = (d: Date) => `${String(d.getFullYear()).slice(2)}年${d.getMonth()+1}月${d.getDate()}日`;
              const days = calcDays(startStr, endD.getTime());
              return (
                <div className="flex justify-between">
                  <span style={{ color: TXT_SEC }}>计息日期（{fmtBJ(s)}）</span>
                  <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>{fmtBJ(s)} ~ {fmtBJ(e)}  {days}天</span>
                </div>
              );
            })()}
            {/* 已结利息：卡片模式不显示 */}
            {showInterestHistory && (
              <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowInterestHistory(false)}>
                <div className="rounded-2xl p-4 w-80 max-h-[70vh] overflow-y-auto" style={{ background: '#F9FAFB', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-bold" style={{ color: '#1A2340' }}>已结利息记录</span>
                    <button onClick={() => setShowInterestHistory(false)} className="text-gray-400 text-lg leading-none">×</button>
                  </div>
                  {interestHistoryQuery.isLoading && <div className="text-xs text-gray-400 text-center py-4">加载中...</div>}
                  {interestHistoryQuery.data && (interestHistoryQuery.data as any[]).length === 0 && (
                    <div className="text-xs text-gray-400 text-center py-4">暂无结息记录</div>
                  )}
                  {interestHistoryQuery.data && (interestHistoryQuery.data as any[]).length > 0 && (
                    <div>
                      {(interestHistoryQuery.data as any[]).map((p: any, i: number) => {
                        const cur = (p.currency || 'U') === 'CNY' ? '元' : 'u';
                        const fmtD = (s: string) => { const d = s ? String(s).slice(0, 10) : ''; return d ? `${d.slice(2,4)}.${d.slice(5,7)}.${d.slice(8,10)}` : ''; };
                        const payDateFmt = fmtD(p.pay_date);
                        const ps = p.period_start ? fmtD(p.period_start) : '';
                        const pe = p.period_end ? fmtD(p.period_end) : '';
                        const periodLabel = ps && pe ? `${ps} → ${pe}` : ps ? `${ps} 起` : pe ? `至 ${pe}` : '';
                        const amtStr = `${parseFloat(p.amount || '0').toLocaleString(undefined, { maximumFractionDigits: 4 })} ${cur}`;
                        const mainLeft = periodLabel ? `结算周期 ${periodLabel}` : `${payDateFmt} 结息`;
                        const needSecondLine = !!(periodLabel && payDateFmt) || !!p.note;
                        return (
                          <div key={p.id || i} className="py-2.5" style={{ borderBottom: '1px solid #F0F0F5' }}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs" style={{ color: '#4B5563' }}>{mainLeft}</span>
                              <span className="text-xs font-semibold shrink-0" style={{ color: '#1A2340' }}>{amtStr}</span>
                            </div>
                            {needSecondLine && (
                              <div className="flex items-center gap-2 mt-0.5">
                                {periodLabel && payDateFmt && <span className="text-[11px]" style={{ color: '#9CA3AF' }}>{payDateFmt} 结息</span>}
                                {p.note && <span className="text-[11px] text-gray-400 truncate">{p.note}</span>}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      <div className="pt-2 flex items-center justify-between">
                        <span className="text-xs text-gray-400">共结息 {(interestHistoryQuery.data as any[]).length} 笔</span>
                        <span className="text-xs font-bold" style={{ color: '#3B82F6' }}>
                          {(() => {
                            const rows = interestHistoryQuery.data as any[];
                            const uTotal = rows.filter(r => (r.currency || 'U') !== 'CNY').reduce((s, r) => s + parseFloat(r.amount || '0'), 0);
                            const cnyTotal = rows.filter(r => (r.currency || 'U') === 'CNY').reduce((s, r) => s + parseFloat(r.amount || '0'), 0);
                            const parts = [];
                            if (uTotal > 0) parts.push(`${uTotal.toLocaleString(undefined, { maximumFractionDigits: 4 })} u`);
                            if (cnyTotal > 0) parts.push(`${cnyTotal.toLocaleString(undefined, { maximumFractionDigits: 2 })} 元`);
                            return parts.join(' + ') || '0 u';
                          })()}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
            {/* 待收利息 */}
            <div className="flex justify-between items-center">
              <span style={{ color: TXT_SEC }}>待收利息{rateAbs ? `（年化${rateAbs}%）` : ''}</span>
              <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                {rateAbs && interestBase > 0 ? (() => {
                  const interestEndAt = resolveFunderInterestEndDate(order);
                  const endTs = interestEndAt ? new Date(interestEndAt).getTime() : Date.now();
                  const days = order.interest_start_date ? calcDays(order.interest_start_date, endTs) : null;
                  return (
                    <>
                      <span style={{ color: TXT_PRI }}>{fmt(interestBase, 0)}×{rateAbs}%÷365{days != null ? `×${days}天` : ''} = </span>
                      <span style={{ color: TXT_PRI }}>{fmt(displayAccrued, 2)} {interestUnit}</span>
                    </>
                  );
                })() : <span style={{ color: TXT_PRI }}>{fmt(displayAccrued, 2)} {interestUnit}</span>}
              </span>
            </div>
            {/* 已结利息 */}
            <div className="flex justify-between items-center">
              <span className="flex items-center gap-1" style={{ color: TXT_SEC }}>
                已结利息
              </span>
              <span className="flex flex-col items-end" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                <span>{Number.isFinite(paidRowValue) && paidRowValue > 0 ? '+' : ''}{fmt(paidRowValue, 2)} {paidRowUnit}</span>
                {approxPaidMode !== 'hidden' && (
                  <span className="text-[10px]" style={{ color: TXT_DIM }}>≈{fmt(approxPaidValue, 2)} {approxPaidUnit}</span>
                )}
              </span>
            </div>
            {/* 合计应收 = 待收利息 - 已结利息 */}
            {(() => {
              const net = displayAccrued - displayPaid;
              const label = net >= 0 ? '待收利息' : '超收利息';
              const numColor = net >= 0 ? GRN_POSITIVE_COLOR : '#16A34A';
              return (
                <div className="flex justify-between" style={{ borderTop: `1px solid ${DIVIDER}`, paddingTop: 4, marginTop: 4 }}>
                  <span style={{ color: TXT_SEC }}>合计应收</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, fontSize: '0.85rem' }}>
                    <span style={{ color: TXT_PRI, fontSize: '0.7rem', fontWeight: 500, marginRight: 3, opacity: 0.85 }}>{label}</span>
                    <span style={{ color: numColor }}>{fmt(Math.abs(net), 2)} {interestUnit}</span>
                  </span>
                </div>
              );
            })()}

            {/* ── 担保物块 ── */}
            <div style={{ borderTop: `1px solid ${DIVIDER}`, marginTop: 6, paddingTop: 6 }}>
              {/* 订单可独立选择融资金额或标的数量作为左上角主展示。 */}
              {(qty > 0 || storedAmountUsdt > 0) && (
                <div className="flex justify-between mb-1 gap-3">
                  <span className="flex items-center gap-1" style={{ color: TXT_SEC }}>
                    <span>{lenderShowsPrincipal ? `${lenderPrimaryAmountLabel} (${amountCurrency})` : `币种数量 (${_lnIsOpt ? '张' : coin})`}</span>
                    {assetFundingType && <CardFundingAttributeBadge type={lenderHasExplicitPrincipalLentOut ? 'lent' : assetFundingType} surface="silver" />}
                  </span>
                  <span className="text-right" style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>
                    {lenderShowsPrincipal
                      ? (amountCurrency === 'CNY' && storedAmountUsdt > 0
                        ? `${formatFxEstimate(financingDisplayAmount, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} 元（≈${formatFxEstimate(storedAmountUsdt, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} U）`
                        : `${formatFxEstimate(financingDisplayAmount, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} ${lenderFinancingUnit}`)
                      : buyPrice > 0
                        ? `（开仓价 ${fmt(buyPrice, 2)} ${buyQuoteUnit}） ${fmtQty(qty)} ${coin}`
                        : `${fmtQty(qty)} ${coin}`}
                  </span>
                </div>
              )}

              {/* 担保价値（非共享模式才显示） */}
              {!isSharedMode && showField('collateral') && combinedCollateralValueU !== null && (
                <div className="flex justify-between mb-1">
                  <span style={{ color: TXT_SEC }}>{hasExternalCollateral ? '担保总值（手工/钱包 + 37号）' : '担保价値'}</span>
                  <span style={{ color: TXT_PRI, fontVariantNumeric: 'tabular-nums' }}>{fmt(combinedCollateralValueU, 2)} U</span>
                </div>
              )}
              {/* 担保缺口 */}
              {showField('collateral') && (
                <>
                  {/* 弹出说明窗 */}
                  {showCollateralInfo && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowCollateralInfo(false)}>
                      <div className="rounded-2xl p-5 mx-4 w-full max-w-xs overflow-y-auto" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)', maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
                        {hasExternalCollateral && _lnParsedCollateralSource ? (
                          <>
                            <div className="flex items-center justify-between mb-3">
                              <span className="text-sm font-bold" style={{ color: '#1A2340' }}>{lnExternalCollateralTagName}</span>
                              <button onClick={() => setShowCollateralInfo(false)} className="text-gray-400 text-lg leading-none">×</button>
                            </div>
                            <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                              <div className="flex justify-between"><span>手工/钱包担保</span><strong>{collateralValue === null ? '加载中...' : `${collateralValue.toFixed(2)} U`}</strong></div>
                              <div className="mt-1 flex justify-between"><span>37号引用担保</span><strong>{getDisplayMode(order, 'externalCollateralValueDisplay', 'CNY') === 'CNY' ? `${formatFxEstimate(readConfirmedExposureGap(_lnExtCollateralValuation?.totalCny), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元` : lnExtCollateralValueU === null ? unknownEstimateText : `${lnExtCollateralValueU.toFixed(2)} U`}</strong></div>
                              <div className="mt-1 border-t border-slate-200 pt-1 flex justify-between font-semibold text-slate-800"><span>担保总值（合并）</span><span>{combinedCollateralValueU === null ? '加载中...' : `${combinedCollateralValueU.toFixed(2)} U`}</span></div>
                            </div>
                            {displayInputs.frozen ? <div className="text-xs text-amber-700 py-4">订单已结清，担保数据使用保存的历史快照，不再读取当前37号明细。</div> : <RightMarginDetail ledgerId={_lnParsedCollateralSource.ledgerId} tagName={lnExternalCollateralTagName} reference52={reference52} />}
                          </>
                        ) : (
                        <>
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-sm font-bold" style={{ color: '#1A2340' }}>担保缺口计算说明</span>
                          <button onClick={() => setShowCollateralInfo(false)} className="text-gray-400 text-lg leading-none">×</button>
                        </div>
                        <div className="text-xs space-y-2.5" style={{ color: '#4B5563' }}>
                          {isSharedMode ? (
                            <>
                              {/* 共享担保：三段式 */}
                              {/* ① 共享订单缺口汇总 */}
                              <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                <div className="font-semibold mb-1.5" style={{ color: '#374151' }}>① 共享订单缺口汇总</div>
                                <div className="mb-1" style={{ color: '#9CA3AF' }}>担保差值：担保物 − 买入价值 − 待结 + 已结；全值：−买入价值 − 待结 + 已结</div>
                                {sharedPoolInfo ? (
                                  <>
                                    <div className="space-y-1.5">
                                      {((sharedPoolInfo as any).orders ?? []).map((o: any) => {
                                        const gap = Number(o.collateralRequired);
                                        const gapKnown = Number.isFinite(gap);
                                        return (
                                          <div key={o.orderId} className="flex justify-between items-center">
                                            <div>
                                              <span className="font-mono font-medium" style={{ color: '#374151' }}>{o.orderNo}</span>
                                              <span className="ml-1.5" style={{ color: '#9CA3AF' }}>{o.coin}</span>
                                            </div>
                                            <div className="text-right">
                                              {gapKnown
                                                ? <span className="font-mono font-semibold" style={{ color: gap >= 0 ? '#DC2626' : '#16A34A' }}>{gap >= 0 ? '+' : ''}{gap.toFixed(2)} u</span>
                                                : <span className="font-mono" style={{ color: '#9CA3AF' }}>计算中...</span>}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                    {(() => {
                                      const totalRequired = Number((sharedPoolInfo as any).totalCollateralRequired);
                                      const allKnown = Number.isFinite(totalRequired);
                                      return (
                                        <div className="mt-2 pt-1.5 flex justify-between font-semibold" style={{ borderTop: '1px solid #E5E7EB' }}>
                                          <span style={{ color: '#374151' }}>合计缺口需求</span>
                                          {allKnown
                                            ? <span className="font-mono" style={{ color: totalRequired >= 0 ? '#DC2626' : '#16A34A' }}>{totalRequired >= 0 ? '+' : ''}{formatFunderCollateralGap(totalRequired)} u</span>
                                            : <span className="font-mono" style={{ color: '#9CA3AF' }}>计算中...</span>}
                                        </div>
                                      );
                                    })()}
                                  </>
                                ) : <div className="text-gray-400">加载中...</div>}
                              </div>
                              {/* ② 共享担保物汇总 */}
                              <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                <div className="font-semibold mb-1.5" style={{ color: '#374151' }}>② 共享担保物汇总</div>
                                {sharedPoolInfo ? (
                                  <>
                                    <div className="space-y-1.5">
                                      {((sharedPoolInfo as any).orders ?? []).map((o: any) => (
                                        <div key={o.orderId} className="flex justify-between items-center">
                                          <span className="font-mono" style={{ color: '#374151' }}>{o.orderNo}</span>
                                          {(o.collateralAssets ?? []).length === 0
                                            ? <span style={{ color: '#9CA3AF' }}>无担保物</span>
                                            : <span className="font-mono font-semibold" style={{ color: '#DC2626' }}>{o.collateralValue > 0 ? `+${o.collateralValue.toFixed(2)} u` : '+--- u'}</span>}
                                        </div>
                                      ))}
                                    </div>
                                    <div className="mt-2 pt-1.5 flex justify-between font-semibold" style={{ borderTop: '1px solid #E5E7EB' }}>
                                      <span style={{ color: '#374151' }}>合计担保物价値</span>
                                      <span className="font-mono" style={{ color: '#DC2626' }}>+{((sharedPoolInfo as any).totalCollateralValue ?? 0).toFixed(2)} u</span>
                                    </div>
                                  </>
                                ) : <div className="text-gray-400">加载中...</div>}
                              </div>
                              {/* ③ 总计风险敎口 */}
                              {sharedPoolInfo && (() => {
                                const totalRequired = Number((sharedPoolInfo as any).totalCollateralRequired);
                                const totalColl = Number((sharedPoolInfo as any).totalCollateralValue ?? 0);
                                const totalBuyValue = Number((sharedPoolInfo as any).totalBuyValue ?? 0);
                                const diff = Number((sharedPoolInfo as any).totalGap);
                                const allHaveGap = Number.isFinite(totalRequired) && Number.isFinite(totalColl) && Number.isFinite(diff);
                                const diffColor = diff < 0 ? '#16A34A' : '#DC2626';
                                const marginRatio = totalBuyValue > 0 ? (diff / totalBuyValue) * 100 : null;
                                const ratioColor = marginRatio === null ? '#9CA3AF' : (marginRatio < 0 ? '#16A34A' : '#DC2626');
                                return (
                                  <>
                                    <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                      <div className="font-semibold mb-1" style={{ color: '#374151' }}>③ 总计风险敎口</div>
                                      <div className="font-mono text-xs mb-1" style={{ color: '#6B7280' }}>担保物合计 + 净缺口合计</div>
                                      <div className="font-mono text-xs" style={{ color: '#6B7280' }}>
                                        {allHaveGap
                                          ? <>{formatFunderCollateralGap(totalColl)} + ({totalRequired >= 0 ? '+' : ''}{formatFunderCollateralGap(totalRequired)}) = <span className="font-bold text-sm" style={{ color: diffColor }}>{diff >= 0 ? '+' : ''}{formatFunderCollateralGap(diff)} u</span></>
                                          : <span style={{ color: '#9CA3AF' }}>订单缺口加载中...</span>}
                                      </div>
                                    </div>
                                    <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                      <div className="font-semibold mb-1" style={{ color: '#374151' }}>④ 保证金比例</div>
                                      <div className="font-mono text-xs mb-1.5" style={{ color: '#6B7280' }}>风险敎口 ÷ 总订单买入价値</div>
                                      <div className="font-mono text-xs mb-1" style={{ color: '#6B7280' }}>
                                        {allHaveGap
                                          ? <>{diff >= 0 ? '+' : ''}{formatFunderCollateralGap(diff)} ÷ {totalBuyValue.toFixed(2)} = <span className="font-bold text-sm" style={{ color: ratioColor }}>{marginRatio !== null ? `${marginRatio >= 0 ? '+' : ''}${marginRatio.toFixed(2)}%` : '--'}</span></>
                                          : <span style={{ color: '#9CA3AF' }}>订单缺口加载中...</span>}
                                      </div>
                                      <div className="text-xs" style={{ color: '#9CA3AF' }}>总买入价値 {totalBuyValue.toFixed(2)} u（各订单买入价 × 数量之和，不随币价变动）</div>
                                    </div>
                                  </>
                                );
                              })()}
                            </>
                          ) : (
                            <>
                              {/* 普通担保：原有三段式 */}
                              <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                                <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>{lenderUsesCoinNativeCollateral ? '① 订单盈亏' : lenderUsesPrincipalCoverage ? '① 买入价值' : lenderUsesFloatingPnl ? '① 浮动盈亏' : '① 买入价值全额'}</div>
                                <div>{lenderUsesCoinNativeCollateral
                                  ? '币本位担保：订单本金、币价涨跌与正负利息均暂不计入'
                                  : lenderUsesPrincipalCoverage
                                  ? '担保差值：担保物可抵扣买入价值及利息'
                                  : lenderUsesFloatingPnl
                                    ? '担保＋浮盈：担保物与浮动盈亏共同覆盖利息'
                                    : '买入价值全额：本金已借出，买入价值及利息不以担保物抵扣'}</div>
                                <div className="mt-1 font-mono">
                                  {lenderUsesCoinNativeCollateral
                                    ? <span style={{ color: '#3B82F6' }}>= 0.00 U（订单盈亏）</span>
                                    : lenderUsesPrincipalCoverage
                                    ? <span style={{ color: '#3B82F6' }}>= −{formatFxEstimate(lenderCoverageBaseU, 'toFixed', 2)} U（买入价值）</span>
                                    : lenderUsesFloatingPnl
                                      ? <span style={{ color: '#3B82F6' }}>{floatPnl === null ? '浮盈加载中...' : `= ${floatPnl >= 0 ? '+' : ''}${floatPnl.toFixed(2)} U`}</span>
                                      : <span style={{ color: '#3B82F6' }}>全额计入 −{formatFxEstimate(lenderCoverageBaseU, 'toFixed', 2)} U（买入价值）</span>
                                  }
                                </div>
                              </div>
                              <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                                <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>② 担保价値</div>
                                {collateralAssets.length === 0
                                  ? <div className="font-mono mt-1" style={{ color: '#9CA3AF' }}>0.00 u（无担保物）</div>
                                  : <>
                                      {collateralAssets.map((a, idx) => {
                                        const itemVal = collateralItemValues[idx];
                                        return (
                                          <div key={idx} className="mt-1 flex justify-between">
                                            <span className="font-mono" style={{ color: '#6B7280' }}>{a.qty} {a.coin}</span>
                                            {itemVal !== null
                                              ? <span className="font-mono font-semibold" style={{ color: '#3B82F6' }}>{itemVal.toFixed(2)} u</span>
                                              : <span className="font-mono" style={{ color: '#D1D5DB' }}>暂无实时价</span>
                                            }
                                          </div>
                                        );
                                      })}
                                      {collateralAssets.length > 1 && collateralValue !== null && (
                                        <div className="font-mono mt-1 pt-1 font-semibold" style={{ borderTop: '1px solid #D1D5DB', color: '#1A2340' }}>
                                          合计 {collateralValue.toFixed(2)} u
                                        </div>
                                      )}
                                    </>
                                }
                              </div>
                              {collateralGap !== null && (
                                <div className="p-2.5 rounded-lg" style={{ background: isSufficient ? '#FFF1F1' : '#F0FDF4' }}>
                                  <div className="font-semibold mb-1" style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>③ 风险敎口</div>
                                  <div>{lenderUsesCoinNativeCollateral
                                    ? '担保物市值 + 订单盈亏 0（利息暂不计入）'
                                    : lenderUsesInitialPrincipal
                                    ? '0 − 初始融资金额 − 待结利息(U) + 已结利息(U)（不计担保物、市价或浮动盈亏）'
                                    : lenderIsSelfFundedOption
                                    ? '自有资产期权仅采用实时合约价值，不扣权利金、不叠加利息或担保物'
                                    : lenderUsesPrincipalCoverage
                                      ? '担保物 − 买入价值 − 待结利息(U) + 已结利息(U)（正数充足，负数缺口）'
                                      : '−买入价值 − 待结利息(U) + 已结利息(U)（全值缺口，不计担保物）'}</div>
                                  {interestUnit === '元' && (
                                    <div className="text-[10px] mt-0.5" style={{ color: '#9CA3AF' }}>利息已按汇率 {formatFxEstimate(effectiveCnyRate, 'toFixed', 2)} 换算为 U</div>
                                  )}
                                  <div className="mt-1 font-mono">
                                    {(() => {
                                      const gap = collateralGap!;
                                      if (lenderUsesCoinNativeCollateral) {
                                        return <span style={{ color: '#3B82F6' }}>= {(collateralValue ?? 0).toFixed(2)}（担保物） + 0.00（订单盈亏；利息暂不计入） = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{gap >= 0 ? '+' : ''}{formatFunderCollateralGap(gap)} U</strong></span>;
                                      }
                                      if (lenderUsesInitialPrincipal) {
                                        return <span style={{ color: '#3B82F6' }}>= 0 − {(initialFinancingPrincipalU ?? 0).toFixed(2)}（初始融资金额） − {formatFxEstimate(accruedInU, 'toFixed', 2)} + {formatFxEstimate(paidInU, 'toFixed', 2)} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{gap >= 0 ? '+' : ''}{gap.toFixed(2)} U</strong></span>;
                                      }
                                      if (lenderIsSelfFundedOption) {
                                        return <span style={{ color: '#3B82F6' }}>= {(optionCurrentValue ?? 0).toFixed(2)}（期权实时价值） = <strong style={{ color: '#DC2626' }}>+{gap.toFixed(2)} U</strong></span>;
                                      }
                                      if (lenderUsesPrincipalCoverage) {
                                        return <span style={{ color: '#3B82F6' }}>= {(collateralValue ?? 0).toFixed(2)} − {formatFxEstimate(lenderCoverageBaseU, 'toFixed', 2)}（买入价值） − {formatFxEstimate(accruedInU, 'toFixed', 2)} + {formatFxEstimate(paidInU, 'toFixed', 2)} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{gap >= 0 ? '+' : ''}{gap.toFixed(2)} U</strong></span>;
                                      }
                                      return <span style={{ color: '#3B82F6' }}>= −{formatFxEstimate(lenderCoverageBaseU, 'toFixed', 2)}（买入价值） − {formatFxEstimate(accruedInU, 'toFixed', 2)} + {formatFxEstimate(paidInU, 'toFixed', 2)} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{gap >= 0 ? '+' : ''}{gap.toFixed(2)} U</strong></span>;
                                    })()}
                                  </div>
                                  <div className="mt-1.5" style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>
                                    {lenderUsesInitialPrincipal
                                      ? `初始融资金额口径结果 ${collateralGap! >= 0 ? '为正' : '为负'}，不计担保物`
                                      : isSufficient
                                        ? `担保物充足，还有 ${collateralGap!.toFixed(2)} U 的余量空间`
                                        : `担保物不足，还需补充 ${Math.abs(collateralGap!).toFixed(2)} U 才能覆盖风险`
                                    }
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                        </>
                        )}
                      </div>
                    </div>
                  )}
                  {/* 担保缺口行：外部模式显示37号剩余保证金，共享模式显示共享池缺口，普通模式显示单订单缺口 */}
                  {(hasExternalCollateral || isSharedMode || lenderFinalGapU !== null) && (
                    <div className="flex justify-between mb-1 items-center">
                      <span className="flex items-center gap-1" style={{ color: TXT_SEC }}>
                        担保缺口
                        <button
                          type="button"
                          onClick={e => { e.stopPropagation(); setShowCollateralInfo(true); }}
                          className="w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 text-[9px] font-bold leading-none"
                          style={{ backgroundColor: '#E5E7EB', color: '#6B7280', border: 'none', cursor: 'pointer', lineHeight: 1 }}
                        >?</button>
                      </span>
                      {hasExternalCollateral ? (
                        externalCollateralReadError ? <span className="text-xs text-red-600">37号担保数据读取失败</span> : lenderFinalGapU !== null ? (
                          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                            <span style={{ color: TXT_PRI, fontSize: '0.7rem', fontWeight: 500, marginRight: 3, opacity: 0.85 }}>{lenderFinalGapU >= 0 ? '充足' : '不足'}</span>
                            <span style={{ color: TXT_PRI }}>{lenderFinalGapU >= 0 ? '+' : '-'}{formatFunderCollateralGap(Math.abs(lenderFinalGapU))} U</span>
                          </span>
                        ) : <span style={{ color: '#9CA3AF', fontSize: '0.75rem' }}>加载中...</span>
                      ) : isSharedMode ? (() => {
                        // 主卡始终显示本订单即时缺口；共享池总额只在说明弹窗中单列，
                        // 不能因为点击问号读取到共享池后把另一张订单的缺口覆盖到本卡。
                        const displayGap = collateralGap;
                        const gapKnown = Number.isFinite(displayGap);
                        const gapSufficient = Number(displayGap) >= 0;
                        return gapKnown
                          ? <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                              <span style={{ color: TXT_PRI, fontSize: '0.7rem', fontWeight: 500, marginRight: 3, opacity: 0.85 }}>{gapSufficient ? '充足' : '不足'}</span>
                              <span style={{ color: TXT_PRI }}>{gapSufficient ? '+' : ''}{formatFunderCollateralGap(Number(displayGap))} U</span>
                            </span>
                          : <span style={{ color: '#9CA3AF', fontSize: '0.75rem' }}>加载中...</span>;
                      })() : (
                        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                          <span style={{ color: TXT_PRI, fontSize: '0.7rem', fontWeight: 500, marginRight: 3, opacity: 0.85 }}>{isSufficient ? '充足' : '不足'}</span>
                          <span style={{ color: TXT_PRI }}>{isSufficient ? '+' : ''}{formatFunderCollateralGap(lenderFinalGapU)} U</span>
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

          </div>
        );
      })()}

      {/* ── 备注展开区 ── */}
      {noteExpanded && (
        <div className="px-4 pb-3 pt-2 text-xs" style={{ borderTop: `1px dashed ${DIVIDER}`, position: 'relative', zIndex: 2 }} onClick={e => e.stopPropagation()}>
          {/* 备注列表 */}
          {noteItems.length === 0 && noteEditingIdx === null && (
            <div style={{ color: TXT_DIM }} className="py-1">暂无备注</div>
          )}
          {noteItems.map((note, idx) => (
            <div key={idx}>
              {idx > 0 && <div style={{ borderTop: `1px solid ${DIVIDER}` }} className="my-1.5" />}
              {noteEditingIdx === idx ? (
                <div className="flex items-center gap-1 py-0.5">
                  <input
                    autoFocus
                    className="flex-1 text-xs border rounded px-1.5 py-0.5 outline-none"
                    style={{ borderColor: '#C7D7FF', color: '#1A2340', minWidth: 0 }}
                    value={noteEditValue}
                    onChange={e => setNoteEditValue(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        if (!noteEditValue.trim()) return;
                        saveNoteItems(noteItems.map((n, i) => i === idx ? { ...n, text: noteEditValue.trim() } : n));
                        setNoteEditingIdx(null);
                      }
                      if (e.key === 'Escape') { setNoteEditingIdx(null); if (!note.text) setNoteItems(noteItems.filter((_, i) => i !== idx)); }
                    }}
                    placeholder="输入备注..."
                    maxLength={200}
                  />
                  <button
                    onClick={() => {
                      if (!noteEditValue.trim()) return;
                      saveNoteItems(noteItems.map((n, i) => i === idx ? { ...n, text: noteEditValue.trim() } : n));
                      setNoteEditingIdx(null);
                    }}
                    disabled={noteSaving}
                    className="shrink-0 text-xs px-2 py-0.5 rounded"
                    style={{ background: '#3B82F6', color: '#fff' }}
                  >{noteSaving ? '...' : '保存'}</button>
                  <button
                    onClick={() => { setNoteEditingIdx(null); if (!note.text) setNoteItems(noteItems.filter((_, i) => i !== idx)); }}
                    className="shrink-0 text-xs px-1.5 py-0.5 rounded"
                    style={{ background: '#F3F4F6', color: '#6B7280' }}
                  >取消</button>
                </div>
              ) : (
                <div className="flex gap-2 py-0.5">
                  {/* 左侧头像 */}
                  <div className="shrink-0 self-start mt-0.5">
                    {(() => {
                      const avatarUrl = note.userAvatar || (note.userId ? (membersData as any[])?.find((m: any) => m.userId === note.userId)?.avatar : null);
                      const ownerMember = !note.userId ? (membersData as any[])?.find((m: any) => m.role === 'owner') : null;
                      const finalAvatar = avatarUrl || (!note.userId ? ownerMember?.avatar : null);
                      const name = note.userName || (!note.userId ? (ownerMember?.username || ownerMember?.nickname || '') : '');
                      if (finalAvatar) return <img src={finalAvatar} alt="" className="w-6 h-6 rounded-full object-cover" style={{ border: `1px solid ${DIVIDER}` }} />;
                      if (!name) return <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ backgroundColor: '#E5E7EB' }}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>;
                      const initials = name.slice(0, 1).toUpperCase();
                      const colors = ['#6366F1','#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6'];
                      const color = colors[name.charCodeAt(0) % colors.length] || '#6366F1';
                      return <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white" style={{ backgroundColor: color }}>{initials}</div>;
                    })()}
                  </div>
                  {/* 右侧内容 */}
                  <div className="flex-1 min-w-0">
                    {note.time && <div className="text-[10px] mb-0.5" style={{ color: TXT_DIM }}>{formatNoteTime(note.time)}</div>}
                    <div className="break-all" style={{ color: TXT_PRI, fontSize: '11px', lineHeight: '1.5' }}>{note.text}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyFunderNoteText(note.text)}
                    className="shrink-0 p-1 rounded self-start mt-0.5"
                    style={{ background: 'transparent', color: TXT_PRI, border: `1px solid ${TXT_PRI}` }}
                    title="复制备注"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          ))}
          {/* 添加备注按鈕 */}
          <div style={{ borderTop: noteItems.length > 0 ? `1px solid ${DIVIDER}` : 'none' }} className="mt-1 pt-1">
            <button
              type="button"
              onClick={() => {
                const newItems = [...noteItems, { text: '', time: new Date().toISOString(), userId: currentUser?.id, userName: currentUser?.username || currentUser?.name, userAvatar: currentUser?.avatar }];
                setNoteItems(newItems);
                setNoteEditingIdx(newItems.length - 1);
                setNoteEditValue('');
              }}
              className="flex items-center gap-1"
              style={{ color: TXT_PRI }}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
              <span style={{ fontSize: '11px' }}>添加备注</span>
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
