import { captureMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";
import { snapshotMibanPaidOrderInTransaction, type MibanPhase2Transaction } from "./miban-platform-phase2-hooks";

export type MibanD12PaidOrder = { readonly orderId: string; readonly canonicalEvidence: boolean };
export type MibanD12PaidDependencies = {
  capture: typeof captureMibanOrderFinancialEvidenceInTransaction;
  paid: typeof snapshotMibanPaidOrderInTransaction;
};
/** Internal orchestration, NOT a new command or authorization boundary.
 * Caller has completed current-identity, seller/product and wallet checks on this
 * executor, and already persisted actual debit/benefit/stock writes.
 * Do not use for historical repair or request replay. Each original service owns
 * its facts and its authorization, including locked checks before replay.
 * canonicalEvidence=false preserves ONLY the existing compatibility branch; D01
 * is responsible for disabling it for new transactions. It never fabricates proof.
 * No connection factory, prepare, commit, rollback, compensation or amount coercion.
 * New order IDs are text; explicit legacy INT narrowing is checked before any write.
 * Financial entry/case IDs remain strings in the existing cores, never narrowed here.
 */
export function createMibanD12PaidOrderComposition(dependencies: MibanD12PaidDependencies) {
  return async function completePaidOrders(
    transaction: MibanPhase2Transaction, orders: readonly MibanD12PaidOrder[], actorId: number,
  ): Promise<void> {
    const seen = new Set<string>();
    const normalized = orders.map(order => {
      if (typeof order.orderId !== "string" || !/^[1-9]\d{0,19}$/.test(order.orderId) ||
        BigInt(order.orderId) > BigInt("2147483647") || seen.has(order.orderId)) {
        throw new Error("D12: invalid, unsupported legacy INT or duplicate paid order ID");
      }
      if (typeof order.canonicalEvidence !== "boolean") throw new Error("D12: missing explicit evidence mode");
      seen.add(order.orderId);
      // Exact checked old API compatibility, not Number conversion of a financial entry.
      return { orderId: order.orderId, legacyOrderId: Number(order.orderId), canonicalEvidence: order.canonicalEvidence };
    });
    if (!orders.length || !Number.isSafeInteger(actorId) || actorId < 1) throw new Error("D12: invalid paid order scope");
    for (const order of normalized) {
      if (order.canonicalEvidence) await dependencies.capture(transaction, order.legacyOrderId, actorId);
      await dependencies.paid(transaction, order.legacyOrderId, actorId);
    }
  };
}
export const completeMibanD12PaidOrdersInTransaction = createMibanD12PaidOrderComposition({
  capture: captureMibanOrderFinancialEvidenceInTransaction,
  paid: snapshotMibanPaidOrderInTransaction,
});
