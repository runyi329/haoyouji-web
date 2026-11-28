import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { d18ScopeSchema, d18RefreshSchema, d18ResponsibilitySchema, d18ActionSchema, d18PlatformSchema } from "../shared/miban-architecture-d18";
import { createMibanD18Service, type D18Dependencies } from "./miban-architecture-d18";
export function createMibanD18Router(deps: D18Dependencies = {}) {
  const service = createMibanD18Service(deps);
  return router({
    workspace: mibanProtectedProcedure.input(d18ScopeSchema).query(({ ctx, input }) => service.workspace(ctx.user, input)),
    refresh: mibanProtectedProcedure.input(d18RefreshSchema).mutation(({ ctx, input }) => service.refresh(ctx.user, input)),
    saveResponsibility: mibanProtectedProcedure.input(d18ResponsibilitySchema).mutation(({ ctx, input }) => service.saveResponsibility(ctx.user, input)),
    act: mibanProtectedProcedure.input(d18ActionSchema).mutation(({ ctx, input }) => service.act(ctx.user, input)),
    platform: mibanProtectedProcedure.input(d18PlatformSchema).query(({ ctx, input }) => service.platform(ctx.user, input)),
  });
}
export const mibanD18Router = createMibanD18Router();
