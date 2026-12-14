import { TRPCError } from "@trpc/server";
import { getDbConnection } from "./db";
import { fundingAmountText, withGlobalWalletTransaction } from "./wallet-funding-guard";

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
export type CampaignStatus = "active" | "paused" | "ended";

export interface CampaignRow {
  id: number;
  ledgerId: number;
  name: string;
  rewardKind: RewardKind;
  recipientKind: RecipientKind;
  fixedAmountUsdt: number | null;
  percentage: number | null;
  designatedUserId: number | null;
  triggerType: TriggerType;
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
  designatedUserId: number | null;
  triggerType: TriggerType;
  status: CampaignStatus;
  totalRewardedUsdt: number;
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
    designatedUserId: toNullableNumber(row.designated_user_id),
    triggerType: row.trigger_type === "all" ? "all" : "income",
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
    designatedUserId: campaign.designatedUserId,
    triggerType: campaign.triggerType,
    status: campaign.status,
    totalRewardedUsdt: toNumber(row.total_rewarded_usdt, 0),
    grantCount: Number(row.grant_count || 0),
    lastRewardAt: row.last_reward_at ? String(row.last_reward_at) : null,
  };
}

export function assertCampaignSuperAdmin(role: string | null | undefined): void {
  if (role !== "super_admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "仅超级管理员可以管理账本活动" });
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
      designated_user_id INT NULL,
      trigger_type ENUM('income','all') NOT NULL DEFAULT 'income',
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

export async function createLedgerRewardCampaign(input: {
  ledgerId: number;
  name: string;
  rewardKind: RewardKind;
  recipientKind: RecipientKind;
  fixedAmountUsdt?: number | null;
  percentage?: number | null;
  designatedUserId?: number | null;
  triggerType?: TriggerType;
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

  let designatedUserId: number | null = null;
  if (input.recipientKind === "designated") {
    designatedUserId = Number(input.designatedUserId);
    if (!Number.isSafeInteger(designatedUserId) || designatedUserId <= 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "请选择指定收款人" });
    }
    if (!(await isRealLedgerMember(conn, input.ledgerId, designatedUserId))) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "指定收款人必须是该账本的真实成员" });
    }
  }

  try {
    const result = await conn.execute(
      `INSERT INTO ledger_reward_campaigns
        (ledger_id, name, reward_kind, recipient_kind, fixed_amount_usdt, percentage,
         designated_user_id, trigger_type, status, active_guard, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?)`,
      [
        input.ledgerId,
        name,
        input.rewardKind,
        input.recipientKind,
        fixedAmount,
        percentage,
        designatedUserId,
        input.triggerType || "income",
        input.createdBy,
      ],
    );
    const insertId = Number(headerOf(result)?.insertId || 0);
    if (!insertId) throw new Error("活动创建失败：数据库未返回活动ID");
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
  return row ? mapCampaign(row) : null;
}

export async function listLedgerRewardCampaigns(ledgerId: number): Promise<CampaignSummary[]> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const result = await conn.execute(
    `SELECT c.*,
            COALESCE(g.total_rewarded_usdt, 0) AS total_rewarded_usdt,
            COALESCE(g.grant_count, 0) AS grant_count,
            g.last_reward_at
     FROM ledger_reward_campaigns c
     LEFT JOIN (
       SELECT campaign_id, SUM(reward_usdt) AS total_rewarded_usdt,
              COUNT(*) AS grant_count, MAX(created_at) AS last_reward_at
       FROM ledger_reward_grants
       GROUP BY campaign_id
     ) g ON g.campaign_id = c.id
     WHERE c.ledger_id = ?
     ORDER BY FIELD(c.status, 'active', 'paused', 'ended'), c.created_at DESC`,
    [ledgerId],
  );
  return rowsOf(result).map(mapSummary);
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
            c.reward_kind, c.recipient_kind, c.fixed_amount_usdt, c.percentage,
            c.designated_user_id, c.trigger_type, c.status,
            COALESCE(g.total_rewarded_usdt, 0) AS total_rewarded_usdt,
            COALESCE(g.grant_count, 0) AS grant_count,
            g.last_reward_at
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
     ${where}
     ORDER BY (c.id IS NOT NULL) DESC, l.updatedAt DESC
     LIMIT 500`,
    params,
  );

  return rowsOf(result).map((row) => ({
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
          designated_user_id: row.designated_user_id,
          trigger_type: row.trigger_type,
          status: row.status,
          total_rewarded_usdt: row.total_rewarded_usdt,
          grant_count: row.grant_count,
          last_reward_at: row.last_reward_at,
        })
      : null,
  }));
}

export async function getCampaignSummaryMap(ledgerIds: number[]): Promise<Map<number, CampaignSummary>> {
  const map = new Map<number, CampaignSummary>();
  const ids = [...new Set(ledgerIds.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  if (ids.length === 0) return map;
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const placeholders = ids.map(() => "?").join(",");
  const result = await conn.execute(
    `SELECT c.ledger_id, c.id, c.name, c.reward_kind, c.recipient_kind,
            c.fixed_amount_usdt, c.percentage, c.designated_user_id, c.trigger_type, c.status,
            COALESCE(SUM(g.reward_usdt), 0) AS total_rewarded_usdt,
            COUNT(g.id) AS grant_count,
            MAX(g.created_at) AS last_reward_at
     FROM ledger_reward_campaigns c
     LEFT JOIN ledger_reward_grants g ON g.campaign_id = c.id
     WHERE c.ledger_id IN (${placeholders}) AND c.status = 'active'
     GROUP BY c.id`,
    ids,
  );
  for (const row of rowsOf(result)) {
    map.set(Number(row.ledger_id), mapSummary(row));
  }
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

function calculateReward(campaign: CampaignRow, recordAmount: number): number {
  const raw =
    campaign.rewardKind === "fixed"
      ? Number(campaign.fixedAmountUsdt || 0)
      : (recordAmount * Number(campaign.percentage || 0)) / 100;
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  // 钱包流水按 8 位小数保存；向下截断，避免活动预算被浮点四舍五入放大。
  return Math.floor(raw * 1e8) / 1e8;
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
}): Promise<{ reward: CampaignRewardResult | null; error: string | null }> {
  const conn = await getDbConnection();
  if (!conn) return { reward: null, error: "数据库连接失败，活动奖励未发放" };

  const campaignRows = await conn.execute(
    `SELECT * FROM ledger_reward_campaigns
     WHERE ledger_id = ? AND status = 'active'
     LIMIT 1`,
    [input.ledgerId],
  );
  const campaignRow = rowsOf(campaignRows)[0];
  if (!campaignRow) return { reward: null, error: null };
  const campaign = mapCampaign(campaignRow);

  if (campaign.triggerType === "income" && input.recordType !== "income") {
    return { reward: null, error: null };
  }

  const amount = Math.abs(Number(input.recordAmount));
  const rewardAmount = calculateReward(campaign, amount);
  if (rewardAmount <= 0) return { reward: null, error: null };

  try {
    const recipient = await resolveRecipient(conn, campaign, input.sourceUserId);
    if (!recipient) {
      return { reward: null, error: "活动未找到符合条件的收款人，本次未发放奖励" };
    }

    const rewardText = fundingAmountText(rewardAmount);
    const note = `[活动奖励] ${campaign.name} · 账本#${input.ledgerId} · 账目#${input.recordId}`;

    const paid = await withGlobalWalletTransaction(recipient.userId, async (transaction: any) => {
      const existing = await transaction.execute(
        `SELECT id FROM ledger_reward_grants
         WHERE campaign_id = ? AND record_id = ?
         LIMIT 1 FOR UPDATE`,
        [campaign.id, input.recordId],
      );
      if (rowsOf(existing).length > 0) return false;

      await transaction.execute(
        `INSERT INTO ledger_reward_grants
          (campaign_id, ledger_id, record_id, source_user_id, recipient_user_id,
           reward_usdt, reward_kind, recipient_kind, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          campaign.id,
          input.ledgerId,
          input.recordId,
          input.sourceUserId,
          recipient.userId,
          rewardText,
          campaign.rewardKind,
          campaign.recipientKind,
          note,
        ],
      );

      await transaction.execute(
        `INSERT INTO af_manual_balances
          (ledger_id, user_id, amount, note, created_at, updated_at)
         VALUES (?, ?, ?, ?, NOW(), NOW())`,
        [input.ledgerId, recipient.userId, rewardText, note],
      );
      return true;
    });

    if (!paid) return { reward: null, error: null };

    return {
      reward: {
        campaignId: campaign.id,
        campaignName: campaign.name,
        recipientUserId: recipient.userId,
        recipientName: recipient.name,
        rewardUsdt: Number(rewardText),
        ledgerId: input.ledgerId,
        recordId: input.recordId,
      },
      error: null,
    };
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      // 并发下另一个请求已经发过同一账目的奖励，按幂等处理。
      return { reward: null, error: null };
    }
    console.error("[账本活动] 奖励发放失败:", {
      ledgerId: input.ledgerId,
      recordId: input.recordId,
      campaignId: campaign.id,
      message: error?.message || error,
    });
    return {
      reward: null,
      error: `活动奖励发放失败：${error?.message || "未知错误"}。账目已保存，请联系超级管理员核对。`,
    };
  }
}

export async function listCampaignRewardGrants(campaignId: number, limit = 100) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const result = await conn.execute(
    `SELECT g.id, g.record_id, g.source_user_id, g.recipient_user_id,
            g.reward_usdt, g.reward_kind, g.recipient_kind, g.note, g.created_at,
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
    rewardKind: row.reward_kind as RewardKind,
    recipientKind: row.recipient_kind as RecipientKind,
    note: String(row.note || ""),
    createdAt: String(row.created_at || ""),
  }));
}

export async function getCampaignOverview() {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const [ledgerStats, rewardStats] = await Promise.all([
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
  ]);
  const ledgerRow = rowsOf(ledgerStats)[0] || {};
  const rewardRow = rowsOf(rewardStats)[0] || {};
  return {
    activeLedgerCount: Number(ledgerRow.active_ledger_count || 0),
    activeCampaignCount: Number(ledgerRow.active_campaign_count || 0),
    totalRewardedUsdt: toNumber(rewardRow.total_rewarded_usdt, 0),
    todayRewardedUsdt: toNumber(rewardRow.today_rewarded_usdt, 0),
    grantCount: Number(rewardRow.grant_count || 0),
  };
}
