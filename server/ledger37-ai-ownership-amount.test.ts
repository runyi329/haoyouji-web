import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ts from 'typescript';
import { ownershipRowAmountCny, sumOwnershipAmountCny } from '../client/src/lib/ledger37-ai-ownership-amount';
import {
  readAiProjectCnyFxQuote,
  type AiProjectCnyFxQuote,
  type AiProjectCnyRates,
} from '../shared/ledger37-ai-project-cny';

// Offline DTO/actual response-shape fixtures only: no backend, DB, router or network.
type AmountRow = Parameters<typeof ownershipRowAmountCny>[0];
const NOW = new Date('2026-11-28T05:00:00.000Z');
const AS_OF = '2026-11-27T08:00:00.000Z';
function row(patch: Partial<AmountRow> = {}): AmountRow {
  return { status: 'active', currency: 'CNY', remainingQuantity: '3', marketPrice: '12.5', ...patch };
}
function quote(currency: 'USD' | 'USDT', rate = 6.6714): AiProjectCnyFxQuote {
  const result = readAiProjectCnyFxQuote({
    success: true, stale: false, rate, pair: `${currency}/CNY`,
    fromcoin: currency, tocoin: 'CNY', source: `offline_${currency}_evidence`, asOf: AS_OF,
  }, currency, NOW);
  if (!result) throw new Error('invalid offline FX fixture');
  return result;
}
const RATES: AiProjectCnyRates = { USD: quote('USD'), USDT: quote('USDT', 7.12) };
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('ownership RMB amount uses active remaining market value and closed frozen sale proceeds', () => {
  it('multiplies remaining quantity by current market price, not original quantity/cost or P&L', () => {
    const evidence = {
      ...row(), initialQuantity: '100', buyPrice: '99', initialMarketValue: '9900',
      closedQuantity: '97', floatingPnl: '-777', realizedPnlCny: '888', closedMarketValueCny: '999',
    };
    expect(ownershipRowAmountCny(evidence, {})).toBe('37.5');
    expect(ownershipRowAmountCny({ ...evidence, remainingQuantity: '2' }, {})).toBe('25');
    expect(ownershipRowAmountCny({ ...evidence, marketPrice: null }, RATES)).toBeNull();
    expect(ownershipRowAmountCny({ ...evidence, marketPrice: undefined }, RATES)).toBeNull();
  });
  it('uses CNY=1 without accessing either foreign quote', () => {
    const forbiddenRates: AiProjectCnyRates = {};
    for (const currency of ['USD', 'USDT']) {
      Object.defineProperty(forbiddenRates, currency, { get() { throw new Error('CNY must not read FX'); } });
    }
    expect(ownershipRowAmountCny(row(), forbiddenRates)).toBe('37.5');
  });
  it('uses separate USD and USDT evidence and aggregates their actual RMB amounts', () => {
    const usd = row({ currency: 'USD' });
    const usdt = row({ currency: 'USDT' });
    expect(ownershipRowAmountCny(usd, RATES)).toBe('250.1775');
    expect(ownershipRowAmountCny(usdt, RATES)).toBe('267');
    expect(sumOwnershipAmountCny([usd, usdt], RATES)).toBe('517.1775');
  });
  it.each(['USD', 'USDT'] as const)('%s cannot borrow the other currency quote, even for zero amount', currency => {
    const other = currency === 'USD' ? 'USDT' : 'USD';
    for (const remainingQuantity of ['1', '0']) {
      const asset = row({ currency, remainingQuantity });
      expect(ownershipRowAmountCny(asset, { [other]: RATES[other] })).toBeNull();
      expect(ownershipRowAmountCny(asset, { ...RATES, [currency]: null })).toBeNull();
      expect(ownershipRowAmountCny(asset, { [currency]: RATES[other] })).toBeNull();
    }
  });
  it('closed uses only actual event-time frozen sale proceeds and never accesses live FX', () => {
    const closed = {
      ...row({ status: 'closed', currency: 'USDT', remainingQuantity: null, marketPrice: null,
        closedMarketValueCny: '123.4567890123456789012345678901234567891' }),
      closedQuantity: '100', buyPrice: '99', initialMarketValue: '9900', realizedPnlCny: '777',
    };
    const forbiddenRates: AiProjectCnyRates = {};
    Object.defineProperty(forbiddenRates, 'USDT', { get() { throw new Error('closed must not read FX'); } });
    for (const rates of [{}, RATES, { USDT: quote('USDT', 9.99) }, forbiddenRates]) {
      expect(ownershipRowAmountCny(closed, rates)).toBe('123.4567890123456789012345678901234567891');
    }
    expect(ownershipRowAmountCny({ ...closed, currency: null }, {})).toBe(closed.closedMarketValueCny);
    expect(ownershipRowAmountCny({ ...closed, closedMarketValueCny: undefined }, RATES)).toBeNull();
    expect(ownershipRowAmountCny({ ...closed, closedMarketValueCny: null }, RATES)).toBeNull();
  });
  it.each([
    { remainingQuantity: undefined }, { remainingQuantity: null }, { marketPrice: undefined },
    { marketPrice: null }, { status: 'pending', closedMarketValueCny: '10' },
    { status: 'other' }, { currency: null }, { currency: 'EUR' },
    { remainingQuantity: 3 }, { marketPrice: 12.5 },
  ])('missing/unsupported active evidence %j remains unknown', patch => {
    expect(ownershipRowAmountCny(row(patch as Partial<AmountRow>), RATES)).toBeNull();
  });
  it('zero does not conceal missing price or unknown foreign FX', () => {
    expect(ownershipRowAmountCny(row({ remainingQuantity: '0', marketPrice: null }), {})).toBeNull();
    expect(ownershipRowAmountCny(row({ remainingQuantity: '0', currency: 'USD' }), {})).toBeNull();
    expect(ownershipRowAmountCny(row({ marketPrice: '0', remainingQuantity: null }), {})).toBeNull();
    expect(ownershipRowAmountCny(row({ remainingQuantity: '0', currency: 'USD' }), RATES)).toBe('0');
  });
});

describe('strict nonnegative ordinary decimal amounts, normalized without rounding', () => {
  it.each([
    ['00001.2300', '1.23'], ['0000.0000', '0'], ['0', '0'], ['00100', '100'],
    ['0.0000000000000000000000000000000000000001', '0.0000000000000000000000000000000000000001'],
  ])('normalizes %s to %s in every amount input', (amount, expected) => {
    expect(ownershipRowAmountCny(row({ remainingQuantity: amount, marketPrice: '1' }), {})).toBe(expected);
    expect(ownershipRowAmountCny(row({ remainingQuantity: '1', marketPrice: amount }), {})).toBe(expected);
    expect(ownershipRowAmountCny(row({ status: 'closed', closedMarketValueCny: amount }), {})).toBe(expected);
    expect(expected.startsWith('-')).toBe(false);
  });
  it.each([
    '', ' ', 'NaN', 'Infinity', '-Infinity', '-1', '-0', '-0.000', '+1', '+0',
    '1e2', '1E-8', '.1', '-.1', '1.', '1,000', ' 1', '1 ', '1\n', '1\r\n',
    '1x', '0x10', '1.2.3', '--1', '−1', '１２',
  ])('rejects invalid/negative amount %j in quantity, market price and closed proceeds', amount => {
    expect(ownershipRowAmountCny(row({ remainingQuantity: amount }), {})).toBeNull();
    expect(ownershipRowAmountCny(row({ marketPrice: amount }), {})).toBeNull();
    expect(ownershipRowAmountCny(row({ status: 'closed', closedMarketValueCny: amount }), {})).toBeNull();
  });
  it.each([undefined, null, 0, 1, Number.NaN, Number.POSITIVE_INFINITY, {}, [], true])(
    'does not coerce non-string closed amount %j', amount => {
      expect(ownershipRowAmountCny(row({ status: 'closed', closedMarketValueCny: amount } as Partial<AmountRow>), {})).toBeNull();
    },
  );
});

describe('shared strict FX validation at the reduced quote boundary', () => {
  it.each([
    { rate: '0' }, { rate: '-1' }, { rate: '-0' }, { rate: '100' }, { rate: 'NaN' },
    { rate: 'Infinity' }, { rate: '6.123456789' }, { rate: '0.000000001' }, { rate: '1e-8' },
    { rate: '6.6714\n' }, { rate: '+6.6714' }, { rate: 6.6714 }, { rate: undefined },
    { source: '' }, { source: ' \t' }, { source: null }, { source: 1 },
    { asOf: 'invalid' }, { asOf: '' }, { asOf: null }, { asOf: 1 },
    { asOf: '2026-11-28T05:00:05.001Z' },
  ])('rejects malformed runtime quote %j for both currencies', patch => {
    vi.useFakeTimers(); vi.setSystemTime(NOW);
    for (const currency of ['USD', 'USDT'] as const) {
      const rates = { [currency]: { ...quote(currency), ...patch } as AiProjectCnyFxQuote };
      expect(ownershipRowAmountCny(row({ currency }), rates)).toBeNull();
    }
  });
  it('retains the shared five-second future allowance and no extra maximum quote age', () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW);
    for (const currency of ['USD', 'USDT'] as const) {
      for (const asOf of ['2026-11-28T05:00:05.000Z', '2000-01-01T00:00:00.000Z']) {
        expect(ownershipRowAmountCny(row({ currency }), { [currency]: { ...quote(currency, 1), asOf } })).toBe('37.5');
      }
    }
  });
  it.each([1e-8, 1e-7, 6.12345678, 99.99999999])('accepts exact legal eight-place FX %s', rate => {
    for (const currency of ['USD', 'USDT'] as const) {
      expect(ownershipRowAmountCny(row({ currency, remainingQuantity: '1', marketPrice: '1' }), { [currency]: quote(currency, rate) }))
        .toBe(quote(currency, rate).rate);
    }
  });
  it('canonicalizes harmless FX leading/trailing zeroes before checking exact equality', () => {
    const rates = { USD: { ...quote('USD'), rate: '0006.67140000' } };
    expect(ownershipRowAmountCny(row({ currency: 'USD', remainingQuantity: '1', marketPrice: '1' }), rates)).toBe('6.6714');
  });
});

describe('unbounded BigInt multiplication and aggregation preserve every decimal place', () => {
  it('preserves quantities above 2^53 through market price and FX multiplication', () => {
    const asset = row({ currency: 'USD', remainingQuantity: '9007199254740993.125', marketPrice: '2.25' });
    expect(ownershipRowAmountCny(asset, RATES)).toBe('135203915493177888.45178125');
    expect(sumOwnershipAmountCny([asset, asset], RATES)).toBe('270407830986355776.9035625');
  });
  it('retains all 88 fractional places from 40-place quantity × 40-place market quote × eight-place FX', () => {
    const asset = row({ currency: 'USDT', remainingQuantity: '0.1234567890123456789012345678901234567891',
      marketPrice: '0.9876543210987654321098765432109876543219' });
    const rates = { USDT: quote('USDT', 7.12345678) };
    expect(ownershipRowAmountCny(asset, rates))
      .toBe('0.8685818279762570162117394049625853108317209982285058798755091766172167765246887638310462');
    expect(sumOwnershipAmountCny([asset, asset], rates))
      .toBe('1.7371636559525140324234788099251706216634419964570117597510183532344335530493775276620924');
  });
  it('preserves tiny 40-place quotes without underflow or rounding', () => {
    const asset = row({ currency: 'USDT', remainingQuantity: '0.00000001', marketPrice: `0.${'0'.repeat(39)}1` });
    const rates = { USDT: quote('USDT', 1e-8) };
    expect(ownershipRowAmountCny(asset, rates)).toBe(`0.${'0'.repeat(55)}1`);
    expect(sumOwnershipAmountCny([asset, asset], rates)).toBe(`0.${'0'.repeat(55)}2`);
  });
  it('supports >100-character integers and >40 fractional digits without truncation', () => {
    const huge = '9'.repeat(200);
    const tiny = `0.${'0'.repeat(119)}1`;
    const smaller = `0.${'0'.repeat(127)}1`;
    const active = row({ remainingQuantity: huge, marketPrice: '1' });
    expect(ownershipRowAmountCny(active, {})).toBe(huge);
    expect(ownershipRowAmountCny(row({ currency: 'USD', remainingQuantity: '1', marketPrice: tiny }), { USD: quote('USD', 1e-8) })).toBe(smaller);
    expect(sumOwnershipAmountCny([active, row({ status: 'closed', closedMarketValueCny: tiny })], {}))
      .toBe(`${huge}.${'0'.repeat(119)}1`);
  });
  it('adds amounts of differing precision before any display rounding', () => {
    const asset = row({ currency: 'USD', remainingQuantity: '0.0004999999999999', marketPrice: '1' });
    const rates = { USD: quote('USD', 10) };
    expect(sumOwnershipAmountCny([asset, asset], rates)).toBe('0.009999999999998');
    expect(sumOwnershipAmountCny([
      row({ remainingQuantity: '1', marketPrice: '1' }),
      row({ status: 'closed', closedMarketValueCny: '0.000000000000000000000001' }),
    ], {})).toBe('1.000000000000000000000001');
  });
  it('propagates any unknown row, while empty and fully verified zero totals are zero', () => {
    expect(sumOwnershipAmountCny([], {})).toBe('0');
    expect(sumOwnershipAmountCny([
      row({ remainingQuantity: '000.000' }), row({ marketPrice: '000.000' }),
      row({ status: 'closed', closedMarketValueCny: '000.000' }),
    ], {})).toBe('0');
    for (const unknown of [row({ marketPrice: null }), row({ remainingQuantity: null }),
      row({ status: 'pending' }), row({ currency: 'USD' }),
      row({ status: 'closed', closedMarketValueCny: undefined })]) {
      expect(sumOwnershipAmountCny([row(), unknown], {})).toBeNull();
      expect(sumOwnershipAmountCny([unknown, row()], {})).toBeNull();
    }
  });
});

describe('pure, offline and ES5-target-compatible amount helper', () => {
  it('does not mutate frozen evidence and never calls fetch', () => {
    const fetch = vi.fn(() => { throw new Error('network forbidden'); }); vi.stubGlobal('fetch', fetch);
    const rates = Object.freeze({ USD: Object.freeze(quote('USD')), USDT: Object.freeze(quote('USDT', 7.12)) });
    const rows = Object.freeze([
      Object.freeze(row({ currency: 'USD' })),
      Object.freeze(row({ status: 'closed', closedMarketValueCny: '2' })),
    ]);
    const before = JSON.stringify({ rows, rates });
    rows.forEach(asset => ownershipRowAmountCny(asset, rates));
    sumOwnershipAmountCny(rows, rates);
    expect(JSON.stringify({ rows, rates })).toBe(before);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('imports only the pure shared validator at runtime; no BigInt literal or exponentiation', () => {
    const text = readFileSync(new URL('../client/src/lib/ledger37-ai-ownership-amount.ts', import.meta.url), 'utf8');
    const tree = ts.createSourceFile('ledger37-ai-ownership-amount.ts', text, ts.ScriptTarget.Latest, true);
    const invalid: ts.Node[] = [];
    function visit(node: ts.Node) {
      if (node.kind === ts.SyntaxKind.BigIntLiteral || node.kind === ts.SyntaxKind.AsteriskAsteriskToken) invalid.push(node);
      if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) {
        expect((node.moduleSpecifier as ts.StringLiteral).text).toBe('@shared/ledger37-ai-project-cny');
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
    expect(invalid).toEqual([]);
    expect(text).not.toMatch(/\b(?:fetch|getDbConnection|loadStockOverview|aiProjectInitialValueCny|sumAiProjectInitialValuesCny)\s*\(/);
    const result = ts.transpileModule(text, {
      compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.ESNext }, reportDiagnostics: true,
    });
    expect((result.diagnostics ?? []).filter(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error)).toEqual([]);
  });
});
