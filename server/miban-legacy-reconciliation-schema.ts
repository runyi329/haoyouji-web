import { bigint, int, json, mysqlTable, varchar, char, primaryKey, uniqueIndex, index } from "drizzle-orm/mysql-core";
import type { LegacyEvidenceDTO, LegacyDetailDTO } from "../shared/miban-legacy-reconciliation";
export const mibanLegacyReconciliationCases = mysqlTable("miban_legacy_reconciliation_cases", {
  orderId: varchar("order_id", { length: 20 }).primaryKey(), version: int("version").notNull(), updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});
export const mibanLegacyReconciliationEvidence = mysqlTable("miban_legacy_reconciliation_evidence", {
  id: char("id", { length: 36 }).primaryKey(), orderId: varchar("order_id", { length: 20 }).notNull(), evidenceJson: json("evidence_json").$type<LegacyEvidenceDTO>().notNull(),
}, t => [index("idx_mb_legacy_evidence_order").on(t.orderId)]);
export const mibanLegacyReconciliationAudits = mysqlTable("miban_legacy_reconciliation_audits", {
  requestId: char("request_id", { length: 36 }).primaryKey(), orderId: varchar("order_id", { length: 20 }).notNull(), actorId: int("actor_id").notNull(), action: varchar("action", { length: 32 }).notNull(), inputHash: char("input_hash", { length: 64 }).notNull(), beforeJson: json("before_json"), afterJson: json("after_json").notNull(), responseJson: json("response_json").$type<LegacyDetailDTO>().notNull(), createdAt: bigint("created_at", { mode: "number" }).notNull(),
}, t => [index("idx_mb_legacy_audit_order").on(t.orderId, t.createdAt)]);
export const mibanLegacyReconciliationClaims = mysqlTable("miban_legacy_reconciliation_claims", {
  sourceKind: varchar("source_kind", { length: 32 }).notNull(), sourceEntryId: varchar("source_entry_id", { length: 20 }).notNull(), assetCode: varchar("asset_code", { length: 16 }).notNull(), orderId: varchar("order_id", { length: 20 }).notNull(), evidenceId: char("evidence_id", { length: 36 }).notNull(), amount: varchar("amount", { length: 40 }).notNull(), sourceDigest: char("source_digest", { length: 64 }).notNull(),
}, t => [primaryKey({ columns: [t.sourceKind, t.sourceEntryId, t.assetCode, t.orderId] }), uniqueIndex("uk_mb_legacy_claim_evidence").on(t.evidenceId)]);
export const MIBAN_LEGACY_RECONCILIATION_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_legacy_reconciliation_cases (order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, version INT NOT NULL, updated_at BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_legacy_reconciliation_evidence (id CHAR(36) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, evidence_json JSON NOT NULL, KEY idx_mb_legacy_evidence_order(order_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_legacy_reconciliation_audits (request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, actor_id INT NOT NULL, action VARCHAR(32) NOT NULL, input_hash CHAR(64) NOT NULL, before_json JSON NULL, after_json JSON NOT NULL, response_json JSON NOT NULL, created_at BIGINT NOT NULL, KEY idx_mb_legacy_audit_order(order_id,created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_legacy_reconciliation_claims (source_kind VARCHAR(32) COLLATE utf8mb4_bin NOT NULL, source_entry_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, asset_code VARCHAR(16) COLLATE utf8mb4_bin NOT NULL, order_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, evidence_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, amount VARCHAR(40) NOT NULL, source_digest CHAR(64) NOT NULL, PRIMARY KEY(source_kind,source_entry_id,asset_code,order_id), UNIQUE KEY uk_mb_legacy_claim_evidence(evidence_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
