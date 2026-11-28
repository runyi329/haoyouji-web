import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { d15HistorySchema, d15SubmitSchema, d15ReviewSchema, d15SkuCheckSchema, d15RequestStatusSchema } from "../shared/miban-architecture-d15";
import { getD15History, submitD15Proposal, reviewD15Proposal, checkD15Sku, getD15RequestStatus } from "./miban-architecture-d15";
export const mibanD15Router = router({
  history: mibanProtectedProcedure.input(d15HistorySchema).query(({ ctx, input }) => getD15History(ctx.user, input)),
  requestStatus: mibanProtectedProcedure.input(d15RequestStatusSchema).query(({ ctx, input }) => getD15RequestStatus(ctx.user, input)),
  submit: mibanProtectedProcedure.input(d15SubmitSchema).mutation(({ ctx, input }) => submitD15Proposal(ctx.user, input)),
  review: mibanProtectedProcedure.input(d15ReviewSchema).mutation(({ ctx, input }) => reviewD15Proposal(ctx.user, input)),
  checkSku: mibanProtectedProcedure.input(d15SkuCheckSchema).mutation(({ ctx, input }) => checkD15Sku(ctx.user, input)),
});
