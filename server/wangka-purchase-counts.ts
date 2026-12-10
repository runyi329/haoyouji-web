/**
 * 旺咔商品购买次数：只统计当前登录用户已经付款的订单。
 *
 * 旺咔商城订单从 wangka_order_items 统计；同一商品买过多次订单只算多次，
 * 一笔订单里同一商品有多行也只算一次。旺咔商品同时可能在米伴精选被购买，
 * 因此再读 miban_orders.ingredients 中 productKey 以 wangka- 开头的行，
 * 把米伴渠道的订单也合并进来。待付款、付款凭证待确认、已取消订单都不算购买。
 */

export interface WangkaPurchaseCountConnection {
  execute(sql: string, values?: any[]): Promise<any>;
}

const WANGKA_PAID_STATUSES = ["paid", "refund_requested", "shipped", "completed"] as const;
const MIBAN_PAID_STATUSES = ["confirmed", "packing", "shipped", "delivered"] as const;

function toInt(value: unknown): number {
  return Number.parseInt(String(value ?? 0), 10) || 0;
}

function addCount(counts: Map<string, number>, productKey: string, count: number): void {
  if (!productKey || !Number.isFinite(count) || count <= 0) return;
  counts.set(productKey, (counts.get(productKey) || 0) + Math.floor(count));
}

function parseIngredients(value: unknown): any[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function readWangkaPurchaseCounts(
  conn: WangkaPurchaseCountConnection,
  userId: number
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (!Number.isSafeInteger(userId) || userId <= 0) return counts;

  const [wangkaRows] = await conn.execute(
    `SELECT i.product_key, COUNT(DISTINCT o.id) AS purchase_count
       FROM wangka_order_items i
       JOIN wangka_orders o ON o.id=i.order_id
      WHERE o.user_id=? AND o.status IN (${WANGKA_PAID_STATUSES.map(() => "?").join(",")})
      GROUP BY i.product_key`,
    [userId, ...WANGKA_PAID_STATUSES]
  );
  for (const row of Array.isArray(wangkaRows) ? wangkaRows : []) {
    addCount(counts, String((row as any)?.product_key || ""), toInt((row as any)?.purchase_count));
  }

  const [mibanRows] = await conn.execute(
    `SELECT id, ingredients
       FROM miban_orders
      WHERE userId=? AND status IN (${MIBAN_PAID_STATUSES.map(() => "?").join(",")})
        AND JSON_SEARCH(ingredients, 'one', 'wangka-%') IS NOT NULL`,
    [userId, ...MIBAN_PAID_STATUSES]
  );
  for (const row of Array.isArray(mibanRows) ? mibanRows : []) {
    // 同一笔米伴订单里同一商品可能有多行，按商品去重后只给该订单加一次。
    const orderProductKeys = new Set<string>();
    for (const item of parseIngredients((row as any)?.ingredients)) {
      const productKey = String((item as any)?.productKey || (item as any)?.product_key || "");
      if (productKey.startsWith("wangka-")) orderProductKeys.add(productKey);
    }
    for (const productKey of orderProductKeys) addCount(counts, productKey, 1);
  }

  return counts;
}
