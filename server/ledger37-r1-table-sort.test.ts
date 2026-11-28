import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import {
  compareR1DecimalValues,
  nextR1TableSort,
  sortR1TableRows,
  type R1SortDirection,
  type R1TableSort,
} from '../client/src/lib/ledger37-r1-table-sort';

type Row = {
  id: string;
  amount?: string | null;
  name?: string | null;
  display?: string;
};
const readValue = (row: Row, field: string): string | null | undefined =>
  field === 'name' ? row.name : row.amount;
const ids = (rows: readonly Row[]) => rows.map(row => row.id);
function sorted(rows: readonly Row[], direction: R1SortDirection) {
  return sortR1TableRows(rows, { field: 'amount', direction }, readValue);
}

describe('ledger37 R1 exact decimal table sorting', () => {
  it('orders adjacent amounts above 2^53 by raw value rather than formatted display', () => {
    const rows: Row[] = [
      { id: 'larger', amount: '9007199254740993', display: '9,007,199,254,740,992.00' },
      { id: 'smaller', amount: '9007199254740992', display: '9,007,199,254,740,992.00' },
    ];
    expect(ids(sorted(rows, 'asc'))).toEqual(['smaller', 'larger']);
    expect(ids(sorted(rows, 'desc'))).toEqual(['larger', 'smaller']);
  });

  it.each([8, 16, 24])('preserves a difference in decimal position %s', places => {
    const prefix = '7.' + '0'.repeat(places - 1);
    const rows: Row[] = [
      { id: 'two', amount: prefix + '2' },
      { id: 'one', amount: prefix + '1' },
    ];
    expect(ids(sorted(rows, 'asc'))).toEqual(['one', 'two']);
    expect(ids(sorted(rows, 'desc'))).toEqual(['two', 'one']);
  });

  it('compares 24-digit integers at the last digit', () => {
    expect(compareR1DecimalValues('123456789012345678901234', '123456789012345678901235')).toBe(-1);
  });

  it('supports arbitrary-length aggregated values and fractional scales', () => {
    const huge = '9'.repeat(160);
    const fractionPrefix = '0.' + '0'.repeat(120);
    const rows: Row[] = [
      { id: 'huge', amount: huge },
      { id: 'fraction2', amount: fractionPrefix + '2' },
      { id: 'larger', amount: '1' + '0'.repeat(160) },
      { id: 'fraction1', amount: fractionPrefix + '1' },
    ];
    expect(ids(sorted(rows, 'asc'))).toEqual(['fraction1', 'fraction2', 'huge', 'larger']);
    expect(ids(sorted(rows, 'desc'))).toEqual(['larger', 'huge', 'fraction2', 'fraction1']);
  });

  it.each([
    ['00012.340000', '12.34', 0],
    ['0', '0.000000000000000000000000', 0],
    ['-0.000', '+0000', 0],
    ['.5', '0.50', 0],
    ['1.', '0001.000', 0],
    ['+001.20', '1.2', 0],
    ['000.001', '0.01', -1],
    ['1.01', '1.001', 1],
    ['-0001.2', '-1.200000000000000000000001', 1],
  ])('normalizes decimal %s versus %s exactly', (left, right, expected) => {
    expect(compareR1DecimalValues(left as string, right as string)).toBe(expected);
  });

  it('orders negatives, signed zeros and positives in both directions', () => {
    const rows: Row[] = [
      { id: 'negative-tiny', amount: '-0.000000000000000000000001' },
      { id: 'positive', amount: '0.1' },
      { id: 'negative-large', amount: '-9007199254740993.01' },
      { id: 'zero', amount: '-0.000' },
      { id: 'negative-one', amount: '-1.001' },
    ];
    expect(ids(sorted(rows, 'asc'))).toEqual([
      'negative-large', 'negative-one', 'negative-tiny', 'zero', 'positive',
    ]);
    expect(ids(sorted(rows, 'desc'))).toEqual([
      'positive', 'zero', 'negative-tiny', 'negative-one', 'negative-large',
    ]);
  });

  it.each(['asc', 'desc'] as const)('keeps null, undefined and invalid values last for %s', direction => {
    const invalid = [null, undefined, '', '  ', 'NaN', 'Infinity', '1e3', '1,234.50', '￥3', '3%', '--1', '1.2.3', '.'];
    const rows: Row[] = invalid.map((amount, index) => ({ id: 'invalid-' + index, amount }));
    rows.splice(2, 0, { id: 'one', amount: '1' }, { id: 'zero', amount: '0' });
    const validIds = direction === 'asc' ? ['zero', 'one'] : ['one', 'zero'];
    expect(ids(sorted(rows, direction))).toEqual(validIds.concat(invalid.map((_, index) => 'invalid-' + index)));
    invalid.forEach(value => expect(compareR1DecimalValues(value, '0')).toBeNull());
  });

  it.each(['asc', 'desc'] as const)('retains input order among equal values for %s', direction => {
    const rows: Row[] = [
      { id: 'first', amount: '01.200' },
      { id: 'second', amount: '1.2' },
      { id: 'third', amount: '+001.20' },
      { id: 'zero1', amount: '-0' },
      { id: 'zero2', amount: '000.00' },
    ];
    expect(ids(sorted(rows, direction))).toEqual(direction === 'asc'
      ? ['zero1', 'zero2', 'first', 'second', 'third']
      : ['first', 'second', 'third', 'zero1', 'zero2']);
  });

  it('does not mutate a frozen input array or frozen objects, preserving object identity', () => {
    const smaller = Object.freeze({ id: 'smaller', amount: '1', display: 'unchanged' });
    const larger = Object.freeze({ id: 'larger', amount: '2', display: 'unchanged' });
    const rows = Object.freeze([larger, smaller]);
    const result = sorted(rows, 'asc');
    expect(result).not.toBe(rows);
    expect(result[0]).toBe(smaller);
    expect(result[1]).toBe(larger);
    expect(rows).toEqual([larger, smaller]);
    expect(larger).toEqual({ id: 'larger', amount: '2', display: 'unchanged' });
  });

  it('returns an original-order copy without reading values when no sort is active', () => {
    const rows = Object.freeze([{ id: 'b', amount: '2' }, { id: 'a', amount: '1' }]);
    const result = sortR1TableRows(rows, undefined, () => { throw new Error('must not read'); });
    expect(result).toEqual(rows);
    expect(result).not.toBe(rows);
    expect(result[0]).toBe(rows[0]);
    expect(sortR1TableRows([], undefined, readValue)).toEqual([]);
  });

  it('reads the selected raw field only once per row', () => {
    const calls: string[] = [];
    const rows = [{ id: 'b', amount: '2' }, { id: 'a', amount: '1' }];
    sortR1TableRows(rows, { field: 'amount', direction: 'asc' }, (row, field) => {
      calls.push(row.id + ':' + field);
      return row.amount;
    });
    expect(calls).toEqual(['b:amount', 'a:amount']);
  });

  it('supports ES5 compilation without BigInt literals or exponentiation', () => {
    const source = readFileSync(new URL('../client/src/lib/ledger37-r1-table-sort.ts', import.meta.url), 'utf8');
    const result = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.CommonJS },
      reportDiagnostics: true,
    });
    expect(result.diagnostics?.filter(row => row.category === ts.DiagnosticCategory.Error)).toEqual([]);
    const tree = ts.createSourceFile('sort.ts', source, ts.ScriptTarget.Latest, true);
    function checkSyntax(node: ts.Node) {
      expect(node.kind).not.toBe(ts.SyntaxKind.BigIntLiteral);
      expect(node.kind).not.toBe(ts.SyntaxKind.AsteriskAsteriskToken);
      ts.forEachChild(node, checkSyntax);
    }
    checkSyntax(tree);
  });
});

describe('ledger37 R1 text table sorting', () => {
  it.each(['asc', 'desc'] as const)('uses zh-CN natural order for Chinese names and tickers in %s', direction => {
    const rows: Row[] = [
      { id: 'ticker10', name: 'AAPL10' },
      { id: 'cn2', name: '腾讯' },
      { id: 'ticker2', name: 'AAPL2' },
      { id: 'cn1', name: '阿里巴巴' },
      { id: 'ticker1', name: 'AAPL' },
    ];
    const factor = direction === 'asc' ? 1 : -1;
    const expected = rows.slice().sort((a, b) =>
      a.name!.localeCompare(b.name!, 'zh-CN', { numeric: true }) * factor);
    const result = sortR1TableRows(rows, { field: 'name', direction }, readValue, ['name']);
    expect(ids(result)).toEqual(ids(expected));
    const tickerIds = ids(result).filter(id => id.indexOf('ticker') === 0);
    expect(tickerIds).toEqual(direction === 'asc'
      ? ['ticker1', 'ticker2', 'ticker10'] : ['ticker10', 'ticker2', 'ticker1']);
    const chineseIds = ids(result).filter(id => id.indexOf('cn') === 0);
    expect(chineseIds).toEqual(direction === 'asc' ? ['cn1', 'cn2'] : ['cn2', 'cn1']);
  });

  it.each(['asc', 'desc'] as const)('keeps blank text last and equal text stable in %s', direction => {
    const rows: Row[] = [
      { id: 'blank', name: '' },
      { id: 'same1', name: '腾讯' },
      { id: 'spaces', name: '   ' },
      { id: 'same2', name: '腾讯' },
      { id: 'null', name: null },
      { id: 'missing' },
    ];
    expect(ids(sortR1TableRows(rows, { field: 'name', direction }, readValue, ['name'])))
      .toEqual(['same1', 'same2', 'blank', 'spaces', 'null', 'missing']);
  });
});

describe('ledger37 R1 double-click sort transitions', () => {
  it('starts numeric columns descending and text columns ascending', () => {
    expect(nextR1TableSort(undefined, 'amount')).toEqual({ field: 'amount', direction: 'desc' });
    expect(nextR1TableSort(undefined, 'name', true)).toEqual({ field: 'name', direction: 'asc' });
  });

  it('toggles the same column on every double-click without mutating previous state', () => {
    const previous: R1TableSort = Object.freeze({ field: 'amount', direction: 'desc' });
    const second = nextR1TableSort(previous, 'amount');
    expect(second).toEqual({ field: 'amount', direction: 'asc' });
    expect(nextR1TableSort(second, 'amount')).toEqual(previous);
    expect(previous.direction).toBe('desc');
    expect(second).not.toBe(previous);
    expect(nextR1TableSort({ field: 'name', direction: 'asc' }, 'name', true))
      .toEqual({ field: 'name', direction: 'desc' });
  });

  it('resets each new column to its numeric/text default instead of carrying the old direction', () => {
    expect(nextR1TableSort({ field: 'shares', direction: 'asc' }, 'amount'))
      .toEqual({ field: 'amount', direction: 'desc' });
    expect(nextR1TableSort({ field: 'amount', direction: 'desc' }, 'name', true))
      .toEqual({ field: 'name', direction: 'asc' });
    expect(nextR1TableSort({ field: 'name', direction: 'desc' }, 'ticker', true))
      .toEqual({ field: 'ticker', direction: 'asc' });
  });
});
