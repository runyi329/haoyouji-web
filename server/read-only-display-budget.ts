/** Bound a display-only wait, not the underlying quote capture or any settlement.
 * The existing shared request may still populate its fresh cache after the UI returns.
 * Fallbacks must represent unknown values, never invented prices or stale-as-live data.
 */
export function readWithinDisplayBudget<T>(read: Promise<T>, fallback: T, budgetMs: number, atDeadline?: () => T): Promise<T> {
  if (!Number.isFinite(budgetMs) || budgetMs <= 0) throw new Error('Invalid display read budget');
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      // Only a synchronous read of already captured fresh evidence is permitted.
      // A partial completed batch must not be hidden behind another slow symbol.
      try { resolve(atDeadline ? atDeadline() : fallback); } catch (error) { reject(error); }
    }, budgetMs);
  });
  // Promise.race also observes late failures; do not abort another reader's shared flight.
  return Promise.race([read, deadline]).finally(() => clearTimeout(timer));
}
