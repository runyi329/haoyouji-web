import { MIBAN_PRODUCT_SEARCH_INDEX } from "../shared/miban-limited-product-search";
import { mibanLimitedProducts } from "../shared/miban-limited-products";

export interface ProductAttentionConnection {
  execute(sql: string, values?: unknown[]): Promise<[unknown, unknown]>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
}

export interface ProductAttention {
  productKey: string;
  viewCount: number;
}
export interface RecordProductAttentionInput {
  productKey: string;
  eventId: string;
}
export interface RecordProductAttentionResult extends ProductAttention {
  counted: boolean;
}

const productKeys = Array.from(new Set([
  ...MIBAN_PRODUCT_SEARCH_INDEX.map(item => item.key),
  ...mibanLimitedProducts.map(item => item.key),
]));
const productWhitelist = new Set<string>(productKeys);
const eventUuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const createTotalsTable = `CREATE TABLE IF NOT EXISTS miban_product_attention_totals (
  product_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  total_views BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB`;

const createEventsTable = `CREATE TABLE IF NOT EXISTS miban_product_attention_events (
  event_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  product_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'UTC instant: MySQL TIMESTAMP is stored internally in UTC'
) ENGINE=InnoDB`;

export async function ensureProductAttentionTables(
  connection: ProductAttentionConnection
): Promise<void> {
  await connection.execute(createTotalsTable);
  await connection.execute(createEventsTable);
}

function parseViewCount(value: unknown): number {
  if (
    !(
      (typeof value === "string" && /^\d+$/.test(value)) ||
      (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) ||
      (typeof value === "bigint" && value >= BigInt(0))
    )
  ) {
    throw new Error("Invalid stored product attention count");
  }
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError("Product attention count exceeds the safe integer range");
  }
  return count;
}

export function assertProductAttentionInput(
  input: unknown
): asserts input is RecordProductAttentionInput {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid product attention input");
  }
  const candidate = input as Partial<RecordProductAttentionInput>;
  if (
    typeof candidate.productKey !== "string" ||
    !productWhitelist.has(candidate.productKey)
  ) {
    throw new Error("Invalid product attention productKey");
  }
  if (
    typeof candidate.eventId !== "string" ||
    !eventUuidPattern.test(candidate.eventId)
  ) {
    throw new Error("Invalid product attention eventId UUID");
  }
}

export async function readProductAttention(
  connection: ProductAttentionConnection
): Promise<ProductAttention[]> {
  const [result] = await connection.execute(
    `SELECT product_key, CAST(total_views AS CHAR) AS total_views
     FROM miban_product_attention_totals
     WHERE product_key IN (${productKeys.map(() => "?").join(", ")})`,
    [...productKeys]
  );
  if (!Array.isArray(result)) {
    throw new Error("Invalid product attention query result");
  }
  const counts = new Map<string, number>();
  for (const row of result as Array<{ product_key: string; total_views: unknown }>) {
    if (productWhitelist.has(row.product_key)) {
      counts.set(row.product_key, parseViewCount(row.total_views));
    }
  }
  return productKeys
    .map(productKey => ({ productKey, viewCount: counts.get(productKey) ?? 0 }))
    .sort((left, right) => right.viewCount - left.viewCount);
}

/**
 * One real click = one fresh UUID. The event and atomic counter commit together.
 * Retrying the same UUID/product returns counted:false; reusing it for another
 * product is rejected. Callers own the dedicated connection lifecycle.
 */
export async function recordProductAttention(
  connection: ProductAttentionConnection,
  input: RecordProductAttentionInput,
  authorize?: (tx: ProductAttentionConnection) => Promise<void>
): Promise<RecordProductAttentionResult> {
  assertProductAttentionInput(input);
  const productKey = input.productKey;
  const eventId = input.eventId.toLowerCase();

  await connection.beginTransaction();
  try {
    if (authorize) await authorize(connection);
    const [insertResult] = await connection.execute(
      `INSERT IGNORE INTO miban_product_attention_events (event_id, product_key, created_at)
       VALUES (?, ?, CURRENT_TIMESTAMP)`,
      [eventId, productKey]
    );
    const affectedRows = (insertResult as { affectedRows?: unknown } | null)?.affectedRows;
    if (affectedRows !== 0 && affectedRows !== 1) {
      throw new Error("Invalid product attention event insert result");
    }
    const counted = affectedRows === 1;
    if (counted) {
      await connection.execute(
        `INSERT INTO miban_product_attention_totals (product_key, total_views)
         VALUES (?, 1)
         ON DUPLICATE KEY UPDATE total_views = total_views + 1`,
        [productKey]
      );
    } else {
      const [events] = await connection.execute(
        `SELECT product_key FROM miban_product_attention_events
         WHERE event_id = ? FOR SHARE`,
        [eventId]
      );
      if (!Array.isArray(events) || events.length !== 1) {
        throw new Error("Product attention event was not stored");
      }
      if ((events[0] as { product_key: string }).product_key !== productKey) {
        throw new Error("Product attention eventId already belongs to another product");
      }
    }

    const [totals] = await connection.execute(
      `SELECT CAST(total_views AS CHAR) AS total_views
       FROM miban_product_attention_totals WHERE product_key = ? FOR UPDATE`,
      [productKey]
    );
    if (!Array.isArray(totals) || totals.length !== 1) {
      throw new Error("Product attention total is missing for a stored event");
    }
    const viewCount = parseViewCount(
      (totals[0] as { total_views: unknown }).total_views
    );
    await connection.commit();
    return { productKey, viewCount, counted };
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // A disconnected connection can also fail rollback.
    }
    throw error;
  }
}
