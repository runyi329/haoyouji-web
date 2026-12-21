/**
 * ETH 时间认领（52 号账本）数据库 Schema 定义。
 * 表结构由 server/eth-claim.ts 的 ensureEthClaimInfrastructure() 以 CREATE TABLE IF NOT EXISTS 同步创建，
 * 此文件仅提供类型定义，不执行任何迁移。
 */
import { bigint, decimal, int, mysqlTable, text, varchar } from "drizzle-orm/mysql-core";

export const ethClaims = mysqlTable("eth_claims", {
  id: int("id").autoincrement().notNull(),
  userId: int("user_id").notNull(),
  ledgerId: int("ledger_id").notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
  updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
  p0: decimal("p0", { precision: 36, scale: 18 }).notNull(),
  qty: int("qty").notNull(),
  entryPct: decimal("entry_pct", { precision: 12, scale: 6 }).notNull(),
  entryBps: int("entry_bps").notNull(),
  tier: varchar("tier", { length: 16 }).notNull(),
  status: varchar("status", { length: 16 }).notNull(),
  totalPaid: decimal("total_paid", { precision: 36, scale: 18 }).notNull(),
  balance: decimal("balance", { precision: 36, scale: 18 }).notNull(),
  companyTime: decimal("company_time", { precision: 40, scale: 8 }).notNull(),
  clientTime: decimal("client_time", { precision: 40, scale: 8 }).notNull(),
  ctFrozen: int("ct_frozen").notNull(),
  lastSettleDate: varchar("last_settle_date", { length: 10 }).notNull(),
  fullPaidAtMs: bigint("full_paid_at_ms", { mode: "number" }),
  soldAtMs: bigint("sold_at_ms", { mode: "number" }),
  saleProceeds: decimal("sale_proceeds", { precision: 36, scale: 18 }),
  terminatedAtMs: bigint("terminated_at_ms", { mode: "number" }),
  terminatedPrice: decimal("terminated_price", { precision: 36, scale: 18 }),
  withdrawnTotal: decimal("withdrawn_total", { precision: 36, scale: 18 }).notNull(),
});

export const ethClaimLedgerEntries = mysqlTable("eth_claim_ledger_entries", {
  id: bigint("id", { mode: "number" }).autoincrement().notNull(),
  claimId: int("claim_id").notNull(),
  userId: int("user_id").notNull(),
  type: varchar("type", { length: 16 }).notNull(),
  amount: decimal("amount", { precision: 36, scale: 18 }).notNull(),
  price: decimal("price", { precision: 36, scale: 18 }),
  atMs: bigint("at_ms", { mode: "number" }).notNull(),
  balanceAfter: decimal("balance_after", { precision: 36, scale: 18 }).notNull(),
  walletBalanceAfter: decimal("wallet_balance_after", { precision: 36, scale: 18 }),
  note: varchar("note", { length: 255 }),
});

export const ethClaimDailySnapshots = mysqlTable("eth_claim_daily_snapshots", {
  id: bigint("id", { mode: "number" }).autoincrement().notNull(),
  claimId: int("claim_id").notNull(),
  date: varchar("date", { length: 10 }).notNull(),
  price: decimal("price", { precision: 36, scale: 18 }).notNull(),
  balance: decimal("balance", { precision: 36, scale: 18 }).notNull(),
  companyTime: decimal("company_time", { precision: 40, scale: 8 }).notNull(),
  clientTime: decimal("client_time", { precision: 40, scale: 8 }).notNull(),
  gap: decimal("gap", { precision: 40, scale: 8 }).notNull(),
  status: varchar("status", { length: 16 }).notNull(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
});

export const ethClaimConfig = mysqlTable("eth_claim_config", {
  id: int("id").primaryKey().notNull(),
  configJson: text("config_json").notNull(),
  updatedBy: int("updated_by"),
  updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
});

export const ethClaimSettlementRuns = mysqlTable("eth_claim_settlement_runs", {
  id: bigint("id", { mode: "number" }).autoincrement().notNull(),
  settleDate: varchar("settle_date", { length: 10 }).notNull(),
  status: varchar("status", { length: 16 }).notNull(),
  price: decimal("price", { precision: 36, scale: 18 }),
  changePct: decimal("change_pct", { precision: 16, scale: 6 }),
  sourcesJson: text("sources_json"),
  reason: varchar("reason", { length: 500 }),
  processed: int("processed").notNull(),
  failed: int("failed").notNull(),
  attempts: int("attempts").notNull(),
  lastAttemptMs: bigint("last_attempt_ms", { mode: "number" }).notNull(),
  finishedAtMs: bigint("finished_at_ms", { mode: "number" }),
});
