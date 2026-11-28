import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ts from 'typescript';
import {
  ownershipBarMaximum,
  ownershipBarPercent,
  ownershipRowPnlCny,
  sumOwnershipPnlCny,
} from '../client/src/lib/ledger37-ai-ownership-bars';
import {
  readAiProjectCnyFxQuote,
  type AiProjectCnyFxQuote,
  type AiProjectCnyRates,
} from '../shared/ledger37-ai-project-cny';

// Offline DTO/actual response-shape fixtures only: no router, DB or market-service import.
type PnlRow = Parameters<typeof ownershipRowPnlCny>[0];
const NOW = new Date('2026-11-28T05:00:00.000Z');
const AS_OF = '2026-11-27T08:00:00.000Z';
function row(patch: Partial<PnlRow> = {}): PnlRow {
  return { status: 'active', currency: 'CNY', floatingPnl: '10', ...patch };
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

describe('ownership signed P&L: active floating only, closed event-time CNY only', () => {
  it.each([
    ['10.2500', '10.25'], ['-10.2500', '-10.25'], ['0', '0'], ['-0', '0'],
    ['-0000.0000000000000000', '0'], ['00001.2300', '1.23'],
  ])('normalizes signed CNY %s to %s without FX', (floatingPnl, expected) => {
    expect(ownershipRowPnlCny(row({ floatingPnl }), {})).toBe(expected);
  });
  it('does not compute from original cost/remaining quantity or add partial-sale realized P&L', () => {
    const evidence = {
      ...row({ floatingPnl: '-1.25', realizedPnlCny: '999999' }),
      initialQuantity: '100', buyPrice: '20', initialMarketValue: '2000', remainingQuantity: '3',
      currentPrice: '9999', pnlAsOf: AS_OF,
    };
    expect(ownershipRowPnlCny(evidence, RATES)).toBe('-1.25');
    expect(ownershipRowPnlCny({ ...evidence, floatingPnl: null }, RATES)).toBeNull();
  });
  it('uses independent USD and USDT quotes and retains the loss sign', () => {
    expect(ownershipRowPnlCny(row({ currency: 'USD', floatingPnl: '-10' }), RATES)).toBe('-66.714');
    expect(ownershipRowPnlCny(row({ currency: 'USDT', floatingPnl: '10' }), RATES)).toBe('71.2');
    expect(sumOwnershipPnlCny([
      row({ currency: 'USD', floatingPnl: '-10' }), row({ currency: 'USDT', floatingPnl: '10' }),
    ], RATES)).toBe('4.486');
  });
  it.each(['USD', 'USDT'] as const)('%s cannot borrow the other quote, even for zero P&L', currency => {
    const other = currency === 'USD' ? 'USDT' : 'USD';
    for (const floatingPnl of ['1', '0', '-0']) {
      const asset = row({ currency, floatingPnl });
      expect(ownershipRowPnlCny(asset, { [other]: RATES[other] })).toBeNull();
      expect(ownershipRowPnlCny(asset, { ...RATES, [currency]: null })).toBeNull();
      expect(ownershipRowPnlCny(asset, { [currency]: RATES[other] })).toBeNull();
    }
  });
  it('closed rows never reconvert or read live FX; null currency is irrelevant to already locked CNY', () => {
    const closed = row({ status: 'closed', currency: 'USDT', floatingPnl: '8888', realizedPnlCny: '-1.234567890123456789012345' });
    const forbiddenRates: AiProjectCnyRates = {};
    Object.defineProperty(forbiddenRates, 'USDT', { get() { throw new Error('closed must not read FX'); } });
    for (const rates of [{}, RATES, { USDT: quote('USDT', 9.99) }, forbiddenRates]) {
      expect(ownershipRowPnlCny(closed, rates)).toBe('-1.234567890123456789012345');
    }
    expect(ownershipRowPnlCny({ ...closed, currency: null }, {})).toBe('-1.234567890123456789012345');
    expect(ownershipRowPnlCny({ ...closed, realizedPnlCny: undefined }, RATES)).toBeNull();
    expect(ownershipRowPnlCny({ ...closed, realizedPnlCny: null }, RATES)).toBeNull();
    expect(ownershipRowPnlCny({ ...closed, realizedPnlCny: '-0.000000000000000000000000' }, {})).toBe('0');
  });
  it.each([
    { floatingPnl: undefined }, { floatingPnl: null }, { status: 'pending' },
    { status: 'other' }, { currency: null }, { currency: 'EUR' }, { floatingPnl: 10 },
  ])('missing/unsupported active evidence %j is unknown', patch => {
    expect(ownershipRowPnlCny(row(patch as Partial<PnlRow>), RATES)).toBeNull();
  });
  it.each([
    '', ' ', 'NaN', 'Infinity', '-Infinity', '+1', '1e2', '1E-8', '.1', '-.1', '1.',
    '1,000', ' 1', '1 ', '1\n', '1\r\n', '1x', '0x10', '1.2.3', '--1', '−1',
  ])('strict decimal syntax rejects %j without coercion', amount => {
    expect(ownershipRowPnlCny(row({ floatingPnl: amount }), {})).toBeNull();
    expect(ownershipRowPnlCny(row({ status: 'closed', realizedPnlCny: amount }), {})).toBeNull();
    expect(ownershipBarPercent(amount, '10')).toBeNull();
    expect(ownershipBarPercent('10', amount)).toBeNull();
    expect(ownershipBarMaximum([amount])).toBeNull();
  });
  it('closed contractual 24-place evidence does not silently round a 25th place', () => {
    expect(ownershipRowPnlCny(row({ status: 'closed', realizedPnlCny: '0.000000000000000000000001' }), {}))
      .toBe('0.000000000000000000000001');
    expect(ownershipRowPnlCny(row({ status: 'closed', realizedPnlCny: '0.0000000000000000000000001' }), {})).toBeNull();
  });
});

describe('reuses strict shared FX validation at the reduced DTO boundary', () => {
  it.each([
    { rate: '0' }, { rate: '-1' }, { rate: '100' }, { rate: 'NaN' }, { rate: 'Infinity' },
    { rate: '6.123456789' }, { rate: '0.000000001' }, { rate: '1e-8' }, { rate: '6.6714\n' },
    { rate: 6.6714 }, { rate: undefined }, { currency: 'USDT' },
    { source: '' }, { source: ' \t' }, { source: null }, { source: 1 },
    { asOf: 'invalid' }, { asOf: '' }, { asOf: null }, { asOf: 1 },
    { asOf: '2026-11-28T05:00:05.001Z' },
  ])('rejects malformed runtime quote %j', patch => {
    vi.useFakeTimers(); vi.setSystemTime(NOW);
    const rates = { USD: { ...quote('USD'), ...patch } as AiProjectCnyFxQuote };
    expect(ownershipRowPnlCny(row({ currency: 'USD' }), rates)).toBeNull();
  });
  it('retains exactly the shared five-second future allowance and no extra maximum age', () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW);
    for (const asOf of ['2026-11-28T05:00:05.000Z', '2000-01-01T00:00:00.000Z']) {
      const rates = { USD: { ...quote('USD', 1), asOf } };
      expect(ownershipRowPnlCny(row({ currency: 'USD' }), rates)).toBe('10');
    }
  });
  it.each([1e-8, 1e-7, 6.12345678, 99.99999999])('accepts shared legal rate %s without rounding', rate => {
    expect(ownershipRowPnlCny(row({ currency: 'USD', floatingPnl: '1' }), { USD: quote('USD', rate) }))
      .toBe(quote('USD', rate).rate);
  });
});

describe('exact BigInt multiplication and signed aggregation, including long crypto precision', () => {
  it('preserves >2^53 amounts and signed cancellation', () => {
    const loss = row({ currency: 'USD', floatingPnl: '-9007199254740993.125' });
    expect(ownershipRowPnlCny(loss, RATES)).toBe('-60090629108079061.534125');
    expect(sumOwnershipPnlCny([loss, loss], RATES)).toBe('-120181258216158123.06825');
    expect(sumOwnershipPnlCny([loss, { ...loss, floatingPnl: '9007199254740993.125' }], RATES)).toBe('0');
  });
  it('preserves the 24th place from 16-place floating P&L times eight-place FX', () => {
    const asset = row({ currency: 'USDT', floatingPnl: '-0.0000000000000001' });
    const rates = { USDT: quote('USDT', 1e-8) };
    expect(ownershipRowPnlCny(asset, rates)).toBe('-0.000000000000000000000001');
    expect(sumOwnershipPnlCny([asset, asset], rates)).toBe('-0.000000000000000000000002');
  });
  it('preserves all 48 places from 40-place floating P&L times eight-place FX', () => {
    const asset = row({ currency: 'USDT', floatingPnl: '0.1234567890123456789012345678901234567891' });
    const rates = { USDT: quote('USDT', 7.12345678) };
    expect(ownershipRowPnlCny(asset, rates)).toBe('0.879439100727023330072702333007270233301351425098');
    expect(sumOwnershipPnlCny([asset, asset], rates)).toBe('1.758878201454046660145404666014540466602702850196');
  });
  it('accepts >100-character verified values and >40 fractional digits without truncation', () => {
    const huge = '9'.repeat(200);
    const tiny = `0.${'0'.repeat(119)}1`;
    const smaller = `0.${'0'.repeat(127)}1`;
    expect(ownershipRowPnlCny(row({ floatingPnl: huge }), {})).toBe(huge);
    expect(ownershipRowPnlCny(row({ currency: 'USD', floatingPnl: tiny }), { USD: quote('USD', 1e-8) })).toBe(smaller);
    expect(sumOwnershipPnlCny([row({ floatingPnl: huge }), row({ floatingPnl: tiny })], {}))
      .toBe(`${huge}.${'0'.repeat(119)}1`);
    expect(ownershipBarMaximum([tiny, `-${smaller}`])).toBe(tiny);
    expect(ownershipBarPercent(tiny, `${tiny.slice(0, -1)}3`)).toBe(33.33);
  });
  it('adds different precisions before any display rounding', () => {
    const asset = row({ currency: 'USD', floatingPnl: '0.0004999999999999' });
    const rates = { USD: quote('USD', 10) };
    expect(sumOwnershipPnlCny([asset, asset], rates)).toBe('0.009999999999998');
    const smallest = row({ status: 'closed', realizedPnlCny: '-0.000000000000000000000001' });
    expect(sumOwnershipPnlCny([row({ floatingPnl: '1' }), smallest], {})).toBe('0.999999999999999999999999');
  });
  it('propagates any unknown row, while empty and verified zero aggregates are zero', () => {
    expect(sumOwnershipPnlCny([], {})).toBe('0');
    expect(sumOwnershipPnlCny([row({ floatingPnl: '-0' }), row({ floatingPnl: '0' })], {})).toBe('0');
    for (const unknown of [row({ floatingPnl: null }), row({ status: 'pending' }),
      row({ currency: 'USD' }), row({ status: 'closed', realizedPnlCny: undefined })]) {
      expect(sumOwnershipPnlCny([row(), unknown], {})).toBeNull();
      expect(sumOwnershipPnlCny([unknown, row()], {})).toBeNull();
    }
  });
});

describe('bar maximum and magnitude progress retain null and exact division', () => {
  it('all-null and no rows have no bar, while legal zero has a zero bar', () => {
    expect(ownershipBarMaximum([])).toBeNull();
    expect(ownershipBarMaximum([null, null])).toBeNull();
    expect(ownershipBarMaximum([null, '-0.000', '0'])).toBe('0');
    expect(ownershipBarMaximum([null, '-12.50', '10'])).toBe('12.5');
    expect(ownershipBarMaximum(['0', 'bad'])).toBeNull();
  });
  it('compares beyond safe integers and at the final 24th decimal place', () => {
    expect(ownershipBarMaximum(['9007199254740992', '-9007199254740993'])).toBe('9007199254740993');
    const below = '1.000000000000000000000001';
    const above = '1.000000000000000000000002';
    expect(ownershipBarMaximum([below, `-${above}`])).toBe(above);
    expect(ownershipBarPercent(below, above)).toBe(99.99);
    expect(ownershipBarPercent('9007199254740992', '9007199254740993')).toBe(99.99);
  });
  it.each([
    ['1', '3', 33.33], ['2', '3', 66.66], ['-2', '3', 66.66], ['2', '-3', 66.66],
    ['-2', '-3', 66.66], ['0.999999', '1', 99.99], ['0.0001', '1', 0.01],
    ['0.0000999999', '1', 0], ['0', '0', 0], ['-0.00', '-0', 0],
    ['0', '-10', 0], ['1', '0', 100], ['3', '2', 100], ['-10', '-10', 100],
  ])('exact percent (%s, %s) = %s', (value, maximum, expected) => {
    const percent = ownershipBarPercent(value, maximum);
    expect(percent).toBe(expected);
    expect(Object.is(percent, -0)).toBe(false);
  });
  it('handles arbitrarily long aggregate integers without converting to Number first', () => {
    const value = '1' + '0'.repeat(400);
    const maximum = '3' + '0'.repeat(400);
    expect(ownershipBarPercent(value, maximum)).toBe(33.33);
    expect(ownershipBarMaximum([value, `-${maximum}`])).toBe(maximum);
    expect(ownershipBarPercent(`${value}.000000000000000000000001`, `${value}.000000000000000000000002`)).toBe(99.99);
  });
  it('null evidence does not turn into a zero bar', () => {
    expect(ownershipBarPercent(null, '0')).toBeNull();
    expect(ownershipBarPercent('0', null)).toBeNull();
    expect(ownershipBarPercent(null, null)).toBeNull();
  });
  it('keeps signed P&L for color selection separate from the absolute progress width', () => {
    const loss = ownershipRowPnlCny(row({ floatingPnl: '-5' }), {});
    const gain = ownershipRowPnlCny(row({ floatingPnl: '5' }), {});
    expect(loss?.startsWith('-')).toBe(true);
    expect(gain?.startsWith('-')).toBe(false);
    expect(ownershipBarMaximum([loss, gain])).toBe('5');
    expect(ownershipBarPercent(loss, '10')).toBe(50);
    expect(ownershipBarPercent(gain, '10')).toBe(50);
  });
});

describe('pure, offline and ES5-target-compatible syntax', () => {
  it('does not mutate frozen evidence, and never calls fetch', () => {
    const fetch = vi.fn(() => { throw new Error('network forbidden'); }); vi.stubGlobal('fetch', fetch);
    const rates = Object.freeze({ USD: Object.freeze(quote('USD')), USDT: Object.freeze(quote('USDT', 7.12)) });
    const rows = Object.freeze([
      Object.freeze(row({ currency: 'USD', floatingPnl: '-1' })),
      Object.freeze(row({ status: 'closed', realizedPnlCny: '2' })),
    ]);
    const before = JSON.stringify({ rows, rates });
    const values = Object.freeze(rows.map(asset => ownershipRowPnlCny(asset, rates)));
    const maximum = ownershipBarMaximum(values);
    sumOwnershipPnlCny(rows, rates);
    for (const value of values) ownershipBarPercent(value, maximum);
    expect(JSON.stringify({ rows, rates })).toBe(before);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('imports only the pure shared validator at runtime; no BigInt literals or exponentiation', () => {
    const text = readFileSync(new URL('../client/src/lib/ledger37-ai-ownership-bars.ts', import.meta.url), 'utf8');
    const tree = ts.createSourceFile('ledger37-ai-ownership-bars.ts', text, ts.ScriptTarget.Latest, true);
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
    const result = ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.ESNext }, reportDiagnostics: true });
    expect((result.diagnostics ?? []).filter(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error)).toEqual([]);
  });
});
