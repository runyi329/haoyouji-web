import { bigint, char, int, mysqlTable, varchar, index } from "drizzle-orm/mysql-core";

/** Queue metadata only. Orders/immutable seller ownership and existing operation tasks remain authoritative. */
export const mibanD28LogisticsWork = mysqlTable("miban_d28_logistics_work", {
  workKey: char("work_key", { length: 64 }).primaryKey(), orderId: varchar("order_id", { length: 20 }).notNull(),
  shipmentVersion: char("shipment_version", { length: 64 }).notNull(), observation: varchar("observation", { length: 32 }).notNull(),
  status: varchar("status", { length: 24 }).notNull(), attempts: int("attempts").notNull(),
  nextAttemptAt: bigint("next_attempt_at", { mode: "number" }).notNull(), lastCode: varchar("last_code", { length: 32 }),
  callbackReceivedAt: bigint("callback_received_at", { mode: "number" }),
  createdAt: bigint("created_at", { mode: "number" }).notNull(), updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
}, t => [index("idx_mb_d28_due").on(t.status, t.nextAttemptAt), index("idx_mb_d28_order").on(t.orderId, t.shipmentVersion)]);
export const MIBAN_D28_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d28_logistics_work (
    work_key CHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL,
    shipment_version CHAR(64) NOT NULL, observation VARCHAR(32) NOT NULL, status VARCHAR(24) NOT NULL,
    attempts INT NOT NULL, next_attempt_at BIGINT NOT NULL, last_code VARCHAR(32) NULL, callback_received_at BIGINT NULL,
    created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
    KEY idx_mb_d28_due(status,next_attempt_at), KEY idx_mb_d28_order(order_id,shipment_version)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
