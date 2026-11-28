import { TRPCError } from "@trpc/server";
import { verifyMibanPaymentQuoteToken } from "./miban-wallet-payment-quote";
import type { SupplierScopeResolution } from "../shared/miban-supplier";

export type MibanD01TradeProtocol = {
  paymentAssets?: Array<{ assetCode: string; amount: string }>;
  paymentQuoteToken?: string;
  benefitsQuoteToken?: string;
};
const reject = (message: string): never => { throw new TRPCError({ code: "PRECONDITION_FAILED", message }); };

/** Input schemas remain backward-readable; legacy NEW writes do not remain enabled.
 * This is a policy gate, not a replacement for prepare/debit/benefit signature verification. */
export function assertMibanD01NewTradeProtocol(input: MibanD01TradeProtocol): void {
  if (!Array.isArray(input.paymentAssets) || !input.paymentAssets.length || !input.paymentQuoteToken?.trim())
    reject("新交易必须提交签名钱包报价及所选原币数量，请更新客户端并重新确认");
  if (!input.benefitsQuoteToken?.trim())
    reject("新交易必须提交本次适用优惠签名报价，请刷新并重新确认");
}

/** No rice seller is presumed, and no platform-self-operated ownership is invented.
 * Old reads and manual reconciliation are intentionally unaffected. */
export function assertMibanD01OrdinaryRiceNewTradeClosed(): void {
  reject("普通米饭的法定卖家和完整成交证据尚待核对，暂不接受新交易；旧单仍可查询及人工核对");
}

/** Called before order INSERT, with the trusted same-executor catalog resolution. */
export function assertMibanD01NewOrderScope(scope: SupplierScopeResolution, transaction: unknown): void {
  if (scope.kind === "none") assertMibanD01OrdinaryRiceNewTradeClosed();
  if (scope.kind !== "series") reject("商品无法确定唯一可信销售主体，暂不接受新交易");
  if (!transaction) reject("新交易必须在原订单、库存与钱包同一物理事务中创建");
}

/** Recheck the current buyer and actual cryptographic signature before any new order.
 * The caller owns begin/commit/rollback/release; this helper has no DDL or debit algorithm.
 * Call again in the business transaction even after the mutation-only DDL preflight. */
export async function assertMibanD01CurrentPaymentQuoteInTransaction(
  transaction: { execute(sql: string, values?: unknown[]): Promise<unknown> },
  userId: number,
  token: string | undefined,
): Promise<void> {
  if (!Number.isSafeInteger(userId) || userId <= 0) reject("当前付款本人无效");
  const result = await transaction.execute("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR UPDATE", [userId]);
  const rows = (result as [Array<{ id: number; role: string }>, unknown])[0];
  if (!Array.isArray(rows) || rows.length !== 1 || Number(rows[0].id) !== userId || !rows[0].role)
    reject("当前付款本人暂不可核验，已停止新交易");
  if (!token) return reject("新交易缺签名钱包报价");
  verifyMibanPaymentQuoteToken(token, userId);
}
