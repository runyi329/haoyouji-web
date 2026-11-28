import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildOwnershipStockGroups, buildOwnershipUserGroups } from '../client/src/lib/ledger37-ai-ownership-display';
import type { Ledger37AiProjectOwnershipResult, Ledger37AiProjectOwnershipRow, Ledger37AiProjectStockRow } from '../shared/ledger37-ai-project-ownership';
import type { AiProjectCnyRates } from '../shared/ledger37-ai-project-cny';

// Pure offline evidence fixtures: no component rendering, service calls or real data writes.
const rates: AiProjectCnyRates = {
  USD: { currency: 'USD', rate: '7.2', source: 'offline USD evidence', asOf: '2026-11-01T00:00:00Z' },
  USDT: { currency: 'USDT', rate: '7.35', source: 'offline USDT evidence', asOf: '2026-11-01T00:00:00Z' },
};
function stock(lotId: number, patch: Partial<Ledger37AiProjectStockRow> = {}): Ledger37AiProjectStockRow {
  return {
    lotId, categoryId: 300, projectName: '离线完整批次', symbol: '600519.SH', stockName: '离线资产',
    displaySymbol: '600519.SH', currency: 'CNY', quantityUnit: '股', openedDate: '2026-11-01', note: null,
    initialQuantity: '100', remainingQuantity: '60', buyPrice: '10', initialMarketValue: '1000',
    marketPrice: '12', floatingPnl: '120', status: 'active', notice: null, ...patch,
  };
}
function personal(participationId: number, patch: Partial<Ledger37AiProjectOwnershipRow> = {}): Ledger37AiProjectOwnershipRow {
  return {
    ...stock(101), participationId, userId: 1, startDate: '2026-11-10', pauseDate: null,
    closedDate: null, closedQuantity: null, lotInitialQuantity: '100', lotOpenedDate: '2026-11-01',
    initialQuantity: '20', remainingQuantity: '10', buyPrice: '9', initialMarketValue: '180',
    floatingPnl: '-30', ...patch,
  };
}
function evidence(rows: Ledger37AiProjectOwnershipRow[], stockRows?: Ledger37AiProjectStockRow[]): Ledger37AiProjectOwnershipResult {
  return {
    ledgerId: 37, checkedAt: '2026-11-28T00:00:00Z',
    members: [
      { userId: 1, username: 'one', displayName: '甲', avatar: null },
      { userId: 2, username: 'two', displayName: '乙', avatar: null, historical: true },
      { userId: 3, username: 'empty', displayName: '无参与成员', avatar: null },
    ], rows, ...(stockRows === undefined ? {} : { stockRows }),
  };
}
beforeEach(() => vi.stubGlobal('fetch', vi.fn(() => { throw new Error('No network in pure stock tests'); })));
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

describe('full stock evidence independent from personal ownership', () => {
  it('includes unowned stocks and aggregates whole-lot amounts, quantities and stock-direction P&L', () => {
    const lots = [
      stock(101),
      stock(102, { initialQuantity: '50', remainingQuantity: '40', buyPrice: '11', initialMarketValue: '550', floatingPnl: '40', openedDate: '2026-11-02' }),
      stock(103, { symbol: '600000.SH', displaySymbol: '600000.SH', remainingQuantity: '7', floatingPnl: '-3' }),
    ];
    const rows = [
      personal(1),
      personal(2, { lotId: 102, userId: 2, initialQuantity: '30', remainingQuantity: '20', buyPrice: '13', initialMarketValue: '390', floatingPnl: '20' }),
    ];
    const groups = buildOwnershipStockGroups(evidence(rows, lots), rates);
    expect(groups.map(group => group.symbol)).toEqual(['600000.SH', '600519.SH']);
    const owned = groups[1];
    expect(owned.row).toBe(lots[1]);
    expect(owned.stockRows).toEqual([lots[1], lots[0]]);
    expect(owned.stockQuantity).toBe('100');
    expect(owned.stockInitialValueCny).toBe('1550');
    expect(owned.amountCny).toBe('1200');
    expect(owned.pnlCny).toBe('160');
    // Personal initial aggregate and selected personal quantities retain their old meaning.
    expect(owned.quantity).toBe('30');
    expect(owned.totals).toEqual({ total: '570', knownSubtotal: '570', complete: true, pendingCount: 0 });
    expect(owned.entries.map(entry => [entry.quantity, entry.amountCny, entry.pnlCny])).toEqual([
      ['10', '120', '-30'], ['20', '240', '20'],
    ]);
    expect(owned.entries.map(entry => entry.quantitySharePercent)).toEqual([10, 20]);
    expect(owned.entries.map(entry => entry.amountSharePercent)).toEqual([10, 20]);
    expect(owned.pnlCny).not.toBe('10'); // Not negative(sum of personal P&L).
    expect(owned.holderCount).toBe(2);
    const unowned = groups[0];
    expect(unowned.row).toBe(lots[2]);
    expect(unowned.entries).toEqual([]);
    expect(unowned.rows).toEqual([]);
    expect(unowned.holderCount).toBe(0);
    expect(unowned.stockQuantity).toBe('7');
    expect(unowned.amountCny).toBe('84');
    expect(unowned.pnlCny).toBe('-3');
    expect(unowned.totals.total).toBe('0');
  });

  it('merges the same user only after selecting actual full lot IDs and status', () => {
    const rows = [
      personal(1), personal(2, { lotId: 102, remainingQuantity: '5', floatingPnl: '7', openedDate: '2026-11-11' }),
      personal(3, { lotId: 999, remainingQuantity: '999' }),
      personal(4, { lotId: 101, status: 'closed', remainingQuantity: '0', closedQuantity: '999' }),
      personal(5, { lotId: 101, status: 'pending' }),
      personal(6, { lotId: 101, symbol: '600000.SH', displaySymbol: '600000.SH' }),
    ];
    const group = buildOwnershipStockGroups(evidence(rows, [stock(101), stock(102)]))[0];
    expect(group.entries).toHaveLength(1);
    expect(group.entries[0].rows.map(row => row.participationId)).toEqual([2, 1]);
    expect(group.rows).toEqual([rows[1], rows[0]]);
    expect(group.entries[0].quantity).toBe('15');
    expect(group.entries[0].amountCny).toBe('180');
    expect(group.entries[0].pnlCny).toBe('-23');
    expect(group.entries[0].quantitySharePercent).toBe(12.5);
    expect(group.entries[0].amountSharePercent).toBe(12.5);
    expect(group.totals.total).toBe('360');
  });

  it('never adds a closed participation from an active full lot to a closed same-ticker lot', () => {
    const rows = [
      personal(1, { lotId: 101, status: 'closed', remainingQuantity: '0', closedQuantity: '50', realizedPnlCny: '9000', closedMarketValueCny: '90000' }),
      personal(2, { lotId: 102, status: 'closed', remainingQuantity: '0', closedQuantity: '5', initialQuantity: '8', initialMarketValue: '72', realizedPnlCny: '-6', closedMarketValueCny: '54' }),
      personal(3, { lotId: 103, status: 'closed', remainingQuantity: '0', closedQuantity: null, initialQuantity: '4', initialMarketValue: '36', realizedPnlCny: '3', closedMarketValueCny: '48' }),
      personal(4, { lotId: 102, remainingQuantity: '999' }),
    ];
    const lots = [
      stock(101),
      stock(102, { status: 'closed', remainingQuantity: '0', initialQuantity: '100', realizedPnlCny: '200', closedMarketValueCny: '1200' }),
      stock(103, { status: 'closed', remainingQuantity: '0', initialQuantity: '50', initialMarketValue: '500', realizedPnlCny: '-50', closedMarketValueCny: '450' }),
    ];
    const data = evidence(rows, lots);
    const closed = buildOwnershipStockGroups(data, rates, 'closed')[0];
    expect(closed.stockRows.map(row => row.lotId)).toEqual([103, 102]);
    expect(closed.entries[0].rows.map(row => row.participationId)).toEqual([3, 2]);
    expect(closed.stockQuantity).toBe('150'); // Original full quantity, not zero remaining or personal sold qty.
    expect(closed.quantity).toBe('9'); // Actual personal sold qty, then personal initial fallback only.
    expect(closed.stockInitialValueCny).toBe('1500');
    expect(closed.amountCny).toBe('1650');
    expect(closed.pnlCny).toBe('150');
    expect(closed.entries[0].amountCny).toBe('102');
    expect(closed.entries[0].pnlCny).toBe('-3');
    expect(closed.entries[0].quantitySharePercent).toBe(6);
    expect(closed.entries[0].amountSharePercent).toBe(6.18);
    expect(closed.totals.total).toBe('108');
    expect(buildOwnershipStockGroups(data, rates, 'active')[0].entries).toEqual([]);
    // The separate user view keeps actual personal closed history, irrespective of full-lot status.
    expect(buildOwnershipUserGroups(data, rates, 'closed')[0].entries[0].rows).toHaveLength(3);
  });

  it('does not infer stocks when complete full evidence is explicitly empty', () => {
    const data = evidence([personal(1)], []);
    expect(buildOwnershipStockGroups(data)).toEqual([]);
    expect(buildOwnershipStockGroups(data, rates, 'closed')).toEqual([]);
    expect(buildOwnershipUserGroups(data)[0].entries).toHaveLength(1);
    expect(buildOwnershipStockGroups(undefined)).toEqual([]);
  });

  it('uses only full-lot active/closed status and never invents a pending scope', () => {
    const data = evidence([personal(1), personal(2, { lotId: 102 })], [
      stock(101, { status: 'pending' }), stock(102, { status: 'closed', remainingQuantity: '0', closedMarketValueCny: '1200', realizedPnlCny: '200' }),
    ]);
    expect(buildOwnershipStockGroups(data)).toEqual([]);
    const closed = buildOwnershipStockGroups(data, {}, 'closed');
    expect(closed).toHaveLength(1);
    expect(closed[0].entries).toEqual([]);
    expect(closed[0].stockRows.map(row => row.lotId)).toEqual([102]);
  });

  it('keeps canonical market/currency/unit identities separate and rejects cross-identity participation', () => {
    const lots = [
      stock(101, { symbol: 'AAPL', displaySymbol: 'AAPL', currency: 'USD' }),
      stock(102, { symbol: 'CRYPTO:AAPL-USDT', displaySymbol: 'AAPL/USDT', currency: 'USDT', quantityUnit: '币' }),
      stock(103, { symbol: 'AAPL', currency: 'CNY' }),
      stock(104, { quantityUnit: '币' }),
    ];
    const rows = [
      personal(1, { symbol: 'AAPL', currency: 'USD' }),
      personal(2, { lotId: 102, symbol: 'CRYPTO:AAPL-USDT', currency: 'USDT', quantityUnit: '币' }),
      personal(3, { lotId: 101, symbol: 'AAPL', currency: 'CNY' }),
      personal(4, { lotId: 101, symbol: 'AAPL', currency: 'USD', quantityUnit: '币' }),
    ];
    const groups = buildOwnershipStockGroups(evidence(rows, lots), rates);
    expect(groups).toHaveLength(4);
    const usd = groups.find(group => group.key === 'instrument:AAPL:USD:股')!;
    const crypto = groups.find(group => group.key === 'instrument:CRYPTO:AAPL-USDT:USDT:币')!;
    expect(usd.rows.map(row => row.participationId)).toEqual([1]);
    expect(crypto.rows.map(row => row.participationId)).toEqual([2]);
    expect(usd.amountCny).toBe('5184');
    expect(crypto.amountCny).toBe('5292');
    expect(groups.filter(group => group.key.startsWith('unverified:')).every(group => group.entries.length === 0)).toBe(true);
  });
});

describe('full stock exact amounts, FX and unknown evidence', () => {
  it('requires independent USD and USDT quotes and does not substitute either currency', () => {
    const lots = [
      stock(101, { symbol: 'AAPL', currency: 'USD', remainingQuantity: '3', floatingPnl: '2' }),
      stock(102, { symbol: 'CRYPTO:BTC-USDT', currency: 'USDT', quantityUnit: '币', remainingQuantity: '2', floatingPnl: '-3' }),
    ];
    const data = evidence([
      personal(1, { symbol: 'AAPL', currency: 'USD', remainingQuantity: '1', floatingPnl: '-1' }),
      personal(2, { lotId: 102, symbol: 'CRYPTO:BTC-USDT', currency: 'USDT', quantityUnit: '币', remainingQuantity: '1', floatingPnl: '2' }),
    ], lots);
    const groups = buildOwnershipStockGroups(data, rates);
    expect(groups.map(group => [group.amountCny, group.pnlCny])).toEqual([['259.2', '14.4'], ['176.4', '-22.05']]);
    expect(groups.map(group => group.entries[0].pnlCny)).toEqual(['-7.2', '14.7']);
    expect(groups.map(group => group.entries[0].amountSharePercent)).toEqual([33.33, 50]);
    const missing = buildOwnershipStockGroups(data, { USD: rates.USD })[1];
    expect(missing.amountCny).toBeNull();
    expect(missing.pnlCny).toBeNull();
    expect(missing.stockInitialValueCny).toBeNull();
    expect(missing.stockQuantity).toBe('2');
    expect(missing.entries[0].quantitySharePercent).toBe(50);
    expect(missing.entries[0].amountSharePercent).toBeNull();
    expect(missing.totals.complete).toBe(false);
    expect(buildOwnershipStockGroups(data, { USDT: rates.USD as AiProjectCnyRates['USDT'] })[1].amountCny).toBeNull();
  });

  it('closed stock and personal P&L and sale amounts remain frozen even without current FX', () => {
    const full = stock(101, {
      symbol: 'AAPL', currency: 'USD', status: 'closed', initialQuantity: '100', remainingQuantity: '0',
      marketPrice: null, floatingPnl: '999999', realizedPnl: '12345', realizedPnlCny: '20.000000000000000000000001',
      closedMarketValueCny: '1000.000000000000000000000001', fxLockedAt: '2026-11-01T00:00:00Z',
    });
    const individual = personal(1, {
      symbol: 'AAPL', currency: 'USD', status: 'closed', remainingQuantity: '0', closedQuantity: '10',
      marketPrice: '9999', floatingPnl: '99999', realizedPnl: '-999', realizedPnlCny: '-3.000000000000000000000001',
      closedMarketValueCny: '100.000000000000000000000001',
    });
    const data = evidence([individual], [full]);
    const withoutFx = buildOwnershipStockGroups(data, {}, 'closed')[0];
    const withFx = buildOwnershipStockGroups(data, rates, 'closed')[0];
    expect(withoutFx.amountCny).toBe(full.closedMarketValueCny);
    expect(withoutFx.pnlCny).toBe(full.realizedPnlCny);
    expect(withoutFx.entries[0].amountCny).toBe(individual.closedMarketValueCny);
    expect(withoutFx.entries[0].pnlCny).toBe(individual.realizedPnlCny);
    expect(withoutFx.entries[0].amountSharePercent).toBe(10);
    expect(withoutFx.stockInitialValueCny).toBeNull();
    expect(withoutFx.totals.complete).toBe(false);
    expect(withFx.amountCny).toBe(withoutFx.amountCny);
    expect(withFx.pnlCny).toBe(withoutFx.pnlCny);
    expect(withFx.entries[0].amountCny).toBe(withoutFx.entries[0].amountCny);
    expect(withFx.entries[0].pnlCny).toBe(withoutFx.entries[0].pnlCny);
    expect(withFx.stockInitialValueCny).toBe('7200');
  });

  it('unknown full evidence propagates per field while personal evidence remains intact', () => {
    const data = evidence([personal(1)], [stock(101), stock(102, {
      remainingQuantity: null, marketPrice: null, floatingPnl: null, initialMarketValue: null,
    })]);
    const group = buildOwnershipStockGroups(data)[0];
    expect(group.stockQuantity).toBeNull();
    expect(group.stockInitialValueCny).toBeNull();
    expect(group.amountCny).toBeNull();
    expect(group.pnlCny).toBeNull();
    expect(group.entries[0].quantity).toBe('10');
    expect(group.entries[0].amountCny).toBe('120');
    expect(group.entries[0].pnlCny).toBe('-30');
    expect(group.entries[0].quantitySharePercent).toBeNull();
    expect(group.entries[0].amountSharePercent).toBeNull();
    expect(group.totals.complete).toBe(true);
    const missingPersonal = buildOwnershipStockGroups(evidence([personal(1, { remainingQuantity: null, floatingPnl: null })], [stock(101)]))[0];
    expect(missingPersonal.stockQuantity).toBe('60');
    expect(missingPersonal.amountCny).toBe('720');
    expect(missingPersonal.pnlCny).toBe('120');
    expect(missingPersonal.entries[0].quantitySharePercent).toBeNull();
    expect(missingPersonal.entries[0].amountSharePercent).toBeNull();
  });

  it('unknown and zero denominators return null but known zero numerators return zero', () => {
    const zeroFull = buildOwnershipStockGroups(evidence([personal(1, { remainingQuantity: '0' })], [stock(101, { remainingQuantity: '0', floatingPnl: '0' })]))[0];
    expect(zeroFull.amountCny).toBe('0');
    expect(zeroFull.pnlCny).toBe('0');
    expect(zeroFull.entries[0].quantitySharePercent).toBeNull();
    expect(zeroFull.entries[0].amountSharePercent).toBeNull();
    const zeroPersonal = buildOwnershipStockGroups(evidence([personal(1, { remainingQuantity: '0' })], [stock(101)]))[0];
    expect(zeroPersonal.entries[0].quantitySharePercent).toBe(0);
    expect(zeroPersonal.entries[0].amountSharePercent).toBe(0);
    const zeroPrice = buildOwnershipStockGroups(evidence([personal(1, { marketPrice: '0' })], [stock(101, { marketPrice: '0' })]))[0];
    expect(zeroPrice.entries[0].quantitySharePercent).toBe(16.66);
    expect(zeroPrice.entries[0].amountSharePercent).toBeNull();
  });

  it('computes different quantity and amount proportions from actual evidence, never clamps over-allocation', () => {
    const group = buildOwnershipStockGroups(evidence([
      personal(1, { remainingQuantity: '1', marketPrice: '11' }),
      personal(2, { userId: 2, remainingQuantity: '2', marketPrice: '12' }),
    ], [stock(101, { remainingQuantity: '3', marketPrice: '10' })]))[0];
    expect(group.entries.map(entry => entry.quantitySharePercent)).toEqual([33.33, 66.66]);
    expect(group.entries.map(entry => entry.amountSharePercent)).toEqual([36.66, 80]);
    const invalid = buildOwnershipStockGroups(evidence([personal(1, { remainingQuantity: '4', marketPrice: '10' })], [stock(101, { remainingQuantity: '3', marketPrice: '10' })]))[0];
    expect(invalid.entries[0].quantitySharePercent).toBe(133.33);
    expect(invalid.entries[0].amountSharePercent).toBe(133.33);
  });

  it('keeps arbitrarily long amounts and stock quantities exact, flooring proportions with BigInt', () => {
    const hugePrice = `1${'0'.repeat(180)}.000000000000000000000001`;
    const fullQuantity = `1${'0'.repeat(140)}.00000001`;
    const hugePnl = `9${'9'.repeat(170)}.000000000000000000000001`;
    const data = evidence([personal(1, { remainingQuantity: '1', marketPrice: hugePrice, floatingPnl: '-0.000000000000000000000001' })], [
      stock(101, { remainingQuantity: '3', marketPrice: hugePrice, floatingPnl: hugePnl }),
      stock(102, { remainingQuantity: '0', marketPrice: hugePrice, floatingPnl: '0.000000000000000000000002' }),
    ]);
    const group = buildOwnershipStockGroups(data)[0];
    expect(group.amountCny).toBe(`3${'0'.repeat(180)}.000000000000000000000003`);
    expect(group.pnlCny).toBe(`9${'9'.repeat(170)}.000000000000000000000003`);
    expect(group.entries[0].amountCny).toBe(hugePrice);
    expect(group.entries[0].pnlCny).toBe('-0.000000000000000000000001');
    expect(group.entries[0].amountSharePercent).toBe(33.33);
    expect(group.entries[0].quantitySharePercent).toBe(33.33);
    const largeQty = buildOwnershipStockGroups(evidence([], [stock(101, { remainingQuantity: fullQuantity, marketPrice: '1' }), stock(102, { remainingQuantity: '0.00000002', marketPrice: '1' })]))[0];
    expect(largeQty.stockQuantity).toBe(`1${'0'.repeat(140)}.00000003`);
    expect(largeQty.amountCny).toBe(largeQty.stockQuantity);
  });

  it('does not turn invalid decimal evidence into zero or accept scientific notation', () => {
    for (const invalid of ['1e3', '-1', 'NaN', '1\n', '1.000000001']) {
      const group = buildOwnershipStockGroups(evidence([personal(1)], [stock(101, { remainingQuantity: invalid })]))[0];
      expect(group.stockQuantity).toBeNull();
      expect(group.entries[0].quantitySharePercent).toBeNull();
    }
    const closed = buildOwnershipStockGroups(evidence([], [stock(101, { status: 'closed', closedMarketValueCny: null, realizedPnlCny: null, remainingQuantity: '0' })]), rates, 'closed')[0];
    expect(closed.amountCny).toBeNull();
    expect(closed.pnlCny).toBeNull();
  });
});

describe('legacy compatibility and pure immutable grouping', () => {
  it('without stockRows retains original personal totals and list-quantity shares but no fake full-stock amounts', () => {
    const group = buildOwnershipStockGroups(evidence([
      personal(1, { remainingQuantity: '1' }), personal(2, { userId: 2, remainingQuantity: '3' }),
      personal(3, { userId: 2, status: 'closed', remainingQuantity: '0', closedQuantity: '100' }),
    ]))[0];
    expect(group.quantity).toBe('4');
    expect(group.totals.total).toBe('360');
    expect(group.holderCount).toBe(2);
    expect(group.entries.map(entry => entry.quantitySharePercent)).toEqual([25, 75]);
    expect(group.entries.map(entry => entry.amountSharePercent)).toEqual([null, null]);
    expect(group.stockRows).toEqual([]);
    expect(group.stockQuantity).toBeNull();
    expect(group.stockInitialValueCny).toBeNull();
    expect(group.amountCny).toBeNull();
    expect(group.pnlCny).toBeNull();
    const closed = buildOwnershipStockGroups(evidence([personal(1, { status: 'closed', remainingQuantity: '0', closedQuantity: '5' })]), {}, 'closed')[0];
    expect(closed.quantity).toBe('5');
    expect(closed.entries[0].quantitySharePercent).toBe(100);
    expect(closed.amountCny).toBeNull();
  });

  it('full stock evidence never changes user-view defaults, pending evidence, split mode or totals', () => {
    const rows = [personal(1), personal(2, { lotId: 102 }), personal(3, { userId: 2, status: 'pending', remainingQuantity: null, initialMarketValue: null })];
    const oldData = evidence(rows);
    const fullData = evidence(rows, [stock(101)]);
    expect(buildOwnershipUserGroups(fullData, rates)).toEqual(buildOwnershipUserGroups(oldData, rates));
    expect(buildOwnershipUserGroups(fullData, rates)[0].entries[0].amountSharePercent).toBeNull();
    expect(buildOwnershipUserGroups(fullData, rates)[0].entries[0].quantitySharePercent).toBeNull();
    expect(buildOwnershipUserGroups(fullData, rates)[1].totals.complete).toBe(false);
    for (const scope of ['active', 'closed'] as const) {
      for (const mode of ['merged', 'split'] as const) {
        expect(buildOwnershipUserGroups(fullData, rates, scope, mode)).toEqual(buildOwnershipUserGroups(oldData, rates, scope, mode));
      }
    }
  });

  it('keeps actual users with missing metadata, without creating personal rows for unowned stocks', () => {
    const rows = [personal(1, { userId: 99 })];
    const group = buildOwnershipStockGroups(evidence(rows, [stock(101)]))[0];
    expect(group.holderCount).toBe(1);
    expect(group.entries[0].member).toEqual({ userId: 99, username: '', displayName: '用户 #99', avatar: null });
    expect(group.rows[0]).toBe(rows[0]);
    const unowned = buildOwnershipStockGroups({ ...evidence([], [stock(101)]), members: [] })[0];
    expect(unowned.entries).toEqual([]);
    expect(unowned.stockQuantity).toBe('60');
  });

  it('never mutates frozen data/rates and is deterministic with reordered evidence', () => {
    const rows = [Object.freeze(personal(1)), Object.freeze(personal(2, { lotId: 102, openedDate: '2026-11-11' })), Object.freeze(personal(3, { userId: 2 }))];
    const lots = [Object.freeze(stock(101)), Object.freeze(stock(102, { openedDate: '2026-11-02' })), Object.freeze(stock(103, { symbol: '600000.SH' }))];
    const data = evidence(rows, lots);
    const snapshot = JSON.stringify(data);
    Object.freeze(data.rows); Object.freeze(data.stockRows); Object.freeze(data.members);
    for (const member of data.members) Object.freeze(member);
    Object.freeze(data);
    const frozenRates = Object.freeze({ USD: Object.freeze({ ...rates.USD! }), USDT: Object.freeze({ ...rates.USDT! }) });
    const first = buildOwnershipStockGroups(data, frozenRates);
    const shuffled = buildOwnershipStockGroups({ ...data, rows: [...rows].reverse(), stockRows: [...lots].reverse() }, frozenRates);
    expect(first).toEqual(shuffled);
    expect(JSON.stringify(data)).toBe(snapshot);
    expect(first[1].stockRows[0]).toBe(lots[1]);
    expect(first[1].entries[0].rows[0]).toBe(rows[1]);
    expect(buildOwnershipUserGroups(data, frozenRates)).toHaveLength(3);
  });
});
