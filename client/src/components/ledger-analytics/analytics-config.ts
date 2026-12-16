/** 新账本只在此登记即可复用经营分析；未登记账本继续使用原报表。 */
export type LedgerAnalyticsModuleConfig = {
  enabled: boolean;
  label: string;
  globalComparison: boolean;
  costStructure: boolean;
  memberContribution: boolean;
};
export const LEDGER_ANALYTICS_MODULES: Record<number, LedgerAnalyticsModuleConfig> = {
  105: { enabled: true, label: '经营分析', globalComparison: true, costStructure: true, memberContribution: true },
};
export function isLedgerAnalyticsEnabled(ledgerId: number): boolean {
  return Boolean(LEDGER_ANALYTICS_MODULES[ledgerId]?.enabled);
}
/** 仅用于全局对比的默认候选筛选；不是会计规则，用户可调整选择范围。 */
export function isComparableBusinessLedger(name: string): boolean {
  return !/(ETH|BTC|USDT|以太|保本|分红|持仓|股东算力|放保总|钱在保总)/i.test(name);
}
