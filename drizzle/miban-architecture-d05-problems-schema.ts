import { bigint, char, index, int, json, mysqlTable, primaryKey, text, varchar } from "drizzle-orm/mysql-core";

export const mibanD05Problems = mysqlTable("miban_d05_problems", {
  id: char("id", { length: 36 }).primaryKey(), buyerId: int("buyer_id").notNull(), scope: varchar("scope", { length: 16 }).notNull(),
  orderId: varchar("order_id", { length: 20 }), orderNo: varchar("order_no", { length: 100 }), subject: varchar("subject", { length: 200 }),
  description: text("description").notNull(), route: varchar("route", { length: 16 }).notNull().default("platform"),
  status: varchar("status", { length: 16 }).notNull().default("open"), version: int("version").notNull().default(1),
  intakeVersion: varchar("intake_version", { length: 100 }).notNull(), reply: text("reply"), policyReference: varchar("policy_reference", { length: 200 }), timelinessReason: text("timeliness_reason"),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(), updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
}, t => [index("idx_mb_d05_buyer").on(t.buyerId, t.id), index("idx_mb_d05_platform").on(t.status, t.id), index("idx_mb_d05_order").on(t.orderId)]);
export const mibanD05ProblemEvents = mysqlTable("miban_d05_problem_events", {
  actorId: int("actor_id").notNull(), requestId: char("request_id", { length: 36 }).notNull(), problemId: char("problem_id", { length: 36 }).notNull(),
  action: varchar("action", { length: 16 }).notNull(), inputHash: char("input_hash", { length: 64 }).notNull(), beforeJson: json("before_json"), afterJson: json("after_json").notNull(), responseJson: json("response_json").notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
}, t => [primaryKey({ columns: [t.actorId, t.requestId] }), index("idx_mb_d05_problem_event").on(t.problemId, t.createdAtMs)]);
export const MIBAN_D05_PROBLEMS_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d05_problems (id CHAR(36) NOT NULL PRIMARY KEY, buyer_id INT NOT NULL, scope VARCHAR(16) NOT NULL, order_id VARCHAR(20) NULL, order_no VARCHAR(100) NULL, subject VARCHAR(200) NULL, description TEXT NOT NULL, route VARCHAR(16) NOT NULL DEFAULT 'platform', status VARCHAR(16) NOT NULL DEFAULT 'open', version INT NOT NULL DEFAULT 1, intake_version VARCHAR(100) NOT NULL, reply TEXT NULL, policy_reference VARCHAR(200) NULL, timeliness_reason TEXT NULL, created_at_ms BIGINT NOT NULL, updated_at_ms BIGINT NOT NULL, KEY idx_mb_d05_buyer(buyer_id,id), KEY idx_mb_d05_platform(status,id), KEY idx_mb_d05_order(order_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_d05_problem_events (actor_id INT NOT NULL, request_id CHAR(36) NOT NULL, problem_id CHAR(36) NOT NULL, action VARCHAR(16) NOT NULL, input_hash CHAR(64) NOT NULL, before_json JSON NULL, after_json JSON NOT NULL, response_json JSON NOT NULL, created_at_ms BIGINT NOT NULL, PRIMARY KEY(actor_id,request_id), KEY idx_mb_d05_problem_event(problem_id,created_at_ms)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
