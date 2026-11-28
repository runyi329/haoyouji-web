export const MIBAN_INVENTORY_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_inventory_permissions (supplier_id BIGINT UNSIGNED NOT NULL, storefront VARCHAR(40) NOT NULL, version BIGINT UNSIGNED NOT NULL DEFAULT 0, can_manage_inventory TINYINT NOT NULL DEFAULT 0, scope_mode VARCHAR(20) NOT NULL, product_keys_json JSON NOT NULL, operator_id BIGINT UNSIGNED NOT NULL, updated_at_ms BIGINT UNSIGNED NOT NULL, PRIMARY KEY (supplier_id,storefront)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_inventory_versions (product_key VARCHAR(80) NOT NULL, sku_id VARCHAR(80) NOT NULL, version BIGINT UNSIGNED NOT NULL DEFAULT 0, PRIMARY KEY (product_key,sku_id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_inventory_rules (supplier_id BIGINT UNSIGNED NOT NULL, product_key VARCHAR(80) NOT NULL, sku_id VARCHAR(80) NOT NULL, threshold_qty INT NULL, version BIGINT UNSIGNED NOT NULL DEFAULT 0, PRIMARY KEY (supplier_id,product_key,sku_id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_inventory_requests (storefront VARCHAR(40) NOT NULL, operator_id BIGINT UNSIGNED NOT NULL, request_id CHAR(36) NOT NULL, supplier_id BIGINT UNSIGNED NOT NULL, input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL, PRIMARY KEY (storefront,operator_id,request_id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_inventory_audits (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, supplier_id BIGINT UNSIGNED NOT NULL, product_key VARCHAR(80) NULL, sku_id VARCHAR(80) NULL, event_type VARCHAR(40) NOT NULL, operator_id BIGINT UNSIGNED NULL, request_id VARCHAR(100) NOT NULL, before_json JSON NOT NULL, after_json JSON NOT NULL, note VARCHAR(500) NOT NULL, observed_at_ms BIGINT UNSIGNED NOT NULL, PRIMARY KEY (id), KEY supplier_page (supplier_id,id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_inventory_aftersale_movements (case_id BIGINT UNSIGNED NOT NULL, execution_id CHAR(36) NOT NULL, order_id BIGINT UNSIGNED NOT NULL, supplier_id BIGINT UNSIGNED NOT NULL, product_key VARCHAR(80) NOT NULL, sku_id VARCHAR(80) NOT NULL, direction VARCHAR(40) NOT NULL, quantity INT NOT NULL, input_hash CHAR(64) NOT NULL, evidence_hash CHAR(64) NOT NULL, response_json JSON NOT NULL, PRIMARY KEY (execution_id,product_key,sku_id,direction), KEY order_sku (order_id,product_key,sku_id)) ENGINE=InnoDB`,
] as const;

import { mysqlTable, bigint, varchar, char, tinyint, int, json, primaryKey, index } from "drizzle-orm/mysql-core";
const big = (name: string) => bigint(name, { mode: "bigint", unsigned: true });
export const mibanInventoryPermissions = mysqlTable("miban_inventory_permissions", {
  supplierId: big("supplier_id").notNull(), storefront: varchar("storefront", { length: 40 }).notNull(), version: big("version").notNull().default(BigInt(0)), canManageInventory: tinyint("can_manage_inventory").notNull().default(0), scopeMode: varchar("scope_mode", { length: 20 }).notNull(), productKeysJson: json("product_keys_json").notNull(), operatorId: big("operator_id").notNull(), updatedAtMs: big("updated_at_ms").notNull(),
}, t => [primaryKey({ columns: [t.supplierId, t.storefront] })]);
export const mibanInventoryVersions = mysqlTable("miban_inventory_versions", {
  productKey: varchar("product_key", { length: 80 }).notNull(), skuId: varchar("sku_id", { length: 80 }).notNull(), version: big("version").notNull().default(BigInt(0)),
}, t => [primaryKey({ columns: [t.productKey, t.skuId] })]);
export const mibanInventoryRules = mysqlTable("miban_inventory_rules", {
  supplierId: big("supplier_id").notNull(), productKey: varchar("product_key", { length: 80 }).notNull(), skuId: varchar("sku_id", { length: 80 }).notNull(), thresholdQty: int("threshold_qty"), version: big("version").notNull().default(BigInt(0)),
}, t => [primaryKey({ columns: [t.supplierId, t.productKey, t.skuId] })]);
export const mibanInventoryRequests = mysqlTable("miban_inventory_requests", {
  storefront: varchar("storefront", { length: 40 }).notNull(), operatorId: big("operator_id").notNull(), requestId: char("request_id", { length: 36 }).notNull(), supplierId: big("supplier_id").notNull(), inputHash: char("input_hash", { length: 64 }).notNull(), responseJson: json("response_json").notNull(),
}, t => [primaryKey({ columns: [t.storefront, t.operatorId, t.requestId] })]);
export const mibanInventoryAudits = mysqlTable("miban_inventory_audits", {
  id: big("id").autoincrement().notNull().primaryKey(), supplierId: big("supplier_id").notNull(), productKey: varchar("product_key", { length: 80 }), skuId: varchar("sku_id", { length: 80 }), eventType: varchar("event_type", { length: 40 }).notNull(), operatorId: big("operator_id"), requestId: varchar("request_id", { length: 100 }).notNull(), beforeJson: json("before_json").notNull(), afterJson: json("after_json").notNull(), note: varchar("note", { length: 500 }).notNull(), observedAtMs: big("observed_at_ms").notNull(),
}, t => [index("supplier_page").on(t.supplierId, t.id)]);
export const mibanInventoryAftersaleMovements = mysqlTable("miban_inventory_aftersale_movements", {
  caseId: big("case_id").notNull(), executionId: char("execution_id", { length: 36 }).notNull(), orderId: big("order_id").notNull(), supplierId: big("supplier_id").notNull(), productKey: varchar("product_key", { length: 80 }).notNull(), skuId: varchar("sku_id", { length: 80 }).notNull(), direction: varchar("direction", { length: 40 }).notNull(), quantity: int("quantity").notNull(), inputHash: char("input_hash", { length: 64 }).notNull(), evidenceHash: char("evidence_hash", { length: 64 }).notNull(), responseJson: json("response_json").notNull(),
}, t => [primaryKey({ columns: [t.executionId, t.productKey, t.skuId, t.direction] }), index("order_sku").on(t.orderId, t.productKey, t.skuId)]);
