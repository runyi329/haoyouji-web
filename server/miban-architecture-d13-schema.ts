import { mysqlTable, varchar, char, int, json, bigint, tinyint, index, uniqueIndex } from "drizzle-orm/mysql-core";

export const mibanD13SupervisionCases = mysqlTable("miban_d13_supervision_cases", {
  id: char("id", { length: 36 }).primaryKey(), supplierId: int("supplier_id").notNull(),
  status: varchar("status", { length: 32 }).notNull(), version: int("version").notNull(),
  blockNewOrders: tinyint("block_new_orders").notNull().default(0), dataJson: json("data_json").notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(), updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
}, t => [index("idx_mb_d13_supplier").on(t.supplierId, t.updatedAtMs), index("idx_mb_d13_block").on(t.supplierId, t.blockNewOrders)]);
export const mibanD13SupervisionEvents = mysqlTable("miban_d13_supervision_events", {
  actorId: int("actor_id").notNull(), requestId: char("request_id", { length: 36 }).notNull(),
  caseId: char("case_id", { length: 36 }).notNull(), supplierId: int("supplier_id").notNull(),
  action: varchar("action", { length: 32 }).notNull(), inputHash: char("input_hash", { length: 64 }).notNull(),
  eventJson: json("event_json").notNull(), responseJson: json("response_json").notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
}, t => [uniqueIndex("uk_mb_d13_request").on(t.actorId, t.requestId), index("idx_mb_d13_case_event").on(t.caseId, t.createdAtMs)]);

/** No initializer at import time. No ALTER of supplier/profile/order/finance tables. */
export const MIBAN_D13_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d13_supervision_cases (id CHAR(36) NOT NULL PRIMARY KEY, supplier_id INT NOT NULL, status VARCHAR(32) NOT NULL, version INT NOT NULL, block_new_orders TINYINT NOT NULL DEFAULT 0, data_json JSON NOT NULL, created_at_ms BIGINT NOT NULL, updated_at_ms BIGINT NOT NULL, KEY idx_mb_d13_supplier(supplier_id,updated_at_ms), KEY idx_mb_d13_block(supplier_id,block_new_orders)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_d13_supervision_events (actor_id INT NOT NULL, request_id CHAR(36) NOT NULL, case_id CHAR(36) NOT NULL, supplier_id INT NOT NULL, action VARCHAR(32) NOT NULL, input_hash CHAR(64) NOT NULL, event_json JSON NOT NULL, response_json JSON NOT NULL, created_at_ms BIGINT NOT NULL, UNIQUE KEY uk_mb_d13_request(actor_id,request_id), KEY idx_mb_d13_case_event(case_id,created_at_ms)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
