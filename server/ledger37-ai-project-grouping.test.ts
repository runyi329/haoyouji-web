import { describe, expect, it } from 'vitest';
import { groupAiProjectRows } from '../client/src/lib/ledger37-ai-project-grouping';
import type { Ledger37AiProjectStatsRow } from '../shared/ledger37-ai-project-stats';
import {
  aiProjectInitialValueCny,
  sumAiProjectInitialValuesCny,
  type AiProjectCnyRates,
} from '../shared/ledger37-ai-project-cny';

// Offline fixtures only. Never mounted in a preview, application, API or database.
function asset(patch: Partial<Ledger37AiProjectStatsRow> = {}): Ledger37AiProjectStatsRow {
  return {
    lotId: 1, categoryId: 301, projectName: '离线测试项目', symbol: '600519.SH',
    stockName: '离线资产名称', displaySymbol: '600519.SH', currency: 'CNY', quantityUnit: '股',
    openedDate: '2026-11-20', note: null, initialQuantity: '10', buyPrice: '20',
    remainingQuantity: '10', initialMarketValue: '200', status: 'active', notice: null,
    ...patch,
  };
}
const rates: AiProjectCnyRates = {
  USD: { currency: 'USD', rate: '7.12345678', source: 'offline-fixture', asOf: '2026-11-28T00:00:00Z' },
  USDT: { currency: 'USDT', rate: '7.01', source: 'offline-fixture', asOf: '2026-11-28T00:00:00Z' },
};
const markets = [
  { symbol: '600519.SH', currency: 'CNY', quantityUnit: '股', displaySymbol: '600519.SH' },
  { symbol: 'AAPL', currency: 'USD', quantityUnit: '股', displaySymbol: 'AAPL' },
  { symbol: 'CRYPTO:BTC-USDT', currency: 'USDT', quantityUnit: '币', displaySymbol: 'BTC/USDT' },
] as const;
const ids = (rows: readonly Ledger37AiProjectStatsRow[]) => rows.map(row => row.lotId);
// Independent fixed-point oracle: no Number conversion, rounding or production grouping helper.
function exactSum(values: readonly (string | null)[], digits: number): string | null {
  if (values.some(value => value === null)) return null;
  const scale = 10n ** BigInt(digits);
  const total = values.reduce((sum, value) => {
    const [whole, fraction = ''] = value!.split('.');
    if (fraction.length > digits) throw new Error('oracle precision overflow');
    return sum + BigInt(whole) * scale + BigInt(fraction.padEnd(digits, '0'));
  }, 0n);
  const fraction = String(total % scale).padStart(digits, '0').replace(/0+$/, '');
  return `${total / scale}${fraction ? `.${fraction}` : ''}`;
}

 describe('AI项目 grouping：canonical 身份、scope与证据', () => {
  it.each(markets)('$symbol：跨 category 同票聚合，原始证据全部保留', market => {
    const older = asset({ ...market, lotId: 1, categoryId: 301, initialQuantity: '1', buyPrice: '10', remainingQuantity: '0.5', initialMarketValue: '10' });
    const latest = asset({ ...market, lotId: 2, categoryId: 999, projectName: '另一个项目', stockName: '更名不影响身份', openedDate: '2026-11-21', initialQuantity: '3', buyPrice: '30', remainingQuantity: '2', initialMarketValue: '90' });
    const groups = groupAiProjectRows([older, latest], rates, 'active', 'merged');
    expect(groups).toHaveLength(1);
    expect(groups[0].row).toEqual(latest);
    expect(groups[0].lots).toEqual([latest, older]);
    expect(groups[0]).toMatchObject({ initialQuantity: '4', remainingQuantity: '2.5', buyPrice: '25', initialMarketValue: '100' });
    expect(groups[0].buyPrice).not.toBe('20'); // weighted, not simple mean of 10 and 30
    expect(groups[0].initialValueCny).toBe(exactSum([aiProjectInitialValueCny(older, rates), aiProjectInitialValueCny(latest, rates)], 24));
    expect(groups[0].key).toEqual(expect.any(String));
    expect(groups[0].key.length).toBeGreaterThan(0);
  });

  it.each([
    ['600519.SH', '600519.SZ', 'CNY', '股'],
    ['BRK.A', 'BRK.B', 'USD', '股'],
    ['BTC', 'CRYPTO:BTC-USDT', 'USD', '股'],
    ['CRYPTO:BTC-USDT', 'CRYPTO:WBTC-USDT', 'USDT', '币'],
  ] as const)('相同名称/显示代码不能把完整 %s 与 %s 合并', (first, second, currency, quantityUnit) => {
    const rows = [asset({ symbol: first, currency, quantityUnit, displaySymbol: '同一显示简称' }), asset({ symbol: second, currency, quantityUnit, displaySymbol: '同一显示简称', lotId: 2 })];
    const groups = groupAiProjectRows(rows, rates, 'active', 'merged');
    expect(groups).toHaveLength(2);
    expect(groups.every(group => group.lots.length === 1)).toBe(true);
    expect(new Set(groups.map(group => group.key)).size).toBe(2);
  });

  it('按解析后的完整 canonical symbol 合并，不改变原始 row.symbol', () => {
    const first = asset({ symbol: ' aapl ', currency: 'USD' });
    const second = asset({ symbol: 'AAPL', currency: 'USD', lotId: 2 });
    const groups = groupAiProjectRows([first, second], rates, 'active', 'merged');
    expect(groups).toHaveLength(1);
    expect(ids(groups[0].lots)).toEqual([2, 1]);
    expect(first.symbol).toBe(' aapl ');
  });

  it.each([
    { symbol: '' }, { symbol: '???' }, { symbol: 'BTC/USDT' },
    { symbol: 'CRYPTO:BTC-USD' }, { currency: null }, { quantityUnit: null },
    { currency: 'USD' as const }, { quantityUnit: '币' as const },
    { symbol: 'CRYPTO:BTC-USDT', currency: 'USDT' as const, quantityUnit: '股' as const },
    { symbol: 'AAPL', currency: 'USDT' as const, quantityUnit: '股' as const },
  ])('未知身份或币种/数量单位不匹配 %j，即使两笔相同也不得合并', patch => {
    const rows = [asset(patch), asset({ ...patch, lotId: 2 })];
    const groups = groupAiProjectRows(rows, rates, 'active', 'merged');
    expect(groups).toHaveLength(2);
    expect(groups.every(group => group.lots.length === 1)).toBe(true);
    expect(new Set(groups.map(group => group.key)).size).toBe(2);
  });

  it.each(['active', 'closed'] as const)('%s scope只包含对应状态和每一笔pending', scope => {
    const rows = [
      asset({ lotId: 1 }),
      asset({ lotId: 2, status: 'closed', remainingQuantity: '0' }),
      asset({ lotId: 3, status: 'pending', initialMarketValue: null, notice: '待核验' }),
      asset({ lotId: 4, status: 'pending', initialMarketValue: null, notice: '另一笔待核验' }),
    ];
    for (const mode of ['merged', 'split'] as const) {
      const groups = groupAiProjectRows(rows, rates, scope, mode);
      expect(groups).toHaveLength(3);
      expect(ids(groups.flatMap(group => group.lots)).sort()).toEqual(scope === 'active' ? [1, 3, 4] : [2, 3, 4]);
      const pending = groups.filter(group => group.row.status === 'pending');
      expect(pending).toHaveLength(2);
      expect(pending.every(group => group.lots.length === 1 && group.initialValueCny === null)).toBe(true);
      expect(pending.map(group => group.row.notice).sort()).toEqual(['另一笔待核验', '待核验'].sort());
    }
  });

  it('closed remaining=0仍使用原始quantity与初始额，不按剩余数量归零', () => {
    const rows = [
      asset({ lotId: 1, status: 'closed', remainingQuantity: '0', initialQuantity: '1', buyPrice: '10', initialMarketValue: '10' }),
      asset({ lotId: 2, status: 'closed', remainingQuantity: '0', initialQuantity: '3', buyPrice: '30', initialMarketValue: '90' }),
      asset({ lotId: 3, initialQuantity: '999', initialMarketValue: '99999' }),
    ];
    const groups = groupAiProjectRows(rows, rates, 'closed', 'merged');
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ initialQuantity: '4', remainingQuantity: '0', buyPrice: '25', initialMarketValue: '100', initialValueCny: '100' });
    expect(ids(groups[0].lots)).toEqual([2, 1]);
  });

  it.each(['active', 'closed'] as const)('空输入 %s scope在两种模式都是空数组', scope => {
    expect(groupAiProjectRows([], rates, scope, 'merged')).toEqual([]);
    expect(groupAiProjectRows([], rates, scope, 'split')).toEqual([]);
  });
});

describe('AI项目 grouping：排序、split与输入不可变', () => {
  it('openedDate降序，日期相同时lotId降序；group代表row与lots首笔一致', () => {
    const rows = [
      asset({ lotId: 99, openedDate: '2026-11-19', symbol: 'AAPL', currency: 'USD' }),
      asset({ lotId: 1, openedDate: '2026-11-22' }),
      asset({ lotId: 5, openedDate: '2026-11-22', symbol: 'AAPL', currency: 'USD' }),
      asset({ lotId: 3, openedDate: '2026-11-22' }),
      asset({ lotId: 100, openedDate: null, symbol: 'MSFT', currency: 'USD' }),
    ];
    expect(groupAiProjectRows(rows, rates, 'active', 'split').map(group => group.row.lotId)).toEqual([5, 3, 1, 99, 100]);
    const merged = groupAiProjectRows(rows, rates, 'active', 'merged');
    expect(merged.map(group => group.row.lotId)).toEqual([5, 3, 100]);
    expect(ids(merged[0].lots)).toEqual([5, 99]);
    expect(ids(merged[1].lots)).toEqual([3, 1]);
    expect(merged.every(group => group.row === group.lots[0])).toBe(true);
  });

  it.each(markets)('split $symbol逐笔保留原始量价与amount字符串，不重新计算', market => {
    const first = asset({ ...market, lotId: 1, initialQuantity: '0001.00000000', remainingQuantity: '0.50000000', buyPrice: '10.00000000', initialMarketValue: '10.0000000000000000' });
    const second = asset({ ...market, lotId: 2, initialQuantity: null, remainingQuantity: null, buyPrice: null, initialMarketValue: null });
    const groups = groupAiProjectRows([first, second], rates, 'active', 'split');
    expect(groups).toHaveLength(2);
    for (const group of groups) {
      const row = group.row;
      expect(group.lots).toEqual([row]);
      expect(group).toMatchObject({ initialQuantity: row.initialQuantity, remainingQuantity: row.remainingQuantity, buyPrice: row.buyPrice, initialMarketValue: row.initialMarketValue });
      expect(group.initialValueCny).toBe(aiProjectInitialValueCny(row, rates));
    }
  });

  it('冻结数组/每个row/汇率仍可运行，不改输入；重复调用、输入置换结果一致', () => {
    const first = Object.freeze(asset({ lotId: 1, note: '原始证据1' }));
    const second = Object.freeze(asset({ lotId: 2, note: '原始证据2', categoryId: 999 }));
    const third = Object.freeze(asset({ lotId: 3, symbol: 'AAPL', currency: 'USD' }));
    const rows = Object.freeze([first, third, second]);
    const frozenRates = Object.freeze({ USD: Object.freeze({ ...rates.USD! }), USDT: Object.freeze({ ...rates.USDT! }) });
    const before = JSON.stringify({ rows, rates: frozenRates });
    for (const mode of ['merged', 'split'] as const) {
      const groups = groupAiProjectRows(rows, frozenRates, 'active', mode);
      expect(groupAiProjectRows(rows, frozenRates, 'active', mode)).toEqual(groups);
      expect(groupAiProjectRows(Object.freeze([second, first, third]), frozenRates, 'active', mode)).toEqual(groups);
      expect(groups.flatMap(group => group.lots)).toHaveLength(3);
      expect(new Set(groups.map(group => group.key)).size).toBe(groups.length);
      expect(JSON.stringify({ rows, rates: frozenRates })).toBe(before);
    }
  });
});

describe('AI项目 grouping：未知字段和独立FX', () => {
  it.each(['initialQuantity', 'remainingQuantity', 'buyPrice', 'initialMarketValue'] as const)('任一笔缺%s，该聚合字段必须null，不能把部分已知冒充完整', field => {
    const rows = [asset(), asset({ lotId: 2, [field]: null })];
    const groups = groupAiProjectRows(rows, rates, 'active', 'merged');
    expect(groups).toHaveLength(1);
    expect(groups[0][field]).toBeNull();
    if (field === 'initialQuantity' || field === 'initialMarketValue') expect(groups[0].buyPrice).toBeNull();
    if (field === 'initialMarketValue') expect(groups[0].initialValueCny).toBeNull();
    if (field !== 'initialMarketValue') expect(groups[0].initialMarketValue).toBe('400');
    if (field !== 'remainingQuantity') expect(groups[0].remainingQuantity).toBe('20');
  });

  it('全部未知金额不伪装为0，也不从quantity×price补造已核验初始额', () => {
    const rows = [asset({ initialMarketValue: null }), asset({ lotId: 2, initialMarketValue: null })];
    const [group] = groupAiProjectRows(rows, rates, 'active', 'merged');
    expect(group.initialMarketValue).toBeNull();
    expect(group.initialValueCny).toBeNull();
    expect(group.buyPrice).toBeNull();
    expect(group.initialQuantity).toBe('20');
  });

  it.each(['USD', 'USDT'] as const)('缺%s FX只影响该币种，不用另一币种FX替代或假0', missing => {
    const onlyOther: AiProjectCnyRates = missing === 'USD' ? { USDT: rates.USDT } : { USD: rates.USD };
    const rows = markets.flatMap((market, index) => [asset({ ...market, lotId: index * 2 + 1 }), asset({ ...market, lotId: index * 2 + 2 })]);
    const groups = groupAiProjectRows(rows, onlyOther, 'active', 'merged');
    expect(groups).toHaveLength(3);
    for (const group of groups) {
      expect(group.initialMarketValue).toBe('400');
      expect(group.buyPrice).toBe('20');
      if (group.row.currency === missing) expect(group.initialValueCny).toBeNull();
      else expect(group.initialValueCny).toBe(exactSum(group.lots.map(row => aiProjectInitialValueCny(row, onlyOther)), 24));
    }
  });

  it('无任何FX时CNY仍独立有效，USD和USDT都保持未知', () => {
    const groups = groupAiProjectRows(markets.map((market, index) => asset({ ...market, lotId: index + 1 })), {}, 'active', 'merged');
    expect(groups.find(group => group.row.currency === 'CNY')!.initialValueCny).toBe('200');
    expect(groups.filter(group => group.row.currency !== 'CNY').every(group => group.initialValueCny === null)).toBe(true);
  });
});

describe('AI项目 grouping：精确金额、weighted均价与舍入', () => {
  it('超过Number安全整数的数量/remaining和16位金额相加正确进位', () => {
    const rows = [
      asset({ symbol: 'AAPL', currency: 'USD', initialQuantity: '9007199254740993.99999999', remainingQuantity: '9007199254740993.99999999', buyPrice: '1', initialMarketValue: '9007199254740993.9999999999999999' }),
      asset({ symbol: 'AAPL', currency: 'USD', lotId: 2, initialQuantity: '0.00000001', remainingQuantity: '0.00000001', buyPrice: '0.00000001', initialMarketValue: '0.0000000000000001' }),
    ];
    const [group] = groupAiProjectRows(rows, rates, 'active', 'merged');
    expect(group).toMatchObject({ initialQuantity: '9007199254740994', remainingQuantity: '9007199254740994', buyPrice: '1', initialMarketValue: '9007199254740994', initialValueCny: '64162394599995680.85323932' });
  });

  it('极长金额sum全位进位，不截断/科学计数/Infinity', () => {
    const rows = [
      asset({ symbol: 'AAPL', currency: 'USD', initialMarketValue: '9999999999999999999999999999999999.9999999999999999' }),
      asset({ symbol: 'AAPL', currency: 'USD', lotId: 2, initialMarketValue: '0.0000000000000001' }),
    ];
    const [group] = groupAiProjectRows(rows, rates, 'active', 'merged');
    expect(group.initialMarketValue).toBe('10000000000000000000000000000000000');
    expect(group.initialValueCny).toBe('71234567800000000000000000000000000');
    expect(group.buyPrice).toBe('500000000000000000000000000000000');
  });

  it('tiny原币16位×FX8位保留24位CNY，并先逐笔精确转换后求和', () => {
    const tinyRates: AiProjectCnyRates = { USDT: { ...rates.USDT!, rate: '0.00000001' } };
    const rows = [1, 2].map(lotId => asset({ symbol: 'CRYPTO:BTC-USDT', currency: 'USDT', quantityUnit: '币', lotId, initialQuantity: '0.00000001', remainingQuantity: '0.00000001', buyPrice: '0.00000001', initialMarketValue: '0.0000000000000001' }));
    const [group] = groupAiProjectRows(rows, tinyRates, 'active', 'merged');
    expect(group).toMatchObject({ initialQuantity: '0.00000002', remainingQuantity: '0.00000002', buyPrice: '0.00000001', initialMarketValue: '0.0000000000000002', initialValueCny: '0.000000000000000000000002' });
    expect(exactSum(groupAiProjectRows(rows, tinyRates, 'active', 'split').map(item => item.initialValueCny), 24)).toBe(group.initialValueCny);
  });

  it.each([
    ['3', '4', '1.33333333'],
    ['2', '0.00000003', '0.00000002'],
    ['2', '0.00000001', '0.00000001'],
    ['2', '1.99999999', '1'],
    ['3', '299.99999999', '100'],
  ])('原币合计%s quantity=%s均价8位half-up结果%s', (quantity, amount, expected) => {
    const rows = [asset({ initialQuantity: quantity, initialMarketValue: amount, buyPrice: '77' }), asset({ lotId: 2, initialQuantity: '0', initialMarketValue: '0', buyPrice: '88' })];
    const [group] = groupAiProjectRows(rows, rates, 'active', 'merged');
    expect(group.buyPrice).toBe(expected);
    expect(group.initialMarketValue).toBe(amount);
    expect(group.initialValueCny).toBe(amount);
  });

  it('不得用舍入后均价重算原市值，分母使用initial而非remaining', () => {
    const rows = [
      asset({ initialQuantity: '1', remainingQuantity: '0.1', buyPrice: '1', initialMarketValue: '1' }),
      asset({ lotId: 2, initialQuantity: '2', remainingQuantity: '0.2', buyPrice: '1.5', initialMarketValue: '3' }),
    ];
    const [group] = groupAiProjectRows(rows, rates, 'active', 'merged');
    expect(group).toMatchObject({ initialQuantity: '3', remainingQuantity: '0.3', buyPrice: '1.33333333', initialMarketValue: '4', initialValueCny: '4' });
    expect(group.initialMarketValue).not.toBe('3.99999999');
  });

  it('单笔merged保留真实原始买入价，不用amount÷quantity覆盖', () => {
    const row = asset({ buyPrice: '1.23000000', initialQuantity: '3', initialMarketValue: '4' });
    for (const mode of ['merged', 'split'] as const) {
      const [group] = groupAiProjectRows([row], rates, 'active', mode);
      expect(group.buyPrice).toBe('1.23000000');
      expect(group.row).toEqual(row);
      expect(group.initialMarketValue).toBe('4');
    }
  });

  it('0分母均价null但已核验0金额不丢失；正quantity零金额均价0', () => {
    const zeroRows = [1, 2].map(lotId => asset({ lotId, initialQuantity: '0', remainingQuantity: '0', initialMarketValue: '0', buyPrice: '0' }));
    const [zero] = groupAiProjectRows(zeroRows, rates, 'active', 'merged');
    expect(zero).toMatchObject({ initialQuantity: '0', remainingQuantity: '0', buyPrice: null, initialMarketValue: '0', initialValueCny: '0' });
    const [positive] = groupAiProjectRows(zeroRows.map(row => ({ ...row, initialQuantity: '1' })), rates, 'active', 'merged');
    expect(positive.buyPrice).toBe('0');
    expect(positive.initialMarketValue).toBe('0');
  });

  it.each(['active', 'closed'] as const)('切换merged/split不改变%s scope各原币与逐笔CNY合计', scope => {
    const rows = markets.flatMap((market, index) => [
      asset({ ...market, lotId: index * 10 + 1, status: scope, initialQuantity: '0.00000001', remainingQuantity: scope === 'closed' ? '0' : '0.00000001', buyPrice: '0.00000001', initialMarketValue: '0.0000000000000001' }),
      asset({ ...market, lotId: index * 10 + 2, status: scope, initialQuantity: '7', remainingQuantity: scope === 'closed' ? '0' : '3', buyPrice: '1.23456789', initialMarketValue: '8.64197523', categoryId: 999 }),
      asset({ ...market, lotId: index * 10 + 3, status: scope === 'active' ? 'closed' : 'active', initialMarketValue: '9999999999' }),
    ]);
    const selected = rows.filter(row => row.status === scope);
    const merged = groupAiProjectRows(rows, rates, scope, 'merged');
    const split = groupAiProjectRows(rows, rates, scope, 'split');
    expect(merged).toHaveLength(3);
    expect(split).toHaveLength(6);
    for (const market of markets) {
      const expected = exactSum(selected.filter(row => row.currency === market.currency).map(row => row.initialMarketValue), 16);
      expect(exactSum(merged.filter(group => group.row.currency === market.currency).map(group => group.initialMarketValue), 16)).toBe(expected);
      expect(exactSum(split.filter(group => group.row.currency === market.currency).map(group => group.initialMarketValue), 16)).toBe(expected);
    }
    const expectedCny = exactSum(selected.map(row => aiProjectInitialValueCny(row, rates)), 24);
    expect(exactSum(merged.map(group => group.initialValueCny), 24)).toBe(expectedCny);
    expect(exactSum(split.map(group => group.initialValueCny), 24)).toBe(expectedCny);
    expect(sumAiProjectInitialValuesCny(rows, rates, scope).total).toBe(expectedCny);
    expect(ids(merged.flatMap(group => group.lots)).sort((a, b) => a - b)).toEqual(ids(selected).sort((a, b) => a - b));
  });
});
