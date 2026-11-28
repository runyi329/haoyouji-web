import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { mibanD09ScopeProcedure } from "./miban-architecture-d09-procedure";
import { createMibanD38DiscoveryService, mibanD38PublishSchema, mibanD38DefaultConnection, mibanD38OwnCancelSchema } from "./miban-architecture-d38-discovery";
import { queueMibanD38InD34Transaction, createMibanD38MessagesService, mibanD38MessagesSchema, mibanD38MarkReadSchema } from "./miban-architecture-d38-notifications";
import { mibanD38SearchSchema, mibanD38SubscriptionTargetSchema, mibanD38SubscriptionSchema } from "../shared/miban-architecture-d38-discovery";
const own = mibanD09ScopeProcedure.concat(mibanProtectedProcedure);
export function createMibanD38DiscoveryRouter(dependencies: Parameters<typeof createMibanD38DiscoveryService>[0] = {}) {
  const service = createMibanD38DiscoveryService({ enqueueD34InTransaction: queueMibanD38InD34Transaction, ...dependencies });
  const messages = createMibanD38MessagesService(dependencies.connection ?? mibanD38DefaultConnection, dependencies.now);
  return router({
    search: mibanD09ScopeProcedure.input(mibanD38SearchSchema).query(({ input }) => service.search(input)),
    ownSubscriptions: own.input(mibanD38MessagesSchema).query(({ ctx, input }) => service.ownSubscriptions(ctx.user, input)),
    cancelOwnSubscription: own.input(mibanD38OwnCancelSchema).mutation(({ ctx, input }) => service.cancelOwnSubscription(ctx.user, input)),
    cancelOwnResult: own.input(mibanD38OwnCancelSchema).query(({ ctx, input }) => service.cancelOwnResult(ctx.user, input)),
    subscription: own.input(mibanD38SubscriptionTargetSchema).query(({ ctx, input }) => service.subscription(ctx.user, input)),
    setSubscription: own.input(mibanD38SubscriptionSchema).mutation(({ ctx, input }) => service.setSubscription(ctx.user, input)),
    requestResult: own.input(mibanD38SubscriptionSchema).query(({ ctx, input }) => service.requestResult(ctx.user, input)),
    publishResult: own.input(mibanD38PublishSchema).query(({ ctx, input }) => service.publishResult(ctx.user, input)),
    publishNewProduct: own.input(mibanD38PublishSchema).mutation(({ ctx, input }) => service.publishNewProduct(ctx.user, input)),
    messages: own.input(mibanD38MessagesSchema).query(({ ctx, input }) => messages.messages(ctx.user, input)),
    markRead: own.input(mibanD38MarkReadSchema).mutation(({ ctx, input }) => messages.markRead(ctx.user, input)),
  });
}
