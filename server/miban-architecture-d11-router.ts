import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { d11SaveSchema, d11ScopeSchema } from "../shared/miban-architecture-d11-capabilities";
import { createD11CapabilitiesService } from "./miban-architecture-d11-capabilities";
export function createD11CapabilitiesRouter(deps: Parameters<typeof createD11CapabilitiesService>[0] = {}) {
  const service = createD11CapabilitiesService(deps);
  return router({
    my: mibanProtectedProcedure.input(d11ScopeSchema).query(({ ctx, input }) => service.my(ctx.user, input)),
    list: mibanProtectedProcedure.input(d11ScopeSchema).query(({ ctx, input }) => service.list(ctx.user, input)),
    save: mibanProtectedProcedure.input(d11SaveSchema).mutation(({ ctx, input }) => service.save(ctx.user, input)),
  });
}
export const mibanD11CapabilitiesRouter = createD11CapabilitiesRouter();
