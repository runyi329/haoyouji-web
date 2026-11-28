import { mysqlTable, varchar, char, int, text, json, bigint, uniqueIndex, index } from "drizzle-orm/mysql-core";
/** Only append communication facts beside existing cases. No second case, wallet or stock ledger. */
export const mibanD32Communications = mysqlTable("miban_d32_communications", {
  id: char("id", { length: 36 }).primaryKey(), source: varchar("source", { length: 12 }).notNull(), caseId: varchar("case_id", { length: 36 }).notNull(),
  revision: int("revision").notNull(), caseVersion: int("case_version"), actorId: int("actor_id").notNull(), side: varchar("side", { length: 12 }).notNull(),
  requestId: char("request_id", { length: 36 }).notNull(), action: varchar("action", { length: 32 }).notNull(), text: text("text").notNull(),
  referencesJson: json("references_json").notNull(), inputJson: json("input_json").notNull(), inputHash: char("input_hash", { length: 64 }).notNull(),
  proposalId: char("proposal_id", { length: 36 }), responseJson: json("response_json").notNull(), createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
}, t => [uniqueIndex("uk_d32_actor_request").on(t.actorId, t.requestId), uniqueIndex("uk_d32_case_revision").on(t.source, t.caseId, t.revision), index("idx_d32_proposal").on(t.proposalId)]);
export const MIBAN_D32_COMMUNICATION_DDL = [`CREATE TABLE IF NOT EXISTS miban_d32_communications (
 id CHAR(36) NOT NULL PRIMARY KEY, source VARCHAR(12) NOT NULL, case_id VARCHAR(36) NOT NULL, revision INT NOT NULL,
 case_version INT NULL, actor_id INT NOT NULL, side VARCHAR(12) NOT NULL, request_id CHAR(36) NOT NULL, action VARCHAR(32) NOT NULL,
 text TEXT NOT NULL, references_json JSON NOT NULL, input_json JSON NOT NULL, input_hash CHAR(64) NOT NULL,
 proposal_id CHAR(36) NULL, response_json JSON NOT NULL, created_at_ms BIGINT NOT NULL,
 UNIQUE KEY uk_d32_actor_request(actor_id,request_id), UNIQUE KEY uk_d32_case_revision(source,case_id,revision), KEY idx_d32_proposal(proposal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`] as const;
