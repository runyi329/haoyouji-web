import { bigint, int, json, mysqlTable, varchar, char, index } from "drizzle-orm/mysql-core";
import type { D24Proof } from "../shared/miban-architecture-d24";
export const mibanArchitectureD24Proofs = mysqlTable("miban_d24_external_proofs", {
  id: varchar("id", { length: 36 }).primaryKey(), supplierId: int("supplier_id").notNull(), statementId: varchar("statement_id", { length: 36 }).notNull(),
  version: int("version").notNull(), proofJson: json("proof_json").$type<D24Proof>().notNull(), createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
}, t => [index("idx_mb_d24_statement").on(t.supplierId, t.statementId)]);
export const mibanArchitectureD24Events = mysqlTable("miban_d24_external_events", {
  eventKey: varchar("event_key", { length: 160 }).primaryKey(), proofId: varchar("proof_id", { length: 36 }).notNull(), actorId: int("actor_id").notNull(), action: varchar("action", { length: 40 }).notNull(),
  inputHash: char("input_hash", { length: 64 }).notNull(), inputJson: json("input_json").notNull(), responseJson: json("response_json").$type<D24Proof>().notNull(), createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
});
export const MIBAN_D24_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d24_external_proofs (id VARCHAR(36) COLLATE utf8mb4_bin PRIMARY KEY,supplier_id INT NOT NULL,statement_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,version INT NOT NULL,proof_json JSON NOT NULL,created_at_ms BIGINT NOT NULL,KEY idx_mb_d24_statement(supplier_id,statement_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_d24_external_events (event_key VARCHAR(160) COLLATE utf8mb4_bin PRIMARY KEY,proof_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,actor_id INT NOT NULL,action VARCHAR(40) NOT NULL,input_hash CHAR(64) NOT NULL,input_json JSON NOT NULL,response_json JSON NOT NULL,created_at_ms BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
