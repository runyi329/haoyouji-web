import { useCallback, useMemo, useSyncExternalStore } from "react";
import { mtrpc } from "./mibanTrpc";
import { isMibanCategoryPreview } from "./useMibanLimitedCollections";

type ProductAttention = { productKey: string; viewCount: number };

const PREVIEW_STORAGE_KEY = "miban-product-attention-preview-v1";

function readPreviewCounts(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(PREVIEW_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, number] =>
        typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] >= 0
      )
    );
  } catch {
    return {};
  }
}

let previewSnapshot = readPreviewCounts();
const previewListeners = new Set<() => void>();

function emitPreviewCounts(next: Record<string, number>) {
  previewSnapshot = next;
  try {
    window.sessionStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Preview must still work when storage is unavailable.
  }
  previewListeners.forEach(listener => listener());
}

function subscribePreview(listener: () => void) {
  previewListeners.add(listener);
  return () => previewListeners.delete(listener);
}

function incrementPreview(productKey: string) {
  emitPreviewCounts({
    ...previewSnapshot,
    [productKey]: (previewSnapshot[productKey] ?? 0) + 1,
  });
}

/** 商品点击/关注热度：预览用本地会话即时演示，生产走同一套幂等计数接口。 */
export function useMibanProductAttention() {
  const preview = isMibanCategoryPreview();
  const previewCounts = useSyncExternalStore(
    subscribePreview,
    () => previewSnapshot,
    () => previewSnapshot
  );
  const utils = mtrpc.useUtils();
  const query = mtrpc.limitedProduct.productAttention.useQuery(undefined, {
    enabled: !preview,
    staleTime: 15_000,
    refetchInterval: 15_000,
    retry: 1,
  });
  const mutation = mtrpc.limitedProduct.recordProductAttention.useMutation({
    retry: 2,
  });

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    if (preview) {
      Object.entries(previewCounts).forEach(([key, value]) => map.set(key, value));
    } else {
      ((query.data as ProductAttention[] | undefined) ?? []).forEach(item => {
        map.set(item.productKey, item.viewCount);
      });
    }
    return map;
  }, [preview, previewCounts, query.data]);

  const record = useCallback(
    (productKey: string) => {
      if (preview) {
        incrementPreview(productKey);
        return;
      }
      try {
        const eventId = crypto.randomUUID();
        void mutation
          .mutateAsync({ productKey, eventId })
          .then((result: ProductAttention & { counted: boolean }) => {
            utils.limitedProduct.productAttention.setData(
              undefined,
              (previous: ProductAttention[] | undefined) => {
                if (previous === undefined) return previous;
                const existing = previous.find(item => item.productKey === result.productKey);
                const updated = {
                  productKey: result.productKey,
                  viewCount: Math.max(existing?.viewCount ?? 0, result.viewCount),
                };
                return existing
                  ? previous.map(item => (item.productKey === result.productKey ? updated : item))
                  : [...previous, updated];
              }
            );
            return utils.limitedProduct.productAttention.invalidate();
          })
          .catch(() => {
            // 统计失败不能影响用户进入商品详情。
          });
      } catch {
        // 浏览器不支持 crypto 时也不能阻塞商品跳转。
      }
    },
    [preview, mutation, utils]
  );

  const countFor = useCallback(
    (productKey: string) => counts.get(productKey) ?? 0,
    [counts]
  );

  return { counts, countFor, record, isLoading: !preview && query.isLoading };
}
