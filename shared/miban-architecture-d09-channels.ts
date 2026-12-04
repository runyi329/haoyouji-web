import { z } from "zod";
import { MIBAN_PRODUCT_BASICS_STOREFRONT } from "./miban-product-basics";
import { mibanLimitedBrands } from "./miban-limited-brand-config";
import { mibanProvinceCollections } from "./miban-province-collections";
import { supplierProductPermissionIdentities } from "./miban-supplier-product-permissions";

/** The existing storefront is the sole operating-space identity, not a second tenant source. */
export const MIBAN_D09_OPERATING_SPACE_ID = MIBAN_PRODUCT_BASICS_STOREFRONT;
export const MIBAN_D09_CHANNEL_NOTICE = "展示频道共用米伴精选销售条目与商家体系，不构成独立商城；卖家以商品及成交快照为准。";
export type MibanD09Channel = Readonly<{
  id: string;
  operatingSpaceId: typeof MIBAN_D09_OPERATING_SPACE_ID;
  storefront: typeof MIBAN_PRODUCT_BASICS_STOREFRONT;
  title: string;
  kind: "display_channel";
  seriesKey: string | null;
  independentSellerPricingEnabled: false;
  notice: string;
}>;

/** Durable code registration of EXISTING channels only. No inferred/empty second mall. */
export const MIBAN_D09_CHANNELS: readonly MibanD09Channel[] = Object.freeze([
  Object.freeze({ id: MIBAN_D09_OPERATING_SPACE_ID, operatingSpaceId: MIBAN_D09_OPERATING_SPACE_ID,
    storefront: MIBAN_PRODUCT_BASICS_STOREFRONT, title: "米伴精选", kind: "display_channel" as const,
    seriesKey: null, independentSellerPricingEnabled: false as const, notice: MIBAN_D09_CHANNEL_NOTICE }),
  ...mibanLimitedBrands.map(brand => Object.freeze({
    id: `${MIBAN_D09_OPERATING_SPACE_ID}:brand:${brand.slug}`,
    operatingSpaceId: MIBAN_D09_OPERATING_SPACE_ID, storefront: MIBAN_PRODUCT_BASICS_STOREFRONT,
    title: brand.title, kind: "display_channel" as const, seriesKey: brand.slug,
    independentSellerPricingEnabled: false as const, notice: MIBAN_D09_CHANNEL_NOTICE,
  })),
  ...([
    { slug: "jianghai", title: "江海鲜选" },
    ...mibanProvinceCollections.map(collection => ({ slug: collection.slug, title: collection.name })),
  ] as const).map(channel => Object.freeze({
    id: `${MIBAN_D09_OPERATING_SPACE_ID}:brand:${channel.slug}`,
    operatingSpaceId: MIBAN_D09_OPERATING_SPACE_ID, storefront: MIBAN_PRODUCT_BASICS_STOREFRONT,
    title: channel.title, kind: "display_channel" as const, seriesKey: channel.slug,
    independentSellerPricingEnabled: false as const, notice: MIBAN_D09_CHANNEL_NOTICE,
  })),
]);

/** Future registration contract, NOT a switch or authority supplied by a client. */
export type MibanD09IndependentSpaceContract = {
  id: string;
  storefront: string;
  mode: "independent_seller_space";
  registrationVersion: string;
  currentMembershipScope: "server_locked_membership";
  saleIdentity: "space_supplier_sale_entry";
  orderScope: "immutable_space_and_supplier_snapshot";
  transactionBoundary: "same_executor_wallet_order_stock_evidence";
  downstreamScope: "query_export_event_refund_settlement";
};
export const MIBAN_D09_INDEPENDENT_SPACE_GATE = Object.freeze({
  enabled: false as const,
  reason: "独立经营空间、多卖家独立定价及隔离尚未启用；当前仅支持共享销售条目的展示频道。",
  prerequisites: Object.freeze([
    "服务器注册商城及当前有效入驻成员关系",
    "经营空间、卖家、销售条目组成稳定商品身份与独立定价",
    "订单、钱包、库存、卖家与经营空间快照使用同一物理事务",
    "查询、导出、事件、售后及结算延续不可变经营空间与卖家归属",
    "当前撤权与幂等重放重新授权、跨空间及并发数据库验收通过",
  ]),
});
export const mibanD09ChannelSelectionSchema = z.object({
  channelId: z.string().min(1).max(128),
  operatingSpaceId: z.literal(MIBAN_D09_OPERATING_SPACE_ID).optional(),
  storefront: z.literal(MIBAN_PRODUCT_BASICS_STOREFRONT).optional(),
}).strict();
export type MibanD09ChannelSelection = z.input<typeof mibanD09ChannelSelectionSchema>;

export function resolveMibanD09Channel(raw: MibanD09ChannelSelection): MibanD09Channel {
  const selection = mibanD09ChannelSelectionSchema.parse(raw);
  const channel = MIBAN_D09_CHANNELS.find(candidate => candidate.id === selection.channelId);
  if (!channel) throw new Error("未知展示频道或经营空间；不允许创建、认领或访问未登记商城");
  return channel;
}

/** Stable template product/series identities, NOT mutable titles or client product lists. */
export function mibanD09ChannelProductKeys(channel: MibanD09Channel): readonly string[] | null {
  const registered = resolveMibanD09Channel({ channelId: channel.id,
    operatingSpaceId: channel.operatingSpaceId, storefront: channel.storefront });
  if (registered.seriesKey === null) return null;
  return supplierProductPermissionIdentities()
    .filter(identity => identity.seriesKey === registered.seriesKey)
    .map(identity => identity.productKey);
}

export function assertMibanD09IndependentSpaceDisabled(): never {
  throw new Error(MIBAN_D09_INDEPENDENT_SPACE_GATE.reason);
}
