import { describe, expect, it, vi } from 'vitest';
vi.mock('./db', () => ({ getDbTransactionConnection: async () => { throw new Error('No default database in source identity test'); } }));
import { recordMibanOperationEventInTransaction, type OperationsSqlExecutor } from './miban-operations';

function fixture() {
  const order = { id: 501, orderNo: 'PRIVATE-SOURCE-501', userId: 7, status: 'shipped', createdAt: '2026-11-27T16:00:00Z', updatedAt: '2026-11-27T16:00:00Z', scheduledShipDate: null };
  const payments: Array<Record<string, unknown>> = [
    { user_id: 7, asset_code: 'CNY', amount: '1.000000000000000001', refunded: 0, refund_entry_id: null },
    { user_id: 7, asset_code: 'ETH', amount: '0.000000000000000001', refunded: 0, refund_entry_id: null },
  ];
  let state: { source_hash: string; revision: number } | null = null;
  const tasks: string[] = [];
  const trace: string[] = [];
  const db: OperationsSqlExecutor = { async execute(sql, values = []) {
    trace.push(sql);
    if (sql.startsWith('SELECT id,orderNo,userId,status,createdAt,updatedAt,scheduledShipDate,UNIX_TIMESTAMP')) return [[{ ...order }], []];
    if (sql.startsWith('SELECT s.supplier_id AS scopeSupplierId')) return [[], []];
    if (sql.includes('FROM miban_aftersale_cases') || sql.includes('FROM miban_aftersale_requests') || sql.includes('FROM miban_operation_refund_failures') || sql.includes('FROM miban_aftersale_item_cases')) return [[], []];
    if (sql.startsWith('SELECT user_id,asset_code,amount,refunded,refund_entry_id FROM miban_order_wallet_payments')) return [payments.map(payment => ({ ...payment })), []];
    if (sql.startsWith('SELECT * FROM miban_operation_tasks')) return [[], []];
    if (sql.startsWith('INSERT INTO miban_operation_tasks')) { tasks.push(String(values[4])); return [{ affectedRows: 1 }, []]; }
    if (sql.startsWith('SELECT source_hash,revision FROM miban_operation_state')) return [state ? [{ ...state }] : [], []];
    if (sql.startsWith('INSERT INTO miban_operation_state')) { state = { source_hash: String(values[1]), revision: 1 }; return [{ affectedRows: 1 }, []]; }
    if (sql.startsWith('UPDATE miban_operation_state')) { state = { source_hash: String(values[0]), revision: Number(values[1]) }; return [{ affectedRows: 1 }, []]; }
    if (sql.startsWith('SELECT input_hash FROM miban_operation_outbox')) return [[], []];
    if (sql.startsWith('INSERT INTO miban_operation_outbox')) return [{ affectedRows: 1 }, []];
    throw new Error('Unsupported source identity fixture SQL: ' + sql);
  } };
  let event = 0;
  async function capture() {
    event += 1;
    await recordMibanOperationEventInTransaction(db, { orderId: order.id, actorId: 7, eventType: 'order_updated', eventKey: 'private-source:' + event });
    return { hash: state!.source_hash, revision: state!.revision };
  }
  return { order, payments, tasks, trace, capture };
}

describe('phase3 operational source identity preservation', () => {
  it('actual hook retains a stable fingerprint for unchanged source facts', async () => {
    const f = fixture();
    const before = await f.capture();
    expect(await f.capture()).toEqual(before);
    expect(f.trace.every(sql => !/^(CREATE|ALTER|DELETE|DROP)\b/.test(sql))).toBe(true);
    expect(f.trace.some(sql => /wallet_asset_entries|af_manual_balances/.test(sql))).toBe(false);
  });
  it('changing payment owner with unchanged native amount and refund flags changes the source and creates review', async () => {
    const f = fixture();
    const before = await f.capture();
    f.payments[0].user_id = 8;
    const after = await f.capture();
    expect(after.hash).not.toBe(before.hash);
    expect(after.revision).toBe(before.revision + 1);
    expect(f.tasks).toContain('refund_review');
  });
  it('changing buyer identity without changing order update time invalidates the current source', async () => {
    const f = fixture();
    const before = await f.capture();
    f.order.userId = 9;
    const after = await f.capture();
    expect(after.hash).not.toBe(before.hash);
    expect(f.tasks).toContain('refund_review');
  });
  it('removing an original asset changes the full source collection fingerprint without inventing a refund', async () => {
    const f = fixture();
    const before = await f.capture();
    f.payments.pop();
    const after = await f.capture();
    expect(after.hash).not.toBe(before.hash);
    expect(f.payments[0].refunded).toBe(0);
    expect(f.trace.some(sql => /^(INSERT|UPDATE).*miban_order_wallet_payments/.test(sql))).toBe(false);
  });
  it('duplicate assets alter validity as well as collection and create refund review', async () => {
    const f = fixture();
    const before = await f.capture();
    f.payments[1].asset_code = 'CNY';
    const after = await f.capture();
    expect(after.hash).not.toBe(before.hash);
    expect(f.tasks).toContain('refund_review');
  });
});
