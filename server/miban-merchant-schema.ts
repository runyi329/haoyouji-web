import { bigint, int, json, mysqlTable, varchar } from "drizzle-orm/mysql-core";
import type { MibanMerchantProfile, MibanSellerDTO } from "../shared/miban-merchant";

export const mibanMerchantProfiles = mysqlTable("miban_merchant_profiles", {
  supplierId: int("supplier_id").primaryKey(), version: int("version").notNull(),
  profileJson: json("profile_json").$type<MibanMerchantProfile>().notNull(),
  reviewedBy: int("reviewed_by"), reviewedAt: bigint("reviewed_at", { mode: "number" }),
  updatedBy: int("updated_by").notNull(), updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});
export const mibanMerchantRequests = mysqlTable("miban_merchant_requests", {
  requestKey: varchar("request_key", { length: 80 }).primaryKey(),
  supplierId: int("supplier_id").notNull(), actorId: int("actor_id").notNull(),
  requestId: varchar("request_id", { length: 36 }).notNull(), inputHash: varchar("input_hash", { length: 64 }).notNull(),
  responseJson: json("response_json").notNull(), createdAt: bigint("created_at", { mode: "number" }).notNull(),
});
export const mibanMerchantAudits = mysqlTable("miban_merchant_audits", {
  id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
  supplierId: int("supplier_id").notNull(), actorId: int("actor_id").notNull(),
  requestId: varchar("request_id", { length: 36 }).notNull(), beforeVersion: int("before_version").notNull(), afterVersion: int("after_version").notNull(),
  beforeJson: json("before_json"), afterJson: json("after_json").notNull(), createdAt: bigint("created_at", { mode: "number" }).notNull(),
});
export const mibanOrderSellers = mysqlTable("miban_order_sellers", {
  orderId: int("order_id").primaryKey(), supplierId: int("supplier_id"),
  sellerJson: json("seller_json").$type<MibanSellerDTO>().notNull(), actorId: int("actor_id").notNull(), capturedAt: bigint("captured_at", { mode: "number" }).notNull(),
});
/** Only empty table DDL; never seeds/reassigns sellers and never runs at import/query time. */
export const MIBAN_MERCHANT_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_merchant_profiles (
    supplier_id INT NOT NULL PRIMARY KEY, version INT NOT NULL, profile_json JSON NOT NULL,
    reviewed_by INT NULL, reviewed_at BIGINT NULL, updated_by INT NOT NULL, updated_at BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_merchant_requests (
    request_key VARCHAR(80) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
    supplier_id INT NOT NULL, actor_id INT NOT NULL, request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL,
    input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL, created_at BIGINT NOT NULL,
    KEY idx_merchant_request_supplier (supplier_id,created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_merchant_audits (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, supplier_id INT NOT NULL, actor_id INT NOT NULL,
    request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, before_version INT NOT NULL, after_version INT NOT NULL,
    before_json JSON NULL, after_json JSON NOT NULL, created_at BIGINT NOT NULL,
    KEY idx_merchant_audit_supplier (supplier_id,id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_order_sellers (
    order_id INT NOT NULL PRIMARY KEY, supplier_id INT NULL, seller_json JSON NOT NULL,
    actor_id INT NOT NULL, captured_at BIGINT NOT NULL,
    KEY idx_order_seller_supplier (supplier_id,order_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
