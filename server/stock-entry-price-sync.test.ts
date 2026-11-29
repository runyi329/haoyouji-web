import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { z } from 'zod';
import { isCryptoPortfolioSymbol, isValidCryptoPortfolioQuantity } from '../shared/portfolio-instruments';
import * as cryptoPolicy from '../shared/crypto-portfolio-policy';
import { isStockSessionDate } from '../shared/stock-market-session';
import { assertStockBuySnapshotSafe } from './stock-buy-snapshot-guard';

// Current production AST only: never import the DB-connected backend, call HTTP or write real data.
const source = readFileSync(new URL('./ledger-stock-portfolio.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('production.ts', source, ts.ScriptTarget.Latest, true);
function declaration(name: string) {
  const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name
    || ts.isVariableStatement(n) && n.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name));
  if (!node) throw new Error(`Missing production declaration ${name}`);
  return node.getText(ast);
}
const names = ['EPSILON', 'STOCK_TRADE_FEE_RATE', 'numberValue', 'normalizeStoredDate', 'toIso',
  'toBeijingWallClockIso', 'toMysqlBeijingDateTime', 'parsePortfolioActualTime', 'validateCryptoQuantity',
  'portfolioQuantityExceeds', 'stockBuySnapshotRecheck', 'updateStockTagBuy'];
type Row = Record<string, any>;
const clone = <T>(value: T): T => structuredClone(value);
function harness(options: { eventPrice?: number; crypto?: boolean; fail?: string; affectedRows?: number;
  sales?: boolean; closures?: boolean; rule?: boolean; transfer?: boolean; pause?: string | null;
  start?: string | null; observation?: boolean; secondSegment?: boolean } = {}) {
  const crypto = options.crypto !== false;
  const eventPrice = options.eventPrice ?? 70.39;
  const event: Row = { id: 72, event_type: 'buy', status: 'active', symbol: crypto ? 'CRYPTO:SOL-USDT' : 'AAPL',
    quantity: '600.00000000', execution_price: String(eventPrice), transaction_fee: '41.68800000',
    actual_traded_at: crypto ? '2026-11-29 18:38:00' : '2026-11-29T10:38:00.000Z',
    server_registered_at: crypto ? '2026-11-29 18:39:31' : '2026-11-29T10:39:31.000Z',
    settlement_effective_date: crypto ? '2026-11-30' : null, note: 'R1', created_by: 870413 };
  const lot: Row = { id: 47, symbol: event.symbol, stock_name: 'Solana', opened_event_id: 72,
    opened_at: event.actual_traded_at, initial_quantity: event.quantity, unit_cost: event.execution_price, note: 'R1' };
  const p = { id: 417, user_id: 4958140, allocated_quantity: '516.00000000', remaining_quantity: '516.00000000',
    entry_price: '70.39000000', start_date: options.start === undefined ? '2026-11-29' : options.start,
    pause_date: options.pause ?? null, assigned_at: '2026-11-29 18:41:12', assigned_by: 870413, updated_at: '2026-11-29 18:43:42' };
  const q = { ...p, id: 418, user_id: 4958141, allocated_quantity: '84.00000000', remaining_quantity: '84.00000000', entry_price: '68.00000000' };
  const original = clone({ event, lot, participations: options.secondSegment ? [p, q, { ...p, id: 419, allocated_quantity: '0.00000000', remaining_quantity: '0.00000000' }] : [p, q] });
  let pending = clone(original), committed = clone(original), audits: string[] = [], pendingAudits: string[] = [];
  const calls: Array<{ sql: string; params: any[] }> = [];
  const order: string[] = [];
  const tx = {
    beginTransaction: vi.fn(async () => { order.push('begin'); }),
    commit: vi.fn(async () => { order.push('commit'); if (options.fail === 'commit') throw new Error('FAIL_commit'); committed = clone(pending); audits = [...pendingAudits]; }),
    rollback: vi.fn(async () => { order.push('rollback'); pending = clone(original); pendingAudits = []; }),
    release: vi.fn(),
    execute: vi.fn(async (sql: string, params: any[] = []) => {
      calls.push({ sql, params });
      if (/^\s*SELECT/.test(sql)) {
        if (/FROM ledger_stock_lots WHERE/.test(sql)) return [[clone(lot)]];
        if (/FROM ledger_stock_events WHERE/.test(sql)) return [[{ ...clone(event),
          actual_traded_at_wall: '2026-11-29 18:38:00', server_registered_at_wall: '2026-11-29 18:39:31',
          effective_date_wall: event.settlement_effective_date }]];
        if (/FROM ledger_stock_event_lot_allocations/.test(sql)) return [[{ count: options.sales ? 1 : 0 }]];
        if (/FROM ledger_stock_participation_closures/.test(sql)) return [[{ count: options.closures ? 1 : 0 }]];
        if (/FROM ledger_stock_lot_participations/.test(sql)) return [clone(original.participations)];
        if (/FROM ledger_stock_lot_observations/.test(sql)) return [[{ user_id: p.user_id, quantity: 1, start_date: p.start_date }]];
        if (/crypto_activation_date/.test(sql) || /daily_snapshots/.test(sql)) return [[]];
        throw new Error(`Unexpected SELECT ${sql}`);
      }
      if (/^\s*UPDATE ledger_stock_lot_participations/.test(sql)) {
        order.push('participant');
        if (options.fail === 'participant') throw new Error('FAIL_participant');
        if (options.fail === 'cutoff') vi.setSystemTime(new Date('2026-11-30T07:05:00.000Z'));
        const row = pending.participations.find(r => r.id === params[1]);
        expect(params.slice(1, 6)).toEqual([row?.id, 47, row?.user_id, 37, 90250]);
        expect(params.slice(6)).toEqual([row?.entry_price, row?.allocated_quantity, row?.remaining_quantity, row?.start_date, row?.pause_date]);
        expect(sql).toContain('start_date <=> ? AND pause_date <=> ?');
        expect(sql.split(/\bWHERE\b/i)[0]).not.toMatch(/(?:remaining_quantity|allocated_quantity|assigned_at|start_date)\s*=/);
        if (options.affectedRows === 0) return [{ affectedRows: 0 }];
        if (!row) throw new Error('Wrong selected row');
        row.entry_price = params[0]; row.updated_at = '2026-11-29 19:00:00';
        return [{ affectedRows: 1 }];
      }
      if (/^\s*UPDATE ledger_stock_(events|lots)\b/.test(sql)) {
        const kind = /UPDATE ledger_stock_events/.test(sql) ? 'event' : 'lot'; order.push(kind);
        if (options.fail === kind) throw new Error(`FAIL_${kind}`);
        const target = kind === 'event' ? pending.event : pending.lot;
        sql.match(/SET\s+([^]*?)\s+WHERE/i)![1].split(',').forEach((field, i) => {
          const name = field.trim().match(/^(\w+)\s*=/)![1]; target[name] = params[i] instanceof Date ? params[i].toISOString() : params[i];
        });
        return [{ affectedRows: 1 }];
      }
      if (/^\s*INSERT INTO ledger_stock_events/.test(sql) && sql.includes("'note'")) {
        order.push('audit'); if (options.fail === 'audit') throw new Error('FAIL_audit');
        pendingAudits.push(params.find(v => typeof v === 'string' && v.includes('[买入订单修改]')));
        return [{ affectedRows: 1 }];
      }
      throw new Error(`Forbidden mutation ${sql}`);
    }),
  };
  const invalidate = vi.fn(() => order.push('invalidate'));
  const rebuild = vi.fn(() => order.push('rebuild'));
  const dirty = vi.fn(async () => { order.push('dirty'); if (options.fail === 'dirty') throw new Error('FAIL_dirty'); });
  const getTx = vi.fn(async () => tx);
  const context: any = { exports: {}, Date, Intl, Buffer, ...cryptoPolicy, isCryptoPortfolioSymbol, isValidCryptoPortfolioQuantity,
    isStockSessionDate, assertStockBuySnapshotSafe, beijingDate: () => '2026-11-29',
    assertStockTagAccess: async () => ({ ledgerId: 37, categoryId: 90250 }), ensureStockCalendarResultTable: vi.fn(),
    getDbTransactionConnection: getTx, readStockLotDownsideRules: async () => options.rule ? [{ lotId: 47 }] : [],
    assertStockTransferAllocationMutable: async () => { if (options.transfer) throw new Error('该持仓已有份额转让'); },
    stockObservationTableExists: async () => !!options.observation,
    markStockCalendarResultDirty: dirty, invalidateMemberStockReadCaches: invalidate, queueStockCalendarResultRebuild: rebuild };
  const js = ts.transpileModule(names.map(declaration).join('\n') + '\nglobalThis.subject = updateStockTagBuy;',
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  runInNewContext(js, context, { timeout: 1000 });
  const selection = (row = p) => ({ participationId: row.id, userId: row.user_id, expectedEntryPrice: Number(row.entry_price),
    expectedAllocatedQuantity: Number(row.allocated_quantity), expectedRemainingQuantity: Number(row.remaining_quantity),
    expectedStartDate: row.start_date || '', expectedPauseDate: row.pause_date || '' });
  const expected = { quantity: 600, executionPrice: eventPrice, actualTradedAt: '2026-11-29T10:38:00.000Z', note: 'R1' };
  const input = { ledgerId: 37, categoryId: 90250, lotId: 47, eventId: 72, quantity: 600, executionPrice: 69.48,
    actualTradedAt: expected.actualTradedAt, note: 'R1', reason: '确认个人基准', expected, userId: 870413,
    syncParticipantEntries: [selection()] };
  const run = (patch: Row = {}) => context.subject({ ...input, ...patch });
  return { run, input, selection, original, state: () => committed, audits: () => audits, tx, dirty, invalidate, rebuild,
    getTx, calls, order, writes: () => calls.filter(c => /^\s*(?:UPDATE|INSERT|DELETE|ALTER|CREATE|REPLACE)/.test(c.sql)) };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-29T11:00:00.000Z')); vi.stubGlobal('fetch', vi.fn(() => { throw new Error('No HTTP'); })); });
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('explicit atomic personal entry price sync', () => {
  it('updates only selected personal price, leaves quantity/date/birth and other independent price intact, audits and invalidates after commit', async () => {
    const h = harness(); expect(await h.run()).toMatchObject({ success: true, changed: true, syncedParticipantCount: 1 });
    expect(h.state().lot.unit_cost).toBe(69.48);
    const changed = h.state().participations[0];
    expect(changed.entry_price).toBe(69.48);
    expect({ ...changed, entry_price: h.original.participations[0].entry_price, updated_at: h.original.participations[0].updated_at }).toEqual(h.original.participations[0]);
    expect(h.state().participations[1]).toEqual(h.original.participations[1]);
    expect(h.audits()[0]).toContain('个人入场价同步'); expect(h.audits()[0]).toContain('"pnlDeltaNative":-469.56');
    expect(h.order.indexOf('commit')).toBeLessThan(h.order.indexOf('invalidate'));
    expect(h.order).toEqual(['begin', 'event', 'lot', 'participant', 'audit', 'dirty', 'commit', 'invalidate', 'rebuild']);
    expect(h.tx.release).toHaveBeenCalledOnce();
  });
  it('no selection keeps all personal prices unchanged, even when they equal old order price', async () => {
    const h = harness(); await h.run({ syncParticipantEntries: undefined });
    expect(h.state().participations).toEqual(h.original.participations);
    expect(h.writes().some(c => /UPDATE ledger_stock_lot_participations/.test(c.sql))).toBe(false);
  });
  it('explicitly selecting two independent personal prices synchronizes both, never by price equality inference', async () => {
    const h = harness();
    const selections = h.original.participations.map(row => h.selection(row as any));
    expect(await h.run({ syncParticipantEntries: selections })).toMatchObject({ syncedParticipantCount: 2 });
    expect(h.state().participations.map(row => row.entry_price)).toEqual([69.48, 69.48]);
    expect(h.audits()[0]).toContain('"before":68');
    expect(h.state().participations.map(row => row.remaining_quantity)).toEqual(['516.00000000', '84.00000000']);
  });
  it('a stale second selected member prevents any first-member/order write', async () => {
    const h = harness();
    const selections = h.original.participations.map(row => h.selection(row as any));
    selections[1].expectedEntryPrice = 67;
    await expect(h.run({ syncParticipantEntries: selections })).rejects.toThrow(/变化|刷新/);
    expect(h.writes()).toEqual([]); expect(h.state()).toEqual(h.original);
  });
  it('accepts eight decimal prices but rejects silent database truncation before opening a transaction', async () => {
    const h = harness(); await h.run({ executionPrice: 69.48000001 });
    expect(h.state().participations[0].entry_price).toBe(69.48000001);
    const invalid = harness(); await expect(invalid.run({ executionPrice: 69.480000001 })).rejects.toThrow(/8位/);
    expect(invalid.getTx).not.toHaveBeenCalled();
  });
  it('can explicitly align a selected personal price to current order price without rewriting the order or lot', async () => {
    const h = harness({ eventPrice: 69.48 }); await h.run();
    expect(h.state().event).toEqual(h.original.event); expect(h.state().lot).toEqual(h.original.lot);
    expect(h.writes().filter(c => /^\s*UPDATE/.test(c.sql))).toHaveLength(1);
    expect(h.dirty).toHaveBeenCalledOnce();
  });
  it('handles missing raw start date without filling it from the display fallback', async () => {
    const h = harness({ start: null }); await h.run(); expect(h.state().participations[0].start_date).toBeNull();
  });
  it.each(['participationId', 'userId', 'expectedEntryPrice', 'expectedAllocatedQuantity', 'expectedRemainingQuantity', 'expectedStartDate', 'expectedPauseDate'])('rejects stale or cross-user %s before every write', async field => {
    const h = harness(); const selected: Row = h.selection();
    selected[field] = field === 'expectedStartDate' || field === 'expectedPauseDate' ? '2026-11-28' : Number(selected[field]) + 1;
    await expect(h.run({ syncParticipantEntries: [selected] })).rejects.toThrow(/变化|刷新/);
    expect(h.writes()).toEqual([]); expect(h.tx.rollback).toHaveBeenCalledOnce(); expect(h.invalidate).not.toHaveBeenCalled();
  });
  it.each(['event', 'lot', 'participant', 'audit', 'dirty', 'commit'])('%s failure rolls all order, personal price and audit changes back', async fail => {
    const h = harness({ fail }); await expect(h.run()).rejects.toThrow(`FAIL_${fail}`);
    expect(h.state()).toEqual(h.original); expect(h.audits()).toEqual([]);
    expect(h.invalidate).not.toHaveBeenCalled(); expect(h.rebuild).not.toHaveBeenCalled(); expect(h.tx.release).toHaveBeenCalledOnce();
  });
  it('wrong affected row count rolls back order writes too', async () => {
    const h = harness({ affectedRows: 0 }); await expect(h.run()).rejects.toThrow(/变化|同步未完成/);
    expect(h.state()).toEqual(h.original); expect(h.invalidate).not.toHaveBeenCalled();
  });
  it.each([{ sales: true }, { closures: true }, { rule: true }, { transfer: true }, { pause: '2026-11-29' }, { observation: true }, { secondSegment: true }])('does not bypass historical/rule/transfer/pause/observation/multiple segment guard: %j', async option => {
    const h = harness(option); await expect(h.run()).rejects.toThrow(); expect(h.writes()).toEqual([]);
    const aligned = harness({ ...option, eventPrice: 69.48 }); await expect(aligned.run()).rejects.toThrow(); expect(aligned.writes()).toEqual([]);
  });
  it('crossing crypto cutoff during personal update rolls everything back without cache invalidation', async () => {
    const h = harness({ fail: 'cutoff' }); await expect(h.run()).rejects.toThrow(/15:05|日结|生效/);
    expect(h.state()).toEqual(h.original); expect(h.audits()).toEqual([]); expect(h.invalidate).not.toHaveBeenCalled();
  });
  it('duplicate/malformed selections fail before opening transaction', async () => {
    for (const patch of [null, {}, [null], [harness().selection(), harness().selection()],
      [{ ...harness().selection(), expectedEntryPrice: Infinity }], [{ ...harness().selection(), expectedStartDate: '2026-02-30' }]]) {
      const h = harness(); await expect(h.run({ syncParticipantEntries: patch })).rejects.toThrow(); expect(h.getTx).not.toHaveBeenCalled();
    }
  });
  it('selection already matching price is a guarded no-op and does not alter updated_at or write an audit', async () => {
    const h = harness({ eventPrice: 70.39 }); expect(await h.run({ executionPrice: 70.39 })).toMatchObject({ changed: false, syncedParticipantCount: 0 });
    expect(h.writes()).toEqual([]); expect(h.state()).toEqual(h.original); expect(h.invalidate).not.toHaveBeenCalled();
  });
  it('supports stock-native independent entry price too without adding FX or a real trade', async () => {
    const h = harness({ crypto: false }); await h.run();
    expect(h.state().participations[0].entry_price).toBe(69.48); expect(h.state().participations[1].entry_price).toBe('68.00000000');
    expect(h.writes().map(c => c.sql).join('\n')).not.toMatch(/balance_history|recharge_orders|af_manual_balances/);
    for (const call of h.writes()) expect(call.sql.split(/\bWHERE\b/i)[0]).not.toMatch(/status\s*=/);
  });
});

it('actual protected router accepts exact optional selections and rejects incomplete or extra selection fields', () => {
  const router = readFileSync(new URL('./routers.ts', import.meta.url), 'utf8');
  const file = ts.createSourceFile('router.ts', router, ts.ScriptTarget.Latest, true);
  let schemaText = '';
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAssignment(node) && node.name.getText(file) === 'updateStockTagBuy') {
      const find = (child: ts.Node) => {
        if (ts.isCallExpression(child) && ts.isPropertyAccessExpression(child.expression) && child.expression.name.text === 'input') schemaText = child.arguments[0].getText(file);
        ts.forEachChild(child, find);
      };
      find(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  const context: any = { z };
  runInNewContext(ts.transpileModule(`globalThis.schema = ${schemaText}`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  const h = harness(); expect(context.schema.safeParse(h.input).success).toBe(true);
  expect(context.schema.safeParse({ ...h.input, syncParticipantEntries: undefined }).success).toBe(true);
  for (const selected of [{ participationId: 417 }, { ...h.selection(), entryPrice: 5 }, { ...h.selection(), expectedRemainingQuantity: 0 }]) {
    expect(context.schema.safeParse({ ...h.input, syncParticipantEntries: [selected] }).success).toBe(false);
  }
});
