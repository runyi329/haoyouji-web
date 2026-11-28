import { router } from "./_core/trpc";
import { mibanProtectedProcedure as p } from "./miban-execution-identity";
import { d40Access, d40Handle, d40PolicySave, d40Scope, d40Submit, d40TicketList, d40TicketScope } from "../shared/miban-architecture-d40-privacy";
import { createD40PrivacyService } from "./miban-architecture-d40-privacy";
export function createD40PrivacyRouter(deps: Parameters<typeof createD40PrivacyService>[0] = {}) {
  const s = createD40PrivacyService(deps);
  return router({
    policy: p.input(d40Scope).query(({ ctx, input }) => s.readPolicy(ctx.user, input)),
    savePolicy: p.input(d40PolicySave).mutation(({ ctx, input }) => s.savePolicy(ctx.user, input)),
    view: p.input(d40Access).mutation(({ ctx, input }) => s.view(ctx.user, input)),
    export: p.input(d40Access).mutation(({ ctx, input }) => s.export(ctx.user, input)),
    logs: p.input(d40Scope).query(({ ctx, input }) => s.logs(ctx.user, input)),
    submit: p.input(d40Submit).mutation(({ ctx, input }) => s.submit(ctx.user, input)),
    list: p.input(d40TicketList).query(({ ctx, input }) => s.list(ctx.user, input)),
    detail: p.input(d40TicketScope).query(({ ctx, input }) => s.detail(ctx.user, input)),
    handle: p.input(d40Handle).mutation(({ ctx, input }) => s.handle(ctx.user, input)),
  });
}
export const mibanD40PrivacyRouter = createD40PrivacyRouter();
