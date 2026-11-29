import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import type { StockTransferClosure } from '../shared/stock-participation-transfer';
import * as instruments from '../shared/portfolio-instruments';
import * as downside from '../shared/stock-lot-downside';
import { aggregateFrozenStockSaleAmounts } from './stock-sale-fx-locks';
import { aggregateTransferClosuresByParticipation, frozenTransferredParticipationAmounts } from './shared/stock-transfer-portfolio';
import { stockTransferRecipientEntryProof } from './shared/stock-transfer-history';
import { stockUserDownsideRules, isStockUserDownsideExemptSelection } from './shared/stock-user-tag-downside';

// Execute current production function bodies without importing the business entry point or DB.
const source = readFileSync(new URL('./ledger-stock-portfolio.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('transfer-integration.ts', source, ts.ScriptTarget.Latest, true);
function load(names: string[], dependencies: Record<string, unknown>) {
  const text = names.map(name => {
    const node = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
    if (!node) throw new Error(`missing production function: ${name}`);
    return node.getText(ast).replace(/^export\s+/, '');
  }).join('\n');
  const js = ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  return new Function(...Object.keys(dependencies), `${js}\nreturn {${names.join(',')}};`)(...Object.values(dependencies));
}
const closure: StockTransferClosure = {
  id: 1, transferId: 1, participationId: 1, recipientParticipationId: 2, lotId: 5,
  fromUserId: 10, toUserId: 20, quantity: 40, entryPrice: 100, transferPrice: 90,
  countedTransferPrice: 95, entryCountedOffset: 0, rawRealizedPnl: 400, countedRealizedPnl: 200,
  rawRealizedPnlCny: 2800, countedRealizedPnlCny: 1400, currency: 'USD', fxRate: 7,
  fxAsOf: '2026-11-29T09:59:00.000Z', effectiveAt: '2026-11-29T10:00:00.000Z', settlementDate: '2026-11-30',
};
function deps(extra: Record<string, unknown> = {}) {
  const wallClock = (value: string) => value?.includes('Z') || value?.includes('+08:00') ? value : `${value?.replace(' ', 'T')}+08:00`;
  const transferEntry = load(['transferParticipationEntryAt'], { stockTransferRecipientEntryProof,
    calendarSourceNumber: Number, normalizeStoredDate: (value: string) => value?.slice(0,10) || null,
    toBeijingWallClockIso: wallClock }).transferParticipationEntryAt;
  return { ...instruments, ...downside, STOCK_LEDGER_ID: 37, EPSILON: 1e-8, STOCK_TRADE_FEE_RATE: .001,
    stockCurrency: instruments.portfolioCurrency, calendarSourceNumber: Number, numberValue: Number,
    aggregateFrozenStockSaleAmounts, aggregateTransferClosuresByParticipation, frozenTransferredParticipationAmounts,
    isR1StockSaleFxScope: () => true, readStockTransferClosures: async () => [closure],
    readStockSaleFxLocks: async () => new Map(), readStockLotDownsideRules: async () => [],
    readUserTagDownsideOverrides: async () => [], readStockLotDownsideSales: async () => [],
    readStockLotDownsideMemberEpochs: async () => [], isStockUserDownsideExemptSelection: () => false,
    stockUserDownsideRules: () => [], resolvedDownsideMemberOffset: () => 0,
    countedDownsideSalePrice: (_rules: unknown, _lot: unknown, price: number) => price,
    toBeijingWallClockIso: wallClock, transferParticipationEntryAt: transferEntry,
    portfolioRemainingQuantity: (_symbol: string, initial: number, used: number) => initial - used,
    portfolioQuantityExceeds: (_symbol: string, value: number) => value > 1e-8,
    stockObservationTableExists: async () => false, hasStockLotTransfers: async () => true,
    ...extra,
  };
}
afterEach(() => vi.restoreAllMocks());

describe('转让冻结收益接入真实核心读函数（纯离线）', () => {
  it.each([false, true])('保存CNY冻结结果不跟随今日FX，counted=%s', async counted => {
    const conn = { execute: vi.fn(async () => [[]]) };
    const subject = load(['readFrozenParticipationAmounts'], deps());
    const result = await subject.readFrozenParticipationAmounts(conn, 90250, 10, counted, [], [], [closure]);
    expect(result.get(1)).toMatchObject({ realizedPnlCny: counted ? 1400 : 2800, buyValueCny: 28000, fxLocked: true });
    expect(conn.execute).toHaveBeenCalledOnce();
  });
  it('真实卖出外币缺锁仍未知，不能被已锁转让收益掩盖', async () => {
    const conn = { execute: vi.fn(async () => [[{ participation_id: 1, sell_event_id: 12, lot_id: 5,
      user_id: 10, quantity: 20, entry_price: 100, sale_price: 80, symbol: 'AAPL', start_date: '2026-11-01',
      assigned_at: '2026-11-01 12:00:00', actual_traded_at: '2026-11-28 12:00:00' }]]) };
    const subject = load(['readFrozenParticipationAmounts'], deps());
    const result = await subject.readFrozenParticipationAmounts(conn, 90250, 10, false, [], [], [closure]);
    expect(result.get(1).realizedPnlCny).toBeNull();
    expect(result.get(1).fxLocked).toBe(false);
  });
  it('无当前规则仍计入转让当时固定的个人口径，不退回raw差价', async () => {
    const conn = { execute: vi.fn(async () => [[]]) };
    const subject = load(['readCountedNativeParticipationAmounts'], deps());
    const result = await subject.readCountedNativeParticipationAmounts(conn, 90250, 10, [], [], [closure]);
    expect(result.get(1)).toBe(200);
  });
  it('转让收益与另一笔真实卖出收益只合计一次', async () => {
    const conn = { execute: vi.fn(async () => [[{ participation_id: 1, sell_event_id: 12, lot_id: 5,
      user_id: 10, quantity: 20, entry_price: 100, sale_price: 80, symbol: 'AAPL', start_date: '2026-11-01',
      assigned_at: '2026-11-01 12:00:00', actual_traded_at: '2026-11-28 12:00:00' }]]) };
    const subject = load(['readCountedNativeParticipationAmounts'], deps());
    const result = await subject.readCountedNativeParticipationAmounts(conn, 90250, 10, [], [], [closure]);
    expect(result.get(1)).toBe(600);
  });
  it('没有转让和规则时保留旧的空map早退，不额外查真实销售', async () => {
    const conn = { execute: vi.fn(async () => { throw new Error('unneeded query'); }) };
    const subject = load(['readCountedNativeParticipationAmounts'], deps());
    expect((await subject.readCountedNativeParticipationAmounts(conn, 90250, 10, [], [], [])).size).toBe(0);
    expect(conn.execute).not.toHaveBeenCalled();
  });
});

describe('转后卖出不能重配或把已转出数量再次平仓', () => {
  function saleConnection() {
    const writes: Array<{ sql: string; values: unknown[] }> = [];
    const conn = { execute: vi.fn(async (sql: string, values: unknown[] = []) => {
      if (sql.includes('FROM ledger_stock_lots l')) return [[{ id: 5, symbol: 'AAPL', unit_cost: 100, opened_at: '2026-11-01' }]];
      if (sql.includes('FROM ledger_members')) return [[{ userId: 10 }, { userId: 20 }]];
      if (sql.includes('FROM ledger_stock_lot_participations')) return [[
        { id: 1, user_id: 10, allocated_quantity: 100, remaining_quantity: 60, entry_price: 100 },
        { id: 2, user_id: 20, allocated_quantity: 40, remaining_quantity: 40, entry_price: 90 },
      ]];
      throw new Error(`unapproved SQL: ${sql}`);
    }) };
    return { conn, writes };
  }
  const params = { ledgerId: 37, categoryId: 90250, lotId: 5, closingQuantity: 100, createdBy: 28,
    memberShares: [{ userId: 10, percentage: 60 }, { userId: 20, percentage: 40 }] };
  it('按真实剩余份额确认即可结清，保留source和receiver所有ID/基准，不执行旧覆盖', async () => {
    const s = saleConnection(), subject = load(['syncStockLotMemberSharesForSale'], deps());
    await subject.syncStockLotMemberSharesForSale(s.conn, params);
    expect(s.conn.execute.mock.calls.every(([sql]) => sql.trim().startsWith('SELECT'))).toBe(true);
  });
  it.each([[70,30], [100,0], [0,100]])('拒绝比例重配 %s/%s 且无任何写入', async (a,b) => {
    const s = saleConnection(), subject = load(['syncStockLotMemberSharesForSale'], deps());
    await expect(subject.syncStockLotMemberSharesForSale(s.conn, { ...params,
      memberShares: [{ userId: 10, percentage: a }, { userId: 20, percentage: b }] })).rejects.toThrow('份额转让');
    expect(s.conn.execute.mock.calls.every(([sql]) => sql.trim().startsWith('SELECT'))).toBe(true);
  });
  it('转后全售只关闭source余60与receiver40，不关闭已经转出的40', async () => {
    const writes: Array<{ sql: string; values: unknown[] }> = [];
    const conn = { execute: vi.fn(async (sql: string, values: unknown[] = []) => {
      if (sql.includes('FROM ledger_stock_events')) return [[{ actual_traded_at: '2026-11-29 18:30:00' }]];
      if (sql.includes('SELECT id, remaining_quantity')) return [[{ id: 1, remaining_quantity: 60 }, { id: 2, remaining_quantity: 40 }]];
      if (/^(INSERT|UPDATE)/.test(sql.trim())) { writes.push({sql, values}); return [{affectedRows:1}]; }
      throw new Error(`unexpected ${sql}`);
    }) };
    const subject = load(['closeLotParticipationsFifo'], deps());
    await subject.closeLotParticipationsFifo(conn, 5, 12, 80, 100, 'AAPL', 90250);
    const closed = writes.filter(row => row.sql.startsWith('INSERT'));
    expect(closed.map(row => row.values.slice(0,3))).toEqual([[1,12,60],[2,12,40]]);
    expect(writes.some(row => /transfer|wallet|recharge/.test(row.sql))).toBe(false);
  });
  it.each(['2026-11-28 18:30:00','2026-11-29 12:00:00'])('拒绝回填到转让之前的卖出时间 %s', async time => {
    const conn = { execute: vi.fn(async (_sql: string) => [[{actual_traded_at:time}]]) };
    const subject = load(['closeLotParticipationsFifo'], deps());
    await expect(subject.closeLotParticipationsFifo(conn,5,12,80,100,'AAPL',90250)).rejects.toThrow('不能早于');
    expect(conn.execute.mock.calls.every(([sql]:[string]) => sql.trim().startsWith('SELECT'))).toBe(true);
  });
  it('真实卖出后的收益快照按receiver90而不是source100起算', async () => {
    const writes: unknown[][] = [];
    const conn = { execute: vi.fn(async (sql: string, values: unknown[] = []) => {
      if (sql.includes('SELECT l.id, l.symbol')) return [[{id:5,symbol:'AAPL',initial_quantity:100,unit_cost:100,opening_fee:0}]];
      if (sql.includes('SELECT c.participation_id')) return [[
        {participation_id:1,user_id:10,closed_quantity:60,entry_price:100,member_name:'Source'},
        {participation_id:2,user_id:20,closed_quantity:40,entry_price:90,member_name:'Recipient'},
      ]];
      if (sql.includes('SELECT ledger_id,category_id')) return [[{ledger_id:37,category_id:90250}]];
      if (sql.trim().startsWith('INSERT INTO ledger_stock_sale_profit_allocations')) {writes.push(values);return [{affectedRows:1}];}
      throw new Error(sql);
    }) };
    const subject = load(['saveStockSaleProfitAllocations'], deps());
    await subject.saveStockSaleProfitAllocations(conn, {lotId:5,sellEventId:12,quantity:100,salePrice:80,sellFee:0,createdBy:28});
    expect(writes.map(row => [row[2],row[7]])).toEqual([[1,1200],[2,400]]);
  });
});

it('真实核心读/写入口使用独立转让保护，未在查询路由或保存处理器安装结构', () => {
  const router = readFileSync(new URL('./routers.ts', import.meta.url),'utf8');
  for (const name of ['previewStockParticipationTransfer','createStockParticipationTransfer','getStockParticipationTransfers']) {
    const from = router.indexOf(`${name}: protectedProcedure`);
    const fragment = router.slice(from, router.indexOf('}),',from)+3);
    expect(from).toBeGreaterThan(0); expect(fragment).toContain('z.literal(37)'); expect(fragment).toContain('.strict()');
  }
  expect(router).not.toContain('await installStockTransferSchema');
  for (const name of ['setStockLotObservation','setStockLotParticipation','updateStockTagBuy','cancelStockTagBuy','updateStockTagSale','voidStockTagEvent']) {
    const node = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name)!;
    expect(node.getText(ast)).toContain('assertStockTransferAllocationMutable');
  }
});

describe('承接段自己的规则和转让价接入真实卖出/实时偏移', () => {
  const rule: downside.StockLotDownsideRule = { ledgerId:37, categoryId:90250, lotId:5, userId:28,
    version:1, enabled:true, thresholdPrice:95, downsidePercent:0, startDate:'2026-11-01',
    effectiveAt:'2026-11-01T00:00:00+08:00', baselineRawPrice:100, baselineCountedPrice:100,
    baselineStatus:'ready', baselineSource:'opening', holdingStartAt:'2026-11-01T00:00:00+08:00', currency:'USD' };
  it.each([90,80,96])('没有历史报价仍从承接价90开始，当前价%s不继承源100的收益', price => {
    const subject = load(['resolvedDownsideMemberOffset'], deps({ historicalDownsideEvidence:new WeakMap(),
      isStockUserDownsideExemptSelection }));
    const offset = subject.resolvedDownsideMemberOffset({ lotId:5, participationId:2, symbol:'AAPL',
      assignedAt:closure.effectiveAt, startDate:'2026-11-29', entryRawPrice:90, transferEntryAt:closure.effectiveAt,
      rules:[rule], epochs:[], asOf:'2026-11-30T15:05:00+08:00' });
    expect(offset).toBe(5);
    const value = downside.valueStockLotDownside({ lotId:5, quantity:40, entryPrice:90, rawPrice:price,
      rules:[rule], asOf:'2026-11-30T15:05:00+08:00', direction:'counterparty', entryCountedOffset:offset });
    expect(value.countedFloatingPnl).toBe(price > 95 ? (95-price)*40 : 0);
  });
  it('接收人豁免不复制源规则或偏移，真实卖出收益按90到80计算', async () => {
    const overrides = [{ ledgerId:37 as const, categoryId:90250, targetUserId:20, version:1,
      mode:'exempt' as const, createdAt:'2026-11-01T00:00:00.000Z', actorUserId:28 }];
    const conn = { execute:vi.fn(async (_sql:string) => [[{ participation_id:2, sell_event_id:12,
      quantity:40, sale_price:80, entry_price:90, allocated_quantity:40, lot_id:5, user_id:20, symbol:'AAPL',
      start_date:'2026-11-29', assigned_at:'2026-11-29 18:00:00', actual_traded_at:'2026-11-30 18:00:00' }]]) };
    const subject = load(['resolvedDownsideMemberOffset','readCountedNativeParticipationAmounts'], deps({
      historicalDownsideEvidence:new WeakMap(), stockUserDownsideRules, isStockUserDownsideExemptSelection,
    }));
    const result = await subject.readCountedNativeParticipationAmounts(conn,90250,20,[rule],overrides,[closure]);
    expect(result.get(2)).toBe(400);
  });
  it('接收人遵循自己的既有规则，真实卖出不需要历史报价且不继承源转前差价', async () => {
    const conn = { execute:vi.fn(async (_sql:string) => [[{ participation_id:2, sell_event_id:12,
      quantity:40, sale_price:80, entry_price:90, allocated_quantity:40, lot_id:5, user_id:20, symbol:'AAPL',
      start_date:'2026-11-29', assigned_at:'2026-11-29 18:00:00', actual_traded_at:'2026-11-30 18:00:00' }]]) };
    const subject = load(['resolvedDownsideMemberOffset','readCountedNativeParticipationAmounts'], deps({
      historicalDownsideEvidence:new WeakMap(), stockUserDownsideRules, isStockUserDownsideExemptSelection,
      countedDownsideSalePrice:(rules:downside.StockLotDownsideRule[],lot:number,price:number,at:string) =>
        downside.countedStockLotPrice(price,downside.selectStockLotDownsideRule(rules,lot,at)),
    }));
    const result = await subject.readCountedNativeParticipationAmounts(conn,90250,20,[rule],[],[closure]);
    expect(result.get(2)).toBe(0);
  });
});
