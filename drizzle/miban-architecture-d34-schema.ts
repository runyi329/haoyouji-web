import { bigint, char, index, int, json, mysqlTable, varchar } from "drizzle-orm/mysql-core";
const big = (n: string) => bigint(n, { mode: "bigint", unsigned: true });
export const mibanD34Lease = mysqlTable("miban_d34_lease", { leaseKey: varchar("lease_key", { length: 32 }).primaryKey(), token: char("token", { length: 36 }), leaseUntilMs: big("lease_until_ms"), runId: char("run_id", { length: 36 }) });
export const mibanD34Cycles = mysqlTable("miban_d34_cycles", { runId: char("run_id", { length: 36 }).primaryKey(), token: char("token", { length: 36 }).notNull(), status: varchar("status", { length: 16 }).notNull(), startedAtMs: big("started_at_ms").notNull(), endedAtMs: big("ended_at_ms"), durationMs: big("duration_ms"), errorCode: varchar("error_code", { length: 64 }), resultJson: json("result_json") }, t => [index("d34_cycle_started").on(t.startedAtMs)]);
export const mibanD34Duty = mysqlTable("miban_d34_duty", { dutyKey: varchar("duty_key", { length: 16 }).primaryKey(), version: big("version").notNull(), primaryId: big("primary_id").notNull(), backupId: big("backup_id").notNull(), assigneeId: big("assignee_id"), maxDelayMinutes: int("max_delay_minutes").notNull(), reviewMinutes: int("review_minutes").notNull(), lastReviewedAtMs: big("last_reviewed_at_ms") });
/** Only resource identity/evidence, never another outbox/inbox or stock quantity. */
export const mibanD34Resources = mysqlTable("miban_d34_resources", { eventKey: varchar("event_key", { length: 160 }).primaryKey(), resourceJson: json("resource_json").notNull() });
export const MIBAN_D34_DDL = [
  "CREATE TABLE IF NOT EXISTS miban_d34_lease (lease_key VARCHAR(32) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,token CHAR(36) NULL,lease_until_ms BIGINT UNSIGNED NULL,run_id CHAR(36) NULL) ENGINE=InnoDB",
  "CREATE TABLE IF NOT EXISTS miban_d34_cycles (run_id CHAR(36) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,token CHAR(36) NOT NULL,status VARCHAR(16) NOT NULL,started_at_ms BIGINT UNSIGNED NOT NULL,ended_at_ms BIGINT UNSIGNED NULL,duration_ms BIGINT UNSIGNED NULL,error_code VARCHAR(64) NULL,result_json JSON NULL,KEY d34_cycle_started(started_at_ms)) ENGINE=InnoDB",
  "CREATE TABLE IF NOT EXISTS miban_d34_duty (duty_key VARCHAR(16) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,version BIGINT UNSIGNED NOT NULL,primary_id BIGINT UNSIGNED NOT NULL,backup_id BIGINT UNSIGNED NOT NULL,assignee_id BIGINT UNSIGNED NULL,max_delay_minutes INT NOT NULL,review_minutes INT NOT NULL,last_reviewed_at_ms BIGINT UNSIGNED NULL) ENGINE=InnoDB",
  "CREATE TABLE IF NOT EXISTS miban_d34_resources (event_key VARCHAR(160) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,resource_json JSON NOT NULL) ENGINE=InnoDB",
] as const;
/** Explicit migration only; resource notifications have no invented order. Apply outside business tx,
 * inspect current definitions first; preserve existing indexes/rows and all legacy non-null guards. */
export const MIBAN_D34_EXISTING_TABLE_MIGRATION = [
  "ALTER TABLE miban_operation_outbox MODIFY order_id INT NULL",
  "ALTER TABLE miban_operation_inbox MODIFY order_id INT NULL",
] as const;
