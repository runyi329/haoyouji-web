import { createMibanD18Service, type D18Dependencies } from "./miban-architecture-d18";
import type { MibanInventoryActor } from "./miban-inventory";
import type { D18NotificationCandidate } from "../shared/miban-architecture-d18";
/** D34 owns scheduling/lease/inbox persistence and delivery; accept MUST persist dedup by
 * eventKey+audience+recipientId and revalidate current inventory/audience before delivery.
 * No timer, daemon, SMS or paid provider is created by this adapter. */
export function createMibanD18FiniteStage(deps: D18Dependencies = {}) {
  const service = createMibanD18Service(deps);
  return {
    key: "d18_inventory" as const,
    async run(input: { actor: MibanInventoryActor; limit?: number; afterSupplierId?: string }, accept: (candidate: D18NotificationCandidate) => Promise<void>) {
      const page = await service.platform(input.actor, { limit: input.limit ?? 10, afterSupplierId: input.afterSupplierId });
      let scanned = 0, offered = 0;
      for (const workspace of page.items) {
        // Bounded observation is not a human view and never advances lastReviewedAt.
        await service.observeForExecutor(input.actor, { storefront: "miban-limited", supplierId: workspace.supplierId });
        const candidates = await service.notificationCandidates(input.actor, { storefront: "miban-limited", supplierId: workspace.supplierId });
        for (const candidate of candidates) { await accept(candidate); offered++; }
        scanned++;
      }
      return { stage: "d18_inventory" as const, scanned, offered, nextAfterSupplierId: page.nextAfterSupplierId, delivery: "offered_to_d34_only" as const };
    },
  };
}
