import { z } from "zod";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { createD27LogisticsEvidenceService, type D27Dependencies } from "./miban-architecture-d27-logistics-evidence";
import { d27ScopeSchema, d27EvidenceSchema, d27ReviewSchema } from "../shared/miban-architecture-d27-logistics";
export function createD27LogisticsEvidenceRouter(dependencies: D27Dependencies = {}) {
  const service = createD27LogisticsEvidenceService(dependencies);
  return router({
    status: mibanProtectedProcedure.input(d27ScopeSchema).query(({ ctx, input }) => service.status({ id: ctx.user.id }, input)),
    register: mibanProtectedProcedure.input(d27EvidenceSchema).mutation(({ ctx, input }) => service.register({ id: ctx.user.id }, input)),
    review: mibanProtectedProcedure.input(d27ReviewSchema).mutation(({ ctx, input }) => service.review({ id: ctx.user.id }, input)),
    requestResult: mibanProtectedProcedure.input(z.object({ requestId: z.string().uuid() }).strict()).query(({ ctx, input }) => service.requestResult({ id: ctx.user.id }, input.requestId)),
  });
}
export const d27LogisticsEvidenceRouter = createD27LogisticsEvidenceRouter();
