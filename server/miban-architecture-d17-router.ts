import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { d17HistoryInputSchema, d17OrderInputSchema } from "../shared/miban-architecture-d17";
import { createD17ArchiveService } from "./miban-architecture-d17";

export function createD17ArchiveRouter(dependencies: Parameters<typeof createD17ArchiveService>[0] = {}) {
  const service = createD17ArchiveService(dependencies);
  return router({
    history: mibanProtectedProcedure.input(d17HistoryInputSchema).query(({ ctx, input }) => service.history(ctx.user, input)),
    orderArchive: mibanProtectedProcedure.input(d17OrderInputSchema).query(({ ctx, input }) => service.orderArchive(ctx.user, input)),
  });
}
export const mibanD17ArchiveRouter = createD17ArchiveRouter();
