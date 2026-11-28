import { bigint, int, json, mysqlTable, varchar, char, index, uniqueIndex } from "drizzle-orm/mysql-core";

export const mibanOperationTasks = mysqlTable("miban_operation_tasks", {
  taskKey: varchar("task_key", { length: 160 }).primaryKey(), orderId: int("order_id").notNull(), supplierId: int("supplier_id"), caseId: int("case_id"),
  category: varchar("category", { length: 32 }).notNull(), audience: varchar("audience", { length: 16 }).notNull(), title: varchar("title", { length: 128 }).notNull(),
  status: varchar("status", { length: 16 }).notNull(), version: int("version").notNull(), assigneeId: int("assignee_id"), sourceHash: char("source_hash", { length: 64 }).notNull(),
  sourceAt: bigint("source_at", { mode: "number" }).notNull(), createdAt: bigint("created_at", { mode: "number" }).notNull(), updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
}, t => [index("idx_mb_ops_tasks_order").on(t.orderId,t.taskKey), index("idx_mb_ops_tasks_supplier").on(t.supplierId,t.audience,t.status,t.updatedAt)]);
export const mibanOperationOutbox = mysqlTable("miban_operation_outbox", {
  eventKey: varchar("event_key", { length: 160 }).primaryKey(), orderId: int("order_id"), eventType: varchar("event_type", { length: 32 }).notNull(), actorId: int("actor_id").notNull(),
  inputHash: char("input_hash", { length: 64 }).notNull(), payloadJson: json("payload_json").notNull(), status: varchar("status", { length: 16 }).notNull(),
  attempts: int("attempts").notNull().default(0), lastError: varchar("last_error", { length: 256 }), nextAttemptAt: bigint("next_attempt_at", { mode: "number" }).notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(), deliveredAt: bigint("delivered_at", { mode: "number" }),
}, t => [index("idx_mb_ops_outbox_due").on(t.status,t.nextAttemptAt,t.eventKey), index("idx_mb_ops_outbox_order").on(t.orderId,t.status)]);
export const mibanOperationInbox = mysqlTable("miban_operation_inbox", {
  notificationId: char("notification_id", { length: 64 }).primaryKey(), eventKey: varchar("event_key", { length: 160 }).notNull(), orderId: int("order_id"),
  recipientId: int("recipient_id").notNull(), audience: varchar("audience", { length: 16 }).notNull(), supplierId: int("supplier_id"),
  createdAt: bigint("created_at", { mode: "number" }).notNull(), readAt: bigint("read_at", { mode: "number" }),
}, t => [uniqueIndex("uk_mb_ops_inbox_recipient").on(t.eventKey,t.recipientId,t.audience), index("idx_mb_ops_inbox_user").on(t.recipientId,t.audience,t.createdAt)]);
export const mibanOperationState = mysqlTable("miban_operation_state", {
  orderId: int("order_id").primaryKey(), sourceHash: char("source_hash", { length: 64 }).notNull(), revision: int("revision").notNull(),
});
export const mibanOperationRequests = mysqlTable("miban_operation_requests", {
  requestKey: varchar("request_key", { length: 80 }).primaryKey(), inputHash: char("input_hash", { length: 64 }).notNull(), responseJson: json("response_json").notNull(),
});
export const mibanOperationAudits = mysqlTable("miban_operation_audits", {
  id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(), taskKey: varchar("task_key", { length: 160 }).notNull(), actorId: int("actor_id").notNull(),
  requestId: char("request_id", { length: 36 }).notNull(), note: varchar("note", { length: 1000 }).notNull(), createdAt: bigint("created_at", { mode: "number" }).notNull(),
}, t => [index("idx_mb_ops_audit_task").on(t.taskKey,t.id)]);
export const mibanOperationRules = mysqlTable("miban_operation_rules", {
  ruleKey: varchar("rule_key", { length: 16 }).primaryKey(), version: int("version").notNull(), shippingHours: int("shipping_hours"), aftersaleHours: int("aftersale_hours"),
});
export const mibanOperationCursor = mysqlTable("miban_operation_cursor", {
  cursorKey: varchar("cursor_key", { length: 16 }).primaryKey(), lastOrderId: int("last_order_id").notNull(),
});
export const mibanOperationRefundFailures = mysqlTable("miban_operation_refund_failures", {
  failureKey: varchar("failure_key", { length: 80 }).primaryKey(), orderId: int("order_id").notNull(), caseId: int("case_id").notNull(), actorId: int("actor_id").notNull(),
  inputHash: char("input_hash", { length: 64 }).notNull(), failureCode: varchar("failure_code", { length: 64 }).notNull(), createdAt: bigint("created_at", { mode: "number" }).notNull(),
}, t => [index("idx_mb_ops_refund_failure_order").on(t.orderId,t.caseId)]);
/** Explicit empty-schema DDL only; never run at import, query, hook, or worker time. */
export const MIBAN_OPERATIONS_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_operation_tasks (
    task_key VARCHAR(160) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id INT NOT NULL, supplier_id INT NULL, case_id INT NULL,
    category VARCHAR(32) NOT NULL, audience VARCHAR(16) NOT NULL, title VARCHAR(128) NOT NULL, status VARCHAR(16) NOT NULL,
    version INT NOT NULL, assignee_id INT NULL, source_hash CHAR(64) NOT NULL, source_at BIGINT NOT NULL, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
    KEY idx_mb_ops_tasks_order (order_id,task_key), KEY idx_mb_ops_tasks_supplier (supplier_id,audience,status,updated_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_operation_outbox (
    event_key VARCHAR(160) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id INT NULL, event_type VARCHAR(32) NOT NULL,
    actor_id INT NOT NULL, input_hash CHAR(64) NOT NULL, payload_json JSON NOT NULL, status VARCHAR(16) NOT NULL,
    attempts INT NOT NULL DEFAULT 0, last_error VARCHAR(256) NULL, next_attempt_at BIGINT NOT NULL, created_at BIGINT NOT NULL, delivered_at BIGINT NULL,
    KEY idx_mb_ops_outbox_due (status,next_attempt_at,event_key), KEY idx_mb_ops_outbox_order (order_id,status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_operation_inbox (
    notification_id CHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, event_key VARCHAR(160) COLLATE utf8mb4_bin NOT NULL,
    order_id INT NULL, recipient_id INT NOT NULL, audience VARCHAR(16) NOT NULL, supplier_id INT NULL, created_at BIGINT NOT NULL, read_at BIGINT NULL,
    UNIQUE KEY uk_mb_ops_inbox_recipient (event_key,recipient_id,audience), KEY idx_mb_ops_inbox_user (recipient_id,audience,created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_operation_state (
    order_id INT NOT NULL PRIMARY KEY, source_hash CHAR(64) NOT NULL, revision INT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_operation_requests (
    request_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_operation_audits (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, task_key VARCHAR(160) COLLATE utf8mb4_bin NOT NULL, actor_id INT NOT NULL,
    request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, note VARCHAR(1000) NOT NULL, created_at BIGINT NOT NULL, KEY idx_mb_ops_audit_task (task_key,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_operation_rules (
    rule_key VARCHAR(16) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, version INT NOT NULL, shipping_hours INT NULL, aftersale_hours INT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_operation_cursor (
    cursor_key VARCHAR(16) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, last_order_id INT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_operation_refund_failures (
    failure_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id INT NOT NULL, case_id INT NOT NULL, actor_id INT NOT NULL,
    input_hash CHAR(64) NOT NULL, failure_code VARCHAR(64) NOT NULL, created_at BIGINT NOT NULL,
    KEY idx_mb_ops_refund_failure_order (order_id,case_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
