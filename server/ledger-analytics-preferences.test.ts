import { beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeAnalyticsModules, LEDGER_ANALYTICS_MODULE_KEYS, ALL_LEDGER_ANALYTICS_MODULES } from '../shared/ledger-analytics-modules';
import { ensureLedgerAnalyticsPreferenceTable, getLedgerAnalyticsPreferences, saveLedgerAnalyticsPreferences } from './ledger-analytics-preferences';
const getDbConnection = vi.hoisted(() => vi.fn());
const execute = vi.hoisted(() => vi.fn());
vi.mock('./db', () => ({ getDbConnection }));
function setup(member?: { role: string; permissionView: string }, stored?: { enabled: number; modules_json: unknown }, type = 'business') {
  execute.mockImplementation(async (sql: string) => {
    if (sql.startsWith('SELECT type')) return [[{ type, isArchived: 0 }]];
    if (sql.startsWith('SELECT role')) return [member ? [member] : []];
    if (sql.startsWith('SELECT enabled')) return [stored ? [stored] : []];
    return [[]];
  });
  getDbConnection.mockResolvedValue({ execute });
}
beforeEach(() => { vi.clearAllMocks(); setup(); });
describe('经营分析模块配置', () => {
  it('过滤未知模块并兼容无效JSON、字符串与空值', () => {
    expect(normalizeAnalyticsModules(null)).toEqual(ALL_LEDGER_ANALYTICS_MODULES);
    expect(normalizeAnalyticsModules('{bad')).toEqual(ALL_LEDGER_ANALYTICS_MODULES);
    expect(normalizeAnalyticsModules([])).toEqual(ALL_LEDGER_ANALYTICS_MODULES);
    const modules = normalizeAnalyticsModules({ cashFlow: false, unknown: true, globalComparison: true });
    expect(modules.cashFlow).toBe(false);
    expect('globalComparison' in modules).toBe(false);
    expect(LEDGER_ANALYTICS_MODULE_KEYS).toHaveLength(5);
    expect(modules.trend).toBe(true);
    expect(Object.keys(modules)).toEqual(LEDGER_ANALYTICS_MODULE_KEYS);
    expect(normalizeAnalyticsModules(JSON.stringify({ members: false })).members).toBe(false);
  });
  it('105无配置默认启用，其他普通账本无配置默认关闭', async () => {
    setup({ role: 'owner', permissionView: 'all' });
    const oldBook = await getLedgerAnalyticsPreferences({ ledgerId: 105, userId: 7 });
    const newBook = await getLedgerAnalyticsPreferences({ ledgerId: 106, userId: 7 });
    expect(oldBook.enabled).toBe(true); expect(newBook.enabled).toBe(false);
    expect(oldBook.canManage).toBe(true); expect(newBook.canManage).toBe(true);
  });
  it('已保存配置覆盖默认，并保留单独关闭模块', async () => {
    setup({ role: 'member', permissionView: 'all' }, { enabled: 0, modules_json: '{"trend":false,"cashFlow":false}' });
    const preferences = await getLedgerAnalyticsPreferences({ ledgerId: 105, userId: 7 });
    expect(preferences.enabled).toBe(false);
    expect(preferences.modules.trend).toBe(false); expect(preferences.modules.cashFlow).toBe(false);
    expect(preferences.modules.members).toBe(true); expect(preferences.canManage).toBe(false);
  });
  it('普通成员可以读取但不能保存', async () => {
    setup({ role: 'member', permissionView: 'own' });
    expect((await getLedgerAnalyticsPreferences({ ledgerId: 106, userId: 7 })).canManage).toBe(false);
    await expect(saveLedgerAnalyticsPreferences({ ledgerId: 106, userId: 7, enabled: true, modules: ALL_LEDGER_ANALYTICS_MODULES })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(execute.mock.calls.some(([sql]) => String(sql).startsWith('INSERT'))).toBe(false);
  });
  it('owner或全局管理员可以保存，仅更新指定账本配置', async () => {
    setup({ role: 'owner', permissionView: 'all' });
    const modules = normalizeAnalyticsModules({ cashFlow: false, unknown: true });
    const result = await saveLedgerAnalyticsPreferences({ ledgerId: 106, userId: 7, enabled: true, modules });
    expect(result.enabled).toBe(true); expect(result.modules.cashFlow).toBe(false); expect(result.canManage).toBe(true);
    const saveCall = execute.mock.calls.find(([sql]) => String(sql).startsWith('INSERT'));
    expect(saveCall?.[1][0]).toBe(106); expect(saveCall?.[1][3]).toBe(7);
    expect(JSON.parse(saveCall![1][2] as string).unknown).toBeUndefined();
    setup({ role: 'member', permissionView: 'own' });
    expect((await getLedgerAnalyticsPreferences({ ledgerId: 106, userId: 99, userRole: 'super_admin' })).canManage).toBe(true);
    await saveLedgerAnalyticsPreferences({ ledgerId: 106, userId: 99, userRole: 'admin', enabled: false, modules });
    const lastSave = execute.mock.calls.filter(([sql]) => String(sql).startsWith('INSERT')).at(-1);
    expect(lastSave?.[1][1]).toBe(0);
  });
  it('禁止非成员读取或修改，特殊账本不暴露配置入口', async () => {
    await expect(getLedgerAnalyticsPreferences({ ledgerId: 105, userId: 7 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    setup({ role: 'owner', permissionView: 'all' }, undefined, 'custom_af');
    const special = await getLedgerAnalyticsPreferences({ ledgerId: 52, userId: 7 });
    expect(special.enabled).toBe(false); expect(special.canManage).toBe(false);
    await expect(saveLedgerAnalyticsPreferences({ ledgerId: 52, userId: 7, enabled: true, modules: ALL_LEDGER_ANALYTICS_MODULES })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
  it('权限none成员不读取配置，也不可修改', async () => {
    setup({ role: 'admin', permissionView: 'none' });
    expect((await getLedgerAnalyticsPreferences({ ledgerId: 106, userId: 7 })).canManage).toBe(false);
    expect(execute.mock.calls.some(([sql]) => String(sql).includes('permission_view AS permissionView'))).toBe(true);
    await expect(saveLedgerAnalyticsPreferences({ ledgerId: 106, userId: 7, enabled: true, modules: ALL_LEDGER_ANALYTICS_MODULES })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  it('按需建表仅新增配置表，不迁移历史数据', async () => {
    vi.resetModules();
    const fresh = await import('./ledger-analytics-preferences');
    await fresh.ensureLedgerAnalyticsPreferenceTable();
    const ddl = execute.mock.calls.filter(([sql]) => String(sql).includes('CREATE TABLE'));
    expect(ddl.some(([sql]) => String(sql).includes('CREATE TABLE IF NOT EXISTS ledger_analytics_preferences'))).toBe(true);
    expect(ddl.every(([sql]) => String(sql).includes('IF NOT EXISTS'))).toBe(true);
  });
});
