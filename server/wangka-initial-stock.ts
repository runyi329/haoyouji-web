// 仅接受调用方提供的独占事务连接；不导入 DB/app/server，也不执行 DDL。
export interface WangkaInitialStockConnection {
  beginTransaction(): Promise<unknown>;
  execute(sql: string, values: unknown[]): Promise<unknown>;
  commit(): Promise<unknown>;
  rollback(): Promise<unknown>;
}

export type WangkaInitialStockInput = {
  productKey: string;
  skuId: string;
  isActive: boolean;
};

export function isWangkaInitialStockSku(productKey: string, skuId: string): boolean {
  return productKey === "wangka-granatapet-surf-turf"
    && skuId === "surf-turf-beef-seafood-200g";
}

const INITIAL_STOCK_NOTE =
  "wangka-launch-20261203；用户于2026-12-03 17:56（Asia/Shanghai）明确确认“库存1000好了”；仅首次注册初始库存1000，不是管理员补库。";

/** 只注册不存在的精确 SKU；已有库存、开关、奖金配置及修改人一律不改。 */
export async function initializeWangkaInitialStock(
  conn: WangkaInitialStockConnection,
  input: WangkaInitialStockInput
): Promise<"not_target" | "existing" | "initialized"> {
  if (!isWangkaInitialStockSku(input.productKey, input.skuId)) return "not_target";

  try {
    await conn.beginTransaction();
    const result = await conn.execute(
      `INSERT IGNORE INTO miban_limited_sku_state
       (product_key, sku_id, is_active, stock_qty, commission_enabled, updated_by)
       VALUES (?, ?, ?, 1000, 0, NULL)`,
      [input.productKey, input.skuId, input.isActive ? 1 : 0]
    );
    const affectedRows = (result as [{ affectedRows?: unknown }])?.[0]?.affectedRows;
    if (affectedRows !== 0 && affectedRows !== 1) {
      throw new Error("旺咔初始库存注册结果无法确认");
    }
    if (affectedRows === 1) {
      await conn.execute(
        `INSERT INTO miban_limited_stock_movements
         (product_key, sku_id, event_type, delta_qty, stock_before, stock_after,
          order_id, operator_user_id, note)
         VALUES (?, ?, 'manual_adjust', 1000, 0, 1000, NULL, NULL, ?)`,
        [input.productKey, input.skuId, INITIAL_STOCK_NOTE]
      );
    }
    // commit 响应不明也必须抛错，绝不把尝试提交当作成功；后续仍靠 INSERT IGNORE 幂等。
    await conn.commit();
    return affectedRows === 1 ? "initialized" : "existing";
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // 保留原始故障，不因回滚故障伪报初始化成功。
    }
    throw error;
  }
}
