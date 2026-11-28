import { bigint, int, json, mysqlTable, primaryKey, varchar } from "drizzle-orm/mysql-core";

export const mibanD04ReceiptExtensions = mysqlTable("miban_d04_receipt_extensions", {
  actorId: int("actor_id").notNull(),
  requestId: varchar("request_id", { length: 36 }).notNull(),
  orderId: varchar("order_id", { length: 20 }).notNull(),
  inputHash: varchar("input_hash", { length: 64 }).notNull(),
  beforeDeadlineMs: bigint("before_deadline_ms", { mode: "number", unsigned: true }).notNull(),
  afterDeadlineMs: bigint("after_deadline_ms", { mode: "number", unsigned: true }).notNull(),
  reason: varchar("reason", { length: 2000 }).notNull(),
  responseJson: json("response_json").notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number", unsigned: true }).notNull(),
}, table => [primaryKey({ columns: [table.actorId, table.requestId] })]);

/** Deployment-only migration: apply once after authorized schema preflight, never
 * from detail(), auto-confirm(), extension() or an order/wallet transaction.
 * Existing rows stay NULL; this migration does not backfill/guess their source. */
export const MIBAN_D04_RECEIPT_MIGRATION = [
  "ALTER TABLE miban_orders ADD COLUMN receiptSource VARCHAR(16) NULL, ADD COLUMN receiptConfirmedAtMs BIGINT UNSIGNED NULL",
  `CREATE TABLE IF NOT EXISTS miban_d04_receipt_extensions (
    actor_id INT NOT NULL, request_id VARCHAR(36) NOT NULL, order_id VARCHAR(20) NOT NULL,
    input_hash CHAR(64) NOT NULL, before_deadline_ms BIGINT UNSIGNED NOT NULL,
    after_deadline_ms BIGINT UNSIGNED NOT NULL, reason VARCHAR(2000) NOT NULL,
    response_json JSON NOT NULL, created_at_ms BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (actor_id,request_id), KEY d04_order (order_id,created_at_ms)
  ) ENGINE=InnoDB`,
] as const;
