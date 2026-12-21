import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDbConnection } from "./db";
import {
  assertCampaignSuperAdmin,
  createLedgerRewardCampaign,
  getCampaignOverview,
  listCampaignLedgers,
  listCampaignRewardGrants,
  listLedgerRewardCampaigns,
  setLedgerRewardCampaignStatus,
  updateLedgerRewardCampaign,
} from "./ledger-reward-campaigns";

async function listRealMembers(ledgerId: number) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const result = await conn.execute(
    `SELECT m.userId, m.role, m.nickname, u.name, u.username, u.avatar
     FROM ledger_members m
     LEFT JOIN users u ON u.id = m.userId
     WHERE m.ledgerId = ? AND m.member_type = 'real' AND m.userId > 0
     ORDER BY FIELD(m.role, 'owner', 'admin', 'member', 'funder', 'employee', 'client'), m.id`,
    [ledgerId],
  );
  const rows = (result as any)?.[0];
  return (Array.isArray(rows) ? rows : []).map((row: any) => ({
    userId: Number(row.userId),
    role: String(row.role || "member"),
    nickname: row.nickname ? String(row.nickname) : null,
    name: row.name ? String(row.name) : null,
    username: row.username ? String(row.username) : null,
    avatar: row.avatar ? String(row.avatar) : null,
  }));
}

export const ledgerRewardCampaignRouter = router({
  overview: protectedProcedure.query(async ({ ctx }) => {
    assertCampaignSuperAdmin(ctx.user.role);
    return await getCampaignOverview();
  }),

  listLedgers: protectedProcedure
    .input(z.object({ query: z.string().trim().max(50).optional() }))
    .query(async ({ ctx, input }) => {
      assertCampaignSuperAdmin(ctx.user.role);
      return await listCampaignLedgers(input.query);
    }),

  listForLedger: protectedProcedure
    .input(z.object({ ledgerId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      assertCampaignSuperAdmin(ctx.user.role);
      return await listLedgerRewardCampaigns(input.ledgerId);
    }),

  members: protectedProcedure
    .input(z.object({ ledgerId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      assertCampaignSuperAdmin(ctx.user.role);
      return await listRealMembers(input.ledgerId);
    }),

  listGrants: protectedProcedure
    .input(z.object({
      campaignId: z.number().int().positive(),
      limit: z.number().int().min(1).max(500).optional().default(100),
    }))
    .query(async ({ ctx, input }) => {
      assertCampaignSuperAdmin(ctx.user.role);
      return await listCampaignRewardGrants(input.campaignId, input.limit);
    }),

  create: protectedProcedure
    .input(z.object({
      ledgerId: z.number().int().positive(),
      name: z.string().trim().min(1, "请填写活动名称").max(80, "活动名称不能超过80个字"),
      rewardKind: z.enum(["fixed", "percentage"]),
      recipientKind: z.enum(["recorder", "designated", "random"]),
      fixedAmountUsdt: z.number().positive().max(1000000).optional().nullable(),
      percentage: z.number().positive().max(100).optional().nullable(),
      noImagePercentage: z.number().min(0).max(100).optional().nullable(),
      designatedUserId: z.number().int().positive().optional().nullable(),
      shares: z.array(z.object({
        userId: z.number().int().positive(),
        percent: z.number().int().min(1).max(100),
      })).max(50).optional().nullable(),
      triggerType: z.enum(["income", "all"]).optional().default("income"),
      backfillReward: z.boolean().optional().default(false),
    }))
    .mutation(async ({ ctx, input }) => {
      assertCampaignSuperAdmin(ctx.user.role);
      return await createLedgerRewardCampaign({
        ledgerId: input.ledgerId,
        name: input.name,
        rewardKind: input.rewardKind,
        recipientKind: input.recipientKind,
        fixedAmountUsdt: input.fixedAmountUsdt,
        percentage: input.percentage,
        noImagePercentage: input.noImagePercentage,
        designatedUserId: input.designatedUserId,
        shares: input.shares,
        triggerType: input.triggerType,
        backfillReward: input.backfillReward,
        createdBy: ctx.user.id,
      });
    }),

  update: protectedProcedure
    .input(z.object({
      campaignId: z.number().int().positive(),
      name: z.string().trim().min(1, "请填写活动名称").max(80, "活动名称不能超过80个字").optional(),
      rewardKind: z.enum(["fixed", "percentage"]).optional(),
      fixedAmountUsdt: z.number().positive().max(1000000).optional().nullable(),
      percentage: z.number().positive().max(100).optional().nullable(),
      noImagePercentage: z.number().min(0).max(100).optional().nullable(),
      recipientKind: z.enum(["recorder", "designated", "random"]).optional(),
      designatedUserId: z.number().int().positive().optional().nullable(),
      shares: z.array(z.object({
        userId: z.number().int().positive(),
        percent: z.number().int().min(1).max(100),
      })).max(50).optional().nullable(),
      triggerType: z.enum(["income", "all"]).optional(),
      backfillReward: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      assertCampaignSuperAdmin(ctx.user.role);
      return await updateLedgerRewardCampaign({
        ...input,
        createdBy: ctx.user.id,
      });
    }),

  setStatus: protectedProcedure
    .input(z.object({
      campaignId: z.number().int().positive(),
      status: z.enum(["active", "paused", "ended"]),
    }))
    .mutation(async ({ ctx, input }) => {
      assertCampaignSuperAdmin(ctx.user.role);
      return await setLedgerRewardCampaignStatus(input.campaignId, input.status);
    }),
});
