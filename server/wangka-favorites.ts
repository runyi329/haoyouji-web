/**
 * 旺咔商品收藏。
 *
 * 每个用户对每个商品最多一条记录；商品名称和图片只作为收藏时的快照，
 * 商品下架或主档暂时缺失时，收藏页仍能显示用户曾经收藏过的商品。
 * 商品当前是否在售、库存多少，由收藏列表接口实时读取商品目录后判断。
 */

type DbConn = any;

export type WangkaFavoriteRecord = {
  productKey: string;
  productName: string;
  productImage: string;
  createdAt: string | null;
};

function toInt(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

function mapFavoriteRow(row: any): WangkaFavoriteRecord {
  return {
    productKey: String(row.product_key || ""),
    productName: String(row.product_name || ""),
    productImage: String(row.product_image || ""),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
  };
}

export async function ensureWangkaFavoriteSchema(conn: DbConn): Promise<void> {
  await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_favorites (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    product_key VARCHAR(80) NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    product_image VARCHAR(1024) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_wangka_favorites_user_product (user_id, product_key),
    KEY idx_wangka_favorites_user (user_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

export async function readWangkaFavoriteRecords(
  conn: DbConn,
  userId: unknown
): Promise<WangkaFavoriteRecord[]> {
  const id = toInt(userId);
  if (!id) return [];
  const [rows] = await conn.execute(
    `SELECT product_key, product_name, product_image, created_at
     FROM wangka_favorites
     WHERE user_id=?
     ORDER BY created_at DESC, id DESC
     LIMIT 500`,
    [id]
  );
  return (rows as any[]).map(mapFavoriteRow).filter((row) => Boolean(row.productKey));
}

export async function readWangkaFavoriteKeys(conn: DbConn, userId: unknown): Promise<Set<string>> {
  const records = await readWangkaFavoriteRecords(conn, userId);
  return new Set(records.map((record) => record.productKey));
}

export async function toggleWangkaFavorite(
  conn: DbConn,
  input: { userId: unknown; productKey: string; productName: string; productImage?: string | null }
): Promise<{ favorited: boolean }> {
  const userId = toInt(input.userId);
  if (!userId) throw new Error("请先登录");
  const productKey = String(input.productKey || "").trim();
  if (!productKey) throw new Error("商品不存在");

  const [rows] = await conn.execute(
    `SELECT id FROM wangka_favorites WHERE user_id=? AND product_key=? LIMIT 1`,
    [userId, productKey]
  );
  const existing = (rows as any[])[0];
  if (existing) {
    await conn.execute(`DELETE FROM wangka_favorites WHERE id=? AND user_id=?`, [existing.id, userId]);
    return { favorited: false };
  }

  try {
    await conn.execute(
      `INSERT INTO wangka_favorites (user_id, product_key, product_name, product_image)
       VALUES (?, ?, ?, ?)`,
      [userId, productKey, String(input.productName || productKey).slice(0, 200), String(input.productImage || "").slice(0, 1024)]
    );
    return { favorited: true };
  } catch (error) {
    // 并发双击时唯一键可能已经写入，按已收藏处理，不重复插入。
    if (String((error as any)?.code || "") === "ER_DUP_ENTRY") return { favorited: true };
    throw error;
  }
}

export async function removeWangkaFavorite(
  conn: DbConn,
  input: { userId: unknown; productKey: string }
): Promise<{ favorited: false }> {
  const userId = toInt(input.userId);
  if (!userId) throw new Error("请先登录");
  await conn.execute(`DELETE FROM wangka_favorites WHERE user_id=? AND product_key=?`, [
    userId,
    String(input.productKey || ""),
  ]);
  return { favorited: false };
}
