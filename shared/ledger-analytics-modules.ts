export const LEDGER_ANALYTICS_MODULE_OPTIONS = [
  { key: 'cashFlow', title: '资金流水', description: '现金流入、流出、结余及资金投入' },
  { key: 'trend', title: '趋势分析', description: '按日、自然周、自然月查看经营与现金趋势' },
  { key: 'structure', title: '收支结构', description: '收入与支出分类、金额及占比' },
  { key: 'insights', title: '经营观察', description: '最大单笔支出、主要成本与凭证覆盖' },
  { key: 'members', title: '成员贡献', description: '成员记账笔数、经营收支与凭证覆盖' },
  { key: 'globalComparison', title: '全局对比', description: '在有权查看的同类生意账本之间比较' },
] as const;
export type LedgerAnalyticsModuleKey = typeof LEDGER_ANALYTICS_MODULE_OPTIONS[number]['key'];
export type LedgerAnalyticsModules = Record<LedgerAnalyticsModuleKey, boolean>;
export const LEDGER_ANALYTICS_MODULE_KEYS = LEDGER_ANALYTICS_MODULE_OPTIONS.map(option => option.key);
export const ALL_LEDGER_ANALYTICS_MODULES: LedgerAnalyticsModules = { cashFlow: true, trend: true, structure: true, insights: true, members: true, globalComparison: true };
export function normalizeAnalyticsModules(input: unknown): LedgerAnalyticsModules {
  const modules = { ...ALL_LEDGER_ANALYTICS_MODULES };
  if (typeof input === 'string') { try { input = JSON.parse(input); } catch { return modules; } }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return modules;
  for (const key of LEDGER_ANALYTICS_MODULE_KEYS) modules[key] = typeof (input as Record<string, unknown>)[key] === 'boolean' ? (input as Record<string, boolean>)[key] : true;
  return modules;
}
