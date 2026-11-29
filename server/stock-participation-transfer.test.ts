import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createStockParticipationTransferService, installStockTransferSchema, stockTransferSchemaReady,
  readStockTransferClosures, assertStockTransferAllocationMutable, hasStockLotTransfers, readStockTransferLotIds,
  stockTransferRecipientEpochs, type StockTransferDependencies } from './stock-participation-transfer';
import { stockTransferQuantityUnits, stockTransferSettlementDate, valueStockTransferSlice } from './shared/stock-transfer-accounting';
import type { StockTransferInput } from '../shared/stock-participation-transfer';
import type { StockLotDownsideRule } from '../shared/stock-lot-downside';

vi.mock('./db', () => ({ getDbTransactionConnection: () => { throw new Error('TEST MUST NEVER OPEN DATABASE'); } }));
const MASTER = 'ledger_stock_participation_transfers', CLOSED = 'ledger_stock_participation_transfer_closures', PART = 'ledger_stock_lot_participations';
const input:StockTransferInput & { userId:number } = { ledgerId:37,categoryId:90250,lotId:10,fromUserId:2,toUserId:3,quantity:4,transferPrice:80,userId:1 };
const clone = <T>(v:T):T => structuredClone(v);
function harness() {
  let now = new Date('2026-11-23T14:00:00+08:00');
  const calls:{ sql:string; params:any[] }[] = [], columns = new Map<string,Set<string>>();
  const indexMap = new Map<string,any[]>([[PART,[{ INDEX_NAME:'uk_ledger_stock_lot_participation',NON_UNIQUE:0,COLUMN_NAME:'lot_id',SEQ_IN_INDEX:1 },{ INDEX_NAME:'uk_ledger_stock_lot_participation',NON_UNIQUE:0,COLUMN_NAME:'user_id',SEQ_IN_INDEX:2 }]]]);
  columns.set(PART,new Set(['id','start_date','pause_date','assigned_at','updated_at','allocated_quantity','remaining_quantity']));
  const state = {
    ownerId:1, hidden:false, observations:[] as any[], rules:[] as StockLotDownsideRule[], overrides:[] as any[], epochs:[] as any[],
    members:[{ id:2,userId:2,member_type:'real',real_user_id:2,name:'source',initial_balances:null },{ id:3,userId:3,member_type:'real',real_user_id:3,name:'recipient',initial_balances:null }],
    lot:{ id:10,ledger_id:37,category_id:90250,symbol:'600000.SH',stock_name:'浦发',opened_at:'2026-11-20 10:00:00',opening_actual_traded_at:'2026-11-20 10:00:00',opening_registered_at:'2026-11-20 10:01:00',opening_effective_date:null,opening_status:'active',initial_quantity:20,unit_cost:100 },
    participants:[{ id:11,ledger_id:37,category_id:90250,lot_id:10,user_id:2,allocated_quantity:10,remaining_quantity:10,entry_price:100,
      assigned_at:'2026-11-20 10:00:00',created_at:'2026-11-20 10:00:00',updated_at:'2026-11-20 10:01:00',start_date:'2026-11-20',pause_date:null,assigned_by:1 }] as any[],
    masters:[] as any[], closures:[] as any[], failTable:'', duplicate:false,
  };
  let snapshot:any, began=0, commits=0, rollbacks=0, nextId=100;
  let gate:Promise<void> = Promise.resolve();
  let unlock:(() => void) | undefined;
  const conn:any = {
    beginTransaction:async () => { began++; },
    commit:async () => { commits++; snapshot=undefined; unlock?.(); unlock=undefined; },
    rollback:async () => { rollbacks++; if (snapshot) { state.participants=snapshot.participants;state.masters=snapshot.masters;state.closures=snapshot.closures; } snapshot=undefined;unlock?.();unlock=undefined; },
    release:vi.fn(),
    execute:async (raw:string, params:any[] = []) => {
      const sql=raw.replace(/\s+/g,' ').trim(); calls.push({ sql,params:clone(params) });
      if (/^CREATE TABLE/.test(sql)) {
        const table=/CREATE TABLE IF NOT EXISTS (\w+)/.exec(sql)![1];
        columns.set(table,new Set([...sql.matchAll(/(?:\(|,)\s*(\w+)\s+(?:BIGINT|INT|VARCHAR|CHAR|DECIMAL|DATETIME|DATE|JSON)\b/g)].map(m => m[1])));
        if (table === MASTER) indexMap.set(table,[{ INDEX_NAME:'uk_stock_transfer_request',NON_UNIQUE:0,COLUMN_NAME:'ledger_id',SEQ_IN_INDEX:1 },{ INDEX_NAME:'uk_stock_transfer_request',NON_UNIQUE:0,COLUMN_NAME:'request_id',SEQ_IN_INDEX:2 }]);
        return [{ affectedRows:0 }];
      }
      if (/^ALTER TABLE/.test(sql)) { indexMap.set(PART,indexMap.get(PART)!.map(r => ({ ...r,NON_UNIQUE:1 }))); return [{ affectedRows:0 }]; }
      if (sql.includes('information_schema.columns')) return [[...columns].flatMap(([table,fields]) => [...fields].map(field => ({ TABLE_NAME:table,COLUMN_NAME:field })))];
      if (sql.includes('information_schema.statistics')) return [clone(indexMap.get(params[0]) ?? [])];
      if (sql.includes('FROM ledger_categories')) return [[{ id:90250,ledgerId:37,name:'股票',parentId:null,accounting_mode:'stock_portfolio',owner_id:state.ownerId,member_user_id:params[0],member_type:'real',initial_balances:state.hidden ? '{"股票__visible":0}' : null }]];
      if (sql.includes('FROM ledger_stock_lots')) {
        if (sql === 'SELECT id FROM ledger_stock_lots WHERE ledger_id=? AND category_id=? AND id=? FOR UPDATE') {
          // Dedicated transaction instances below serialize on the lot, as MySQL does.
          return [[{ id:state.lot.id }]];
        }
        return [[clone(state.lot)]];
      }
      if (sql.includes('FROM ledger_members')) return [clone(state.members)];
      if (sql.includes('FROM ledger_stock_lot_observations')) return [clone(state.observations)];
      if (sql.includes(`FROM ${PART}`)) return [clone(state.participants).sort((a:any,b:any) => a.assigned_at.localeCompare(b.assigned_at) || a.id-b.id)];
      if (sql.includes(`FROM ${CLOSED}`)) {
        if (!columns.has(CLOSED)) throw Object.assign(new Error('missing'),{ code:'ER_NO_SUCH_TABLE' });
        return [clone(state.closures.filter(c => params.length === 2 || c.from_user_id === params[2] || c.to_user_id === params[2]))];
      }
      if (sql.includes(`FROM ${MASTER}`)) {
        if (!columns.has(MASTER)) throw Object.assign(new Error('missing'),{ code:'ER_NO_SUCH_TABLE' });
        let found=state.masters.filter(m => m.ledger_id === params[0]);
        if (sql.includes('request_id=?')) found=found.filter(m => m.request_id === params[1]);
        else {
          found=found.filter(m => m.category_id === params[1]);
          if (sql.includes('lot_id=?')) found=found.filter(m => m.lot_id === params[2]);
          if (sql.includes('(from_user_id=?')) { const uid=params[sql.includes('lot_id=?') ? 3 : 2]; found=found.filter(m => m.from_user_id === uid || m.to_user_id === uid); }
        }
        return [clone(found)];
      }
      const insert=/^INSERT INTO (\w+) \(([^)]+)\) VALUES/.exec(sql);
      if (insert) {
        const [,table,names]=insert;
        if (state.failTable === table) throw new Error('injected failure');
        if (state.duplicate && table === MASTER) throw Object.assign(new Error('duplicate'),{ code:'ER_DUP_ENTRY' });
        if (!snapshot) snapshot=clone({ participants:state.participants,masters:state.masters,closures:state.closures });
        const record:any = { id:nextId++ };
        names.split(',').map(s => s.trim()).forEach((name,i) => record[name]=params[i]);
        if (table !== PART) { for (const key of ['effective_at','fx_as_of']) record[key]=record[key].replace(' ','T')+'Z'; }
        if (table === PART) state.participants.push(record);
        else if (table === MASTER) state.masters.push(record);
        else if (table === CLOSED) state.closures.push(record);
        else throw new Error(`Forbidden write ${table}`);
        return [{ affectedRows:1,insertId:record.id }];
      }
      if (sql.startsWith(`UPDATE ${PART}`)) {
        if (!snapshot) snapshot=clone({ participants:state.participants,masters:state.masters,closures:state.closures });
        const p=state.participants.find(p => p.id === params[1]);
        if (!p || p.remaining_quantity !== params[6]) return [{ affectedRows:0 }];
        p.remaining_quantity=params[0];return [{ affectedRows:1 }];
      }
      throw new Error(`Unimplemented/forbidden SQL: ${sql}`);
    },
  };
  const fx=vi.fn(async (currency:string) => ({ rate:7.2,asOf:now.toISOString(),pair:`${currency}/CNY`,source:'isolated_test',stale:false }));
  const afterCommit=vi.fn();
  const deps:StockTransferDependencies = { connection:async () => conn,now:() => now,fx,
    rules:async () => clone(state.rules),overrides:async () => clone(state.overrides),epochs:async () => clone(state.epochs),afterCommit };
  const service=createStockParticipationTransferService(deps);
  return { state,calls,conn,deps,service,fx,afterCommit,install:() => installStockTransferSchema(conn),setNow:(value:string) => now=new Date(value),
    transactionCounts:() => ({ began,commits,rollbacks }),clearSchema:() => { columns.delete(MASTER);columns.delete(CLOSED); },
    // Independent transaction connections with a shared lot mutex and snapshot, without real mysql.
    concurrentService:() => createStockParticipationTransferService({ ...deps,connection:async () => {
      let localSnapshot:any,localUnlock:(() => void)|undefined,owns=false;
      return { ...conn,beginTransaction:async () => { began++; },release:vi.fn(),
        execute:async (sql:string,params:any[]) => {
          if (sql.replace(/\s+/g,' ').trim() === 'SELECT id FROM ledger_stock_lots WHERE ledger_id=? AND category_id=? AND id=? FOR UPDATE') {
            const previous=gate; gate=new Promise<void>(resolve => { localUnlock=resolve; }); await previous; owns=true;
            localSnapshot=clone({ participants:state.participants,masters:state.masters,closures:state.closures });
          }
          return conn.execute(sql,params);
        },
        commit:async () => { commits++;snapshot=undefined;localUnlock?.(); },
        rollback:async () => { rollbacks++;if (owns) { state.participants=localSnapshot.participants;state.masters=localSnapshot.masters;state.closures=localSnapshot.closures;snapshot=undefined; } localUnlock?.(); },
      };
    } }),
  };
}
async function submit(h:ReturnType<typeof harness>, args = input, id='request_0001') {
  const p=await h.service.previewStockParticipationTransfer(args);
  return h.service.createStockParticipationTransfer({ ...args,requestId:id,previewToken:p.previewToken });
}
beforeEach(() => { delete process.env.DEV_BYPASS_AUTH;delete process.env.PREVIEW_READONLY;delete process.env.FAST_PREVIEW;vi.stubGlobal('fetch',vi.fn(() => { throw new Error('TEST MUST NEVER FETCH QUOTES'); })); });

describe('R1 transfer schema and read-only guard', () => {
  it('explicit index-only migration creates append tables, is repeatable and never rewrites legacy rows', async () => {
    const h=harness(), original=clone(h.state.participants);expect(await stockTransferSchemaReady(h.conn)).toBe(false);
    await h.install();await h.install();expect(await stockTransferSchemaReady(h.conn)).toBe(true);expect(h.state.participants).toEqual(original);
    expect(h.calls.some(c => /^(UPDATE|DELETE|INSERT|REPLACE)/.test(c.sql))).toBe(false);
    expect(h.calls.filter(c => c.sql.startsWith('ALTER')).every(c => /DROP INDEX|ADD INDEX/.test(c.sql))).toBe(true);
  });
  it('missing schema preview/create explicitly reject; SELECT-only legacy reads remain empty', async () => {
    const h=harness();await expect(h.service.previewStockParticipationTransfer(input)).rejects.toThrow('结构未安装');
    await expect(h.service.createStockParticipationTransfer({ ...input,requestId:'request_0001',previewToken:'none' })).rejects.toThrow('结构未安装');
    expect(await readStockTransferClosures(h.conn,37,90250)).toEqual([]);expect(await readStockTransferLotIds(h.conn,37,90250)).toEqual(new Set());
    expect(await hasStockLotTransfers(h.conn,{ ledgerId:37,categoryId:90250,lotId:10 })).toBe(false);
    await assertStockTransferAllocationMutable(h.conn,37,90250,10,2);
    expect(h.calls.every(c => c.sql.startsWith('SELECT'))).toBe(true);
  });
  it('guards only transferred members; histories only show current member rows', async () => {
    const h=harness();await h.install();await submit(h);
    await expect(assertStockTransferAllocationMutable(h.conn,37,90250,10,2)).rejects.toThrow('已有份额转让');
    await expect(assertStockTransferAllocationMutable(h.conn,37,90250,10,3)).rejects.toThrow('已有份额转让');
    await assertStockTransferAllocationMutable(h.conn,37,90250,10,4);
    expect(await hasStockLotTransfers(h.conn,{ ledgerId:37,categoryId:90250,lotId:10 })).toBe(true);
    expect(await readStockTransferLotIds(h.conn,37,90250)).toEqual(new Set([10]));
    expect((await h.service.getStockParticipationTransfers({ ledgerId:37,categoryId:90250,userId:4 })).records).toEqual([]);
    expect((await h.service.getStockParticipationTransfers({ ledgerId:37,categoryId:90250,userId:2 })).records).toHaveLength(1);
  });
});
describe('permission, quantities, preview evidence', () => {
  it.each([{ userId:2,systemRole:'admin' },{ userId:1,isViewingAs:true },{ ledgerId:52 }])('rejects unauthorized context %j without writes', async changes => {
    const h=harness();await h.install();h.calls.length=0;await expect(h.service.previewStockParticipationTransfer({ ...input,...changes } as any)).rejects.toThrow();
    expect(h.calls.every(c => c.sql.startsWith('SELECT'))).toBe(true);
  });
  it('hidden tag and unrelated member/AI targets cannot transfer', async () => {
    const h=harness();await h.install();h.state.hidden=true;await expect(submit(h)).rejects.toThrow('无权查看');
    h.state.hidden=false;h.state.members[1].member_type='ai';await expect(submit(h)).rejects.toThrow('真人成员');
  });
  it.each([0,-1,0.000000001,1.000000001,NaN,Infinity])('rejects invalid quantity %s', async quantity => {
    const h=harness();await h.install();await expect(h.service.previewStockParticipationTransfer({ ...input,quantity })).rejects.toThrow();
  });
  it('supports minimum crypto unit exactly and rejects client backfill', async () => {
    expect(stockTransferQuantityUnits(1e-8)).toBe(1n);const h=harness();await h.install();
    await expect(h.service.previewStockParticipationTransfer({ ...input,effectiveAt:'2026-01-01' } as any)).rejects.toThrow('客户端生效时间');
  });
  it('expired or tampered preview and changed source/recipient/rules force repreview', async () => {
    const h=harness();await h.install();const p=await h.service.previewStockParticipationTransfer(input);
    const args={ ...input,requestId:'request_0001',previewToken:p.previewToken };
    await expect(h.service.createStockParticipationTransfer({ ...args,transferPrice:81 })).rejects.toThrow('重新预览');
    await expect(h.service.createStockParticipationTransfer({ ...args,previewToken:p.previewToken.slice(0,-1)+'x' })).rejects.toThrow('重新预览');
    h.state.participants[0].entry_price=101;await expect(h.service.createStockParticipationTransfer(args)).rejects.toThrow('重新预览');
    h.state.participants[0].entry_price=100;h.setNow('2026-11-23T14:02:00+08:00');await expect(h.service.createStockParticipationTransfer(args)).rejects.toThrow('重新预览');
    expect(h.state.masters).toHaveLength(0);
  });
  it('crossing 15:05 requires preview again even within 120 seconds', async () => {
    const h=harness();await h.install();h.setNow('2026-11-23T15:04:50+08:00');const p=await h.service.previewStockParticipationTransfer(input);
    expect(p.settlementDate).toBe('2026-11-23');h.setNow('2026-11-23T15:05:01+08:00');
    await expect(h.service.createStockParticipationTransfer({ ...input,requestId:'request_0001',previewToken:p.previewToken })).rejects.toThrow('重新预览');
    const next=await h.service.previewStockParticipationTransfer(input);expect(next.settlementDate).toBe('2026-11-24');
  });
  it('confirmation uses current server instant, not preview backfill', async () => {
    const h=harness();await h.install();const p=await h.service.previewStockParticipationTransfer(input);
    h.setNow('2026-11-23T14:01:15+08:00');
    const r=await h.service.createStockParticipationTransfer({ ...input,requestId:'request_0001',previewToken:p.previewToken });
    expect(r.effectiveAt).toBe('2026-11-23T06:01:15.000Z');expect(r.effectiveAt).not.toBe(p.effectiveAt);
    expect(h.state.participants.at(-1).assigned_at).toBe('2026-11-23 14:01:15');
  });
  it('real millisecond clock preserves exact source time and aligns recipient assigned/effective seconds', async () => {
    const h=harness();await h.install();const original=clone(h.state.participants[0]);h.setNow('2026-11-23T18:43:22.731+08:00');
    h.state.lot.symbol='CRYPTO:BTC-USDT';const p=await h.service.previewStockParticipationTransfer(input);
    expect(p.effectiveAt).toBe('2026-11-23T10:43:22.000Z');expect(p.fxAsOf).toBe('2026-11-23T10:43:22.000Z');
    const r=await h.service.createStockParticipationTransfer({ ...input,requestId:'request_0001',previewToken:p.previewToken });
    const c=(await readStockTransferClosures(h.conn,37,90250))[0],receiver=h.state.participants.at(-1);
    expect(Date.parse(receiver.assigned_at.replace(' ','T')+'+08:00')).toBe(Date.parse(c.effectiveAt));
    expect(c.fxEvidence.originalAsOf).toBe('2026-11-23T10:43:22.731Z');expect(Date.parse(c.fxAsOf)).toBeLessThanOrEqual(Date.parse(r.effectiveAt));
    expect(h.state.masters[0].created_at).toBe('2026-11-23 10:43:22.731');
    expect(h.state.participants[0]).toEqual({ ...original,remaining_quantity:6 });
    expect(stockTransferRecipientEpochs([c])[0]).toMatchObject({ participationId:receiver.id,effectiveAt:r.effectiveAt,rawPrice:80,countedPrice:80,entryCountedOffset:0 });
  });
  it('new recipient entry or rule version after preview requires repreview', async () => {
    const h=harness();await h.install();const p=await h.service.previewStockParticipationTransfer(input);
    const args={ ...input,requestId:'request_0001',previewToken:p.previewToken };
    h.state.participants.push({ ...clone(h.state.participants[0]),id:12,user_id:3,allocated_quantity:2,remaining_quantity:2,entry_price:110 });
    await expect(h.service.createStockParticipationTransfer(args)).rejects.toThrow('重新预览');h.state.participants.pop();
    h.state.rules=[{ ledgerId:37,categoryId:90250,lotId:10,userId:1,version:1,enabled:false,thresholdPrice:90,downsidePercent:0,
      effectiveAt:'2026-11-19T00:00:00+08:00',baselineSource:'owner_threshold',baselineStatus:'ready',baselineRawPrice:90,baselineCountedPrice:90,currency:'CNY' }];
    await expect(h.service.createStockParticipationTransfer(args)).rejects.toThrow('重新预览');
  });
  it('weekends use next unified A day, not NY opening day', () => {
    expect(stockTransferSettlementDate('TSLA','2026-11-28T12:00:00+08:00')).toBe('2026-11-30');
    expect(stockTransferSettlementDate('600000.SH','2026-11-23T15:05:00+08:00')).toBe('2026-11-24');
  });
  it('does not substitute USD FX for USDT; missing/stale evidence rejects', async () => {
    const h=harness();await h.install();h.state.lot.symbol='CRYPTO:BTC-USDT';
    h.fx.mockResolvedValue({ rate:7.2,pair:'USD/CNY',asOf:'2026-11-23T05:59:00Z',source:'test',stale:false });await expect(submit(h)).rejects.toThrow('USDT/CNY');
    h.fx.mockResolvedValue(null as any);await expect(submit(h)).rejects.toThrow('USDT/CNY');
    h.fx.mockResolvedValue({ rate:7.2,pair:'USDT/CNY',asOf:'2026-11-23T05:59:00Z',source:'test',stale:true });await expect(submit(h)).rejects.toThrow('USDT/CNY');
  });
  it('fresh crypto lot transfers real shares before first effective grid and does not backfill it', async () => {
    const h=harness();await h.install();h.setNow('2026-11-23T16:02:00+08:00');h.state.lot.symbol='CRYPTO:BTC-USDT';
    h.state.lot.opened_at='2026-11-23 16:00:00';h.state.lot.opening_effective_date='2026-11-24' as any;
    Object.assign(h.state.participants[0],{ start_date:'2026-11-24',assigned_at:'2026-11-23 16:01:00' });
    const r=await submit(h);expect(r.settlementDate).toBe('2026-11-24');expect(h.state.participants.at(-1).start_date).toBe('2026-11-23');
    expect(h.state.participants.at(-1).assigned_at).toBe('2026-11-23 16:02:00');
  });
  it('rejects paused/future source and receiver observation without toggling settings', async () => {
    const h=harness();await h.install();h.state.participants[0].pause_date='2026-11-23';await expect(submit(h)).rejects.toThrow('剩余真实份额');
    h.state.participants[0].pause_date=null;h.state.participants[0].start_date='2026-12-01';await expect(submit(h)).rejects.toThrow('剩余真实份额');
    h.state.participants[0].start_date='2026-11-20';h.state.observations=[{ user_id:3,enabled:1 }];await expect(submit(h)).rejects.toThrow('观察账户');
    expect(h.state.observations).toEqual([{ user_id:3,enabled:1 }]);
  });
});
describe('transactional FIFO, economic snapshots and idempotency', () => {
  it('preserves source config and existing recipient, inserts independent segment and freezes counterparty PnL', async () => {
    const h=harness();await h.install();const oldSource=clone(h.state.participants[0]);
    const oldRecipient={ ...clone(oldSource),id:12,user_id:3,entry_price:120,allocated_quantity:5,remaining_quantity:5 };
    h.state.participants.push(oldRecipient);const record=await submit(h);
    expect(h.state.participants[0]).toEqual({ ...oldSource,remaining_quantity:6 });expect(h.state.participants[1]).toEqual(oldRecipient);
    expect(h.state.participants[2]).toMatchObject({ user_id:3,entry_price:80,remaining_quantity:4,allocated_quantity:4 });
    expect(record).toMatchObject({ rawRealizedPnl:80,countedRealizedPnl:80,rawRealizedPnlCny:80,countedRealizedPnlCny:80 });
    const closed=(await readStockTransferClosures(h.conn,37,90250,2))[0];expect(closed.sourceSnapshot.updated_at).toBe(oldSource.updated_at);
    expect(closed.recipientEntryCountedOffset).toBe(0);expect(h.afterCommit).toHaveBeenCalledOnce();
    const writes=h.calls.filter(c => /^(INSERT|UPDATE)/.test(c.sql));expect(writes.every(c => [MASTER,CLOSED,PART].some(t => c.sql.startsWith(`INSERT INTO ${t}`) || c.sql.startsWith(`UPDATE ${t}`)))).toBe(true);
    expect(writes.some(c => /wallet|balance_history|ledger_stock_events|ledger_stock_sale|ledger_stock_participation_closures|ON DUPLICATE/.test(c.sql))).toBe(false);
    expect(writes.find(c => c.sql.startsWith('UPDATE'))!.sql).toContain('updated_at=updated_at');
  });
  it('FIFO across source segments and previously sold quantity stays closed', async () => {
    const h=harness();await h.install();h.state.participants[0].remaining_quantity=3;
    h.state.participants.push({ ...clone(h.state.participants[0]),id:12,allocated_quantity:5,remaining_quantity:5,entry_price:90,assigned_at:'2026-11-21 10:00:00' });
    await submit(h,{ ...input,quantity:5 });expect(h.state.participants[0].allocated_quantity).toBe(10);expect(h.state.participants[0].remaining_quantity).toBe(0);
    expect(h.state.participants[1].remaining_quantity).toBe(3);expect(h.state.closures.map(c => c.quantity)).toEqual([3,2]);
    expect(h.state.closures.map(c => c.raw_realized_pnl)).toEqual([60,20]);
  });
  it('repeated transfers never carry previous source PnL into a new recipient', async () => {
    const h=harness();await h.install();await submit(h);
    await submit(h,{ ...input,fromUserId:3,toUserId:2,quantity:2,transferPrice:70 },'request_0002');
    expect(h.state.masters.map(m => m.raw_realized_pnl)).toEqual([80,20]);expect(h.state.participants.at(-1).entry_price).toBe(70);
    expect(h.state.participants.reduce((v,p) => v+p.remaining_quantity,0)).toBe(10);
    expect(h.state.participants[0].entry_price).toBe(100);
  });
  it('rollback closure failure fully reverses master/source/recipient and preview can retry', async () => {
    const h=harness();await h.install();const original=clone(h.state.participants),p=await h.service.previewStockParticipationTransfer(input);
    h.state.failTable=CLOSED;const args={ ...input,requestId:'request_0001',previewToken:p.previewToken };
    await expect(h.service.createStockParticipationTransfer(args)).rejects.toThrow('injected failure');expect(h.state.participants).toEqual(original);expect(h.state.masters).toEqual([]);
    expect(h.afterCommit).not.toHaveBeenCalled();h.state.failTable='';await h.service.createStockParticipationTransfer(args);expect(h.transactionCounts()).toEqual({ began:2,commits:1,rollbacks:1 });
  });
  it('idempotency returns committed record even after expiry/restart, mismatched payload rejects', async () => {
    const h=harness();await h.install();const r=await submit(h);h.setNow('2026-11-24T16:00:00+08:00');
    const restarted=createStockParticipationTransferService(h.deps);
    expect(await restarted.createStockParticipationTransfer({ ...input,requestId:'request_0001',previewToken:'expired' })).toEqual(r);
    await expect(restarted.createStockParticipationTransfer({ ...input,quantity:2,requestId:'request_0001',previewToken:'expired' })).rejects.toThrow('不同转让内容');
    expect(h.state.closures).toHaveLength(1);expect(h.transactionCounts().commits).toBe(1);
  });
  it('concurrent identical requests serialize and return one committed transfer', async () => {
    const h=harness();await h.install();const svc=h.concurrentService(),p=await svc.previewStockParticipationTransfer(input);
    const args={ ...input,requestId:'request_same',previewToken:p.previewToken };
    const [a,b]=await Promise.all([svc.createStockParticipationTransfer(args),svc.createStockParticipationTransfer(args)]);
    expect(a.id).toBe(b.id);expect(h.state.masters).toHaveLength(1);expect(h.state.participants[0].remaining_quantity).toBe(6);
    expect(h.transactionCounts()).toEqual({ began:2,commits:1,rollbacks:1 });
  });
  it('duplicate SQL insertion rolls back before conflict and never mutates source', async () => {
    const h=harness();await h.install();h.state.duplicate=true;const original=clone(h.state.participants);
    await expect(submit(h)).rejects.toThrow('并发转让冲突');expect(h.state.participants).toEqual(original);expect(h.transactionCounts().rollbacks).toBe(1);
  });
  it('source own exemption and recipient counted basis are separate; inherited source setting is never copied', async () => {
    const h=harness();await h.install();h.state.rules=[{ ledgerId:37,categoryId:90250,lotId:10,userId:1,version:1,enabled:true,thresholdPrice:90,downsidePercent:0,
      effectiveAt:'2026-11-19T00:00:00+08:00',startDate:'2026-11-19',baselineSource:'owner_threshold',baselineStatus:'ready',baselineRawPrice:90,baselineCountedPrice:90,currency:'CNY' }];
    h.state.overrides=[{ ledgerId:37,categoryId:90250,targetUserId:2,actorUserId:1,version:1,mode:'exempt',createdAt:'2026-11-19T00:00:00.000Z' }];
    const r=await submit(h);expect(r.rawRealizedPnl).toBe(80);expect(r.countedRealizedPnl).toBe(80);
    const c=(await readStockTransferClosures(h.conn,37,90250))[0];expect(c.recipientEntryCountedOffset).toBe(10);expect(c.entryCountedOffset).toBe(0);
    await submit(h,{ ...input,fromUserId:3,toUserId:2,quantity:2,transferPrice:70 },'request_0002');
    expect(h.state.masters[1].raw_realized_pnl).toBe(20);expect(h.state.masters[1].counted_realized_pnl).toBe(0);
    expect(h.state.rules).toHaveLength(1);expect(h.state.overrides).toHaveLength(1);expect(h.state.epochs).toEqual([]);
  });
  it('receiver later rule revision uses its immutable entry price, not stale saved offset, before a second transfer', async () => {
    const h=harness();await h.install();
    const firstRule:StockLotDownsideRule={ ledgerId:37,categoryId:90250,lotId:10,userId:1,version:1,
      enabled:true,thresholdPrice:90,downsidePercent:0,effectiveAt:'2026-11-19T00:00:00+08:00',
      startDate:'2026-11-19',baselineSource:'owner_threshold',baselineStatus:'ready',
      baselineRawPrice:90,baselineCountedPrice:90,currency:'CNY' };
    h.state.rules=[firstRule]; await submit(h);
    const original=clone(h.state.closures[0]);
    h.state.rules.push({ ...firstRule,version:2,thresholdPrice:95,baselineRawPrice:95,baselineCountedPrice:95 });
    await submit(h,{ ...input,fromUserId:3,toUserId:2,quantity:2,transferPrice:70 },'request_revision_2');
    expect(h.state.masters[1].raw_realized_pnl).toBe(20);
    expect(h.state.masters[1].counted_realized_pnl).toBe(0);
    expect(h.state.closures[1].entry_counted_offset).toBe(15);
    expect(h.state.closures[0]).toEqual(original);
  });
  it('legacy source member epoch offset is respected', () => {
    const rule:StockLotDownsideRule={ ledgerId:37,categoryId:90250,lotId:10,userId:1,version:1,enabled:true,thresholdPrice:90,downsidePercent:0,
      effectiveAt:'2026-11-19T00:00:00Z',baselineRawPrice:100,baselineCountedPrice:100,currency:'CNY' };
    const v=valueStockTransferSlice({ lotId:10,participationId:11,userId:2,categoryId:90250,entryPrice:80,quantity:2,transferPrice:70,
      assignedAt:'2026-11-20T10:00:00+08:00',effectiveAt:'2026-11-23T14:00:00+08:00',fxRate:1,rules:[rule],overrides:[],epochs:[{
        ledgerId:37,categoryId:90250,lotId:10,participationId:11,userId:2,effectiveAt:'2026-11-20T10:00:00+08:00',rawPrice:80,countedPrice:90,entryCountedOffset:10 }] });
    expect(v.rawRealizedPnl).toBe(20);expect(v.countedRealizedPnl).toBe(0);
  });
});
