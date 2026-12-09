/**
 * 全商城自动确认收货：发货满 15 天后把已发货订单置为已完成。
 *
 * 覆盖旺咔、紫鼎、牙伴（shop_order）和积分兑换商城；
 * 米伴已有独立的行锁 + 售后争议保护自动收货任务，不在这里重复处理。
 */
import { getDbConnection } from "./db";
import { AUTO_CONFIRM_DAYS } from "../shared/auto-confirm";

export type MallAutoConfirmConnection = {
  execute(query: string, values?: any[]): Promise<any>;
};
export type MallAutoConfirmConnectionFactory = () => Promise<MallAutoConfirmConnection | null>;

export type MallAutoConfirmResult = {
  wangka: number;
  ziding: number;
  yaban: number;
  redeem: number;
  skipped: string[];
};

const INTERVAL = `INTERVAL ${Math.max(1, Math.floor(AUTO_CONFIRM_DAYS))} DAY`;

const TARGETS = [
  {
    key: "wangka" as const,
    label: "旺咔",
    sql: `UPDATE wangka_orders SET status='completed', completed_at=NOW()
          WHERE status='shipped' AND shipped_at IS NOT NULL
            AND shipped_at <= DATE_SUB(NOW(), ${INTERVAL})`,
  },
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

export async function runMallAutoConfirmation(params: {
  connectionFactory?: MallAutoConfirmConnectionFactory;
} = {}): Promise<MallAutoConfirmResult> {
  const factory = params.connectionFactory ?? (async () => getDbConnection());
  const conn = await factory();
  const result: MallAutoConfirmResult = { wangka: 0, ziding: 0, yaban: 0, redeem: 0, skipped: [] };
  if (!conn) return result;

  for (const target of TARGETS) {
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
