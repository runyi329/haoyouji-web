import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load, type CheerioAPI } from 'cheerio';
import Ledger37AiProjects from '../client/src/components/Ledger37AiProjects';
import { aiProjectValueBarMax, aiProjectValueBarPercent } from '../client/src/lib/ledger37-ai-project-display';
import type { AiProjectCnyRates } from '../shared/ledger37-ai-project-cny';
import type { Ledger37AiProjectStatsResult, Ledger37AiProjectStatsRow } from '../shared/ledger37-ai-project-stats';

// This scope controller belongs only to this file; do not import another test's mocks.
const barScope = vi.hoisted(() => ({ value: undefined as 'active' | 'closed' | undefined }));
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState<T>(initial: T | (() => T)) {
      const [value, setValue] = actual.useState(initial);
      return [((initial === 'active' || initial === 'closed') && barScope.value !== undefined)
        ? barScope.value : (initial === 'merged' || initial === 'split') ? 'split' : value, setValue];
    },
  };
});

// Offline test fixtures only: no preview fixture, router, business server, DB or I/O imports.
const RATES: AiProjectCnyRates = {
  USD: { currency: 'USD', rate: '2', source: 'offline USD/CNY evidence', asOf: '2026-11-28T05:00:00.000Z' },
  USDT: { currency: 'USDT', rate: '4', source: 'offline USDT/CNY evidence', asOf: '2026-11-28T05:00:00.000Z' },
};
function lot(lotId: number, amount: string | null, patch: Partial<Ledger37AiProjectStatsRow> = {}): Ledger37AiProjectStatsRow {
  return {
    lotId, categoryId: 301, projectName: '离线横条专项项目', symbol: '600519.SH',
    stockName: '离线横条资产', displaySymbol: '600519.SH', currency: 'CNY', quantityUnit: '股',
    openedDate: '2026-11-20', note: null, initialQuantity: '1', buyPrice: amount,
    remainingQuantity: '1', initialMarketValue: amount, status: 'active', notice: null,
    ...patch,
  };
}
function usd(lotId: number, amount: string | null, patch: Partial<Ledger37AiProjectStatsRow> = {}) {
  return lot(lotId, amount, { symbol: 'AAPL', displaySymbol: 'AAPL', currency: 'USD', ...patch });
}
function usdt(lotId: number, amount: string | null, patch: Partial<Ledger37AiProjectStatsRow> = {}) {
  return lot(lotId, amount, { symbol: 'CRYPTO:BTC-USDT', displaySymbol: 'BTC/USDT', currency: 'USDT', quantityUnit: '币', ...patch });
}
type RenderProps = { rates?: AiProjectCnyRates; isPending?: boolean; errorMessage?: string; fxIsFetching?: boolean };
function render(rows: Ledger37AiProjectStatsRow[], props: RenderProps = {}) {
  const data: Ledger37AiProjectStatsResult = { ledgerId: 37, checkedAt: '2026-11-28T05:00:00.000Z', rows };
  const markup = renderToStaticMarkup(createElement(Ledger37AiProjects, {
    data, isPending: false, onRetry: vi.fn(), rates: RATES, ...props,
  }));
  return { markup, $: load(markup) };
}
function initialCell($: CheerioAPI, id: number) {
  return $(`details[data-ai-lot-id="${id}"] > summary [data-ai-initial-cny]`);
}
function expectBar($: CheerioAPI, id: number, percent: number) {
  const cell = initialCell($, id);
  const meter = cell.find('[data-ai-value-bar]');
  expect(cell).toHaveLength(1);
  expect(meter).toHaveLength(1);
  expect(meter.attr('role')).toBe('meter');
  expect(meter.attr('aria-label')).toContain('初始市值比较条');
  expect(meter.attr('aria-valuenow')).toBe(String(percent));
  const fill = meter.find('[data-ai-value-bar-fill]');
  expect(fill).toHaveLength(1);
  for (const name of ['absolute', 'right-0', 'inset-y-0']) expect(fill.hasClass(name), name).toBe(true);
  expect(fill.hasClass('left-0')).toBe(false);
  expect(fill.attr('style')?.split(';').filter(Boolean)).toContain(`width:${percent}%`);
}
function expectNoBar($: CheerioAPI, id: number) {
  expect(initialCell($, id)).toHaveLength(1);
  expect(initialCell($, id).find('[data-ai-value-bar], [data-ai-value-bar-fill], [role="meter"]')).toHaveLength(0);
}
function amountText($: CheerioAPI, id: number) {
  return initialCell($, id).children('div').first().text();
}
function totalText($: CheerioAPI) {
  return $('[data-testid="ai-project-totals"]').children('div').text().replace(/\s+/g, ' ').trim();
}

beforeEach(() => {
  barScope.value = undefined;
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('network forbidden in offline value bar validation'); }));
});
afterEach(() => {
  barScope.value = undefined;
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

const INVALID = [
  '', ' ', ' 1', '1 ', '-1', '-0', '+1', '.5', '1.', '1e3', '1E-3',
  'Infinity', '-Infinity', '∞', 'NaN', '1,000', '0x10', '1_000', '１２',
  '1\n', '1\t', '0.0000000000000000000000001', '1.0000000000000000000000000',
];

describe('初始人民币市值横条：严格十进制最大值', () => {
  it.each<{ label: string; values: (string | null)[]; expected: string | null }>([
    { label: '空数组', values: [], expected: null },
    { label: '全部未知', values: [null, null], expected: null },
    { label: '只有非法值', values: INVALID, expected: null },
    { label: '最大、半值、四分之一与零', values: ['200', '400', '0', '100'], expected: '400' },
    { label: '零合法且保留原文', values: [null, '000.00', '0'], expected: '000.00' },
    { label: '忽略无效与未知', values: [null, '-999', '1e9', '9.25', 'Infinity', '8'], expected: '9.25' },
    { label: '不同小数scale', values: ['0.99', '0.1', '0.901'], expected: '0.99' },
    { label: '相同值保留首个原始字符串', values: ['0002.5000', '2.5', '02.500'], expected: '0002.5000' },
    { label: '同scale比较', values: ['12.1000', '12.0999', '12.1001'], expected: '12.1001' },
    { label: '超安全整数', values: ['9007199254740992', '9007199254740993'], expected: '9007199254740993' },
    { label: '第24位精度边界', values: ['1.000000000000000000000001', '1.000000000000000000000002'], expected: '1.000000000000000000000002' },
    { label: '最小合法正数', values: ['0', '0.000000000000000000000001'], expected: '0.000000000000000000000001' },
    { label: '整数不经过浮点溢出', values: ['9'.repeat(399), '1' + '0'.repeat(400)], expected: '1' + '0'.repeat(400) },
  ])('$label', ({ values, expected }) => {
    const input = Object.freeze([...values]);
    expect(aiProjectValueBarMax(input)).toBe(expected);
    expect(input).toEqual(values);
  });

  it.each(INVALID)('不接受非法金额 %j，也不改变其他合法最大值', raw => {
    expect(aiProjectValueBarMax([raw])).toBeNull();
    expect(aiProjectValueBarMax([raw, null, '0.00'])).toBe('0.00');
    expect(aiProjectValueBarPercent(raw, '10')).toBeNull();
    expect(aiProjectValueBarPercent('1', raw)).toBeNull();
  });
});

describe('初始人民币市值横条：BigInt百分比向下截两位', () => {
  it.each<[string | null, string | null, number | null]>([
    ['400', '400', 100], ['200', '400', 50], ['100', '400', 25], ['0', '400', 0],
    ['000.00', '0.000', 0], ['0', '0', 0], ['1', '0', null],
    [null, '400', null], ['400', null, null], [null, null, null], ['0', null, null],
    ['401', '400', 100], ['999999999999999999999999', '0.0001', 100],
    ['0002.5000', '2.5', 100], ['1.2500', '0002.500000', 50],
    ['1', '3', 33.33], ['2', '3', 66.66],
    ['0.3333', '1', 33.33],
    ['0.333299999999999999999999', '1', 33.32],
    ['0.333300000000000000000001', '1', 33.33],
    ['0.999999999999999999999999', '1', 99.99],
    ['0.000000000000000000000001', '1', 0],
    ['0.000000000000000000000001', '0.000000000000000000000002', 50],
    ['9007199254740992', '9007199254740993', 99.99],
    ['9007199254740993', '18014398509481986', 50],
    ['1' + '0'.repeat(400), '2' + '0'.repeat(400), 50],
  ])('%j / %j → %j', (value, maximum, expected) => {
    const percent = aiProjectValueBarPercent(value, maximum);
    expect(percent).toBe(expected);
    if (percent !== null) {
      expect(Number.isFinite(percent)).toBe(true);
      expect(percent).toBeGreaterThanOrEqual(0);
      expect(percent).toBeLessThanOrEqual(100);
    }
  });
});

describe('实际 React SSR：当前可见列表归一化，从右向左伸展（非浏览器点击测试）', () => {
  it.each(['active', 'closed'] as const)('%s内最大/半值/四分之一/零各有独立meter，分母不是总额', scope => {
    barScope.value = scope;
    const other = scope === 'active' ? 'closed' : 'active';
    const { $ } = render([
      lot(1, '400', { status: scope }), lot(2, '200', { status: scope }),
      lot(3, '100', { status: scope }), lot(4, '0', { status: scope }),
      lot(90, '40000', { status: other }),
    ]);
    for (const [id, percent] of [[1, 100], [2, 50], [3, 25], [4, 0]]) expectBar($, id, percent);
    expect($('details[data-ai-lot-id="90"]')).toHaveLength(0);
    expect($('[data-ai-value-bar]')).toHaveLength(4);
    expect($('[data-testid="ai-project-totals"] [data-ai-value-bar]')).toHaveLength(0);
    expect(totalText($)).toBe('合计700.00 元');
  });

  it('active与closed各自采用本分支最大值，切scope后不沿用另一列表最大值', () => {
    const rows = [lot(1, '400'), lot(2, '200'), lot(3, '80', { status: 'closed' }), lot(4, '20', { status: 'closed' })];
    const active = render(rows);
    expectBar(active.$, 1, 100);
    expectBar(active.$, 2, 50);
    expect(totalText(active.$)).toBe('合计600.00 元');
    barScope.value = 'closed';
    const closed = render(rows);
    expectBar(closed.$, 3, 100);
    expectBar(closed.$, 4, 25);
    expect(totalText(closed.$)).toBe('合计100.00 元');
    expect(closed.$('details').toArray().map(node => closed.$(node).attr('data-ai-lot-id')).sort()).toEqual(['3', '4']);
  });

  it.each(['active', 'closed'] as const)('%s跨币种各按自身FX转人民币，原币同额不意味着同宽', scope => {
    barScope.value = scope;
    const { $ } = render([lot(1, '400', { status: scope }), usd(2, '100', { status: scope }), usdt(3, '100', { status: scope })]);
    expectBar($, 1, 100);
    expectBar($, 2, 50);
    expectBar($, 3, 100);
    expect(amountText($, 1)).toBe('400.00');
    expect(amountText($, 2)).toBe('200.00');
    expect(amountText($, 3)).toBe('400.00');
    expect(totalText($)).toBe('合计1,000.00 元');
    const usdCells = $('details[data-ai-lot-id="2"] > summary').children('div');
    expect(usdCells.eq(1).text()).toBe('100USD');
    expect(usdCells.eq(2).text()).toBe('1股');
    expect($('details[data-ai-lot-id="2"]').children('div').text()).toContain('原币初始市值 100.00 USD · 汇率 2');
    expect($('details[data-ai-lot-id="3"]').children('div').text()).toContain('原币初始市值 100.00 USDT · 汇率 4');
  });

  it.each(['USD', 'USDT'] as const)('%s缺FX隐藏该横条，不默认零或借用另一币种FX', missing => {
    const rates: AiProjectCnyRates = missing === 'USD' ? { USDT: RATES.USDT } : { USD: RATES.USD };
    const { $ } = render([lot(1, '400'), usd(2, '100'), usdt(3, '100')], { rates });
    expectBar($, 1, 100);
    expectNoBar($, missing === 'USD' ? 2 : 3);
    expectBar($, missing === 'USD' ? 3 : 2, missing === 'USD' ? 100 : 50);
    expect(amountText($, missing === 'USD' ? 2 : 3)).toBe('—');
    expect(initialCell($, missing === 'USD' ? 2 : 3).text()).toContain('汇率暂缺');
    expect(totalText($)).toBe(missing === 'USD' ? '已核验小计800.00 元' : '已核验小计600.00 元');
  });

  it('未知金额/未知币种/pending带大额均隐藏横条，不污染已核验最大值', () => {
    const { $ } = render([
      lot(1, '400'), lot(2, null), lot(3, '999999', { currency: null }),
      lot(4, '999999', { status: 'pending', notice: '离线证据待核验' }),
    ]);
    expectBar($, 1, 100);
    for (const id of [2, 3, 4]) {
      expectNoBar($, id);
      expect(amountText($, id)).toBe('—');
    }
    expect(totalText($)).toBe('已核验小计400.00 元');
    expect($('[data-testid="ai-project-totals"] > p').text()).toContain('3 笔');
  });

  it.each([false, true])('缺FX的外币零也不能伪装已知零；fxIsFetching=%s', fxIsFetching => {
    const { $ } = render([lot(1, '0'), usd(2, '0'), usdt(3, '0')], { rates: {}, fxIsFetching });
    expectBar($, 1, 0);
    for (const id of [2, 3]) {
      expectNoBar($, id);
      expect(amountText($, id)).toBe('—');
      expect(initialCell($, id).text()).toContain(fxIsFetching ? '换算中' : '汇率暂缺');
    }
    expect(totalText($)).toBe('已核验小计0.00 元');
  });

  it.each(['active', 'closed'] as const)('%s全零仍显示合法0%%，不制造100%%或隐藏已知零', scope => {
    barScope.value = scope;
    const { $ } = render([lot(1, '0', { status: scope }), usd(2, '0.000', { status: scope }), usdt(3, '000.00', { status: scope })]);
    for (const id of [1, 2, 3]) {
      expectBar($, id, 0);
      expect(amountText($, id)).toBe('0.00');
    }
    expect(totalText($)).toBe('合计0.00 元');
  });

  it('全未知无横条，已核验小计0不冒充任何项目的零值', () => {
    const { $ } = render([lot(1, null), usd(2, '100'), lot(3, null, { status: 'pending' })], { rates: {} });
    for (const id of [1, 2, 3]) expectNoBar($, id);
    expect($('[data-ai-value-bar]')).toHaveLength(0);
    expect(totalText($)).toBe('已核验小计0.00 元');
  });

  it('同票同项目的多个lot分别展示与比较，不合并金额或横条', () => {
    const { $ } = render([lot(1, '400'), lot(2, '200'), lot(3, '100')]);
    expect($('details')).toHaveLength(3);
    for (const [id, percent] of [[1, 100], [2, 50], [3, 25]]) expectBar($, id, percent);
    expect(totalText($)).toBe('合计700.00 元');
  });

  it('低于一分钱仍按未舍入人民币数值比较，行与合计仍维持原展示规则', () => {
    const rates: AiProjectCnyRates = {
      USD: { ...RATES.USD!, rate: '7.2' }, USDT: { ...RATES.USDT!, rate: '7.35' },
    };
    const { $ } = render([lot(1, '0.004'), usd(2, '0.0005'), usdt(3, '0.0005')], { rates });
    expectBar($, 1, 100);
    expectBar($, 2, 90);
    expectBar($, 3, 91.87);
    for (const id of [1, 2, 3]) expect(amountText($, id)).toBe('0.00');
    expect(totalText($)).toBe('合计0.01 元');
  });

  it('人民币第24位换算精度保留到横条比较，不先把微额清零', () => {
    const rates: AiProjectCnyRates = { USD: { ...RATES.USD!, rate: '0.00000001' } };
    const { $ } = render([usd(1, '0.0000000000000001'), usd(2, '0.0000000000000002')], { rates });
    expectBar($, 1, 50);
    expectBar($, 2, 100);
    expect(amountText($, 1)).toBe('0.00');
    expect(amountText($, 2)).toBe('0.00');
    expect(totalText($)).toBe('合计0.00 元');
  });

  it('实际组件超安全整数不能被浮点误判等大', () => {
    const { $ } = render([lot(1, '9007199254740992'), lot(2, '9007199254740993')]);
    expectBar($, 1, 99.99);
    expectBar($, 2, 100);
    expect(amountText($, 1)).toBe('9,007,199,254,740,992.00');
    expect(amountText($, 2)).toBe('9,007,199,254,740,993.00');
    expect(totalText($)).toBe('合计18,014,398,509,481,985.00 元');
  });

  it('合法100位原币金额经自身FX进位到101位后仍须显示横条，不能错误隐藏或改变分母', () => {
    // The CNY adapter accepts this 100-character amount. Its USD*2 result is
    // 101 digits, still an ordinary nonnegative decimal with no fractional digits.
    const amount = '9'.repeat(100);
    const { $ } = render([lot(1, amount), usd(2, amount)]);
    expectBar($, 2, 100);
    expectBar($, 1, 50);
    expect(amountText($, 2)).not.toBe('—');
    expect(totalText($)).toMatch(/^合计/);
    expect($('[data-testid="ai-project-totals"] > p')).toHaveLength(0);
  });

  it('新增横条不重写输入、原始量价、币种、日期、排序与人民币合计', () => {
    const rows = [lot(1, '400', { initialQuantity: '10', buyPrice: '40', remainingQuantity: '0' }),
      usd(2, '100', { openedDate: '2026-11-21', initialQuantity: '4', buyPrice: '25', remainingQuantity: '0' })];
    const snapshot = JSON.stringify(rows);
    rows.forEach(Object.freeze);
    Object.freeze(rows);
    const { $ } = render(rows);
    expect(JSON.stringify(rows)).toBe(snapshot);
    expect($('details').toArray().map(node => $(node).attr('data-ai-lot-id'))).toEqual(['2', '1']);
    expectBar($, 1, 100);
    expectBar($, 2, 50);
    const cells = $('details[data-ai-lot-id="2"] > summary').children('div');
    expect(cells.eq(1).text()).toBe('25USD');
    expect(cells.eq(2).text()).toBe('4股');
    expect(amountText($, 2)).toBe('200.00');
    expect(totalText($)).toBe('合计600.00 元');
  });

  it.each(['active', 'closed'] as const)('空%s列表没有横条或伪造金额合计', scope => {
    barScope.value = scope;
    const { $ } = render([]);
    expect($('[data-ai-value-bar], [data-ai-value-bar-fill], details, [data-testid="ai-project-totals"]')).toHaveLength(0);
    expect($('section').text()).toContain(scope === 'active' ? '暂无进行中项目' : '暂无已结束项目');
  });

  it.each([{ isPending: true }, { errorMessage: '离线专项错误状态' }])('加载或错误时不显示旧横条 %j', props => {
    const { $ } = render([lot(1, '400')], props);
    expect($('[data-ai-value-bar], [data-ai-value-bar-fill], details, [data-testid="ai-project-totals"]')).toHaveLength(0);
  });
});
