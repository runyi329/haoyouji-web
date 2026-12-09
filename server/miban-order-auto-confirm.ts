import { getDbTransactionConnection } from "./db";
import { hasOpenMibanD04ReceiptDisputeInTransaction } from "./miban-architecture-d04-receipt";
import { syncMibanOrderOperationsInTransaction } from "./miban-platform-phase2-hooks";

export interface AutoConfirmSqlConnection {
  execute(query: string, values?: any[]): Promise<any>;
  beginTransaction(): Promise<unknown>;
  commit(): Promise<unknown>;
  rollback(): Promise<unknown>;
  release?: () => void;
  end?: () => Promise<unknown>;
}
export type AutoConfirmConnectionFactory = () => Promise<AutoConfirmSqlConnection | null>;
export type AutoConfirmDisputeCheck = (db: AutoConfirmSqlConnection, orderId: number) => Promise<boolean>;
export type AutoConfirmDistributionSettler = (orderId: number) => Promise<unknown>;
const defaultFactory: AutoConfirmConnectionFactory = async () => getDbTransactionConnection();
async function defaultSettleDistribution(orderId: number): Promise<unknown> {
  const { settleCommerceDistributionForSource } = await import("./commerce-distribution");
  return settleCommerceDistributionForSource("miban", orderId);
}
async function close(connection: AutoConfirmSqlConnection): Promise<void> {
  if (connection.release) connection.release();
  else await connection.end?.();
}

/** Candidate scans are not authorization. Re-read the current due/shipped row under lock,
 * then check both new and legacy disputes before a conditional terminal transition.
 * Missing/unreadable dispute storage throws and rolls back: never silently auto-deliver.
 * No DDL, shipment provider calls, wallet writes or scheduler registration happens here.
 */
export async function autoConfirmMibanOrder(params: {
  orderId: number;
  now: Date;
  connectionFactory?: AutoConfirmConnectionFactory;
  disputeCheck?: AutoConfirmDisputeCheck;
  syncPhase2?: typeof syncMibanOrderOperationsInTransaction;
}): Promise<{ confirmed: boolean; protectedByDispute: boolean; orderNo?: string }> {
  if (!Number.isSafeInteger(params.orderId) || params.orderId <= 0 ||
      !(params.now instanceof Date) || !Number.isFinite(params.now.getTime())) {
    throw new Error("自动收货订单编号或时间无效");
  }
  const connection = await (params.connectionFactory ?? defaultFactory)();
  if (!connection) throw new Error("自动收货数据库不可用");
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      "SELECT id,orderNo,status,autoConfirmAt FROM miban_orders WHERE id = ? AND status = 'shipped' AND autoConfirmAt IS NOT NULL AND autoConfirmAt <= ? LIMIT 1 FOR UPDATE",
      [params.orderId, params.now],
    );
    if (!Array.isArray(rows)) throw new Error("自动收货订单读取异常");
    const order = rows[0];
    if (!order) {
      await connection.commit();
      return { confirmed: false, protectedByDispute: false };
    }
    const disputeCheck = params.disputeCheck ?? hasOpenMibanD04ReceiptDisputeInTransaction;
    if (await disputeCheck(connection, params.orderId)) {
      await connection.commit();
      return { confirmed: false, protectedByDispute: true, orderNo: String(order.orderNo) };
    }
    const [updated] = await connection.execute(
      "UPDATE miban_orders SET status = 'delivered', confirmedAt = ?, receiptSource = 'expiry', receiptConfirmedAtMs = ? WHERE id = ? AND status = 'shipped' AND autoConfirmAt IS NOT NULL AND autoConfirmAt <= ?",
      [params.now, params.now.getTime(), params.orderId, params.now],
    );
    if (Number(updated?.affectedRows) !== 1) throw new Error("订单状态已变动，已停止自动收货");
    await (params.syncPhase2 ?? syncMibanOrderOperationsInTransaction)(connection, params.orderId, 0, `auto-receipt:${params.orderId}`);
    await connection.commit();
    return { confirmed: true, protectedByDispute: false, orderNo: String(order.orderNo) };
  } catch (error) {
    try { await connection.rollback(); } catch {}
    throw error;
  } finally {
    await close(connection);
  }
}

/** Keep the existing application-owned hourly schedule. Every candidate gets its own
 * short transaction; stale/cancelled/received rows never advance from the initial scan.
 */
export async function runMibanAutoConfirmation(params: {
  now?: Date;
  connectionFactory?: AutoConfirmConnectionFactory;
  disputeCheck?: AutoConfirmDisputeCheck;
  syncPhase2?: typeof syncMibanOrderOperationsInTransaction;
  settleDistribution?: AutoConfirmDistributionSettler;
} = {}): Promise<{ scanned: number; confirmed: number; protectedByDispute: number; settled: number }> {
  const now = params.now ?? new Date();
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error("自动收货时间无效");
  const factory = params.connectionFactory ?? defaultFactory;
  const scanConnection = await factory();
  if (!scanConnection) throw new Error("自动收货数据库不可用");
  let candidates: any[];
  try {
    const [rows] = await scanConnection.execute(
      "SELECT id FROM miban_orders WHERE status = 'shipped' AND autoConfirmAt IS NOT NULL AND autoConfirmAt <= ? ORDER BY id",
      [now],
    );
    if (!Array.isArray(rows)) throw new Error("自动收货候选读取异常");
    candidates = rows;
  } finally {
    await close(scanConnection);
  }
  let confirmed = 0;
  let protectedByDispute = 0;
  let settled = 0;
  for (const candidate of candidates) {
    const result = await autoConfirmMibanOrder({
      orderId: Number(candidate.id), now, connectionFactory: factory,
      disputeCheck: params.disputeCheck,
      syncPhase2: params.syncPhase2,
    });
    if (result.confirmed) {
      confirmed += 1;
      // 自动收货已经提交，统一订单触发器已把 commerce_orders 同步为 delivered；
      // 这里再单独开结算事务，把货款和佣金记入各店铺账户。结算失败只记日志，
      // 不改变自动收货结果，管理员仍可在店铺账户卡片手动补结算。
      try {
        const settlement = await (params.settleDistribution ?? defaultSettleDistribution)(Number(candidate.id));
        if (settlement) settled += 1;
      } catch (error: any) {
        console.warn("[米伴自动确认] 店铺账户结算失败:", candidate.id, error?.message || error);
      }
    }
    if (result.protectedByDispute) protectedByDispute += 1;
  }
  return { scanned: candidates.length, confirmed, protectedByDispute, settled };
}
