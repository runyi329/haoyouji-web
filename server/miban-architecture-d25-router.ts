import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { d25CommandSchema, d25WorklistSchema, type D25Command, type D25Worklist } from "../shared/miban-architecture-d25";
import type { SettlementActor } from "./miban-settlement";
import type { D25Receipt } from "./miban-architecture-d25";
export type D25Handlers = {
  d25List(actor: SettlementActor, input: { supplierId: number; id: string }, administrator: boolean): Promise<D25Worklist>;
  d25Command(actor: SettlementActor, input: D25Command, administrator: boolean): Promise<D25Receipt>;
};
export function createD25Procedures(s: D25Handlers) {
  return {
    adminWorklist: mibanProtectedProcedure.input(d25WorklistSchema).query(({ ctx, input }) => s.d25List(ctx.user, input, true)),
    myWorklist: mibanProtectedProcedure.input(d25WorklistSchema).query(({ ctx, input }) => s.d25List(ctx.user, input, false)),
    adminWorkCommand: mibanProtectedProcedure.input(d25CommandSchema).mutation(({ ctx, input }) => s.d25Command(ctx.user, input, true)),
    myWorkCommand: mibanProtectedProcedure.input(d25CommandSchema).mutation(({ ctx, input }) => s.d25Command(ctx.user, input, false)),
  };
}
/** Type-only scoped client root uses the same mounted runtime namespace/provider. */
export function createD25FeatureRoot(s: D25Handlers) {
  return router({ mibanSettlementStatements: router(createD25Procedures(s)) });
}
export type D25FeatureRoot = ReturnType<typeof createD25FeatureRoot>;
