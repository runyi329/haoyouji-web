import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { compareLedgerAccountPriority, ledgerAccountPriority } from './ledger-account-priority';

// Execute production AST with the REAL imported helper. No app/server imports, HTTP, DB or mutations.
const scope = { compareLedgerAccountPriority, ledgerAccountPriority };
function file(relative: string) {
  const source = readFileSync(new URL(relative, import.meta.url), 'utf8');
  return ts.createSourceFile(relative, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}
function find(ast: ts.SourceFile, predicate: (node: ts.Node) => boolean): ts.Node[] {
  const found: ts.Node[] = [];
  function visit(node: ts.Node) { if (predicate(node)) found.push(node); ts.forEachChild(node, visit); }
  visit(ast); return found;
}
function execute(code: string, values: Record<string, unknown> = {}) {
  const bindings = { ...scope, ...values };
  const js = ts.transpileModule(`const actual = (${code.replace(/^export\s+/, '')});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new Function(...Object.keys(bindings), `${js}; return actual;`)(...Object.values(bindings));
}
function unique(ast: ts.SourceFile, predicate: (node: ts.Node) => boolean) {
  const nodes = find(ast, predicate); expect(nodes).toHaveLength(1); return nodes[0];
}
function fn(ast: ts.SourceFile, name: string, values: Record<string, unknown> = {}) {
  return execute(unique(ast, n => ts.isFunctionDeclaration(n) && n.name?.text === name).getText(ast), values);
}
function initializer(ast: ts.SourceFile, name: string, values: Record<string, unknown> = {}) {
  const node = unique(ast, n => ts.isVariableDeclaration(n) && n.name.getText(ast) === name) as ts.VariableDeclaration;
  return execute(node.initializer!.getText(ast), values);
}
function comparator(ast: ts.SourceFile, contains: string, values: Record<string, unknown> = {}) {
  const call = unique(ast, n => ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)
    && n.expression.name.text === 'sort' && !!n.arguments[0]?.getText(ast).includes(contains)) as ts.CallExpression;
  return execute(call.arguments[0].getText(ast), values);
}
const fixture = () => [
  { id: 3, name: '其他甲' }, { id: 90268, name: 'R2' }, { id: 4, name: '其他乙' }, { id: 90250, name: 'R1' },
];
const ids = (rows: any[]) => rows.map(row => row.id ?? row.categoryId);
const expected = [90250, 90268, 3, 4];
const memo = (callback: () => unknown) => callback();

const initial = file('../pages/LedgerAAInitialBalance.tsx');
const deposit = file('../pages/DepositManage.tsx');
const forced = file('../pages/ForcedLiquidationSettings.tsx');
const userControl = file('../components/ForcedLiquidationUserControl.tsx');
const management = file('../pages/Ledger37DataManagement.tsx');
const add = file('../pages/AddTransaction.tsx');
const admin = file('../pages/AdminTransactionList.tsx');
const filterPage = file('../pages/LedgerFilter.tsx');
const categoriesPage = file('../pages/LedgerCategories.tsx');
const interest = file('../pages/InterestManagePage.tsx');
const wave = file('../pages/WaveRatioManage.tsx');
const recorder = file('../components/Ledger37CalendarRecorder.tsx');

describe('display-only canonical account priority', () => {
  it.each([['R1', 0], [' r1 ', 0], ['R2', 1], [' r2 ', 1], ['IE', 2], ['AI', 2], ['R10', 2], ['R20', 2], ['', 2], [null, 2], [undefined, 2], [37, 2], [{ name: 'R2' }, 2]])('priority of %j is %s', (name, priority) => {
    expect(ledgerAccountPriority(name)).toBe(priority);
  });
  it('compares by difference, keeps other accounts stable and never invents/duplicates rows', () => {
    const rows = fixture(), sorted = [...rows].sort((a, b) => compareLedgerAccountPriority(a.name, b.name));
    expect(ids(sorted)).toEqual(expected); expect(ids(rows)).toEqual([3, 90268, 4, 90250]);
    expect(sorted.every(row => rows.includes(row))).toBe(true);
    expect(compareLedgerAccountPriority('R1', 'R2')).toBe(-1);
    expect(compareLedgerAccountPriority('R1', 'other')).toBe(-2);
    expect(compareLedgerAccountPriority('other', 'R2')).toBe(1);
    expect([...rows].filter(row => row.name !== 'R2').sort((a, b) => compareLedgerAccountPriority(a.name, b.name)).map(row => row.name)).toEqual(['R1', '其他甲', '其他乙']);
    expect([...rows].filter(row => row.name !== 'R1').sort((a, b) => compareLedgerAccountPriority(a.name, b.name)).map(row => row.name)).toEqual(['R2', '其他甲', '其他乙']);
  });
});

describe('actual frontend option sources and lifecycle comparators', () => {
  it.each([['initial', initial, 'ledgerId'], ['deposit', deposit, 'ledgerId'], ['wave', wave, 'lid']] as const)('%s preserves default filtering, source rows and non-37 order', (_name, ast, ledgerKey) => {
    const rows = [...fixture(), { id: 8, name: 'R1', isDefault: true }];
    const original = ids(rows);
    const render = (id: number) => initializer(ast, 'categories', { rawCategories: rows, useMemo: memo, [ledgerKey]: id });
    expect(ids(render(37))).toEqual(expected);
    expect(ids(render(52))).toEqual([3, 90268, 4, 90250]);
    expect(ids(rows)).toEqual(original);
  });
  it('initial tag dropdown pins both ahead of member pause sorting', () => {
    const rows = fixture();
    const compare = comparator(initial, 'aMembers', { ledgerId: 37, editState: { 1: { R1: { pauseDate: '2026-01-01' }, R2: { pauseDate: '2026-01-01' } } } });
    expect(ids([...rows].sort(compare))).toEqual(expected);
  });
  it('initial user view pins within authorized visible/hidden groups, not across hidden grouping', () => {
    const userEdit: any = { R1: { visible: true, pauseDate: '2026-01-01' }, R2: { visible: true, pauseDate: '2026-01-01' }, 其他甲: { visible: true }, 其他乙: { visible: true } };
    const compare = comparator(initial, 'const getOrder', { ledgerId: 37, userEdit, userId: 1, defaultEntry: () => ({ visible: true }), getSavedTagVisible: () => true });
    expect(ids(fixture().sort(compare))).toEqual(expected);
    userEdit.R2.visible = false;
    const sorted = fixture().sort(compare);
    expect(ids(sorted.filter(row => userEdit[row.name].visible))).toEqual([90250, 3, 4]);
    expect(ids(sorted)).toEqual([90250, 3, 4, 90268]);
  });
  it('deposit right list pins even paused R1/R2 ahead of active other accounts', () => {
    const compare = comparator(deposit, 'aPaused', { ledgerId: 37, allTagsMarginSummary: { R1: { marginPauseDate: '2026-01-01' }, R2: { marginPauseDate: '2026-01-01' } } });
    expect(ids(fixture().sort(compare))).toEqual(expected);
  });
  it('member details pins paused/ended names while preserving other lifecycle order and source array', () => {
    const rows = fixture().map(row => ({ ...row, status: row.name === 'R1' ? 'ended' : row.name === 'R2' ? 'paused' : 'active' }));
    const result = initializer(management, 'orderedTags', { member: { tags: rows }, useMemo: memo });
    expect(ids(result)).toEqual(expected); expect(ids(rows)).toEqual([3, 90268, 4, 90250]);
  });
  it('forced global list sorts after search/enabled filtering, with inactive pin priority and stable other buckets', () => {
    const sort = fn(forced, 'sortForcedLiquidationCategories');
    const filter = fn(forced, 'filterForcedLiquidationCategories', { sortForcedLiquidationCategories: sort });
    const rows = fixture().map(row => ({ categoryId: row.id, categoryName: row.name, accountingMode: 'stock_portfolio', stocks: [], lifecycleStatus: row.name === 'R1' ? 'ended' : row.name === 'R2' ? 'paused' : 'active', ordinaryRule: null }));
    expect(ids(sort(rows))).toEqual(expected); expect(ids(filter(rows, '', false))).toEqual(expected);
    expect(ids(filter(rows, '其他', false))).toEqual([3, 4]);
    expect(ids(filter(rows, 'R2', false))).toEqual([90268]);
    expect(filter(rows, '', true)).toEqual([]); // An empty/unenabled pin does not bypass filtering.
    expect(ids(rows)).toEqual([3, 90268, 4, 90250]);
    const others = [{ ...rows[0], lifecycleStatus: 'paused' }, rows[2], { ...rows[0], categoryId: 5, lifecycleStatus: 'ended' }];
    expect(ids(sort(others))).toEqual([4, 3, 5]);
  });
  it('forced user list keeps participation, focus and search filters authoritative', () => {
    const filter = fn(userControl, 'filterForcedLiquidationUserCategories');
    const rows = fixture().map(row => ({ categoryId: row.id, categoryName: row.name, participationStatus: row.name === 'R2' ? 'none' : 'actual', lifecycleStatus: row.name.startsWith('R') ? 'paused' : 'active', lines: [] }));
    expect(ids(filter(rows, '', false, null))).toEqual(expected);
    expect(ids(filter(rows, '', true, null))).toEqual([90250, 3, 4]);
    expect(ids(filter(rows, '', false, 4))).toEqual([4]);
    expect(ids(filter(rows, '其他', false, null))).toEqual([3, 4]);
    expect(ids(rows)).toEqual([3, 90268, 4, 90250]);
  });
  it('add transaction real option source pins without changing other ledgers or empty fallback', () => {
    const rows = fixture();
    expect(ids(initializer(add, 'displayCategories', { ledgerId: 37, topCategories: rows, defaultCategories: [] }))).toEqual(expected);
    expect(ids(initializer(add, 'displayCategories', { ledgerId: 52, topCategories: rows, defaultCategories: [] }))).toEqual(ids(rows));
    expect(initializer(add, 'displayCategories', { ledgerId: 37, topCategories: [], defaultCategories: [] })).toEqual([]);
  });
  it('admin category filtering is retained before ordered dropdown options', () => {
    const rows = [...fixture().map(row => ({ ...row, id: row.id <= 10 ? row.id + 10 : row.id })), { id: 1, name: 'R1' }, { id: 12, name: 'R2', isDefault: true }];
    const filtered = initializer(admin, 'filteredCategories', { isCustomAA: true, topCategories: rows });
    expect(ids(initializer(admin, 'orderedCategories', { ledgerId: 37, filteredCategories: filtered }))).toEqual([90250, 90268, 13, 14]);
  });
  it('ledger filter and category management trees pin roots only without mutating input', () => {
    const rows = fixture().map(row => ({ ...row, parentId: null }));
    rows.push({ id: 9, name: '子项', parentId: 3 } as any);
    const filteredTree = initializer(filterPage, 'buildCategoryTree', { ledgerId: 37 })(rows);
    expect(ids(filteredTree)).toEqual(expected); expect(ids(filteredTree[2].children)).toEqual([9]);
    const categoryTree = initializer(categoriesPage, 'buildCategoryTree', { id: '37' })(rows);
    expect(ids(categoryTree)).toEqual(expected); expect(ids(categoryTree[2].children)).toEqual([9]);
    const normalTree = initializer(categoriesPage, 'buildCategoryTree', { id: '52' })(rows);
    expect(ids(normalTree)).toEqual([3, 90268, 4, 90250]);
    const replaceCompare = comparator(categoriesPage, 'Number(id)', { id: '37' });
    expect(ids(fixture().filter(row => row.name !== 'R1').sort(replaceCompare))).toEqual([90268, 3, 4]);
    expect(ids(rows)).toEqual([3, 90268, 4, 90250, 9]);
  });
  it('interest account presentation pins before pause, preserving non-37 stable pause buckets', () => {
    const rows = fixture().map(row => ({ ...row, tagName: row.name, pauseDate: row.name.startsWith('R') ? '2026-01-01' : null }));
    expect(ids([...rows].sort(comparator(interest, 'a.tagName', { lid: 37 })))).toEqual(expected);
    expect(ids([...rows].sort(comparator(interest, 'a.tagName', { lid: 52 })))).toEqual([3, 4, 90268, 90250]);
  });
  it('calendar recorder sorts only fresh authorized results, never reveals cached/error/missing categories', () => {
    const rows = fixture().map(row => ({ categoryId: row.id, name: row.name }));
    const query = { isFetchedAfterMount: true, error: null, data: rows };
    expect(ids(initializer(recorder, 'categories', { query }))).toEqual(expected);
    expect(initializer(recorder, 'categories', { query: { ...query, error: new Error('denied') } })).toEqual([]);
    expect(initializer(recorder, 'categories', { query: { ...query, isFetchedAfterMount: false } })).toEqual([]);
    expect(ids(initializer(recorder, 'categories', { query: { ...query, data: rows.filter(row => row.name !== 'R2') } }))).toEqual([90250, 3, 4]);
    expect(ids(rows)).toEqual([3, 90268, 4, 90250]);
  });
});
