import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getBusinessAnalytics } from './ledger-business-analytics';
const getLedgerDb = vi.hoisted(() => vi.fn());
vi.mock('./db', () => ({ getLedgerDb }));
const input = { userId: 7, ledgerIds: [105, 52, 37], startDate: '2026-12-01', endDate: '2026-12-16', previousStartDate: '2026-11-15', previousEndDate: '2026-11-30' };
function setup(memberships: unknown[], books: unknown[]) {
  const db = { select: vi.fn((columns: Record<string, unknown>) => {
    let table = '';
    const query: any = {
      from: vi.fn((value: any) => { table = value?.[Symbol.for('drizzle:Name')] || ''; return query; }),
      where: vi.fn(() => {
        if (table === 'ledger_members' && !query.leftJoin.mock.calls.length) return Promise.resolve(memberships);
        if (table === 'ledgers') return Promise.resolve(books);
        if (table === 'ledger_categories' || table === 'ledger_members') return Promise.resolve([]);
        if (table === 'ledger_records' && 'count' in columns) return Promise.resolve([{ count: 0 }]);
        return query;
      }),
      leftJoin: vi.fn(() => query),
      limit: vi.fn(() => Promise.resolve([])),
    };
    return query;
  }) };
  getLedgerDb.mockResolvedValue(db); return db;
}
describe('经营分析接口权限和可比范围', () => {
  beforeEach(() => vi.clearAllMocks());
  it('无读取权限时不查询任何记录', async () => { const db = setup([{ ledgerId: 105, permissionView: 'none' }], []); const r = await getBusinessAnalytics(input); expect(r.scope.totalRecordCount).toBe(0); expect(db.select).toHaveBeenCalledTimes(1); });
  it('请求特殊账本不返回记录，仅显示可读普通生意账本', async () => { setup([{ ledgerId: 105, permissionView: 'all' }, { ledgerId: 52, permissionView: 'all' }, { ledgerId: 37, permissionView: 'all' }], [{ id: 105, name: '经营账本' }]); const r = await getBusinessAnalytics(input); expect(r.ledgers.map(book => book.id)).toEqual([105]); expect(r.scope.excludedLedgerCount).toBe(2); });
  it('拒绝无效日期、非等长上期和超过8本', async () => { await expect(getBusinessAnalytics({ ...input, endDate: '2026-02-30' })).rejects.toMatchObject({ code: 'BAD_REQUEST' }); await expect(getBusinessAnalytics({ ...input, previousStartDate: '2026-11-14' })).rejects.toMatchObject({ code: 'BAD_REQUEST' }); const r = await getBusinessAnalytics({ ...input, ledgerIds: Array.from({ length: 9 }, (_, i) => i + 1) }); expect(r.scope.totalRecordCount).toBe(0); });
  it('超过一万笔返回可理解的错误而非截断统计', async () => { const db = setup([{ ledgerId: 105, permissionView: 'all' }], [{ id: 105, name: '经营账本' }]); const realSelect = db.select.getMockImplementation()!; db.select.mockImplementation((columns: any) => { if ('count' in columns) { const q: any = { from: vi.fn(() => q), where: vi.fn(() => Promise.resolve([{ count: 10001 }])) }; return q; } return realSelect(columns); }); await expect(getBusinessAnalytics({ ...input, ledgerIds: [105] })).rejects.toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('超过1万笔') }); });
});
