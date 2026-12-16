/** 仅用于首次访问的兜底默认；已保存的数据配置始终优先。 */
export function isLedgerAnalyticsEnabled(ledgerId: number): boolean {
  return ledgerId === 105;
}
