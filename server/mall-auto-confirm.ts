/**
 * 全商城自动确认收货：发货满 15 天后把已发货订单置为已完成。
 *
 * 覆盖旺咔、紫鼎、牙伴（shop_order）和积分兑换商城；
 * 米伴已有独立的行锁 + 售后争议保护自动收货任务，不在这里重复处理。
 *
 * 旺咔自动完成后紧接着按订单调用店铺账户分账结算，确保 15 天无异常时
 * 货款和分销佣金自动进入店铺账户；其他商城尚未接入店铺账户，保持只改状态。
 */
import { getDbConnection } from "./db";
import { AUTO_CONFIRM_DAYS } from "../shared/auto-confirm";

export type MallAutoConfirmConnection = {
  execute(query: string, values?: any[]): Promise<any>;
};
export type MallAutoConfirmConnectionFactory = () => Promise<MallAutoConfirmConnection | null>;
export type MallAutoConfirmDistributionSettler = (sourceOrderId: number) => Promise<unknown>;

export type MallAutoConfirmResult = {
  wangka: number;
  ziding: number;
  yaban: number;
  redeem: number;
  settled: number;
  skipped: string[];
};

const INTERVAL = `INTERVAL ${Math.max(1, Math.floor(AUTO_CONFIRM_DAYS))} DAY`;
const WANGKA_BATCH_LIMIT = 200;

const WANGKA_CANDIDATES_SQL = `SELECT id FROM wangka_orders
  WHERE status='shipped' AND shipped_at IS NOT NULL
    AND shipped_at <= DATE_SUB(NOW(), ${INTERVAL})
  ORDER BY id LIMIT ${WANGKA_BATCH_LIMIT}`;

const WANGKA_COMPLETE_SQL = `UPDATE wangka_orders SET status='completed', completed_at=NOW()
  WHERE id=? AND status='shipped' AND shipped_at IS NOT NULL
    AND shipped_at <= DATE_SUB(NOW(), ${INTERVAL})`;

const BULK_TARGETS = [
  {
    key: "ziding" as const,
    label: "紫鼎",
    sql: `UPDATE ziding_orders SET status='completed', completed_at=NOW()
          WHERE status='shipped' AND shipped_at IS NOT NULL
            AND shipped_at <= DATE_SUB(NOW(), ${INTERVAL})`,
  },
  {
    key: "yaban" as const,
    label: "牙伴",
    sql: `UPDATE shop_order SET order_status='completed'
          WHERE order_status='shipped' AND shipped_at IS NOT NULL
            AND shipped_at <= DATE_SUB(NOW(), ${INTERVAL})`,
  },
  {
    key: "redeem" as const,
    label: "积分兑换",
    // 该表由 Drizzle 创建，列名是驼峰 shippedAt/updatedAt，不是下划线命名。
    sql: `UPDATE points_redeem_orders SET status='completed', updatedAt=NOW()
          WHERE status='shipped' AND shippedAt IS NOT NULL
            AND shippedAt <= DATE_SUB(NOW(), ${INTERVAL})`,
  },
];

async function defaultSettleWangkaDistribution(orderId: number): Promise<unknown> {
  const { settleCommerceDistributionForSource } = await import("./commerce-distribution");
  return settleCommerceDistributionForSource("wangka", orderId);
}

export async function runMallAutoConfirmation(params: {
  connectionFactory?: MallAutoConfirmConnectionFactory;
  settleDistribution?: MallAutoConfirmDistributionSettler;
} = {}): Promise<MallAutoConfirmResult> {
  const factory = params.connectionFactory ?? (async () => getDbConnection());
  const conn = await factory();
  const result: MallAutoConfirmResult = { wangka: 0, ziding: 0, yaban: 0, redeem: 0, settled: 0, skipped: [] };
  if (!conn) return result;

  // 旺咔先取到期订单 ID，再逐单带条件完成；只有本次真正更新成功的订单才结算，
  // 避免把已被人工完成或退款的订单重复结算。
  try {
    const [candidateRows] = (await conn.execute(WANGKA_CANDIDATES_SQL)) as any;
    const candidates = Array.isArray(candidateRows) ? candidateRows : [];
    for (const candidate of candidates) {
      const orderId = Number(candidate?.id);
      if (!Number.isSafeInteger(orderId) || orderId <= 0) continue;
      const [updated] = (await conn.execute(WANGKA_COMPLETE_SQL, [orderId])) as any;
      if (Number(updated?.affectedRows ?? 0) !== 1) continue;
      result.wangka += 1;
      try {
        const settlement = await (params.settleDistribution ?? defaultSettleWangkaDistribution)(orderId);
        if (settlement) result.settled += 1;
      } catch (error: any) {
        // 结算失败不回退自动完成；店铺账户卡片仍可手动补结算。
        console.warn("[商城自动确认] 旺咔店铺账户结算失败:", orderId, error?.message || error);
      }
    }
  } catch (error: any) {
    result.skipped.push("旺咔");
    console.warn(`[商城自动确认] 旺咔跳过:`, error?.message || error);
  }

  for (const target of BULK_TARGETS) {
    try {
      const [updated] = (await conn.execute(target.sql)) as any;
      result[target.key] = Number(updated?.affectedRows ?? 0);
    } catch (error: any) {
      // 某个商城表不存在或结构未初始化时，不影响其他商城。
      result.skipped.push(target.label);
      console.warn(`[商城自动确认] ${target.label}跳过:`, error?.message || error);
    }
  }
  return result;
}
