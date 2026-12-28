import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import {
  adminListEthClaimUserClaims,
  adminListEthClaimUsers,
  adminRevertEthClaimSale,
  adminSellEthClaim,
  adminSetEthClaimUserMinEntryBps,
  createEthClaim,
  getEthClaimAdminState,
  getEthClaimDetail,
  getEthClaimOverview,
  getEthClaimTimeDaily,
  listEthClaimEntries,
  listEthClaims,
  payEthClaim,
  requireEthClaimAdmin,
  runEthClaimSettlement,
  saveEthClaimConfig,
  sellAllEthClaims,
  sellEthClaim,
  withdrawEthClaim,
  adminAddEthClaimManualTime,
  adminRevertEthClaimManualTime,
} from "./eth-claim";

const amountSchema = z.union([z.string().max(32), z.number()]);

export const ethClaimRouter = router({
  /** 认领首页：现价、参数（公开部分）、钱包余额、我的认领统计 */
  overview: protectedProcedure.query(({ ctx }) => getEthClaimOverview(ctx.user)),

  listClaims: protectedProcedure
    .input(z.object({ status: z.string().max(16).nullable().optional() }))
    .query(({ ctx, input }) => listEthClaims(ctx.user, { status: input.status ?? null })),

  getClaim: protectedProcedure
    .input(z.object({ claimId: z.number().int().positive() }))
    .query(({ ctx, input }) => getEthClaimDetail(ctx.user, { claimId: input.claimId })),

  create: protectedProcedure
    .input(z.object({ qty: z.number().int().min(1).max(100000), tier: z.enum(["standard", "experience"]), symbol: z.enum(["ETH", "SOL"]).optional(), entryBps: z.number().int().min(100).max(10000).optional().nullable() }))
    .mutation(({ ctx, input }) => createEthClaim(ctx.user, input)),

  pay: protectedProcedure
    .input(z.object({ claimId: z.number().int().positive(), amount: amountSchema }))
    .mutation(({ ctx, input }) => payEthClaim(ctx.user, input)),

  sell: protectedProcedure
    .input(z.object({ claimId: z.number().int().positive() }))
    .mutation(({ ctx, input }) => sellEthClaim(ctx.user, input)),

  /** 一键平仓：按市价卖出全部持仓。 */
  sellAll: protectedProcedure
    .input(z.object({ symbol: z.enum(["ETH", "SOL"]).optional() }))
    .mutation(({ ctx, input }) => sellAllEthClaims(ctx.user, input)),

  withdraw: protectedProcedure
    .input(z.object({ claimId: z.number().int().positive(), amount: amountSchema }))
    .mutation(({ ctx, input }) => withdrawEthClaim(ctx.user, input)),

  entries: protectedProcedure
    .input(z.object({ claimId: z.number().int().positive().nullable().optional() }))
    .query(({ ctx, input }) => listEthClaimEntries(ctx.user, { claimId: input.claimId ?? null })),

  /** 时间元每日明细：共欠多少 + 每天 公司贷给 / 已付 / 剩余 */
  timeDaily: protectedProcedure
    .input(z.object({ claimId: z.number().int().positive() }))
    .query(({ ctx, input }) => getEthClaimTimeDaily(ctx.user, { claimId: input.claimId })),

  /** 管理员：完整参数、行情源状态、结算记录、风控统计 */
  adminState: protectedProcedure.query(async ({ ctx }) => {
    await requireEthClaimAdmin(ctx.user);
    return getEthClaimAdminState(ctx.user);
  }),

  saveConfig: protectedProcedure
    .input(z.object({ config: z.unknown() }))
    .mutation(async ({ ctx, input }) => {
      const access = await requireEthClaimAdmin(ctx.user);
      const config = await saveEthClaimConfig(input.config, access.userId);
      return { success: true as const, config };
    }),

  /** 管理员：用户列表（最低首付设置 + 持有汇总） */
  adminUsers: protectedProcedure.query(({ ctx }) => adminListEthClaimUsers(ctx.user)),

  adminSetUserMinEntry: protectedProcedure
    .input(z.object({ userId: z.number().int().positive(), minEntryBps: z.number().int().min(100).max(10000).nullable() }))
    .mutation(({ ctx, input }) => adminSetEthClaimUserMinEntryBps(ctx.user, { targetUserId: input.userId, minEntryBps: input.minEntryBps })),

  /** 管理员：查看某用户订单 */
  adminUserClaims: protectedProcedure
    .input(z.object({ userId: z.number().int().positive(), status: z.string().max(16).nullable().optional() }))
    .query(({ ctx, input }) => adminListEthClaimUserClaims(ctx.user, { userId: input.userId, status: input.status ?? null })),

  /** 管理员：代客户卖出 */
  adminSell: protectedProcedure
    .input(z.object({ claimId: z.number().int().positive() }))
    .mutation(({ ctx, input }) => adminSellEthClaim(ctx.user, input)),

  /** 管理员：撤回自己代卖的订单 */
  adminRevertSale: protectedProcedure
    .input(z.object({ claimId: z.number().int().positive() }))
    .mutation(({ ctx, input }) => adminRevertEthClaimSale(ctx.user, input)),

  /** 管理员：为用户创建手工单（增加时间元） */
  adminAddManual: protectedProcedure
    .input(z.object({ claimId: z.number().int().positive(), date: z.string().max(10).nullable().optional(), amount: z.number().positive(), note: z.string().max(500).nullable().optional() }))
    .mutation(({ ctx, input }) => adminAddEthClaimManualTime(ctx.user, input)),

  /** 管理员：撤回手工单 */
  adminRevertManual: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(({ ctx, input }) => adminRevertEthClaimManualTime(ctx.user, input)),

  runSettlement: protectedProcedure
    .input(z.object({ force: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      await requireEthClaimAdmin(ctx.user);
      return runEthClaimSettlement({ force: Boolean(input.force) });
    }),
});
