import { TRPCError } from '@trpc/server';
import { getDbConnection } from './db';
import { normalizeAnalyticsModules, type LedgerAnalyticsModules } from '../shared/ledger-analytics-modules';
export type LedgerAnalyticsPreferences = { enabled: boolean; modules: LedgerAnalyticsModules; canManage: boolean };
const DEFAULT_MODULES = normalizeAnalyticsModules(null);
let tablePromise: Promise<void> | undefined;
export async function ensureLedgerAnalyticsPreferenceTable(): Promise<void> {
  if (!tablePromise) {
    tablePromise = (async () => {
      const connection = await getDbConnection();
      if (!connection) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: '数据配置服务暂不可用' });
      await connection.execute(`CREATE TABLE IF NOT EXISTS ledger_analytics_preferences (
        ledger_id INT NOT NULL PRIMARY KEY,
        enabled TINYINT NOT NULL DEFAULT 0,
        modules_json JSON NOT NULL,
        updated_by INT NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    })().catch(error => { tablePromise = undefined; throw error; });
  }
  return tablePromise;
}
async function getAccess(ledgerId: number, userId: number, userRole?: string) {
  const connection = await getDbConnection();
  if (!connection) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: '账本服务暂不可用' });
  const [ledgerRows] = await connection.execute('SELECT type,isArchived FROM ledgers WHERE id=? LIMIT 1', [ledgerId]);
  const ledger = (ledgerRows as { type: string; isArchived: number }[])[0];
  if (!ledger) throw new TRPCError({ code: 'NOT_FOUND', message: '账本不存在' });
  const [memberRows] = await connection.execute('SELECT role,permission_view AS permissionView FROM ledger_members WHERE ledgerId=? AND userId=? LIMIT 1', [ledgerId, userId]);
  const membership = (memberRows as { role: string; permissionView: string }[])[0];
  if (!membership) throw new TRPCError({ code: 'FORBIDDEN', message: '您不是该账本的成员' });
  const canView = membership.permissionView !== 'none';
  return { connection, supported: ledger.type === 'business', canView,
    canManage: canView && (['owner', 'admin'].includes(membership.role) || ['super_admin', 'admin'].includes(userRole || '')) };
}
export async function getLedgerAnalyticsPreferences(input: { ledgerId: number; userId: number; userRole?: string }): Promise<LedgerAnalyticsPreferences> {
  const access = await getAccess(input.ledgerId, input.userId, input.userRole);
  if (!access.supported) return { enabled: false, modules: { ...DEFAULT_MODULES }, canManage: false };
  await ensureLedgerAnalyticsPreferenceTable();
  const [rows] = await access.connection.execute('SELECT enabled,modules_json FROM ledger_analytics_preferences WHERE ledger_id=? LIMIT 1', [input.ledgerId]);
  const row = (rows as { enabled: number; modules_json: unknown }[])[0];
  return { enabled: row ? Number(row.enabled) === 1 : input.ledgerId === 105, modules: row ? normalizeAnalyticsModules(row.modules_json) : { ...DEFAULT_MODULES }, canManage: access.canManage };
}
export async function saveLedgerAnalyticsPreferences(input: { ledgerId: number; userId: number; userRole?: string; enabled: boolean; modules: unknown }): Promise<LedgerAnalyticsPreferences> {
  const access = await getAccess(input.ledgerId, input.userId, input.userRole);
  if (!access.supported) throw new TRPCError({ code: 'BAD_REQUEST', message: '暂仅普通生意账本支持经营分析配置' });
  if (!access.canView || !access.canManage) throw new TRPCError({ code: 'FORBIDDEN', message: '仅账本管理员可修改数据配置' });
  const modules = normalizeAnalyticsModules(input.modules);
  await ensureLedgerAnalyticsPreferenceTable();
  await access.connection.execute('INSERT INTO ledger_analytics_preferences (ledger_id,enabled,modules_json,updated_by) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE enabled=?,modules_json=?,updated_by=?', [input.ledgerId, input.enabled ? 1 : 0, JSON.stringify(modules), input.userId, input.enabled ? 1 : 0, JSON.stringify(modules), input.userId]);
  return { enabled: input.enabled, modules, canManage: true };
}
