import { sql } from "drizzle-orm";
import { mysqlTable, varchar, int, json, datetime, bigint, primaryKey, index } from "drizzle-orm/mysql-core";
import type { ProductBasicsOverride, ProductBasicsAdminRecord } from "../shared/miban-product-basics";

export const mibanProductBasics = mysqlTable("miban_product_basics", {
  storefront: varchar("storefront", { length: 32 }).notNull(),
  productKey: varchar("product_key", { length: 80 }).notNull(),
  version: int("version").notNull(),
  overrideJson: json("override_json").$type<ProductBasicsOverride>().notNull(),
  operatorId: int("operator_id").notNull(),
  createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: datetime("updated_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, table => [primaryKey({ columns: [table.storefront, table.productKey] })]);

export const mibanProductBasicsRequests = mysqlTable("miban_product_basics_requests", {
  storefront: varchar("storefront", { length: 32 }).notNull(),
  operatorId: int("operator_id").notNull(), requestId: varchar("request_id", { length: 36 }).notNull(),
  productKey: varchar("product_key", { length: 80 }).notNull(), inputHash: varchar("input_hash", { length: 64 }).notNull(),
  responseJson: json("response_json").$type<ProductBasicsAdminRecord>().notNull(),
  createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, table => [primaryKey({ columns: [table.storefront, table.operatorId, table.requestId] })]);

export const mibanProductBasicsAudits = mysqlTable("miban_product_basics_audits", {
  id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
  storefront: varchar("storefront", { length: 32 }).notNull(), productKey: varchar("product_key", { length: 80 }).notNull(),
  operatorId: int("operator_id").notNull(), requestId: varchar("request_id", { length: 36 }).notNull(),
  beforeVersion: int("before_version").notNull(), afterVersion: int("after_version").notNull(),
  beforeJson: json("before_json").$type<unknown>().notNull(), afterJson: json("after_json").$type<unknown>().notNull(),
  createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, table => [index("idx_mb_basics_audit_product").on(table.storefront, table.productKey, table.id),
  index("idx_mb_basics_audit_operator").on(table.storefront, table.operatorId, table.id)]);
