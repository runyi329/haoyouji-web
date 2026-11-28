import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { d10PlanInputSchema, d10SaveSchema } from "../shared/miban-architecture-d10";
import { createMibanD10Service } from "./miban-architecture-d10";

export function createMibanD10Router(deps: Parameters<typeof createMibanD10Service>[0] = {}) {
  const service = createMibanD10Service(deps);
  return router({
    detail: mibanProtectedProcedure.input(d10PlanInputSchema).query(({ ctx, input }) => service.detail(ctx.user, input.supplierId)),
    myStatus: mibanProtectedProcedure.input(d10PlanInputSchema).query(({ ctx, input }) => service.myStatus(ctx.user, input.supplierId)),
    result: mibanProtectedProcedure.input(d10PlanInputSchema.extend({ requestId: d10SaveSchema.shape.requestId })).query(({ ctx, input }) => service.result(ctx.user, input.supplierId, input.requestId)),
    save: mibanProtectedProcedure.input(d10SaveSchema).mutation(({ ctx, input }) => service.save(ctx.user, input)),
  });
}
export const mibanD10Router = createMibanD10Router();
