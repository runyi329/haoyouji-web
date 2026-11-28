import { mysqlTable, char, varchar, bigint, int, primaryKey } from "drizzle-orm/mysql-core";

/** Explicit authorized deployment preflight only; never execute DDL in readers/transactions. */
export const MIBAN_D41_DDL = [
  `CREATE TABLE IF NOT EXISTS miban_d41_cart_sessions (session_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY, bound_user_id VARCHAR(32) NULL, expires_at_ms BIGINT UNSIGNED NOT NULL, created_at_ms BIGINT UNSIGNED NOT NULL) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS miban_d41_public_budgets (budget_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, window_start_ms BIGINT UNSIGNED NOT NULL, used_count INT UNSIGNED NOT NULL DEFAULT 0, PRIMARY KEY (budget_key,window_start_ms)) ENGINE=InnoDB`,
] as const;
export const mibanD41CartSessions = mysqlTable("miban_d41_cart_sessions", {
  sessionHash: char("session_hash", { length: 64 }).primaryKey(),
  boundUserId: varchar("bound_user_id", { length: 32 }),
  expiresAtMs: bigint("expires_at_ms", { mode: "number", unsigned: true }).notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number", unsigned: true }).notNull(),
});
export const mibanD41PublicBudgets = mysqlTable("miban_d41_public_budgets", {
  budgetKey: char("budget_key", { length: 64 }).notNull(),
  windowStartMs: bigint("window_start_ms", { mode: "number", unsigned: true }).notNull(),
  usedCount: int("used_count", { unsigned: true }).notNull().default(0),
}, t => [primaryKey({ columns: [t.budgetKey, t.windowStartMs] })]);
