import { mysqlTable, bigint, varchar, char, int, json, primaryKey, index } from "drizzle-orm/mysql-core";
const big = (name: string) => bigint(name, { mode: "bigint", unsigned: true });
/** Projections contain evidence only; miban_limited_sku_state remains the sole quantity source. */
export const MIBAN_D18_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d18_responsibility (supplier_id BIGINT UNSIGNED NOT NULL,owner_id BIGINT UNSIGNED NULL,review_hours INT NOT NULL,version BIGINT UNSIGNED NOT NULL,last_reviewed_at_ms BIGINT UNSIGNED NULL,updated_at_ms BIGINT UNSIGNED NOT NULL,PRIMARY KEY(supplier_id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_d18_watch (supplier_id BIGINT UNSIGNED NOT NULL,product_key VARCHAR(80) NOT NULL,sku_id VARCHAR(80) NOT NULL,source_hash CHAR(64) NOT NULL,state VARCHAR(20) NOT NULL,state_since_ms BIGINT UNSIGNED NOT NULL,observed_at_ms BIGINT UNSIGNED NOT NULL,evidence_json JSON NOT NULL,PRIMARY KEY(supplier_id,product_key,sku_id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_d18_events (event_key CHAR(64) NOT NULL,supplier_id BIGINT UNSIGNED NOT NULL,product_key VARCHAR(80) NOT NULL,sku_id VARCHAR(80) NOT NULL,source_hash CHAR(64) NOT NULL,kind VARCHAR(20) NOT NULL,status VARCHAR(20) NOT NULL,version BIGINT UNSIGNED NOT NULL,assignee_id BIGINT UNSIGNED NULL,last_viewed_at_ms BIGINT UNSIGNED NULL,last_handled_at_ms BIGINT UNSIGNED NULL,created_at_ms BIGINT UNSIGNED NOT NULL,updated_at_ms BIGINT UNSIGNED NOT NULL,evidence_json JSON NOT NULL,PRIMARY KEY(event_key),KEY d18_supplier_sku(supplier_id,product_key,sku_id,status)) ENGINE=InnoDB`,
] as const;
export const mibanD18Responsibility = mysqlTable("miban_d18_responsibility", {
  supplierId: big("supplier_id").notNull().primaryKey(), ownerId: big("owner_id"), reviewHours: int("review_hours").notNull(), version: big("version").notNull(), lastReviewedAtMs: big("last_reviewed_at_ms"), updatedAtMs: big("updated_at_ms").notNull(),
});
export const mibanD18Watch = mysqlTable("miban_d18_watch", {
  supplierId: big("supplier_id").notNull(), productKey: varchar("product_key", { length: 80 }).notNull(), skuId: varchar("sku_id", { length: 80 }).notNull(), sourceHash: char("source_hash", { length: 64 }).notNull(), state: varchar("state", { length: 20 }).notNull(), stateSinceMs: big("state_since_ms").notNull(), observedAtMs: big("observed_at_ms").notNull(), evidenceJson: json("evidence_json").notNull(),
}, t => [primaryKey({ columns: [t.supplierId, t.productKey, t.skuId] })]);
export const mibanD18Events = mysqlTable("miban_d18_events", {
  eventKey: char("event_key", { length: 64 }).notNull().primaryKey(), supplierId: big("supplier_id").notNull(), productKey: varchar("product_key", { length: 80 }).notNull(), skuId: varchar("sku_id", { length: 80 }).notNull(), sourceHash: char("source_hash", { length: 64 }).notNull(), kind: varchar("kind", { length: 20 }).notNull(), status: varchar("status", { length: 20 }).notNull(), version: big("version").notNull(), assigneeId: big("assignee_id"), lastViewedAtMs: big("last_viewed_at_ms"), lastHandledAtMs: big("last_handled_at_ms"), createdAtMs: big("created_at_ms").notNull(), updatedAtMs: big("updated_at_ms").notNull(), evidenceJson: json("evidence_json").notNull(),
}, t => [index("d18_supplier_sku").on(t.supplierId, t.productKey, t.skuId, t.status)]);
