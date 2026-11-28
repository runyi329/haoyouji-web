import { router, publicProcedure } from "./_core/trpc";
import { d41CartScopeInput, d41CartRemoveInput, d41CartAddInput, d41CartList, d41CartAdd, d41CartRemove, d41CartClear, d41CartMigrate } from "./miban-architecture-d41-cart";

export const mibanD41CartRouter = router({
  list: publicProcedure.input(d41CartScopeInput).query(({ ctx }) => d41CartList(ctx)),
  addBatch: publicProcedure.input(d41CartAddInput).mutation(({ ctx, input }) => d41CartAdd(ctx, input)),
  remove: publicProcedure.input(d41CartRemoveInput).mutation(({ ctx, input }) => d41CartRemove(ctx, input.id)),
  clear: publicProcedure.input(d41CartScopeInput).mutation(({ ctx }) => d41CartClear(ctx)),
  claimAnonymous: publicProcedure.mutation(({ ctx }) => d41CartMigrate(ctx)),
});
