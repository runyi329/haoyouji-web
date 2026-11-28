import { useCallback, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { mibanLimitedProducts, type LimitedProduct } from "@shared/miban-limited-products";

/** Real, public, resolved catalog. Template fallback is DISPLAY ONLY, never purchase authority. */
export function useMibanProductCatalog() {
  const query = trpc.productBasics.catalog.useQuery(
    { storefront: "miban-limited" },
    { retry: false, refetchOnWindowFocus: true },
  );
  const validCatalog = Boolean(query.data && Array.isArray(query.data.products) && typeof query.data.revision === "string" && query.data.revision);
  const ready = validCatalog && !query.isPending && !query.isError && !query.isFetching;
  const products: LimitedProduct[] = validCatalog ? query.data!.products : mibanLimitedProducts;
  const byKey = useMemo(() => new Map(products.map(product => [product.key, product])), [products]);
  const getProduct = useCallback((key: string) => byKey.get(key), [byKey]);
  // Include readiness: a failed/in-flight refresh must invalidate an already prepared wallet payment.
  const revision = validCatalog ? query.data!.revision : "display-template-only";
  const paymentRevision = `${revision}:${ready ? "ready" : "blocked"}`;
  return {
    products,
    getProduct,
    revision,
    paymentRevision,
    ready,
    hasCatalog: validCatalog,
    isLoading: query.isPending || query.isFetching,
    isError: query.isError,
    statusMessage: ready ? "" : query.isError ? "商品资料加载失败，请刷新后再购买" : "商品资料加载中，暂不可购买",
    refetch: query.refetch,
  };
}
