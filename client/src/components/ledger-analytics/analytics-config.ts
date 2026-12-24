/** 仅用于首次访问的兜底默认：所有生意账本默认使用新版分析；已保存的数据配置始终优先。 */
export function isLedgerAnalyticsEnabled(_ledgerId?: number): boolean {
  return true;
}
