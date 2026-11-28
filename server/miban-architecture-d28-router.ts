import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { getDbTransactionConnection } from "./db";
import * as logistics from "./miban-logistics";
import { createMibanD28Service, type D28Dependencies, type D28Shipment } from "./miban-architecture-d28";
import { d28ActionSchema, d28PageSchema, d28ResultSchema, type D28CacheEvidence } from "../shared/miban-architecture-d28";
import { TRPCError } from "@trpc/server";

/** Until the cache-version integration patch is applied, fail closed instead of consuming an old-waybill cache. */
const versioned = logistics as typeof logistics & { getShipmentD28Evidence?: (input: D28Shipment) => Promise<D28CacheEvidence> };
const d28RuntimeDependencies: D28Dependencies = {
  connection: async () => {
    if (process.env.NETWORK_FAIL_CLOSED === "1") throw new Error("D28 offline test requires an isolated executor");
    return getDbTransactionConnection();
  },
  evidence: async input => {
    if (!versioned.getShipmentD28Evidence) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "物流运单版本隔离尚未接线" });
    return versioned.getShipmentD28Evidence(input);
  },
  subscribe: input => logistics.subscribeShipmentLogistics(input),
  subscriptionEnabled: () => logistics.getLogisticsConfigurationStatus().subscriptionEnabled,
};
export const mibanD28Service = createMibanD28Service(d28RuntimeDependencies);
export const mibanD28Router = router({
  list: mibanProtectedProcedure.input(d28PageSchema).query(({ ctx, input }) => mibanD28Service.list(ctx.user, input)),
  refresh: mibanProtectedProcedure.input(d28PageSchema).mutation(({ ctx, input }) => mibanD28Service.refresh(ctx.user, input)),
  result: mibanProtectedProcedure.input(d28ResultSchema).query(({ ctx, input }) => mibanD28Service.result(ctx.user, input)),
  act: mibanProtectedProcedure.input(d28ActionSchema).mutation(({ ctx, input }) => mibanD28Service.act(ctx.user, input)),
});
/** D34 calls this bounded adapter from the existing application-owned executor. No timer is created here. */
export const runMibanD28LogisticsCycle = (input: { limit?: number; afterOrderId?: string } = {}, overrides: Partial<D28Dependencies> = {}) => createMibanD28Service({ ...d28RuntimeDependencies, ...overrides }).cycle(input);
export const prepareMibanD28Infrastructure = (actor: { id: number }) => mibanD28Service.prepare(actor);
