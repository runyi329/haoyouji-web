import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { mibanD39ReorderInput } from "../shared/miban-architecture-d39-reorder";
import { getMibanD39ReorderDraft } from "./miban-architecture-d39-reorder";

/** Root mount: mibanReorder. Query only; never submits a payment or creates tables. */
export const mibanD39ReorderRouter = router({
  draft: mibanProtectedProcedure.input(mibanD39ReorderInput)
    .query(({ ctx, input }) => getMibanD39ReorderDraft(ctx.user, input)),
});
