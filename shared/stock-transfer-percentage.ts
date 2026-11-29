const MAX_VALUE = 1e9;
const DB_SCALE = BigInt(100000000);
const HUNDRED = BigInt(100);

type Decimal = { coefficient: bigint; scale: number };

/** Exact integer power without BigInt exponentiation's newer TS target requirement. */
function powerOfTen(scale: number): bigint {
  if (!Number.isInteger(scale) || scale < 0) throw new RangeError('Invalid decimal scale');
  let result = BigInt(1);
  for (let index = 0; index < scale; index += 1) result *= BigInt(10);
  return result;
}

/** Use the Number's canonical decimal value, not an unsafe quantity * 1e8. */
function decimal(value: number): Decimal {
  const [coefficient, exponent = '0'] = String(value).toLowerCase().split('e');
  const [whole, fraction = ''] = coefficient.split('.');
  const scale = fraction.length - Number(exponent);
  const digits = BigInt(whole + fraction);
  return scale >= 0
    ? { coefficient: digits, scale }
    : { coefficient: digits * powerOfTen(-scale), scale: 0 };
}

function atScale(value: Decimal, scale: number): bigint {
  return value.coefficient * powerOfTen(scale - value.scale);
}

function finitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function dbQuantity(value: unknown): value is number {
  return finitePositive(value) && value <= MAX_VALUE && Number(value.toFixed(8)) === value;
}

/**
 * Round DOWN in exact decimal arithmetic to DB's eight quantity decimals.
 * Never round up, add an epsilon, or clamp to the source. Revalidate the actual
 * Number sent to the backend: decimal-to-binary conversion must not add units.
 */
function percentageQuantity(total: Decimal, percentage: number): number | null {
  const units = total.coefficient * BigInt(percentage) * DB_SCALE
    / (HUNDRED * powerOfTen(total.scale));
  if (units === BigInt(0)) return null;
  const whole = units / DB_SCALE;
  const fraction = String(units % DB_SCALE).padStart(8, '0');
  const quantity = Number(`${whole}.${fraction}`);
  if (!dbQuantity(quantity)) return null;
  const actual = decimal(quantity);
  const scale = Math.max(actual.scale, 8);
  if (atScale(actual, scale) > units * powerOfTen(scale - 8)) return null;
  return quantity;
}

export function deriveStockTransferPercentage(
  totalQuantity: number,
  availableQuantity: number,
  percentageText: string,
): {
  valid: boolean;
  percentage: number | null;
  quantity: number | null;
  maxPercentage: number;
  availablePercentage: number;
  quantityPerPercent: number | null;
  error: string | null;
} {
  const empty = {
    valid: false,
    percentage: null,
    quantity: null,
    maxPercentage: 0,
    availablePercentage: 0,
    quantityPerPercent: null,
  };
  if (!finitePositive(totalQuantity) || totalQuantity > MAX_VALUE) {
    return { ...empty, error: '整笔持仓总量必须为有效正数，且不超过10亿' };
  }
  if (typeof availableQuantity !== 'number' || !Number.isFinite(availableQuantity)
    || availableQuantity < 0 || availableQuantity > totalQuantity) {
    return { ...empty, error: '来源当前真实余量必须为有效非负数，且不能超过整笔持仓总量' };
  }

  const total = decimal(totalQuantity);
  const available = decimal(availableQuantity);
  const scale = Math.max(total.scale, available.scale);
  const totalAtScale = atScale(total, scale);
  const availableAtScale = atScale(available, scale);
  // Exact ratio floor avoids both 28.999999999999996 and epsilon overtransfer.
  let maxPercentage = Number(availableAtScale * HUNDRED / totalAtScale);
  while (maxPercentage > 0) {
    const candidate = percentageQuantity(total, maxPercentage);
    if (candidate !== null && candidate <= availableQuantity) break;
    maxPercentage -= 1;
  }
  const guidance = {
    ...empty,
    maxPercentage,
    availablePercentage: (availableQuantity / totalQuantity) * 100,
    quantityPerPercent: percentageQuantity(total, 1),
  };
  if (availableAtScale * HUNDRED < totalAtScale) {
    return { ...guidance, error: '来源当前真实余量不足整笔持仓的1%，无法按1%整数步进转让' };
  }
  if (maxPercentage === 0) {
    return { ...guidance, error: '按整笔持仓百分比派生的数量不足8位最小精度，或无法安全表示，不能转让' };
  }
  const text = typeof percentageText === 'string' ? percentageText.trim() : '';
  if (!text) {
    return { ...guidance, error: '请输入整笔持仓总量的转让百分比（1%整数步进）' };
  }
  if (!/^\d+$/.test(text)) {
    return { ...guidance, error: '转让百分比只接受1至100的十进制整数，不接受小数、符号或指数' };
  }
  const percentage = Number(text);
  if (!Number.isFinite(percentage) || percentage < 1 || percentage > 100) {
    return { ...guidance, error: '转让百分比必须为1至100的整数' };
  }
  const parsed = { ...guidance, percentage };
  // A quantized amount fitting the source does not permit exceeding its ratio.
  if (BigInt(percentage) * totalAtScale > availableAtScale * HUNDRED) {
    return { ...parsed, error: `转让比例超过来源当前真实余量，最多可转让整笔持仓的${maxPercentage}%` };
  }
  const quantity = percentageQuantity(total, percentage);
  if (quantity === null) {
    return { ...parsed, error: '派生转让数量不足8位最小精度，或无法安全表示，不能转让' };
  }
  if (quantity > availableQuantity) {
    return { ...parsed, error: '派生转让数量超过来源当前真实余量，不能转让' };
  }
  return { ...parsed, valid: true, quantity, error: null };
}

/** New transfer-price market value, not account value or profit/loss. */
export function deriveStockTransferMarketValue(
  quantity: number | null,
  priceText: string,
  cnyRate: number | null,
): { nativeValue: number | null; cnyValue: number | null; error: string | null } {
  const empty = { nativeValue: null, cnyValue: null };
  if (!dbQuantity(quantity)) {
    return { ...empty, error: '转让数量必须为有效正数，不超过10亿且最多8位小数' };
  }
  const text = typeof priceText === 'string' ? priceText.trim() : '';
  if (!text) return { ...empty, error: '请输入本次转让价以计算转让市值' };
  if (!/^(?:\d+(?:\.\d{0,8})?|\.\d{1,8})$/.test(text)) {
    return { ...empty, error: '转让价必须为十进制正数，最多8位小数' };
  }
  const price = Number(text);
  if (!finitePositive(price) || price > MAX_VALUE || Number(price.toFixed(8)) !== price) {
    return { ...empty, error: '转让价必须大于0、不超过10亿且最多8位小数' };
  }
  const nativeValue = quantity * price;
  if (!finitePositive(cnyRate)) return { nativeValue, cnyValue: null, error: null };
  const cnyValue = nativeValue * cnyRate;
  if (!Number.isFinite(cnyValue)) {
    return { nativeValue, cnyValue: null, error: '人民币转让市值超出可计算范围' };
  }
  return { nativeValue, cnyValue, error: null };
}
