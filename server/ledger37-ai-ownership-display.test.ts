import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load } from 'cheerio';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Ledger37AiOwnership from '../client/src/components/Ledger37AiOwnership';
import { buildOwnershipStockGroups, buildOwnershipUserGroups, ownershipDisplayQuantity, sumOwnershipDisplayQuantities } from '../client/src/lib/ledger37-ai-ownership-display';
import type { Ledger37AiProjectOwnershipResult, Ledger37AiProjectOwnershipRow } from '../shared/ledger37-ai-project-ownership';
import type { AiProjectCnyRates } from '../shared/ledger37-ai-project-cny';

const state = vi.hoisted(() => ({ scope: 'active' as 'active' | 'closed', mode: 'merged' as 'merged' | 'split' }));
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>();
  return { ...actual, useState<T>(initial: T | (() => T)) {
    const [value, setter] = actual.useState(initial);
    return [initial === 'active' ? state.scope : initial === 'merged' ? state.mode : value, setter];
  } };
});
// Offline evidence only; production components receive all real data from their parent.
const rates: AiProjectCnyRates = {
  USD: { currency: 'USD', rate: '7.2', source: 'offline USD', asOf: '2026-11-28T00:00:00Z' },
  USDT: { currency: 'USDT', rate: '7.35', source: 'offline USDT', asOf: '2026-11-28T00:00:00Z' },
};
function row(participationId: number, patch: Partial<Ledger37AiProjectOwnershipRow> = {}): Ledger37AiProjectOwnershipRow {
  return { participationId, userId: 1, lotId: participationId, categoryId: 300, projectName: '离线项目', symbol: '600519.SH', stockName: '测试资产', displaySymbol: '600519.SH', currency: 'CNY', quantityUnit: '股', openedDate: '2026-11-20', startDate: '2026-11-20', pauseDate: null, closedDate: null, closedQuantity: null, lotInitialQuantity: '1000', lotOpenedDate: '2026-11-01', note: '证据备注', initialQuantity: '10', buyPrice: '2', marketPrice: '2', remainingQuantity: '3', initialMarketValue: '20', status: 'active', notice: null, ...patch };
}
function data(rows: Ledger37AiProjectOwnershipRow[]): Ledger37AiProjectOwnershipResult {
  return { ledgerId: 37, checkedAt: '2026-11-28T00:00:00Z', members: [
    { userId: 1, username: 'one', displayName: '甲', avatar: null },
    { userId: 2, username: 'two', displayName: '乙', avatar: null, historical: true },
    { userId: 3, username: 'empty', displayName: '无参与成员', avatar: null },
  ], rows };
}
function render(rows: Ledger37AiProjectOwnershipRow[], dimension: 'users' | 'stocks' = 'users', patch: Record<string, unknown> = {}) {
  return load(renderToStaticMarkup(createElement(Ledger37AiOwnership, { data: data(rows), dimension, isPending: false, onRetry: vi.fn(), rates, ...patch })));
}
beforeEach(() => { state.scope = 'active'; state.mode = 'merged'; vi.stubGlobal('fetch', vi.fn(() => { throw new Error('No network in offline tests'); })); });
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

describe('personal ownership pure evidence grouping', () => {
  it('keeps all members and historical rows, never merges different users', () => {
    const groups = buildOwnershipUserGroups(data([row(1), row(2), row(3, { userId: 2 })]), rates);
    expect(groups).toHaveLength(3);
    expect(groups[0].entries).toHaveLength(1);
    expect(groups[0].entries[0].rows.map(item => item.participationId)).toEqual([2, 1]);
    expect(groups[0].entries[0].quantity).toBe('6');
    expect(groups[0].totals.total).toBe('40');
    expect(groups[1].member.historical).toBe(true);
    expect(groups[1].entries[0].quantity).toBe('3');
    expect(groups[2].entries).toEqual([]);
    expect(groups[2].totals.total).toBe('0');
  });
  it('merged personal profit sums only its own rows and closed values retain locked CNY', () => {
    const active = buildOwnershipUserGroups(data([row(1, { floatingPnl: '20.00000001' }), row(2, { floatingPnl: '-5.00000002' }), row(3, { userId: 2, floatingPnl: '999' })]), rates);
    expect(active[0].entries[0].pnlCny).toBe('14.99999999');
    expect(active[1].entries[0].pnlCny).toBe('999');
    const closed = buildOwnershipUserGroups(data([row(1, { status: 'closed', remainingQuantity: '0', realizedPnlCny: '20.00000001' }), row(2, { status: 'closed', remainingQuantity: '0', realizedPnlCny: '-5.00000002' })]), {}, 'closed');
    expect(closed[0].entries[0].pnlCny).toBe('14.99999999');
  });
  it('split mode retains independent personal records even in the same lot', () => {
    const groups = buildOwnershipUserGroups(data([row(1, { lotId: 100 }), row(2, { lotId: 100 })]), rates, 'active', 'split');
    expect(groups[0].entries.map(item => item.key)).toEqual(['participation:1', 'participation:2']);
    expect(groups[0].totals.total).toBe('40');
  });
  it('personal active/closed scopes stay distinct irrespective of the parent lot', () => {
    const evidence = data([row(1, { lotId: 77 }), row(2, { lotId: 77, status: 'closed', closedQuantity: '4', remainingQuantity: '0' })]);
    const active = buildOwnershipStockGroups(evidence, rates, 'active')[0];
    const closed = buildOwnershipStockGroups(evidence, rates, 'closed')[0];
    expect(active.entries[0].rows.map(item => item.participationId)).toEqual([1]);
    expect(closed.entries[0].rows.map(item => item.participationId)).toEqual([2]);
    expect(active.quantity).toBe('3');
    expect(closed.quantity).toBe('4');
    expect(active.key).toBe(closed.key);
  });
  it('uses closed evidence or allocated fallback, never zero remaining quantity', () => {
    expect(ownershipDisplayQuantity(row(1, { status: 'closed', remainingQuantity: '0' }))).toBe('10');
    expect(ownershipDisplayQuantity(row(1, { status: 'closed', closedQuantity: '2.5', remainingQuantity: '0' }))).toBe('2.5');
    expect(ownershipDisplayQuantity(row(1, { status: 'closed', closedQuantity: 'invalid' }))).toBeNull();
    expect(ownershipDisplayQuantity(row(1, { status: 'pending', remainingQuantity: '0' }))).toBeNull();
  });
  it('sums tiny and large quantities exactly with null propagation', () => {
    expect(sumOwnershipDisplayQuantities([row(1, { remainingQuantity: '9007199254740993.00000001' }), row(2, { remainingQuantity: '0.00000002' })])).toBe('9007199254740993.00000003');
    expect(sumOwnershipDisplayQuantities([row(1), row(2, { remainingQuantity: null })])).toBeNull();
    expect(sumOwnershipDisplayQuantities([row(1, { remainingQuantity: '1e3' })])).toBeNull();
  });
  it('full identity separates market, currency and unit mismatches', () => {
    const groups = buildOwnershipStockGroups(data([
      row(1, { symbol: 'AAPL', currency: 'USD', displaySymbol: 'AAPL' }),
      row(2, { symbol: 'CRYPTO:AAPL-USDT', currency: 'USDT', quantityUnit: '币', displaySymbol: 'AAPL/USDT' }),
      row(3, { symbol: 'AAPL', currency: 'CNY' }),
      row(4, { quantityUnit: '币' }),
    ]), rates);
    expect(groups).toHaveLength(4);
    expect(groups.filter(group => group.symbol === 'AAPL')).toHaveLength(2);
  });
  it('shares use the exact selected list quantity, not allocations or lot quantity', () => {
    const stock = buildOwnershipStockGroups(data([row(1, { remainingQuantity: '1' }), row(2, { userId: 2, remainingQuantity: '3' }), row(3, { userId: 2, status: 'closed', remainingQuantity: '0', closedQuantity: '100' })]), rates)[0];
    expect(stock.holderCount).toBe(2);
    expect(stock.quantity).toBe('4');
    expect(stock.entries.map(entry => entry.quantitySharePercent)).toEqual([25, 75]);
    expect(stock.totals.total).toBe('40');
  });
  it('zero or missing denominator means unknown proportion, not guessed zero', () => {
    const missing = buildOwnershipStockGroups(data([row(1), row(2, { userId: 2, remainingQuantity: null })]), rates)[0];
    expect(missing.entries.every(entry => entry.quantitySharePercent === null)).toBe(true);
    expect(buildOwnershipStockGroups(data([row(1, { remainingQuantity: '0' })]), rates)[0].entries[0].quantitySharePercent).toBeNull();
  });
  it('USD and USDT use separate FX and incomplete values are marked subtotal', () => {
    const evidence = data([row(1), row(2, { symbol: 'AAPL', currency: 'USD' }), row(3, { symbol: 'CRYPTO:BTC-USDT', currency: 'USDT', quantityUnit: '币' })]);
    const user = buildOwnershipUserGroups(evidence, { USD: rates.USD })[0];
    expect(user.totals).toEqual({ knownSubtotal: '164', total: null, complete: false, pendingCount: 1 });
    expect(user.entries.find(entry => entry.row.currency === 'USDT')!.initialValueCny).toBeNull();
    expect(buildOwnershipUserGroups(evidence, rates)[0].totals.total).toBe('311');
  });
  it('preserves pending evidence in both scopes without fabricated value or quantity', () => {
    const evidence = data([row(1, { status: 'pending', remainingQuantity: null, initialMarketValue: null })]);
    for (const scope of ['active', 'closed'] as const) {
      const group = buildOwnershipUserGroups(evidence, rates, scope)[0];
      expect(group.entries[0].quantity).toBeNull();
      expect(group.entries[0].initialValueCny).toBeNull();
      expect(group.totals.complete).toBe(false);
    }
  });
  it('does not mutate evidence and is deterministic under shuffled input', () => {
    const evidence = data([Object.freeze(row(1)), Object.freeze(row(2, { openedDate: '2026-11-21' }))]);
    Object.freeze(evidence.rows);
    expect(buildOwnershipStockGroups(evidence, rates)).toEqual(buildOwnershipStockGroups({ ...evidence, rows: [...evidence.rows].reverse() }, rates));
    expect(evidence.rows[0].participationId).toBe(1);
  });
});

describe('personal ownership read-only mobile component', () => {
  it('personal rows have exactly two left-to-right bars, with red profit and green loss', () => {
    const $ = render([
      row(1, { remainingQuantity: '100', marketPrice: '10', floatingPnl: '20' }),
      row(2, { symbol: '600000.SH', displaySymbol: '600000.SH', remainingQuantity: '200', floatingPnl: '-10' }),
      row(3, { symbol: '600001.SH', displaySymbol: '600001.SH', remainingQuantity: '50', floatingPnl: '0' }),
    ]);
    expect($('[data-ownership-personal-bars]')).toHaveLength(3);
    expect($('[data-ownership-amount-bar]')).toHaveLength(3);
    expect($('[data-ownership-quantity], [data-ownership-quantity-bar]')).toHaveLength(0);
    expect($('[data-ownership-pnl-bar]')).toHaveLength(3);
    expect($('[data-ownership-value-bar]')).toHaveLength(0);
    for (const node of $('[data-ownership-amount-bar] > div, [data-ownership-pnl-bar] > div').toArray()) {
      expect($(node).hasClass('left-0')).toBe(true);
      expect($(node).hasClass('right-0')).toBe(false);
    }
    expect($('[data-ownership-amount-bar][data-amount-exact="1000"]').attr('aria-valuenow')).toBe('100');
    expect($('[data-ownership-amount-bar][data-amount-exact="400"]').attr('aria-valuenow')).toBe('40');
    expect($('[data-r1-sort-field="quantity"]').first().text()).toBe('当前持有金额');
    const profit = $('[data-ownership-pnl-bar][data-pnl-sign="profit"]');
    const loss = $('[data-ownership-pnl-bar][data-pnl-sign="loss"]');
    const zero = $('[data-ownership-pnl-bar][data-pnl-sign="zero"]');
    expect(profit.attr('aria-valuenow')).toBe('100');
    expect(profit.children('div').attr('style')).toContain('#B45E4F');
    expect(loss.attr('aria-valuenow')).toBe('50');
    expect(loss.children('div').attr('style')).toContain('#718F7D');
    expect(zero.attr('aria-valuenow')).toBe('0');
    expect($('[data-ownership-pnl]').toArray().map(node => $(node).text())).toEqual(['0.00 元', '-10.00 元', '+20.00 元']);
  });
  it('missing quote or FX stays unknown, not a fabricated zero profit', () => {
    const $ = render([row(1, { floatingPnl: null }), row(2, { symbol: 'AAPL', currency: 'USD', floatingPnl: '10' })], 'users', { rates: {} });
    expect($('[data-ownership-pnl-bar]')).toHaveLength(2);
    expect($('[data-ownership-pnl-bar] > div')).toHaveLength(0);
    expect($('[data-ownership-pnl-bar][aria-valuenow]')).toHaveLength(0);
    expect($('[data-ownership-pnl]').text()).toBe('待核验待核验');
  });
  it('negative values rounded to zero display a neutral zero without a minus sign', () => {
    const $ = render([row(1, { floatingPnl: '-0.00000001' })]);
    expect($('[data-ownership-pnl]').text()).toBe('0.00 元');
    expect($('[data-ownership-pnl]').attr('style')).toContain('#85766B');
    expect($('[data-ownership-pnl]').attr('data-pnl-exact')).toBe('-0.00000001');
  });
  it('closed personal profit uses frozen CNY and never the current exchange rate', () => {
    state.scope = 'closed';
    const $ = render([row(1, { symbol: 'AAPL', currency: 'USD', status: 'closed', remainingQuantity: '0', closedQuantity: '10', floatingPnl: '999', realizedPnlCny: '-12.345', closedMarketValueCny: '123.456' })]);
    expect($('[data-ownership-amount]').text()).toBe('123.46元');
    expect($('[data-ownership-amount-bar]').attr('data-amount-exact')).toBe('123.456');
    expect($('[data-ownership-pnl]').attr('data-pnl-exact')).toBe('-12.345');
    expect($('[data-ownership-pnl]').text()).toBe('-12.35 元');
    expect($('[data-ownership-pnl-bar]').attr('data-pnl-sign')).toBe('loss');
    expect($('[data-ownership-personal-bars]').text()).toContain('已实现收益');
  });
  it('stock view keeps the original initial amount bar and adds each user profit separately', () => {
    const $ = render([row(1, { floatingPnl: '10' }), row(2, { userId: 2, floatingPnl: '-5' })], 'stocks');
    expect($('[data-ownership-personal-bars]')).toHaveLength(2);
    expect($('[data-ownership-pnl-bar]')).toHaveLength(2);
    expect($('[data-ownership-amount-bar]')).toHaveLength(0);
    expect($('[data-ownership-stock-amount-bar]')).toHaveLength(1);
    expect($('[data-ownership-stock-pnl-bar]')).toHaveLength(1);
    expect($('[data-ownership-stock-pnl-bar]').attr('data-pnl-exact')).toBeUndefined();
    expect($('[data-ownership-value-bar]')).toHaveLength(2);
    expect($('[data-ownership-value-bar] > div').first().hasClass('left-0')).toBe(true);
    expect($('[data-ownership-pnl-bar][data-pnl-sign="profit"] > div').attr('style')).toContain('#B45E4F');
    expect($('[data-ownership-pnl-bar][data-pnl-sign="loss"] > div').attr('style')).toContain('#718F7D');
  });
  it.each(['active', 'closed'] as const)('expanded stock %s initial and user-profit bars share the same full-width grid', scope => {
    state.scope = scope;
    const $ = render([
      row(1, { status: scope, remainingQuantity: scope === 'active' ? '3' : '0', floatingPnl: '10', realizedPnlCny: '10' }),
      row(2, { userId: 2, status: scope, initialMarketValue: '40', remainingQuantity: scope === 'active' ? '3' : '0', floatingPnl: '-5', realizedPnlCny: '-5' }),
    ], 'stocks');
    for (const node of $('[data-ownership-entry]').toArray()) {
      const entry = $(node), bars = entry.find('[data-ownership-personal-bars]');
      const rows = bars.children('div');
      expect(bars.hasClass('col-span-4')).toBe(true);
      expect(rows).toHaveLength(2);
      expect(rows.eq(0).attr('class')).toBe(rows.eq(1).attr('class'));
      expect(rows.eq(0).attr('class')).toContain('grid-cols-[3rem_1fr_6rem]');
      expect(rows.eq(0).children('span').first().text()).toBe('初始金额');
      expect(rows.eq(0).find('[data-ownership-value-bar]')).toHaveLength(1);
      expect(rows.eq(1).find('[data-ownership-pnl-bar]')).toHaveLength(1);
      expect(entry.find('[data-ownership-cny] [data-ownership-value-bar]')).toHaveLength(0);
      expect(entry.find('[data-ownership-value-bar]').attr('data-cny-exact')).toBe(entry.find('[data-ownership-cny]').attr('data-cny-exact'));
      expect(entry.find('[data-ownership-amount-bar]')).toHaveLength(0);
      for (const fill of entry.find('[data-ownership-value-bar] > div, [data-ownership-pnl-bar] > div').toArray()) {
        expect($(fill).hasClass('left-0')).toBe(true);
        expect($(fill).hasClass('right-0')).toBe(false);
      }
    }
    expect($('[data-ownership-value-bar]').toArray().map(node => $(node).attr('aria-valuenow'))).toEqual(['50', '100']);
    expect($('[data-ownership-initial-bar-value]').toArray().map(node => $(node).text())).toEqual(['20.00 元', '40.00 元']);
  });
  it.each(['active', 'closed'] as const)('stock %s initial and user P/L use one exact RMB scale, not separately enlarged bars', scope => {
    state.scope = scope;
    const $ = render([
      row(1, { status: scope, initialMarketValue: '54815.37', floatingPnl: '-2360.73', realizedPnlCny: '-2360.73' }),
      row(2, { userId: 2, status: scope, initialMarketValue: '99572.63', floatingPnl: '-4992.67', realizedPnlCny: '-4992.67' }),
    ], 'stocks');
    const bars = $('[data-ownership-entry][data-user-id="1"] [data-ownership-personal-bars]');
    expect(bars.attr('data-ownership-bar-maximum')).toBe('99572.63');
    expect(bars.find('[data-ownership-value-bar]').attr('aria-valuenow')).toBe('55.05');
    expect(bars.find('[data-ownership-pnl-bar]').attr('aria-valuenow')).toBe('2.37');
    expect(bars.find('[data-ownership-value-bar] > div').attr('style')).toContain('width:55.05%');
    expect(bars.find('[data-ownership-pnl-bar] > div').attr('style')).toContain('width:2.37%');
    expect(bars.find('[data-ownership-initial-bar-value]').text()).toBe('54,815.37 元');
    expect(bars.find('[data-ownership-pnl]').text()).toBe('-2,360.73 元');
    expect($('[data-ownership-personal-bars]').toArray().every(node => $(node).attr('data-ownership-bar-maximum') === '99572.63')).toBe(true);
  });
  it.each(['100', '-100'])('P/L %s above initial amount expands the common scale without clipping or changing the ratio', pnl => {
    const $ = render([row(1, { initialMarketValue: '20', floatingPnl: pnl })], 'stocks');
    expect($('[data-ownership-personal-bars]').attr('data-ownership-bar-maximum')).toBe('100');
    expect($('[data-ownership-value-bar]').attr('aria-valuenow')).toBe('20');
    expect($('[data-ownership-pnl-bar]').attr('aria-valuenow')).toBe('100');
    expect($('[data-ownership-pnl-bar] > div').hasClass('left-0')).toBe(true);
    expect($('[data-ownership-pnl-bar]').attr('data-pnl-sign')).toBe(pnl.startsWith('-') ? 'loss' : 'profit');
  });
  it.each([
    ['missing initial', null, '10', undefined, '100'],
    ['missing P/L', '20', null, '100', undefined],
  ] as const)('%s retains unknown data while the known RMB bar keeps its common scale', (_name, initial, pnl, initialPercent, pnlPercent) => {
    const $ = render([row(1, { initialMarketValue: initial, floatingPnl: pnl })], 'stocks');
    expect($('[data-ownership-value-bar]').attr('aria-valuenow')).toBe(initialPercent);
    expect($('[data-ownership-pnl-bar]').attr('aria-valuenow')).toBe(pnlPercent);
    if (initial === null) expect($('[data-ownership-initial-bar-value]').text()).toBe('待核验');
    if (pnl === null) expect($('[data-ownership-pnl]').text()).toBe('待核验');
  });
  it('verified zero initial and P/L use a zero common scale without a false full bar', () => {
    const $ = render([row(1, { initialMarketValue: '0', floatingPnl: '0' })], 'stocks');
    expect($('[data-ownership-personal-bars]').attr('data-ownership-bar-maximum')).toBe('0');
    expect($('[data-ownership-value-bar]').attr('aria-valuenow')).toBe('0');
    expect($('[data-ownership-pnl-bar]').attr('aria-valuenow')).toBe('0');
    expect($('[data-ownership-pnl]').text()).toBe('0.00 元');
  });
  it('aligned empty tracks keep missing initial and user-profit values unverified, never zero', () => {
    const $ = render([row(1, { initialMarketValue: null, floatingPnl: null })], 'stocks');
    expect($('[data-ownership-personal-bars]').children('div')).toHaveLength(2);
    expect($('[data-ownership-personal-bars] [aria-valuenow]')).toHaveLength(0);
    expect($('[data-ownership-value-bar] > div, [data-ownership-pnl-bar] > div')).toHaveLength(0);
    expect($('[data-ownership-initial-bar-value]').text()).toBe('待核验');
    expect($('[data-ownership-pnl]').text()).toBe('待核验');
  });
  it('stock loss is green outside, actual user profit is red inside, with a full-stock denominator', () => {
    const personal = row(1, { lotId: 10, initialQuantity: '20', remainingQuantity: '20', buyPrice: '18', marketPrice: '15', initialMarketValue: '360', floatingPnl: '60' });
    const stock = { ...personal, initialQuantity: '100', remainingQuantity: '100', initialMarketValue: '1800', floatingPnl: '-300' };
    const $ = render([personal], 'stocks', { data: { ...data([personal]), stockRows: [stock] } });
    expect($('[data-ownership-stock-amount]').attr('data-amount-exact')).toBe('1500');
    expect($('[data-ownership-stock-pnl]').text()).toBe('-300.00 元');
    expect($('[data-ownership-stock-pnl-bar]').attr('data-pnl-sign')).toBe('loss');
    expect($('[data-ownership-stock-pnl-bar] > div').attr('style')).toContain('#718F7D');
    expect($('[data-ownership-pnl]').text()).toBe('+60.00 元');
    expect($('[data-ownership-pnl-bar] > div').attr('style')).toContain('#B45E4F');
    expect($('[data-ownership-share]').text()).toBe('20%');
    expect($('[data-r1-sort-field="share"]').text()).toBe('占本票金额比例');
    expect($('[data-ownership-stock-bars]')).toHaveLength(1);
    for (const node of $('[data-ownership-stock-bars] [role="meter"]').toArray()) expect($(node).hasClass('h-1')).toBe(true);
    for (const node of $('[data-ownership-stock-bars] [role="meter"] > div').toArray()) expect($(node).hasClass('left-0')).toBe(true);
  });
  it('complete stocks without allocations remain visible instead of becoming a fake zero user total', () => {
    const stock = row(10, { initialQuantity: '100', remainingQuantity: '100', marketPrice: '15', buyPrice: '18', initialMarketValue: '1800', floatingPnl: '-300' });
    const $ = render([], 'stocks', { data: { ...data([]), stockRows: [stock] } });
    expect($('details[data-ownership-symbol]')).toHaveLength(1);
    expect($('[data-ownership-entry]')).toHaveLength(0);
    expect($('[data-ownership-stock-amount]').text()).toBe('1,500.00 元');
    expect($('[data-ownership-stock-pnl]').text()).toBe('-300.00 元');
    expect($('summary').first().text()).toContain('0 位持有人');
    expect($('[aria-label="R1个人持仓状态"] [role="tab"]').first().text()).toBe('进行中（1 笔）');
  });
  it('closed stock and personal proceeds use their own frozen CNY, not the current foreign FX', () => {
    state.scope = 'closed';
    const personal = row(1, { lotId: 10, symbol: 'AAPL', displaySymbol: 'AAPL', currency: 'USD', status: 'closed', remainingQuantity: '0', closedQuantity: '20', closedMarketValueCny: '300', realizedPnlCny: '60' });
    const stock = { ...personal, initialQuantity: '100', closedMarketValueCny: '1500', realizedPnlCny: '-300' };
    const $ = render([personal], 'stocks', { rates: {}, data: { ...data([personal]), stockRows: [stock] } });
    expect($('[data-ownership-stock-amount]').text()).toBe('1,500.00 元');
    expect($('[data-ownership-stock-pnl]').text()).toBe('-300.00 元');
    expect($('[data-ownership-pnl]').text()).toBe('+60.00 元');
    expect($('[data-ownership-share]').text()).toBe('20%');
    expect($('[data-ownership-personal-bars]').text()).toContain('用户收益');
  });
  it('missing full-stock quote leaves stock amount and profit unknown without hiding known user evidence', () => {
    const personal = row(1, { floatingPnl: '60' });
    const $ = render([personal], 'stocks', { data: { ...data([personal]), stockRows: [{ ...personal, marketPrice: null, floatingPnl: null }] } });
    expect($('[data-ownership-stock-amount]').text()).toBe('待核验');
    expect($('[data-ownership-stock-pnl]').text()).toBe('待核验');
    expect($('[data-ownership-stock-bars] [aria-valuenow]')).toHaveLength(0);
    expect($('[data-ownership-pnl]').text()).toBe('+60.00 元');
    expect($('[data-ownership-share]').text()).toBe('—');
  });
  it('stock zero profit rounded from a tiny negative value stays neutral and has no negative zero', () => {
    const stock = row(1, { floatingPnl: '-0.00000001' });
    const $ = render([], 'stocks', { data: { ...data([]), stockRows: [stock] } });
    expect($('[data-ownership-stock-pnl]').text()).toBe('0.00 元');
    expect($('[data-ownership-stock-pnl]').attr('data-pnl-exact')).toBe('-0.00000001');
    expect($('[data-ownership-stock-pnl]').attr('style')).toContain('#85766B');
  });
  it.each(['users', 'stocks'] as const)('%s headers remain text-only and default order is unchanged', dimension => {
    const $ = render([row(1), row(2, { userId: 2 })], dimension);
    const group = dimension === 'users' ? $('details[data-ownership-user-id="1"]') : $('details[data-ownership-symbol]').first();
    const headers = group.find('[data-r1-sort-field]');
    expect(headers.toArray().map(node => $(node).attr('data-r1-sort-field'))).toEqual(dimension === 'users' ? ['name', 'quantity', 'value'] : ['name', 'quantity', 'value', 'share']);
    expect(headers.find('svg, img')).toHaveLength(0);
    expect(headers.filter('[title], [data-r1-sort-direction]')).toHaveLength(0);
    expect(headers.text()).not.toMatch(/双击|排序|↑|↓|▲|▼/);
    expect(group.find('[data-ownership-entry]').first().attr('data-user-id')).toBe('1');
  });
  it('renders all members and exact audit attributes in the user view', () => {
    const $ = render([row(1), row(2), row(3, { userId: 2 })]);
    expect($('[data-testid="ai-project-ownership"]').attr('data-ownership-dimension')).toBe('users');
    expect($('details[data-ownership-user-id]')).toHaveLength(3);
    const entry = $('[data-ownership-user-id="1"] [data-ownership-entry]');
    expect(entry.attr('data-participation-ids')).toBe('2,1');
    expect(entry.find('[data-ownership-amount]').attr('data-amount-exact')).toBe('12');
    expect(entry.find('[data-ownership-cny]').attr('data-cny-exact')).toBe('40');
    expect(entry.text()).toContain('个人参与 No.1');
    expect(entry.text()).toContain('登记分配');
    expect(entry.text()).toContain('证据备注');
    expect($('[role="tablist"][aria-label="R1个人持仓状态"]')).toHaveLength(1);
    expect($('section').text()).toContain('历史已退出成员');
  });
  it('stock view retains each holder, bounded proportions and each batch', () => {
    const $ = render([row(1, { remainingQuantity: '1' }), row(2, { userId: 2, remainingQuantity: '3' })], 'stocks');
    expect($('details[data-ownership-symbol="600519.SH"]')).toHaveLength(1);
    expect($('[data-ownership-entry]')).toHaveLength(2);
    expect($('[data-ownership-share]').toArray().map(node => $(node).text())).toEqual(['25%', '75%']);
    expect($('[data-ownership-batch]')).toHaveLength(2);
    expect($('[data-ownership-total-cny]').attr('data-cny-exact')).toBe('40');
    expect($('section').text()).toContain('不代表总盘比例');
  });
  it('closed scope uses actual closing evidence and allocated fallback', () => {
    state.scope = 'closed';
    const $ = render([row(1), row(2, { status: 'closed', closedQuantity: '4', remainingQuantity: '0', closedMarketValueCny: '8' }), row(3, { status: 'closed', remainingQuantity: '0', closedMarketValueCny: '20' })]);
    expect($('[data-ownership-amount]').attr('data-amount-exact')).toBe('28');
    expect($('[data-ownership-entry]').attr('data-participation-ids')).toBe('3,2');
    expect($('section').attr('data-ownership-scope')).toBe('closed');
  });
  it('does not draw unknown amount bars and labels incomplete subtotal', () => {
    const $ = render([row(1, { symbol: 'AAPL', currency: 'USD' })], 'users', { rates: {} });
    expect($('[data-ownership-value-bar]')).toHaveLength(0);
    expect($('[data-ownership-cny]').text()).toContain('待核验');
    expect($('[data-ownership-totals]').first().text()).toContain('已核验小计');
    expect($('section').text()).toContain('不含观察账户');
  });
  it('handles loading, failure and absent data without fixture fallback', () => {
    expect(render([], 'users', { isPending: true }).text()).toContain('正在读取真实个人分配');
    expect(render([], 'users', { errorMessage: '读取失败' }).text()).toContain('重新读取');
    const $ = render([], 'users', { data: undefined });
    expect($('details')).toHaveLength(0);
    expect($('section').text()).toContain('暂无成员');
  });
});
