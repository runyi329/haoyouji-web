import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { StockPortfolioReadCache } from './stock-portfolio-read-cache';

const source = readFileSync(new URL('./crypto-portfolio-settlement.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('offline.ts', source, ts.ScriptTarget.Latest, true);
const extract = (name: string) => {
  const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name)!;
  return ts.transpileModule(node.getText(ast).replace(/^export\s+/, ''), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
};
function fixture() {
  const cache = new StockPortfolioReadCache<any[]>();
  const payload = (categoryId: number) => ({ ledgerId: 37, categoryId, policyVersion: 'policy', snapshotDate: '2026-12-01',
    publishedAt: '2026-12-01T08:00:00Z', total: { snapshotDate: '2026-12-01', ready: true, totalPnl: null, marketValue: null },
    members: { '101': { snapshotDate: '2026-12-01', ready: true, totalPnl: null, marketValue: null, downsideRuleAudit: ['private'] },
      '202': { snapshotDate: '2026-12-01', ready: true, totalPnl: 20, marketValue: 300 } }, observations: {} });
  let failed = false;
  const conn = { execute: vi.fn(async (sql: string, params: any[]) => {
    if (!sql.startsWith('SELECT')) throw new Error('write forbidden');
    if (failed) throw new Error('db offline');
    await new Promise(resolve => setTimeout(resolve, 1));
    return [[{ payload: JSON.stringify(payload(params[1])) }]];
  }) };
  const deps = { LEDGER_ID: 37, POLICY: 'policy', validateId: (id: number) => { if (id <= 0) throw new Error('invalid id'); },
    cryptoPortfolioBeijingDate: () => '2026-12-01', cryptoPortfolioCutoffAt: () => new Date('2026-12-01T07:05:00Z'),
    readStockLotDownsideRules: vi.fn(async () => []), readUserTagDownsideOverrides: vi.fn(async () => []),
    isUserTagDownsideExempt: () => false, missingTable: () => false, decodePayload: JSON.parse,
    readHistory: vi.fn(() => { throw new Error('no economic reconstruction needed'); }),
    cryptoPortfolioDownsideFingerprint: () => 'no-rules', derivedCalendarCaches: cache,
    readActivation: vi.fn(async () => '2026-12-01'), shiftStockSessionDate: () => '2026-12-02',
    pendingCryptoCalendarSnapshot: () => { throw new Error('all dates published'); },
    getDbConnection: () => { throw new Error('must provide SELECT-only mock'); } };
  const { read, calendar } = new Function(...Object.keys(deps), `${extract('readDerivedPayloads')}; ${extract('readCryptoPortfolioCalendar')}; return {read: readDerivedPayloads, calendar: readCryptoPortfolioCalendar};`)(...Object.values(deps));
  return { conn, deps, cache, payload, read, calendar, fail: () => { failed = true; }, recover: () => { failed = false; } };
}
afterEach(() => vi.useRealTimers());
describe('loading read sharing / no application or production I/O', () => {
  const now = new Date('2026-12-01T09:00:00Z');
  it('no-retro total + two different viewers share exactly one wide SELECT, never share private output', async () => {
    const f = fixture();
    const [total, a, b] = await Promise.all([undefined, 101, 202].map(userId => f.calendar(90250, userId, now, f.conn)));
    expect(f.conn.execute).toHaveBeenCalledTimes(1);
    expect(f.deps.readHistory).not.toHaveBeenCalled();
    expect(total[0]).toMatchObject({ totalPnl: null, marketValue: null });
    expect(a[0]).toMatchObject({ totalPnl: null, marketValue: null });
    expect(a[0]).not.toHaveProperty('downsideRuleAudit');
    expect(b[0]).toMatchObject({ totalPnl: 20, marketValue: 300 });
    a[0].totalPnl = 999;
    expect((await f.calendar(90250, 101, now, f.conn))[0].totalPnl).toBeNull();
    expect(JSON.stringify(a)).not.toContain('300');
    expect(f.deps.readStockLotDownsideRules).toHaveBeenCalledTimes(4); // fresh rules/overrides on every request
  });
  it('publication/transaction bypass reads are always fresh, and never contaminate display cache', async () => {
    const f = fixture();
    await f.read(f.conn, 90250, '2026-12-01', now);
    await f.read(f.conn, 90250, '2026-12-01', now, false);
    await f.read(f.conn, 90250, '2026-12-01', now, false);
    await f.read(f.conn, 90250, '2026-12-01', now);
    expect(f.conn.execute).toHaveBeenCalledTimes(3);
    expect(f.deps.readUserTagDownsideOverrides).toHaveBeenCalledTimes(2);
  });
  it('category invalidation reloads only its own history; executor identities never share', async () => {
    const f = fixture();
    await Promise.all([90250, 90268].map(id => f.read(f.conn, id, '2026-12-01', now)));
    f.cache.clear('90268');
    await f.read(f.conn, 90250, '2026-12-01', now);
    await f.read(f.conn, 90268, '2026-12-01', now);
    expect(f.conn.execute).toHaveBeenCalledTimes(3);
    const other = { execute: f.conn.execute };
    await f.read(other, 90250, '2026-12-01', now);
    expect(f.conn.execute).toHaveBeenCalledTimes(4);
  });
  it('failed pending reads are evicted; rule/permission failures never become valid cached results', async () => {
    const f = fixture(); f.fail();
    await expect(f.read(f.conn, 90250, '2026-12-01', now)).rejects.toThrow('db offline');
    f.recover(); await f.read(f.conn, 90250, '2026-12-01', now);
    f.deps.readUserTagDownsideOverrides.mockRejectedValueOnce(new Error('permission source offline'));
    await expect(f.read(f.conn, 90250, '2026-12-01', now)).rejects.toThrow('permission source offline');
    expect(f.conn.execute).toHaveBeenCalledTimes(2);
  });
  it('invalidation during an old pending read cannot resurrect it; unrelated pending scopes still coalesce', async () => {
    const cache = new StockPortfolioReadCache<number>(), conn = {};
    let finish!: (n: number) => void;
    const old = cache.read(conn, '37:90250', 'v1', () => new Promise<number>(resolve => { finish = resolve; }));
    await Promise.resolve();
    const other = cache.read(conn, '37:90268', 'v1', async () => 68);
    cache.clear('37:90250');
    const fresh = cache.read(conn, '37:90250', 'v1', async () => 2);
    finish(1); expect(await old).toBe(1); expect(await fresh).toBe(2);
    expect(cache.read(conn, '37:90250', 'v1', async () => 3)).toBe(fresh);
    expect(cache.read(conn, '37:90268', 'v1', async () => 99)).toBe(other);
  });
  it('short TTL starts at completion; no permanently cached missing value', async () => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    const cache = new StockPortfolioReadCache<null | number>(100), conn = {};
    const first = cache.read(conn, '37:90250', '', async () => null);
    expect(await first).toBeNull(); vi.setSystemTime(101);
    expect(await cache.read(conn, '37:90250', '', async () => 7)).toBe(7);
  });
  it('source SQL is scoped quote-only projection; all existing authorization remains before reads', () => {
    const stock = readFileSync(new URL('./ledger-stock-portfolio.ts', import.meta.url), 'utf8');
    const evidence = stock.slice(stock.indexOf('async function loadStockLotDownsideHistoricalEvidence'), stock.indexOf('const historicalDownsideEvidence'));
    expect(evidence).toContain("'ledgerId',JSON_EXTRACT(payload,'$.ledgerId')");
    expect(evidence).toContain("'quotes',JSON_EXTRACT(payload,'$.quotes')");
    expect(evidence).toContain('WHERE ledger_id=? AND category_id=?');
    expect(evidence).not.toContain('SELECT payload FROM ledger_crypto');
    const portfolio = stock.slice(stock.indexOf('export async function getStockTagPortfolio'), stock.indexOf('export async function getStockTagCurrentMarketValue'));
    expect(portfolio.indexOf('assertStockPresentationReadAccess')).toBeLessThan(portfolio.indexOf('buildPortfolio('));
    expect(stock).toContain('invalidateMemberStockReadCaches(access.categoryId)');
    expect(source).toContain('invalidateCryptoPortfolioDerivedReadCaches(categoryId)');
  });
});
