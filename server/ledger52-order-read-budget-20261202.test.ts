import { readFileSync } from 'node:fs';
import { createContext, Script } from 'node:vm';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AI_WALLET_ASSETS } from '../shared/ai-wallet-assets';
import { getOrderCryptoQuoteSymbols } from './crypto-order-quote-symbols';

// 仅加载源码文本及两个无 DB/HTTP 副作用的纯目录/符号模块；绝不 import routers 或服务器 runtime。
// 与旧投影测试不同，这里执行完整生产 query callback，包括权限、SELECT、实际行情 await 和 return。
const source = ts.createSourceFile('routers.ts', readFileSync(new URL('./routers.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const budgetSource = ts.createSourceFile('read-only-display-budget.ts', readFileSync(new URL('./read-only-display-budget.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const entryNames = ['funderGetAssetOrders', 'funderAdminGetOrderViews'] as const;
type EntryName = typeof entryNames[number];
function nodes<T extends ts.Node>(root: ts.Node, guard: (node: ts.Node) => node is T): T[] {
  const found: T[] = [];
  const visit = (node: ts.Node) => { if (guard(node)) found.push(node); ts.forEachChild(node, visit); };
  visit(root);
  return found;
}
function required<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw Error(`Missing production AST: ${label}`);
  return value;
}
function extractCallback(name: EntryName): ts.ArrowFunction {
  const property = required(nodes(source, ts.isPropertyAssignment).find(node => node.name.getText(source) === name), name);
  const query = required(nodes(property.initializer, ts.isCallExpression).find(node => ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'query'), `${name}.query`);
  const callback = query.arguments[0];
  if (!ts.isArrowFunction(callback) || !ts.isBlock(callback.body)) throw Error('Expected a full query arrow/block');
  return callback;
}
const callbacks = new Map(entryNames.map(name => [name, extractCallback(name)]));
const budgetFunction = required(nodes(budgetSource, ts.isFunctionDeclaration).find(node => node.name?.text === 'readWithinDisplayBudget'), 'readWithinDisplayBudget');
const printer = ts.createPrinter();
// 去掉 export 声明而非重写算法；生产 Promise.race/finally/timer 完整进入 VM。
const budgetText = printer.printNode(ts.EmitHint.Unspecified, ts.factory.updateFunctionDeclaration(
  budgetFunction, undefined, budgetFunction.asteriskToken, budgetFunction.name,
  budgetFunction.typeParameters, budgetFunction.parameters, budgetFunction.type, budgetFunction.body,
), budgetSource);
function compile(name: EntryName, bindings: Record<string, unknown>) {
  const output = ts.transpileModule(`${budgetText}\nconst handler = ${callbacks.get(name)!.getText(source)}; handler;`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
    transformers: { before: [context => root => {
      const visit: ts.Visitor = node => ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword
        ? ts.factory.createCallExpression(ts.factory.createIdentifier('offlineImport'), undefined, node.arguments)
        : ts.visitEachChild(node, visit, context);
      return ts.visitNode(root, visit) as ts.SourceFile;
    }] },
  }).outputText;
  const forbidden = () => { throw Error('Real module/HTTP/socket/abort forbidden in offline handler test'); };
  return new Script(output, { filename: `${name}.production-handler.vm.js` }).runInContext(createContext({
    Buffer, Date, setTimeout, clearTimeout,
    fetch: forbidden, require: forbidden, process: undefined,
    XMLHttpRequest: forbidden, WebSocket: forbidden, AbortController: forbidden,
    console: { log: () => {}, warn: () => {}, error: () => {} }, ...bindings,
  }), { timeout: 1_000 }) as (args: { ctx: { user: { id: number } }; input: Record<string, unknown> }) => Promise<any>;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
function makeOrder(id: number, ledgerId: number, status = 'active') {
  return {
    id, ledger_id: ledgerId, user_id: 870413, order_no: `OFFLINE-DB-${id}`,
    status, owner_member_role: 'owner', username: 'offline-owner', owner_display_name: '真实查询行fixture',
    amount: '12345.67890123', buy_price: '2345.67', buy_quantity: '5.26315789', coin: 'ETH',
    interest_base: '12345.67890123', interest_base_currency: 'USDT', interest_rate_annual: '8.75',
    collateral_assets: JSON.stringify([{ coin: 'BTC', qty: '0.125', source: 'manual' }]),
    display_config: '{}', public_note: `SQL row ${id}`, created_at: '2026-12-01',
    settled_at: status === 'settled' ? '2026-12-01T10:00:00.000Z' : null,
  };
}
type Fixture = { ledgerId?: number; role?: string | null; userId?: number; viewAsUserId?: number };
function harness(name: EntryName, fixture: Fixture = {}) {
  const ledgerId = fixture.ledgerId ?? 52;
  const role = fixture.role === undefined ? 'owner' : fixture.role;
  const rows = [makeOrder(130, ledgerId), makeOrder(131, ledgerId, 'settled')];
  const originalRows = JSON.stringify(rows);
  const trace: Array<{ sql: string; params: unknown[] }> = [];
  const events: string[] = [];
  const violations: string[] = [];
  const imports: string[] = [];
  const flight = deferred<void>();
  const cache: Record<string, number> = {};
  const cancel = vi.fn(() => { throw Error('Shared flight must never be cancelled'); });
  Object.assign(flight.promise, { cancel, abort: cancel });
  const execute = async (query: unknown, params: unknown[] = []) => {
    const text = String(query).replace(/\s+/g, ' ').trim();
    // 即便 handler catch 吞掉异常，violations 仍令测试失败；SELECT 内也禁多语句/写入/锁表。
    if (!/^SELECT\b/i.test(text) || /;|\b(?:INSERT|UPDATE|DELETE|REPLACE|ALTER|CREATE|DROP|TRUNCATE|CALL|GRANT|REVOKE|INTO\s+OUTFILE|FOR\s+UPDATE|LOCK\s+IN\s+SHARE)\b/i.test(text)) {
      violations.push(text);
      throw Error(`Mutation/DDL forbidden: ${text}`);
    }
    trace.push({ sql: text, params });
    if (/^SELECT role FROM ledger_members/.test(text)) {
      events.push('permission:select');
      return [role ? [{ role }] : [], []];
    }
    if (/FROM ledger_order_participants\b/.test(text)) return [[], []];
    if (/FROM ledger_orders\b/.test(text)) {
      events.push('orders:select');
      return [structuredClone(rows), []];
    }
    if (/FROM (?:ledger_order_payments|ai_wallet_asset_collateral_locks|ai_wallet_project_holds)\b/.test(text)) return [[], []];
    throw Error(`Unsupported offline SELECT: ${text}`);
  };
  const conn = { execute };
  const getDbConnection = vi.fn(async () => conn);
  const sql: any = (strings: TemplateStringsArray, ...values: unknown[]) => strings.reduce((text, part, i) => text + part + (i < values.length ? String(values[i]) : ''), '');
  sql.raw = (value: unknown) => value;
  class TRPCError extends Error {
    code: string;
    constructor(options: { code: string; message: string }) { super(options.message); this.code = options.code; }
  }
  const ensureCryptoSpotPrices = vi.fn((symbols: string[]) => { events.push('quotes:start'); return flight.promise; });
  // 本地扫描器 stub 只读缓存；未完成行情返回 null，不补 0、USDT=1 或陈旧价格。
  const getLatestPrice = vi.fn((coin: string) => { events.push('quotes:cache-read'); return cache[coin] ?? null; });
  const parse = (value: unknown) => typeof value === 'string' ? JSON.parse(value) : value;
  const identity = (value: unknown) => value;
  const handler = compile(name, {
    TRPCError, sql, AI_WALLET_ASSETS, getOrderCryptoQuoteSymbols,
    getLedgerDb: async () => conn, getDbConnection,
    parseFunderParticipantSnapshot: parse, parseFunderJsonArray: (value: unknown) => parse(value) ?? [],
    restoreLegacyPersonalAssetCoin: identity, syncFunderParticipantCollateralSnapshot: identity,
    syncFunderParticipantOwnerGroupInterestSnapshot: identity, resolveFunderOwnerVisibilitySnapshot: identity,
    resolveFunderPublicNoteForView: (order: any, snapshot: any) => snapshot?.public_note ?? order.public_note ?? null,
    getFunderOwnerGroupInterestScopes: () => ({ paid: 'separate' }),
    hasFunderPublicNoteContent: (value: unknown) => typeof value === 'string' && value.trim().length > 0,
    offlineImport: async (module: string) => {
      imports.push(module);
      if (module === './db') return { getDbConnection };
      if (module === './price-scanner') return { ensureCryptoSpotPrices, getLatestPrice };
      violations.push(`unexpected import: ${module}`);
      throw Error(`Real dynamic import forbidden: ${module}`);
    },
  });
  return {
    call: () => handler({ ctx: { user: { id: 870413 } }, input: { ledgerId, userId: fixture.userId, viewAsUserId: fixture.viewAsUserId } }),
    flight, ensureCryptoSpotPrices, getLatestPrice, imports, trace, events, violations, cancel,
    publish: () => { Object.assign(cache, { ETH: 2400.25, BTC: 95000.5 }); flight.resolve(); },
    assertReadOnly: () => { expect(violations).toEqual([]); expect(JSON.stringify(rows)).toBe(originalRows); expect(cancel).not.toHaveBeenCalled(); },
    assertOrders: (result: any) => {
      expect(result.orders).toHaveLength(rows.length);
      for (const row of rows) {
        const order = result.orders.find((value: any) => value.id === row.id);
        expect(order).toMatchObject(row); // 返回 DB SELECT 行，而非超时制造 []/假单/改资金数据。
      }
    },
  };
}
function observe<T>(promise: Promise<T>) {
  let settled = false;
  const watched = promise.then(value => { settled = true; return value; });
  return { promise: watched, settled: () => settled };
}
async function flush() { for (let i = 0; i < 40; i++) await Promise.resolve(); }

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-02T03:00:00.000Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('ledger52 两个真实完整只读订单 handler 行情预算（AST/VM，零 DB/HTTP）', () => {
  it('AST 保留完整 callback；行情预算位于授权/订单 SELECT 后；所有 SQL 静态只读', () => {
    expect((source as any).parseDiagnostics).toEqual([]);
    expect((budgetSource as any).parseDiagnostics).toEqual([]);
    for (const name of entryNames) {
      const callback = callbacks.get(name)!;
      const text = callback.getText(source);
      const permissionSelect = text.indexOf('SELECT role FROM ledger_members');
      const denial = text.indexOf("code: 'FORBIDDEN'");
      const orderSelect = text.search(/FROM ledger_orders\b/);
      const priceImport = required(nodes(callback, ts.isCallExpression).find(node => node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0]?.getText(source) === "'./price-scanner'"), `${name} price import`);
      const wait = nodes(callback, ts.isAwaitExpression).filter(node => nodes(node, ts.isCallExpression).some(call => call.expression.getText(source) === 'readWithinDisplayBudget'));
      expect(wait).toHaveLength(1);
      expect(permissionSelect).toBeGreaterThanOrEqual(0);
      expect(denial).toBeGreaterThan(permissionSelect);
      expect(orderSelect).toBeGreaterThan(denial);
      expect(priceImport.getStart(source)).toBeGreaterThan(callback.getStart(source) + orderSelect);
      expect(wait[0].getStart(source)).toBeGreaterThan(priceImport.getStart(source));
      const conditional = required(nodes(wait[0], ts.isConditionalExpression)[0], `${name} conditional budget`);
      expect(conditional.condition.getText(source)).toBe('input.ledgerId === 52');
      expect(conditional.whenFalse.getText(source)).toBe('spotPriceRead');
      const budgetCall = required(nodes(conditional.whenTrue, ts.isCallExpression)[0], `${name} budget call`);
      expect(budgetCall.arguments.map(arg => arg.getText(source))).toEqual(['spotPriceRead', 'undefined', '3_000']);
      expect(text).toMatch(/return \{ orders: (?:sortedOrders|orderViews), livePrices/);
      const sqlCalls = nodes(callback, ts.isCallExpression).filter(node => ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'execute');
      expect(sqlCalls.length).toBeGreaterThan(3);
      for (const call of sqlCalls) {
        const arg = call.arguments[0];
        expect(ts.isTaggedTemplateExpression(arg) || ts.isStringLiteral(arg) || ts.isTemplateExpression(arg) || ts.isNoSubstitutionTemplateLiteral(arg)).toBe(true);
        const sqlText = ts.isTaggedTemplateExpression(arg) ? arg.template.getText(source) : arg.getText(source);
        expect(sqlText.slice(1).trimStart()).toMatch(/^SELECT\b/);
        expect(sqlText).not.toMatch(/\b(?:ALTER\s+TABLE|CREATE\s+TABLE|INSERT\s+INTO|DELETE\s+FROM|UPDATE\s+ledger|TRUNCATE|DROP\s+TABLE)\b/i);
      }
    }
  });

  for (const name of entryNames) describe(name, () => {
    it('ledger52 慢行情 2999ms 仍等待，3000ms 返回真实订单且缺价 livePrices={}，不编造价格', async () => {
      const h = harness(name);
      const started = Date.now();
      const request = observe(h.call());
      await flush();
      expect(h.ensureCryptoSpotPrices).toHaveBeenCalledOnce();
      expect(h.ensureCryptoSpotPrices).toHaveBeenCalledWith(['ETH', 'BTC']); // USDT 非市场数字币，不要求扫描。
      expect(h.getLatestPrice).not.toHaveBeenCalled();
      expect(h.events.indexOf('quotes:start')).toBeGreaterThan(h.events.indexOf('orders:select'));
      expect(h.events.indexOf('orders:select')).toBeGreaterThan(h.events.indexOf('permission:select'));
      await vi.advanceTimersByTimeAsync(2_999);
      expect(request.settled()).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      const result = await request.promise;
      expect(Date.now() - started).toBe(3_000);
      h.assertOrders(result);
      expect(result.livePrices).toEqual({});
      expect(h.getLatestPrice).toHaveBeenCalledWith('ETH');
      expect(h.imports.filter(module => module === './price-scanner')).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
      h.assertReadOnly();
      h.flight.resolve(); // 清理本地 pending fixture，不触发网络或资金写操作。
    });

    it('非52 保留原 await：超过3000ms及原61.710s也不短路，行情完成才返订单/现价', async () => {
      const h = harness(name, { ledgerId: 37 });
      const request = observe(h.call());
      await flush();
      expect(h.ensureCryptoSpotPrices).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
      await vi.advanceTimersByTimeAsync(61_710);
      expect(request.settled()).toBe(false);
      expect(h.getLatestPrice).not.toHaveBeenCalled();
      h.publish();
      const result = await request.promise;
      h.assertOrders(result);
      expect(result.livePrices).toEqual({ ETH: 2400.25, BTC: 95000.5 });
      h.assertReadOnly();
    });

    it('ledger52 返回不取消共享晚到 flight；其他等待者仍完成，后续刷新读到 fresh stub 缓存', async () => {
      const h = harness(name);
      const otherReader = observe(h.flight.promise);
      const request = observe(h.call());
      await flush();
      expect(h.ensureCryptoSpotPrices.mock.results[0].value).toBe(h.flight.promise);
      await vi.advanceTimersByTimeAsync(3_000);
      const first = await request.promise;
      h.assertOrders(first);
      expect(first.livePrices).toEqual({});
      expect(otherReader.settled()).toBe(false);
      expect(h.cancel).not.toHaveBeenCalled();
      h.publish();
      await otherReader.promise;
      expect(otherReader.settled()).toBe(true);
      await vi.advanceTimersByTimeAsync(12_000); // 前台15秒后再次读取；不实现/修改刷新调度。
      const later = await h.call();
      h.assertOrders(later);
      expect(later.livePrices).toEqual({ ETH: 2400.25, BTC: 95000.5 });
      expect(first.livePrices).toEqual({}); // 旧响应不能被晚到价格悄悄改写。
      expect(vi.getTimerCount()).toBe(0);
      h.assertReadOnly();
    });

    it('行情快速完成不必等3秒，生产 helper 清理预算 timer', async () => {
      const h = harness(name);
      const request = observe(h.call());
      await flush();
      await vi.advanceTimersByTimeAsync(250);
      h.publish();
      const result = await request.promise;
      h.assertOrders(result);
      expect(result.livePrices).toEqual({ ETH: 2400.25, BTC: 95000.5 });
      expect(vi.getTimerCount()).toBe(0);
      h.assertReadOnly();
    });

    it('超时后共享行情晚到 reject 被生产 Promise.race 观察，不取消且不改已返回订单', async () => {
      const h = harness(name);
      const request = observe(h.call());
      await flush();
      await vi.advanceTimersByTimeAsync(3_000);
      const result = await request.promise;
      h.flight.reject(Error('offline late quote failure'));
      await vi.advanceTimersByTimeAsync(0); // 若未观察 reject，Vitest 将报告 unhandled rejection。
      h.assertOrders(result);
      expect(result.livePrices).toEqual({});
      h.assertReadOnly();
    });

    it.each(name === 'funderGetAssetOrders' ? [null, 'member'] : [null, 'member', 'funder'])('未授权 role=%s 在行情/订单 SELECT 前拒绝，预算不得绕过权限', async role => {
      const h = harness(name, { role, userId: 999, viewAsUserId: 999 });
      await expect(h.call()).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(h.events).not.toContain('orders:select');
      expect(h.ensureCryptoSpotPrices).not.toHaveBeenCalled();
      expect(h.getLatestPrice).not.toHaveBeenCalled();
      expect(h.imports).not.toContain('./price-scanner');
      expect(vi.getTimerCount()).toBe(0);
      expect(h.trace[0].sql).toContain('ledgerId = 52 AND userId = 870413');
      if (name === 'funderGetAssetOrders' && role === 'member') {
        expect(h.trace.find(entry => entry.sql.includes('SELECT DISTINCT order_id'))?.params).toEqual([52, 870413]);
      }
      h.assertReadOnly();
      h.flight.resolve();
    });
  });
});
