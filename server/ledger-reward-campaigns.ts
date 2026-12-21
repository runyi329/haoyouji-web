import { TRPCError } from "@trpc/server";
import { getDbConnection } from "./db";
import {
  fundingAmountText,
  fundingUnits,
  fundingUnitsToText,
  getGlobalWalletAvailableUnits,
  withGlobalWalletTransaction,
} from "./wallet-funding-guard";

/**
 * 全局账本奖励活动。
 *
 * 设计约束：
 * - 只有超级管理员可以创建、暂停、继续、结束活动，避免普通管理员凭空发 U。
 * - 一个账本同一时刻只能有一个 active 活动；active_guard 唯一键在数据库层兜底。
 * - 奖励写入全局钱包的 af_manual_balances 正数流水，不直接改 users.balance。
 * - 同一活动同一账目只能发一次，ledger_reward_grants 唯一键兜底。
 * - 账目插入与奖励发放不是同一个事务；账目保存优先，奖励失败会记录错误并返回给前端，
 *   不会静默吞掉，也不会因为奖励失败而让记账失败。
 */

export type RewardKind = "fixed" | "percentage";
export type RecipientKind = "recorder" | "designated" | "random";
export type TriggerType = "income" | "all";
/** 指定成员收款时的分成配置：percent 为 1%~100% 的整数，所有分配合计必须等于 100%。 */
export interface CampaignShare {
  userId: number;
  percent: number;
  name?: string | null;
}
export interface CampaignShareInput {
  userId: number;
  percent: number;
}
export type CampaignStatus = "active" | "paused" | "ended";

export interface CampaignRow {
  id: number;
  ledgerId: number;
  name: string;
  rewardKind: RewardKind;
  recipientKind: RecipientKind;
  fixedAmountUsdt: number | null;
  percentage: number | null;
  noImagePercentage: number;
  designatedUserId: number | null;
  shares: CampaignShare[];
  triggerType: TriggerType;
  backfillReward: boolean;
  rewardVersion: number;
  status: CampaignStatus;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignRewardResult {
  campaignId: number;
  campaignName: string;
  recipientUserId: number;
  recipientName: string | null;
  rewardUsdt: number;
  rewardPercentage: number;
  /** 该收款人分到的比例（%），单人或非指定收款时为 100。 */
  sharePercent: number;
  hasImages: boolean;
  walletCreditUsdt: number;
  offsetUsdt: number;
  ledgerId: number;
  recordId: number;
}

export interface CampaignSummary {
  id: number;
  name: string;
  rewardKind: RewardKind;
  recipientKind: RecipientKind;
  fixedAmountUsdt: number | null;
  percentage: number | null;
  noImagePercentage: number;
  designatedUserId: number | null;
  shares: CampaignShare[];
  triggerType: TriggerType;
  backfillReward: boolean;
  rewardVersion: number;
  status: CampaignStatus;
  totalRewardedUsdt: number;
  totalClawedBackUsdt: number;
  outstandingDebtUsdt: number;
  netRewardedUsdt: number;
  grantCount: number;
  lastRewardAt: string | null;
}

export interface CampaignLedgerRow {
  ledgerId: number;
  ledgerName: string;
  ledgerType: string;
  ownerId: number;
  ownerName: string | null;
  ownerUsername: string | null;
  memberCount: number;
  recordCount: number;
  activeCampaign: CampaignSummary | null;
}

function rowsOf(result: any): any[] {
  const first = result?.[0];
  return Array.isArray(first) ? first : [];
}

function headerOf(result: any): any {
  return result?.[0] ?? null;
}

function toNumber(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function mapCampaign(row: any): CampaignRow {
  return {
    id: Number(row.id),
    ledgerId: Number(row.ledger_id),
    name: String(row.name || ""),
    rewardKind: row.reward_kind === "percentage" ? "percentage" : "fixed",
    recipientKind:
      row.recipient_kind === "designated" ? "designated" : row.recipient_kind === "random" ? "random" : "recorder",
    fixedAmountUsdt: toNullableNumber(row.fixed_amount_usdt),
    percentage: toNullableNumber(row.percentage),
    noImagePercentage: Math.max(0, Math.min(100, toNumber(row.no_image_percentage, 100))),
    designatedUserId: toNullableNumber(row.designated_user_id),
    shares: [],
    triggerType: row.trigger_type === "all" ? "all" : "income",
    backfillReward: Number(row.backfill_reward) === 1,
    rewardVersion: Math.max(1, Number(row.reward_version || 1)),
    status: row.status === "paused" ? "paused" : row.status === "ended" ? "ended" : "active",
    createdBy: Number(row.created_by),
    createdAt: String(row.created_at || ""),
    updatedAt: String(row.updated_at || ""),
  };
}

function mapSummary(row: any): CampaignSummary {
  const campaign = mapCampaign(row);
  return {
    id: campaign.id,
    name: campaign.name,
    rewardKind: campaign.rewardKind,
    recipientKind: campaign.recipientKind,
    fixedAmountUsdt: campaign.fixedAmountUsdt,
    percentage: campaign.percentage,
    noImagePercentage: campaign.noImagePercentage,
    designatedUserId: campaign.designatedUserId,
    shares: campaign.shares,
    triggerType: campaign.triggerType,
    backfillReward: campaign.backfillReward,
    rewardVersion: campaign.rewardVersion,
    status: campaign.status,
    totalRewardedUsdt: toNumber(row.total_rewarded_usdt, 0),
    totalClawedBackUsdt: toNumber(row.total_clawed_back_usdt, 0),
    outstandingDebtUsdt: toNumber(row.outstanding_debt_usdt, 0),
    netRewardedUsdt:
      toNumber(row.total_rewarded_usdt, 0) +
      toNumber(row.total_adjustment_in_usdt, 0) -
      toNumber(row.total_adjustment_out_usdt, 0),
    grantCount: Number(row.grant_count || 0),
    lastRewardAt: row.last_reward_at ? String(row.last_reward_at) : null,
  };
}

export function assertCampaignSuperAdmin(role: string | null | undefined): void {
  if (role !== "super_admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "仅超级管理员可以管理账本活动" });
  }
}

async function ensureColumn(conn: any, table: string, column: string, definition: string): Promise<void> {
  // SHOW COLUMNS 不支持预处理占位符；表名/列名全部来自本文件硬编码常量。
  const safeTable = table.replace(/[^a-zA-Z0-9_]/g, "");
  const safeColumn = column.replace(/'/g, "''");
  const result = await conn.execute(`SHOW COLUMNS FROM ${safeTable} LIKE '${safeColumn}'`);
  if (rowsOf(result).length === 0) {
    await conn.execute(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  }
}

export async function ensureLedgerRewardCampaignTables(): Promise<void> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ledger_reward_campaigns (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      ledger_id INT NOT NULL,
      name VARCHAR(80) NOT NULL,
      reward_kind ENUM('fixed','percentage') NOT NULL,
      recipient_kind ENUM('recorder','designated','random') NOT NULL,
      fixed_amount_usdt DECIMAL(36,18) NULL,
      percentage DECIMAL(9,6) NULL,
      no_image_percentage DECIMAL(9,6) NOT NULL DEFAULT 100,
      designated_user_id INT NULL,
      trigger_type ENUM('income','all') NOT NULL DEFAULT 'income',
      backfill_reward TINYINT(1) NOT NULL DEFAULT 0,
      reward_version INT NOT NULL DEFAULT 1,
      status ENUM('active','paused','ended') NOT NULL DEFAULT 'active',
      active_guard TINYINT NULL,
      created_by INT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_ledger_reward_campaign_active (ledger_id, active_guard),
      KEY idx_ledger_reward_campaign_status (status),
      KEY idx_ledger_reward_campaign_ledger_created (ledger_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ledger_reward_grants (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      campaign_id BIGINT UNSIGNED NOT NULL,
      ledger_id INT NOT NULL,
      record_id INT NOT NULL,
      source_user_id INT NOT NULL,
      recipient_user_id INT NOT NULL,
      reward_usdt DECIMAL(36,18) NOT NULL,
      adjusted_reward_usdt DECIMAL(36,18) NOT NULL DEFAULT 0,
      wallet_credit_usdt DECIMAL(36,18) NOT NULL DEFAULT 0,
      offset_usdt DECIMAL(36,18) NOT NULL DEFAULT 0,
      clawed_back_usdt DECIMAL(36,18) NOT NULL DEFAULT 0,
      record_amount_usdt DECIMAL(36,18) NOT NULL DEFAULT 0,
      reward_version INT NOT NULL DEFAULT 1,
      status ENUM('active','partial','reversed') NOT NULL DEFAULT 'active',
      reward_kind ENUM('fixed','percentage') NOT NULL,
      recipient_kind ENUM('recorder','designated','random') NOT NULL,
      note VARCHAR(255) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_ledger_reward_grant_campaign_record (campaign_id, record_id),
      KEY idx_ledger_reward_grant_campaign_created (campaign_id, created_at),
      KEY idx_ledger_reward_grant_recipient_created (recipient_user_id, created_at),
      KEY idx_ledger_reward_grant_ledger_created (ledger_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await ensureColumn(conn, "ledger_reward_campaigns", "backfill_reward", "backfill_reward TINYINT(1) NOT NULL DEFAULT 0 AFTER trigger_type");
  await ensureColumn(conn, "ledger_reward_campaigns", "reward_version", "reward_version INT NOT NULL DEFAULT 1 AFTER backfill_reward");
  await ensureColumn(conn, "ledger_reward_campaigns", "no_image_percentage", "no_image_percentage DECIMAL(9,6) NOT NULL DEFAULT 100 AFTER percentage");
  await ensureColumn(conn, "ledger_reward_grants", "adjusted_reward_usdt", "adjusted_reward_usdt DECIMAL(36,18) NOT NULL DEFAULT 0 AFTER reward_usdt");
  await ensureColumn(conn, "ledger_reward_grants", "wallet_credit_usdt", "wallet_credit_usdt DECIMAL(36,18) NOT NULL DEFAULT 0 AFTER adjusted_reward_usdt");
  await ensureColumn(conn, "ledger_reward_grants", "offset_usdt", "offset_usdt DECIMAL(36,18) NOT NULL DEFAULT 0 AFTER wallet_credit_usdt");
  await ensureColumn(conn, "ledger_reward_grants", "clawed_back_usdt", "clawed_back_usdt DECIMAL(36,18) NOT NULL DEFAULT 0 AFTER offset_usdt");
  await ensureColumn(conn, "ledger_reward_grants", "record_amount_usdt", "record_amount_usdt DECIMAL(36,18) NOT NULL DEFAULT 0 AFTER clawed_back_usdt");
  await ensureColumn(conn, "ledger_reward_grants", "reward_version", "reward_version INT NOT NULL DEFAULT 1 AFTER record_amount_usdt");
  await ensureColumn(conn, "ledger_reward_grants", "status", "status ENUM('active','partial','reversed') NOT NULL DEFAULT 'active' AFTER reward_version");

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ledger_reward_adjustments (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      campaign_id BIGINT UNSIGNED NOT NULL,
      grant_id BIGINT UNSIGNED NOT NULL,
      ledger_id INT NOT NULL,
      record_id INT NOT NULL,
      recipient_user_id INT NOT NULL,
      direction ENUM('in','out') NOT NULL,
      kind ENUM('clawback','offset','retro_increase','retro_decrease','restore') NOT NULL,
      amount_usdt DECIMAL(36,18) NOT NULL,
      wallet_amount_usdt DECIMAL(36,18) NOT NULL DEFAULT 0,
      outstanding_usdt DECIMAL(36,18) NOT NULL DEFAULT 0,
      related_adjustment_id BIGINT UNSIGNED NULL,
      note VARCHAR(255) NOT NULL,
      created_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_ledger_reward_adjustment_recipient (recipient_user_id, direction, outstanding_usdt),
      KEY idx_ledger_reward_adjustment_ledger_created (ledger_id, created_at),
      KEY idx_ledger_reward_adjustment_campaign_created (campaign_id, created_at),
      KEY idx_ledger_reward_adjustment_grant_created (grant_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ledger_reward_campaign_shares (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      campaign_id BIGINT UNSIGNED NOT NULL,
      user_id INT NOT NULL,
      percent DECIMAL(5,2) NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_ledger_reward_campaign_share (campaign_id, user_id),
      KEY idx_ledger_reward_campaign_share_campaign (campaign_id, sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // 指定成员可以多人分成：把“同一账目只能发一次”的唯一键扩展为包含收款人，
  // 旧数据每个收款人本来就只有一行，迁移不会冲突。
  const grantIndex = await conn.execute("SHOW INDEX FROM ledger_reward_grants");
  const legacyUk = rowsOf(grantIndex).filter((row: any) => row.Key_name === "uk_ledger_reward_grant_campaign_record");
  if (legacyUk.length > 0 && !legacyUk.some((row: any) => row.Column_name === "recipient_user_id")) {
    await conn.execute("ALTER TABLE ledger_reward_grants DROP INDEX uk_ledger_reward_grant_campaign_record");
  }
  const grantIndexAfter = await conn.execute("SHOW INDEX FROM ledger_reward_grants");
  if (!rowsOf(grantIndexAfter).some((row: any) => row.Key_name === "uk_ledger_reward_grant_campaign_record_recipient")) {
    await conn.execute(
      "ALTER TABLE ledger_reward_grants ADD UNIQUE KEY uk_ledger_reward_grant_campaign_record_recipient (campaign_id, record_id, recipient_user_id)",
    );
  }

  await conn.execute(`
    UPDATE ledger_reward_grants
    SET adjusted_reward_usdt = reward_usdt,
        wallet_credit_usdt = reward_usdt
    WHERE reward_usdt > 0
      AND adjusted_reward_usdt = 0
      AND offset_usdt = 0
      AND clawed_back_usdt = 0
      AND NOT EXISTS (
        SELECT 1 FROM ledger_reward_adjustments a
        WHERE a.grant_id = ledger_reward_grants.id
      )
  `);

  // 旧版本奖励没有记录账目金额；历史百分比调额需要用它重算，能从账目表回填就回填。
  const recordTable = await conn.execute("SHOW TABLES LIKE 'ledger_records'");
  if (rowsOf(recordTable).length > 0) {
    await conn.execute(`
      UPDATE ledger_reward_grants g
      INNER JOIN ledger_records r ON r.id = g.record_id
      SET g.record_amount_usdt = ABS(r.amount)
      WHERE g.record_amount_usdt = 0
        AND r.amount IS NOT NULL
    `);
  }
}

async function findLedger(conn: any, ledgerId: number) {
  const result = await conn.execute(
    `SELECT id, name, type, ownerId, isArchived FROM ledgers WHERE id = ? LIMIT 1`,
    [ledgerId],
  );
  return rowsOf(result)[0] || null;
}

async function isRealLedgerMember(conn: any, ledgerId: number, userId: number): Promise<boolean> {
  const result = await conn.execute(
    `SELECT id FROM ledger_members
     WHERE ledgerId = ? AND userId = ? AND member_type = 'real'
     LIMIT 1`,
    [ledgerId, userId],
  );
  return rowsOf(result).length > 0;
}

async function loadCampaignShares(conn: any, campaignId: number): Promise<CampaignShare[]> {
  const result = await conn.execute(
    `SELECT s.user_id, s.percent, u.name, u.username
     FROM ledger_reward_campaign_shares s
     LEFT JOIN users u ON u.id = s.user_id
     WHERE s.campaign_id = ?
     ORDER BY s.sort_order ASC, s.id ASC`,
    [campaignId],
  );
  return rowsOf(result).map((row: any) => ({
    userId: Number(row.user_id),
    percent: Number(row.percent),
    name: row.name ? String(row.name) : row.username ? String(row.username) : null,
  }));
}

async function attachShares<T extends { id: number; shares: CampaignShare[] }>(conn: any, rows: T[]): Promise<T[]> {
  if (rows.length === 0) return rows;
  for (const row of rows) {
    row.shares = await loadCampaignShares(conn, row.id);
  }
  return rows;
}

/** 校验并规范化指定成员分成；未传分成时按单人或原指定成员 100% 处理。 */
async function normalizeCampaignShares(
  conn: any,
  ledgerId: number,
  shares: CampaignShareInput[] | null | undefined,
  fallbackUserId: number | null,
): Promise<CampaignShare[]> {
  if (!shares || shares.length === 0) {
    const userId = Number(fallbackUserId || 0);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "请选择指定收款人" });
    }
    if (!(await isRealLedgerMember(conn, ledgerId, userId))) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "指定收款人必须是该账本的真实成员" });
    }
    return [{ userId, percent: 100 }];
  }
  if (shares.length > 50) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "一个活动最多设置50个分成成员" });
  }
  const seen = new Set<number>();
  let total = 0;
  const result: CampaignShareInput[] = [];
  for (const share of shares) {
    const userId = Number(share?.userId);
    const percent = Number(share?.percent);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "请选择有效的分成成员" });
    }
    if (seen.has(userId)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "同一成员不能重复设置分成比例" });
    }
    seen.add(userId);
    if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "分成比例必须是1%到100%的整数" });
    }
    if (!(await isRealLedgerMember(conn, ledgerId, userId))) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "指定收款人必须是该账本的真实成员" });
    }
    total += percent;
    result.push({ userId, percent });
  }
  if (total !== 100) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `分成比例合计必须等于100%（当前${total}%）` });
  }
  return result;
}

async function saveCampaignShares(conn: any, campaignId: number, shares: CampaignShare[]): Promise<void> {
  await conn.execute(`DELETE FROM ledger_reward_campaign_shares WHERE campaign_id = ?`, [campaignId]);
  let sort = 10;
  for (const share of shares) {
    await conn.execute(
      `INSERT INTO ledger_reward_campaign_shares (campaign_id, user_id, percent, sort_order) VALUES (?, ?, ?, ?)`,
      [campaignId, share.userId, Number(share.percent).toFixed(2), sort],
    );
    sort += 10;
  }
}

export async function createLedgerRewardCampaign(input: {
  ledgerId: number;
  name: string;
  rewardKind: RewardKind;
  recipientKind: RecipientKind;
  fixedAmountUsdt?: number | null;
  percentage?: number | null;
  noImagePercentage?: number | null;
  designatedUserId?: number | null;
  shares?: CampaignShareInput[] | null;
  triggerType?: TriggerType;
  backfillReward?: boolean;
  createdBy: number;
}): Promise<CampaignRow> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");

  const ledger = await findLedger(conn, input.ledgerId);
  if (!ledger) throw new TRPCError({ code: "NOT_FOUND", message: "账本不存在" });
  if (Number(ledger.isArchived) === 1) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "已归档的账本不能创建活动" });
  }

  const name = input.name.trim();
  if (!name) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写活动名称" });
  if (name.length > 80) throw new TRPCError({ code: "BAD_REQUEST", message: "活动名称不能超过80个字" });

  let fixedAmount: number | null = null;
  let percentage: number | null = null;
  if (input.rewardKind === "fixed") {
    fixedAmount = Number(input.fixedAmountUsdt);
    if (!Number.isFinite(fixedAmount) || fixedAmount <= 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "固定奖励必须大于0 U" });
    }
    if (fixedAmount > 1000000) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "单笔固定奖励不能超过1000000 U" });
    }
    fixedAmount = Number(fixedAmount.toFixed(8));
    if (fixedAmount <= 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "固定奖励至少为0.00000001 U" });
    }
  } else {
    percentage = Number(input.percentage);
    if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "奖励百分比必须在0到100之间" });
    }
    percentage = Number(percentage.toFixed(6));
    if (percentage <= 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "奖励百分比至少为0.000001%" });
    }
  }

  const noImagePercentage = Number(input.noImagePercentage ?? 100);
  if (!Number.isFinite(noImagePercentage) || noImagePercentage < 0 || noImagePercentage > 100) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "无图片奖励比例必须在0到100之间" });
  }

  let designatedUserId: number | null = null;
  let campaignShares: CampaignShare[] = [];
  if (input.recipientKind === "designated") {
    campaignShares = await normalizeCampaignShares(conn, input.ledgerId, input.shares, Number(input.designatedUserId) || null);
    designatedUserId = campaignShares[0].userId;
  }

  try {
    const result = await conn.execute(
      `INSERT INTO ledger_reward_campaigns
        (ledger_id, name, reward_kind, recipient_kind, fixed_amount_usdt, percentage, no_image_percentage,
         designated_user_id, trigger_type, backfill_reward, status, active_guard, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?)`,
      [
        input.ledgerId,
        name,
        input.rewardKind,
        input.recipientKind,
        fixedAmount,
        percentage,
        Number(noImagePercentage.toFixed(6)),
        designatedUserId,
        input.triggerType || "income",
        input.backfillReward ? 1 : 0,
        input.createdBy,
      ],
    );
    const insertId = Number(headerOf(result)?.insertId || 0);
    if (!insertId) throw new Error("活动创建失败：数据库未返回活动ID");
    if (campaignShares.length > 0) await saveCampaignShares(conn, insertId, campaignShares);
    const campaign = await getLedgerRewardCampaign(insertId);
    if (!campaign) throw new Error("活动创建后读取失败");
    return campaign;
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      throw new TRPCError({ code: "CONFLICT", message: "该账本已有进行中的活动，请先暂停或结束原活动" });
    }
    throw error;
  }
}

export async function getLedgerRewardCampaign(campaignId: number): Promise<CampaignRow | null> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const result = await conn.execute(
    `SELECT * FROM ledger_reward_campaigns WHERE id = ? LIMIT 1`,
    [campaignId],
  );
  const row = rowsOf(result)[0];
  if (!row) return null;
  const campaign = mapCampaign(row);
  campaign.shares = await loadCampaignShares(conn, campaign.id);
  return campaign;
}

export async function listLedgerRewardCampaigns(ledgerId: number): Promise<CampaignSummary[]> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const result = await conn.execute(
    `SELECT c.*,
            COALESCE(g.total_rewarded_usdt, 0) AS total_rewarded_usdt,
            COALESCE(g.grant_count, 0) AS grant_count,
            g.last_reward_at,
            COALESCE(a.total_clawed_back_usdt, 0) AS total_clawed_back_usdt,
            COALESCE(a.outstanding_debt_usdt, 0) AS outstanding_debt_usdt,
            COALESCE(a.total_adjustment_in_usdt, 0) AS total_adjustment_in_usdt,
            COALESCE(a.total_adjustment_out_usdt, 0) AS total_adjustment_out_usdt
     FROM ledger_reward_campaigns c
     LEFT JOIN (
       SELECT campaign_id, SUM(reward_usdt) AS total_rewarded_usdt,
              COUNT(*) AS grant_count, MAX(created_at) AS last_reward_at
       FROM ledger_reward_grants
       GROUP BY campaign_id
     ) g ON g.campaign_id = c.id
     LEFT JOIN (
       SELECT campaign_id,
              SUM(CASE WHEN kind IN ('clawback', 'retro_decrease') THEN amount_usdt ELSE 0 END) AS total_clawed_back_usdt,
              SUM(CASE WHEN direction = 'out' AND outstanding_usdt > 0 THEN outstanding_usdt ELSE 0 END) AS outstanding_debt_usdt,
              SUM(CASE WHEN direction = 'in' THEN amount_usdt ELSE 0 END) AS total_adjustment_in_usdt,
              SUM(CASE WHEN direction = 'out' AND kind <> 'offset' THEN amount_usdt ELSE 0 END) AS total_adjustment_out_usdt
       FROM ledger_reward_adjustments
       GROUP BY campaign_id
     ) a ON a.campaign_id = c.id
     WHERE c.ledger_id = ?
     ORDER BY FIELD(c.status, 'active', 'paused', 'ended'), c.created_at DESC`,
    [ledgerId],
  );
  return attachShares(conn, rowsOf(result).map(mapSummary));
}

export async function setLedgerRewardCampaignStatus(
  campaignId: number,
  status: CampaignStatus,
): Promise<CampaignRow> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const existing = await getLedgerRewardCampaign(campaignId);
  if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "活动不存在" });
  if (existing.status === "ended") {
    throw new TRPCError({ code: "BAD_REQUEST", message: "已结束的活动不能再修改" });
  }
  if (existing.status === status) return existing;

  try {
    await conn.execute(
      `UPDATE ledger_reward_campaigns
       SET status = ?, active_guard = ?, updated_at = NOW()
       WHERE id = ?`,
      [status, status === "active" ? 1 : null, campaignId],
    );
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      throw new TRPCError({ code: "CONFLICT", message: "该账本已有其他进行中的活动，请先暂停或结束原活动" });
    }
    throw error;
  }

  const updated = await getLedgerRewardCampaign(campaignId);
  if (!updated) throw new Error("活动状态更新后读取失败");
  return updated;
}

export async function listCampaignLedgers(query?: string): Promise<CampaignLedgerRow[]> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const keyword = (query || "").trim();
  const params: any[] = [];
  let where = "WHERE l.isArchived = 0";
  if (keyword) {
    where += " AND (l.name LIKE ? OR u.name LIKE ? OR u.username LIKE ? OR CAST(l.id AS CHAR) = ?)";
    const like = `%${keyword}%`;
    params.push(like, like, like, keyword);
  }

  const result = await conn.execute(
    `SELECT l.id AS ledger_id, l.name AS ledger_name, l.type AS ledger_type,
            l.ownerId AS owner_id, u.name AS owner_name, u.username AS owner_username,
            (SELECT COUNT(*) FROM ledger_members m
              WHERE m.ledgerId = l.id AND m.member_type = 'real') AS member_count,
            (SELECT COUNT(*) FROM ledger_records r
              WHERE r.ledgerId = l.id AND r.deleted_at IS NULL) AS record_count,
            c.id AS campaign_id, c.name AS campaign_name,
            c.reward_kind, c.recipient_kind, c.fixed_amount_usdt, c.percentage, c.no_image_percentage,
            c.designated_user_id, c.trigger_type, c.status,
            c.backfill_reward, c.reward_version,
            COALESCE(g.total_rewarded_usdt, 0) AS total_rewarded_usdt,
            COALESCE(g.grant_count, 0) AS grant_count,
            g.last_reward_at,
            COALESCE(a.total_clawed_back_usdt, 0) AS total_clawed_back_usdt,
            COALESCE(a.outstanding_debt_usdt, 0) AS outstanding_debt_usdt,
            COALESCE(a.total_adjustment_in_usdt, 0) AS total_adjustment_in_usdt,
            COALESCE(a.total_adjustment_out_usdt, 0) AS total_adjustment_out_usdt
     FROM ledgers l
     LEFT JOIN users u ON u.id = l.ownerId
     LEFT JOIN ledger_reward_campaigns c
       ON c.id = (
         SELECT c2.id
         FROM ledger_reward_campaigns c2
         WHERE c2.ledger_id = l.id AND c2.status IN ('active', 'paused')
         ORDER BY (c2.status = 'active') DESC, c2.created_at DESC
         LIMIT 1
       )
     LEFT JOIN (
       SELECT campaign_id, SUM(reward_usdt) AS total_rewarded_usdt,
              COUNT(*) AS grant_count, MAX(created_at) AS last_reward_at
       FROM ledger_reward_grants
       GROUP BY campaign_id
     ) g ON g.campaign_id = c.id
     LEFT JOIN (
       SELECT campaign_id,
              SUM(CASE WHEN kind IN ('clawback', 'retro_decrease') THEN amount_usdt ELSE 0 END) AS total_clawed_back_usdt,
              SUM(CASE WHEN direction = 'out' AND outstanding_usdt > 0 THEN outstanding_usdt ELSE 0 END) AS outstanding_debt_usdt,
              SUM(CASE WHEN direction = 'in' THEN amount_usdt ELSE 0 END) AS total_adjustment_in_usdt,
              SUM(CASE WHEN direction = 'out' AND kind <> 'offset' THEN amount_usdt ELSE 0 END) AS total_adjustment_out_usdt
       FROM ledger_reward_adjustments
       GROUP BY campaign_id
     ) a ON a.campaign_id = c.id
     ${where}
     ORDER BY (c.id IS NOT NULL) DESC, l.updatedAt DESC
     LIMIT 500`,
    params,
  );

  const ledgers: CampaignLedgerRow[] = rowsOf(result).map((row) => ({
    ledgerId: Number(row.ledger_id),
    ledgerName: String(row.ledger_name || ""),
    ledgerType: String(row.ledger_type || ""),
    ownerId: Number(row.owner_id),
    ownerName: row.owner_name ? String(row.owner_name) : null,
    ownerUsername: row.owner_username ? String(row.owner_username) : null,
    memberCount: Number(row.member_count || 0),
    recordCount: Number(row.record_count || 0),
    activeCampaign: row.campaign_id
      ? mapSummary({
          id: row.campaign_id,
          name: row.campaign_name,
          reward_kind: row.reward_kind,
          recipient_kind: row.recipient_kind,
          fixed_amount_usdt: row.fixed_amount_usdt,
          percentage: row.percentage,
          no_image_percentage: row.no_image_percentage,
          designated_user_id: row.designated_user_id,
          trigger_type: row.trigger_type,
          backfill_reward: row.backfill_reward,
          reward_version: row.reward_version,
          status: row.status,
          total_rewarded_usdt: row.total_rewarded_usdt,
          total_clawed_back_usdt: row.total_clawed_back_usdt,
          outstanding_debt_usdt: row.outstanding_debt_usdt,
          total_adjustment_in_usdt: row.total_adjustment_in_usdt,
          total_adjustment_out_usdt: row.total_adjustment_out_usdt,
          grant_count: row.grant_count,
          last_reward_at: row.last_reward_at,
        })
      : null,
  }));
  const withShares = ledgers.filter((ledger) => ledger.activeCampaign && ledger.activeCampaign.id);
  for (const ledger of withShares) {
    ledger.activeCampaign!.shares = await loadCampaignShares(conn, ledger.activeCampaign!.id);
  }
  return ledgers;
}

export async function getCampaignSummaryMap(ledgerIds: number[]): Promise<Map<number, CampaignSummary>> {
  const map = new Map<number, CampaignSummary>();
  const ids = [...new Set(ledgerIds.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  if (ids.length === 0) return map;
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const placeholders = ids.map(() => "?").join(",");
  const result = await conn.execute(
    `SELECT c.*,
            (SELECT COALESCE(SUM(g.reward_usdt), 0) FROM ledger_reward_grants g
              WHERE g.campaign_id = c.id) AS total_rewarded_usdt,
            (SELECT COUNT(*) FROM ledger_reward_grants g
              WHERE g.campaign_id = c.id) AS grant_count,
            (SELECT MAX(g.created_at) FROM ledger_reward_grants g
              WHERE g.campaign_id = c.id) AS last_reward_at,
            (SELECT COALESCE(SUM(a.amount_usdt), 0) FROM ledger_reward_adjustments a
              WHERE a.campaign_id = c.id AND a.kind IN ('clawback', 'retro_decrease')) AS total_clawed_back_usdt,
            (SELECT COALESCE(SUM(a.outstanding_usdt), 0) FROM ledger_reward_adjustments a
              WHERE a.campaign_id = c.id AND a.direction = 'out' AND a.outstanding_usdt > 0) AS outstanding_debt_usdt,
            (SELECT COALESCE(SUM(a.amount_usdt), 0) FROM ledger_reward_adjustments a
              WHERE a.campaign_id = c.id AND a.direction = 'in') AS total_adjustment_in_usdt,
            (SELECT COALESCE(SUM(a.amount_usdt), 0) FROM ledger_reward_adjustments a
              WHERE a.campaign_id = c.id AND a.direction = 'out' AND a.kind <> 'offset') AS total_adjustment_out_usdt
     FROM ledger_reward_campaigns c
     WHERE c.ledger_id IN (${placeholders}) AND c.status = 'active'`,
    ids,
  );
  const summaryRows = rowsOf(result);
  const summaries = await attachShares(conn, summaryRows.map(mapSummary));
  summaryRows.forEach((row: any, index: number) => {
    map.set(Number(row.ledger_id), summaries[index]);
  });
  return map;
}

export async function attachCampaignSummaries<T extends { id: number }>(
  ledgers: T[],
): Promise<Array<T & { campaign: CampaignSummary | null }>> {
  if (ledgers.length === 0) return [];
  const map = await getCampaignSummaryMap(ledgers.map((ledger) => Number(ledger.id)));
  return ledgers.map((ledger) => ({
    ...ledger,
    campaign: map.get(Number(ledger.id)) || null,
  }));
}

/**
 * 按整数单位（1e-8 U）拆分奖励：前 N-1 人向下取整，最后一人收尾数，
 * 保证各份合计与应发奖励完全一致，且不会多发。
 */
export function splitRewardUnits(totalUnits: number, percents: number[]): number[] {
  if (percents.length === 0) return [];
  if (percents.length === 1) return [totalUnits];
  const units: number[] = [];
  let allocated = 0;
  percents.forEach((percent, index) => {
    if (index === percents.length - 1) {
      units.push(totalUnits - allocated);
    } else {
      const part = Math.floor((totalUnits * percent) / 100);
      units.push(part);
      allocated += part;
    }
  });
  return units;
}

async function resolveRecipient(
  conn: any,
  campaign: CampaignRow,
  sourceUserId: number,
): Promise<{ userId: number; name: string | null } | null> {
  if (campaign.recipientKind === "recorder") {
    if (!(await isRealLedgerMember(conn, campaign.ledgerId, sourceUserId))) return null;
    const result = await conn.execute(`SELECT name FROM users WHERE id = ? LIMIT 1`, [sourceUserId]);
    return { userId: sourceUserId, name: rowsOf(result)[0]?.name || null };
  }

  if (campaign.recipientKind === "designated") {
    const userId = Number(campaign.designatedUserId || 0);
    if (!userId || !(await isRealLedgerMember(conn, campaign.ledgerId, userId))) return null;
    const result = await conn.execute(`SELECT name FROM users WHERE id = ? LIMIT 1`, [userId]);
    return { userId, name: rowsOf(result)[0]?.name || null };
  }

  const result = await conn.execute(
    `SELECT m.userId, u.name
     FROM ledger_members m
     LEFT JOIN users u ON u.id = m.userId
     WHERE m.ledgerId = ? AND m.member_type = 'real' AND m.userId > 0
     ORDER BY RAND()
     LIMIT 1`,
    [campaign.ledgerId],
  );
  const row = rowsOf(result)[0];
  if (!row) return null;
  return { userId: Number(row.userId), name: row.name || null };
}

function calculateReward(
  campaign: CampaignRow,
  recordAmount: number,
  hasImages: boolean,
): { amount: number; rewardPercentage: number } {
  const base =
    campaign.rewardKind === "fixed"
      ? Number(campaign.fixedAmountUsdt || 0)
      : (recordAmount * Number(campaign.percentage || 0)) / 100;
  const rewardPercentage = hasImages ? 100 : campaign.noImagePercentage;
  const raw = (base * rewardPercentage) / 100;
  if (!Number.isFinite(raw) || raw <= 0) return { amount: 0, rewardPercentage };
  // 钱包流水按 8 位小数保存；向下截断，避免活动预算被浮点四舍五入放大。
  return { amount: Math.floor(raw * 1e8) / 1e8, rewardPercentage };
}

function shanghaiDateKey(value: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

function recordDateKey(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return shanghaiDateKey(value);
  }
  const text = String(value).trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  return match ? match[1] : null;
}

/**
 * 奖励日期规则：
 * - 关闭补登记奖励时，只奖励登记日期为北京时间的今天。
 * - 开启补登记奖励时，允许历史日期，但未来日期永远不发。
 * - 未传日期时保持旧调用兼容。
 */
function isRewardDateEligible(campaign: CampaignRow, value: string | Date | null | undefined): boolean {
  const key = recordDateKey(value);
  if (!key) return true;
  const today = shanghaiDateKey();
  if (key > today) return false;
  return campaign.backfillReward || key === today;
}

async function insertWalletFlow(
  transaction: any,
  ledgerId: number,
  userId: number,
  amountText: string,
  note: string,
): Promise<void> {
  await transaction.execute(
    `INSERT INTO af_manual_balances
      (ledger_id, user_id, amount, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, NOW(), NOW())`,
    [ledgerId, userId, amountText, note],
  );
}

/**
 * 新奖励先抵扣该收款人尚未补扣的欠款，剩余部分才进入钱包。
 * 抵扣本身也写一条 direction=out 的明细，并回写原欠款余额。
 */
async function consumeRewardAgainstDebts(
  transaction: any,
  input: {
    campaignId: number;
    grantId: number;
    ledgerId: number;
    recordId: number;
    recipientUserId: number;
    grossAmount: number;
    note: string;
    createdBy?: number | null;
  },
): Promise<{ offsetText: string; netText: string; offsetUnits: bigint; netUnits: bigint }> {
  const grossText = fundingAmountText(input.grossAmount);
  let remaining = fundingUnits(grossText);
  let offsetUnits = 0n;
  if (remaining <= 0n) {
    return { offsetText: "0.00000000", netText: "0.00000000", offsetUnits: 0n, netUnits: 0n };
  }

  const debts = await transaction.execute(
    `SELECT id, outstanding_usdt
     FROM ledger_reward_adjustments
     WHERE recipient_user_id = ?
       AND direction = 'out'
       AND outstanding_usdt > 0
     ORDER BY created_at ASC, id ASC
     FOR UPDATE`,
    [input.recipientUserId],
  );

  for (const debt of rowsOf(debts)) {
    if (remaining <= 0n) break;
    const outstanding = fundingUnits(debt.outstanding_usdt);
    if (outstanding <= 0n) continue;
    const used = remaining < outstanding ? remaining : outstanding;
    const usedText = fundingUnitsToText(used);
    const newOutstandingText = fundingUnitsToText(outstanding - used);

    await transaction.execute(
      `INSERT INTO ledger_reward_adjustments
        (campaign_id, grant_id, ledger_id, record_id, recipient_user_id,
         direction, kind, amount_usdt, wallet_amount_usdt, outstanding_usdt,
         related_adjustment_id, note, created_by)
       VALUES (?, ?, ?, ?, ?, 'out', 'offset', ?, 0, 0, ?, ?, ?)`,
      [
        input.campaignId,
        input.grantId,
        input.ledgerId,
        input.recordId,
        input.recipientUserId,
        usedText,
        debt.id,
        `${input.note} · 抵扣欠款#${debt.id}`,
        input.createdBy ?? null,
      ],
    );
    await transaction.execute(
      `UPDATE ledger_reward_adjustments SET outstanding_usdt = ? WHERE id = ?`,
      [newOutstandingText, debt.id],
    );
    remaining -= used;
    offsetUnits += used;
  }

  return {
    offsetText: fundingUnitsToText(offsetUnits),
    netText: fundingUnitsToText(remaining),
    offsetUnits,
    netUnits: remaining,
  };
}

/**
 * 为一条新账目发放活动奖励。
 *
 * 该函数应在账目成功插入后调用。它自身不会抛错中断记账：
 * 返回 null 表示未满足发放条件；返回 error 字符串表示命中活动但入账失败。
 */
export async function grantLedgerRewardForRecord(input: {
  ledgerId: number;
  recordId: number;
  sourceUserId: number;
  recordType: "income" | "expense" | "transfer";
  recordAmount: number;
  recordDate?: string | Date | null;
  hasImages?: boolean;
}): Promise<{ reward: CampaignRewardResult | null; rewards: CampaignRewardResult[]; error: string | null }> {
  const conn = await getDbConnection();
  if (!conn) return { reward: null, rewards: [], error: "数据库连接失败，活动奖励未发放" };

  const campaignRows = await conn.execute(
    `SELECT * FROM ledger_reward_campaigns
     WHERE ledger_id = ? AND status = 'active'
     LIMIT 1`,
    [input.ledgerId],
  );
  const campaignRow = rowsOf(campaignRows)[0];
  if (!campaignRow) return { reward: null, rewards: [], error: null };
  const campaign = mapCampaign(campaignRow);
  if (campaign.recipientKind === "designated") {
    campaign.shares = await loadCampaignShares(conn, campaign.id);
  }

  if (campaign.triggerType === "income" && input.recordType !== "income") {
    return { reward: null, rewards: [], error: null };
  }

  if (!isRewardDateEligible(campaign, input.recordDate)) {
    return { reward: null, rewards: [], error: null };
  }

  const amount = Math.abs(Number(input.recordAmount));
  const hasImages = input.hasImages ?? true;
  const { amount: rewardAmount, rewardPercentage } = calculateReward(campaign, amount, hasImages);
  if (rewardAmount <= 0) return { reward: null, rewards: [], error: null };

  let recipients: CampaignShare[];
  if (campaign.recipientKind === "designated" && campaign.shares.length > 0) {
    // 指定成员多人分成：每个成员都必须是当前账本真实成员，否则跳过该成员。
    recipients = [];
    for (const share of campaign.shares) {
      if (!(await isRealLedgerMember(conn, campaign.ledgerId, share.userId))) continue;
      const result = await conn.execute(`SELECT name FROM users WHERE id = ? LIMIT 1`, [share.userId]);
      recipients.push({ ...share, name: rowsOf(result)[0]?.name || share.name || null });
    }
    if (recipients.length === 0) {
      return { reward: null, rewards: [], error: "活动未找到符合条件的收款人，本次未发放奖励" };
    }
  } else {
    const recipient = await resolveRecipient(conn, campaign, input.sourceUserId);
    if (!recipient) {
      return { reward: null, rewards: [], error: "活动未找到符合条件的收款人，本次未发放奖励" };
    }
    recipients = [{ userId: recipient.userId, percent: 100, name: recipient.name }];
  }

  const totalUnits = Math.round(rewardAmount * 1e8);
  const shareUnits = splitRewardUnits(totalUnits, recipients.map((share) => Number(share.percent)));

  const noteBase = `[活动奖励] ${campaign.name}`;
  const rewards: CampaignRewardResult[] = [];
  const failures: string[] = [];

  for (let index = 0; index < recipients.length; index += 1) {
    const recipient = recipients[index];
    const units = shareUnits[index];
    if (units <= 0) continue;
    const shareAmount = units / 1e8;
    const rewardText = fundingAmountText(shareAmount);
    const shareSuffix = recipients.length > 1 ? ` · 分成${recipient.percent}%` : "";
    const note = `${noteBase}${shareSuffix} · 账本#${input.ledgerId} · 账目#${input.recordId}`;

    try {
      const paid = await withGlobalWalletTransaction(recipient.userId, async (transaction: any) => {
        const existing = await transaction.execute(
          `SELECT id FROM ledger_reward_grants
           WHERE campaign_id = ? AND record_id = ? AND recipient_user_id = ?
           LIMIT 1 FOR UPDATE`,
          [campaign.id, input.recordId, recipient.userId],
        );
        if (rowsOf(existing).length > 0) return null;

        const inserted = await transaction.execute(
          `INSERT INTO ledger_reward_grants
            (campaign_id, ledger_id, record_id, source_user_id, recipient_user_id,
             reward_usdt, adjusted_reward_usdt, wallet_credit_usdt, offset_usdt,
             record_amount_usdt, reward_version, status, reward_kind, recipient_kind, note)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'active', ?, ?, ?)`,
          [
            campaign.id,
            input.ledgerId,
            input.recordId,
            input.sourceUserId,
            recipient.userId,
            rewardText,
            rewardText,
            fundingAmountText(amount),
            campaign.rewardVersion,
            campaign.rewardKind,
            campaign.recipientKind,
            note,
          ],
        );
        const grantId = Number(headerOf(inserted)?.insertId || 0);
        if (!grantId) throw new Error("奖励流水写入失败：数据库未返回记录ID");

        const consumed = await consumeRewardAgainstDebts(transaction, {
          campaignId: campaign.id,
          grantId,
          ledgerId: input.ledgerId,
          recordId: input.recordId,
          recipientUserId: recipient.userId,
          grossAmount: shareAmount,
          note,
          createdBy: campaign.createdBy,
        });

        if (consumed.netUnits > 0n) {
          await insertWalletFlow(transaction, input.ledgerId, recipient.userId, consumed.netText, note);
        }
        await transaction.execute(
          `UPDATE ledger_reward_grants
           SET wallet_credit_usdt = ?, offset_usdt = ?
           WHERE id = ?`,
          [consumed.netText, consumed.offsetText, grantId],
        );

        return {
          grantId,
          walletCreditText: consumed.netText,
          offsetText: consumed.offsetText,
        };
      });

      if (!paid) continue;

      rewards.push({
        campaignId: campaign.id,
        campaignName: String(campaign.name ?? ""),
        recipientUserId: recipient.userId,
        recipientName: recipient.name,
        rewardUsdt: Number(rewardText),
        rewardPercentage,
        sharePercent: recipients.length > 1 ? Number(recipient.percent) : 100,
        hasImages,
        walletCreditUsdt: Number(paid.walletCreditText),
        offsetUsdt: Number(paid.offsetText),
        ledgerId: input.ledgerId,
        recordId: input.recordId,
      });
    } catch (error: any) {
      if (error?.code === "ER_DUP_ENTRY") continue; // 并发下已发过，按幂等处理
      console.error("[账本活动] 奖励发放失败:", {
        ledgerId: input.ledgerId,
        recordId: input.recordId,
        campaignId: campaign.id,
        recipientUserId: recipient.userId,
        message: error?.message || error,
      });
      failures.push(`${recipient.name || `用户#${recipient.userId}`}：${error?.message || "未知错误"}`);
    }
  }

  return {
    reward: rewards[0] ?? null,
    rewards,
    error: failures.length > 0
      ? `活动奖励部分发放失败（${failures.join("；")}）。账目已保存，请联系超级管理员核对。`
      : null,
  };
}

/**
 * 删除账目时扣回该账目已发的全部奖励。
 * 钱包余额不足时只扣现有余额，剩余金额写入 outstanding_usdt，等后续奖励抵扣。
 * 同一账目重复删除时，已扣回部分不会再次扣款。
 */
export async function clawbackLedgerRewardForRecord(input: {
  ledgerId: number;
  recordId: number;
  reason?: string;
  createdBy?: number | null;
}): Promise<{
  totalUsdt: number;
  walletUsdt: number;
  outstandingUsdt: number;
  grantCount: number;
  errors: string[];
}> {
  const conn = await getDbConnection();
  if (!conn) return { totalUsdt: 0, walletUsdt: 0, outstandingUsdt: 0, grantCount: 0, errors: ["数据库连接失败"] };

  const result = await conn.execute(
    `SELECT id, campaign_id, recipient_user_id, adjusted_reward_usdt, clawed_back_usdt, status
     FROM ledger_reward_grants
     WHERE ledger_id = ? AND record_id = ?
     ORDER BY id ASC`,
    [input.ledgerId, input.recordId],
  );

  let totalUnits = 0n;
  let walletUnits = 0n;
  let outstandingUnits = 0n;
  let grantCount = 0;
  const errors: string[] = [];

  for (const grant of rowsOf(result)) {
    const adjusted = fundingUnits(grant.adjusted_reward_usdt);
    const clawed = fundingUnits(grant.clawed_back_usdt);
    const remaining = adjusted - clawed;
    if (remaining <= 0n) continue;

    try {
      const outcome = await withGlobalWalletTransaction(Number(grant.recipient_user_id), async (transaction: any) => {
        const lockedResult = await transaction.execute(
          `SELECT id, campaign_id, ledger_id, record_id, recipient_user_id,
                  adjusted_reward_usdt, clawed_back_usdt, status
           FROM ledger_reward_grants
           WHERE id = ? LIMIT 1 FOR UPDATE`,
          [grant.id],
        );
        const locked = rowsOf(lockedResult)[0];
        if (!locked) return null;

        const currentAdjusted = fundingUnits(locked.adjusted_reward_usdt);
        const currentClawed = fundingUnits(locked.clawed_back_usdt);
        const currentRemaining = currentAdjusted - currentClawed;
        if (currentRemaining <= 0n) return null;

        const available = await getGlobalWalletAvailableUnits(transaction, Number(locked.recipient_user_id));
        const deduct = available > 0n ? (currentRemaining < available ? currentRemaining : available) : 0n;
        const deductText = fundingUnitsToText(deduct);
        const remainingText = fundingUnitsToText(currentRemaining);
        const outstandingText = fundingUnitsToText(currentRemaining - deduct);
        const note = `[活动奖励扣回] ${input.reason || "账目删除"} · 账本#${input.ledgerId} · 账目#${input.recordId}`;

        if (deduct > 0n) {
          await insertWalletFlow(transaction, input.ledgerId, Number(locked.recipient_user_id), `-${deductText}`, note);
        }
        await transaction.execute(
          `INSERT INTO ledger_reward_adjustments
            (campaign_id, grant_id, ledger_id, record_id, recipient_user_id,
             direction, kind, amount_usdt, wallet_amount_usdt, outstanding_usdt,
             related_adjustment_id, note, created_by)
           VALUES (?, ?, ?, ?, ?, 'out', 'clawback', ?, ?, ?, NULL, ?, ?)`,
          [
            locked.campaign_id,
            locked.id,
            input.ledgerId,
            input.recordId,
            locked.recipient_user_id,
            remainingText,
            `-${deductText}`,
            outstandingText,
            note,
            input.createdBy ?? null,
          ],
        );
        const nextClawed = currentClawed + currentRemaining;
        await transaction.execute(
          `UPDATE ledger_reward_grants
           SET clawed_back_usdt = ?, status = ?
           WHERE id = ?`,
          [
            fundingUnitsToText(nextClawed),
            nextClawed >= currentAdjusted ? "reversed" : "partial",
            locked.id,
          ],
        );
        return { remaining: currentRemaining, wallet: deduct };
      });

      if (outcome) {
        grantCount += 1;
        totalUnits += outcome.remaining;
        walletUnits += outcome.wallet;
        outstandingUnits += outcome.remaining - outcome.wallet;
      }
    } catch (error: any) {
      errors.push(`奖励#${grant.id} 扣回失败：${error?.message || "未知错误"}`);
    }
  }

  return {
    totalUsdt: Number(fundingUnitsToText(totalUnits)),
    walletUsdt: Number(fundingUnitsToText(walletUnits)),
    outstandingUsdt: Number(fundingUnitsToText(outstandingUnits)),
    grantCount,
    errors,
  };
}

/**
 * 管理员修改活动参数。所有修改只影响保存之后的新账目，历史奖励一律不重算。
 * 支持中途修改金额、收款人、触发类型和补登记规则；暂停/继续/结束另行处理。
 */
export async function updateLedgerRewardCampaign(input: {
  campaignId: number;
  name?: string;
  rewardKind?: RewardKind;
  fixedAmountUsdt?: number | null;
  percentage?: number | null;
  noImagePercentage?: number | null;
  recipientKind?: RecipientKind;
  designatedUserId?: number | null;
  shares?: CampaignShareInput[] | null;
  triggerType?: TriggerType;
  backfillReward?: boolean;
  createdBy?: number | null;
}): Promise<{
  campaign: CampaignRow;
  appliedToPast: number;
  skipped: number;
  errors: string[];
}> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const existing = await getLedgerRewardCampaign(input.campaignId);
  if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "活动不存在" });
  if (existing.status === "ended") {
    throw new TRPCError({ code: "BAD_REQUEST", message: "已结束的活动不能再修改" });
  }

  const name = (input.name ?? existing.name).trim();
  if (!name) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写活动名称" });
  if (name.length > 80) throw new TRPCError({ code: "BAD_REQUEST", message: "活动名称不能超过80个字" });

  const rewardKind = input.rewardKind ?? existing.rewardKind;
  let fixedAmount: number | null = null;
  let percentage: number | null = null;
  if (rewardKind === "fixed") {
    fixedAmount = Number(input.fixedAmountUsdt ?? existing.fixedAmountUsdt);
    if (!Number.isFinite(fixedAmount) || fixedAmount <= 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "固定奖励必须大于0 U" });
    }
    if (fixedAmount > 1000000) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "单笔固定奖励不能超过1000000 U" });
    }
    fixedAmount = Number(fixedAmount.toFixed(8));
    if (fixedAmount <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "固定奖励至少为0.00000001 U" });
  } else {
    percentage = Number(input.percentage ?? existing.percentage);
    if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "奖励百分比必须在0到100之间" });
    }
    percentage = Number(percentage.toFixed(6));
    if (percentage <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "奖励百分比至少为0.000001%" });
  }

  const noImagePercentage = Number(input.noImagePercentage ?? existing.noImagePercentage);
  if (!Number.isFinite(noImagePercentage) || noImagePercentage < 0 || noImagePercentage > 100) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "无图片奖励比例必须在0到100之间" });
  }

  const recipientKind = input.recipientKind ?? existing.recipientKind;
  let designatedUserId: number | null = null;
  let campaignShares: CampaignShare[] = [];
  if (recipientKind === "designated") {
    const fallbackShares = existing.shares.length > 0 ? existing.shares : null;
    campaignShares = await normalizeCampaignShares(
      conn,
      existing.ledgerId,
      input.shares ?? fallbackShares,
      Number(input.designatedUserId ?? existing.designatedUserId) || null,
    );
    designatedUserId = campaignShares[0].userId;
  }

  const triggerType = input.triggerType ?? existing.triggerType;
  const backfillReward = input.backfillReward ?? existing.backfillReward;
  await conn.execute(
    `UPDATE ledger_reward_campaigns
     SET name = ?, reward_kind = ?, fixed_amount_usdt = ?, percentage = ?, no_image_percentage = ?,
         recipient_kind = ?, designated_user_id = ?, trigger_type = ?,
         backfill_reward = ?, reward_version = reward_version + 1, updated_at = NOW()
     WHERE id = ?`,
    [
      name,
      rewardKind,
      fixedAmount,
      percentage,
      Number(noImagePercentage.toFixed(6)),
      recipientKind,
      designatedUserId,
      triggerType,
      backfillReward ? 1 : 0,
      input.campaignId,
    ],
  );

  if (recipientKind === "designated") {
    await saveCampaignShares(conn, input.campaignId, campaignShares);
  } else if (existing.shares.length > 0) {
    await conn.execute(`DELETE FROM ledger_reward_campaign_shares WHERE campaign_id = ?`, [input.campaignId]);
  }

  const campaign = await getLedgerRewardCampaign(input.campaignId);
  if (!campaign) throw new Error("活动更新后读取失败");

  return { campaign, appliedToPast: 0, skipped: 0, errors: [] };
}

function mergePeriodRows(
  grants: any[],
  adjustments: any[],
): Array<{ period: string; inUsdt: number; outUsdt: number; offsetUsdt: number; netUsdt: number; inCount: number; outCount: number }> {
  const map = new Map<string, { inUsdt: number; outUsdt: number; offsetUsdt: number; inCount: number; outCount: number }>();
  const get = (period: string) => {
    const current = map.get(period) || { inUsdt: 0, outUsdt: 0, offsetUsdt: 0, inCount: 0, outCount: 0 };
    map.set(period, current);
    return current;
  };
  for (const row of grants) {
    const item = get(String(row.period));
    item.inUsdt += toNumber(row.amount_usdt, 0);
    item.inCount += Number(row.row_count || 0);
  }
  for (const row of adjustments) {
    const item = get(String(row.period));
    const amount = toNumber(row.amount_usdt, 0);
    if (row.direction === "in") {
      item.inUsdt += amount;
      item.inCount += Number(row.row_count || 0);
    } else if (row.kind === "offset") {
      item.offsetUsdt += amount;
    } else {
      item.outUsdt += amount;
      item.outCount += Number(row.row_count || 0);
    }
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, item]) => ({
      period,
      inUsdt: Number(item.inUsdt.toFixed(8)),
      outUsdt: Number(item.outUsdt.toFixed(8)),
      offsetUsdt: Number(item.offsetUsdt.toFixed(8)),
      netUsdt: Number((item.inUsdt - item.outUsdt).toFixed(8)),
      inCount: item.inCount,
      outCount: item.outCount,
    }));
}

/**
 * 账本奖励统计：只统计当前登录用户，不返回逐条奖励明细。
 * “进”=活动毛奖励+追溯补发；“出”=删除扣回+追溯扣减；
 * 欠款抵扣单独展示，避免把同一笔扣回重复计入“出”。
 */
export async function getLedgerRewardStats(input: {
  ledgerId: number;
  userId: number;
  role?: string | null;
}) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const ledger = await findLedger(conn, input.ledgerId);
  if (!ledger) throw new TRPCError({ code: "NOT_FOUND", message: "账本不存在" });
  const isMember = Number(ledger.ownerId) === input.userId || (await isRealLedgerMember(conn, input.ledgerId, input.userId));
  if (!isMember && input.role !== "super_admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "只有账本成员可以查看奖励统计" });
  }

  const campaignResult = await conn.execute(
    `SELECT COUNT(*) AS campaign_count
     FROM ledger_reward_campaigns WHERE ledger_id = ?`,
    [input.ledgerId],
  );
  const enabled = Number(rowsOf(campaignResult)[0]?.campaign_count || 0) > 0;
  if (!enabled) {
    return {
      enabled: false,
      ledgerId: input.ledgerId,
      campaignName: null,
      backfillReward: false,
      totals: null,
      months: [],
      weeks: [],
    };
  }

  const activeCampaignResult = await conn.execute(
    `SELECT name, backfill_reward FROM ledger_reward_campaigns
     WHERE ledger_id = ? AND status IN ('active', 'paused')
     ORDER BY (status = 'active') DESC, created_at DESC LIMIT 1`,
    [input.ledgerId],
  );
  const activeCampaign = rowsOf(activeCampaignResult)[0] || null;

  const [grantTotals, adjustmentTotals, monthsGrants, monthsAdjustments, weeksGrants, weeksAdjustments] =
    await Promise.all([
      conn.execute(
        `SELECT COALESCE(SUM(reward_usdt), 0) AS gross_usdt,
                COALESCE(SUM(wallet_credit_usdt), 0) AS wallet_usdt,
                COALESCE(SUM(offset_usdt), 0) AS offset_usdt,
                COUNT(*) AS row_count
         FROM ledger_reward_grants
         WHERE ledger_id = ? AND recipient_user_id = ?`,
        [input.ledgerId, input.userId],
      ),
      conn.execute(
        `SELECT COALESCE(SUM(CASE WHEN direction = 'in' THEN amount_usdt ELSE 0 END), 0) AS in_usdt,
                COALESCE(SUM(CASE WHEN direction = 'in' THEN wallet_amount_usdt ELSE 0 END), 0) AS in_wallet_usdt,
                COALESCE(SUM(CASE WHEN direction = 'in' THEN 1 ELSE 0 END), 0) AS in_count,
                COALESCE(SUM(CASE WHEN direction = 'out' AND kind <> 'offset' THEN amount_usdt ELSE 0 END), 0) AS out_usdt,
                COALESCE(SUM(CASE WHEN direction = 'out' AND kind <> 'offset' THEN wallet_amount_usdt ELSE 0 END), 0) AS out_wallet_usdt,
                COALESCE(SUM(CASE WHEN direction = 'out' AND kind <> 'offset' THEN 1 ELSE 0 END), 0) AS out_count,
                COALESCE(SUM(CASE WHEN direction = 'out' AND kind = 'offset' THEN amount_usdt ELSE 0 END), 0) AS offset_usdt,
                COALESCE(SUM(CASE WHEN direction = 'out' AND kind = 'offset' THEN 1 ELSE 0 END), 0) AS offset_count,
                COALESCE(SUM(outstanding_usdt), 0) AS outstanding_usdt
         FROM ledger_reward_adjustments
         WHERE ledger_id = ? AND recipient_user_id = ?`,
        [input.ledgerId, input.userId],
      ),
      conn.execute(
        `SELECT DATE_FORMAT(created_at, '%Y-%m') AS period,
                COALESCE(SUM(reward_usdt), 0) AS amount_usdt, COUNT(*) AS row_count
         FROM ledger_reward_grants
         WHERE ledger_id = ? AND recipient_user_id = ?
         GROUP BY period ORDER BY period ASC`,
        [input.ledgerId, input.userId],
      ),
      conn.execute(
        `SELECT DATE_FORMAT(created_at, '%Y-%m') AS period, direction, kind,
                COALESCE(SUM(amount_usdt), 0) AS amount_usdt, COUNT(*) AS row_count
         FROM ledger_reward_adjustments
         WHERE ledger_id = ? AND recipient_user_id = ?
         GROUP BY period, direction, kind ORDER BY period ASC`,
        [input.ledgerId, input.userId],
      ),
      conn.execute(
        `SELECT DATE_FORMAT(created_at, '%x-W%v') AS period,
                COALESCE(SUM(reward_usdt), 0) AS amount_usdt, COUNT(*) AS row_count
         FROM ledger_reward_grants
         WHERE ledger_id = ? AND recipient_user_id = ?
         GROUP BY period ORDER BY period ASC`,
        [input.ledgerId, input.userId],
      ),
      conn.execute(
        `SELECT DATE_FORMAT(created_at, '%x-W%v') AS period, direction, kind,
                COALESCE(SUM(amount_usdt), 0) AS amount_usdt, COUNT(*) AS row_count
         FROM ledger_reward_adjustments
         WHERE ledger_id = ? AND recipient_user_id = ?
         GROUP BY period, direction, kind ORDER BY period ASC`,
        [input.ledgerId, input.userId],
      ),
    ]);

  const grant = rowsOf(grantTotals)[0] || {};
  const adjustment = rowsOf(adjustmentTotals)[0] || {};
  const gross = toNumber(grant.gross_usdt, 0);
  const inUsdt = gross + toNumber(adjustment.in_usdt, 0);
  const outUsdt = toNumber(adjustment.out_usdt, 0);
  const walletUsdt =
    toNumber(grant.wallet_usdt, 0) +
    toNumber(adjustment.in_wallet_usdt, 0) +
    toNumber(adjustment.out_wallet_usdt, 0);

  return {
    enabled: true,
    ledgerId: input.ledgerId,
    campaignName: activeCampaign?.name ? String(activeCampaign.name) : null,
    backfillReward: Number(activeCampaign?.backfill_reward) === 1,
    totals: {
      inUsdt: Number(inUsdt.toFixed(8)),
      outUsdt: Number(outUsdt.toFixed(8)),
      netUsdt: Number((inUsdt - outUsdt).toFixed(8)),
      walletUsdt: Number(walletUsdt.toFixed(8)),
      // 每笔抵扣都会写一条 kind='offset' 的调整明细，不能再重复加 grant.offset_usdt。
      offsetUsdt: Number(toNumber(adjustment.offset_usdt, 0).toFixed(8)),
      outstandingUsdt: Number(toNumber(adjustment.outstanding_usdt, 0).toFixed(8)),
      inCount: Number(grant.row_count || 0) + Number(adjustment.in_count || 0),
      outCount: Number(adjustment.out_count || 0),
      offsetCount: Number(adjustment.offset_count || 0),
      grantCount: Number(grant.row_count || 0),
    },
    months: mergePeriodRows(rowsOf(monthsGrants), rowsOf(monthsAdjustments)),
    weeks: mergePeriodRows(rowsOf(weeksGrants), rowsOf(weeksAdjustments)),
  };
}

export async function listCampaignRewardGrants(campaignId: number, limit = 100) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const result = await conn.execute(
    `SELECT g.id, g.record_id, g.source_user_id, g.recipient_user_id,
            g.reward_usdt, g.adjusted_reward_usdt, g.wallet_credit_usdt, g.offset_usdt,
            g.clawed_back_usdt, g.status, g.reward_version,
            g.reward_kind, g.recipient_kind, g.note, g.created_at,
            su.name AS source_user_name, su.username AS source_user_username,
            ru.name AS recipient_user_name, ru.username AS recipient_user_username
     FROM ledger_reward_grants g
     LEFT JOIN users su ON su.id = g.source_user_id
     LEFT JOIN users ru ON ru.id = g.recipient_user_id
     WHERE g.campaign_id = ?
     ORDER BY g.created_at DESC
     LIMIT ?`,
    [campaignId, Math.min(Math.max(Number(limit) || 100, 1), 500)],
  );
  return rowsOf(result).map((row) => ({
    id: Number(row.id),
    recordId: Number(row.record_id),
    sourceUserId: Number(row.source_user_id),
    sourceUserName: row.source_user_name || row.source_user_username || `用户#${row.source_user_id}`,
    recipientUserId: Number(row.recipient_user_id),
    recipientUserName: row.recipient_user_name || row.recipient_user_username || `用户#${row.recipient_user_id}`,
    rewardUsdt: toNumber(row.reward_usdt, 0),
    adjustedRewardUsdt: toNumber(row.adjusted_reward_usdt, 0),
    walletCreditUsdt: toNumber(row.wallet_credit_usdt, 0),
    offsetUsdt: toNumber(row.offset_usdt, 0),
    clawedBackUsdt: toNumber(row.clawed_back_usdt, 0),
    status: String(row.status || "active"),
    rewardVersion: Number(row.reward_version || 1),
    rewardKind: row.reward_kind as RewardKind,
    recipientKind: row.recipient_kind as RecipientKind,
    note: String(row.note || ""),
    createdAt: String(row.created_at || ""),
  }));
}

export async function getCampaignOverview() {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const [ledgerStats, rewardStats, adjustmentStats] = await Promise.all([
    conn.execute(
      `SELECT COUNT(DISTINCT c.ledger_id) AS active_ledger_count,
              COUNT(*) AS active_campaign_count
       FROM ledger_reward_campaigns c
       WHERE c.status = 'active'`,
    ),
    conn.execute(
      `SELECT COALESCE(SUM(reward_usdt), 0) AS total_rewarded_usdt,
              COUNT(*) AS grant_count,
              COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN reward_usdt ELSE 0 END), 0) AS today_rewarded_usdt
       FROM ledger_reward_grants`,
    ),
    conn.execute(
      `SELECT COALESCE(SUM(CASE WHEN kind IN ('clawback', 'retro_decrease') THEN amount_usdt ELSE 0 END), 0) AS total_clawed_back_usdt,
              COALESCE(SUM(outstanding_usdt), 0) AS outstanding_debt_usdt
       FROM ledger_reward_adjustments`,
    ),
  ]);
  const ledgerRow = rowsOf(ledgerStats)[0] || {};
  const rewardRow = rowsOf(rewardStats)[0] || {};
  const adjustmentRow = rowsOf(adjustmentStats)[0] || {};
  return {
    activeLedgerCount: Number(ledgerRow.active_ledger_count || 0),
    activeCampaignCount: Number(ledgerRow.active_campaign_count || 0),
    totalRewardedUsdt: toNumber(rewardRow.total_rewarded_usdt, 0),
    todayRewardedUsdt: toNumber(rewardRow.today_rewarded_usdt, 0),
    totalClawedBackUsdt: toNumber(adjustmentRow.total_clawed_back_usdt, 0),
    outstandingDebtUsdt: toNumber(adjustmentRow.outstanding_debt_usdt, 0),
    grantCount: Number(rewardRow.grant_count || 0),
  };
}
