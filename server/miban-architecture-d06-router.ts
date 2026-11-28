import { publicProcedure, router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { createD06Service } from "./miban-architecture-d06";
import * as C from "../shared/miban-architecture-d06";
export function createD06Router(dependencies: Parameters<typeof createD06Service>[0] = {}) {
  const service = createD06Service(dependencies);
  return router({
    workspace: mibanProtectedProcedure.input(C.d06SupplierInput).query(({ ctx, input }) => service.workspace(ctx.user, input)),
    invite: mibanProtectedProcedure.input(C.d06InvitationInput).mutation(({ ctx, input }) => service.invite(ctx.user, input)),
    requestChange: mibanProtectedProcedure.input(C.d06ChangeInput).mutation(({ ctx, input }) => service.requestChange(ctx.user, input)),
    reviewChange: mibanProtectedProcedure.input(C.d06ReviewInput).mutation(({ ctx, input }) => service.reviewChange(ctx.user, input)),
    publicDisclosure: publicProcedure.input(C.d06SupplierInput).query(({ input }) => service.publicDisclosure(input)),
    createRuleDraft: mibanProtectedProcedure.input(C.d06RuleDraftInput).mutation(({ ctx, input }) => service.createRuleDraft(ctx.user, input)),
    ruleAction: mibanProtectedProcedure.input(C.d06RuleActionInput).mutation(({ ctx, input }) => service.ruleAction(ctx.user, input)),
    rules: publicProcedure.input(C.d06RuleSearchInput).query(({ input }) => service.rules(null, input)),
    adminRules: mibanProtectedProcedure.input(C.d06RuleSearchInput).query(({ ctx, input }) => service.rules(ctx.user, input, true)),
    download: publicProcedure.input(C.d06RuleIdInput).query(({ input }) => service.download(input)),
    accept: mibanProtectedProcedure.input(C.d06AcceptanceInput).mutation(({ ctx, input }) => service.accept(ctx.user, input)),
    recordOffline: mibanProtectedProcedure.input(C.d06OfflineInput).mutation(({ ctx, input }) => service.recordOffline(ctx.user, input)),
    addOpinion: mibanProtectedProcedure.input(C.d06OpinionInput).mutation(({ ctx, input }) => service.addOpinion(ctx.user, input)),
    opinions: mibanProtectedProcedure.query(({ ctx }) => service.opinions(ctx.user)),
    replyOpinion: mibanProtectedProcedure.input(C.d06ReplyInput).mutation(({ ctx, input }) => service.replyOpinion(ctx.user, input)),
  });
}
export const mibanD06Router = createD06Router();
