import { bigint, char, int, json, mysqlTable, primaryKey, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/** One current plan and immutable version/request audit; no duplicate seller or money source. */
export const mibanD10ExitPlans = mysqlTable("miban_d10_exit_plans", {
  supplierId: int("supplier_id").primaryKey(),
  version: int("version").notNull(),
  planJson: json("plan_json").notNull(),
  stoppedAtMs: bigint("stopped_at_ms", { mode: "number" }).notNull(),
  updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
});
export const mibanD10ExitEvents = mysqlTable("miban_d10_exit_events", {
  actorId: int("actor_id").notNull(),
  requestId: varchar("request_id", { length: 36 }).notNull(),
  supplierId: int("supplier_id").notNull(),
  version: int("version").notNull(),
  inputHash: char("input_hash", { length: 64 }).notNull(),
  beforeJson: json("before_json"),
  responseJson: json("response_json").notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
}, t => [primaryKey({ columns: [t.actorId, t.requestId] }), uniqueIndex("uk_miban_d10_version").on(t.supplierId, t.version)]);
export const MIBAN_D10_DDL = [
  "CREATE TABLE IF NOT EXISTS miban_d10_exit_plans (supplier_id INT PRIMARY KEY,version INT NOT NULL,plan_json JSON NOT NULL,stopped_at_ms BIGINT NOT NULL,updated_at_ms BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  "CREATE TABLE IF NOT EXISTS miban_d10_exit_events (actor_id INT NOT NULL,request_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,supplier_id INT NOT NULL,version INT NOT NULL,input_hash CHAR(64) NOT NULL,before_json JSON NULL,response_json JSON NOT NULL,created_at_ms BIGINT NOT NULL,PRIMARY KEY(actor_id,request_id),UNIQUE KEY uk_miban_d10_version(supplier_id,version)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
] as const;
