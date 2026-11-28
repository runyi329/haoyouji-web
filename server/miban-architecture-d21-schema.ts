import { bigint, int, json, mysqlTable, varchar, uniqueIndex } from "drizzle-orm/mysql-core";

export const mibanD21Policies = mysqlTable("miban_d21_cancellation_policies", {
  version: int("version").primaryKey(),
  policyJson: json("policy_json").notNull(),
  approvedBy: int("approved_by").notNull(),
  requestId: varchar("request_id", { length: 36 }).notNull(),
  inputHash: varchar("input_hash", { length: 64 }).notNull(),
  responseJson: json("response_json").notNull(),
  recordedAtMs: bigint("recorded_at_ms", { mode: "number", unsigned: true }).notNull(),
}, table => [uniqueIndex("uk_mb_d21_policy_request").on(table.approvedBy, table.requestId)]);
export const mibanD21CasePolicies = mysqlTable("miban_d21_case_policy_snapshots", {
  caseId: int("case_id").primaryKey(),
  orderId: int("order_id").notNull(),
  userId: int("user_id").notNull(),
  policyJson: json("policy_json").notNull(),
  requestedAtMs: bigint("requested_at_ms", { mode: "number", unsigned: true }).notNull(),
});
/** Prepared after authorized preflight has closed, never in a business/read transaction. */
export const MIBAN_D21_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d21_cancellation_policies (
    version INT NOT NULL PRIMARY KEY, policy_json JSON NOT NULL, approved_by INT NOT NULL,
    request_id CHAR(36) NOT NULL, input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL,
    recorded_at_ms BIGINT UNSIGNED NOT NULL,
    UNIQUE KEY uk_mb_d21_policy_request (approved_by,request_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_d21_case_policy_snapshots (
    case_id INT NOT NULL PRIMARY KEY, order_id INT NOT NULL, user_id INT NOT NULL,
    policy_json JSON NOT NULL, requested_at_ms BIGINT UNSIGNED NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
