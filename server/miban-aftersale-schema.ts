import { sql } from "drizzle-orm";
import {
  int,
  mysqlTable,
  varchar,
  text,
  json,
  datetime,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";

export const mibanAftersaleCases = mysqlTable(
  "miban_aftersale_cases",
  {
    id: int("id").autoincrement().primaryKey(),
    orderId: int("order_id").notNull(),
    orderNo: varchar("order_no", { length: 32 }).notNull(),
    userId: int("user_id").notNull(),
    supplierId: int("supplier_id"),
    type: varchar("type", { length: 16 }).notNull(),
    reason: text("reason").notNull(),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    refundStatus: varchar("refund_status", { length: 16 }).notNull(),
    adminReply: text("admin_reply"),
    walletPayments: json("wallet_payments_json"),
    version: int("version").notNull().default(1),
    // One open case/order, enforced in addition to the current order-row lock. NULL allows terminal history.
    activeOrderId: int("active_order_id"),
    createdAt: datetime("created_at", { mode: "string" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: datetime("updated_at", { mode: "string" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  table => [
    uniqueIndex("uk_mb_aftersale_active_order").on(table.activeOrderId),
    index("idx_mb_aftersale_buyer").on(table.userId, table.id),
    index("idx_mb_aftersale_supplier").on(table.supplierId, table.id),
    index("idx_mb_aftersale_order").on(table.orderId, table.id),
  ]
);

export const mibanAftersaleEvents = mysqlTable(
  "miban_aftersale_events",
  {
    id: int("id").autoincrement().primaryKey(),
    caseId: int("case_id").notNull(),
    actorId: int("actor_id").notNull(),
    requestId: varchar("request_id", { length: 36 }).notNull(),
    action: varchar("action", { length: 32 }).notNull(),
    inputHash: varchar("input_hash", { length: 64 }).notNull(),
    beforeJson: json("before_json"),
    afterJson: json("after_json").notNull(),
    responseJson: json("response_json").notNull(),
    createdAt: datetime("created_at", { mode: "string" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  table => [
    uniqueIndex("uk_mb_aftersale_request").on(table.actorId, table.requestId),
    index("idx_mb_aftersale_event_case").on(table.caseId, table.id),
  ]
);

/** Mutation-only, before any money transaction. No ALTER or access to legacy tables. */
export const MIBAN_AFTERSALE_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_aftersale_cases (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, order_id INT NOT NULL, order_no VARCHAR(32) NOT NULL,
    user_id INT NOT NULL, supplier_id INT NULL, type VARCHAR(16) NOT NULL, reason TEXT NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'pending', refund_status VARCHAR(16) NOT NULL,
    admin_reply TEXT NULL, wallet_payments_json JSON NULL, version INT NOT NULL DEFAULT 1,
    active_order_id INT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_mb_aftersale_active_order (active_order_id), KEY idx_mb_aftersale_buyer (user_id,id),
    KEY idx_mb_aftersale_supplier (supplier_id,id), KEY idx_mb_aftersale_order (order_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_aftersale_events (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, case_id INT NOT NULL, actor_id INT NOT NULL,
    request_id CHAR(36) NOT NULL, action VARCHAR(32) NOT NULL, input_hash CHAR(64) NOT NULL,
    before_json JSON NULL, after_json JSON NOT NULL, response_json JSON NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_mb_aftersale_request (actor_id,request_id), KEY idx_mb_aftersale_event_case (case_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
