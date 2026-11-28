import { int, bigint, json, mysqlTable, varchar, uniqueIndex, index } from "drizzle-orm/mysql-core";
import type { SettlementDetailDTO, SettlementRule } from "../shared/miban-settlement";
export const mibanSettlementRules = mysqlTable("miban_settlement_rules", {
  supplierId: int("supplier_id").notNull(), version: int("version").notNull(), ruleJson: json("rule_json").$type<SettlementRule>().notNull(),
  savedAt: bigint("saved_at", { mode: "number" }).notNull(), orderCutoff: int("order_cutoff").notNull(), actorId: int("actor_id").notNull(),
}, t => [uniqueIndex("uk_mb_settlement_rule").on(t.supplierId, t.version)]);
export const mibanSettlementLedgers = mysqlTable("miban_settlement_ledgers", {
  id: int("id").autoincrement().primaryKey(), orderId: int("order_id").notNull(), supplierId: int("supplier_id"),
  version: int("version").notNull(), snapshotJson: json("snapshot_json").notNull(), stateJson: json("state_json").$type<SettlementDetailDTO>().notNull(),
  externalPaymentJson: json("external_payment_json"), reviewFlagJson: json("review_flag_json"),
  createdAt: bigint("created_at", { mode: "number" }).notNull(), updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
}, t => [uniqueIndex("uk_mb_settlement_order").on(t.orderId), index("idx_mb_settlement_supplier").on(t.supplierId, t.id)]);
export const mibanSettlementEvents = mysqlTable("miban_settlement_events", {
  id: int("id").autoincrement().primaryKey(), eventKey: varchar("event_key", { length: 200 }).notNull(),
  ledgerId: int("ledger_id"), supplierId: int("supplier_id"), actorId: int("actor_id").notNull(), action: varchar("action", { length: 40 }).notNull(),
  inputHash: varchar("input_hash", { length: 64 }).notNull(), beforeJson: json("before_json"), afterJson: json("after_json").notNull(),
  responseJson: json("response_json").notNull(), evidenceReference: varchar("evidence_reference", { length: 160 }), note: varchar("note", { length: 500 }),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
}, t => [uniqueIndex("uk_mb_settlement_event").on(t.eventKey), index("idx_mb_settlement_audit").on(t.ledgerId, t.id)]);
/** Explicit empty-table preparation only; hooks/queries NEVER run DDL. */
export const MIBAN_SETTLEMENT_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_settlement_rules (
    supplier_id INT NOT NULL, version INT NOT NULL, rule_json JSON NOT NULL,
    saved_at BIGINT NOT NULL, order_cutoff INT NOT NULL, actor_id INT NOT NULL,
    PRIMARY KEY (supplier_id,version)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_settlement_ledgers (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, order_id INT NOT NULL, supplier_id INT NULL,
    version INT NOT NULL, snapshot_json JSON NOT NULL, state_json JSON NOT NULL,
    external_payment_json JSON NULL, review_flag_json JSON NULL, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
    UNIQUE KEY uk_mb_settlement_order (order_id), KEY idx_mb_settlement_supplier (supplier_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_settlement_events (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, event_key VARCHAR(200) COLLATE utf8mb4_bin NOT NULL,
    ledger_id INT NULL, supplier_id INT NULL, actor_id INT NOT NULL, action VARCHAR(40) NOT NULL,
    input_hash CHAR(64) NOT NULL, before_json JSON NULL, after_json JSON NOT NULL, response_json JSON NOT NULL,
    evidence_reference VARCHAR(160) NULL, note VARCHAR(500) NULL, created_at BIGINT NOT NULL,
    UNIQUE KEY uk_mb_settlement_event (event_key), KEY idx_mb_settlement_audit (ledger_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
