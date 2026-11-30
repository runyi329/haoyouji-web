import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import React from 'react';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import * as instruments from '../shared/portfolio-instruments';
import * as counted from '../client/src/components/StockTagCountedSummary';
import { isR1StockPresentationScope } from '../shared/r1-stock-presentation';
import { buildStockMemberRealizedLots, hasStockCustomerActivity, stockRealizedValueCny } from '../shared/stock-realized-portfolio';
import { summarizeStockCustomerPnl } from '../shared/stock-customer-pnl';
import { mapStockTagDailySnapshots } from '../client/src/lib/stock-tag-daily-snapshots';
import { stockOverviewSettlementDisplay } from '../client/src/lib/stock-overview-settlement-display';

// Execute actual AST-selected expressions/function bodies and real React trees.
// Inert hooks/leaf UI only: no app backend, HTTP, database, configuration or writes.
const pageSource = readFileSync(new URL('../client/src/pages/StockTagPortfolio.tsx', import.meta.url), 'utf8');
function actual(source: string, name: string, scope: Record<string, any> = {}): any {
  const ast = ts.createSourceFile('actual.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let code = '';
  function visit(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) code = node.getText(ast).replace(/^export\s+(default\s+)?/, '');
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name && node.initializer) code = node.initializer.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  if (!code) throw new Error(`Missing actual R1 expression/function: ${name}`);
  const js = ts.transpileModule(`const result = ${code.replaceAll('import.meta.env.DEV', 'false')};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React },
  }).outputText;
  return new Function('React', ...Object.keys(scope), `${js}; return result;`)(React, ...Object.values(scope));
}
function nodes(tree: any): any[] {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return React.isValidElement(tree) ? [tree, ...nodes((tree.props as any).children)] : [];
}
function text(tree: any): string {
  if (Array.isArray(tree)) return tree.map(text).join('');
  if (tree == null || typeof tree === 'boolean') return '';
  return React.isValidElement(tree) ? text((tree.props as any).children) : String(tree);
}
function find(tree: any, predicate: (node: any) => boolean): any {
  const node = nodes(tree).find(predicate);
  if (!node) throw new Error('Missing actual rendered R1 element');
  return node;
}
function expand(tree: any): any {
  if (Array.isArray(tree)) return tree.map(expand);
  if (!React.isValidElement(tree)) return tree;
  const element = tree as any;
  if (typeof element.type === 'function') return expand(element.type(element.props));
  return React.cloneElement(element, element.props, expand(element.props.children));
}
function hooks() {
  const state: any[] = []; let cursor = 0;
  return { reset: () => { cursor = 0; }, useState: (initial: any) => {
    const slot = cursor++;
    if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial;
    return [state[slot], (value: any) => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }];
  } };
}
const helperNames = ['normalizeCurrency', 'money', 'signedMoney', 'formatQuantity', 'formatDateTime', 'daysSinceBeijingDate', 'formatMonthDay', 'memberClosedHoldingDays', 'formatQuoteUpdate', 'formatCompactQuoteUpdate', 'localInputTime', 'buildCryptoAwareMemberRealizedLots', 'memberHoldingOrbVisual'];
function pageHarness(participantView = true) {
  const pageHooks = hooks(), writes = vi.fn(() => { throw new Error('Offline regression must not mutate'); });
  const positions = [{ symbol: 'AAPL', stockName: '苹果', currency: 'USD', marketPrice: 12, lots: [
    { id: 11, quantity: 100, unitCost: 10, openedAt: '2026-11-01T02:00:00Z', countedMarketValue: 1300, countedFloatingPnl: 100 },
    { id: 12, quantity: 200, unitCost: 20, openedAt: '2026-11-02T02:00:00Z', countedMarketValue: 2100, countedFloatingPnl: -300 },
  ] }];
  const participations = [
    { id: 1, userId: 901, lotId: 11, symbol: 'AAPL', stockName: '苹果', quantity: 6, remainingQuantity: 6, allocatedQuantity: 10, entryPrice: 10, floatingPnl: -12, countedFloatingPnl: -4,
      closedQuantity: 4, closedValue: 32, realizedPnl: 8, realizedPnlCny: 50, countedRealizedPnl: 1, countedRealizedPnlCny: 10, closedBuyValueCny: 250, closedSellValueCny: 200, closedFxLocked: true,
      startDate: '2026-11-01', openedAt: '2026-11-01', closedAt: '2026-11-10' },
    { id: 2, userId: 901, lotId: 12, symbol: 'AAPL', stockName: '苹果', quantity: 2, remainingQuantity: 2, allocatedQuantity: 2, entryPrice: 20, floatingPnl: 16, countedFloatingPnl: 6,
      closedQuantity: 0, closedValue: 0, realizedPnl: 0, startDate: '2026-11-02', openedAt: '2026-11-02' },
  ];
  const closedLots = [{ participationId: 1, lotId: 11, symbol: 'AAPL', stockName: '苹果', soldAt: '2026-11-10', startDate: '2026-11-01', soldQuantity: 4,
    unitCost: 10, sellPrice: 8, buyValue: 40, sellValue: 32, realizedPnl: 8, buyValueCny: 250, sellValueCny: 200, realizedPnlCny: 50, fxLocked: true }];
  const accountClosed = [{ ...closedLots[0], sellEventId: 81, accountNetProfit: 5, accountNetProfitCny: 35, countedAccountNetProfit: 1, countedAccountNetProfitCny: 7 }];
  const memberData: any = { viewerUserId: 901, positions: [{ symbol: 'AAPL', lots: participations }], participations, closedLots, history: [],
    summary: { costValue: 700, marketValue: 686, floatingPnl: 14, realizedPnl: 10, totalPnl: 24 } };
  const publicData: any = { positions, summary: { usdtCnyRate: null } };
  const accountData: any = { positions, canEdit: true, viewerUserId: 901, soldLots: accountClosed, realizedLots: accountClosed, history: [],
    summary: { costValue: 35000, marketValue: 33600, floatingPnl: -1400, realizedPnl: 7, totalPnl: -1393 } };
  const matrix = { members: [{ userId: 901, name: '成员甲' }], lots: positions[0].lots.map(lot => ({ ...lot, symbol: 'AAPL', participations: participations.filter(row => row.lotId === lot.id) })) };
  const queries: Record<string, any> = { getStockTagPortfolio: accountData, getStockTagPublicPortfolio: publicData, getMyStockTagParticipantPortfolio: memberData,
    getStockTagDailySnapshots: [], getStockLotParticipationMatrix: matrix };
  const calls: Record<string, any[]> = {};
  const scope: Record<string, any> = { ...instruments, ...counted, instrumentCurrency: instruments.portfolioCurrency, isR1StockPresentationScope,
    summarizeStockCustomerPnl, hasStockCustomerActivity, buildStockMemberRealizedLots, stockRealizedValueCny, mapStockTagDailySnapshots,
    useState: pageHooks.useState, useAuth: () => ({ user: { id: 901, name: '成员甲' } }), eventLabels: {}, eventTone: {},
    trpc: { useUtils: () => ({}), stock: { getUsdCnyRate: { useQuery: () => ({ data: { success: true, rate: 7 } }) } }, ledger: {},
      searchManualStocks: { useQuery: () => ({ data: { results: [] } }) } } };
  for (const [name, data] of Object.entries(queries)) scope.trpc.ledger[name] = { useQuery: (input: any, options: any) => {
    (calls[name] ??= []).push({ input, options }); return { data, isLoading: false, error: null };
  } };
  for (const name of ['correctStockTagEvent', 'updateStockTagLotNote']) scope.trpc.ledger[name] = { useMutation: () => ({ mutate: writes, mutateAsync: writes }) };
  for (const name of helperNames) scope[name] = actual(pageSource, name, scope);
  for (const name of ['ArrowLeft', 'BadgeCheck', 'ChevronDown', 'ChevronUp', 'History', 'Loader2', 'Plus', 'X', 'Button', 'Avatar', 'AvatarImage', 'AvatarFallback', 'Input', 'Label',
    'StockQuoteUpdateIndicator', 'StockCustomerProfitSummary', 'CryptoAwareObservationAccountSummary', 'CryptoAwareObservationPortfolio']) scope[name] = 'span';
  scope.StockParticipantProfitChart = 'r1-participant-chart'; scope.StockNameProfitSummary = 'r1-stock-summary';
  scope.StockTagBuyEditDialog = scope.StockTagBuyCancelDialog = () => null;
  for (const name of ['Dialog', 'Sheet', 'StockTagTradeDialog']) scope[name] = (p: any) => p.open ? React.createElement('div', null, p.children) : null;
  for (const name of ['DialogContent', 'DialogHeader', 'SheetContent', 'SheetHeader']) scope[name] = 'div';
  for (const name of ['DialogTitle', 'SheetTitle']) scope[name] = 'h2';
  const Component = actual(pageSource, 'LegacyStockTagPortfolio', scope);
  const render = () => { pageHooks.reset(); return expand(Component({ ledgerId: 37, categoryId: 90250, categoryName: 'R1', onBack: () => {}, participantView,
    presentationMode: participantView ? 'user' : 'admin', effectiveUserId: 901 })); };
  const click = (label: string) => find(render(), n => n.type === 'button' && (text(n) === label || n.props['aria-label'] === label)).props.onClick();
  const rows = () => find(render(), n => n.type === (participantView ? 'r1-participant-chart' : 'r1-stock-summary')).props.rows;
  return { render, click, rows, writes, memberData, publicData, accountData, scope, calls };
}
function chartHarness(file: 'StockParticipantProfitChart' | 'StockNameProfitSummary', input: any[]) {
  const state = hooks(), rows = Object.freeze(input.map(row => Object.freeze({ ...row })));
  const react = { ...React, useState: state.useState, useRef: (value: any) => ({ current: value }) };
  const module = { exports: {} as any };
  const menu: Record<string, any> = Object.fromEntries(['DropdownMenu', 'DropdownMenuTrigger', 'DropdownMenuContent', 'DropdownMenuRadioGroup', 'DropdownMenuRadioItem'].map(name => [name, name]));
  const source = readFileSync(new URL(`../client/src/components/${file}.tsx`, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText;
  const context = vm.createContext({ React: react, module, exports: module.exports, require: (name: string) => {
    if (name === 'react') return react;
    if (name === 'lucide-react') return { ChevronDown: 'span' };
    if (name === './StockSummaryImageDownload') return { StockSummaryImageDownload: 'download' };
    if (name === './ui/dropdown-menu') return menu;
    if (name === '@shared/portfolio-instruments') return instruments;
    throw new Error(`Unexpected offline component dependency: ${name}`);
  } });
  new vm.Script(js).runInContext(context, { timeout: 1000 });
  const render = () => { state.reset(); return module.exports.default({ rows }); };
  const choose = (filter: string) => {
    const tree = render();
    if (file === 'StockParticipantProfitChart') find(tree, n => n.props['data-profit-scope'] === filter).props.onClick();
    else find(tree, n => n.type === 'DropdownMenuRadioGroup').props.onValueChange(filter);
    return render();
  };
  const dimension = (value: string) => { find(render(), n => n.props.id === `stock-summary-${value}-tab`).props.onClick(); return render(); };
  return { render, choose, dimension, rows };
}
const chartItems = (tree: any) => nodes(tree).filter(n => n.props.role === 'listitem').map(n => n.props['aria-label']);
const chartTotal = (tree: any) => find(tree, n => n.props['aria-label']?.startsWith('合计 ')).props['aria-label'];
const titleTotal = (tree: any) => text(find(find(tree, n => n.type === 'summary'), n => n.props['aria-live'] === 'polite'));
const summaryMetrics = (tree: any) => nodes(tree).filter(n => n.props['data-summary-stock-metric'] !== undefined).map(text);

describe('R1 raw单股详情 / counted范围汇总：独立真实组件回归', () => {
  it('真实成员页面：每批持仓raw，顶部/实际账户总览保留服务端counted；单股编号弹窗不使用counted', () => {
    const h = pageHarness();
    expect(h.rows().map((row: any) => [row.pnl, row.countedPnl])).toEqual([[-84, -28], [112, 42], [50, 10]]);
    const tree = h.render();
    const totalButton = find(tree, n => n.props['aria-label'] === '查看总计计算公式');
    const totalContainer = find(tree, n => Array.isArray(n.props.children) && n.props.children.includes(totalButton));
    expect(text(totalContainer)).toContain('+¥24.00');
    const summary = actual(pageSource, 'actualAccountDisplaySummary', { tagHoldingLots: [{}, {}], memberRealizedLots: [{}],
      memberHoldingSummary: { purchaseValue: 700, marketValue: 686, positionNumbers: ['01', '02'] }, memberClosedLotsSummary: { closedCostValue: 250, closedMarketValue: 200 },
      memberTotalPnlSummary: { totalPnl: 24 }, memberStockProfitRows: h.rows() });
    expect(summary.totalPnl).toBe(24); expect(summary.currentValue).toBe(686);
    find(h.render(), n => n.props['data-member-holding-orb'] === '01').props.onClick();
    const popup = find(h.render(), n => n.props['data-member-holding-popup'] !== undefined);
    expect(text(popup)).toContain('−¥84.00'); expect(text(popup)).not.toContain('−¥28.00');
    expect(text(popup)).toContain('-20.00%'); expect(text(popup)).toContain('6 股');
    h.click('查看总计计算公式');
    const formula = find(h.render(), n => n.type === 'h2' && text(n) === '总盈亏推导');
    expect(formula).toBeDefined();
    expect(text(h.render())).toContain('+¥24.00'); expect(text(h.render())).toContain('本批浮动盈亏');
    expect(h.writes).not.toHaveBeenCalled();
    expect(h.calls.getMyStockTagParticipantPortfolio.every(call => call.input.viewAsUserId === 901)).toBe(true);
  });
  it('真实成员多批合并/进行中/结束/全部图形raw，三个范围合计counted且切换不重复', () => {
    const h = pageHarness(), chart = chartHarness('StockParticipantProfitChart', h.rows());
    expect(chartItems(chart.render())).toEqual(['苹果 +¥28.00']); expect(chartTotal(chart.render())).toBe('合计 +¥14.00');
    expect(chartItems(chart.choose('closed'))).toEqual(['苹果 +¥50.00']); expect(chartTotal(chart.render())).toBe('合计 +¥10.00');
    expect(chartItems(chart.choose('all'))).toEqual(['苹果 +¥78.00']); expect(chartTotal(chart.render())).toBe('合计 +¥24.00');
    expect(chartItems(chart.choose('active'))).toEqual(['苹果 +¥28.00']);
    const bar = find(chart.render(), n => n.props.role === 'listitem');
    expect(find(bar, n => n.props['aria-hidden'] && n.props.style?.width).props.style.width).toBe('100%');
    expect(h.memberData.closedLots[0].realizedPnlCny).toBe(50);
    h.click('历史记录');
    expect(text(find(h.render(), n => n.props['data-closed-pnl'] !== undefined))).toBe('+US$8.00');
  });
  it('真实管理员页面：账户counted总盈亏不变；同股票多批raw数量/盈亏比/饼图仍raw，整体合计counted', () => {
    const h = pageHarness(false), chart = chartHarness('StockNameProfitSummary', h.rows());
    expect(h.rows().map((row: any) => [row.pnl, row.countedPnl])).toEqual([[1400, 700], [-11200, -2100], [35, 7]]);
    expect(text(h.render())).toContain('−¥1,393.00');
    expect(titleTotal(chart.render())).toBe('−¥1,400.00');
    expect(summaryMetrics(chart.render())).toEqual(['¥35,000.00']);
    expect(text(find(chart.render(), n => n.props['data-summary-stock-quantity'] !== undefined))).toBe('300 股');
    expect(summaryMetrics(chart.dimension('pnl'))).toEqual(['−¥9,800.00']);
    expect(titleTotal(chart.render())).toBe('−¥1,400.00');
    const pie = find(chart.render(), n => n.props.role === 'img' && n.props['aria-label'].startsWith('各股票盈亏金额构成：'));
    expect(pie.props['aria-label']).toContain('苹果 −100.0%');
    expect(summaryMetrics(chart.dimension('ratio'))).toEqual(['-28.00%']);
    chart.choose('closed'); expect(summaryMetrics(chart.dimension('pnl'))).toEqual(['+¥35.00']); expect(titleTotal(chart.render())).toBe('+¥7.00');
    chart.choose('all'); expect(summaryMetrics(chart.render())).toEqual(['−¥9,765.00']); expect(titleTotal(chart.render())).toBe('−¥1,393.00');
    expect(h.writes).not.toHaveBeenCalled();
  });
  it('计入0/null/NaN只影响范围合计，不抹掉单股raw；无counted字段的调用保持原来raw合计', () => {
    for (const value of [0, null, Number.NaN]) {
      const rows = [{ stockName: '苹果', pnl: 100, countedPnl: value, status: 'active', state: 'holding', symbol: 'AAPL', lotId: 11, quantity: 2, openingValue: 200 }];
      const participant = chartHarness('StockParticipantProfitChart', rows);
      expect(chartItems(participant.render())).toEqual(['苹果 +¥100.00']);
      expect(chartTotal(participant.render())).toBe(value === 0 ? '合计 ¥0.00' : '合计 暂未估值');
      const admin = chartHarness('StockNameProfitSummary', rows);
      expect(summaryMetrics(admin.dimension('pnl'))).toEqual(['+¥100.00']);
      expect(titleTotal(admin.render())).toBe(value === 0 ? '+¥0.00' : '暂未估值');
    }
    const legacyRows = [{ stockName: '苹果', pnl: 100, status: 'active', state: 'holding', symbol: 'AAPL', lotId: 11, openingValue: 200 }];
    expect(chartTotal(chartHarness('StockParticipantProfitChart', legacyRows).render())).toBe('合计 +¥100.00');
    expect(titleTotal(chartHarness('StockNameProfitSummary', legacyRows).render())).toBe('+¥100.00');
  });
  it('R1真实视图分流只改变成员/管理员展示，owner规则不泄露给单股raw或普通用户', () => {
    const state = hooks();
    const scope = { useState: state.useState, Ledger37AiHome: 'ai', LegacyStockTagPortfolio: 'portfolio' };
    const Tabs = actual(pageSource, 'R1StockPresentationTabs', scope);
    const props = { ledgerId: 37, categoryId: 90250 };
    const context = { viewerUserId: 901, canManage: true, aiEnabled: false };
    const render = () => { state.reset(); return Tabs({ props, context }); };
    expect(find(render(), n => n.type === 'portfolio').props.participantView).toBe(false);
    find(render(), n => n.props.role === 'tab' && text(n) === '用户').props.onClick();
    expect(find(render(), n => n.type === 'portfolio').props.participantView).toBe(true);
    expect(find(render(), n => n.type === 'portfolio').props.effectiveUserId).toBe(901);
    state.reset();
    const member = Tabs({ props, context: { ...context, canManage: false } });
    expect(nodes(member).filter(n => n.props.role === 'tab')).toHaveLength(0);
    expect(find(member, n => n.type === 'portfolio').props.participantView).toBe(true);
  });
  it('真实overview构造直接传入counted settlementSummary，首页R1累计/日收益不使用rawSummary或单股raw', async () => {
    const backendSource = readFileSync(new URL('../server/ledger-stock-portfolio.ts', import.meta.url), 'utf8');
    const homeSource = readFileSync(new URL('../client/src/pages/LedgerDetailAA.tsx', import.meta.url), 'utf8');
    const snapshot = { snapshotDate: '2026-11-30', totalPnl: 24, dailyPnl: 3, ready: true, dailyPnlReady: true };
    const settlementSummary = { confirmedTotalPnl: 24, confirmedAsOf: '2026-11-30', totalPnl: 24,
      expectedDate: '2026-11-30', settlementPolicy: 'stock-trading-day', latestSnapshot: snapshot };
    const portfolio = { isEligible: true, startDate: '2026-11-01', settlementSummary, dailySnapshots: [snapshot],
      rawSummary: { totalPnl: 78, floatingPnl: 28 }, summary: { totalPnl: 24, floatingPnl: 14 } };
    const build = actual(backendSource, 'buildMyStockTagOverview', {
      STOCK_LEDGER_ID: 37, beijingDate: () => '2026-11-30',
      getDbConnection: async () => ({ execute: async () => [[{ id: 90250, name: 'R1' }]] }),
      readR1StockPresentationState: async () => ({ categoryName: 'R1', context: { canManage: false } }),
      getCachedMemberStockPortfolio: async () => portfolio,
    });
    const overview = await build({ ledgerId: 37, userId: 901 });
    expect(overview[0].summary).toBe(settlementSummary);
    expect(overview[0].summary.totalPnl).toBe(24);
    expect(overview[0].points[0].pnl).toBe(24);
    const tag = { name: 'R1', isStockPortfolio: true, stockSettlementSummary: overview[0].summary,
      stockSettlementPoints: overview[0].points, ordinaryDownside: undefined };
    const stockDisplay = actual(homeSource, 'stockDisplay', { tag, stockOverviewSettlementDisplay,
      stockFocusDate: '2026-11-30', latestCryptoPortfolioSnapshotDate: () => '2026-11-30',
      _effectivePoints: [{ pnl: 78 }], pnlCutoffDate: null });
    expect(actual(homeSource, 'latestPnl', { stockDisplay, ordinaryDownside: undefined, _latestPoint: { pnl: 78 } })).toBe(24);
    expect(actual(homeSource, 'todayPnl', { tag, stockDisplay })).toBe(3);
    expect(portfolio.rawSummary.totalPnl).toBe(78);
  });
});
