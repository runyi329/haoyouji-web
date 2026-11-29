import { deriveStockTransferMarketValue } from './stock-transfer-percentage';

export interface StockTransferHoldingSegment {
  id?: number;
  remainingQuantity: number;
  entryPrice: number;
  startDate?: string;
  transferEntryAt?: string | null;
}

export interface StockTransferRecipientHolding extends StockTransferHoldingSegment {
  userId: number;
  segments?: StockTransferHoldingSegment[];
}

export interface StockTransferRecipientSummaryInput {
  holdings?: readonly StockTransferRecipientHolding[];
  totalQuantity?: number;
  recipientUserId: number | null;
  transferQuantity: number | null;
  transferPriceText: string;
  cnyRate: number | null;
}

export interface StockTransferRecipientSummary {
  status: 'unselected' | 'unavailable' | 'ready' | 'invalid';
  segments: StockTransferHoldingSegment[];
  existingQuantity: number | null;
  existingPercentage: number | null;
  existingEntryPrice: number | null;
  existingCost: number | null;
  combinedQuantity: number | null;
  combinedPercentage: number | null;
  combinedEntryPrice: number | null;
  combinedCost: number | null;
  combinedCostCny: number | null;
  error: string | null;
}

const MAX_VALUE = 1e9;
const ZERO = BigInt(0);
const SCALE = BigInt(100000000);
const HUNDRED = BigInt(100);
type Decimal = { coefficient: bigint; scale: number };

/** Exact integer power, compatible with the project's existing TS target. */
function powerOfTen(scale: number): bigint {
  if (!Number.isInteger(scale) || scale < 0) throw new RangeError('Invalid decimal scale');
  let result = BigInt(1);
  for (let index = 0; index < scale; index += 1) result *= BigInt(10);
  return result;
}

/** Canonical decimal values, including scientific notation; never value * 1e8. */
function decimal(value: number): Decimal {
  const [mantissa, exponent = '0'] = String(value).toLowerCase().split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  const scale = fraction.length - Number(exponent);
  const coefficient = BigInt(whole + fraction);
  return scale >= 0
    ? { coefficient, scale }
    : { coefficient: coefficient * powerOfTen(-scale), scale: 0 };
}

function dbUnits(value: unknown, allowZero: boolean): bigint | null {
  if (typeof value !== 'number' || !Number.isFinite(value)
    || value < 0 || (!allowZero && value === 0) || value > MAX_VALUE) return null;
  if (Number(value.toFixed(8)) !== value) return null;
  const parsed = decimal(value);
  if (parsed.scale > 8) return null;
  return parsed.coefficient * powerOfTen(8 - parsed.scale);
}

function decimalText(units: bigint, scale: number): string {
  const digits = String(units).padStart(scale + 1, '0');
  return scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

/** Reject conversion that changes the exact canonical decimal quantity/cost. */
function exactNumber(units: bigint, scale: number): number | null {
  const value = Number(decimalText(units, scale));
  if (!Number.isFinite(value)) return null;
  const parsed = decimal(value);
  const commonScale = Math.max(scale, parsed.scale);
  return parsed.coefficient * powerOfTen(commonScale - parsed.scale)
    === units * powerOfTen(commonScale - scale) ? value : null;
}

/** Ratios may repeat: decimal division avoids extra binary multiply/divide noise.
 * Forty fractional digits cover the legal quantity/price/percentage ranges.
 * This is a display reference, NOT integer-percentage or DB-price quantization.
 */
function ratio(numerator: bigint, denominator: bigint): number {
  return Number(decimalText(numerator * powerOfTen(40) / denominator, 40));
}

function copySegment(segment: StockTransferHoldingSegment): StockTransferHoldingSegment {
  const copy: StockTransferHoldingSegment = {
    remainingQuantity: segment.remainingQuantity,
    entryPrice: segment.entryPrice,
  };
  if (segment.id !== undefined) copy.id = segment.id;
  if (segment.startDate !== undefined) copy.startDate = segment.startDate;
  if (segment.transferEntryAt !== undefined) copy.transferEntryAt = segment.transferEntryAt;
  return copy;
}

function empty(status: StockTransferRecipientSummary['status'], error: string | null = null): StockTransferRecipientSummary {
  return {
    status, segments: [], existingQuantity: null, existingPercentage: null,
    existingEntryPrice: null, existingCost: null, combinedQuantity: null,
    combinedPercentage: null, combinedEntryPrice: null, combinedCost: null,
    combinedCostCny: null, error,
  };
}

/**
 * Pure cost-basis preview. Never rewrites history, creates a persisted segment,
 * looks up a quote, or derives wallet value/P&L. A supplied segments array,
 * including [], is authoritative; the row itself is used only if omitted.
 * Missing transfer inputs leave a ready historical summary; invalid supplied
 * inputs return invalid while preserving independently valid historical fields.
 */
export function deriveStockTransferRecipientSummary({
  holdings, totalQuantity, recipientUserId, transferQuantity, transferPriceText, cnyRate,
}: StockTransferRecipientSummaryInput): StockTransferRecipientSummary {
  if (recipientUserId === null) return empty('unselected');
  if (!Number.isSafeInteger(recipientUserId) || recipientUserId <= 0) {
    return empty('invalid', '接收方用户ID必须为有效正整数');
  }
  if (holdings === undefined) return empty('unavailable');
  if (!Array.isArray(holdings)) return empty('invalid', '接收方真实持仓数据格式无效');

  const segments: StockTransferHoldingSegment[] = [];
  let existingUnits = ZERO;
  let existingCostUnits = ZERO;
  for (const holding of holdings) {
    if (!holding || typeof holding !== 'object') {
      return empty('invalid', '接收方真实持仓数据格式无效');
    }
    if (holding.userId !== recipientUserId) continue;
    if (holding.segments !== undefined && !Array.isArray(holding.segments)) {
      return empty('invalid', '接收方原持仓分段格式无效');
    }
    const originalSegments = holding.segments === undefined ? [holding] : holding.segments;
    for (const segment of originalSegments) {
      if (!segment || typeof segment !== 'object') {
        return empty('invalid', '接收方原持仓分段格式无效');
      }
      const quantityUnits = dbUnits(segment.remainingQuantity, true);
      if (quantityUnits === null) {
        return empty('invalid', '接收方原持仓余量必须为非负数，不超过10亿且最多8位小数');
      }
      // Settled segments contribute neither quantity nor price to the average.
      if (quantityUnits === ZERO) continue;
      const priceUnits = dbUnits(segment.entryPrice, false);
      if (priceUnits === null) {
        return empty('invalid', '接收方原持仓入场价必须为正数，不超过10亿且最多8位小数');
      }
      segments.push(copySegment(segment));
      existingUnits += quantityUnits;
      existingCostUnits += quantityUnits * priceUnits;
    }
  }

  const existingQuantity = exactNumber(existingUnits, 8);
  if (existingQuantity === null || existingQuantity > MAX_VALUE) {
    return { ...empty('invalid', '接收方原持仓合计数量超过10亿或无法安全表示'), segments };
  }
  const totalUnits = dbUnits(totalQuantity, false);
  const percentage = (units: bigint): number | null => totalUnits === null
    ? null : ratio(units * HUNDRED, totalUnits);
  const summary: StockTransferRecipientSummary = {
    ...empty('ready'), segments, existingQuantity,
    existingPercentage: percentage(existingUnits),
    existingEntryPrice: existingUnits === ZERO ? null : ratio(existingCostUnits, existingUnits * SCALE),
    existingCost: exactNumber(existingCostUnits, 16),
  };
  if (summary.existingCost === null) {
    return { ...summary, status: 'invalid', error: '接收方原持仓成本无法安全表示' };
  }

  const transferUnits = transferQuantity === null ? null : dbUnits(transferQuantity, false);
  if (transferQuantity !== null && transferUnits === null) {
    return { ...summary, status: 'invalid', error: '转入数量必须为有效正数，不超过10亿且最多8位小数' };
  }
  if (transferUnits !== null) {
    const combinedUnits = existingUnits + transferUnits;
    const combinedQuantity = exactNumber(combinedUnits, 8);
    if (combinedQuantity === null || combinedQuantity > MAX_VALUE) {
      return { ...summary, status: 'invalid', error: '接收方转入后合计数量超过10亿或无法安全表示' };
    }
    summary.combinedQuantity = combinedQuantity;
    summary.combinedPercentage = percentage(combinedUnits);
  }

  const priceText = typeof transferPriceText === 'string' ? transferPriceText.trim() : '';
  if (!priceText && typeof transferPriceText === 'string') return summary;
  // Reuse existing positive decimal, <= 1e9, <= 8 decimals validation only.
  // Its floating market-value product is NOT used as historical or new cost.
  const priceValidation = deriveStockTransferMarketValue(1, transferPriceText, null);
  if (priceValidation.error !== null) {
    return { ...summary, status: 'invalid', error: priceValidation.error.replace('转让市值', '转入成本') };
  }
  if (transferUnits === null) return summary;
  const priceUnits = dbUnits(Number(priceText), false);
  if (priceUnits === null) {
    return { ...summary, status: 'invalid', error: '转入价格无法按8位十进制安全表示' };
  }
  const combinedCostUnits = existingCostUnits + transferUnits * priceUnits;
  const combinedCost = exactNumber(combinedCostUnits, 16);
  if (combinedCost === null) {
    return { ...summary, status: 'invalid', error: '接收方转入后合计成本无法安全表示' };
  }
  summary.combinedCost = combinedCost;
  summary.combinedEntryPrice = ratio(combinedCostUnits, (existingUnits + transferUnits) * SCALE);

  if (typeof cnyRate === 'number' && Number.isFinite(cnyRate) && cnyRate > 0) {
    const fx = decimal(cnyRate);
    const cnyCost = exactNumber(combinedCostUnits * fx.coefficient, 16 + fx.scale);
    if (cnyCost === null) {
      return { ...summary, status: 'invalid', error: '人民币合计成本超出范围或无法安全表示' };
    }
    summary.combinedCostCny = cnyCost;
  }
  return summary;
}
