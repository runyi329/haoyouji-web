import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ts from 'typescript';
import {
  aiProjectInitialValueCny,
  readAiProjectCnyFxQuote,
  sumAiProjectInitialValuesCny,
  type AiProjectCnyFxQuote,
  type AiProjectCnyRates,
} from '../shared/ledger37-ai-project-cny';
import type { Ledger37AiProjectStatsRow } from '../shared/ledger37-ai-project-stats';
import { aiProjectMoneyText } from '../client/src/lib/ledger37-ai-project-display';

// Offline DTO/real-response-shape fixtures only; no router, portfolio, DB or network imports.
const NOW = new Date('2026-11-28T05:00:00.000Z');
const AS_OF = '2026-11-27T08:00:00.000Z';
function row(patch: Partial<Ledger37AiProjectStatsRow> = {}): Ledger37AiProjectStatsRow {
  return {
    lotId: 11, categoryId: 301, projectName: '离线测试项目', symbol: '600519.SH',
    stockName: '离线资产', displaySymbol: '600519.SH', currency: 'CNY', quantityUnit: '股',
    openedDate: '2026-11-20', note: null, initialQuantity: '10', buyPrice: '20',
    remainingQuantity: '10', initialMarketValue: '200', status: 'active', notice: null,
    ...patch,
  };
}
function rawQuote(currency: 'USD' | 'USDT' = 'USD', patch: Record<string, unknown> = {}) {
  return {
    success: true, money: '6.6714', fromcoin: currency, tocoin: 'CNY', rate: 6.6714,
    pair: `${currency}/CNY`, source: currency === 'USD' ? 'sina_usdcny' : 'accounting_usdt_usd_parity_v1_x_sina_usdcny',
    asOf: AS_OF, observedAt: '2026-11-28T04:59:00.000Z', stale: false, carried: true,
    conversionPolicy: currency === 'USDT' ? 'usdt-usd-parity-v1' : null,
    usdtUsdRate: currency === 'USDT' ? 1 : null,
    usdtUsdAsOf: currency === 'USDT' ? AS_OF : null,
    usdtUsdSource: currency === 'USDT' ? 'accounting_usdt_usd_parity_v1' : null,
    usdCnyRate: currency === 'USDT' ? 6.6714 : null,
    usdCnyAsOf: currency === 'USDT' ? AS_OF : null,
    usdCnySource: currency === 'USDT' ? 'sina_usdcny' : null,
    ...patch,
  };
}
function quote(currency: 'USD' | 'USDT', rate = 6.6714): AiProjectCnyFxQuote {
  const result = readAiProjectCnyFxQuote(rawQuote(currency, { rate }), currency, NOW);
  if (!result) throw new Error('invalid offline fixture');
  return result;
}
const RATES: AiProjectCnyRates = { USD: quote('USD'), USDT: quote('USDT', 7.12) };
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('actual exchange.getRate evidence adapter', () => {
  it.each(['USD', 'USDT'] as const)('validates %s identity and copies only the fixed quote contract', currency => {
    const raw = Object.freeze(rawQuote(currency));
    expect(readAiProjectCnyFxQuote(raw, currency, NOW)).toEqual({ currency, rate: '6.6714', source: raw.source, asOf: AS_OF });
  });
  it('uses injected now, or Date by default, allowing exactly 5 seconds clock skew', () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW);
    expect(readAiProjectCnyFxQuote(rawQuote(), 'USD')).toEqual(quote('USD'));
    expect(readAiProjectCnyFxQuote(rawQuote('USD', { asOf: '2026-11-28T05:00:05.000Z' }), 'USD', NOW)).not.toBeNull();
    expect(readAiProjectCnyFxQuote(rawQuote('USD', { asOf: '2026-11-28T05:00:05.001Z' }), 'USD', NOW)).toBeNull();
    expect(readAiProjectCnyFxQuote(rawQuote(), 'USD', new Date('invalid'))).toBeNull();
  });
  it('does not add max-age beyond the service weekend/carried evidence policy', () => {
    expect(readAiProjectCnyFxQuote(rawQuote('USD', { asOf: '2026-11-20T08:00:00Z', carried: true }), 'USD', NOW))
      .toMatchObject({ rate: '6.6714', asOf: '2026-11-20T08:00:00Z' });
  });
  it('accepts correctly identified USDT accounting policy quote, but cannot fill either currency with the other', () => {
    expect(readAiProjectCnyFxQuote(rawQuote('USDT'), 'USDT', NOW)).toEqual(quote('USDT'));
    expect(readAiProjectCnyFxQuote(rawQuote('USD'), 'USDT', NOW)).toBeNull();
    expect(readAiProjectCnyFxQuote(rawQuote('USDT'), 'USD', NOW)).toBeNull();
  });
  it.each([
    ['minimum eight places (String(number) is exponential)', 1e-8, '0.00000001'],
    ['exponential seven places', 1e-7, '0.0000001'],
    ['ordinary eight places', 6.12345678, '6.12345678'],
    ['upper valid bound', 99.99999999, '99.99999999'],
    ['integer', 1, '1'],
  ] as const)('%s is exact and unrounded', (_label, rate, expected) => {
    expect(readAiProjectCnyFxQuote(rawQuote('USD', { rate }), 'USD', NOW)?.rate).toBe(expected);
  });
  it.each([
    ['wrong pair', { pair: 'USDT/CNY' }], ['wrong pair direction', { pair: 'CNY/USD' }],
    ['wrong fromcoin', { fromcoin: 'USDT' }], ['wrong tocoin', { tocoin: 'USD' }],
    ['missing pair', { pair: undefined }], ['missing fromcoin', { fromcoin: undefined }],
    ['missing tocoin', { tocoin: undefined }], ['false success', { success: false }],
    ['numeric success', { success: 1 }], ['string success', { success: 'true' }],
    ['missing success', { success: undefined }], ['stale', { stale: true }],
    ['missing stale', { stale: undefined }], ['numeric stale', { stale: 0 }],
    ['string stale', { stale: 'false' }], ['zero', { rate: 0 }], ['negative', { rate: -1 }],
    ['NaN', { rate: NaN }], ['infinity', { rate: Infinity }], ['negative infinity', { rate: -Infinity }],
    ['100', { rate: 100 }], ['above 100', { rate: 101 }], ['numeric string', { rate: '6.6714' }],
    ['null rate', { rate: null }], ['missing rate', { rate: undefined }],
    ['nine places', { rate: 6.123456789 }], ['exponential nine places', { rate: 1e-9 }],
    ['float noise not rounded away', { rate: 0.1 + 0.2 }], ['underflow precision', { rate: Number.MIN_VALUE }],
    ['empty source', { source: '' }], ['blank source', { source: '  \t' }],
    ['non-string source', { source: 1 }], ['null source', { source: null }],
    ['invalid asOf', { asOf: 'not-a-date' }], ['blank asOf', { asOf: ' ' }],
    ['missing asOf', { asOf: undefined }], ['numeric asOf', { asOf: NOW.getTime() }],
    ['object asOf', { asOf: NOW }], ['future', { asOf: '2026-11-28T05:00:06.000Z' }],
  ])('rejects %s without guessing from money or other evidence', (_label, patch) => {
    expect(readAiProjectCnyFxQuote(rawQuote('USD', { ...patch, money: '7.12', usdCnyRate: 7.12 }), 'USD', NOW)).toBeNull();
  });
  it.each([null, undefined, [], true, 7.12, '6.6714', {}])('rejects non-response %j', raw => {
    expect(readAiProjectCnyFxQuote(raw, 'USD', NOW)).toBeNull();
  });
  it('never treats converted money as rate and need not trust converted money', () => {
    expect(readAiProjectCnyFxQuote(rawQuote('USD', { rate: null, money: '6.6714' }), 'USD', NOW)).toBeNull();
    expect(readAiProjectCnyFxQuote(rawQuote('USD', { rate: 6.12345678, money: '999', usdCnyRate: 88 }), 'USD', NOW)?.rate).toBe('6.12345678');
  });
});

describe('independent currencies and original cost only', () => {
  it('CNY needs no FX, including exact zero and 16-place decimals', () => {
    expect(aiProjectInitialValueCny(row(), {})).toBe('200');
    expect(aiProjectInitialValueCny(row({ initialMarketValue: '00000001.2300000000000000' }), {})).toBe('1.23');
    expect(aiProjectInitialValueCny(row({ initialMarketValue: '0' }), {})).toBe('0');
    expect(aiProjectInitialValueCny(row({ initialMarketValue: '0.0000000000000001' }), {})).toBe('0.0000000000000001');
  });
  it('USD and USDT use their independent quotes even under the parity policy', () => {
    expect(aiProjectInitialValueCny(row({ currency: 'USD', initialMarketValue: '10' }), RATES)).toBe('66.714');
    expect(aiProjectInitialValueCny(row({ currency: 'USDT', initialMarketValue: '10' }), RATES)).toBe('71.2');
  });
  it.each(['USD', 'USDT'] as const)('%s missing/null quote cannot use the other currency', currency => {
    const other = currency === 'USD' ? 'USDT' : 'USD';
    const asset = row({ currency, initialMarketValue: '10' });
    expect(aiProjectInitialValueCny(asset, { [other]: RATES[other] })).toBeNull();
    expect(aiProjectInitialValueCny(asset, { ...RATES, [currency]: null })).toBeNull();
    expect(aiProjectInitialValueCny(asset, { [currency]: RATES[other] })).toBeNull();
    expect(aiProjectInitialValueCny(row({ currency, initialMarketValue: '0' }), {})).toBeNull();
  });
  it.each([
    ['pending status', { status: 'pending' }], ['invalid status', { status: 'other' }],
    ['unknown currency', { currency: null }], ['unsupported currency', { currency: 'EUR' }],
    ['missing amount', { initialMarketValue: null }], ['non-string amount', { initialMarketValue: 200 }],
  ])('%s returns unknown', (_label, patch) => {
    expect(aiProjectInitialValueCny(row(patch as Partial<Ledger37AiProjectStatsRow>), RATES)).toBeNull();
  });
  it.each([
    '', ' ', 'NaN', 'Infinity', '-1', '-0', '+1', '1e2', '1E-8', '.1', '1.',
    '1,000', ' 1', '1 ', '1x', '0x10', '1.2.3', '0.00000000000000001', '1'.repeat(101),
  ])('bad original decimal %j is not coerced or treated as zero', initialMarketValue => {
    expect(aiProjectInitialValueCny(row({ initialMarketValue }), RATES)).toBeNull();
  });
  it.each([
    { rate: '0' }, { rate: '-1' }, { rate: '100' }, { rate: 'NaN' }, { rate: '6.123456789' },
    { rate: '1e-8' }, { rate: 6.6714 }, { source: '' }, { asOf: 'invalid' },
  ])('defends typed-rate boundary against malformed runtime quote %j', patch => {
    const invalid = { ...quote('USD'), ...patch } as AiProjectCnyFxQuote;
    expect(aiProjectInitialValueCny(row({ currency: 'USD' }), { USD: invalid })).toBeNull();
  });
  it('partial/full sales and separate lots retain original initialMarketValue, never reconstruct or deduct it', () => {
    const rows = [
      row({ currency: 'USD', initialMarketValue: '200', remainingQuantity: '1.75' }),
      row({ lotId: 12, currency: 'USD', initialMarketValue: '60', remainingQuantity: '0', status: 'closed' }),
    ];
    expect(aiProjectInitialValueCny(rows[0], { USD: quote('USD', 7) })).toBe('1400');
    expect(aiProjectInitialValueCny(rows[1], { USD: quote('USD', 7) })).toBe('420');
    expect(sumAiProjectInitialValuesCny(rows, { USD: quote('USD', 7) }).total).toBe('1820');
    const unrelated = { ...rows[0], initialQuantity: null, buyPrice: null, remainingQuantity: null,
      fee: '9999', participation: '0.001', currentQuote: '9999', price: '777' };
    expect(aiProjectInitialValueCny(unrelated, { USD: quote('USD', 7) })).toBe('1400');
    expect(aiProjectInitialValueCny(row({ initialMarketValue: null, initialQuantity: '10', buyPrice: '20' }), {})).toBeNull();
  });
});

describe('BigInt exact 16-place amount × 8-place FX; no per-row cent rounding', () => {
  it('preserves all 24 places in multiplication and addition', () => {
    const asset = row({ currency: 'USD', initialMarketValue: '1.1234567890123456' });
    const rates = { USD: quote('USD', 7.12345678) };
    expect(aiProjectInitialValueCny(asset, rates)).toBe('8.002895880727022768023168');
    expect(sumAiProjectInitialValuesCny([asset, { ...asset, lotId: 12 }], rates).total).toBe('16.005791761454045536046336');
  });
  it('preserves the smallest 24-place product instead of turning it into zero', () => {
    const asset = row({ currency: 'USDT', initialMarketValue: '0.0000000000000001' });
    const rates = { USDT: quote('USDT', 1e-8) };
    expect(aiProjectInitialValueCny(asset, rates)).toBe('0.000000000000000000000001');
    expect(sumAiProjectInitialValuesCny([asset, { ...asset, lotId: 12 }], rates).total).toBe('0.000000000000000000000002');
  });
  it.each([
    ['9007199254740993.125', 6.6714, '60090629108079061.534125', '120181258216158123.06825'],
    ['9999999999999999999899990000.0000000000000001', 99.99999999,
      '999999999899999999989999000001.000100000000009999999999',
      '1999999999799999999979998000002.000200000000019999999998'],
  ] as const)('preserves beyond-safeint original amount %s', (amount, rate, product, twice) => {
    const asset = row({ currency: 'USD', initialMarketValue: amount });
    const rates = { USD: quote('USD', rate) };
    expect(aiProjectInitialValueCny(asset, rates)).toBe(product);
    expect(sumAiProjectInitialValuesCny([asset, { ...asset, lotId: 12 }], rates).total).toBe(twice);
  });
  it('crosses a one-cent boundary only after exact summation and final display formatting', () => {
    const below = row({ currency: 'USD', initialMarketValue: '0.0004999999999999' });
    const rates = { USD: quote('USD', 10) };
    expect(aiProjectInitialValueCny(below, rates)).toBe('0.004999999999999');
    expect(aiProjectMoneyText(aiProjectInitialValueCny(below, rates))).toBe('0.00');
    const sum = sumAiProjectInitialValuesCny([below, { ...below, lotId: 12 }], rates);
    expect(sum.total).toBe('0.009999999999998');
    expect(aiProjectMoneyText(sum.total)).toBe('0.01');
    const half = row({ currency: 'USD', initialMarketValue: '0.0005' });
    expect(aiProjectMoneyText(aiProjectInitialValueCny(half, rates))).toBe('0.01');
    expect(sumAiProjectInitialValuesCny([half, { ...half, lotId: 12 }], rates).total).toBe('0.01');
    expect(aiProjectMoneyText(sumAiProjectInitialValuesCny([half, { ...half, lotId: 12 }], rates).total)).toBe('0.01');
  });
});

describe('scope-filtered verified subtotal, completeness and pending counts', () => {
  it('all defaults to exact combined CNY total; active/closed keep original values', () => {
    const rows = [row(), row({ lotId: 12, currency: 'USD', initialMarketValue: '10', status: 'closed' }),
      row({ lotId: 13, currency: 'USDT', initialMarketValue: '10' })];
    expect(sumAiProjectInitialValuesCny(rows, RATES)).toEqual({ knownSubtotal: '337.914', total: '337.914', complete: true, pendingCount: 0 });
    expect(sumAiProjectInitialValuesCny(rows, RATES, 'active').total).toBe('271.2');
    expect(sumAiProjectInitialValuesCny(rows, RATES, 'closed').total).toBe('66.714');
  });
  it.each(['USD', 'USDT'] as const)('missing %s FX makes only that selected row pending', currency => {
    const rows = [row(), row({ lotId: 12, currency: 'USD', initialMarketValue: '10' }),
      row({ lotId: 13, currency: 'USDT', initialMarketValue: '10' })];
    const rates = { ...RATES, [currency]: null };
    expect(sumAiProjectInitialValuesCny(rows, rates)).toEqual({ knownSubtotal: currency === 'USD' ? '271.2' : '266.714', total: null, complete: false, pendingCount: 1 });
  });
  it.each(['active', 'closed'] as const)('excluded opposite-scope rows cannot make %s incomplete', scope => {
    const excluded = scope === 'active' ? 'closed' : 'active';
    const rows = [row({ status: scope }),
      row({ lotId: 12, status: excluded, currency: 'USD', initialMarketValue: '10' }),
      row({ lotId: 13, status: excluded, initialMarketValue: 'bad' }),
      row({ lotId: 14, status: excluded, currency: null })];
    expect(sumAiProjectInitialValuesCny(rows, {}, scope)).toEqual({ knownSubtotal: '200', total: '200', complete: true, pendingCount: 0 });
    expect(sumAiProjectInitialValuesCny(rows, {}, excluded)).toEqual({ knownSubtotal: '0', total: null, complete: false, pendingCount: 3 });
    expect(sumAiProjectInitialValuesCny(rows, {}, 'all')).toEqual({ knownSubtotal: '200', total: null, complete: false, pendingCount: 3 });
  });
  it('status-pending is uncertain in both scopes, is never included in knownSubtotal, and counts once per row', () => {
    const rows = [row(), row({ lotId: 12, status: 'closed', initialMarketValue: '60' }),
      row({ lotId: 13, status: 'pending', initialMarketValue: '999' }),
      row({ lotId: 14, status: 'pending', currency: null, initialMarketValue: null })];
    for (const scope of ['all', 'active', 'closed'] as const) {
      const subtotal = scope === 'all' ? '260' : scope === 'active' ? '200' : '60';
      expect(sumAiProjectInitialValuesCny(rows, {}, scope)).toEqual({ knownSubtotal: subtotal, total: null, complete: false, pendingCount: 2 });
    }
  });
  it('selected missing amount, bad amount, unknown currency and missing FX each count once', () => {
    const rows = [row(), row({ lotId: 12, initialMarketValue: null }), row({ lotId: 13, initialMarketValue: 'bad' }),
      row({ lotId: 14, currency: null }), row({ lotId: 15, currency: 'USD', initialMarketValue: '10' })];
    expect(sumAiProjectInitialValuesCny(rows, {}, 'active')).toEqual({ knownSubtotal: '200', total: null, complete: false, pendingCount: 4 });
    expect(sumAiProjectInitialValuesCny(rows, {}, 'closed')).toEqual({ knownSubtotal: '0', total: '0', complete: true, pendingCount: 0 });
  });
  it.each(['all', 'active', 'closed'] as const)('empty rows in %s scope are complete zero without FX', scope => {
    expect(sumAiProjectInitialValuesCny([], {}, scope)).toEqual({ knownSubtotal: '0', total: '0', complete: true, pendingCount: 0 });
  });
  it('nonempty input with no selected rows is also complete zero without FX', () => {
    expect(sumAiProjectInitialValuesCny([row({ status: 'closed', currency: 'USD' })], {}, 'active'))
      .toEqual({ knownSubtotal: '0', total: '0', complete: true, pendingCount: 0 });
  });
  it('a pending-only input preserves zero verified subtotal, not a fabricated total', () => {
    for (const scope of ['all', 'active', 'closed'] as const) {
      expect(sumAiProjectInitialValuesCny([row({ status: 'pending' })], {}, scope))
        .toEqual({ knownSubtotal: '0', total: null, complete: false, pendingCount: 1 });
    }
  });
});

describe('pure shared boundary and ES5-target syntax', () => {
  it('does not mutate deeply frozen rows, array, rates, raw response or now; never calls fetch', () => {
    const fetch = vi.fn(() => { throw new Error('network forbidden'); }); vi.stubGlobal('fetch', fetch);
    const raw = Object.freeze(rawQuote());
    const now = Object.freeze(new Date(NOW));
    const rates = Object.freeze({ USD: Object.freeze(quote('USD')), USDT: Object.freeze(quote('USDT', 7.12)) });
    const rows = Object.freeze([Object.freeze(row({ currency: 'USD' })), Object.freeze(row({ currency: 'USDT', lotId: 12 }))]);
    const before = JSON.stringify({ raw, rows, rates, now });
    readAiProjectCnyFxQuote(raw, 'USD', now);
    for (const asset of rows) aiProjectInitialValueCny(asset, rates);
    for (const scope of ['all', 'active', 'closed'] as const) sumAiProjectInitialValuesCny(rows, rates, scope);
    expect(JSON.stringify({ raw, rows, rates, now })).toBe(before);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('has type-only runtime dependencies and no BigInt literal or exponentiation syntax', () => {
    const text = readFileSync(new URL('../shared/ledger37-ai-project-cny.ts', import.meta.url), 'utf8');
    const tree = ts.createSourceFile('ledger37-ai-project-cny.ts', text, ts.ScriptTarget.Latest, true);
    const invalid: ts.Node[] = [];
    function visit(node: ts.Node) {
      if (node.kind === ts.SyntaxKind.BigIntLiteral || node.kind === ts.SyntaxKind.AsteriskAsteriskToken) invalid.push(node);
      if (ts.isImportDeclaration(node)) expect(node.importClause?.isTypeOnly).toBe(true);
      ts.forEachChild(node, visit);
    }
    visit(tree);
    expect(invalid).toEqual([]);
    expect(text).not.toMatch(/\b(?:fetch|getDbConnection|loadStockOverview|readUnifiedCnyExchangeRate)\s*\(/);
  });
});
