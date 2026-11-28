import { d03CommandResultSchema } from "../shared/miban-architecture-d03-command";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { inventoryScopeSchema, inventoryStockInputSchema, inventoryRuleInputSchema, inventoryGrantInputSchema, inventoryAuditsInputSchema } from "../shared/miban-inventory";
import { createMibanInventoryService, type MibanInventoryDependencies } from "./miban-inventory";
export function createMibanInventoryRouter(dependencies: MibanInventoryDependencies = {}) {
  const service = createMibanInventoryService(dependencies);
  return router({
    requestResult: mibanProtectedProcedure.input(d03CommandResultSchema).query(({ ctx, input }) => service.requestResult(ctx.user, input)),
    catalog: mibanProtectedProcedure.input(inventoryScopeSchema).query(({ ctx, input }) => service.catalog(ctx.user, input)),
    permissions: mibanProtectedProcedure.input(inventoryScopeSchema).query(({ ctx, input }) => service.permissions(ctx.user, input)),
    adminSavePermissions: mibanProtectedProcedure.input(inventoryGrantInputSchema).mutation(({ ctx, input }) => service.adminSavePermissions(ctx.user, input)),
    updateStock: mibanProtectedProcedure.input(inventoryStockInputSchema).mutation(({ ctx, input }) => service.updateStock(ctx.user, input)),
    saveLowStockRule: mibanProtectedProcedure.input(inventoryRuleInputSchema).mutation(({ ctx, input }) => service.saveLowStockRule(ctx.user, input)),
    audits: mibanProtectedProcedure.input(inventoryAuditsInputSchema).query(({ ctx, input }) => service.audits(ctx.user, input)),
  });
}
export const mibanInventoryRouter = createMibanInventoryRouter();
