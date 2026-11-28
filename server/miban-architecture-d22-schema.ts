import { bigint, char, int, json, mysqlTable, varchar, index } from "drizzle-orm/mysql-core";
import type { D22Observation, D22Case } from "../shared/miban-architecture-d22";
export const mibanD22Observations = mysqlTable("miban_d22_observations", {
  id: char("id", { length: 36 }).primaryKey(), accountId: varchar("account_id", { length: 20 }).notNull(), actorId: int("actor_id").notNull(), inputHash: char("input_hash", { length: 64 }).notNull(), sourceDigest: char("source_digest", { length: 64 }).notNull(), observationJson: json("observation_json").$type<D22Observation>().notNull(), observedAtMs: bigint("observed_at_ms", { mode: "number" }).notNull(),
}, t => [index("idx_d22_observation_account").on(t.accountId, t.observedAtMs)]);
export const mibanD22Cases = mysqlTable("miban_d22_cases", {
  id: char("id", { length: 36 }).primaryKey(), accountId: varchar("account_id", { length: 20 }).notNull(), caseJson: json("case_json").$type<D22Case>().notNull(), version: int("version").notNull(), updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
}, t => [index("idx_d22_case_account").on(t.accountId, t.updatedAtMs)]);
export const mibanD22Events = mysqlTable("miban_d22_events", {
  requestId: char("request_id", { length: 36 }).primaryKey(), accountId: varchar("account_id", { length: 20 }).notNull(), actorId: int("actor_id").notNull(), action: varchar("action", { length: 20 }).notNull(), inputHash: char("input_hash", { length: 64 }).notNull(), caseId: char("case_id", { length: 36 }).notNull(), beforeJson: json("before_json"), responseJson: json("response_json").$type<D22Case>().notNull(), createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
}, t => [index("idx_d22_event_account").on(t.accountId, t.createdAtMs)]);
/** Explicit authorized deployment only. Never imported/run as lazy DDL by reads or writes. */
export const MIBAN_D22_DDL = [
  "CREATE TABLE IF NOT EXISTS miban_d22_observations (id CHAR(36) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, account_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, actor_id INT NOT NULL, input_hash CHAR(64) NOT NULL, source_digest CHAR(64) NOT NULL, observation_json JSON NOT NULL, observed_at_ms BIGINT NOT NULL, KEY idx_d22_observation_account(account_id,observed_at_ms)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  "CREATE TABLE IF NOT EXISTS miban_d22_cases (id CHAR(36) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, account_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, case_json JSON NOT NULL, version INT NOT NULL, updated_at_ms BIGINT NOT NULL, KEY idx_d22_case_account(account_id,updated_at_ms)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  "CREATE TABLE IF NOT EXISTS miban_d22_events (request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, account_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, actor_id INT NOT NULL, action VARCHAR(20) NOT NULL, input_hash CHAR(64) NOT NULL, case_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, before_json JSON NULL, response_json JSON NOT NULL, created_at_ms BIGINT NOT NULL, KEY idx_d22_event_account(account_id,created_at_ms)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
] as const;
