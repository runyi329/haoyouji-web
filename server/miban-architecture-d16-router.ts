import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { inventoryScopeSchema } from "../shared/miban-inventory";
import { d16CountInputSchema, d16PermitInputSchema } from "../shared/miban-architecture-d16-stock-readiness";
import { createMibanD16Service } from "./miban-architecture-d16-service";
import type { MibanInventoryDependencies } from "./miban-inventory";
export function createMibanD16Router(dependencies: MibanInventoryDependencies = {}) {
  const service = createMibanD16Service(dependencies);
  return router({
    catalog: mibanProtectedProcedure.input(inventoryScopeSchema).query(({ ctx, input }) => service.catalog(ctx.user, input)),
    recordCount: mibanProtectedProcedure.input(d16CountInputSchema).mutation(({ ctx, input }) => service.recordCount(ctx.user, input)),
    platformPermitUnlimited: mibanProtectedProcedure.input(d16PermitInputSchema).mutation(({ ctx, input }) => service.platformPermitUnlimited(ctx.user, input)),
  });
}
export const mibanD16Router = createMibanD16Router();
