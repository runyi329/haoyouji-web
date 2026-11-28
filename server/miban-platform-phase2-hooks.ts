import { TRPCError } from "@trpc/server";
import { paymentDecimalUnits } from "../shared/miban-wallet-payment";
import {
  ensureMibanSettlementInfrastructure,
  snapshotMibanSettlementInTransaction,
  syncMibanSettlementInTransaction,
} from "./miban-settlement";
import {
  ensureMibanOperationsInfrastructure,
  recordMibanOperationEventInTransaction,
} from "./miban-operations";

export type MibanPhase2Transaction = Parameters<typeof snapshotMibanSettlementInTransaction>[0];
export type MibanPhase2EventType = Parameters<typeof recordMibanOperationEventInTransaction>[1]["eventType"];
export type MibanPhase2ConnectionFactory = NonNullable<Parameters<typeof ensureMibanSettlementInfrastructure>[0]> & NonNullable<Parameters<typeof ensureMibanOperationsInfrastructure>[0]>;
export type MibanPhase2HooksDependencies = {
  ensureSettlement: typeof ensureMibanSettlementInfrastructure;
  ensureOperations: typeof ensureMibanOperationsInfrastructure;
  snapshotSettlement: typeof snapshotMibanSettlementInTransaction;
  syncSettlement: typeof syncMibanSettlementInTransaction;
  recordEvent: typeof recordMibanOperationEventInTransaction;
};

/** No hook owns commit/rollback, opens a new connection or sends external notifications.
 * An outbox failure must reject the caller's SAME physical order/wallet transaction.
 * Initializers are called separately, after authenticated mutation preflight, never here.
 */
export function createMibanPlatformPhase2Hooks(dependencies: MibanPhase2HooksDependencies) {
  return {
    async prepare(factory?: MibanPhase2ConnectionFactory): Promise<void> {
      await dependencies.ensureSettlement(factory);
      await dependencies.ensureOperations(factory);
    },
    async created(transaction: MibanPhase2Transaction, orderId: number, actorId: number): Promise<void> {
      // Ordinary rice orders have no verified merchant seller snapshot; never manufacture a payable.
      await dependencies.recordEvent(transaction, {
        orderId, actorId, eventType: "order_created", eventKey: `order-created:${orderId}`,
      });
    },
    async paid(transaction: MibanPhase2Transaction, orderId: number, actorId: number): Promise<void> {
      await dependencies.snapshotSettlement(transaction, orderId, actorId);
      await dependencies.recordEvent(transaction, {
        orderId, actorId, eventType: "order_created", eventKey: `order-paid:${orderId}`,
      });
    },
    async changed(transaction: MibanPhase2Transaction, orderId: number, actorId: number,
      eventKey: string, eventType: MibanPhase2EventType = "order_updated"): Promise<void> {
      await dependencies.syncSettlement(transaction, orderId, actorId, eventKey);
      await dependencies.recordEvent(transaction, { orderId, actorId, eventType, eventKey });
    },
  };
}
const hooks = createMibanPlatformPhase2Hooks({
  ensureSettlement: ensureMibanSettlementInfrastructure,
  ensureOperations: ensureMibanOperationsInfrastructure,
  snapshotSettlement: snapshotMibanSettlementInTransaction,
  syncSettlement: syncMibanSettlementInTransaction,
  recordEvent: recordMibanOperationEventInTransaction,
});
export async function ensureMibanPlatformPhase2Infrastructure(factory?: MibanPhase2ConnectionFactory): Promise<void> {
  await hooks.prepare(factory);
  // Existing callers already complete current-identity preflight before prepare.
  // Empty sidecars only, outside the caller's wallet/order transaction.
  const { ensureMibanAftersaleItemsInfrastructure } = await import("./miban-aftersale-items");
  const { ensureMibanInventoryInfrastructure } = await import("./miban-inventory");
  await ensureMibanAftersaleItemsInfrastructure(factory);
  await ensureMibanInventoryInfrastructure(factory);
  const { ensureMibanD10Infrastructure } = await import("./miban-architecture-d10");
  await ensureMibanD10Infrastructure(factory);
  const { prepareMibanD13Infrastructure } = await import("./miban-architecture-d13");
  await prepareMibanD13Infrastructure(factory);
  const { MIBAN_D28_DDL } = await import("../drizzle/miban-architecture-d28-schema");
  const acquireD28 = factory ?? (async () => (await import("./db")).getDbTransactionConnection());
  const d28db = await acquireD28();
  if (!d28db) throw new Error("D28物流存储不可用");
  try { for (const ddl of MIBAN_D28_DDL) await d28db.execute(ddl); }
  finally { if ("release" in d28db && typeof d28db.release === "function") await d28db.release(); else await (d28db as { end?: () => Promise<unknown> }).end?.(); }
}
export const recordMibanCreatedOrderInTransaction = hooks.created;
export const snapshotMibanPaidOrderInTransaction = hooks.paid;
export const syncMibanOrderOperationsInTransaction = hooks.changed;

/** Caller first checks current admin role and owns the order lock.
 * Paid/refunded orders and financial evidence must be archived, never hard-deleted.
 * Missing financial storage fails closed instead of erasing unreconciled history.
 */
export async function assertMibanOrderMayBeHardDeleted(
  transaction: MibanPhase2Transaction,
  order: { id: number; walletDeductCny?: unknown; walletDeductUsdt?: unknown },
  additionalGuard: (transaction: MibanPhase2Transaction, orderId: number) => Promise<void> = assertMibanAdditionalOrderEvidenceDeletableInTransaction,
): Promise<void> {
  const reject = (): never => { throw new TRPCError({
    code: "PRECONDITION_FAILED", message: "订单含付款、退款或商家应结记录，必须保留对账证据，不能直接删除",
  }); };
  if ([order.walletDeductCny, order.walletDeductUsdt].some(value => value != null && paymentDecimalUnits(String(value)) !== BigInt(0))) reject();
  const paymentsResult = await transaction.execute("SELECT id FROM miban_order_wallet_payments WHERE order_id=? LIMIT 1", [order.id]);
  const payments = (paymentsResult as [unknown[], unknown])[0];
  if (!Array.isArray(payments)) throw new Error("订单付款证据读取异常");
  if (payments.length) reject();
  const ledgerResult = await transaction.execute("SELECT id FROM miban_settlement_ledgers WHERE order_id=? LIMIT 1", [order.id]);
  const ledgers = (ledgerResult as [unknown[], unknown])[0];
  if (!Array.isArray(ledgers)) throw new Error("商家应结证据读取异常");
  if (ledgers.length) reject();
  await additionalGuard(transaction, order.id);
}
/** Trusted server dependency only; default hard-delete still checks every sidecar.
 * A read failure never becomes permission to erase an unreconciled order. */
export async function assertMibanAdditionalOrderEvidenceDeletableInTransaction(transaction: MibanPhase2Transaction, orderId: number): Promise<void> {
  const { assertMibanLegacyEvidenceDeletableInTransaction } = await import("./miban-legacy-reconciliation");
  await assertMibanLegacyEvidenceDeletableInTransaction(transaction, orderId);
  for (const table of ["miban_order_financial_evidence", "miban_aftersale_item_cases",
    "miban_aftersale_item_events", "miban_aftersale_item_refund_executions",
    "miban_inventory_aftersale_movements", "miban_settlement_statement_orders"]) {
    // Fixed internal identifiers, not user-controlled SQL. Missing tables fail closed.
    const result = await transaction.execute(`SELECT order_id FROM ${table} WHERE order_id=? LIMIT 1`, [orderId]);
    const evidence = (result as [unknown[], unknown])[0];
    if (!Array.isArray(evidence)) throw new Error("新增订单证据读取异常");
    if (evidence.length) throw new TRPCError({code: "PRECONDITION_FAILED", message: "订单含新增对账证据，不能直接删除"});
  }
}
