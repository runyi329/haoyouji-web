import { mysqlTable, varchar, bigint, json, primaryKey } from "drizzle-orm/mysql-core";
export const MIBAN_D16_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d16_stock_readiness (storefront VARCHAR(40) NOT NULL, supplier_id BIGINT UNSIGNED NOT NULL, product_key VARCHAR(80) NOT NULL, sku_id VARCHAR(80) NOT NULL, version BIGINT UNSIGNED NOT NULL DEFAULT 0, count_json JSON NULL, permit_json JSON NULL, PRIMARY KEY (storefront,supplier_id,product_key,sku_id)) ENGINE=InnoDB`,
] as const;
export const mibanD16StockReadiness = mysqlTable("miban_d16_stock_readiness", {
  storefront: varchar("storefront", { length: 40 }).notNull(), supplierId: bigint("supplier_id", { mode: "bigint", unsigned: true }).notNull(), productKey: varchar("product_key", { length: 80 }).notNull(), skuId: varchar("sku_id", { length: 80 }).notNull(), version: bigint("version", { mode: "bigint", unsigned: true }).notNull().default(BigInt(0)), countJson: json("count_json"), permitJson: json("permit_json"),
}, t => [primaryKey({ columns: [t.storefront, t.supplierId, t.productKey, t.skuId] })]);
