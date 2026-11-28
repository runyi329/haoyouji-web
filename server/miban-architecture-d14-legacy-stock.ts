import { TRPCError } from "@trpc/server";
import type { MibanSkuStatePatch } from "./miban-inventory-safety";

/** Policy only, NOT an authorization grant. The root's existing本人身份/current-role
 * preflight and the commission transaction's current-role lock must remain intact.
 * Call before legacy infrastructure preparation: rejected old writes must not seed
 * stock, write versions, or silently convert an unassigned SKU into platform stock.
 * Assigned SKUs use the existing inventory/listing commands. Unknown ownership is
 * platform manual review; there is deliberately no quantity-only fallback. */
export function assertMibanD14LegacyCommissionOnly(input: Pick<MibanSkuStatePatch, "stockQty" | "isActive" | "commissionEnabled">): void {
  if (input.stockQty !== undefined || input.isActive !== undefined) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "旧入口的库存及上下架已改只读。已归属商品请使用受保护的商家库存/商品上下架命令；无可靠归属商品交平台人工核对。奖金开关仍为独立原功能。",
    });
  }
}
