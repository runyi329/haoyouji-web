import { publicProcedure } from "./_core/trpc";
import { assertMibanD09RawRequestScope } from "./miban-architecture-d09-boundary";

/** Pre-parser selection boundary only. concat with existing protectedProcedure
 * retains login/block checks; current actor/member/resource checks stay in services. */
export const mibanD09ScopeProcedure = publicProcedure.use(async ({ getRawInput, next }) => {
  assertMibanD09RawRequestScope(await getRawInput());
  return next();
});
