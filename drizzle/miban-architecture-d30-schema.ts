import { mysqlTable, varchar, int, bigint, json, uniqueIndex, index } from "drizzle-orm/mysql-core";
import type { D30State } from "../shared/miban-architecture-d30";
export const mibanD30DispatchNegotiations = mysqlTable("miban_d30_dispatch_negotiations", {
  orderId: varchar("order_id", { length: 20 }).primaryKey(), version: int("version").notNull(),
  dataJson: json("data_json").$type<D30State>().notNull(), updatedAtMs: bigint("updated_at_ms", { mode: "number", unsigned: true }).notNull(),
});
export const mibanD30DispatchEvents = mysqlTable("miban_d30_dispatch_events", {
  id: varchar("id", { length: 36 }).primaryKey(), actorId: int("actor_id").notNull(), requestId: varchar("request_id", { length: 36 }).notNull(),
  orderId: varchar("order_id", { length: 20 }).notNull(), action: varchar("action", { length: 32 }).notNull(), inputHash: varchar("input_hash", { length: 64 }).notNull(),
  inputJson: json("input_json").notNull(), beforeJson: json("before_json").notNull(), afterJson: json("after_json").notNull(), responseJson: json("response_json").$type<D30State>().notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number", unsigned: true }).notNull(),
}, t => [index("idx_d30_order_events").on(t.orderId, t.createdAtMs), uniqueIndex("uq_d30_actor_request").on(t.actorId, t.requestId)]);
export const MIBAN_D30_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d30_dispatch_negotiations (order_id VARCHAR(20) COLLATE utf8mb4_bin PRIMARY KEY, version INT NOT NULL, data_json JSON NOT NULL, updated_at_ms BIGINT UNSIGNED NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_d30_dispatch_events (id CHAR(36) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, actor_id INT NOT NULL, request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, action VARCHAR(32) NOT NULL, input_hash CHAR(64) NOT NULL, input_json JSON NOT NULL, before_json JSON NOT NULL, after_json JSON NOT NULL, response_json JSON NOT NULL, created_at_ms BIGINT UNSIGNED NOT NULL, UNIQUE KEY uq_d30_actor_request(actor_id,request_id), KEY idx_d30_order_events(order_id,created_at_ms)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
