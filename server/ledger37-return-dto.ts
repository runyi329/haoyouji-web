/** Response-only projection for ledger 37. Never use this as an authorization or calculation helper.
 * canManage must come from the existing authenticated server-side access check, not request input.
 * Actual owner management responses keep their original shape; all viewing-as responses are member DTOs.
 */
export type Ledger37ReturnPresentation = {
  ledgerId: number;
  canManage: boolean;
  isViewingAs?: boolean;
};

// These are internal rule/configuration/proof fields, not actual prices, financial amounts,
// settlement policy versions, verification status, or generic financial/transaction audit records.
const INTERNAL_RULE_KEYS = new Set([
  'downsideRule', 'downsideRules', 'downsideRuleAudit', '__stockLotDownside',
  'downsideRuleVersion', 'ruleVersion', 'userTagOverrideVersion', 'entryCountedOffset',
  'countedMarketPrice',
]);
// Ordinary raw returns are approved display amounts, not permission to disclose rule parameters,
// alternate balances, user overrides or commercial rule audit trees. Stock projection is unchanged.
const ORDINARY_INTERNAL_RULE_KEYS = new Set([
  'countedBalance', 'threshold', 'thresholdAmount', 'thresholdPrice', 'downsidePercent', 'remainingRatio', 'downsideRatio',
  'rule', 'rules', 'ruleAudit', 'downsideAudit', 'forcedLiquidationAudit',
  'override', 'overrides', 'userTagDownsideOverride', 'userTagDownsideOverrides', 'userTagOverride', 'userTagOverrides',
  'userTagOverrideAudit', 'userTagDownsideOverrideAudit',
]);
const INTERNAL_PENDING_REASONS = new Set([
  'missing_downside_historical_baseline', 'missing_downside_sale_evidence',
  'missing_downside_member_baseline',
]);

type ProjectionKind = 'ordinary' | 'stock';
function projectValue(value: unknown, kind: ProjectionKind): unknown {
  if (Array.isArray(value)) return value.map(item => projectValue(item, kind));
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (INTERNAL_RULE_KEYS.has(key)) continue;
    if (kind === 'ordinary' && ORDINARY_INTERNAL_RULE_KEYS.has(key)) continue;
    // Only raw financial amounts are admitted, not arbitrary nested objects in a raw display field.
    // Both return channels remain intact; frontend chooses raw for details and counted for totals.
    if (kind === 'ordinary' && (key === 'rawPnl' || key === 'rawDailyPnl')) {
      result[key] = typeof item === 'number' && Number.isFinite(item) ? item : null;
      continue;
    }
    // Preserve pending/ready and null returns; only replace the internal reason with a neutral one.
    if (key === 'dailyPnlReason' && typeof item === 'string' && INTERNAL_PENDING_REASONS.has(item)) {
      result[key] = 'pending_verification';
    } else {
      result[key] = projectValue(item, kind);
    }
  }
  return result;
}

function project<T>(dto: T, presentation: Ledger37ReturnPresentation, kind: ProjectionKind): T {
  if (presentation.ledgerId !== 37 || (presentation.canManage && !presentation.isViewingAs)) return dto;
  // A new object is essential: shared valuation/cache objects still feed internal calculations/admin views.
  return projectValue(dto, kind) as T;
}
export function projectLedger37OrdinaryReturnDto<T>(dto: T, presentation: Ledger37ReturnPresentation): T {
  return project(dto, presentation, 'ordinary');
}
export function projectLedger37StockReturnDto<T>(dto: T, presentation: Ledger37ReturnPresentation): T {
  return project(dto, presentation, 'stock');
}
