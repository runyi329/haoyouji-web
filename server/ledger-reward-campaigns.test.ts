import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDbConnection: vi.fn(),
  withGlobalWalletTransaction: vi.fn(),
  fundingAmountText: vi.fn((value: number) => value.toFixed(8)),
}));

vi.mock("./db", () => ({ getDbConnection: mocks.getDbConnection }));
vi.mock("./wallet-funding-guard", () => ({
  withGlobalWalletTransaction: mocks.withGlobalWalletTransaction,
  fundingAmountText: mocks.fundingAmountText,
}));

import {
  createLedgerRewardCampaign,
  grantLedgerRewardForRecord,
  listCampaignLedgers,
  listCampaignRewardGrants,
  setLedgerRewardCampaignStatus,
} from "./ledger-reward-campaigns";

const campaignRow = (overrides: Record<string, any> = {}) => ({
  id: 9,
  ledger_id: 37,
  name: "记账奖励",
  reward_kind: "fixed",
  recipient_kind: "recorder",
  fixed_amount_usdt: "1.000000000000000000",
  percentage: null,
  designated_user_id: null,
  trigger_type: "income",
  status: "active",
  created_by: 870413,
  created_at: "2026-12-14 12:00:00",
  updated_at: "2026-12-14 12:00:00",
  ...overrides,
});

function campaignConn(row: any = campaignRow()) {
  return {
    execute: vi.fn(async (sql: string, params: any[] = []) => {
      if (/FROM ledgers WHERE id/.test(sql)) return [[{ id: 37, name: "37号账本", type: "custom_aa", ownerId: 870413, isArchived: 0 }]];
      if (/SELECT m\.userId/.test(sql)) return [[{ userId: 99, name: "邵艳红" }]];
      if (/FROM ledger_members[\s\S]*member_type = 'real'/.test(sql)) return [[{ id: 1 }]];
      if (/FROM users WHERE id/.test(sql)) return [[{ name: "胡大叔" }]];
      if (/FROM ledger_reward_campaigns[\s\S]*status = 'active'/.test(sql)) return [[row]];
      if (/FROM ledger_reward_campaigns WHERE id/.test(sql)) return [[row]];
      if (/INSERT INTO ledger_reward_campaigns/.test(sql)) return [{ insertId: 9 }];
      if (/UPDATE ledger_reward_campaigns/.test(sql)) return [{ affectedRows: 1 }];
      if (/FROM ledger_reward_grants g/.test(sql)) {
        return [[{
          id: 1, record_id: 100, source_user_id: 870413, recipient_user_id: 870413,
          reward_usdt: "1.00000000", reward_kind: "fixed", recipient_kind: "recorder",
          note: "[活动奖励] 记账奖励 · 账本#37 · 账目#100", created_at: "2026-12-14 12:01:00",
          source_user_name: "胡大叔", source_user_username: "jiang", recipient_user_name: "胡大叔", recipient_user_username: "jiang",
        }]];
      }
      throw new Error(`Unexpected SQL: ${sql} ${JSON.stringify(params)}`);
    }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fundingAmountText.mockImplementation((value: number) => value.toFixed(8));
});

describe("ledger reward campaigns", () => {
  it("创建固定奖励活动并按指定账本返回", async () => {
    const conn = campaignConn();
    mocks.getDbConnection.mockResolvedValue(conn);

    const campaign = await createLedgerRewardCampaign({
      ledgerId: 37,
      name: "记账奖励",
      rewardKind: "fixed",
      recipientKind: "recorder",
      fixedAmountUsdt: 1,
      triggerType: "income",
      createdBy: 870413,
    });

    expect(campaign.id).toBe(9);
    expect(campaign.fixedAmountUsdt).toBe(1);
    const insert = conn.execute.mock.calls.find(([sql]) => /INSERT INTO ledger_reward_campaigns/.test(sql));
    expect(insert?.[1]).toEqual([37, "记账奖励", "fixed", "recorder", 1, null, null, "income", 870413]);
  });

  it("同一账本已有进行中活动时返回冲突，不重复创建", async () => {
    const conn = campaignConn();
    conn.execute.mockImplementation(async (sql: string) => {
      if (/FROM ledgers WHERE id/.test(sql)) return [[{ id: 37, isArchived: 0 }]];
      if (/INSERT INTO ledger_reward_campaigns/.test(sql)) {
        const error: any = new Error("Duplicate entry");
        error.code = "ER_DUP_ENTRY";
        throw error;
      }
      return [[]];
    });
    mocks.getDbConnection.mockResolvedValue(conn);

    await expect(createLedgerRewardCampaign({
      ledgerId: 37,
      name: "重复活动",
      rewardKind: "fixed",
      recipientKind: "recorder",
      fixedAmountUsdt: 1,
      createdBy: 870413,
    })).rejects.toThrow("该账本已有进行中的活动");
  });

  it("指定收款人必须是账本真实成员", async () => {
    const conn = campaignConn();
    conn.execute.mockImplementation(async (sql: string) => {
      if (/FROM ledgers WHERE id/.test(sql)) return [[{ id: 37, isArchived: 0 }]];
      if (/FROM ledger_members[\s\S]*member_type = 'real'/.test(sql)) return [[]];
      return [[]];
    });
    mocks.getDbConnection.mockResolvedValue(conn);

    await expect(createLedgerRewardCampaign({
      ledgerId: 37,
      name: "指定奖励",
      rewardKind: "fixed",
      recipientKind: "designated",
      fixedAmountUsdt: 1,
      designatedUserId: 123,
      createdBy: 870413,
    })).rejects.toThrow("指定收款人必须是该账本的真实成员");
  });

  it("固定奖励发给记账人，并在同一钱包事务内写奖励流水和钱包入账", async () => {
    const conn = campaignConn();
    mocks.getDbConnection.mockResolvedValue(conn);
    const txExecute = vi.fn(async (sql: string, params: any[] = []) => {
      if (/SELECT id FROM ledger_reward_grants/.test(sql)) return [[]];
      if (/INSERT INTO ledger_reward_grants/.test(sql)) return [{ insertId: 1 }];
      if (/INSERT INTO af_manual_balances/.test(sql)) return [{ insertId: 2 }];
      throw new Error(`Unexpected tx SQL: ${sql} ${JSON.stringify(params)}`);
    });
    mocks.withGlobalWalletTransaction.mockImplementation(async (_userId: number, work: any) => work({ execute: txExecute }));

    const result = await grantLedgerRewardForRecord({
      ledgerId: 37,
      recordId: 100,
      sourceUserId: 870413,
      recordType: "income",
      recordAmount: 500,
    });

    expect(result.error).toBeNull();
    expect(result.reward).toMatchObject({
      campaignId: 9,
      recipientUserId: 870413,
      rewardUsdt: 1,
      recordId: 100,
    });
    expect(mocks.withGlobalWalletTransaction).toHaveBeenCalledWith(870413, expect.any(Function));
    const grantInsert = txExecute.mock.calls.find(([sql]) => /INSERT INTO ledger_reward_grants/.test(sql));
    expect(grantInsert?.[1]?.slice(0, 6)).toEqual([9, 37, 100, 870413, 870413, "1.00000000"]);
    const walletInsert = txExecute.mock.calls.find(([sql]) => /INSERT INTO af_manual_balances/.test(sql));
    expect(walletInsert?.[1]).toEqual([37, 870413, "1.00000000", "[活动奖励] 记账奖励 · 账本#37 · 账目#100"]);
  });

  it("百分比奖励按收入金额计算并向下截断到8位小数", async () => {
    const conn = campaignConn(campaignRow({
      reward_kind: "percentage",
      fixed_amount_usdt: null,
      percentage: "10.000000",
    }));
    mocks.getDbConnection.mockResolvedValue(conn);
    const txExecute = vi.fn(async (sql: string) => {
      if (/SELECT id FROM ledger_reward_grants/.test(sql)) return [[]];
      return [{ insertId: 1 }];
    });
    mocks.withGlobalWalletTransaction.mockImplementation(async (_userId: number, work: any) => work({ execute: txExecute }));

    const result = await grantLedgerRewardForRecord({
      ledgerId: 37,
      recordId: 101,
      sourceUserId: 870413,
      recordType: "income",
      recordAmount: 123.456789,
    });

    expect(result.reward?.rewardUsdt).toBe(12.3456789);
  });

  it("仅收入账目活动不会对支出账目发奖励", async () => {
    const conn = campaignConn();
    mocks.getDbConnection.mockResolvedValue(conn);

    const result = await grantLedgerRewardForRecord({
      ledgerId: 37,
      recordId: 102,
      sourceUserId: 870413,
      recordType: "expense",
      recordAmount: 500,
    });

    expect(result).toEqual({ reward: null, error: null });
    expect(mocks.withGlobalWalletTransaction).not.toHaveBeenCalled();
  });

  it("同一账目已有奖励时幂等跳过，不重复写钱包", async () => {
    const conn = campaignConn();
    mocks.getDbConnection.mockResolvedValue(conn);
    const txExecute = vi.fn(async (sql: string) => {
      if (/SELECT id FROM ledger_reward_grants/.test(sql)) return [[{ id: 1 }]];
      return [{ insertId: 1 }];
    });
    mocks.withGlobalWalletTransaction.mockImplementation(async (_userId: number, work: any) => work({ execute: txExecute }));

    const result = await grantLedgerRewardForRecord({
      ledgerId: 37,
      recordId: 103,
      sourceUserId: 870413,
      recordType: "income",
      recordAmount: 500,
    });

    expect(result).toEqual({ reward: null, error: null });
    expect(txExecute.mock.calls.some(([sql]) => /INSERT INTO af_manual_balances/.test(sql))).toBe(false);
  });

  it("随机奖励只从真实成员中选择", async () => {
    const conn = campaignConn(campaignRow({ recipient_kind: "random" }));
    mocks.getDbConnection.mockResolvedValue(conn);
    mocks.withGlobalWalletTransaction.mockImplementation(async (_userId: number, work: any) => work({
      execute: vi.fn(async (sql: string) => /SELECT id FROM ledger_reward_grants/.test(sql) ? [[]] : [{ insertId: 1 }]),
    }));

    const result = await grantLedgerRewardForRecord({
      ledgerId: 37,
      recordId: 104,
      sourceUserId: 870413,
      recordType: "income",
      recordAmount: 500,
    });

    expect(result.reward?.recipientUserId).toBe(99);
    const randomSql = conn.execute.mock.calls.find(([sql]) => /SELECT m\.userId/.test(sql));
    expect(randomSql?.[0]).toContain("m.member_type = 'real'");
  });

  it("活动管理列表同时返回进行中和已暂停的活动，便于管理员继续", async () => {
    const conn = {
      execute: vi.fn(async (sql: string) => {
        if (!/FROM ledgers l/.test(sql)) throw new Error(`Unexpected SQL: ${sql}`);
        expect(sql).toContain("c2.status IN ('active', 'paused')");
        return [[{
          ledger_id: 37, ledger_name: "37号账本", ledger_type: "custom_aa",
          owner_id: 870413, owner_name: "胡大叔", owner_username: "jiang",
          member_count: 19, record_count: 2584,
          campaign_id: 9, campaign_name: "记账奖励", reward_kind: "fixed",
          recipient_kind: "recorder", fixed_amount_usdt: "1.000000000000000000",
          percentage: null, designated_user_id: null, trigger_type: "income",
          status: "paused", total_rewarded_usdt: "2.000000000000000000",
          grant_count: 2, last_reward_at: "2026-12-14 12:00:00",
        }]];
      }),
    };
    mocks.getDbConnection.mockResolvedValue(conn);

    const rows = await listCampaignLedgers("37");

    expect(rows).toHaveLength(1);
    expect(rows[0].activeCampaign?.status).toBe("paused");
    expect(rows[0].activeCampaign?.grantCount).toBe(2);
  });

  it("结束活动后不允许再继续", async () => {
    const conn = campaignConn(campaignRow({ status: "ended" }));
    mocks.getDbConnection.mockResolvedValue(conn);

    await expect(setLedgerRewardCampaignStatus(9, "active")).rejects.toThrow("已结束的活动不能再修改");
  });

  it("奖励明细返回收款人和金额", async () => {
    const conn = campaignConn();
    mocks.getDbConnection.mockResolvedValue(conn);

    const grants = await listCampaignRewardGrants(9, 100);

    expect(grants).toHaveLength(1);
    expect(grants[0]).toMatchObject({
      recordId: 100,
      sourceUserName: "胡大叔",
      recipientUserName: "胡大叔",
      rewardUsdt: 1,
    });
  });
});
