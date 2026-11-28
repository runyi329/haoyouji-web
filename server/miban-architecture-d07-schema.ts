import { mysqlTable, varchar, bigint, mysqlEnum, index } from "drizzle-orm/mysql-core";

// Global authentication sidecars; users remains the only role/password/identity source.
export const d07AuthVersions = mysqlTable("d07_auth_versions", {
  userId: varchar("user_id", { length: 64 }).primaryKey(),
  version: bigint("version", { mode: "bigint", unsigned: true }).notNull(),
  changedAtMs: bigint("changed_at_ms", { mode: "number", unsigned: true }).notNull(),
});
export const d07AuthDevices = mysqlTable("d07_auth_devices", {
  sessionId: varchar("session_id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 64 }).notNull(),
  version: bigint("version", { mode: "bigint", unsigned: true }).notNull(),
  mode: mysqlEnum("mode", ["native", "support_readonly"]).notNull(),
  targetUserId: varchar("target_user_id", { length: 64 }),
  parentSessionId: varchar("parent_session_id", { length: 36 }),
  issuedAtMs: bigint("issued_at_ms", { mode: "number", unsigned: true }).notNull(),
  expiresAtMs: bigint("expires_at_ms", { mode: "number", unsigned: true }).notNull(),
  revokedAtMs: bigint("revoked_at_ms", { mode: "number", unsigned: true }),
}, table => [index("d07_auth_devices_owner").on(table.userId, table.issuedAtMs)]);

export const D07_AUTH_DDL = [
  `CREATE TABLE IF NOT EXISTS d07_auth_versions (
    user_id VARCHAR(64) PRIMARY KEY, version BIGINT UNSIGNED NOT NULL,
    changed_at_ms BIGINT UNSIGNED NOT NULL
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS d07_auth_devices (
    session_id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(64) NOT NULL,
    version BIGINT UNSIGNED NOT NULL, mode ENUM('native','support_readonly') NOT NULL,
    target_user_id VARCHAR(64) NULL, parent_session_id VARCHAR(36) NULL,
    issued_at_ms BIGINT UNSIGNED NOT NULL, expires_at_ms BIGINT UNSIGNED NOT NULL,
    revoked_at_ms BIGINT UNSIGNED NULL, KEY d07_auth_devices_owner(user_id,issued_at_ms)
  ) ENGINE=InnoDB`,
] as const;
