import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import {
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

  runSettlement: protectedProcedure
    .input(z.object({ force: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      await requireEthClaimAdmin(ctx.user);
      return runEthClaimSettlement({ force: Boolean(input.force) });
    }),
});
