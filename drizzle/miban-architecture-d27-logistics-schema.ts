import { bigint, char, index, json, mysqlTable, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
export const mibanD27LogisticsEvidenceEvents = mysqlTable("miban_d27_logistics_evidence_events", {
  requestId: varchar("request_id", { length: 36 }).primaryKey(),
  subjectId: varchar("subject_id", { length: 36 }).notNull(),
  scopeKey: char("scope_key", { length: 64 }).notNull(),
  action: varchar("action", { length: 16 }).notNull(),
  actorId: varchar("actor_id", { length: 20 }).notNull(),
  inputHash: char("input_hash", { length: 64 }).notNull(),
  inputJson: json("input_json").notNull(), responseJson: json("response_json").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
}, t => [uniqueIndex("uk_d27_subject_action").on(t.subjectId, t.action), index("idx_d27_scope").on(t.scopeKey, t.createdAt)]);
export const D27_LOGISTICS_EVIDENCE_DDL = `CREATE TABLE IF NOT EXISTS miban_d27_logistics_evidence_events (
 request_id VARCHAR(36) COLLATE utf8mb4_bin PRIMARY KEY, subject_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,
 scope_key CHAR(64) COLLATE utf8mb4_bin NOT NULL, action VARCHAR(16) NOT NULL, actor_id VARCHAR(20) NOT NULL,
 input_hash CHAR(64) NOT NULL, input_json JSON NOT NULL, response_json JSON NOT NULL, created_at BIGINT NOT NULL,
 UNIQUE KEY uk_d27_subject_action(subject_id,action), KEY idx_d27_scope(scope_key,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
