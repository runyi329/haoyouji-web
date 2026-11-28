import { TRPCError } from "@trpc/server";
import { getResolvedMibanLimitedProducts, type ProductBasicsSqlExecutor } from "./miban-product-basics";
import { assertD19PhysicalQuotaSellable, assertD19UniqueAllocationKeys } from "../shared/miban-architecture-d19-physical-quota";

/** Borrow the caller's SAME role/basics/scope-locked physical executor. No pool, DDL,
 * connection, transaction ownership, stock copy or financial side effect. This is
 * a business precondition, never an identity/member/ownership authorization substitute.
 * Cancellation/return still use original durable deduction; no fresh-listing prerequisite. */
export async function assertD19PhysicalQuotaLinesInTransaction(
  db: ProductBasicsSqlExecutor, lines: readonly { productKey: string; skuId: string }[],
): Promise<void> {
  const products = await getResolvedMibanLimitedProducts(db, true);
  try {
    assertD19UniqueAllocationKeys(products);
    for (const line of lines) {
      const product = products.find(item => item.key === line.productKey);
      const sku = product?.skus.find(item => item.id === line.skuId);
      if (!sku) throw new Error("实物额度规格不存在或不属于该商品");
      assertD19PhysicalQuotaSellable(sku);
    }
  } catch (error) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: error instanceof Error ? error.message : "实物额度待平台核对", cause: error });
  }
}
