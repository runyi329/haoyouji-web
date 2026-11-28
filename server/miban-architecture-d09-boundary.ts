import { TRPCError } from "@trpc/server";
import {
  MIBAN_D09_OPERATING_SPACE_ID, MIBAN_D09_INDEPENDENT_SPACE_GATE,
  resolveMibanD09Channel, mibanD09ChannelProductKeys,
} from "../shared/miban-architecture-d09-channels";

const unsupportedAliases = new Set([
  "tenantId", "tenant_id", "tenant", "mallId", "mall_id", "shopId", "shop_id",
  "storeId", "store_id", "operating_space_id", "spaceId", "space_id",
]);
const bad = (message: string): never => { throw new TRPCError({ code: "BAD_REQUEST", message }); };

/** Selection is NOT permission. Run BEFORE input parsers which may strip extra fields.
 * This guard has no SQL, DDL, side effects, role decision or transaction ownership.
 * Every existing identity/current role/member/resource authorization remains mandatory. */
export function assertMibanD09RawRequestScope(raw: unknown): void {
  let visited = 0;
  const productKeys: string[] = [];
  let selectedChannel: ReturnType<typeof resolveMibanD09Channel> | undefined;
  const walk = (value: unknown, depth: number): void => {
    if (++visited > 20_000 || depth > 32) bad("经营空间请求结构过深或过大");
    if (value === null || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(item => walk(item, depth + 1)); return; }
    for (const [key, item] of Object.entries(value)) {
      if (unsupportedAliases.has(key)) bad("客户端tenant或商城别名不能作为订单、资料或权限作用域；仅支持已登记展示频道");
      if (key === "operatingSpaceId" || key === "storefront") {
        if (item !== MIBAN_D09_OPERATING_SPACE_ID) bad("未知经营空间；当前仅开放米伴精选共享经营空间");
      }
      if (key === "channelId") {
        if (typeof item !== "string") bad("展示频道标识无效");
        try {
          const channel = resolveMibanD09Channel({ channelId: item as string });
          if (depth !== 0) bad("展示频道须在请求顶层明确选择，不支持嵌套频道作用域");
          selectedChannel = channel;
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          bad("未知展示频道；不允许创建或访问未登记商城");
        }
      }
      if ((key === "independentSellerPricingEnabled" && item !== false) ||
          (key === "operatingSpaceMode" && item !== "shared_storefront_channels"))
        bad(MIBAN_D09_INDEPENDENT_SPACE_GATE.reason);
      if (key === "productKey" && typeof item === "string") productKeys.push(item);
      walk(item, depth + 1);
    }
  };
  walk(raw, 0);
  if (selectedChannel) {
    const allowed = mibanD09ChannelProductKeys(selectedChannel);
    if (allowed && productKeys.some(key => !allowed.includes(key)))
      bad("商品不属于所选展示频道；频道不能改写商品身份或商家归属");
  }
}
