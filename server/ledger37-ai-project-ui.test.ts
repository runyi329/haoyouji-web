import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load, type CheerioAPI } from 'cheerio';
import ts from 'typescript';
import Ledger37AiProjects from '../client/src/components/Ledger37AiProjects';
import { aiProjectMarketLabel } from '../client/src/lib/ledger37-ai-project-display';
import type { AiProjectCnyRates } from '../shared/ledger37-ai-project-cny';
import type { Ledger37AiProjectStatsResult, Ledger37AiProjectStatsRow } from '../shared/ledger37-ai-project-stats';

const controlledState = vi.hoisted(() => ({ scope: undefined as 'active' | 'closed' | undefined, mode: undefined as 'merged' | 'split' | undefined }));
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState<T>(initial: T | (() => T)) {
      const [value, setValue] = actual.useState(initial);
      return [(initial === 'active' || initial === 'closed') ? controlledState.scope ?? value
        : (initial === 'merged' || initial === 'split') ? controlledState.mode ?? value : value, setValue];
    },
  };
});

// Offline fixtures are used only inside this test. No preview, API, router, server entry, or DB imports.
const RATES: AiProjectCnyRates = {
  USD: { currency: 'USD', rate: '7.2', source: 'offline USD evidence', asOf: '2026-11-28T05:00:00.000Z' },
  USDT: { currency: 'USDT', rate: '7.35', source: 'offline USDT evidence', asOf: '2026-11-28T05:00:00.000Z' },
};
function lot(lotId: number, patch: Partial<Ledger37AiProjectStatsRow> = {}): Ledger37AiProjectStatsRow {
  return {
    lotId, categoryId: 301, projectName: '离线测试项目', symbol: '600519.SH',
    stockName: '离线中文资产', displaySymbol: '600519.SH', currency: 'CNY', quantityUnit: '股',
    openedDate: '2026-11-20', note: null, initialQuantity: '10', buyPrice: '20',
    remainingQuantity: '2', initialMarketValue: '200', status: 'active', notice: null,
    ...patch,
  };
}
function result(rows: Ledger37AiProjectStatsRow[]): Ledger37AiProjectStatsResult {
  return { ledgerId: 37, checkedAt: '2026-11-28T05:00:00.000Z', rows };
}
function mixedRows(): Ledger37AiProjectStatsRow[] {
  return [
    lot(11),
    lot(12, { openedDate: '2026-11-21', buyPrice: '30', initialQuantity: '2', remainingQuantity: '1', initialMarketValue: '60' }),
    lot(21, { categoryId: 302, symbol: 'AAPL', displaySymbol: 'AAPL', stockName: '离线美股中文名', currency: 'USD',
      buyPrice: '2.1', initialQuantity: '3', remainingQuantity: '1', initialMarketValue: '6.3' }),
    lot(31, { categoryId: 303, symbol: 'CRYPTO:BTC-USDT', displaySymbol: 'BTC/USDT', currency: 'USDT', quantityUnit: '币',
      buyPrice: '1.23456789', initialQuantity: '0.01', remainingQuantity: '0.00000001', initialMarketValue: '0.0123456789' }),
    lot(41, { status: 'closed', buyPrice: '7', initialQuantity: '2', remainingQuantity: '0', initialMarketValue: '14' }),
    lot(42, { categoryId: 302, symbol: 'AAPL', displaySymbol: 'AAPL', currency: 'USD',
      status: 'closed', buyPrice: '0.25', initialQuantity: '100', remainingQuantity: '0', initialMarketValue: '25' }),
    lot(43, { categoryId: 303, symbol: 'CRYPTO:ETH-USDT', displaySymbol: 'ETH/USDT', currency: 'USDT', quantityUnit: '币',
      status: 'closed', buyPrice: '0.00000001', initialQuantity: '0.00000001', remainingQuantity: '0', initialMarketValue: '0.0000000000000001' }),
  ];
}
function pending(lotId = 51, patch: Partial<Ledger37AiProjectStatsRow> = {}): Ledger37AiProjectStatsRow {
  return lot(lotId, { status: 'pending', buyPrice: null, initialQuantity: null, remainingQuantity: null,
    initialMarketValue: null, notice: '离线证据待核验', ...patch });
}
type RenderProps = { isPending?: boolean; errorMessage?: string; rates?: AiProjectCnyRates; fxIsFetching?: boolean };
function render(rows?: Ledger37AiProjectStatsRow[], props: RenderProps = {}) {
  const retry = vi.fn();
  const markup = renderToStaticMarkup(createElement(Ledger37AiProjects, {
    data: rows === undefined ? undefined : result(rows), isPending: false, onRetry: retry, rates: RATES, ...props,
  }));
  return { markup, $: load(markup), retry };
}
function cells($: CheerioAPI, id: number) {
  return $(`details[data-ai-lot-id="${id}"] > summary`).children('div').toArray().map(node => {
    const cell = $(node);
    const stockName = cell.find('[data-ai-stock-name]');
    return { value: stockName.length ? stockName.text() : cell.children('div').eq(0).text(), unit: cell.children('div').eq(1).text() };
  });
}
function totals($: CheerioAPI) {
  return $('[data-testid="ai-project-totals"]').children('div').toArray().map(node => {
    const spans = $(node).children('span');
    return { label: spans.eq(0).text(), value: spans.eq(1).text().replace(/\s+/g, ' ').trim() };
  });
}
function visibleIds($: CheerioAPI) {
  return $('details[data-ai-lot-id]').toArray().map(node => $(node).attr('data-ai-lot-id'));
}
function detailText($: CheerioAPI, id: number) {
  return $(`details[data-ai-lot-id="${id}"]`).children('div').text();
}

beforeEach(() => {
  controlledState.scope = undefined;
  // Existing per-lot regressions deliberately exercise the now-optional split view.
  controlledState.mode = 'split';
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('network forbidden in offline UI validation'); }));
});
afterEach(() => {
  controlledState.scope = undefined;
  controlledState.mode = undefined;
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe('实际 AI 项目组件 SSR 展示（不是浏览器点击或交互验收）', () => {
  it('默认进行中与已结束分开计数，默认不展示已结束行', () => {
    const { $ } = render(mixedRows());
    expect($('[role="tablist"]').attr('aria-label')).toBe('AI项目持仓状态');
    expect($('[role="tab"]').eq(0).text()).toBe('进行中（4）');
    expect($('[role="tab"]').eq(0).attr('aria-selected')).toBe('true');
    expect($('[role="tab"]').eq(1).text()).toBe('已结束（3）');
    expect($('[role="tab"]').eq(1).attr('aria-selected')).toBe('false');
    expect(visibleIds($).sort()).toEqual(['11', '12', '21', '31']);
  });

  it('编号明确显示 No.44 而不是 #44，人民币列标题完全一致', () => {
    const { $ } = render([lot(44)]);
    expect(cells($, 44)[0].unit).toBe('No.44 · 11/20');
    expect($('section').text()).toContain('No.44');
    expect($('section').text()).not.toMatch(/#\d+/);
    expect($('[data-ai-project-table]').children('div').first().find('[data-r1-sort-field]').toArray().map(node => $(node).text()))
      .toEqual(['股票 / 编号', '买入价', '数量', '初始市值（元）']);
    expect($('[data-r1-sort-field] svg, [data-r1-sort-field][title]')).toHaveLength(0);
    expect($('[data-r1-sort-field]').text()).not.toMatch(/双击|排序|↑|↓|▲|▼/);
  });

  it.each(['active', 'closed'] as const)('%s股票名称后紧邻显示A股、美股或数字币小标签，不增加一行', scope => {
    controlledState.scope = scope;
    const { $ } = render(mixedRows());
    const expected = scope === 'active' ? [[11, 'A股'], [12, 'A股'], [21, '美股'], [31, '数字币']] : [[41, 'A股'], [42, '美股'], [43, '数字币']];
    for (const [id, label] of expected) {
      const badge = $(`details[data-ai-lot-id="${id}"] [data-ai-market]`);
      expect(badge).toHaveLength(1);
      expect(badge.text()).toBe(label);
      expect(badge.prev().is('[data-ai-stock-name]')).toBe(true);
      expect(badge.parent().hasClass('flex')).toBe(true);
      expect(badge.hasClass('shrink-0')).toBe(true);
      expect(badge.attr('class')).toContain('text-[8px]');
    }
    expect($('[data-ai-market]')).toHaveLength(expected.length);
  });

  it.each([['600519.SH', 'A股'], ['000001.SZ', 'A股'], ['430047.BJ', 'A股'], ['AAPL', '美股'], ['BRK.B', '美股'], ['CRYPTO:BTC-USDT', '数字币'], ['CRYPTO:ETH-USDT', '数字币'], ['???', null]] as const)('市场标签基于核验证券身份 %s → %s', (symbol, label) => {
    expect(aiProjectMarketLabel({ symbol })).toBe(label);
  });

  it('无法核验的证券不猜测市场标签，也不因币种默认贴A股', () => {
    const { $ } = render([pending(99, { symbol: '???', displaySymbol: '???', currency: null })]);
    expect($('[data-ai-market]')).toHaveLength(0);
    expect(cells($, 99)[0].unit).toBe('No.99 · 11/20');
    expect(cells($, 99)[3]).toEqual({ value: '—', unit: '待核验' });
  });

  it('同股票同项目不同 lot 分行，不按 symbol 或 category 合并', () => {
    const { $ } = render(mixedRows());
    expect($('details[data-ai-lot-id="11"]')).toHaveLength(1);
    expect($('details[data-ai-lot-id="12"]')).toHaveLength(1);
    expect(cells($, 11)[0].value).toBe('离线中文资产');
    expect(cells($, 12)[0].value).toBe('离线中文资产');
    expect(cells($, 11)[0].unit).toBe('No.11 · 11/20');
    expect(cells($, 12)[0].unit).toBe('No.12 · 11/21');
    expect(cells($, 11)[3].value).toBe('200.00');
    expect(cells($, 12)[3].value).toBe('60.00');
  });

  it('真实默认合并：同票一行、原始数量加总、加权均价与市值之和，状态计数同步', () => {
    controlledState.mode = undefined;
    const { $ } = render(mixedRows());
    expect($('section').attr('data-ai-calculation-mode')).toBe('merged');
    const modeTabs = $('[aria-label="AI项目计算方式"] [role="tab"]');
    expect(modeTabs.toArray().map(node => $(node).text())).toEqual(['合并计算', '分开计算']);
    expect(modeTabs.eq(0).attr('aria-selected')).toBe('true');
    expect(modeTabs.eq(1).attr('aria-selected')).toBe('false');
    expect($('[aria-label="AI项目持仓状态"] [role="tab"]').eq(0).text()).toBe('进行中（3）');
    expect($('details[data-ai-group-key]')).toHaveLength(3);
    const group = $('details[data-ai-group-count="2"]');
    expect(group).toHaveLength(1);
    expect(group.attr('data-ai-group-lots')).toBe('12,11');
    expect(group.attr('data-ai-lot-id')).toBeUndefined();
    expect(group.find('summary').text()).toContain('合并 2 笔');
    const groupCells = group.children('summary').children('div');
    expect(groupCells.eq(1).children('div').eq(0).text()).toBe('21.66666667');
    expect(groupCells.eq(2).children('div').eq(0).text()).toBe('12');
    expect(groupCells.eq(3).children('div').eq(0).text()).toBe('260.00');
    expect(group.find('[data-ai-value-bar]').attr('aria-valuenow')).toBe('100');
    expect(totals($)).toEqual([{ label: '合计', value: '305.45 元' }]);
    expect($('[data-ai-project-table]').children('div').first().text()).toContain('买入均价');
  });

  it('合并下拉不丢失各笔编号、日期、数量、买入价、备注与项目名称', () => {
    controlledState.mode = 'merged';
    const rows = [lot(11, { note: '第一笔原始备注' }), lot(12, { categoryId: 302, projectName: '另一个项目',
      openedDate: '2026-11-21', initialQuantity: '2', buyPrice: '30', initialMarketValue: '60', note: '第二笔原始备注' })];
    const { $ } = render(rows);
    expect($('details[data-ai-group-key]')).toHaveLength(1);
    expect($('[data-ai-batch-id]').toArray().map(node => $(node).attr('data-ai-batch-id'))).toEqual(['12', '11']);
    for (const row of rows) {
      const batch = $(`[data-ai-batch-id="${row.lotId}"]`);
      for (const text of [`No.${row.lotId}`, row.projectName, row.openedDate!, row.note!, `买入价 ${row.buyPrice} 元`, `买入数量 ${row.initialQuantity} 股`]) expect(batch.text()).toContain(text);
    }
    controlledState.mode = 'split';
    const split = render(rows);
    expect(visibleIds(split.$)).toEqual(['12', '11']);
    expect(totals(split.$)).toEqual(totals($));
    expect(split.$('[data-ai-batch-id]')).toHaveLength(0);
  });

  it('已结束单独合并；剩余数量为零仍保留原始初始市值，分开/合并合计相同', () => {
    controlledState.scope = 'closed';
    controlledState.mode = 'merged';
    const rows = [...mixedRows(), lot(44, { status: 'closed', initialQuantity: '3', buyPrice: '5', remainingQuantity: '0', initialMarketValue: '15' })];
    const { $ } = render(rows);
    const group = $('details[data-ai-group-count="2"]');
    expect(group.attr('data-ai-group-lots')).toBe('44,41');
    expect(group.find('[data-ai-initial-cny]').children('div').first().text()).toBe('29.00');
    expect($('[aria-label="AI项目持仓状态"] [role="tab"]').eq(1).text()).toBe('已结束（3）');
    expect($('[data-ai-batch-id="11"]')).toHaveLength(0);
    controlledState.mode = 'split';
    const split = render(rows);
    expect(visibleIds(split.$).sort()).toEqual(['41', '42', '43', '44']);
    expect(totals(split.$)).toEqual(totals($));
  });

  it('量价紧邻原币及数量单位；USD、USDT各按自身汇率转换，市值列不拿原币冒充元', () => {
    const { $ } = render(mixedRows());
    expect(cells($, 11).slice(1)).toEqual([
      { value: '20', unit: '元' }, { value: '10', unit: '股' }, { value: '200.00', unit: '元' },
    ]);
    expect(cells($, 21)).toEqual([
      { value: 'AAPL', unit: 'No.21 · 11/20' }, { value: '2.1', unit: 'USD' },
      { value: '3', unit: '股' }, { value: '45.36', unit: '元' },
    ]);
    expect(cells($, 31)).toEqual([
      { value: 'BTC/USDT', unit: 'No.31 · 11/20' }, { value: '1.23456789', unit: 'USDT' },
      { value: '0.01', unit: '币' }, { value: '0.09', unit: '元' },
    ]);
    expect(cells($, 21)[3].value).not.toBe('6.30');
    expect(cells($, 31)[3].value).not.toBe('0.01');
    expect($('[data-ai-initial-cny]')).toHaveLength(4);
    expect($('[data-ai-initial-cny]').text()).not.toMatch(/USD|USDT/);
  });

  it('原币初始市值和各自汇率仅保留在展开详情，不改买入价或买入数量', () => {
    const { $ } = render(mixedRows());
    expect(detailText($, 21)).toContain('原币初始市值 6.30 USD · 汇率 7.2');
    expect(detailText($, 31)).toContain('原币初始市值 0.01 USDT · 汇率 7.35');
    expect(detailText($, 11)).not.toContain('原币初始市值');
    expect($('details[data-ai-lot-id="21"] > summary').text()).not.toContain('原币初始市值');
    expect(cells($, 21)[1]).toEqual({ value: '2.1', unit: 'USD' });
    expect(cells($, 31)[1]).toEqual({ value: '1.23456789', unit: 'USDT' });
  });

  it('进行中只展示单一人民币合计，用原始量价而非剩余量或最新价格重算', () => {
    const { $ } = render(mixedRows());
    expect(totals($)).toEqual([{ label: '合计', value: '305.45 元' }]);
    expect($('[data-testid="ai-project-totals"]').text()).not.toMatch(/USD|USDT/);
    expect(detailText($, 11)).toContain('买入数量 10 股');
    expect(detailText($, 11)).toContain('剩余 2 股');
    expect($('section > p').text()).toBe('初始市值＝买入价 × 原始买入数量，不含手续费；外币按当前参考汇率折合人民币，不改动历史结算。');
    const rows = mixedRows().map(row => ({ ...row, remainingQuantity: '0' }));
    const altered = render(rows);
    expect(totals(altered.$)).toEqual(totals($));
    for (const id of [11, 12, 21, 31]) expect(cells(altered.$, id).slice(1)).toEqual(cells($, id).slice(1));
  });

  it('人民币合计保留完整换算精度，只在最终展示四舍五入而非合计已舍入行', () => {
    const { $ } = render([
      lot(81, { buyPrice: '0.004', initialQuantity: '1', initialMarketValue: '0.004' }),
      lot(82, { currency: 'USD', buyPrice: '0.0005', initialQuantity: '1', initialMarketValue: '0.0005' }),
      lot(83, { currency: 'USDT', quantityUnit: '币', buyPrice: '0.0005', initialQuantity: '1', initialMarketValue: '0.0005' }),
    ]);
    // Exact sum: 0.004 + 0.0005*7.2 + 0.0005*7.35 = 0.011275.
    for (const id of [81, 82, 83]) expect(cells($, id)[3]).toEqual({ value: '0.00', unit: '元' });
    expect(totals($)).toEqual([{ label: '合计', value: '0.01 元' }]);
  });

  it('SSR 受控已结束分支只列 closed，初始人民币市值不会因剩余 0 清零（非点击测试）', () => {
    controlledState.scope = 'closed';
    const { $ } = render(mixedRows());
    expect($('[role="tab"]').eq(0).attr('aria-selected')).toBe('false');
    expect($('[role="tab"]').eq(1).attr('aria-selected')).toBe('true');
    expect(visibleIds($).sort()).toEqual(['41', '42', '43']);
    expect(cells($, 41)[3]).toEqual({ value: '14.00', unit: '元' });
    expect(cells($, 42)[3]).toEqual({ value: '180.00', unit: '元' });
    expect(cells($, 43)[3]).toEqual({ value: '0.00', unit: '元' });
    expect(cells($, 43)[1]).toEqual({ value: '0.00000001', unit: 'USDT' });
    expect(cells($, 43)[2]).toEqual({ value: '0.00000001', unit: '币' });
    expect(detailText($, 43)).toContain('剩余 0 币');
    expect(totals($)).toEqual([{ label: '合计', value: '194.00 元' }]);
  });

  it('不消费行内最新价、参与比、手续费或伪汇率等额外属性', () => {
    const rows = mixedRows();
    const extra = rows.map(row => ({ ...row, latestPrice: '999999', participationRatio: '0.001',
      fee: '88888', exchangeRate: '7.999', currentMarketValue: '111111', amount: '123456' }));
    expect(render(extra).markup).toBe(render(rows).markup);
  });

  it('排序按买入日期降序再按 lot 编号，排序不改变传入数组', () => {
    const rows = [lot(10), lot(11), lot(12, { openedDate: '2026-11-21' }), lot(13, { openedDate: null })];
    Object.freeze(rows);
    const { $ } = render(rows);
    expect(visibleIds($)).toEqual(['12', '11', '10', '13']);
    expect(rows.map(row => row.lotId)).toEqual([10, 11, 12, 13]);
    expect(cells($, 13)[0].unit).toBe('No.13 · 日期未记录');
  });

  it('大于 Number 安全范围的人民币量价和金额在实际组件仍保持精度', () => {
    const { $ } = render([lot(61, {
      buyPrice: '9007199254740993.12345678', initialQuantity: '9007199254740993.00000001',
      initialMarketValue: '9999999999999999999899990000.0000000000000001',
    })]);
    expect(cells($, 61)[1].value).toBe('9,007,199,254,740,993.12345678');
    expect(cells($, 61)[2].value).toBe('9,007,199,254,740,993.00000001');
    expect(cells($, 61)[3].value).toBe('9,999,999,999,999,999,999,899,990,000.00');
    expect(totals($)[0].value).toBe('9,999,999,999,999,999,999,899,990,000.00 元');
  });

  it('大额 USD 换人民币不经过浮点，行和单一合计都正确进位到分', () => {
    const { $ } = render([lot(62, { currency: 'USD', initialMarketValue: '9007199254740993.005' })]);
    expect(cells($, 62)[3]).toEqual({ value: '64,851,834,634,135,149.64', unit: '元' });
    expect(totals($)).toEqual([{ label: '合计', value: '64,851,834,634,135,149.64 元' }]);
  });

  it.each(['active', 'closed'] as const)('pending 在 %s 分支保留未知，并令人民币合计只能展示已核验小计', scope => {
    controlledState.scope = scope;
    const { $ } = render([...mixedRows(), pending()]);
    expect(cells($, 51).slice(1)).toEqual([
      { value: '—', unit: '元' }, { value: '—', unit: '股' }, { value: '—', unit: '待核验' },
    ]);
    expect(detailText($, 51)).toContain('离线证据待核验');
    expect($('details[data-ai-lot-id="51"]').text()).not.toContain('0.00');
    expect(totals($)).toEqual([{ label: '已核验小计', value: scope === 'active' ? '305.45 元' : '194.00 元' }]);
    expect($('[data-testid="ai-project-totals"] > p').text()).toBe('1 笔数据或汇率待核验，未计入小计。');
    expect($('[role="tab"]').eq(0).text()).toBe('进行中（4）');
    expect($('[role="tab"]').eq(1).text()).toBe('已结束（3）');
  });

  it('已知币种只有 pending 时 0 只能标为已核验小计，绝不是该笔市值或完整合计', () => {
    const { $ } = render([pending()]);
    expect(cells($, 51)[3]).toEqual({ value: '—', unit: '待核验' });
    expect(totals($)).toEqual([{ label: '已核验小计', value: '0.00 元' }]);
    expect($('[data-testid="ai-project-totals"] > p').text()).toBe('1 笔数据或汇率待核验，未计入小计。');
    expect($('section').text()).not.toContain('暂无进行中项目');
  });

  it('未知币种 pending 不默认归元，不让人民币小计冒充完整合计', () => {
    const { $ } = render([...mixedRows(), pending(52, { currency: null, quantityUnit: null, symbol: '???', displaySymbol: '???' })]);
    expect(cells($, 52).slice(1)).toEqual([
      { value: '—', unit: '币种待核验' }, { value: '—', unit: '—' }, { value: '—', unit: '待核验' },
    ]);
    expect(totals($)).toEqual([{ label: '已核验小计', value: '305.45 元' }]);
    expect($('[data-testid="ai-project-totals"] > p').text()).toBe('1 笔数据或汇率待核验，未计入小计。');
  });

  it('pending 即使携带金额字符串也不会冒充已核验项目加入人民币合计', () => {
    const { $ } = render([lot(11), pending(51, { initialMarketValue: '99999' })]);
    expect(totals($)).toEqual([{ label: '已核验小计', value: '200.00 元' }]);
    expect(cells($, 51)[3]).toEqual({ value: '—', unit: '待核验' });
  });

  it.each([
    { missing: 'USD', rates: { USDT: RATES.USDT }, missingId: 21, knownId: 31, knownValue: '0.09', subtotal: '260.09 元' },
    { missing: 'USDT', rates: { USD: RATES.USD }, missingId: 31, knownId: 21, knownValue: '45.36', subtotal: '305.36 元' },
  ] as const)('$missing 汇率独立缺失，不fallback另一个币种或1:1，完整合计明确缺一笔', entry => {
    const { $ } = render(mixedRows(), { rates: entry.rates });
    expect(cells($, entry.missingId)[3]).toEqual({ value: '—', unit: '汇率暂缺' });
    expect(cells($, entry.knownId)[3]).toEqual({ value: entry.knownValue, unit: '元' });
    expect(cells($, 11)[3]).toEqual({ value: '200.00', unit: '元' });
    expect(totals($)).toEqual([{ label: '已核验小计', value: entry.subtotal }]);
    expect($('[data-testid="ai-project-totals"] > p').text()).toBe('1 笔数据或汇率待核验，未计入小计。');
    expect(detailText($, entry.missingId)).toContain(`原币初始市值 ${entry.missing === 'USD' ? '6.30 USD' : '0.01 USDT'}`);
    expect(detailText($, entry.missingId)).not.toContain('汇率');
  });

  it('两种汇率都暂缺时不展示原币伪元合计，并准确列出两笔未计入', () => {
    const { $ } = render(mixedRows(), { rates: { USD: null, USDT: null } });
    for (const id of [21, 31]) expect(cells($, id)[3]).toEqual({ value: '—', unit: '汇率暂缺' });
    expect(totals($)).toEqual([{ label: '已核验小计', value: '260.00 元' }]);
    expect($('[data-testid="ai-project-totals"] > p').text()).toBe('2 笔数据或汇率待核验，未计入小计。');
  });

  it('汇率读取时缺失外币显示换算中，小计明确读取中的缺笔而非原币金额或完整合计', () => {
    const { $ } = render(mixedRows(), { rates: {}, fxIsFetching: true });
    for (const id of [21, 31]) expect(cells($, id)[3]).toEqual({ value: '—', unit: '换算中' });
    expect(cells($, 11)[3]).toEqual({ value: '200.00', unit: '元' });
    expect(totals($)).toEqual([{ label: '已核验小计', value: '260.00 元' }]);
    expect($('[data-testid="ai-project-totals"] > p').text()).toBe('2 笔数据或汇率读取中，未计入小计。');
    expect($('section').text()).not.toMatch(/正在读取AI项目|暂无进行中项目/);
  });

  it('已知汇率刷新不抹掉已核验人民币值，也不伪造缺笔', () => {
    const { $ } = render(mixedRows(), { fxIsFetching: true });
    expect(cells($, 21)[3]).toEqual({ value: '45.36', unit: '元' });
    expect(cells($, 31)[3]).toEqual({ value: '0.09', unit: '元' });
    expect(totals($)).toEqual([{ label: '合计', value: '305.45 元' }]);
    expect($('[data-testid="ai-project-totals"] > p')).toHaveLength(0);
  });

  it('只有人民币无需外币汇率；组件省略 rates 时仍安全转换 CNY 并保留外币未知', () => {
    const cny = render([lot(11)], { rates: undefined });
    expect(totals(cny.$)).toEqual([{ label: '合计', value: '200.00 元' }]);
    const mixed = render(mixedRows(), { rates: undefined });
    expect(cells(mixed.$, 21)[3]).toEqual({ value: '—', unit: '汇率暂缺' });
    expect(cells(mixed.$, 31)[3]).toEqual({ value: '—', unit: '汇率暂缺' });
    expect(totals(mixed.$)).toEqual([{ label: '已核验小计', value: '260.00 元' }]);
  });

  it('pending证据和缺失汇率分别计缺笔，pending金额与参考汇率都不能变成已核验值', () => {
    const { $ } = render([lot(11), lot(21, { currency: 'USD' }), pending(51, { currency: 'USDT', initialMarketValue: '99999' })], { rates: { USDT: RATES.USDT } });
    expect(cells($, 21)[3]).toEqual({ value: '—', unit: '汇率暂缺' });
    expect(cells($, 51)[3]).toEqual({ value: '—', unit: '待核验' });
    expect(totals($)).toEqual([{ label: '已核验小计', value: '200.00 元' }]);
    expect($('[data-testid="ai-project-totals"] > p').text()).toBe('2 笔数据或汇率待核验，未计入小计。');
  });

  it.each(['active', 'closed'] as const)('另一持仓分支的缺失汇率不污染已核验 %s 人民币合计', scope => {
    controlledState.scope = scope;
    const otherStatus = scope === 'active' ? 'closed' : 'active';
    const { $ } = render([lot(11, { status: scope }), lot(21, { status: otherStatus, currency: 'USD' })], { rates: {} });
    expect(visibleIds($)).toEqual(['11']);
    expect(totals($)).toEqual([{ label: '合计', value: '200.00 元' }]);
    expect($('[data-testid="ai-project-totals"] > p')).toHaveLength(0);
  });

  it.each(['active', 'closed'] as const)('空 %s 分支明确显示空状态，不制造数据行或合计', scope => {
    controlledState.scope = scope;
    const { $ } = render([]);
    expect($('section').text()).toContain(scope === 'active' ? '暂无进行中项目' : '暂无已结束项目');
    expect($('details')).toHaveLength(0);
    expect($('[data-testid="ai-project-totals"]')).toHaveLength(0);
  });

  it('加载状态隐藏旧行和旧合计，不误显示空状态或默认 0', () => {
    const { $ } = render(mixedRows(), { isPending: true, fxIsFetching: true });
    expect($('section').text()).toContain('正在读取AI项目…');
    expect($('section').text()).not.toContain('暂无进行中项目');
    expect($('details')).toHaveLength(0);
    expect($('[data-testid="ai-project-totals"]')).toHaveLength(0);
  });

  it('无数据加载不制造项目、初始 0 或空状态', () => {
    const { $ } = render(undefined, { isPending: true });
    expect($('section').text()).toContain('正在读取AI项目…');
    expect($('section').text()).not.toMatch(/0\.00|暂无进行中项目/);
    expect($('details')).toHaveLength(0);
  });

  it('错误优先于加载及旧数据，实际显示重新读取按钮；SSR 不执行回调', () => {
    const { $, retry } = render(mixedRows(), { isPending: true, errorMessage: 'AI项目统计暂不可读取，请稍后重试' });
    expect($('section').text()).toContain('AI项目统计暂不可读取，请稍后重试');
    expect($('button').filter((_, node) => $(node).text() === '重新读取')).toHaveLength(1);
    expect($('section').text()).not.toContain('正在读取AI项目…');
    expect($('details')).toHaveLength(0);
    expect($('[data-testid="ai-project-totals"]')).toHaveLength(0);
    expect(retry).not.toHaveBeenCalled();
  });

  it('备注、名称、notice和错误是转义文本，不插入 HTML', () => {
    const malicious = '<script>offline_marker</script>';
    const withNote = render([lot(71, { note: malicious, projectName: malicious, stockName: malicious, notice: malicious })]);
    expect(withNote.$('script')).toHaveLength(0);
    expect(detailText(withNote.$, 71)).toContain(malicious);
    expect(cells(withNote.$, 71)[0].value).toBe(malicious);
    const withError = render([], { errorMessage: malicious });
    expect(withError.$('script')).toHaveLength(0);
    expect(withError.$('section').text()).toContain(malicious);
  });

  it('AI 统计组件仅有状态选择，不展示强平规则或普通用户/设置操作入口', () => {
    const { $ } = render(mixedRows());
    expect($('a, input, select, textarea')).toHaveLength(0);
    expect($('button').not('[data-r1-sort-field]').toArray().map(node => $(node).text())).toEqual(['进行中（4）', '已结束（3）', '合并计算', '分开计算']);
    expect($('section').text()).not.toMatch(/强平|强制平仓|保证金|维持率|数据设置|代看|切换用户|普通用户入口/);
  });
});

// Source-only integration regression: deliberately do not import Ledger37DataManagement,
// its tRPC client, application routes, or the business server. These tests do NOT prove
// browser interaction, authorization enforcement, query I/O, or state retention after clicks.
const pagePath = new URL('../client/src/pages/Ledger37DataManagement.tsx', import.meta.url);
const componentPath = new URL('../client/src/components/Ledger37AiProjects.tsx', import.meta.url);
const pageText = readFileSync(pagePath, 'utf8');
const pageAst = ts.createSourceFile('Ledger37DataManagement.tsx', pageText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const main = pageAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Ledger37DataManagement') as ts.FunctionDeclaration;
function declaration(name: string) {
  const matches: ts.VariableDeclaration[] = [];
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(pageAst) === name) matches.push(node);
    ts.forEachChild(node, visit);
  }
  visit(main);
  expect(matches, `one declaration of ${name} in main component`).toHaveLength(1);
  return matches[0].initializer!.getText(pageAst);
}
const compact = (value: string) => value.replace(/\s+/g, '');

describe('主页面集成：有范围静态回归（真正点击由 Playwright 真实数据验收）', () => {
  it('直达参数仅允许三个R1维度，非法或缺失参数保留原默认，不更改授权', () => {
    const initial = pageAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'initialR1View')!;
    const source = initial.getText(pageAst);
    expect(source).toContain(".get('r1View')");
    expect(source).toContain("view === 'projects' || view === 'users' || view === 'stocks' ? view : null");
    expect(source).not.toMatch(/auth|ledger|sessionStorage|viewAs|fetch|\.click\(/);
    expect(declaration('enabled')).not.toContain('initialR1View');
  });
  it('顶部名称为用户/R1项目，名称变更不改变内部AI查询键', () => {
    expect(pageText).toContain("[['users', '用户'], ['ai', 'R1项目']]");
    expect(pageText).not.toContain("['ai', 'AI 项目']");
  });

  it('R1默认项目统计，按用户/股票时才读取同一个真实个人持仓query', () => {
    expect(declaration('[r1Dimension, setR1Dimension]')).toContain("initialR1View() ?? 'projects'");
    expect(pageText).toContain("[['projects', '项目统计'], ['users', '按用户看'], ['stocks', '按股票看']]");
    expect(compact(declaration('ownership'))).toContain("trpc.ledger.adminGetLedger37AiProjectOwnership.useQuery({ledgerId:37},{enabled:enabled&&mainTab==='ai'&&r1Dimension!=='projects',");
    expect(compact(declaration('ownership'))).toContain('retry:false');
    expect(pageText).not.toMatch(/adminGetLedger37AiProjectOwnership\.(?:useMutation|fetch|mutate)/);
  });

  it('默认用户视图；AI query 只有切 AI 且真实 37 管理员才 enabled，用户查询各自 lazy', () => {
    expect(declaration('[mainTab, setMainTab]')).toContain("initialR1View() ? 'ai' : 'users'");
    expect(compact(declaration('enabled'))).toBe("Number(params.id)===37&&realView()&&!!auth.data?.id&&!ledger.error&&['owner','admin'].includes(ledger.data?.userRole??'')");
    expect(compact(declaration('ai'))).toContain("trpc.ledger.adminGetLedger37AiProjectStats.useQuery({ledgerId:37},{enabled:enabled&&mainTab==='ai'&&r1Dimension==='projects',");
    expect(compact(declaration('ai'))).toContain('placeholderData:undefined');
    expect(compact(declaration('ai'))).toContain('retry:false');
    expect(compact(declaration('list'))).toContain("enabled:enabled&&mainTab==='users'");
    expect(compact(declaration('detail'))).toContain("enabled:enabled&&mainTab==='users'&&!!selectedUserId");
    expect(pageText).not.toMatch(/adminGetLedger37AiProjectStats\.(?:useMutation|fetch|mutate)/);
  });

  it('USD与USDT各自查询CNY且仅 enabled真实管理员、AI主tab及对应币种needs同时成立', () => {
    expect(compact(declaration('currentAiRows'))).toBe("r1Dimension==='projects'?ai.data?.rows:r1Dimension==='stocks'?[...(ownership.data?.rows??[]),...(ownership.data?.stockRows??[])]:ownership.data?.rows");
    expect(compact(declaration('needsUsd'))).toBe("!!currentAiRows?.some(row=>row.currency==='USD')");
    expect(compact(declaration('needsUsdt'))).toBe("!!currentAiRows?.some(row=>row.currency==='USDT')");
    expect(compact(declaration('usdFx'))).toBe("trpc.exchange.getRate.useQuery({fromcoin:'USD',tocoin:'CNY',money:1},{enabled:enabled&&mainTab==='ai'&&needsUsd,staleTime:30_000,refetchOnWindowFocus:false,retry:false})");
    expect(compact(declaration('usdtFx'))).toBe("trpc.exchange.getRate.useQuery({fromcoin:'USDT',tocoin:'CNY',money:1},{enabled:enabled&&mainTab==='ai'&&needsUsdt,staleTime:30_000,refetchOnWindowFocus:false,retry:false})");
    const fxQueries: ts.CallExpression[] = [];
    function visit(node: ts.Node) {
      if (ts.isCallExpression(node) && node.expression.getText(pageAst) === 'trpc.exchange.getRate.useQuery') fxQueries.push(node);
      ts.forEachChild(node, visit);
    }
    visit(main);
    expect(fxQueries).toHaveLength(2);
    expect(pageText).not.toMatch(/exchange\.getRate\.(?:useMutation|fetch|mutate)/);
  });

  it('两币报价独立解析，error强制null且不互相fallback，memo依赖覆盖数据和错误', () => {
    expect(compact(declaration('rates'))).toBe("useMemo(()=>({USD:usdFx.isError?null:readAiProjectCnyFxQuote(usdFx.data,'USD'),USDT:usdtFx.isError?null:readAiProjectCnyFxQuote(usdtFx.data,'USDT')}),[usdFx.data,usdtFx.data,usdFx.isError,usdtFx.isError])");
    expect(compact(declaration('fxIsFetching'))).toBe('usdFx.isFetching||usdtFx.isFetching');
  });

  it('刷新状态及刷新代码按当前主tab分支；AI刷新query和两种需要汇率，用户刷新不碰FX', () => {
    expect(compact(declaration('isRefreshing'))).toBe("mainTab==='users'?list.isFetching||detail.isFetching:(r1Dimension==='projects'?ai.isFetching:ownership.isFetching)||fxIsFetching");
    expect(compact(declaration('refresh'))).toBe("()=>{if(mainTab==='ai'){if(r1Dimension==='projects')voidai.refetch();elsevoidownership.refetch();if(needsUsd)voidusdFx.refetch();if(needsUsdt)voidusdtFx.refetch();}else{voidlist.refetch();if(selectedUserId)voiddetail.refetch();}}");
    const buttons: ts.JsxOpeningElement[] = [];
    function visit(node: ts.Node) {
      if (ts.isJsxOpeningElement(node) && node.tagName.getText(pageAst) === 'button' &&
        node.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(pageAst) === 'aria-label' && prop.initializer?.getText(pageAst) === '"刷新数据"')) buttons.push(node);
      ts.forEachChild(node, visit);
    }
    visit(main);
    expect(buttons).toHaveLength(1);
    expect(compact(buttons[0].getText(pageAst))).toContain('disabled={!enabled||isRefreshing}onClick={refresh}');
  });

  it('主 tab handler 只 setMainTab，不清空 selectedUserId；URL 选中用户仍做安全整数校验', () => {
    expect(declaration('[selectedUserId, setSelectedUserId]')).toContain(".get('userId')");
    expect(declaration('[selectedUserId, setSelectedUserId]')).toContain('Number.isSafeInteger(id) && id > 0');
    const handlers: string[] = [];
    function visit(node: ts.Node) {
      if (ts.isJsxAttribute(node) && node.name.getText(pageAst) === 'onClick' && node.initializer?.getText(pageAst).includes('setMainTab')) handlers.push(node.initializer.getText(pageAst));
      ts.forEachChild(node, visit);
    }
    visit(main);
    expect(handlers).toEqual(['{() => setMainTab(key)}']);
    expect(declaration('refresh')).not.toContain('setSelectedUserId');
    for (const name of ['ai', 'usdFx', 'usdtFx', 'rates']) expect(declaration(name)).not.toContain('selectedUserId');
  });

  it('实际 AI 组件绑定data/loading/error、共享refresh重试、rates及fx加载且只有AI分支渲染', () => {
    const nodes: ts.JsxSelfClosingElement[] = [];
    function visit(node: ts.Node) {
      if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(pageAst) === 'Ledger37AiProjects') nodes.push(node);
      ts.forEachChild(node, visit);
    }
    visit(main);
    expect(nodes).toHaveLength(1);
    expect(compact(nodes[0].getText(pageAst))).toBe('<Ledger37AiProjectsdata={ai.data}isPending={ai.isPending}errorMessage={ai.error?.message}onRetry={refresh}rates={rates}fxIsFetching={fxIsFetching}/>');
    expect(ts.isConditionalExpression(nodes[0].parent)).toBe(true);
    const parent = nodes[0].parent as ts.ConditionalExpression;
    expect(compact(parent.condition.getText(pageAst))).toBe("r1Dimension==='projects'");
    expect(parent.whenTrue).toBe(nodes[0]);
    expect(compact(parent.whenFalse.getText(pageAst))).toBe('<Ledger37AiOwnershipdimension={r1Dimension}data={ownership.data}isPending={ownership.isPending}errorMessage={ownership.error?.message}onRetry={refresh}rates={rates}fxIsFetching={fxIsFetching}/>');
  });

  it('真实视图 guard 拒绝代看/readonly；普通角色不包含在 enabled 管理员白名单', () => {
    const real = pageAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'realView')!;
    const source = real.getText(pageAst);
    expect(source).toContain("!params.has('viewAs')");
    expect(source).toContain("sessionStorage.getItem('view-as-user-id') === null");
    expect(source).toContain("!['1', 'true'].includes(params.get('readonly') ?? '')");
    expect(compact(declaration('ledger'))).toContain('enabled:!!auth.data?.id&&Number(params.id)===37&&realView()');
    expect(compact(declaration('denied'))).toContain('Number(params.id)!==37||!realView()');
    expect(compact(declaration('denied'))).toContain('!!ledger.data&&!enabled');
    expect(pageText).toContain('此页面仅供 37 号账本真实管理员查看，请退出用户代看后进入。');
    expect(declaration('enabled')).not.toMatch(/super_admin|['"]member['"]|['"]ai['"]/);
  });

  it('展示与换算纯代码不依赖业务server、DB、网络或即时行情，不引入强平规则', () => {
    for (const path of [componentPath, new URL('../client/src/lib/ledger37-ai-project-display.ts', import.meta.url),
      new URL('../shared/ledger37-ai-project-stats.ts', import.meta.url), new URL('../shared/ledger37-ai-project-cny.ts', import.meta.url)]) {
      const source = readFileSync(path, 'utf8');
      const ast = ts.createSourceFile(path.pathname, source, ts.ScriptTarget.Latest, true, path.pathname.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const imports = ast.statements.filter(ts.isImportDeclaration).map(node => (node.moduleSpecifier as ts.StringLiteral).text);
      expect(imports).not.toEqual(expect.arrayContaining([expect.stringMatching(/server\/|(?:^|\/)db(?:\.|$)|routers|_core\/index|trpc|mysql|drizzle/)]));
      expect(source).not.toMatch(/fetch\s*\(|latestPrice|participationRatio|currentMarketValue|强平|强制平仓|liquidation/i);
    }
  });
});
