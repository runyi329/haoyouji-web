import { bigint, char, index, int, json, mysqlTable, varchar } from "drizzle-orm/mysql-core";
export const mibanD25Tasks = mysqlTable("miban_d25_tasks", {
  taskKey: varchar("task_key", { length: 100 }).primaryKey(),
  statementId: varchar("statement_id", { length: 36 }).notNull(),
  orderId: varchar("order_id", { length: 20 }).notNull(),
  kind: varchar("kind", { length: 24 }).notNull(), version: int("version").notNull(),
  dataJson: json("data_json").notNull(), updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
}, t => [index("idx_mb_d25_statement").on(t.statementId, t.orderId)]);
export const mibanD25Events = mysqlTable("miban_d25_events", {
  requestKey: varchar("request_key", { length: 100 }).primaryKey(),
  taskKey: varchar("task_key", { length: 100 }).notNull(),
  statementId: varchar("statement_id", { length: 36 }).notNull(),
  inputHash: char("input_hash", { length: 64 }).notNull(),
  eventJson: json("event_json").notNull(), responseJson: json("response_json").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
}, t => [index("idx_mb_d25_events").on(t.statementId, t.createdAt)]);
export const MIBAN_D25_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d25_tasks (task_key VARCHAR(100) COLLATE utf8mb4_bin PRIMARY KEY,statement_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL,kind VARCHAR(24) NOT NULL,version INT NOT NULL,data_json JSON NOT NULL,updated_at BIGINT NOT NULL,KEY idx_mb_d25_statement(statement_id,order_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_d25_events (request_key VARCHAR(100) COLLATE utf8mb4_bin PRIMARY KEY,task_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,statement_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,input_hash CHAR(64) NOT NULL,event_json JSON NOT NULL,response_json JSON NOT NULL,created_at BIGINT NOT NULL,KEY idx_mb_d25_events(statement_id,created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
