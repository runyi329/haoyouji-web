import { bigint, char, json, mysqlTable, primaryKey, varchar, index } from "drizzle-orm/mysql-core";
export const mibanD38Subscriptions = mysqlTable("miban_d38_subscriptions", {
  storefront: varchar("storefront", { length: 32 }).notNull(),
  userId: varchar("user_id", { length: 20 }).notNull(), supplierId: varchar("supplier_id", { length: 20 }).notNull(),
  subscribed: char("subscribed", { length: 1 }).notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(), updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
}, t => [primaryKey({ columns: [t.storefront, t.userId, t.supplierId] }), index("idx_mb_d38_subscriber").on(t.storefront,t.supplierId,t.subscribed,t.userId)]);
export const mibanD38Requests = mysqlTable("miban_d38_requests", {
  storefront: varchar("storefront", { length: 32 }).notNull(), operatorId: varchar("operator_id", { length: 20 }).notNull(),
  requestId: char("request_id", { length: 36 }).notNull(), kind: varchar("kind", { length: 16 }).notNull(),
  inputHash: char("input_hash", { length: 64 }).notNull(), responseJson: json("response_json").notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
}, t => [primaryKey({ columns: [t.storefront,t.operatorId,t.requestId] })]);
/** Authorized preflight must complete rollback/release first. No seed and no read-side DDL. */
export const MIBAN_D38_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d38_subscriptions (
    storefront VARCHAR(32) COLLATE utf8mb4_bin NOT NULL, user_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL,
    supplier_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL, subscribed CHAR(1) NOT NULL,
    created_at_ms BIGINT NOT NULL, updated_at_ms BIGINT NOT NULL,
    PRIMARY KEY (storefront,user_id,supplier_id), KEY idx_mb_d38_subscriber (storefront,supplier_id,subscribed,user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS miban_d38_requests (
    storefront VARCHAR(32) COLLATE utf8mb4_bin NOT NULL, operator_id VARCHAR(20) COLLATE utf8mb4_bin NOT NULL,
    request_id CHAR(36) COLLATE utf8mb4_bin NOT NULL, kind VARCHAR(16) NOT NULL,
    input_hash CHAR(64) NOT NULL, response_json JSON NOT NULL, created_at_ms BIGINT NOT NULL,
    PRIMARY KEY (storefront,operator_id,request_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
] as const;
