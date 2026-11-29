import { describe, expect, it } from 'vitest';
import { deriveStockTransferMarketValue, deriveStockTransferPercentage } from './stock-transfer-percentage';
import {
  deriveStockTransferRecipientSummary,
  type StockTransferHoldingSegment,
  type StockTransferRecipientHolding,
  type StockTransferRecipientSummaryInput,
} from './stock-transfer-recipient-summary';

const single: StockTransferRecipientHolding = {
  id: 11, userId: 7, remainingQuantity: 10, entryPrice: 100,
  startDate: '2026-01-01', transferEntryAt: null,
};
function summarize(overrides: Partial<StockTransferRecipientSummaryInput> = {}) {
  return deriveStockTransferRecipientSummary({
    holdings: [single], totalQuantity: 100, recipientUserId: 7,
    transferQuantity: 10, transferPriceText: '110', cnyRate: 6.5,
    ...overrides,
  });
}
function expectOriginal(result: ReturnType<typeof summarize>) {
  expect(result).toMatchObject({
    existingQuantity: 10, existingPercentage: 10, existingEntryPrice: 100, existingCost: 1000,
  });
}
function expectNoCombined(result: ReturnType<typeof summarize>) {
  expect(result).toMatchObject({
    combinedQuantity: null, combinedPercentage: null, combinedEntryPrice: null,
    combinedCost: null, combinedCostCny: null,
  });
}
function expectInvalidHistory(holding: StockTransferRecipientHolding) {
  const result = summarize({ holdings: [holding] });
  expect(result).toMatchObject({ status: 'invalid', existingQuantity: null, existingCost: null, error: expect.any(String) });
  expectNoCombined(result);
}

describe('deriveStockTransferRecipientSummary historical holding', () => {
  it('未选接收方优先unselected，不将缺失持仓伪作零', () => {
    const result = summarize({ recipientUserId: null, holdings: undefined });
    expect(result).toEqual({
      status: 'unselected', segments: [], existingQuantity: null, existingPercentage: null,
      existingEntryPrice: null, existingCost: null, combinedQuantity: null,
      combinedPercentage: null, combinedEntryPrice: null, combinedCost: null,
      combinedCostCny: null, error: null,
    });
  });

  it('已选但holdings未提供时unavailable，不能派生伪合计', () => {
    const result = summarize({ holdings: undefined });
    expect(result).toMatchObject({ status: 'unavailable', segments: [], existingQuantity: null, existingCost: null, error: null });
    expectNoCombined(result);
  });

  it.each([{ holdings: [] }, { holdings: [{ ...single, userId: 8 }] }])('真实空数组/未找到指定user是ready真实零持仓', ({ holdings }) => {
    expect(summarize({ holdings })).toEqual({
      status: 'ready', segments: [], existingQuantity: 0, existingPercentage: 0,
      existingEntryPrice: null, existingCost: 0, combinedQuantity: 10,
      combinedPercentage: 10, combinedEntryPrice: 110, combinedCost: 1100,
      combinedCostCny: 7150, error: null,
    });
  });

  it('single original保留原始入场价/日期，按新转入价计算新增成本', () => {
    expect(summarize()).toEqual({
      status: 'ready', segments: [{ id: 11, remainingQuantity: 10, entryPrice: 100, startDate: '2026-01-01', transferEntryAt: null }],
      existingQuantity: 10, existingPercentage: 10, existingEntryPrice: 100, existingCost: 1000,
      combinedQuantity: 20, combinedPercentage: 20, combinedEntryPrice: 105,
      combinedCost: 2100, combinedCostCny: 13650, error: null,
    });
  });

  it('优先多段不同价/日期/转入时间，忽略汇总行价格及数量', () => {
    const segments = [
      { id: 12, remainingQuantity: 2, entryPrice: 100, startDate: '2026-01-02', transferEntryAt: null },
      { id: 13, remainingQuantity: 3, entryPrice: 120, startDate: '2026-02-03', transferEntryAt: '2026-02-03T12:00:00Z' },
    ];
    const result = summarize({ holdings: [{ ...single, remainingQuantity: NaN, entryPrice: NaN, segments }], transferQuantity: 5 });
    expect(result).toMatchObject({
      status: 'ready', segments, existingQuantity: 5, existingCost: 560, existingEntryPrice: 112,
      existingPercentage: 5, combinedQuantity: 10, combinedPercentage: 10,
      combinedCost: 1110, combinedEntryPrice: 111, combinedCostCny: 7215,
    });
  });

  it('multiple用户只筛选recipientUserId，累加其所有行与原分段', () => {
    const result = summarize({ holdings: [
      { ...single, userId: 8, remainingQuantity: -1, entryPrice: NaN },
      { ...single, remainingQuantity: 2, entryPrice: 90 },
      { ...single, remainingQuantity: 999, entryPrice: 999, segments: [
        { remainingQuantity: 3, entryPrice: 110, startDate: '2026-03-01' },
      ] },
    ] });
    expect(result).toMatchObject({ status: 'ready', existingQuantity: 5, existingCost: 510, existingEntryPrice: 102 });
    expect(result.segments).toHaveLength(2);
  });

  it('segments真实[]权威，不fallback行自身制造持仓', () => {
    const result = summarize({ holdings: [{ ...single, segments: [] }] });
    expect(result).toMatchObject({ status: 'ready', segments: [], existingQuantity: 0, existingCost: 0, existingEntryPrice: null });
  });

  it('零段/已结清不计原成本、均价，不使用零段非法价格', () => {
    const result = summarize({ holdings: [{ ...single, segments: [
      { remainingQuantity: 0, entryPrice: NaN, startDate: '2025-01-01' },
      { remainingQuantity: 0, entryPrice: -1 },
      { remainingQuantity: 2, entryPrice: 80, transferEntryAt: '2026-01-02' },
    ] }] });
    expect(result).toMatchObject({ status: 'ready', existingQuantity: 2, existingEntryPrice: 80, existingCost: 160 });
    expect(result.segments).toEqual([{ remainingQuantity: 2, entryPrice: 80, transferEntryAt: '2026-01-02' }]);
  });

  it('仅零段是真实零持仓且原参考均价null', () => {
    expect(summarize({ holdings: [{ ...single, remainingQuantity: 0, entryPrice: NaN }] })).toMatchObject({
      status: 'ready', segments: [], existingQuantity: 0, existingPercentage: 0, existingCost: 0, existingEntryPrice: null,
    });
  });

  it.each([-1, NaN, Infinity, -Infinity, 1e9 + 1, 1e-9, 0.123456789, 0.1 + 0.2])(
    '非法历史qty %s不可默认零或加epsilon恢复', remainingQuantity => {
      expectInvalidHistory({ ...single, remainingQuantity });
    },
  );

  it.each([0, -1, NaN, Infinity, -Infinity, 1e9 + 1, 1e-9, 0.123456789])(
    '有效余量但非法历史price %s不能用0/转入价替代', entryPrice => {
      expectInvalidHistory({ ...single, entryPrice });
    },
  );

  it('有效段后出现坏段仍invalid，不偷偷部分求和', () => {
    expectInvalidHistory({ ...single, segments: [single, { remainingQuantity: -1, entryPrice: 100 }] });
  });

  it('历史总数量超过DB上限明确invalid', () => {
    const result = summarize({ holdings: [single, { ...single, remainingQuantity: 1e9 }], transferQuantity: null });
    expect(result).toMatchObject({ status: 'invalid', existingQuantity: null, error: expect.stringContaining('超过10亿') });
  });

  it('历史合计8位decimal不能由Number精确表达时拒绝而非覆盖记录', () => {
    const result = summarize({ holdings: [
      { ...single, remainingQuantity: 119753085.44975306, entryPrice: 1 },
      { ...single, remainingQuantity: 0.00000001, entryPrice: 1 },
    ] });
    expect(result).toMatchObject({ status: 'invalid', existingQuantity: null, error: expect.stringContaining('无法安全表示') });
  });

  it('历史成本不可安全表达时null/invalid，但已验证原数量仍显示', () => {
    const result = summarize({ holdings: [
      { ...single, remainingQuantity: 1e9, entryPrice: 1e9 },
      { ...single, remainingQuantity: 0.00000001, entryPrice: 0.00000001 },
    ] });
    // Quantity itself is already unsafe; use <= 1e9 safe quantity for cost case.
    expect(result.status).toBe('invalid');
    const costResult = summarize({ holdings: [
      { ...single, remainingQuantity: 999999999, entryPrice: 1e9 },
      { ...single, remainingQuantity: 1, entryPrice: 0.00000001 },
    ], transferQuantity: null });
    expect(costResult).toMatchObject({ status: 'invalid', existingQuantity: 1e9, existingCost: null, error: expect.stringContaining('成本无法安全表示') });
  });
});

describe('transfer input, denominator and FX', () => {
  it('价格编辑100→110只更新合计成本和均价，原记录及原成本不变', () => {
    const oldPrice = summarize({ transferPriceText: '100' });
    const newPrice = summarize({ transferPriceText: '110' });
    expectOriginal(oldPrice);
    expectOriginal(newPrice);
    expect(oldPrice).toMatchObject({ combinedQuantity: 20, combinedCost: 2000, combinedEntryPrice: 100 });
    expect(newPrice).toMatchObject({ combinedQuantity: 20, combinedCost: 2100, combinedEntryPrice: 105 });
    expect(newPrice.segments).toEqual(oldPrice.segments);
  });

  it('数量编辑改变合计qty/比例/成本/参考均价，不改原持仓', () => {
    const first = summarize({ transferQuantity: 10 });
    const second = summarize({ transferQuantity: 5 });
    expectOriginal(first);
    expectOriginal(second);
    expect(second).toMatchObject({ combinedQuantity: 15, combinedPercentage: 15, combinedCost: 1550 });
    expect(second.combinedEntryPrice).toBeCloseTo(103.33333333333333, 12);
  });

  it('没有transferqty时combined全null，原信息可用', () => {
    const result = summarize({ transferQuantity: null });
    expectOriginal(result);
    expect(result.status).toBe('ready');
    expectNoCombined(result);
  });

  it.each(['', ' '])('空价格%s保留数量合计/比例，但不能伪造成本/均价', transferPriceText => {
    const result = summarize({ transferPriceText });
    expectOriginal(result);
    expect(result).toMatchObject({ status: 'ready', combinedQuantity: 20, combinedPercentage: 20, combinedCost: null, combinedEntryPrice: null, combinedCostCny: null });
  });

  it.each([0, -1, NaN, Infinity, -Infinity, 1e9 + 1, 1e-9, 0.123456789, 0.1 + 0.2])(
    '非法转入qty %s显示原持仓但不计算合计', transferQuantity => {
      const result = summarize({ transferQuantity });
      expectOriginal(result);
      expect(result).toMatchObject({ status: 'invalid', error: expect.any(String) });
      expectNoCombined(result);
    },
  );

  it.each(['0', '0.00000000', '-1', '+1', 'NaN', 'Infinity', '1e2', '0x10', '100元', '1.123456789', '0.000000001', '1000000001', '9'.repeat(400)])(
    '非法转入价格%s复用现有验证且保留真实历史', transferPriceText => {
      const result = summarize({ transferPriceText });
      expectOriginal(result);
      expect(result).toMatchObject({ status: 'invalid', combinedQuantity: 20, combinedPercentage: 20, combinedCost: null, combinedEntryPrice: null, combinedCostCny: null });
      expect(result.error).toBe(deriveStockTransferMarketValue(1, transferPriceText, null).error);
    },
  );

  it.each([' 90 ', '90.00000000', '.5', '5.', '00090', '0.00000001'])('兼容既有合法十进制价格%s', transferPriceText => {
    const result = summarize({ holdings: [], transferQuantity: 1, transferPriceText, cnyRate: null });
    expect(result).toMatchObject({ status: 'ready', combinedCost: Number(transferPriceText), combinedEntryPrice: Number(transferPriceText), error: null });
  });

  it.each([undefined, 0, -1, NaN, Infinity, -Infinity, 1e9 + 1, 1e-9, 0.123456789])(
    '缺失/无效total %s只让比例null，兼容quantity模式', totalQuantity => {
      const result = summarize({ totalQuantity });
      expect(result).toMatchObject({
        status: 'ready', existingQuantity: 10, existingPercentage: null, existingEntryPrice: 100,
        existingCost: 1000, combinedQuantity: 20, combinedPercentage: null,
        combinedCost: 2100, combinedEntryPrice: 105,
      });
    },
  );

  it.each([null, undefined, 0, -1, NaN, Infinity, -Infinity])('缺失/无效FX %s仅人民币null，不fallback', cnyRate => {
    const result = summarize({ cnyRate: cnyRate as number | null });
    expectOriginal(result);
    expect(result).toMatchObject({ status: 'ready', combinedCost: 2100, combinedEntryPrice: 105, combinedCostCny: null, error: null });
  });

  it('真实6.654FX计算成本，不借市值或默认汇率', () => {
    expect(summarize({ cnyRate: 6.654 })).toMatchObject({ combinedCost: 2100, combinedCostCny: 13973.4, status: 'ready' });
  });

  it('巨大FX溢出仅人民币null，保留全部原币结果且明确invalid', () => {
    const result = summarize({ cnyRate: Number.MAX_VALUE });
    expectOriginal(result);
    expect(result).toMatchObject({ status: 'invalid', combinedQuantity: 20, combinedCost: 2100, combinedEntryPrice: 105, combinedCostCny: null, error: expect.stringContaining('人民币') });
  });

  it('FX小到不可安全表达时不伪造人民币0', () => {
    const result = summarize({ holdings: [], transferQuantity: 0.00000001, transferPriceText: '0.00000001', cnyRate: Number.MIN_VALUE });
    expect(result).toMatchObject({ status: 'invalid', combinedCost: 1e-16, combinedCostCny: null });
  });

  it('转入后超过DB上限不clamp，原持仓可用', () => {
    const result = summarize({ holdings: [{ ...single, remainingQuantity: 1e9 }], transferQuantity: 1 });
    expect(result).toMatchObject({ status: 'invalid', existingQuantity: 1e9, combinedQuantity: null, combinedCost: null, error: expect.stringContaining('超过10亿') });
  });

  it('转入后合计qty不可安全表达不能覆盖原记录', () => {
    const result = summarize({ holdings: [{ ...single, remainingQuantity: 119753085.44975306, entryPrice: 1 }], transferQuantity: 0.00000001 });
    expect(result).toMatchObject({ status: 'invalid', existingQuantity: 119753085.44975306, combinedQuantity: null, error: expect.stringContaining('无法安全表示') });
  });

  it('转入后成本不可安全表达时保留qty/比例和原成本', () => {
    const result = summarize({ holdings: [{ ...single, remainingQuantity: 999999999, entryPrice: 1e9 }], totalQuantity: 1e9, transferQuantity: 1, transferPriceText: '0.00000001', cnyRate: null });
    expect(result).toMatchObject({ status: 'invalid', existingQuantity: 999999999, existingCost: 999999999000000000, combinedQuantity: 1e9, combinedPercentage: 100, combinedCost: null, error: expect.stringContaining('合计成本') });
  });
});

describe('exact decimal calculations and immutability', () => {
  it('0.1+0.2数量及成本精确求和无二进制噪声', () => {
    const result = summarize({ holdings: [
      { ...single, remainingQuantity: 0.1, entryPrice: 1 },
      { ...single, remainingQuantity: 0.2, entryPrice: 1 },
    ], totalQuantity: 1, transferQuantity: 0.1, transferPriceText: '1', cnyRate: 0.1 });
    expect(result).toMatchObject({ status: 'ready', existingQuantity: 0.3, existingPercentage: 30, existingCost: 0.3, existingEntryPrice: 1,
      combinedQuantity: 0.4, combinedPercentage: 40, combinedCost: 0.4, combinedEntryPrice: 1, combinedCostCny: 0.04 });
  });

  it('成本0.1+0.2精确合计，FX0.1不产生0.030000000000000006', () => {
    expect(summarize({ holdings: [{ ...single, remainingQuantity: 1, entryPrice: 0.1 }], totalQuantity: 10, transferQuantity: 1, transferPriceText: '0.2', cnyRate: 0.1 })).toMatchObject({
      status: 'ready', existingCost: 0.1, combinedCost: 0.3, combinedEntryPrice: 0.15, combinedCostCny: 0.03,
    });
  });

  it('整笔655与derived5%32.75同口径，不用接收方已有量作分母', () => {
    const transfer = deriveStockTransferPercentage(655, 163.75, '5');
    expect(summarize({ holdings: [{ ...single, remainingQuantity: 65.5 }], totalQuantity: 655, transferQuantity: transfer.quantity })).toMatchObject({
      status: 'ready', existingPercentage: 10, combinedPercentage: 15, combinedQuantity: 98.25,
    });
  });

  it('8位向下量化派生quantity的实际比例，不宣称整数1%', () => {
    const transfer = deriveStockTransferPercentage(0.12345678, 0.12345678, '1');
    expect(transfer.quantity).toBe(0.00123456);
    const result = summarize({ holdings: [], totalQuantity: 0.12345678, transferQuantity: transfer.quantity, transferPriceText: '100', cnyRate: null });
    expect(result.status).toBe('ready');
    expect(result.combinedPercentage).toBeCloseTo(0.9999936819994819, 14);
    expect(result.combinedPercentage).not.toBe(1);
    expect(result.combinedQuantity).toBe(0.00123456);
  });

  it('非整数比例不舍入至整数，不clamp100%', () => {
    const result = summarize({ totalQuantity: 6, transferQuantity: 1 });
    expect(result.existingPercentage).toBeCloseTo(166.66666666666666, 12);
    expect(result.combinedPercentage).toBeCloseTo(183.33333333333333, 12);
  });

  it('原比例16.666...保留小数参考', () => {
    expect(summarize({ totalQuantity: 60 }).existingPercentage).toBeCloseTo(16.666666666666668, 12);
  });

  it('最小数量与价格成本1e-16不按金额2位提前归零', () => {
    const result = summarize({ holdings: [{ ...single, remainingQuantity: 0.00000001, entryPrice: 0.00000001 }], totalQuantity: 0.000001, transferQuantity: 0.00000001, transferPriceText: '0.00000001', cnyRate: 1 });
    expect(result).toMatchObject({ status: 'ready', existingCost: 1e-16, combinedCost: 2e-16, existingEntryPrice: 1e-8, combinedEntryPrice: 1e-8, combinedCostCny: 2e-16 });
  });

  it('合法10亿数量与价不使用不安全quantity*1e8 Number整数', () => {
    expect(summarize({ holdings: [], totalQuantity: 1e9, transferQuantity: 1e9, transferPriceText: '1000000000', cnyRate: 1 })).toMatchObject({
      status: 'ready', existingQuantity: 0, combinedQuantity: 1e9, combinedPercentage: 100, combinedCost: 1e18, combinedEntryPrice: 1e9, combinedCostCny: 1e18,
    });
  });

  it('价格8位/金额2位由UI处理，helper不提前round', () => {
    const result = summarize({ holdings: [], transferQuantity: 0.12345678, transferPriceText: '1', cnyRate: null });
    expect(result.combinedCost).toBe(0.12345678);
    expect(result.combinedCost).not.toBe(0.12);
  });

  it('冻结inputs/每行/segments均可运行，返回拷贝不会改历史或注入新分段', () => {
    const originalSegments: StockTransferHoldingSegment[] = [
      { id: 20, remainingQuantity: 2, entryPrice: 90, startDate: '2026-01-01', transferEntryAt: null },
      { id: 21, remainingQuantity: 3, entryPrice: 100, startDate: '2026-02-01', transferEntryAt: '2026-02-01T00:00:00Z' },
    ];
    originalSegments.forEach(Object.freeze);
    Object.freeze(originalSegments);
    const holding = Object.freeze({ ...single, segments: originalSegments });
    const holdings = Object.freeze([holding]);
    const input = Object.freeze({ holdings, totalQuantity: 100, recipientUserId: 7, transferQuantity: 5, transferPriceText: '110', cnyRate: 1 });
    const before = JSON.stringify(input);
    const result = deriveStockTransferRecipientSummary(input);
    expect(result.status).toBe('ready');
    expect(result.segments).toEqual(originalSegments);
    expect(result.segments).not.toBe(originalSegments);
    expect(result.segments[0]).not.toBe(originalSegments[0]);
    result.segments[0].entryPrice = 999;
    result.segments[0].startDate = '2099-01-01';
    result.segments.push({ remainingQuantity: 1, entryPrice: 1 });
    expect(JSON.stringify(input)).toBe(before);
    const next = deriveStockTransferRecipientSummary({ ...input, transferPriceText: '100' });
    expect(next.segments).toEqual(originalSegments);
    expect(next.existingCost).toBe(480);
    expect(next.existingEntryPrice).toBe(96);
    expect(next.segments).toHaveLength(2);
  });

  it('fallback行仅返回固定segment字段，不泄露userId或segments', () => {
    expect(summarize().segments[0]).not.toHaveProperty('userId');
    expect(summarize().segments[0]).not.toHaveProperty('segments');
  });

  it.each([0, -1, NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1])('非法recipient ID %s明确invalid', recipientUserId => {
    expect(summarize({ recipientUserId })).toMatchObject({ status: 'invalid', existingQuantity: null, error: expect.any(String) });
  });

  it('运行时错型qty/price/holdings/segments不会throw或返回伪0', () => {
    expectInvalidHistory({ ...single, remainingQuantity: null as unknown as number });
    expectInvalidHistory({ ...single, entryPrice: '100' as unknown as number });
    expect(summarize({ holdings: null as unknown as StockTransferRecipientHolding[] }).status).toBe('invalid');
    expect(summarize({ holdings: [{ ...single, segments: null as unknown as StockTransferHoldingSegment[] }] }).status).toBe('invalid');
    expect(summarize({ holdings: [{ ...single, segments: [null as unknown as StockTransferHoldingSegment] }] }).status).toBe('invalid');
    expect(summarize({ transferQuantity: undefined as unknown as number }).status).toBe('invalid');
    expect(summarize({ transferPriceText: null as unknown as string }).status).toBe('invalid');
  });
});
