import { useMemo } from "react";
import { mtrpc } from "./mibanTrpc";

function baseProductKey(key: string) {
  return key.split("::")[0];
}

export function useMibanAfGiftBadge(options?: { enabled?: boolean }) {
  const query = mtrpc.limitedProduct.publicAfGiftBadge.useQuery(undefined, {
    enabled: options?.enabled ?? true,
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
  const eligible = Boolean(query.data?.eligible);
  return {
    enabled,
    eligible,
    productKeys: keys,
    hasProduct(productKey: string) {
      return enabled && keys.has(baseProductKey(productKey));
    },
    hasProductSku(productKey: string, skuId?: string) {
      if (!enabled) return false;
      const base = baseProductKey(productKey);
      return rawKeys.includes(base) || (!!skuId && rawKeys.includes(`${base}::${skuId}`));
    },
    /** 列表卡片只表达“该商品有任意规格参加活动”，不要求当前展示规格恰好命中。 */
    hasAnyProductSku(productKey: string) {
      if (!enabled) return false;
      const base = baseProductKey(productKey);
      return rawKeys.some(key => baseProductKey(key) === base);
    },
  };
}
