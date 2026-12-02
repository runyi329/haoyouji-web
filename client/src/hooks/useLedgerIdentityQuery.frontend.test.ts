import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { isLedgerAccessError, isLedger37EntryRead, ledgerReadIdentityKey, ledgerIdentityQueryKey, readForLedgerIdentity, stockPortfolioRefreshInterval } from './useLedgerIdentityQuery';
import { compareLedgerAccountPriority } from '../lib/ledger-account-priority';

const root = new URL('../../../', import.meta.url);
const source = readFileSync(new URL('client/src/hooks/useLedgerIdentityQuery.ts', root), 'utf8');
const aa = readFileSync(new URL('client/src/pages/LedgerDetailAA.tsx', root), 'utf8');
const stock = readFileSync(new URL('client/src/pages/StockTagPortfolio.tsx', root), 'utf8');
const main = readFileSync(new URL('client/src/main.tsx', root), 'utf8');
const identity = { ledgerId: 37, userId: 870413, targetUserId: 870413, viewAsUserId: null };
const prefix = [['ledger', 'getMyInitialBalances'], { input: { ledgerId: 37 }, type: 'query' }];
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }
function extract(text: string, name: string, scope: Record<string, any>) {
  const file = ts.createSourceFile('frontend.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let code = '';
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) code = node.getText(file).replace(/^export\s+(default\s+)?/, '');
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === name && node.initializer) code = node.initializer.getText(file);
    ts.forEachChild(node, visit);
  };
  visit(file); if (!code) throw new Error(`Missing actual frontend expression: ${name}`);
  const js = ts.transpileModule(`const actual = ${code}`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  return new Function(...Object.keys(scope), `${js};return actual`)(...Object.values(scope));
}
function harness() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const current = { current: '' }; let observer: QueryObserver<any> | undefined, dispose: (() => void) | undefined;
  const hook = extract(source, 'useLedgerIdentityQuery', {
    useRef: () => current, ledgerReadIdentityKey, ledgerIdentityQueryKey, readForLedgerIdentity, isLedgerAccessError, LEDGER_READ_GC_MS: 300_000,
    useQuery: (options: any) => {
      if (!observer) { observer = new QueryObserver(client, options); dispose = observer.subscribe(() => {}); }
      else observer.setOptions(options);
      return observer.getCurrentResult();
    },
  });
  const render = (read: any, overrides = {}) => hook({ identity, queryKey: prefix, read, ...overrides });
  return { client, render, close: () => { dispose?.(); client.clear(); } };
}

describe('真实QueryObserver × 实际身份hook', () => {
  it('首次没有数据保持undefined，不能伪造0；刷新保留既有核验值和null缺价', async () => {
    const h = harness(); const first = deferred<any>();
    expect(h.render(() => first.promise)).toMatchObject({ data: undefined, isPending: true });
    const verified = { balances: { R1: 123 }, marketPrice: null };
    first.resolve(verified); await flush();
    expect(h.render(() => Promise.resolve(verified)).data).toEqual(verified);
    const next = deferred<any>(); h.render(() => next.promise);
    void h.client.invalidateQueries({ queryKey: prefix }); await flush();
    const refreshing = h.render(() => next.promise);
    expect(refreshing).toMatchObject({ data: verified, isPending: false, isFetching: true });
    next.resolve({ balances: { R1: 124 }, marketPrice: null }); await flush();
    expect(h.render(() => next.promise).data).toEqual({ balances: { R1: 124 }, marketPrice: null }); h.close();
  });
  it('仅同scope可复用，ledger/user/target/viewAs四类切换均未知', async () => {
    const h = harness(); const read = vi.fn(async () => ({ balances: { R1: 99 } }));
    h.render(read); await flush(); expect(h.render(read).data.balances.R1).toBe(99);
    for (const patch of [{ ledgerId: 52 }, { userId: 28 }, { targetUserId: 123 }, { viewAsUserId: 123 }]) {
      const wait = deferred<any>(); const switched = h.render(() => wait.promise, { identity: { ...identity, ...patch } });
      expect(switched.data).toBeUndefined(); expect(switched.isPending).toBe(true);
    }
    expect(h.render(read).data.balances.R1).toBe(99); h.close();
  });
  it('切换后旧响应不得写入新身份，即使传输层忽略abort', async () => {
    const h = harness(); const old = deferred<any>(), fresh = deferred<any>();
    h.render(() => old.promise);
    const other = { ...identity, targetUserId: 123, viewAsUserId: 123 };
    h.render(() => fresh.promise, { identity: other }); old.resolve({ balances: { secret: 999 } }); await flush();
    expect(h.render(() => fresh.promise, { identity: other }).data).toBeUndefined();
    fresh.resolve({ balances: { own: 5 } }); await flush();
    expect(h.render(() => fresh.promise, { identity: other }).data).toEqual({ balances: { own: 5 } }); h.close();
  });
  it('瞬时网络错误保留同scope数据；权限拒绝清除可见数据且不重试', async () => {
    const h = harness(); const value = { balances: { R1: 10 } };
    h.render(async () => value); await flush();
    // Disable retries only in this test, to observe transient failure immediately.
    const key = ledgerIdentityQueryKey(prefix, identity);
    h.client.setQueryDefaults(key, { retry: false });
    const network = new Error('network'); h.client.getQueryCache().find({ queryKey: key })!.setState({ error: network, status: 'error' });
    expect(h.render(async () => value).data).toEqual(value);
    const denied = Object.assign(new Error('无权限'), { data: { code: 'FORBIDDEN' } });
    h.client.getQueryCache().find({ queryKey: key })!.setState({ error: denied, status: 'error' });
    expect(h.render(async () => value).data).toBeUndefined();
    expect(isLedgerAccessError(denied)).toBe(true); h.close();
  });
  it('未确认auth身份或目标时不调用queryFn，不放开权限门控', async () => {
    const h = harness(); const read = vi.fn(async () => ({}));
    h.render(read, { identity: { ...identity, userId: 0 } }); await flush(); expect(read).not.toHaveBeenCalled(); h.close();
  });
});

describe('race和失效边界', () => {
  it('请求之前及返回之后都检验scope；abort不能提交数据', async () => {
    let scope = 'old'; const c = new AbortController(); const read = vi.fn(async () => 1);
    await expect(readForLedgerIdentity('new', () => scope, c.signal, read)).rejects.toThrow('视角已切换'); expect(read).not.toHaveBeenCalled();
    const pending = deferred<number>(); const result = readForLedgerIdentity('old', () => scope, c.signal, () => pending.promise);
    scope = 'new'; pending.resolve(3); await expect(result).rejects.toThrow('视角已切换');
    c.abort(); await expect(readForLedgerIdentity('new', () => scope, c.signal, read)).rejects.toThrow('视角已切换');
  });
  it('tRPC prefix partial invalidation仍能命中身份键，不污染其他账本', async () => {
    const client = new QueryClient(); const current = ledgerIdentityQueryKey(prefix, identity);
    const other = ledgerIdentityQueryKey([['ledger', 'getMyInitialBalances'], { input: { ledgerId: 52 }, type: 'query' }], { ...identity, ledgerId: 52 });
    client.setQueryData(current, { saved: 1 }); client.setQueryData(other, { saved: 2 });
    await client.invalidateQueries({ queryKey: prefix, refetchType: 'none' });
    expect(client.getQueryState(current)?.isInvalidated).toBe(true); expect(client.getQueryState(other)?.isInvalidated).toBe(false); client.clear();
  });
});

describe('加载分离与有限刷新', () => {
  it('轻身份读单发，别的账本和非白名单仍按原分流', () => {
    expect(isLedger37EntryRead('auth.me', undefined)).toBe(true);
    for (const name of ['ledger.getCategories', 'ledger.getMyInitialBalances', 'getDividendSummary', 'ledger.getStockTagCalendar']) {
      expect(isLedger37EntryRead(name, { ledgerId: 37 })).toBe(true); expect(isLedger37EntryRead(name, { ledgerId: 52 })).toBe(false);
    }
    expect(isLedger37EntryRead('getCryptoPrices', undefined)).toBe(false); expect(main).toContain('if (isLedger37EntryRead(op.path, op.input)) return true');
  });
  it('R1缺价15/30/60秒有界退避，数字币10秒，无权限停止，null不被造价', () => {
    const data = { positions: [{ symbol: 'A:600000', hasPrice: false, marketPrice: null }], summary: { marketValue: null } };
    expect([1, 2, 3, 8].map(dataUpdateCount => stockPortfolioRefreshInterval({ state: { data, dataUpdateCount } }, true, false))).toEqual([15_000, 30_000, 60_000, 60_000]);
    expect(data.positions[0].marketPrice).toBeNull();
    expect(stockPortfolioRefreshInterval({ state: { data: { positions: [{ symbol: 'CRYPTO:ETH-USDT' }] } } }, true, false)).toBe(10_000);
    expect(stockPortfolioRefreshInterval({ state: { error: { data: { code: 'FORBIDDEN' } } } }, true, false)).toBe(false);
  });
  it('分配回调不等待慢行情、不再重复等待矩阵，且仅当前ledger/category失效', async () => {
    const never = new Promise(() => {}), calls: any[] = [];
    const invalidate = vi.fn((input: any) => { calls.push(input); return never; });
    const refresh = extract(stock, 'refreshStockAllocation', { utils: { ledger: { getStockTagPortfolio: { invalidate }, getStockLotParticipationMatrix: { invalidate }, getMyStockTagParticipantPortfolio: { invalidate }, getStockTagPublicPortfolio: { invalidate } } }, ledgerIdentityQueryKey, getQueryKey: () => prefix, trpc: { ledger: { getStockLotParticipationMatrix: {} } }, allocationReadIdentity: identity, identityInput: { viewAsUserId: 870413 }, ledgerId: 37, categoryId: 90250, effectiveUserId: 870413, currentUser: { id: 870413 }, queryClient: { invalidateQueries: vi.fn(() => never) }, toast: { info: vi.fn() } });
    const finished = await Promise.race([refresh().then(() => 'saved'), new Promise(resolve => setTimeout(() => resolve('blocked'), 30))]);
    expect(finished).toBe('saved'); expect(calls.every(input => input.ledgerId === 37 && input.categoryId === 90250 && input.viewAsUserId === 870413)).toBe(true);
    const refreshView = aa.slice(aa.indexOf('  const refreshLedgerView = '), aa.indexOf('  // 获取当前选中标签的配置'));
    expect(refreshView).not.toContain('trpcUtils.invalidate()');
    expect(aa).not.toMatch(/useEffect\(\(\) => \{\s*if \(selectedTagId === null\) return;\s*void refetchTransactions/);
  });
  it('子组合复用已核验父context；错误或AI仍保持原安全门控', () => {
    expect(stock).toContain('context.viewerUserId === props.effectiveUserId');
    expect(stock).toContain('return <StandaloneStockPresentation props={props} />');
    expect(stock).toContain('if (knownSelfAIgate) return <Ledger37AiStockParticipationView');
    expect(stock).toContain('if (isLedgerAccessError(error) || !data)');
    expect(aa).toContain('r1PresentationQuery.isPending || r1PresentationQuery.isError');
  });
});

describe('LedgerDetailAA实际排序和R1财务边界', () => {
  it('所有name/tag.name账户排序先R1再R2，早于暂停、金额、手工排序', () => {
    const file = ts.createSourceFile('aa.tsx', aa, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); const comparators: string[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'sort' && node.arguments[0] && node.arguments[0].getText(file).includes('compareLedgerAccountPriority')) comparators.push(node.arguments[0].getText(file));
      ts.forEachChild(node, visit);
    }; visit(file); expect(comparators).toHaveLength(6);
    const rows = ['X', 'R2', 'R1'].map(name => ({ name, tag: { name, marginCny: 5 }, isPaused: name !== 'X', val: name === 'X' ? 100 : 1, todayPnl: 1, days: 1, latestPnl: 1 }));
    for (const code of comparators) {
      const comparator = extract(`const actualSort = ${code}`, 'actualSort', { compareLedgerAccountPriority, getIsPaused: () => false, overviewOrder: new Map(), initialBalancesData: {}, overviewSort: { col: 'amount', dir: 'desc' } });
      expect([...rows].sort(comparator).map(row => row.name)).toEqual(['R1', 'R2', 'X']);
    }
    const financialR1 = extract(aa, 'isR1Tag', {}); expect(financialR1('R1')).toBe(true); expect(financialR1('R2')).toBe(false);
  });
});
