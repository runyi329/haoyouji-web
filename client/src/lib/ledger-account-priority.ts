/** Display order only. Callers retain their ledger scope, visibility filters and other tie-breakers. */
export function ledgerAccountPriority(name: unknown): number {
  const normalized = String(name ?? '').trim().toUpperCase();
  if (normalized === 'R1') return 0;
  if (normalized === 'R2') return 1;
  return 2;
}

export function compareLedgerAccountPriority(leftName: unknown, rightName: unknown): number {
  return ledgerAccountPriority(leftName) - ledgerAccountPriority(rightName);
}
