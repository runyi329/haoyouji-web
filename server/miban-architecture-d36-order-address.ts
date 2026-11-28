import { TRPCError } from "@trpc/server";
import { getMibanLimitedProduct } from "../shared/miban-limited-products";
import { assertMibanProductShipping, resolveMibanProductBasics, productShippingPolicySchema } from "../shared/miban-product-basics";
import { d36ReceiverNameSchema, d36ReceiverAddressSchema, getD36ReceiverError, normalizeD36Text } from "../shared/miban-architecture-d36-address";
import { mibanReceiverPhoneSchema } from "../shared/miban-shipping";

/** 本人改址不扩展状态、不覆盖订单商品或配送快照；复用商品固定模板/成交时配送策略。 */
export function assertD36BuyerOrderAddress(order: { status: string; ingredients?: unknown; receiverAddress?: string | null }, address: {
  receiverName: string; receiverPhone: string; receiverAddress: string;
}) {
  if (order.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "仅待确认订单可修改地址" });
  for (const [schema, value] of [[d36ReceiverNameSchema, address.receiverName], [mibanReceiverPhoneSchema, address.receiverPhone], [d36ReceiverAddressSchema, address.receiverAddress]] as const) {
    const result = schema.safeParse(value);
    if (!result.success) throw new TRPCError({ code: "BAD_REQUEST", message: result.error.issues[0]?.message ?? "请核对收货信息" });
  }
  const error = getD36ReceiverError(address.receiverName, address.receiverPhone, address.receiverAddress);
  // 历史自由地址只允许原地址元组不变时更新联系人；不把其豁免复制到新下单。
  if (error && normalizeD36Text(address.receiverAddress) !== normalizeD36Text(order.receiverAddress ?? "")) {
    throw new TRPCError({ code: "BAD_REQUEST", message: error });
  }
  let ingredients: unknown;
  try { ingredients = typeof order.ingredients === "string" ? JSON.parse(order.ingredients) : order.ingredients; }
  catch { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "订单商品快照异常，请联系平台核对，地址未修改" }); }
  if (ingredients != null && !Array.isArray(ingredients)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "订单商品快照异常，地址未修改" });
  for (const line of (ingredients ?? []) as any[]) {
    if (line?.kind !== "limited_product") continue;
    const template = getMibanLimitedProduct(String(line.productKey));
    if (!template) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "订单商品配送模板无法核对，地址未修改" });
    try {
      const product = line.shippingPolicySnapshot ? resolveMibanProductBasics(template, {
        shipping: productShippingPolicySchema.parse({ mode: line.shippingPolicySnapshot.mode,
          coverage: line.shippingPolicySnapshot.coverage, provinces: line.shippingPolicySnapshot.provinces }),
      }) : template;
      // 已付订单的到付确认保持成交快照，不在改址自动新增运费或退款。
      assertMibanProductShipping(product, address.receiverAddress, true);
    } catch (shippingError) {
      throw new TRPCError({ code: "BAD_REQUEST", message: shippingError instanceof Error ? shippingError.message : "请核对订单配送范围" });
    }
  }
}
