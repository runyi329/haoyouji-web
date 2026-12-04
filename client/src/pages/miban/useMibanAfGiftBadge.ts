import { useMemo } from "react";
import { mtrpc } from "./mibanTrpc";

function baseProductKey(key: string) {
  return key.split("::")[0];
}

export function useMibanAfGiftBadge() {
  const query = mtrpc.limitedProduct.publicAfGiftBadge.useQuery(undefined, {
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const keys = useMemo(
    () => new Set((query.data?.productKeys ?? []).map(baseProductKey)),
    [query.data?.productKeys]
  );
  const rawKeys = query.data?.productKeys ?? [];
  const enabled = Boolean(query.data?.enabled);
  return {
    enabled,
    productKeys: keys,
    hasProduct(productKey: string) {
      return enabled && keys.has(baseProductKey(productKey));
    },
    hasProductSku(productKey: string, skuId?: string) {
      if (!enabled) return false;
      const base = baseProductKey(productKey);
      return rawKeys.includes(base) || (!!skuId && rawKeys.includes(`${base}::${skuId}`));
    },
  };
}
