import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveR1EffectiveUserId } from '../client/src/lib/r1StockPresentation';
const home = readFileSync(new URL('../client/src/components/Ledger37AiHome.tsx', import.meta.url), 'utf8');
const ledger = readFileSync(new URL('../client/src/pages/LedgerDetail.tsx', import.meta.url), 'utf8');
const aa = readFileSync(new URL('../client/src/pages/LedgerDetailAA.tsx', import.meta.url), 'utf8');
const stock = readFileSync(new URL('../client/src/pages/StockTagPortfolio.tsx', import.meta.url), 'utf8');
const main = readFileSync(new URL('../client/src/main.tsx', import.meta.url), 'utf8');
function ast(source: string) { return ts.createSourceFile('actual.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); }
function find(file: ts.SourceFile, predicate: (node: ts.Node) => boolean): ts.Node {
  let found: ts.Node | undefined;
  function visit(node: ts.Node) { if (!found && predicate(node)) found = node; ts.forEachChild(node, visit); }
  visit(file); if (!found) throw new Error('Actual production node not found'); return found;
}
function execute(code: string, scope: Record<string, any>) {
  const js = ts.transpileModule(`const run = ${code};`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React } }).outputText;
  return new Function('React', ...Object.keys(scope), js + ';return run;')(React, ...Object.values(scope));
}
const oldStorage = globalThis.sessionStorage;
afterEach(() => Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: oldStorage }));
function fixture() {
  let stored: string | null = null;
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => stored } });
  const query: any = { data: { ledgerId: 37, viewerUserId: 901, canManage: true, aiEnabled: false }, isFetchedAfterMount: true, error: null, isFetching: false };
  const spy = vi.fn((_input: any, options: any) => options.enabled ? query : { data: query.data, isFetchedAfterMount: false, error: new Error('disabled observer must not override parent') });
  const file = ast(home);
  const node = find(file, n => ts.isFunctionDeclaration(n) && n.name?.text === 'useLedger37PresentationContext');
  const hook = execute(node.getText(file).replace(/^export\s+/, ''), { resolveR1EffectiveUserId, trpc: { ledger: { getLedger37PresentationContext: { useQuery: spy } } } });
  const input = { ledgerId: 37, search: '', authUserId: 901, effectiveUserId: 901 };
  return { hook, query, spy, input, setStored: (id: string | null) => { stored = id; } };
}
describe('37号同页加载链路：真实代码离线执行，不连接DB/网络', () => {
  it('root→AA→R1只启用一次权限读取，子observer未fresh不阻断已确认父结果', () => {
    const f = fixture(); const root = f.hook(f.input);
    const aaResult = f.hook({ ...f.input, inheritedPresentation: root });
    const stockResult = f.hook({ ...f.input, inheritedPresentation: aaResult });
    expect(aaResult).toBe(root); expect(stockResult).toBe(root);
    expect(f.spy.mock.calls.map(call => call[1].enabled)).toEqual([true, false, false]);
    expect(stockResult.context.canManage).toBe(true);
  });
  it.each([
    { authUserId: 902 }, { authUserId: undefined }, { authUserId: 0 },
    { search: '?viewAs=902' }, { effectiveUserId: 902 }, { ledgerId: 52 },
  ])('不同操作者/目标或其它账本不能继承%j', change => {
    const f = fixture(); const root = f.hook(f.input);
    f.query.isFetchedAfterMount = false;
    const child = f.hook({ ...f.input, ...change, inheritedPresentation: root });
    expect(child).not.toBe(root); expect(child.context).toBeUndefined();
    expect(f.spy.mock.calls.at(-1)![1].enabled).toBe(change.ledgerId === 52 ? false : true);
  });
  it('session身份变化不能读取先前管理员结果', () => {
    const f = fixture(); const root = f.hook(f.input); f.setStored('902');
    const child = f.hook({ ...f.input, inheritedPresentation: root });
    expect(child.context).toBeUndefined(); expect(child.canReadRaw).toBe(false);
    expect(f.spy.mock.calls.at(-1)![0].viewAsUserId).toBe(902);
  });
  it('根首次缓存仍须fresh；同身份背景刷新保留，背景错误立即清除', () => {
    const f = fixture(); f.query.isFetchedAfterMount = false;
    expect(f.hook(f.input).canReadRaw).toBe(false);
    f.query.isFetchedAfterMount = true; f.query.isFetching = true;
    let root = f.hook(f.input);
    expect(f.hook({ ...f.input, inheritedPresentation: root }).canReadRaw).toBe(true);
    f.query.error = new Error('permission revoked'); root = f.hook(f.input);
    const child = f.hook({ ...f.input, inheritedPresentation: root });
    expect(child.context).toBeUndefined(); expect(child.canReadRaw).toBe(false);
    expect(child.contextQuery.error.message).toBe('permission revoked');
  });
  it('AI成员继承的仍是安全展示结果，不能变成可读raw；无父的深链仍确认', () => {
    const f = fixture(); f.query.data = { ...f.query.data, canManage: false, aiEnabled: true };
    const root = f.hook(f.input); const child = f.hook({ ...f.input, inheritedPresentation: root });
    expect(child.knownSelfAIgate).toBe(true); expect(child.canReadRaw).toBe(false);
    f.hook(f.input); expect(f.spy.mock.calls.at(-1)![1].enabled).toBe(true);
  });
  it('实际父页下传验证对象，AA和股票不使用单独canManage布尔跳过校验', () => {
    expect(ledger).toContain('inheritedPresentation={ledger37Presentation}');
    expect(aa).toContain('inheritedPresentation={r1Presentation}');
    expect(aa).not.toContain('trpc.ledger.getLedger37PresentationContext.useQuery(');
    expect(stock).toContain('inheritedPresentation: props.inheritedPresentation');
  });
  it('37轻量入口和重概览分流，其它账本与既有慢请求分流不变', () => {
    const file = ast(main); const method = find(file, n => ts.isMethodDeclaration(n) && n.name.getText(file) === 'condition') as ts.MethodDeclaration;
    const condition = execute(`function(op) ${method.body!.getText(file)}`, { isAdminWalletRequest: () => false, isT0JournalRequest: () => false });
    for (const path of ['ledger.getById', 'ledger.getMembers', 'ledger.getLedger37PresentationContext', 'ledger.getMyStockTagOverview']) {
      expect(condition({ path, input: { ledgerId: 37 } })).toBe(true);
      expect(condition({ path, input: { ledgerId: 52 } })).toBe(false);
    }
    expect(condition({ path: 'ledger.getStockTagPortfolio', input: { ledgerId: 37 } })).toBe(true);
    expect(condition({ path: 'auth.me', input: undefined })).toBe(false);
  });
  it('持仓冷首屏保留返回/账户标题和紧凑骨架，不出现伪造金额或旧持仓', () => {
    const file = ast(stock); const branch = find(file, n => ts.isIfStatement(n) && n.expression.getText(file) === 'isLoading') as ts.IfStatement;
    const render = execute(`function() ${branch.thenStatement.getText(file)}`, { onBack: vi.fn(), accountName: 'R1账户', ArrowLeft: 'span', Loader2: 'span' });
    const html = renderToStaticMarkup(render());
    expect(html).toContain('aria-label="返回"'); expect(html).toContain('R1账户');
    expect(html).toContain('role="status"'); expect(html).toContain('animate-pulse');
    expect(html).not.toMatch(/¥|暂未估值|0\.00|暂无持仓/);
  });
});
