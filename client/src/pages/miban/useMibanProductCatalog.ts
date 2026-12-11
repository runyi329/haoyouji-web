import { useCallback, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { mibanLimitedProducts, type LimitedProduct } from "@shared/miban-limited-products";

/** Real, public, resolved catalog. Template fallback is DISPLAY ONLY, never purchase authority. */
export function useMibanProductCatalog() {
  const query = trpc.productBasics.catalog.useQuery(
    { storefront: "miban-limited" },
    { retry: false, staleTime: 60_000, refetchOnWindowFocus: true },
  );
  const validCatalog = Boolean(query.data && Array.isArray(query.data.products) && typeof query.data.revision === "string" && query.data.revision);
  // A valid snapshot stays usable while React Query refreshes it in the background.
  // Hiding the whole purchase area during a slow refresh makes on-sale products look unavailable.
  const ready = validCatalog && !query.isPending;
  // Payment preparation still requires a settled refresh so a changed price can never be
  // submitted against a stale catalog. Display/add-to-cart may use the last valid snapshot.
  const paymentReady = ready && !query.isFetching && !query.isError;
  const products: LimitedProduct[] = validCatalog ? query.data!.products : mibanLimitedProducts;
  const byKey = useMemo(() => new Map(products.map(product => [product.key, product])), [products]);
  const getProduct = useCallback((key: string) => byKey.get(key), [byKey]);
  // Include readiness: a failed/in-flight refresh must invalidate an already prepared wallet payment.
  const revision = validCatalog ? query.data!.revision : "display-template-only";
  const paymentRevision = `${revision}:${paymentReady ? "ready" : "blocked"}`;
  return {
    products,
    getProduct,
    revision,
    paymentRevision,
    ready,
    paymentReady,
    hasCatalog: validCatalog,
    isLoading: query.isPending || query.isFetching,
    isError: query.isError,
    statusMessage: ready
      ? paymentReady
        ? ""
        : query.isError
          ? "商品资料更新失败，结算暂不可用"
          : "商品资料更新中，结算暂不可用"
      : query.isError
        ? "商品资料加载失败，请刷新后再购买"
        : "商品资料加载中，暂不可购买",
    refetch: query.refetch,
  };
}
