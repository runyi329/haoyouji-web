import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import * as instruments from '../shared/portfolio-instruments';
import * as observations from '../shared/stock-observation-portfolio';
import { selectStockLotDownsideRule } from '../shared/stock-lot-downside';
import { isLedger37FullManager } from '../shared/ledger37-permissions';
import { readTagVisible } from '../shared/tag-visibility';
import { CRYPTO_PORTFOLIO_POLICY_VERSION as POLICY } from '../shared/crypto-portfolio-policy';
import { guardCryptoPortfolioAllocationWrite, CRYPTO_ALLOCATION_HISTORY_PENDING as PENDING } from './crypto-portfolio-allocation-write-guard';

// Never import DB-connected business modules or instantiate a mysql connection.
// Run the installed mysql2 driver's actual synchronous execute binding validation,
// with prepare/execute commands discarded before any I/O or socket can exist.
const require = createRequire(import.meta.url);
const MysqlConnection = require(join(dirname(require.resolve('mysql2')), 'lib/base/connection.js'));
function checkMysqlBindings(sql: string, params: unknown[]) {
  MysqlConnection.prototype.execute.call({ config: {}, _resolveNamedPlaceholders: () => {}, addCommand: () => {} }, sql, params);
}
function load(file: string, names: string[], deps: Record<string, any>) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const text = names.map(name => {
    const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name
      || ts.isVariableStatement(n) && n.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name));
    if (!node) throw new Error(`Missing production AST ${name}`);
    return node.getText(ast).replace(/^export\s+/, '');
  }).join('\n');
  const js = ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  return new Function(...Object.keys(deps), `${js}\nreturn {${names.join(',')}};`)(...Object.values(deps));
}
const transferGuard = load('./stock-participation-transfer.ts', ['MASTER', 'positiveId', 'missing', 'fail', 'rows', 'assertStockTransferAllocationMutable'], {
  TRPCError: class extends Error { constructor(o: any) { super(o.message); } },
}).assertStockTransferAllocationMutable;
const DAY = '2026-11-29', NEXT = '2026-11-30', SYMBOL = 'CRYPTO:SOL-USDT';
const clone = <T>(value: T): T => structuredClone(value);
function proof(date = DAY) {
  const snapshot = { snapshotDate: date, ready: true, policyVersion: POLICY };
  return { ledger_id: 37, category_id: 81, policy_version: POLICY, snapshot_date: date, activation_date: date,
    payload: JSON.stringify({ ledgerId: 37, categoryId: 81, policyVersion: POLICY, activationDate: date, snapshotDate: date,
      total: { ...snapshot, scope: 'tag-total' }, members: { '99': snapshot }, observations: { '99': snapshot } }) };
}
type Options = { existing?: boolean; observation?: boolean; symbol?: string; pause?: string | null;
  start?: string | null; sold?: number; other?: number; closure?: number; transfer?: boolean;
  oldActivation?: boolean; missingProof?: boolean; corruptProof?: boolean; rule?: boolean;
  fail?: 'update' | 'upsert' | 'commit'; crossCutoff?: boolean; secondSegment?: boolean; role?: 'member'; cost?: number };
function harness(options: Options = {}) {
  const symbol = options.symbol ?? SYMBOL;
  const original = { participations: options.existing === false ? [] : [{ id: 10, user_id: 99, ledger_id: 37, category_id: 81,
    allocated_quantity: 100, remaining_quantity: 100, entry_price: 88.125, start_date: options.start === undefined ? DAY : options.start,
    pause_date: options.pause ?? null, assigned_by: 28, assigned_at: `${DAY} 16:23:00`, closure_count: options.closure ?? 0 }],
    observation: options.observation ? { ledger_id: 37, category_id: 81, entry_price: 87.25, start_date: DAY, pause_date: options.pause ?? null, enabled: 0, quantity: 1 } : null };
  if (options.secondSegment) original.participations.push({ ...original.participations[0], id: 11, remaining_quantity: 25, allocated_quantity: 25 });
  let pending = clone(original), committed = clone(original), active = false, lotLocked = false;
  const calls: Array<{ sql: string; params: any[]; tx: boolean }> = [], order: string[] = [];
  const saved = options.missingProof ? [] : [proof()];
  if (options.corruptProof) saved[0].payload = '{}';
  const frozenProof = JSON.stringify(saved);
  const execute = (isTx: boolean) => vi.fn(async (sql: string, params: any[] = []) => {
    calls.push({ sql, params, tx: isTx });
    checkMysqlBindings(sql, params);
    if (/FROM ledger_categories c/.test(sql)) return [[{ id: 81, ledgerId: 37, name: 'R1', parentId: null,
      accounting_mode: 'stock_portfolio', ledger_owner_id: options.role ? 999 : 28, member_user_id: 28, member_role: options.role ?? 'admin', initialBalances: '{}' }]];
    if (/information_schema.tables/.test(sql)) return [[{ TABLE_NAME: 'ledger_stock_lot_observations' }]];
    if (!isTx || !active) throw new Error('SQL outside locked transaction');
    if (/FROM ledger_members/.test(sql)) return [[{ userId: 99 }]];
    if (/FROM ledger_stock_participation_transfers/.test(sql)) {
      expect(lotLocked).toBe(true); expect(params).toEqual([37, 81, 1, 99, 99]);
      return [options.transfer ? [{ id: 20 }] : []];
    }
    if (sql.includes("l.symbol LIKE 'CRYPTO:%-USDT'")) {
      expect(lotLocked).toBe(true);
      return [instruments.isCryptoPortfolioSymbol(symbol) ? [{ id: 1, ledger_id: 37, category_id: 81, symbol,
        effective_date: options.oldActivation ? DAY : NEXT, actual_traded_at: `${DAY} 16:22:00`, registered_at: `${DAY} 16:22:01`,
        ...(options.oldActivation ? { actual_traded_at: `${DAY} 14:22:00`, registered_at: `${DAY} 14:22:01` } : {}) }] : []];
    }
    if (/FROM ledger_crypto_portfolio_daily_snapshots/.test(sql)) return [clone(saved)];
    if (/FROM ledger_stock_lots l/.test(sql)) {
      expect(sql).toContain('FOR UPDATE'); lotLocked = true;
      return [[{ id: 1, symbol, unit_cost: options.cost ?? 90.28, initial_quantity: 655, opened_at: `${DAY} 16:22:00`, market_reference_price: 91 }]];
    }
    expect(lotLocked).toBe(true);
    if (/globally_sold_quantity/.test(sql)) return [[{ globally_sold_quantity: options.sold ?? 0 }]];
    if (/SUM\(remaining_quantity\)/.test(sql)) return [[{ allocated_quantity: options.other ?? 0 }]];
    if (/^\s*SELECT/.test(sql) && /FROM ledger_stock_lot_participations/.test(sql)) return [clone(pending.participations)];
    if (/^\s*SELECT/.test(sql) && /FROM ledger_stock_lot_observations/.test(sql)) return [pending.observation ? [clone(pending.observation)] : []];
    if (/^\s*UPDATE ledger_stock_lot_participations/.test(sql)) {
      if (options.fail === 'update') throw new Error('FAIL_update');
      const p = pending.participations.find(p => p.id === params[/CASE WHEN/.test(sql) ? 8 : 2])!;
      p.allocated_quantity = params[0]; p.remaining_quantity = params[1];
      if (/CASE WHEN/.test(sql)) {
        if (params[2] !== null) p.entry_price = params[2]; p.assigned_by = params[3];
        if (params[4]) p.start_date = params[5]; if (params[6]) p.pause_date = params[7];
      }
    } else if (/^\s*INSERT INTO ledger_stock_lot_participations/.test(sql)) pending.participations.push({ id: 10,
      ledger_id: params[0], category_id: params[1], user_id: params[3], allocated_quantity: params[4], remaining_quantity: params[5],
      entry_price: params[6], start_date: params[7], pause_date: params[8], assigned_by: params[9], assigned_at: `${DAY} 20:00:00`, closure_count: 0 });
    else if (/^\s*DELETE FROM ledger_stock_lot_participations/.test(sql)) pending.participations = pending.participations.filter(p => p.id !== params[0]);
    else if (/^\s*INSERT INTO ledger_stock_lot_observations/.test(sql)) {
      if (options.fail === 'upsert') throw new Error('FAIL_upsert');
      pending.observation = { ledger_id: params[0], category_id: params[1], enabled: params[4], quantity: params[5], entry_price: params[6], start_date: params[7], pause_date: params[8] };
    } else throw new Error(`Forbidden mutation: ${sql}`);
    if (options.crossCutoff) vi.setSystemTime(new Date(`${NEXT}T15:05:00+08:00`));
    return [{ affectedRows: 1, insertId: 10 }];
  });
  const tx = { execute: execute(true), beginTransaction: vi.fn(async () => { active = true; lotLocked = false; order.push('begin'); }),
    commit: vi.fn(async () => { order.push('commit'); if (options.fail === 'commit') throw new Error('FAIL_commit'); committed = clone(pending); active = false; }),
    rollback: vi.fn(async () => { order.push('rollback'); pending = clone(original); active = false; }), release: vi.fn() };
  const getTx = vi.fn(async () => tx), getDb = vi.fn(async () => ({ execute: execute(false) }));
  const invalidate = vi.fn(() => { expect(active).toBe(false); order.push('invalidate'); });
  const ensure = vi.fn();
  const handlers = load('./ledger-stock-portfolio.ts', ['setStockLotParticipation', 'setStockLotObservation', 'assertStockTagAccess',
    'stockObservationTableExists', 'normalizeStoredDate', 'beijingDate', 'numberValue', 'validateCryptoQuantity', 'portfolioQuantityExceeds', 'portfolioRemainingQuantity'], {
    ...instruments, ...observations, readTagVisible, isLedger37FullManager, guardCryptoPortfolioAllocationWrite,
    assertStockTransferAllocationMutable: transferGuard, selectStockLotDownsideRule,
    readStockLotDownsideRules: vi.fn(async (conn: any) => { expect(conn).toBe(tx); expect(lotLocked).toBe(true); return options.rule ? [{ lotId: 1, enabled: true, effectiveAt: `${DAY}T00:00:00+08:00` }] : []; }),
    STOCK_LEDGER_ID: 37, EPSILON: 1e-8, getDbConnection: getDb, getDbTransactionConnection: getTx,
    ensureLedgerStockPortfolioTables: ensure, invalidateMemberStockReadCaches: invalidate,
  });
  const base = { ledgerId: 37, categoryId: 81, lotId: 1, targetUserId: 99, userId: 28, quantity: 120 };
  const run = (patch: Record<string, any> = {}) => handlers.setStockLotParticipation({ ...base, ...patch });
  const observation = (patch: Record<string, any> = {}) => handlers.setStockLotObservation({ ...base, enabled: true, ...patch });
  return { run, observation, tx, getTx, getDb, ensure, invalidate, calls, order, original, state: () => committed,
    pending: () => pending, proofUnchanged: () => expect(JSON.stringify(saved)).toBe(frozenProof),
    writes: () => calls.filter(c => /^\s*(INSERT|UPDATE|DELETE)/.test(c.sql)) };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${DAY}T20:00:00+08:00`)); vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Offline: no HTTP'); })); });
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('actual production allocation SQL bindings with installed mysql2 execute validator', () => {
  it('driver rejects undefined even in inactive CASE arm, but accepts explicit SQL NULL without opening a connection', () => {
    expect(() => checkMysqlBindings('SELECT CASE WHEN ? THEN ? ELSE 1 END', [0, undefined])).toThrow('Bind parameters must not contain undefined. To pass SQL NULL specify JS null');
    expect(() => checkMysqlBindings('SELECT CASE WHEN ? THEN ? ELSE 1 END', [0, null])).not.toThrow();
  });
  it.each([{}, { startDate: DAY }, { pauseDate: NEXT }, { entryPrice: 89.12345678 }])('R1 quantity-only / one-optional-field save never binds undefined: %j', async patch => {
    const h = harness(); await expect(h.run(patch)).resolves.toEqual({ success: true });
    const update = h.writes()[0]; expect(update.params[5]).toBe(patch.startDate ?? null); expect(update.params[7]).toBe(patch.pauseDate ?? null);
    expect(h.state().participations[0]).toMatchObject({ id: 10, remaining_quantity: 120, entry_price: patch.entryPrice ?? 88.125,
      start_date: DAY, pause_date: patch.pauseDate ?? null, assigned_at: `${DAY} 16:23:00` });
    expect(h.order).toEqual(['begin', 'commit', 'invalidate']); h.proofUnchanged();
    for (const call of h.calls) expect(call.params).not.toContain(undefined);
  });
  it('omission preserves an existing pause date; explicit empty strings clear dates via NULL with CASE flag 1', async () => {
    const h = harness({ pause: NEXT }); await h.run(); expect(h.state().participations[0].pause_date).toBe(NEXT);
    const clear = harness({ pause: NEXT }); await clear.run({ startDate: '', pauseDate: '' });
    expect(clear.writes()[0].params.slice(4,8)).toEqual([1,null,1,null]);
    expect(clear.state().participations[0]).toMatchObject({ start_date: null, pause_date: null });
  });
  it('mysql2 DATE object preserves the Beijing calendar day on omitted date updates', async () => {
    const h = harness({ start: new Date(`${DAY}T00:00:00+08:00`) as any, pause: new Date(`${NEXT}T00:00:00+08:00`) as any });
    await h.run(); expect(h.state().participations[0].start_date).toEqual(h.original.participations[0].start_date);
    expect(h.state().participations[0].pause_date).toEqual(h.original.participations[0].pause_date);
  });
  it('fresh allocation defaults only optional price/start/pause to lot cost, Beijing day and NULL', async () => {
    const h = harness({ existing: false }); await h.run({ quantity: 0.00000001 });
    expect(h.writes()[0].params).toEqual([37,81,1,99,0.00000001,0.00000001,90.28,DAY,null,28]);
    h.proofUnchanged();
  });
  it('new member explicit independent price does not rewrite lot cost or opening event', async () => {
    const h = harness({ existing: false }); await h.run({ quantity: 100, entryPrice: 88.125, startDate: NEXT });
    expect(h.state().participations[0]).toMatchObject({ entry_price: 88.125, start_date: NEXT });
    expect(h.writes().map(c => c.sql).join('\n')).not.toMatch(/UPDATE ledger_stock_(lots|events)|balance|wallet|closure/);
  });
  it.each([{},{ observation: true },{ observation: true, pause: NEXT }])('observation omitted optional values are already NULL-safe: %j', async options => {
    const h = harness(options); await h.observation();
    expect(h.state().participations[0]).toMatchObject({ id:10, allocated_quantity:0, remaining_quantity:0, entry_price:88.125, start_date:DAY });
    expect(h.state().observation).toMatchObject({ entry_price:options.observation ? 87.25 : 90.28, start_date:DAY, pause_date:options.pause ?? null });
    for (const call of h.calls) expect(call.params).not.toContain(undefined); h.proofUnchanged();
  });
  it('observation clears a supplied empty pause without restoring released real shares', async () => {
    const h = harness({ observation: true, pause: NEXT }); await h.observation({ enabled: false, pauseDate: '' });
    expect(h.state().observation?.pause_date).toBeNull(); expect(h.state().participations).toEqual(h.original.participations);
  });
  it.each([undefined,null,0,52,'37'])('invalid ledger identity %s fails closed before SQL in either entry', async ledgerId => {
    for (const method of ['run','observation'] as const) {
      const h = harness(); await expect(h[method]({ledgerId})).rejects.toThrow();
      expect(h.getDb).not.toHaveBeenCalled(); expect(h.getTx).not.toHaveBeenCalled(); expect(h.ensure).not.toHaveBeenCalled();
    }
  });
  it.each(['lotId','targetUserId','categoryId','userId'])('missing/malformed required %s fails before any DB read or initialization in both entries', async field => {
    for (const value of [undefined,null,0,-1,1.5,NaN,Infinity,'1']) for (const method of ['run','observation'] as const) {
      const h = harness(); await expect(h[method]({ [field]:value })).rejects.toThrow();
      expect(h.getDb).not.toHaveBeenCalled(); expect(h.getTx).not.toHaveBeenCalled(); expect(h.ensure).not.toHaveBeenCalled();
    }
  });
  it.each([undefined,null,'', '120',NaN,Infinity,-1,1_000_000_001])('invalid required quantity %s is not converted to NULL or zero in either entry', async quantity => {
    for (const method of ['run','observation'] as const) { const h = harness(); await expect(h[method]({quantity})).rejects.toThrow();
      expect(h.getTx).not.toHaveBeenCalled(); expect(h.writes()).toEqual([]); }
  });
  it.each([null, '', '88', NaN, Infinity, 0, -1, 1_000_000_001])('invalid supplied entry price %s fails before SQL', async entryPrice => {
    const h = harness(); await expect(h.run({entryPrice})).rejects.toThrow(); expect(h.getTx).not.toHaveBeenCalled();
  });
  it.each(['2026-02-30','2026-11-31','2026-13-01','2026-11-29 16:22:00',null,123])('invalid supplied participation date %s is not silently normalized', async date => {
    for (const field of ['startDate','pauseDate']) { const h = harness(); await expect(h.run({[field]:date})).rejects.toThrow(); expect(h.getTx).not.toHaveBeenCalled(); }
  });
  it('pause-before-start and overallocated amount still fail before DML under the original lot lock', async () => {
    for (const patch of [{ pauseDate:'2026-11-28' },{ quantity:556 }]) {
      const h = harness({ other:100 }); await expect(h.run(patch)).rejects.toThrow(); expect(h.writes()).toEqual([]); expect(h.tx.rollback).toHaveBeenCalledOnce();
    }
  });
  it('exact crypto remainder and 8 decimal precision are preserved', async () => {
    const h = harness({ other:554.99999999 }); await h.run({quantity:100.00000001});
    expect(h.state().participations[0].remaining_quantity).toBe(100.00000001);
    for (const quantity of [100.00000002,0.000000001]) { const denied = harness({ other:554.99999999 }); await expect(denied.run({quantity})).rejects.toThrow(); expect(denied.writes()).toEqual([]); }
  });
  it.each([{ closure:1 },{transfer:true},{rule:true}])('historical closure/transfer/downside guard still denies overwrite: %j', async options => {
    const h = harness(options); await expect(h.run()).rejects.toThrow(); expect(h.writes()).toEqual([]); expect(h.state()).toEqual(h.original); h.proofUnchanged();
  });
  it('transfer guard protects multiple FIFO segments rather than merging them', async () => {
    const h = harness({transfer:true,secondSegment:true}); await expect(h.run()).rejects.toThrow('份额转让');
    expect(h.writes()).toEqual([]); expect(h.state().participations).toEqual(h.original.participations);
  });
  it('existing transfer also denies observation before real-share release', async () => {
    const h = harness({transfer:true,secondSegment:true}); await expect(h.observation()).rejects.toThrow('份额转让');
    expect(h.writes()).toEqual([]); expect(h.state()).toEqual(h.original);
  });
  it.each(['run','observation'] as const)('old due snapshot missing or corrupt still denies %s with no DML', async method => {
    for (const options of [{oldActivation:true,missingProof:true},{corruptProof:true}]) {
      const h = harness(options); await expect(h[method]()).rejects.toThrow(PENDING); expect(h.writes()).toEqual([]); h.proofUnchanged();
    }
  });
  it('a next-day cutoff crossed by awaited DML still rolls back the whole allocation', async () => {
    const h = harness({crossCutoff:true}); await expect(h.run()).rejects.toThrow(PENDING);
    expect(h.writes()).toHaveLength(1); expect(h.state()).toEqual(h.original); expect(h.tx.rollback).toHaveBeenCalledOnce(); expect(h.invalidate).not.toHaveBeenCalled(); h.proofUnchanged();
  });
  it.each(['update','commit'] as const)('allocation %s failure rolls back, releases and does not invalidate', async fail => {
    const h = harness({fail}); await expect(h.run()).rejects.toThrow(`FAIL_${fail}`); expect(h.state()).toEqual(h.original);
    expect(h.tx.rollback).toHaveBeenCalledOnce(); expect(h.tx.release).toHaveBeenCalledOnce(); expect(h.invalidate).not.toHaveBeenCalled();
  });
  it.each(['upsert','commit'] as const)('observation %s failure also rolls real-share release back atomically', async fail => {
    const h = harness({fail}); await expect(h.observation()).rejects.toThrow(`FAIL_${fail}`); expect(h.state()).toEqual(h.original); expect(h.pending()).toEqual(h.original);
    expect(h.tx.rollback).toHaveBeenCalledOnce(); expect(h.tx.release).toHaveBeenCalledOnce(); expect(h.invalidate).not.toHaveBeenCalled();
  });
  it.each(['run','observation'] as const)('nonowner/viewing-as still cannot enter %s transaction or mutate', async method => {
    const h = harness({role:'member'}); await expect(h[method]()).rejects.toThrow('所有者'); expect(h.getTx).not.toHaveBeenCalled(); expect(h.writes()).toEqual([]);
    const viewing = harness(); await expect(viewing[method]({isViewingAs:true})).rejects.toThrow('代看'); expect(viewing.calls).toEqual([]);
  });
});
