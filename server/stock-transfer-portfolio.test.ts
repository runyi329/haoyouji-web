import { describe, expect, it } from 'vitest';
import type { StockTransferClosure } from '../shared/stock-participation-transfer';
import { aggregateFrozenStockSaleAmounts, type StockSaleFxLock } from './stock-sale-fx-locks';
import {
  aggregateTransferClosuresByParticipation,
  frozenTransferredParticipationAmounts,
  groupStockParticipationSegments,
} from './shared/stock-transfer-portfolio';

const at = '2026-11-27T06:00:00.000Z';
const later = '2026-11-28T06:00:00.000Z';
function closure(overrides: Partial<StockTransferClosure> = {}): StockTransferClosure {
  const c = {
    id: 1, transferId: 11, participationId: 101, recipientParticipationId: 201,
    lotId: 1, fromUserId: 1, toUserId: 2, quantity: 40,
    entryPrice: 100, transferPrice: 90, countedTransferPrice: 90, entryCountedOffset: 0,
    currency: 'CNY' as const, fxRate: 1, fxAsOf: '2026-11-27T05:59:00.000Z',
    effectiveAt: at, settlementDate: '2026-11-27', ...overrides,
  };
  const raw = (c.entryPrice - c.transferPrice) * c.quantity;
  const counted = (c.entryPrice - c.countedTransferPrice + c.entryCountedOffset) * c.quantity;
  return { rawRealizedPnl: raw, countedRealizedPnl: counted,
    rawRealizedPnlCny: raw * c.fxRate, countedRealizedPnlCny: counted * c.fxRate,
    ...c };
}
function row(overrides: Record<string, any> = {}): Record<string, any> & {
  id: number; userId: number; allocatedQuantity: number; remainingQuantity: number; entryPrice: number;
} {
  return {
    id: 101, userId: 1, allocatedQuantity: 100, remainingQuantity: 60, entryPrice: 100,
    startDate: '2026-11-01', assignedAt: '2026-11-01T00:00:00.000Z', pauseDate: '',
    closedQuantity: 0, realizedPnl: 400, rawRealizedPnl: 400, countedRealizedPnl: 400,
    realizedPnlCny: 400, closedBuyValueCny: 4000, closedSellValueCny: 3600,
    floatingPnl: 1200, countedFloatingPnl: 1200, totalPnl: 1600, countedTotalPnl: 1600,
    marketValue: 4800, countedMarketValue: 4800, ratio: 0.8, ...overrides,
  };
}
const aggregate = (c: StockTransferClosure = closure()) =>
  aggregateTransferClosuresByParticipation([c]).get(c.participationId)!;
function saleBase(currency: 'CNY' | 'USD' | 'USDT' = 'CNY', rate = 1, lockTime = at) {
  const lock: StockSaleFxLock = {
    eventId: 7, ledgerId: 37, categoryId: 90250, currency, cnyRate: rate,
    quoteAsOf: lockTime, lockedAt: lockTime, source: 'test_saved_fx', lockKind: 'sale',
  };
  return aggregateFrozenStockSaleAmounts([{ eventId: 7, currency,
    buyValue: 2000, sellValue: 1800, realizedPnl: 200, lock }]);
}

describe('aggregateTransferClosuresByParticipation', () => {
  it('空集合产生空Map，不创建真实卖出或钱包字段', () => {
    expect(aggregateTransferClosuresByParticipation([])).toEqual(new Map());
    expect(Object.keys(aggregate())).toEqual([
      'quantity', 'rawRealizedPnl', 'countedRealizedPnl', 'rawRealizedPnlCny', 'countedRealizedPnlCny',
      'buyValueCny', 'rawSellValueCny', 'countedSellValueCny', 'fxRate', 'fxLockedAt',
    ]);
  });
  it('CNY部分转让冻结源counterparty收益，不给recipient复制历史成本', () => {
    const map = aggregateTransferClosuresByParticipation([closure()]);
    expect(map.get(101)).toEqual({ quantity: 40, rawRealizedPnl: 400, countedRealizedPnl: 400,
      rawRealizedPnlCny: 400, countedRealizedPnlCny: 400, buyValueCny: 4000,
      rawSellValueCny: 3600, countedSellValueCny: 3600, fxRate: 1, fxLockedAt: at });
    expect(map.has(201)).toBe(false);
  });
  it('转让价格上涨为客户亏损，方向不颠倒', () => {
    expect(aggregate(closure({ transferPrice: 110, countedTransferPrice: 110 })))
      .toMatchObject({ rawRealizedPnl: -400, rawRealizedPnlCny: -400 });
  });
  it('完全转让及零收益保留完整冻结值', () => {
    expect(aggregate(closure({ quantity: 100, transferPrice: 100, countedTransferPrice: 100 })))
      .toMatchObject({ quantity: 100, rawRealizedPnl: 0, buyValueCny: 10000, rawSellValueCny: 10000 });
  });
  it('计入收益包含冻结entry offset，effective counted exit保持buy-sell=pnl', () => {
    const result = aggregate(closure({ countedTransferPrice: 85, entryCountedOffset: -2 }));
    expect(result.countedRealizedPnl).toBe(520);
    expect(result.countedSellValueCny).toBe(3480);
    expect(result.buyValueCny - result.countedSellValueCny).toBe(result.countedRealizedPnlCny);
  });
  it.each(['USD', 'USDT'] as const)('%s沿用每条保存汇率，不重新取最新FX', currency => {
    const result = aggregate(closure({ currency, fxRate: 6.5 }));
    expect(result).toMatchObject({ buyValueCny: 26000, rawSellValueCny: 23400,
      rawRealizedPnlCny: 2600, fxRate: 6.5 });
  });
  it('同段多次转让累加、不同段分开，最新锁定时间不是quoteAsOf', () => {
    const results = aggregateTransferClosuresByParticipation([
      closure({ id: 2, quantity: 10, effectiveAt: later }),
      closure(), closure({ id: 3, participationId: 301, quantity: 5 }),
    ]);
    expect(results.size).toBe(2);
    expect(results.get(101)).toMatchObject({ quantity: 50, rawRealizedPnl: 500, fxRate: 1, fxLockedAt: later });
    expect(results.get(301)?.quantity).toBe(5);
  });
  it('混合FX保留逐条CNY总额，并不伪造一个最新汇率', () => {
    const result = aggregateTransferClosuresByParticipation([
      closure({ currency: 'USD', fxRate: 6, quantity: 10 }),
      closure({ id: 2, currency: 'USDT', fxRate: 7, quantity: 10 }),
      closure({ id: 3, quantity: 10 }),
    ]).get(101)!;
    expect(result).toMatchObject({ quantity: 30, rawRealizedPnl: 300,
      rawRealizedPnlCny: 1400, buyValueCny: 14000, rawSellValueCny: 12600, fxRate: null });
  });
  it('原币盈亏抵销不意味着冻结CNY为零', () => {
    const result = aggregateTransferClosuresByParticipation([
      closure({ currency: 'USD', fxRate: 6, quantity: 10 }),
      closure({ id: 2, currency: 'USD', fxRate: 7, quantity: 10, transferPrice: 110, countedTransferPrice: 110 }),
    ]).get(101)!;
    expect(result.rawRealizedPnl).toBe(0);
    expect(result.rawRealizedPnlCny).toBe(-100);
    expect(result.fxRate).toBeNull();
  });
  it.each([NaN, Infinity, -Infinity, 0, -1])('拒绝非有限或非正quantity %s', quantity => {
    expect(() => aggregate(closure({ quantity }))).toThrow();
  });
  it.each([NaN, Infinity, -Infinity, 0, -1])('拒绝非有限或非正保存FX %s', fxRate => {
    expect(() => aggregate(closure({ currency: 'USD', fxRate }))).toThrow();
  });
  it.each(['rawRealizedPnl', 'countedRealizedPnl', 'rawRealizedPnlCny', 'countedRealizedPnlCny'] as const)
    ('拒绝%s经济关系损坏及NaN，不转零', field => {
      expect(() => aggregate({ ...closure(), [field]: NaN })).toThrow();
      expect(() => aggregate({ ...closure(), [field]: 999 })).toThrow();
    });
  it('拒绝CNY非identity汇率和无效价格基线', () => {
    expect(() => aggregate(closure({ fxRate: 6 }))).toThrow();
    expect(() => aggregate(closure({ entryPrice: NaN }))).toThrow();
    expect(() => aggregate(closure({ entryCountedOffset: Infinity }))).toThrow();
    expect(() => aggregate(closure({ effectiveAt: 'unknown' }))).toThrow();
  });
  it('允许保存精度误差并累加权威保存CNY，不回算覆盖', () => {
    const c = { ...closure(), rawRealizedPnlCny: 400 + 5e-9 };
    expect(aggregate(c).rawRealizedPnlCny).toBe(c.rawRealizedPnlCny);
  });
  it('溢出拒绝而不是NaN/Infinity转零', () => {
    expect(() => aggregate(closure({ entryPrice: Number.MAX_VALUE, quantity: 10 }))).toThrow();
  });
  it('不扩展backend已处理的同user限制，纯经济聚合不涉及所有权操作', () => {
    expect(aggregate(closure({ fromUserId: 1, toUserId: 1 })).rawRealizedPnl).toBe(400);
  });
  it('不会修改冻结输入', () => {
    const c = Object.freeze(closure());
    const input = Object.freeze([c]);
    expect(aggregateTransferClosuresByParticipation(input).get(101)?.quantity).toBe(40);
    expect(c.quantity).toBe(40);
  });
});

describe('frozenTransferredParticipationAmounts', () => {
  it('无两类历史返回既有空聚合', () => {
    expect(frozenTransferredParticipationAmounts(undefined, undefined))
      .toEqual(aggregateFrozenStockSaleAmounts([]));
  });
  it('无转让保留真实卖出冻结金额，不改输入', () => {
    const base = Object.freeze(saleBase());
    expect(frozenTransferredParticipationAmounts(base, undefined)).toEqual(base);
    expect(frozenTransferredParticipationAmounts(base, undefined)).not.toBe(base);
  });
  it('只有转让也具有可信冻结汇率', () => {
    expect(frozenTransferredParticipationAmounts(undefined, aggregate()))
      .toEqual({ buyValueCny: 4000, sellValueCny: 3600, realizedPnlCny: 400,
        fxLocked: true, fxRate: 1, fxLockedAt: at });
  });
  it('转让计入口径选择保存的counted值', () => {
    const t = aggregate(closure({ countedTransferPrice: 85, entryCountedOffset: -2 }));
    expect(frozenTransferredParticipationAmounts(undefined, t, true))
      .toMatchObject({ buyValueCny: 4000, sellValueCny: 3480, realizedPnlCny: 520 });
    expect(frozenTransferredParticipationAmounts(undefined, t))
      .toMatchObject({ sellValueCny: 3600, realizedPnlCny: 400 });
  });
  it('曾真实卖出再转让，二者金额相加但不创造closedQuantity', () => {
    const result = frozenTransferredParticipationAmounts(saleBase(), aggregate());
    expect(result).toMatchObject({ buyValueCny: 6000, sellValueCny: 5400, realizedPnlCny: 600, fxRate: 1 });
    expect(result).not.toHaveProperty('closedQuantity');
  });
  it.each(['USD', 'USDT'] as const)('%s真实卖出与转让混FX，CNY按保存金额相加', currency => {
    const transfer = aggregate(closure({ currency, fxRate: 7, effectiveAt: later }));
    expect(frozenTransferredParticipationAmounts(saleBase(currency, 6), transfer))
      .toEqual({ buyValueCny: 40000, sellValueCny: 36000, realizedPnlCny: 4000,
        fxLocked: true, fxRate: null, fxLockedAt: later });
  });
  it('同FX保留汇率，最新锁定时间与输入顺序无关', () => {
    const transfer = aggregate(closure({ currency: 'USD', fxRate: 6 }));
    expect(frozenTransferredParticipationAmounts(saleBase('USD', 6, later), transfer))
      .toMatchObject({ fxRate: 6, fxLockedAt: later });
  });
  it('缺少真实外币卖出证据仍为未知，不能用已知转让覆盖', () => {
    const unknown = aggregateFrozenStockSaleAmounts([{ eventId: 7, currency: 'USD',
      buyValue: 2000, sellValue: 1800, realizedPnl: 200 }]);
    expect(frozenTransferredParticipationAmounts(unknown, aggregate()))
      .toEqual({ buyValueCny: null, sellValueCny: null, realizedPnlCny: null,
        fxLocked: false, fxRate: null, fxLockedAt: null });
  });
  it('部分null逐字段传播，不丢未知或抹掉别的已知值', () => {
    const base = { ...saleBase(), buyValueCny: null, fxLocked: false };
    expect(frozenTransferredParticipationAmounts(base, aggregate()))
      .toMatchObject({ buyValueCny: null, sellValueCny: 5400, realizedPnlCny: 600, fxLocked: false, fxRate: null });
  });
  it('已经混合FX的真实聚合不能被相同latest rate恢复成单FX', () => {
    const base = { ...saleBase('USD', 6), fxRate: null };
    expect(frozenTransferredParticipationAmounts(base, aggregate(closure({ currency: 'USD', fxRate: 6 }))).fxRate)
      .toBeNull();
  });
  it('NaN baseline传播null，NaN转让总额拒绝', () => {
    expect(frozenTransferredParticipationAmounts({ ...saleBase(), realizedPnlCny: NaN }, aggregate()).realizedPnlCny)
      .toBeNull();
    expect(() => frozenTransferredParticipationAmounts(undefined, { ...aggregate(), rawRealizedPnlCny: NaN }))
      .toThrow();
  });
});

describe('groupStockParticipationSegments', () => {
  it('空展示输出空数组', () => {
    expect(groupStockParticipationSegments([], [])).toEqual([]);
  });
  it('只有未转让单段保持旧原形及identity，不额外添加字段', () => {
    const original = Object.freeze(row());
    expect(groupStockParticipationSegments(Object.freeze([original]), [closure({ participationId: 999, recipientParticipationId: 998 })])[0])
      .toBe(original);
    expect(groupStockParticipationSegments([original], [])[0]).not.toHaveProperty('segments');
  });
  it('典型100@100转40@90 current80：源1600、接收400，不承接source旧价', () => {
    const source = row();
    const target = row({ id: 201, userId: 2, allocatedQuantity: 40, remainingQuantity: 40, entryPrice: 90,
      realizedPnl: 0, rawRealizedPnl: 0, countedRealizedPnl: 0, realizedPnlCny: 0,
      closedBuyValueCny: 0, closedSellValueCny: 0, floatingPnl: 400, countedFloatingPnl: 400,
      totalPnl: 400, countedTotalPnl: 400, marketValue: 3200, countedMarketValue: 3200 });
    const results = groupStockParticipationSegments([source, target], [closure()]);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ allocatedQuantity: 60, historicalAllocatedQuantity: 100,
      transferOutQuantity: 40, remainingQuantity: 60, entryPrice: 100, floatingPnl: 1200, totalPnl: 1600,
      closedQuantity: 0, hasTransferHistory: true, hasMultipleSegments: false });
    expect(results[1]).toMatchObject({ allocatedQuantity: 40, entryPrice: 90, floatingPnl: 400,
      totalPnl: 400, transferOutQuantity: 0, hasTransferHistory: true });
    expect(results[0].segments[0]).toBe(source);
    expect(results[1].segments[0]).toBe(target);
  });
  it('全部转出显示allocated0、原始分段和冻结收益仍保留', () => {
    const result = groupStockParticipationSegments([row({ remainingQuantity: 0, floatingPnl: 0,
      totalPnl: 1000, realizedPnl: 1000 })], [closure({ quantity: 100 })])[0];
    expect(result).toMatchObject({ allocatedQuantity: 0, historicalAllocatedQuantity: 100,
      remainingQuantity: 0, entryPrice: 100, totalPnl: 1000, closedQuantity: 0 });
    expect(result.segments[0].allocatedQuantity).toBe(100);
  });
  it('同user原持仓与多次承接按user合并，id和所有原始段保留', () => {
    const a = row({ id: 201, userId: 2, allocatedQuantity: 20, remainingQuantity: 20, entryPrice: 120 });
    const b = row({ id: 202, userId: 2, allocatedQuantity: 40, remainingQuantity: 40, entryPrice: 90 });
    const c = row({ id: 203, userId: 2, allocatedQuantity: 10, remainingQuantity: 10, entryPrice: 70 });
    const result = groupStockParticipationSegments([a, b, c], [
      closure({ recipientParticipationId: 202 }),
      closure({ id: 2, recipientParticipationId: 203, quantity: 10, transferPrice: 70, countedTransferPrice: 70 }),
    ])[0];
    expect(result).toMatchObject({ id: 201, userId: 2, allocatedQuantity: 70,
      historicalAllocatedQuantity: 70, remainingQuantity: 70, hasMultipleSegments: true, hasTransferHistory: true });
    expect(result.entryPrice).toBeCloseTo((20 * 120 + 40 * 90 + 10 * 70) / 70);
    expect(result.segments).toEqual([a, b, c]);
  });
  it('承接段再次部分转出，不重复计历史allocated', () => {
    const a = row({ id: 201, userId: 2, allocatedQuantity: 40, remainingQuantity: 30, entryPrice: 90 });
    const b = row({ id: 202, userId: 2, allocatedQuantity: 20, remainingQuantity: 20, entryPrice: 80 });
    const result = groupStockParticipationSegments([a, b], [closure(),
      closure({ id: 2, participationId: 201, recipientParticipationId: 301, fromUserId: 2,
        toUserId: 3, entryPrice: 90, quantity: 10, transferPrice: 85, countedTransferPrice: 85 })])[0];
    expect(result).toMatchObject({ allocatedQuantity: 50, historicalAllocatedQuantity: 60,
      transferOutQuantity: 10, remainingQuantity: 50 });
    expect(result.entryPrice).toBeCloseTo((30 * 90 + 20 * 80) / 50);
  });
  it('多次source closure累加transferOut，不把转出当真实已卖数量', () => {
    const result = groupStockParticipationSegments([row({ remainingQuantity: 50, closedQuantity: 10 })], [
      closure({ quantity: 25 }), closure({ id: 2, quantity: 15 }),
    ])[0];
    expect(result).toMatchObject({ transferOutQuantity: 40, allocatedQuantity: 60,
      remainingQuantity: 50, closedQuantity: 10 });
  });
  it('曾真实卖出字段逐段累加、转出不侵入真实closedQuantity', () => {
    const result = groupStockParticipationSegments([
      row({ closedQuantity: 20, remainingQuantity: 40, realizedPnl: 600, floatingPnl: 800,
        totalPnl: 1400, closedValue: 1800 }),
      row({ id: 102, allocatedQuantity: 10, remainingQuantity: 5, closedQuantity: 5,
        realizedPnl: 50, floatingPnl: 50, totalPnl: 100, closedValue: 450 }),
    ], [closure()])[0];
    expect(result).toMatchObject({ allocatedQuantity: 70, remainingQuantity: 45, closedQuantity: 25,
      realizedPnl: 650, floatingPnl: 850, totalPnl: 1500, closedValue: 2250 });
  });
  it('所有已算金额独立累加，不从合并entry均价或ratio反推pnl', () => {
    const fields = ['rawRealizedPnl', 'countedRealizedPnl', 'rawRealizedPnlCny', 'countedRealizedPnlCny',
      'closedBuyValueCny', 'closedSellValueCny', 'countedClosedBuyValueCny', 'countedClosedSellValueCny',
      'floatingPnl', 'countedFloatingPnl', 'totalPnl', 'countedTotalPnl',
      'marketValue', 'countMarketValue', 'countedMarketValue', 'marketValueCny', 'countedMarketValueCny'];
    const first = row(Object.fromEntries(fields.map((k, i) => [k, i + 1])));
    const second = row({ id: 102, entryPrice: 900, ...Object.fromEntries(fields.map((k, i) => [k, (i + 1) * 3])) });
    const result = groupStockParticipationSegments([first, second], [])[0];
    for (const [i, field] of fields.entries()) expect(result[field]).toBe((i + 1) * 4);
  });
  it.each([null, NaN, Infinity])('任一段nullable金额未知%s则对应聚合null，其他字段仍可相加', unknown => {
    const result = groupStockParticipationSegments([
      row(), row({ id: 102, floatingPnl: unknown, realizedPnlCny: unknown }),
    ], [])[0];
    expect(result.floatingPnl).toBeNull();
    expect(result.realizedPnlCny).toBeNull();
    expect(result.totalPnl).toBe(3200);
  });
  it('全部缺失undefined字段不制造零，也不添加额外未知金额字段', () => {
    const a = { id: 101, userId: 1, allocatedQuantity: 100, remainingQuantity: 60, entryPrice: 100 };
    const b = { ...a, id: 102 };
    const result = groupStockParticipationSegments([a, b], [])[0];
    expect(result).not.toHaveProperty('floatingPnl');
    expect(result).not.toHaveProperty('closedBuyValueCny');
    expect(result).not.toHaveProperty('ratio');
    expect(result).not.toHaveProperty('startDate');
  });
  it('没有remaining时entry用allocated-out权重，不用历史allocated', () => {
    const result = groupStockParticipationSegments([
      row({ remainingQuantity: 0 }),
      row({ id: 102, allocatedQuantity: 40, remainingQuantity: 0, entryPrice: 80 }),
    ], [closure()])[0];
    expect(result.entryPrice).toBe(92);
    expect(result.allocatedQuantity).toBe(100);
  });
  it('完全零权重保留第一段原始entry而不是NaN或零', () => {
    const result = groupStockParticipationSegments([
      row({ remainingQuantity: 0 }),
      row({ id: 102, allocatedQuantity: 0, remainingQuantity: 0, entryPrice: 70 }),
    ], [closure({ quantity: 100 })])[0];
    expect(result.entryPrice).toBe(100);
  });
  it('ratio采用各段最小值，日期各取min，pause不一致设置分段标志', () => {
    const result = groupStockParticipationSegments([
      row({ ratio: 0.8, allocationRatio: 0.5, pauseDate: '2026-11-20' }),
      row({ id: 102, ratio: 0.3, allocationRatio: 0.4, startDate: '2026-10-01',
        assignedAt: '2026-10-01T00:00:00.000Z', pauseDate: '' }),
    ], [])[0];
    expect(result).toMatchObject({ ratio: 0.3, allocationRatio: 0.4, startDate: '2026-10-01',
      assignedAt: '2026-10-01T00:00:00.000Z', pauseDate: null, hasSegmentedPauseDate: true });
  });
  it('一致pause保留日期并标记无需分段', () => {
    const result = groupStockParticipationSegments([
      row({ pauseDate: '2026-11-20' }), row({ id: 102, pauseDate: '2026-11-20' }),
    ], [])[0];
    expect(result).toMatchObject({ pauseDate: '2026-11-20', hasSegmentedPauseDate: false });
  });
  it('nullable ratio未知传播，不伪造比例', () => {
    expect(groupStockParticipationSegments([row(), row({ id: 102, ratio: null })], [])[0].ratio).toBeNull();
  });
  it('完整剩余属性保留第一段，downsideRule不自动合并修改', () => {
    const first = row({ note: 'first', downsideRule: { version: 1 }, arbitrary: { nested: true } });
    const second = row({ id: 102, note: 'second', downsideRule: { version: 2 } });
    const result = groupStockParticipationSegments([first, second], [])[0];
    expect(result.note).toBe('first');
    expect(result.downsideRule).toBe(first.downsideRule);
    expect(result.arbitrary).toBe(first.arbitrary);
    expect(result.segments[1].downsideRule).toBe(second.downsideRule);
  });
  it('混FX段只累加冻结CNY并将展示FX置null，不假定单汇率', () => {
    const result = groupStockParticipationSegments([
      row({ fxRate: 6, closedFxRate: 6, closedFxLocked: true, realizedPnlCny: 600 }),
      row({ id: 102, fxRate: 7, closedFxRate: 7, closedFxLocked: true, realizedPnlCny: 700 }),
    ], [])[0];
    expect(result).toMatchObject({ fxRate: null, closedFxRate: null, closedFxLocked: true, realizedPnlCny: 1300 });
  });
  it('任一段未锁汇不可被另段已锁汇替代', () => {
    const result = groupStockParticipationSegments([
      row({ closedFxLocked: true, realizedPnlCny: 600 }),
      row({ id: 102, closedFxLocked: false, realizedPnlCny: null }),
    ], [])[0];
    expect(result).toMatchObject({ closedFxLocked: false, realizedPnlCny: null });
  });
  it('组顺序按首次用户出现，组内保持原始顺序', () => {
    const first = row({ userId: 2 }), second = row({ id: 102, userId: 1 }), third = row({ id: 103, userId: 2 });
    const result = groupStockParticipationSegments([first, second, third], []);
    expect(result.map(r => r.userId)).toEqual([2, 1]);
    expect(result[0].segments.map((r: any) => r.id)).toEqual([101, 103]);
    expect(result[1]).toBe(second);
  });
  it('group不修改冻结输入或source原始allocated', () => {
    const a = Object.freeze(row()), b = Object.freeze(row({ id: 102 }));
    const result = groupStockParticipationSegments(Object.freeze([a, b]), Object.freeze([Object.freeze(closure())]))[0];
    expect(result.allocatedQuantity).toBe(160);
    expect(a.allocatedQuantity).toBe(100);
    expect(result.segments[0]).toBe(a);
  });
  it('转出超过历史分配和NaN数量拒绝，不静默修正经济问题', () => {
    expect(() => groupStockParticipationSegments([row()], [closure({ quantity: 101 })])).toThrow();
    expect(() => groupStockParticipationSegments([row({ remainingQuantity: NaN })], [closure()])).toThrow();
  });
});
