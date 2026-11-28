import { bigint, index, int, json, mysqlTable, text, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const mibanD33ReviewEntries = mysqlTable("miban_d33_review_entries", {
  id: varchar("id", { length: 36 }).primaryKey(), reviewId: int("review_id").notNull(),
  actorId: int("actor_id").notNull(), kind: varchar("kind", { length: 32 }).notNull(),
  content: text("content").notNull(), requestId: varchar("request_id", { length: 36 }).notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
}, t => [index("idx_d33_entry_review").on(t.reviewId), uniqueIndex("uq_d33_entry_request").on(t.actorId, t.requestId)]);
export const mibanD33ReviewRequests = mysqlTable("miban_d33_review_requests", {
  actorId: int("actor_id").notNull(), requestId: varchar("request_id", { length: 36 }).notNull(),
  action: varchar("action", { length: 32 }).notNull(), orderId: int("order_id").notNull(),
  reviewId: int("review_id").notNull(), inputHash: varchar("input_hash", { length: 64 }).notNull(),
  responseJson: json("response_json").notNull(), createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
}, t => [uniqueIndex("uq_d33_request").on(t.actorId, t.requestId)]);
export const D33_SIDE_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d33_review_entries (id VARCHAR(36) COLLATE utf8mb4_bin PRIMARY KEY, review_id INT NOT NULL, actor_id INT NOT NULL, kind VARCHAR(32) NOT NULL, content TEXT NOT NULL, request_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL, created_at_ms BIGINT NOT NULL, UNIQUE KEY uq_d33_entry_request(actor_id,request_id), KEY idx_d33_entry_review(review_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_d33_review_requests (actor_id INT NOT NULL, request_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL, action VARCHAR(32) NOT NULL, order_id INT NOT NULL, review_id INT NOT NULL, input_hash VARCHAR(64) NOT NULL, response_json JSON NOT NULL, created_at_ms BIGINT NOT NULL, UNIQUE KEY uq_d33_request(actor_id,request_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];
const additions: Record<string, string> = {
  line_key: "VARCHAR(192) COLLATE utf8mb4_bin NULL", sku_id: "VARCHAR(80) COLLATE utf8mb4_bin NULL",
  supplier_id: "INT NULL", source_hash: "VARCHAR(64) NULL", target_json: "JSON NULL", created_at_ms: "BIGINT NULL",
};
/** Offline SQL plan ONLY. Caller must collect live metadata with explicit release authorization.
 * Never run from a read/mutation, never infer historical attribution or discard duplicates.
 * MySQL UNIQUE permits multiple NULL line_key values, preserving every old review.
 */
export function d33ReviewMigrationPlan(columns: string[], indexes: Array<{ Key_name: string; Non_unique: number | string; Seq_in_index: number | string; Column_name: string }>, verifiedDuplicates: number, productKeyMaxLength: number) {
  if (!Number.isSafeInteger(verifiedDuplicates) || verifiedDuplicates !== 0) throw new Error("可信逐行评价存在重复或核验未知，阻断迁移；不得删差评去重");
  if (!Number.isSafeInteger(productKeyMaxLength) || productKeyMaxLength < 1) throw new Error("现有商品键列长度未核验，阻断迁移");
  const grouped = new Map<string, typeof indexes>();
  for (const i of indexes) grouped.set(i.Key_name, [...(grouped.get(i.Key_name) ?? []), i]);
  const sql = Object.keys(additions).filter(c => !columns.includes(c)).map(c => `ALTER TABLE miban_reviews ADD COLUMN ${c} ${additions[c]}`);
  if (productKeyMaxLength < 80) sql.push("ALTER TABLE miban_reviews MODIFY COLUMN product_key VARCHAR(80) NOT NULL");
  for (const [name, parts] of Array.from(grouped.entries())) {
    if (Number(parts[0].Non_unique) === 0 && parts.length === 1 && parts[0].Column_name === "order_id") {
      if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error("未知索引名，需人工核对");
      sql.push(`ALTER TABLE miban_reviews DROP INDEX \`${name}\``);
    }
  }
  const exact = Array.from(grouped.values()).some(parts => Number(parts[0].Non_unique) === 0 && parts.slice().sort((a,b) => Number(a.Seq_in_index)-Number(b.Seq_in_index)).map(p => p.Column_name).join(",") === "order_id,line_key");
  if (!exact) {
    if (grouped.has("uq_d33_order_line")) throw new Error("目标唯一索引同名异构，需人工核对");
    sql.push("ALTER TABLE miban_reviews ADD UNIQUE KEY uq_d33_order_line (order_id,line_key)");
  }
  return { requiresApprovedOfflineMigration: true, historicalPolicy: "NULL line_key/source_hash/target_json; no auto-attribution/backfill/deletion", sql: [...sql, ...D33_SIDE_DDL] };
}
