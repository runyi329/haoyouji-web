import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as instruments from '../shared/portfolio-instruments';
import * as policy from '../shared/crypto-portfolio-policy';
import * as sessions from '../shared/stock-market-session';
import * as downside from '../shared/stock-lot-downside';
import type { StockTransferClosure } from '../shared/stock-participation-transfer';
import { marketDateFromTimestamp, marketSessionDateFromBeijingTradeTimestamp } from './stock-unified-close-quotes';
import { validateCryptoSavedUsdAnchor } from './crypto-portfolio-usd-anchor';
import { buildMemberStockCalendar, type MemberCalendarSnapshot } from './shared/stock-member-calendar';
import { cryptoPortfolioStockAnchor, type CryptoCalendarHistory, type CryptoCalendarQuote } from './shared/crypto-portfolio-calendar';
import { stockTransferHistoryIndex } from './shared/stock-transfer-history';
import { stockUserDownsideRules, isStockUserDownsideExemptSelection } from './shared/stock-user-tag-downside';

// Extract the current production function bodies; importing settlement/DB/routers is forbidden here.
const source = readFileSync(new URL('./crypto-portfolio-settlement.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('legacy-baseline-production.ts', source, ts.ScriptTarget.Latest, true);
function actualFunctions(dependencies: Record<string, unknown>) {
  const names = ['missingTable', 'sourceNumber', 'wallIso', 'sourceDate', 'readHistory', 'savedUsdFx', 'legacyBaseline'];
  const text = names.map(name => {
    const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name
      || ts.isVariableStatement(n) && n.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name));
    if (!node) throw new Error(`missing production declaration: ${name}`);
    return node.getText(ast).replace(/^export\s+/, '');
  }).join('\n');
  const js = ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  return new Function(...Object.keys(dependencies), `${js}\nreturn {readHistory,legacyBaseline};`)(...Object.values(dependencies)) as {
    readHistory(conn: OfflineConnection, categoryId: number): Promise<History>;
    legacyBaseline(conn: OfflineConnection, categoryId: number, activationDate: string, history: History,
      quotes: CryptoCalendarQuote[]): Promise<{ snapshotDate: string; total?: MemberCalendarSnapshot; members: Record<string, MemberCalendarSnapshot> } | null>;
  };
}
type History = CryptoCalendarHistory & { transferClosures: StockTransferClosure[]; downsideRules: downside.StockLotDownsideRule[];
  downsideMemberEpochs: downside.StockLotDownsideMemberEpoch[] };
type OfflineConnection = { execute: (sql: string, params?: unknown[]) => Promise<unknown[]> };
const categoryId = 81, baselineDate = '2026-11-26', activationDate = '2026-11-27', openedDate = '2026-11-24';
const initialAssigned = `${openedDate}T08:02:00+08:00`;
function birth(effectiveAt = `${baselineDate}T15:06:00+08:00`): StockTransferClosure {
  return { id: 1, transferId: 91, participationId: 11, recipientParticipationId: 13, lotId: 1,
    fromUserId: 101, toUserId: 102, quantity: 40, entryPrice: 100, transferPrice: 80,
    countedTransferPrice: 80, entryCountedOffset: 0, rawRealizedPnl: 800, countedRealizedPnl: 800,
    rawRealizedPnlCny: 800, countedRealizedPnlCny: 800, currency: 'CNY', fxRate: 1,
    fxAsOf: `${baselineDate}T15:04:00+08:00`, effectiveAt, settlementDate: activationDate };
}
function fixture(us = false): { history: History; quotes: CryptoCalendarQuote[] } {
  const c = us ? { ...birth(), currency: 'USD' as const, fxRate: 7, rawRealizedPnlCny: 5600, countedRealizedPnlCny: 5600 } : birth();
  const symbol = us ? 'AAPL' : '600000.SH';
  return { history: { lots: [{ id: 1, symbol, initialQuantity: 120, unitCost: 100, openingFee: 0, openedDate,
    actualTradedAt: `${openedDate}T08:00:00+08:00`, registeredAt: `${openedDate}T08:01:00+08:00` }],
    participations: [
      { id: 11, lotId: 1, userId: 101, allocatedQuantity: 100, remainingQuantity: 60, entryPrice: 100,
        startDate: openedDate, pauseDate: null, assignedAt: initialAssigned, updatedAt: initialAssigned },
      { id: 12, lotId: 1, userId: 102, allocatedQuantity: 20, remainingQuantity: 20, entryPrice: 110,
        startDate: openedDate, pauseDate: null, assignedAt: initialAssigned, updatedAt: initialAssigned },
      { id: 13, lotId: 1, userId: 102, allocatedQuantity: 40, remainingQuantity: 40, entryPrice: 80,
        startDate: baselineDate, pauseDate: null, assignedAt: c.effectiveAt, updatedAt: c.effectiveAt },
    ], closures: [], sales: [], observations: [], transferClosures: [c], downsideRules: [], downsideMemberEpochs: [] },
    quotes: [{ symbol, price: 70, currency: us ? 'USD' : 'CNY', source: us ? 'unified_close_yahoo' : 'unified_close_tushare',
      priceDate: us ? '2026-11-25' : baselineDate,
      updatedAt: us ? '2026-11-25T21:00:03Z' : `${baselineDate}T15:00:03+08:00` }] };
}
function offline(history: History, options: { builder?: typeof buildMemberStockCalendar; rows?: Record<string, unknown>[]; savedTotal?: MemberCalendarSnapshot; missingFx?: boolean } = {}) {
  const execute = vi.fn(async (sql: string, params: unknown[] = []): Promise<unknown[]> => {
    if (!sql.trim().startsWith('SELECT')) throw new Error(`offline write forbidden: ${sql}`);
    expect(params.slice(0, 2)).toEqual([37, categoryId]);
    if (sql.includes('FROM ledger_stock_calendar_results')) return [options.savedTotal ? [{ payload: JSON.stringify([options.savedTotal]), payload_encoding: 'json' }] : []];
    if (sql.includes('FROM ledger_stock_unified_close_fx')) return [options.missingFx ? [] : [{ ledger_id: 37, category_id: categoryId,
      policy_version: 'cn-day-us-overnight-1505-v1', pair: 'USD/CNY', snapshot_date: baselineDate,
      usd_cny_rate: 7, source: 'sina_usdcny', as_of: `${baselineDate}T15:04:00+08:00`, locked_at: `${baselineDate}T15:05:00+08:00` }]];
    if (sql.includes('FROM ledger_stock_lots l INNER JOIN ledger_stock_events e')) return [history.lots.map(l => ({ id: l.id, symbol: l.symbol,
      initial_quantity: l.initialQuantity, unit_cost: l.unitCost, opening_fee: l.openingFee,
      actual_traded_at: `${openedDate} 14:00:00`, registered_at: `${openedDate} 14:01:00`, effective_date: openedDate }))];
    if (sql.includes('FROM ledger_stock_lot_participations p INNER JOIN')) return [options.rows ?? []];
    if (sql.includes('FROM ledger_stock_event_lot_allocations') || sql.includes('FROM ledger_stock_participation_closures')
      || sql.includes('FROM ledger_stock_lot_observations')) return [[]];
    throw new Error(`unapproved offline SQL: ${sql}`);
  });
  const readTransfers = vi.fn(async () => history.transferClosures);
  const subject = actualFunctions({ ...instruments, ...policy, ...sessions, ...downside, LEDGER_ID: 37,
    STOCK_POLICY: 'cn-day-us-overnight-1505-v1', marketDateFromTimestamp, marketSessionDateFromBeijingTradeTimestamp,
    validateCryptoSavedUsdAnchor, cryptoPortfolioStockAnchor, stockTransferHistoryIndex,
    stockUserDownsideRules, isStockUserDownsideExemptSelection, buildMemberStockCalendar: options.builder ?? buildMemberStockCalendar,
    decodeStockCalendarResult: (value: string) => JSON.parse(value), readStockTransferClosures: readTransfers,
    readStockLotDownsideRules: async () => [], readStockLotDownsideSales: async () => [], readStockLotDownsideMemberEpochs: async () => [],
  });
  return { conn: { execute }, subject, execute, readTransfers };
}
async function baseline(data = fixture(), options: Parameters<typeof offline>[1] = {}) {
  const s = offline(data.history, options);
  const before = JSON.stringify(data);
  const result = await s.subject.legacyBaseline(s.conn, categoryId, activationDate, data.history, data.quotes);
  expect(JSON.stringify(data)).toBe(before);
  expect(s.execute.mock.calls.every(([sql]) => sql.trim().startsWith('SELECT'))).toBe(true);
  return { result, ...s };
}
afterEach(() => vi.restoreAllMocks());

describe('真实 legacyBaseline：append-only receiver birth 不污染旧 scope（纯离线）', () => {
  it.each([false, true])('原source和已有recipient段仍重建旧baseline，receiver仅actual今日/start非nextday，US=%s', async us => {
    const d = fixture(us), builder = vi.fn(buildMemberStockCalendar);
    const original = structuredClone(d);
    original.history.participations = original.history.participations.filter(p => p.id !== 13).map(p => p.id === 11 ? { ...p, remainingQuantity: 100 } : p);
    original.history.transferClosures = [];
    const prior = (await baseline(original)).result!;
    const { result } = await baseline(d, { builder });
    expect(result).toEqual(prior);
    expect(result!.members['101']).toMatchObject({ ready: true, costValue: us ? 70000 : 10000, realizedPnl: 0, totalPnl: us ? 21000 : 3000 });
    expect(result!.members['102']).toMatchObject({ ready: true, costValue: us ? 15400 : 2200, totalPnl: us ? 5600 : 800, positionCount: 1 });
    expect(builder.mock.calls.flatMap(([input]) => input.participations.map(p => p.id))).toEqual([11, 12]);
    expect(builder.mock.calls[0][0].participations[0]).toMatchObject({ userId: 101, allocatedQuantity: 100, remainingQuantity: 60 });
    expect(builder.mock.calls[0][0].transferClosures).toBe(d.history.transferClosures);
  });
  it('仅新增receiver的user不被加入旧baseline，也不制造ready零', async () => {
    const d = fixture(); d.history.participations = d.history.participations.filter(p => p.id !== 12);
    const { result } = await baseline(d);
    expect(Object.keys(result!.members)).toEqual(['101']);
    expect(result!.members['102']).toBeUndefined();
  });
  it.each(['2026-11-26T15:05:00+08:00', '2026-11-26T15:06:00+08:00', '2026-11-29T10:00:00+08:00'])('effectiveAt>=旧cutoff的合法birth可排除：%s', async at => {
    const d = fixture(); d.history.transferClosures = [birth(at)];
    d.history.transferClosures[0].settlementDate = at.includes('11-29') ? '2026-11-30' : activationDate;
    d.history.participations = d.history.participations.map(p => p.id === 13 ? { ...p, startDate: policy.cryptoPortfolioBeijingDate(new Date(at)), assignedAt: at, updatedAt: at } : p);
    expect((await baseline(d)).result!.members['102']).toMatchObject({ ready: true, totalPnl: 800 });
  });
  it('effectiveAt在cutoff前，即使手填later settlement也不得排除晚更新段', async () => {
    const d = fixture(), at = '2026-11-26T15:04:59+08:00'; d.history.transferClosures = [birth(at)];
    d.history.participations = d.history.participations.map(p => p.id === 13 ? { ...p, assignedAt: at } : p);
    expect((await baseline(d)).result!.members['102']).toBeUndefined();
  });
  it('birth已经属于旧settlement时，原updatedAt>=cutoff仍拒绝whole member', async () => {
    const d = fixture(), at = '2026-11-25T15:06:00+08:00';
    d.history.transferClosures = [{ ...birth(at), settlementDate: baselineDate, fxAsOf: '2026-11-25T15:04:00+08:00' }];
    d.history.participations = d.history.participations.map(p => p.id === 13 ? { ...p, startDate: '2026-11-25', assignedAt: at } : p);
    expect((await baseline(d)).result!.members['102']).toBeUndefined();
  });
  it.each([
    ['id', { id: 14 }], ['lot', { lotId: 2 }], ['user', { userId: 101 }],
    ['allocated', { allocatedQuantity: 41 }], ['allocated within old epsilon', { allocatedQuantity: 40 + 1e-9 }],
    ['entry', { entryPrice: 81 }], ['entry within old epsilon', { entryPrice: 80 + 1e-9 }],
    ['assigned', { assignedAt: '2026-11-26T15:06:01+08:00' }], ['missing assigned', { assignedAt: null }],
    ['start', { startDate: activationDate }], ['missing start', { startDate: null }],
  ])('damaged receiver %s 不能以未来birth放过原严格guard', async (_name, patch) => {
    const d = fixture();
    d.history.lots = [...d.history.lots, { ...d.history.lots[0], id: 2 }];
    d.history.participations = d.history.participations.map(p => p.id === 13 ? { ...p, ...patch } : p);
    const badUser = 'userId' in patch ? patch.userId : 102;
    const { result } = await baseline(d);
    expect(result!.members[String(badUser)]).toBeUndefined();
  });
  it.each(['missing', 'duplicate', 'two births', 'frozen fx', 'settlement', 'quantity'])('非法或缺失closure birth=%s保留pending', async damage => {
    const d = fixture(), c = d.history.transferClosures[0];
    if (damage === 'missing') d.history.transferClosures = [];
    if (damage === 'duplicate') d.history.transferClosures = [c, c];
    if (damage === 'two births') d.history.transferClosures = [c, { ...c, id: 2, transferId: 92, participationId: 12 }];
    if (damage === 'frozen fx') c.countedRealizedPnlCny = 1;
    if (damage === 'settlement') c.settlementDate = baselineDate;
    if (damage === 'quantity') c.quantity = Number.NaN;
    expect((await baseline(d)).result!.members['102']).toBeUndefined();
  });
  it.each([null, '2026-11-26T15:05:00+08:00', '2026-11-29T16:00:00+08:00'])('旧recipient段updated=%s仍整user拒绝，合法new receiver不洗白', async updatedAt => {
    const d = fixture(); d.history.participations = d.history.participations.map(p => p.id === 12 ? { ...p, updatedAt } : p);
    const { result } = await baseline(d);
    expect(result!.members['102']).toBeUndefined(); expect(result!.members['101'].ready).toBe(true);
  });
  it('source旧段晚更新不能从未来转出获updatedAt豁免', async () => {
    const d = fixture(); d.history.participations = d.history.participations.map(p => p.id === 11 ? { ...p, updatedAt: birth().effectiveAt } : p);
    const { result } = await baseline(d);
    expect(result!.members['101']).toBeUndefined(); expect(result!.members['102'].ready).toBe(true);
  });
  it.each(['transfer', 'sell'])('receiver后来再%s不改变旧历史对象，也不损害原member baseline', async kind => {
    const d = fixture();
    d.history.participations = d.history.participations.map(p => p.id === 13 ? { ...p, remainingQuantity: 0, updatedAt: '2026-11-30T10:00:00+08:00' } : p);
    if (kind === 'transfer') {
      const c = { ...birth('2026-11-30T10:00:00+08:00'), id: 2, transferId: 92, participationId: 13, recipientParticipationId: 14,
        fromUserId: 102, toUserId: 103, entryPrice: 80, transferPrice: 60, countedTransferPrice: 60, settlementDate: '2026-11-30' };
      d.history.transferClosures.push(c);
      d.history.participations = [...d.history.participations, { ...d.history.participations[2], id: 14, userId: 103, entryPrice: 60,
        remainingQuantity: 40, startDate: '2026-11-30', assignedAt: c.effectiveAt, updatedAt: c.effectiveAt }];
    } else {
      d.history.closures = [{ participationId: 13, quantity: 40, salePrice: 60, closeDate: '2026-11-30', soldAt: '2026-11-30T10:00:00+08:00' }];
    }
    const { result } = await baseline(d);
    expect(result!.members['102']).toMatchObject({ ready: true, costValue: 2200, totalPnl: 800 });
    expect(result!.members['103']).toBeUndefined();
    expect(d.history.participations[2]).toMatchObject({ allocatedQuantity: 40, remainingQuantity: 0, updatedAt: '2026-11-30T10:00:00+08:00' });
  });
  it('非transfer旧行为不变：正常原段有baseline，任意未来start/assigned不能豁免晚更新旧lot', async () => {
    const d = fixture(); d.history.transferClosures = []; d.history.participations = d.history.participations.filter(p => p.id !== 13)
      .map(p => p.id === 11 ? { ...p, remainingQuantity: 100 } : p);
    expect((await baseline(d)).result!.members['102'].totalPnl).toBe(800);
    d.history.participations = d.history.participations.map(p => p.id === 12 ? { ...p, startDate: activationDate,
      assignedAt: `${activationDate}T08:00:00+08:00`, updatedAt: `${activationDate}T08:00:00+08:00` } : p);
    expect((await baseline(d)).result!.members['102']).toBeUndefined();
  });
  it('缺精确历史收盘或USD FX仍无可靠baseline，不用transfer证据伪造ready', async () => {
    const d = fixture(); d.quotes = [];
    expect((await baseline(d)).result!.members).toEqual({});
    const usd = fixture(true);
    expect((await baseline(usd, { missingFx: true })).result!.members).toEqual({});
  });
  it('旧total只消费derived已存对象，成员修复不覆盖或重算旧total', async () => {
    const d = fixture(); const total = (await baseline(d)).result!.members['101'];
    const savedTotal = { ...total, totalPnl: 999, costValue: 12345 };
    const { result } = await baseline(d, { savedTotal });
    expect(result!.total).toEqual(savedTotal); expect(result!.members['101'].totalPnl).toBe(3000);
  });
  it('真实readHistory保留userId/原allocatedQuantity/transferClosures，映射后可生成旧baseline', async () => {
    const d = fixture();
    const rows = d.history.participations.map(p => ({ id: p.id, lot_id: p.lotId, user_id: p.userId,
      allocated_quantity: p.allocatedQuantity, remaining_quantity: p.remainingQuantity, entry_price: p.entryPrice,
      start_date: p.startDate, pause_date: p.pauseDate,
      assigned_at: p.id === 13 ? '2026-11-26 15:06:00' : '2026-11-24 08:02:00',
      updated_at: p.id === 13 ? '2026-11-26 15:06:00' : '2026-11-24 08:02:00' }));
    const s = offline(d.history, { rows });
    const h = await s.subject.readHistory(s.conn, categoryId);
    expect(h.participations[0]).toMatchObject({ id: 11, userId: 101, allocatedQuantity: 100, remainingQuantity: 60 });
    expect(h.participations[2]).toMatchObject({ id: 13, userId: 102, allocatedQuantity: 40, startDate: baselineDate,
      assignedAt: '2026-11-26T07:06:00.000Z' });
    expect(h.transferClosures).toBe(d.history.transferClosures);
    expect(s.readTransfers).toHaveBeenCalledWith(s.conn, 37, categoryId);
    const result = await s.subject.legacyBaseline(s.conn, categoryId, activationDate, h, d.quotes);
    expect(result!.members['102']).toMatchObject({ ready: true, totalPnl: 800 });
  });
});
