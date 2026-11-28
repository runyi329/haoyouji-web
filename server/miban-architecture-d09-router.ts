import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "./_core/trpc";
import { getMibanProductBasicsCatalog, type ProductBasicsSqlExecutor } from "./miban-product-basics";
import {
  MIBAN_D09_CHANNELS, MIBAN_D09_OPERATING_SPACE_ID, MIBAN_D09_INDEPENDENT_SPACE_GATE,
  mibanD09ChannelSelectionSchema, resolveMibanD09Channel, mibanD09ChannelProductKeys,
  type MibanD09ChannelSelection,
} from "../shared/miban-architecture-d09-channels";
import { assertMibanD09RawRequestScope } from "./miban-architecture-d09-boundary";
import { mibanD09ScopeProcedure } from "./miban-architecture-d09-procedure";

/** Shared real catalog, stable IDs and revisions. No duplicated prices/stock/suppliers,
 * no DDL on reads. A provided executor is passed unchanged into the existing source. */
export async function getMibanD09ChannelCatalog(raw: MibanD09ChannelSelection, executor?: ProductBasicsSqlExecutor) {
  assertMibanD09RawRequestScope(raw);
  let channel: ReturnType<typeof resolveMibanD09Channel>;
  try { channel = resolveMibanD09Channel(raw); }
  catch (cause) { throw new TRPCError({ code: "BAD_REQUEST", message: "未知或无效展示频道/经营空间", cause }); }
  const catalog = await getMibanProductBasicsCatalog(channel.storefront, executor);
  const allowed = mibanD09ChannelProductKeys(channel);
  return { ...catalog, products: allowed === null ? catalog.products : catalog.products.filter(product => allowed.includes(product.key)),
    channel, operatingSpaceMode: "shared_storefront_channels" as const };
}

export const mibanD09ChannelsRouter = router({
  registry: publicProcedure.query(() => ({ operatingSpaceId: MIBAN_D09_OPERATING_SPACE_ID,
    mode: "shared_storefront_channels" as const, channels: MIBAN_D09_CHANNELS,
    independentSpace: MIBAN_D09_INDEPENDENT_SPACE_GATE })),
  channel: mibanD09ScopeProcedure.input(mibanD09ChannelSelectionSchema).query(({ input }) => {
    try { return resolveMibanD09Channel(input); }
    catch (cause) { throw new TRPCError({ code: "BAD_REQUEST", message: "未知或无效展示频道/经营空间", cause }); }
  }),
  catalog: mibanD09ScopeProcedure
    .input(mibanD09ChannelSelectionSchema)
    .query(({ input }) => getMibanD09ChannelCatalog(input)),
});
