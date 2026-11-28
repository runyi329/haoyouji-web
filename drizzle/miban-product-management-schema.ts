import { sql } from "drizzle-orm";
import { mysqlTable, varchar, int, json, datetime, bigint, primaryKey, index, uniqueIndex } from "drizzle-orm/mysql-core";
import type { ProductListingResult } from "../server/miban-product-management";

export const mibanProductListingRequests = mysqlTable("miban_product_listing_requests", {
  storefront: varchar("storefront", { length: 32 }).notNull(),
  operatorId: int("operator_id").notNull(), requestId: varchar("request_id", { length: 36 }).notNull(),
  productKey: varchar("product_key", { length: 80 }).notNull(), skuId: varchar("sku_id", { length: 80 }).notNull(),
  inputHash: varchar("input_hash", { length: 64 }).notNull(),
  responseJson: json("response_json").$type<ProductListingResult>().notNull(),
  createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, table => [primaryKey({ columns: [table.storefront, table.operatorId, table.requestId] })]);

export const mibanProductListingAudits = mysqlTable("miban_product_listing_audits", {
  id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
  storefront: varchar("storefront", { length: 32 }).notNull(),
  productKey: varchar("product_key", { length: 80 }).notNull(), skuId: varchar("sku_id", { length: 80 }).notNull(),
  operatorId: int("operator_id").notNull(), requestId: varchar("request_id", { length: 36 }).notNull(),
  beforeJson: json("before_json").$type<{ isActive: boolean }>().notNull(),
  afterJson: json("after_json").$type<{ isActive: boolean }>().notNull(),
  createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, table => [uniqueIndex("uq_mb_listing_audit_request").on(table.storefront, table.operatorId, table.requestId),
  index("idx_mb_listing_audit_sku").on(table.storefront, table.productKey, table.skuId, table.id),
  index("idx_mb_listing_audit_operator").on(table.storefront, table.operatorId, table.id)]);
