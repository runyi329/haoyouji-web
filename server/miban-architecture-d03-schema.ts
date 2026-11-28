import { bigint, char, index, int, json, mysqlTable, primaryKey, varchar } from "drizzle-orm/mysql-core";

export const mibanD03PaymentRequests = mysqlTable("miban_d03_payment_requests", {
  requestId: varchar("request_id", { length: 36 }).primaryKey(),
  userId: int("user_id").notNull(),
  kind: varchar("kind", { length: 16 }).notNull(),
  inputHash: char("input_hash", { length: 64 }).notNull(),
  responseHash: char("response_hash", { length: 64 }),
  responseJson: json("response_json"),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
});
export const mibanD03PaymentOrders = mysqlTable("miban_d03_payment_orders", {
  requestId: varchar("request_id", { length: 36 }).notNull(),
  orderId: varchar("order_id", { length: 20 }).notNull().unique(),
  orderNo: varchar("order_no", { length: 32 }).notNull(),
}, t => [primaryKey({ columns: [t.requestId, t.orderId] })]);

// Mutation preflight only, after rollback and physical release; never in business/read transactions.
export const MIBAN_D03_PAYMENT_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d03_payment_requests (request_id VARCHAR(36) COLLATE utf8mb4_bin PRIMARY KEY,user_id INT NOT NULL,kind VARCHAR(16) NOT NULL,input_hash CHAR(64) NOT NULL,response_hash CHAR(64) NULL,response_json JSON NULL,created_at_ms BIGINT NOT NULL,KEY idx_mb_d03_owner(user_id,created_at_ms)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_d03_payment_orders (request_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL,order_no VARCHAR(32) NOT NULL,PRIMARY KEY(request_id,order_id),UNIQUE KEY uk_mb_d03_order(order_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;

/** Admission evidence is intentionally separate from the atomic debit receipt: a process crash leaves pending, never retryable. */
export const mibanD03PaymentAttempts = mysqlTable("miban_d03_payment_attempts", {
  requestId: varchar("request_id", { length: 36 }).primaryKey(), userId: int("user_id").notNull(),
  kind: varchar("kind", { length: 16 }).notNull(), inputHash: char("input_hash", { length: 64 }).notNull(),
  state: varchar("state", { length: 16 }).notNull(), updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
}, t => [index("idx_mb_d03_attempt_owner").on(t.userId, t.state, t.requestId)]);
export const MIBAN_D03_ATTEMPT_DDL = `CREATE TABLE IF NOT EXISTS miban_d03_payment_attempts (request_id VARCHAR(36) COLLATE utf8mb4_bin PRIMARY KEY,user_id INT NOT NULL,kind VARCHAR(16) NOT NULL,input_hash CHAR(64) NOT NULL,state VARCHAR(16) NOT NULL,updated_at_ms BIGINT NOT NULL,KEY idx_mb_d03_attempt_owner(user_id,state,request_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
