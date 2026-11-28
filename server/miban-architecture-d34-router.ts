import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { createMibanD34Service, runMibanD34Cycle, type D34Dependencies } from "./miban-architecture-d34";
import { d34RunSchema, d34DutySchema, d34ClaimSchema, d34MessageSchema, d34RecoverSchema } from "../shared/miban-architecture-d34";
export function createMibanD34Router(deps: D34Dependencies = {}) {
  const service = createMibanD34Service(deps);
  return router({
    status: mibanProtectedProcedure.query(({ ctx }) => service.status(ctx.user)),
    messages: mibanProtectedProcedure.query(({ ctx }) => service.messages(ctx.user)),
    failures: mibanProtectedProcedure.query(({ ctx }) => service.failures(ctx.user)),
    saveDuty: mibanProtectedProcedure.input(d34DutySchema).mutation(({ ctx, input }) => service.saveDuty(ctx.user, input)),
    claimDuty: mibanProtectedProcedure.input(d34ClaimSchema).mutation(({ ctx, input }) => service.claimDuty(ctx.user, input)),
    markRead: mibanProtectedProcedure.input(d34MessageSchema).mutation(({ ctx, input }) => service.markRead(ctx.user, input)),
    recover: mibanProtectedProcedure.input(d34RecoverSchema).mutation(({ ctx, input }) => service.recover(ctx.user, input)),
    run: mibanProtectedProcedure.input(d34RunSchema).mutation(({ ctx, input }) => runMibanD34Cycle({ runId: input.requestId, limit: input.limit, actor: ctx.user }, deps)),
  });
}
