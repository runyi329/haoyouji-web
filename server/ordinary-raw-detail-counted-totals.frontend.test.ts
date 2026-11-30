import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as ordinary from '../client/src/lib/ordinary-tag-downside-valuation-display';
import { nullableStockNumber, normalizeStockCalendarPoints, isCryptoPortfolioCalendarPoint } from '../client/src/lib/ledger-stock-calendar';
import { aggregateOverviewPnl, formatOverviewPnl, stockOverviewSettlementDisplay } from '../client/src/lib/stock-overview-settlement-display';
import { projectLedger37OrdinaryReturnDto, type Ledger37ReturnPresentation } from './ledger37-return-dto';

// Execute only real page AST expressions / JSX, never import the page, routers or start services.
const source = readFileSync(new URL('../client/src/pages/LedgerDetailAA.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('LedgerDetailAA.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const TODAY = '2026-11-27';
const YESTERDAY = '2026-11-26';
class RegressionDate extends Date {
  static now() { return Date.parse('2026-11-27T13:00:00.000Z'); }
}
function findNode<T extends ts.Node>(predicate: (node: ts.Node) => node is T): T {
  let found: T | undefined;
  const visit = (node: ts.Node) => {
    if (predicate(node)) found = node;
    if (!found) ts.forEachChild(node, visit);
  };
  visit(ast);
  if (!found) throw new Error('Required actual LedgerDetailAA AST node missing');
  return found;
}
function declaration(name: string) {
  return findNode((node): node is ts.VariableDeclaration => ts.isVariableDeclaration(node) && node.name.getText(ast) === name);
}
function execute(code: string, context: Record<string, unknown>): any {
  const output = ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText;
  return vm.runInNewContext(output, { React, Date: RegressionDate, ...context }, { timeout: 1000 });
}
function expression(name: string, context: Record<string, unknown>) {
  return execute(`(${declaration(name).initializer!.getText(ast)})`, context);
}
function memo(name: string, context: Record<string, unknown>) {
  const initializer = declaration(name).initializer as ts.CallExpression;
  return execute(`(${initializer.arguments[0].getText(ast)})()`, context);
}
const categories = [
  { id: 7, name: '普通A', accountingMode: 'manual_balance' },
  { id: 8, name: '普通B', accountingMode: 'manual_balance' },
  { id: 9, name: 'R1', accountingMode: 'stock_portfolio' },
];
const balances = {
  普通A: 2000, 普通A__ratio: 50, 普通A__startDate: YESTERDAY, 普通A__margin: 200,
  普通B: 1000, 普通B__ratio: 50, 普通B__startDate: YESTERDAY, 普通B__margin: 100,
  R1__ratio: 7, R1__margin: 300,
};
function point(date: string, balance: number | null, rawPnl: number | null, rawDailyPnl: number | null,
  extra: Partial<ordinary.OrdinaryDownsidePoint> = {}): ordinary.OrdinaryDownsidePoint {
  return { date, balance, pnl: 0, dailyPnl: 0, rawPnl, rawDailyPnl,
    capitalChange: 0, withdrawToDate: 0, capitalChangeToday: 0, withdrawToday: 0, ...extra };
}
function result(categoryId: number, points: ordinary.OrdinaryDownsidePoint[]): ordinary.OrdinaryDownsideCategory {
  return { categoryId, categoryName: categories.find(category => category.id === categoryId)!.name,
    status: 'ready', points, latestDate: points.at(-1)?.date ?? null, totalPnl: points.at(-1)?.pnl ?? null,
    todayPnl: points.at(-1)?.date === TODAY ? points.at(-1)!.dailyPnl : null };
}
function defaultResults() {
  return [result(7, [point(YESTERDAY, 1700, -20, -20, { capitalChange: 500, withdrawToDate: 340 }),
    point(TODAY, 1500, 100, 120, { capitalChange: 600, withdrawToDate: 400, capitalChangeToday: 100, withdrawToday: 60 })]),
  result(8, [point(YESTERDAY, 1200, -100, -100), point(TODAY, 1300, -150, -50)])];
}
const stockOverview = {
  startDate: YESTERDAY,
  summary: { costValue: 5000, marketValue: 4750, totalPnl: 250, rawTotalPnl: 9999,
    valuationDate: TODAY, confirmedTotalPnl: 250, confirmedAsOf: TODAY, expectedDate: TODAY },
  points: [
    { date: YESTERDAY, pnl: 220, totalPnl: 220, rawPnl: 8888, dailyPnl: 20, rawDailyPnl: 777,
      marketValue: 4780, previousDate: '2026-11-25', priced: true, historical: true },
    { date: TODAY, pnl: 250, totalPnl: 250, rawPnl: 9999, dailyPnl: 30, rawDailyPnl: 1111,
      marketValue: 4750, previousDate: YESTERDAY, priced: true, historical: true },
  ],
};
function page(results = defaultResults(), options: {
  ledgerId?: number; presentation?: Partial<Ledger37ReturnPresentation>;
  visible?: (name: string, date: string) => boolean; context?: Record<string, unknown>;
} = {}) {
  const ledgerId = options.ledgerId ?? 37;
  // This is the real endpoint's final member / viewAs response projection, not a direct helper fixture.
  const response = projectLedger37OrdinaryReturnDto({ ledgerId: 37, categories: results }, {
    ledgerId, canManage: false, ...options.presentation,
  });
  const ctx = {
    ...ordinary, nullableStockNumber, normalizeStockCalendarPoints, isCryptoPortfolioCalendarPoint,
    stockOverviewSettlementDisplay, aggregateOverviewPnl, formatOverviewPnl,
    ledgerId, ledgerData: { userRole: 'member' }, initialBalancesData: { balances }, categories,
    stockFocusDate: TODAY, latestCryptoPortfolioSnapshotDate: () => TODAY,
    stockTagOverviewById: new Map([[9, stockOverview]]), stockParticipantView: true,
    activeMemberTransactions: [], transactionsData: [], aaCryptoPrices: {}, tagCashFlows: {},
    capitalByTag: {}, withdrawByTag: {}, dividendByTag: {}, isMemberFacingLedgerView: true,
    getBeijingLedgerRecordToday: () => TODAY, getPrevStockTradingDay: (date: string) => date === TODAY ? YESTERDAY : '2026-11-25',
    getPrevTradingDay: () => '2026-11-25', readTagPauseHistory: () => [], isDateInTagPausePeriod: () => false,
    isR1Tag: (name: string) => name === 'R1',
    resolveMarginEntries: (_balances: unknown, name: string) => [{ coin: 'CNY', amount: balances[`${name}__margin` as keyof typeof balances], cnyValue: balances[`${name}__margin` as keyof typeof balances] }],
    ordinaryDownsideById: ordinary.buildOrdinaryDownsideScopes(ledgerId, categories, response, options.visible),
    _latestDataDate: TODAY, showPausedSummary: false, dataCellCls: 'px-1 text-center flex items-center justify-center', rowHeight: 36,
    ...options.context,
  };
  // Execute the page's actual raw map memo too; no hand-built replacement or missing-export shim.
  const ordinaryRawDisplayById = memo('ordinaryRawDisplayById', ctx);
  const full = { ...ctx, ordinaryRawDisplayById };
  const chart = memo('allTagsChartData', full);
  const rows = expression('tagData', { ...full, visibleTags: chart });
  return { response, ctx: full, chart, rows };
}
function totals(rows: any[]) {
  const totalPnlDisplay = expression('totalPnlDisplay', { tagData: rows, aggregateOverviewPnl });
  const updatedTagsData = expression('updatedTagsData', { tagData: rows, _latestDataDate: TODAY });
  const totalTodayPnl = expression('totalTodayPnl', { updatedTagsData });
  return { totalPnlDisplay, updatedTagsData, totalTodayPnl };
}
const rowCallback = findNode((node): node is ts.ArrowFunction => ts.isArrowFunction(node)
  && ts.isCallExpression(node.parent) && ts.isPropertyAccessExpression(node.parent.expression)
  && node.parent.expression.expression.getText(ast) === 'displayedTagData'
  && node.getText(ast).includes('setDailyPnlDetail('));
function actualCellCode(setter: 'setDailyPnlDetail' | 'setPnlDetailModal') {
  if (!ts.isBlock(rowCallback.body)) throw new Error('Actual overview callback body missing');
  let selected: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isArrowFunction(node) && ts.isParenthesizedExpression(node.parent)
      && ts.isCallExpression(node.parent.parent) && node.parent.parent.expression === node.parent
      && node.getText(ast).includes(`${setter}(`)) selected = node;
    if (!selected) ts.forEachChild(node, visit);
  };
  visit(rowCallback.body);
  if (!selected) throw new Error(`Actual ${setter} column IIFE missing`);
  const prefix: ts.Statement[] = [];
  for (const statement of rowCallback.body.statements) {
    if (ts.isReturnStatement(statement)) break;
    prefix.push(statement);
  }
  return `((${rowCallback.parameters.map(parameter => parameter.getText(ast)).join(', ')}) => {
    ${prefix.map(statement => statement.getText(ast)).join('\n')}
    return (${selected.getText(ast)})();
  })`;
}
function elements(node: React.ReactNode): React.ReactElement<any>[] {
  if (!React.isValidElement(node)) return [];
  const element = node as React.ReactElement<any>;
  return [element, ...React.Children.toArray(element.props.children).flatMap(elements)];
}
function clickColumn(row: any, ctx: Record<string, unknown>, setter: 'setDailyPnlDetail' | 'setPnlDetailModal') {
  const dailyCalls: any[] = [], cumulativeCalls: any[] = [], obsoleteCalls: any[] = [];
  const callback = execute(actualCellCode(setter), {
    ...ctx, displayedTagData: [row], setDailyPnlDetail: (detail: any) => dailyCalls.push(detail),
    setPnlDetailModal: (detail: any) => cumulativeCalls.push(detail), setOrdinaryPnlDetail: (detail: any) => obsoleteCalls.push(detail),
  });
  const element = callback(row, 0) as React.ReactElement;
  let stopped = 0;
  for (const child of elements(element).filter(child => typeof child.props.onClick === 'function')) {
    child.props.onClick({ stopPropagation: () => stopped++ });
  }
  return { html: renderToStaticMarkup(element), element, dailyCalls, cumulativeCalls, obsoleteCalls, stopped };
}
function actualModal(state: 'dailyPnlDetail' | 'pnlDetailModal', detail: any, ctx: Record<string, unknown>) {
  const jsx = findNode((node): node is ts.JsxExpression => ts.isJsxExpression(node)
    && Boolean(node.expression?.getText(ast).startsWith(`${state}${state === 'pnlDetailModal' ? ' !== null' : ''} && (`)));
  const code = jsx.expression!.getText(ast);
  const element = execute(`(${code})`, {
    ...ctx, [state]: detail, setDailyPnlDetail: () => {}, setPnlDetailModal: () => {},
    X: (props: Record<string, unknown>) => React.createElement('svg', props),
    OrdinaryDownsideReturnDisclosure: () => { throw new Error('Normal detail must use existing balance / cashflow / ratio template'); },
  });
  return { html: renderToStaticMarkup(element), code };
}
function summary(ctx: Record<string, unknown>, chart: any[]) {
  const start = declaration('summaryDayMap');
  const block = start.parent.parent.parent;
  if (!ts.isBlock(block)) throw new Error('Actual summary calendar IIFE block missing');
  const statements: ts.Statement[] = [];
  for (const statement of block.statements) {
    if (ts.isVariableStatement(statement) && statement.declarationList.declarations.some(item => item.name.getText(ast) === '{ year: sy, month: sm }')) break;
    statements.push(statement);
  }
  return execute(`(() => { ${statements.map(statement => statement.getText(ast)).join('\n')}
    return { summaryDayMap, ordinarySummaryPendingDates, summaryMonthMap, summaryYearMap };
  })()`, { ...ctx, allTagsChartData: chart });
}
function rowByName(rows: any[], name: string) { return rows.find(row => row.tag.name === name)!; }
const forbidden = /强平|规则|计入|派生|raw|已隐藏|threshold|remainingRatio|ruleVersion|entryCountedOffset|countedBalance/;

describe('真实成员DTO → scopes → LedgerDetailAA AST：逐行raw，主页/汇总counted', () => {
  it.each([{ canManage: false }, { canManage: true, isViewingAs: true }])('成员与管理员代看都保留raw金额，剥离规则，普通两行rawDaily非0/counted0，R1首页原counted不变：%j', presentation => {
    const results = defaultResults();
    Object.assign(results[0].points[1], { ruleVersion: 987654321, countedBalance: 765432109, entryCountedOffset: 876543210 });
    const before = JSON.stringify(results);
    const { response, ctx, chart, rows } = page(results, { presentation });
    expect(response.categories[0].points[1].rawPnl).toBe(100);
    expect(response.categories[0].points[1].rawDailyPnl).toBe(120);
    expect(JSON.stringify(response)).not.toMatch(/ruleVersion|countedBalance|entryCountedOffset/);
    expect(JSON.stringify(results)).toBe(before);
    expect(chart.map((tag: any) => tag.name)).toEqual(['R1', '普通A', '普通B']);
    expect(rowByName(rows, '普通A')).toMatchObject({ latestPnl: 100, todayPnl: 120, overviewDailyPnl: 120,
      countedLatestPnl: 0, countedTodayPnl: 0, latestBalance: 1500, prevBalance: 1700, todayCapitalChange: 100, todayWithdraw: 60 });
    expect(rowByName(rows, '普通B')).toMatchObject({ latestPnl: -150, todayPnl: -50, overviewDailyPnl: -50,
      countedLatestPnl: 0, countedTodayPnl: 0 });
    const r1 = rowByName(rows, 'R1');
    expect(r1).toMatchObject({ latestPnl: 250, todayPnl: 30, countedLatestPnl: 250, countedTodayPnl: 30 });
    expect(r1.stockDisplay.confirmedTotalPnl).toBe(250);
    const rawA = chart.find((tag: any) => tag.name === '普通A');
    expect(rawA.points.map((value: any) => [value.pnl, value.dailyPnl])).toEqual([[-20, -20], [100, 120]]);
    expect(rawA.points[1].pctInitial).toBeCloseTo(100 / 2600 * 100);
    expect(rawA.points[1].pctMargin).toBe(50);
    expect(JSON.stringify(rawA)).not.toMatch(/"(?:rawPnl|rawDailyPnl|ruleVersion|entryCountedOffset|countedBalance|thresholdAmount|remainingRatio)"/);
    const total = totals(rows);
    expect(total.totalPnlDisplay.total).toBe(250); expect(total.totalPnlDisplay.missingCount).toBe(0);
    expect(total.updatedTagsData).toHaveLength(3); expect(total.totalTodayPnl).toBe(30);
    const stats = memo('allTagsStats', ctx);
    expect(stats.totalPnl).toBe(250);
    expect(stats.perTagDetail.find((detail: any) => detail.tagName === '普通A')).toMatchObject({ tagPnl: 100,
      capitalChange: 600, effectiveInitial: 2600, tagWithdraw: 400, ratio: 0.5, latestBalance: 1500 });
    const calendar = summary(ctx, chart);
    expect(calendar.summaryDayMap.get(TODAY)).toMatchObject({ total: 30,
      tags: [{ name: 'R1', val: 30 }, { name: '普通A', val: 0 }, { name: '普通B', val: 0 }] });
    expect(calendar.summaryMonthMap.get('2026-11')).toBe(50);
    expect(calendar.ordinarySummaryPendingDates.size).toBe(0);
  });
  it('known与pending混合保留未知，raw空值不回退counted0，部分今日小计不能冒充完整合计', () => {
    const results = defaultResults();
    results[1] = { ...results[1], status: 'pending', totalPnl: null, todayPnl: null,
      points: [point(TODAY, 1300, null, null, { pnl: null, dailyPnl: null })] };
    const { ctx, chart, rows } = page(results);
    expect(rowByName(rows, '普通A').todayPnl).toBe(120);
    expect(rowByName(rows, '普通B')).toMatchObject({ latestPnl: null, todayPnl: null, countedLatestPnl: null, countedTodayPnl: null });
    const total = totals(rows);
    expect(total.totalPnlDisplay.total).toBeNull(); expect(total.totalPnlDisplay.missingCount).toBe(1);
    expect(total.totalPnlDisplay.note).toBe('待更新'); expect(total.updatedTagsData).toHaveLength(2);
    expect(total.totalTodayPnl).toBe(30); expect(total.updatedTagsData.length).toBeLessThan(rows.length);
    expect(memo('allTagsStats', ctx).totalPnl).toBeNull();
    expect(summary(ctx, chart).ordinarySummaryPendingDates.has(TODAY)).toBe(true);
    const cell = clickColumn(rowByName(rows, '普通B'), ctx, 'setDailyPnlDetail');
    expect(cell.html).toContain('待更新'); expect(cell.dailyCalls).toEqual([]);
  });
  it('raw缺失但counted真实0时保持展示未知，counted合计仍独立有效', () => {
    const results = defaultResults();
    results[1].points[1] = point(TODAY, 1300, null, null);
    const { rows } = page(results);
    expect(rowByName(rows, '普通B')).toMatchObject({ latestPnl: null, todayPnl: null, countedLatestPnl: 0, countedTodayPnl: 0 });
    expect(totals(rows).totalPnlDisplay.total).toBe(250);
    expect(totals(rows).totalTodayPnl).toBe(30);
  });
  it('昨日灰显raw但真实today null，counted旧日也不混入today；可见日期裁剪不恢复隐藏收益', () => {
    const results = defaultResults();
    results[1] = result(8, [point(YESTERDAY, 1200, -100, -100, { pnl: 15, dailyPnl: 15 })]);
    const { ctx, rows } = page(results);
    const stale = rowByName(rows, '普通B');
    expect(stale).toMatchObject({ latestPnl: -100, todayPnl: null, overviewDailyPnl: -100,
      overviewDailyDate: YESTERDAY, countedLatestPnl: 15, countedTodayPnl: null });
    const total = totals(rows);
    expect(total.totalPnlDisplay.total).toBe(265); expect(total.updatedTagsData).not.toContain(stale);
    expect(total.totalTodayPnl).toBe(30);
    const cell = clickColumn(stale, ctx, 'setDailyPnlDetail');
    expect(cell.html.toLowerCase()).toContain('color:#bdbdbd');
    expect(cell.dailyCalls[0]).toMatchObject({ todayPnl: -100, latestDate: YESTERDAY });
    const clipped = page(defaultResults(), { visible: (_name, date) => date <= YESTERDAY });
    expect(rowByName(clipped.rows, '普通A')).toMatchObject({ latestPnl: -20, todayPnl: null, countedLatestPnl: 0, countedTodayPnl: null });
    expect(clipped.chart.find((tag: any) => tag.name === '普通A').points.map((value: any) => value.date)).toEqual([YESTERDAY]);
  });
  it.each([37, 52])('未开普通规则与非37账本保留原余额资金流算法，counted字段仅复制旧值：ledger %s', ledgerId => {
    const tagCashFlows = { 普通A: { capitalEvents: [{ date: YESTERDAY, amount: 500 }, { date: TODAY, amount: 100 }],
      withdrawEvents: [{ date: YESTERDAY, amount: 340 }, { date: TODAY, amount: 60 }] },
    普通B: { capitalEvents: [], withdrawEvents: [] } };
    const activeMemberTransactions = [
      { date: YESTERDAY, records: [{ category: '普通A', type: 'income', amount: 1700 }, { category: '普通B', type: 'income', amount: 1200 }] },
      { date: TODAY, records: [{ category: '普通A', type: 'income', amount: 1500 }, { category: '普通B', type: 'income', amount: 1300 }] },
    ];
    const { ctx, rows } = page(ledgerId === 37 ? [] : defaultResults(), { ledgerId,
      context: { tagCashFlows, activeMemberTransactions, capitalByTag: { 普通A: 600 }, withdrawByTag: { 普通A: 400 } } });
    expect(ctx.ordinaryDownsideById.size).toBe(0); expect(ctx.ordinaryRawDisplayById.size).toBe(0);
    // Legacy has no entry bridge: retain the original (A + C - B - W) × ratio, not configured rawPnl.
    const legacyA = (balances.普通A + 600 - 1500 - 400) * (balances.普通A__ratio / 100);
    expect(rowByName(rows, '普通A')).toMatchObject({ latestPnl: legacyA, todayPnl: 120, countedLatestPnl: legacyA, countedTodayPnl: 120 });
    expect(rowByName(rows, '普通B')).toMatchObject({ latestPnl: -150, todayPnl: -50, countedLatestPnl: -150, countedTodayPnl: -50 });
    expect(totals(rows).totalPnlDisplay.total).toBe(legacyA - 150 + 250); expect(totals(rows).totalTodayPnl).toBe(120 - 50 + 30);
  });
});

describe('实际普通当日列click → 实际原余额/资金流/占比弹窗JSX，累计原setPnlDetailModal', () => {
  it('普通A raw当日120正红且不二乘ratio，保持原样式labels结构与现金流金额，无规则字段/专用组件', () => {
    const { ctx, rows } = page();
    const cell = clickColumn(rowByName(rows, '普通A'), ctx, 'setDailyPnlDetail');
    expect(cell.html).toContain('>120</span>'); expect(cell.html.toLowerCase()).toContain('color:#d32f2f');
    expect(cell.html).toContain('text-decoration:underline'); expect(cell.stopped).toBe(1);
    expect(cell.dailyCalls).toHaveLength(1); expect(cell.obsoleteCalls).toEqual([]);
    const detail = cell.dailyCalls[0];
    expect(detail).toMatchObject({ todayPnl: 120, latestPnl: 100, previousPnl: -20, previousBalance: 1700,
      latestBalance: 1500, capitalChange: 100, withdraw: 60, ratio: 50, latestDate: TODAY, previousDate: YESTERDAY });
    const modal = actualModal('dailyPnlDetail', detail, ctx);
    expect(modal.code).not.toContain('OrdinaryDownsideReturnDisclosure');
    for (const label of ['当日盈亏', '日度结算', '11/26 上一笔余额', '11/27 最新余额', '追加本金', '当日提现', '剔除资金流后的账户盈亏', '占比', '当日回报', '关闭']) expect(modal.html).toContain(label);
    for (const amount of ['￥1,700.00', '￥1,500.00', '+￥100.00', '−￥60.00', '+￥240.00', '× 50.00%', '+￥120.00']) expect(modal.html).toContain(amount);
    expect(modal.html).toContain('bg-white rounded-2xl shadow-xl mx-4 w-full max-w-sm');
    expect(modal.html).toContain('rounded-xl space-y-1'); expect(modal.html).toContain('aria-label="关闭当日盈亏明细"');
    expect(modal.html).not.toMatch(forbidden);
    expect(modal.html).not.toContain('+￥60.00');
  });
  it('普通B负数绿色，真实raw0仍可点击，不将0转换待更新', () => {
    const { ctx, rows } = page();
    const negative = clickColumn(rowByName(rows, '普通B'), ctx, 'setDailyPnlDetail');
    expect(negative.html).toContain('>-50</span>'); expect(negative.html.toLowerCase()).toContain('color:#388e3c');
    expect(actualModal('dailyPnlDetail', negative.dailyCalls[0], ctx).html).toContain('−￥50.00');
    const results = defaultResults(); results[1].points[1] = point(TODAY, 1200, -100, 0);
    const zeroPage = page(results), zero = clickColumn(rowByName(zeroPage.rows, '普通B'), zeroPage.ctx, 'setDailyPnlDetail');
    expect(zero.html).toContain('>0</span>'); expect(zero.html).not.toContain('待更新');
    expect(zero.dailyCalls[0].todayPnl).toBe(0);
  });
  it('首笔rawDaily与raw累计有入场桥差异时信任rawDaily，不再次乘ratio或显示累计差额×占比', () => {
    const results = defaultResults(); results[0] = result(7, [point(TODAY, 1500, 999, 120,
      { capitalChange: 600, withdrawToDate: 400, capitalChangeToday: 100, withdrawToday: 60 })]);
    const { ctx, rows } = page(results);
    const cell = clickColumn(rowByName(rows, '普通A'), ctx, 'setDailyPnlDetail');
    expect(cell.dailyCalls[0]).toMatchObject({ todayPnl: 120, latestPnl: 999, previousBalance: null });
    const html = actualModal('dailyPnlDetail', cell.dailyCalls[0], ctx).html;
    expect(html).toContain('+￥120.00'); expect(html).toContain('× 50.00%');
    expect(html).not.toContain('累计回报差额 × 占比'); expect(html).not.toMatch(forbidden);
  });
  it('累计普通点击原setPnlDetailModal，full-history资金流不依赖截断transactions或局部合计，正常模板不专用跳转', () => {
    const { ctx, rows } = page(undefined, { context: { capitalByTag: { 普通A: 999 }, withdrawByTag: { 普通A: 888 } } });
    const cell = clickColumn(rowByName(rows, '普通A'), ctx, 'setPnlDetailModal');
    expect(cell.cumulativeCalls).toHaveLength(1); expect(cell.obsoleteCalls).toEqual([]);
    expect(cell.html).toContain('>100</span>');
    const detail = cell.cumulativeCalls[0];
    expect(detail).toMatchObject({ tagName: '普通A', ratio: 50, initialBalance: 2000, capitalChange: 600,
      tagWithdraw: 400, totalPnl: 100, segments: [{ effectiveInitial: 2600, endBalance: 1500, pnl: 100 }] });
    const html = actualModal('pnlDetailModal', detail, ctx).html;
    for (const label of ['第 1 段', '初始本金', '当前本金', '最新余额', '累计提现', '盈亏统计', '占比', '本段回报', '参考押金', '关闭']) expect(html).toContain(label);
    for (const amount of ['￥2,000.00', '￥2,600.00', '￥1,500.00', '￥400.00', '× 50.00%', '+￥100.00', '￥260.00']) expect(html).toContain(amount);
    expect(html).not.toMatch(forbidden); expect(html).not.toMatch(/￥999.00|￥888.00/);
  });
  it('有暂停/重启的普通累计分段用raw端点差，不把最新累计塞进第一段', () => {
    const results = defaultResults();
    results[0] = result(7, [point('2026-11-23', 1700, 10, 10), point('2026-11-24', 1600, 30, 20),
      point(YESTERDAY, 1550, 70, 40), point(TODAY, 1500, 100, 30)]);
    const { ctx, rows } = page(results, { context: { initialBalancesData: { balances: { ...balances,
      普通A__startDate: '2026-11-23', 普通A__pauseHistory: JSON.stringify([{ pauseDate: '2026-11-24', resumeDate: YESTERDAY }]) } } } });
    const cell = clickColumn(rowByName(rows, '普通A'), ctx, 'setPnlDetailModal');
    expect(cell.cumulativeCalls[0].segments.map((segment: any) => segment.pnl)).toEqual([30, 70]);
    expect(cell.cumulativeCalls[0].totalPnl).toBe(100);
    const html = actualModal('pnlDetailModal', cell.cumulativeCalls[0], ctx).html;
    expect(html).toContain('+￥30.00'); expect(html).toContain('+￥70.00'); expect(html).toContain('合计回报');
    expect(html).not.toMatch(forbidden);
  });
});
