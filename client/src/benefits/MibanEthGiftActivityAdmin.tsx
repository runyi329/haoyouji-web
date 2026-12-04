import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { useBenefitCatalog } from "./BenefitCatalogContext";
import type { CatalogProduct, CatalogSku } from "./types";

const ANNUAL_GIFT_PRODUCT_KEYS = ["midaniang-classic-rice-gift", "midaniang-family-rice-gift"] as const;
const ANNUAL_GIFT_KEY_SET = new Set<string>(ANNUAL_GIFT_PRODUCT_KEYS);
const SKU_SEPARATOR = "::";

type ActivityProduct = Omit<CatalogProduct, "productKey" | "skus"> & {
  productKey: string;
  skus: Array<CatalogSku & { skuId: string }>;
};

type ActivityGroup = {
  name: string;
  products: ActivityProduct[];
};

function skuToken(productKey: string, skuId: string) {
  return `${productKey}${SKU_SEPARATOR}${skuId}`;
}

function normalizeProducts(products: CatalogProduct[]): ActivityProduct[] {
  return products.flatMap(product => {
    if (!product.productKey) return [];
    return [{
      ...product,
      productKey: product.productKey,
      skus: product.skus.map(sku => ({
        ...sku,
        skuId: sku.skuId || sku.id.split(":").pop() || sku.id,
      })),
    }];
  });
}

function groupProducts(products: ActivityProduct[]): ActivityGroup[] {
  const groups = new Map<string, ActivityProduct[]>();
  for (const product of products) {
    const name = product.series || product.brand || product.category || "其他精选";
    groups.set(name, [...(groups.get(name) ?? []), product]);
  }
  return Array.from(groups, ([name, items]) => ({ name, products: items }));
}

function TriStateCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  label,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      ref={element => {
        if (element) element.indeterminate = indeterminate && !checked;
      }}
      onChange={event => onChange(event.target.checked)}
      className="mt-0.5 h-[18px] w-[18px] shrink-0 rounded border-gray-300"
    />
  );
}

export default function MibanEthGiftActivityAdmin({ onBack }: { onBack: () => void }) {
  const catalog = useBenefitCatalog();
  const utils = trpc.useUtils();
  const settingsQuery = trpc.limitedProduct.afGiftSettings.useQuery(undefined, {
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
  const saveMutation = trpc.limitedProduct.saveAfGiftSettings.useMutation();

  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [expandedProducts, setExpandedProducts] = useState<Set<string>>(new Set());
  const initialSnapshot = useRef("");

  const products = useMemo(() => normalizeProducts(catalog.products), [catalog.products]);
  const groups = useMemo(() => groupProducts(products), [products]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  useEffect(() => {
    if (initialized || !settingsQuery.data) return;
    const keys = new Set(settingsQuery.data.productKeys);
    // 年单商品必须参加；即使历史设置漏存，也要在页面上保持选中。
    for (const key of ANNUAL_GIFT_PRODUCT_KEYS) keys.add(key);
    setEnabled(settingsQuery.data.enabled);
    setSelected(Array.from(keys));
    initialSnapshot.current = JSON.stringify([settingsQuery.data.enabled, Array.from(keys).sort()]);
    setInitialized(true);
  }, [initialized, settingsQuery.data]);

  const selectedSkuCount = (product: ActivityProduct) => {
    if (selectedSet.has(product.productKey)) return product.skus.length;
    return product.skus.filter(sku => selectedSet.has(skuToken(product.productKey, sku.skuId))).length;
  };
  const fullySelected = (product: ActivityProduct) =>
    selectedSet.has(product.productKey) ||
    (product.skus.length > 0 && selectedSkuCount(product) === product.skus.length);
  const partiallySelected = (product: ActivityProduct) =>
    !fullySelected(product) && selectedSkuCount(product) > 0;
  const participating = (product: ActivityProduct) => fullySelected(product) || partiallySelected(product);

  const participatingProducts = products.filter(participating);
  const selectedSkuTotal = products.reduce((sum, product) => sum + selectedSkuCount(product), 0);

  const groupFullySelected = (group: ActivityGroup) =>
    group.products.length > 0 && group.products.every(fullySelected);
  const groupPartiallySelected = (group: ActivityGroup) =>
    !groupFullySelected(group) && group.products.some(participating);
  const groupParticipatingCount = (group: ActivityGroup) =>
    group.products.filter(participating).length;

  const dirty = initialized &&
    JSON.stringify([enabled, [...selected].sort()]) !== initialSnapshot.current;

  function toggleGroupExpanded(name: string) {
    setExpandedGroups(previous => {
      const next = new Set(previous);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  function toggleProductExpanded(productKey: string) {
    setExpandedProducts(previous => {
      const next = new Set(previous);
      if (next.has(productKey)) next.delete(productKey);
      else next.add(productKey);
      return next;
    });
  }

  function toggleProduct(product: ActivityProduct, checked: boolean) {
    setSelected(previous => {
      const next = new Set(previous);
      next.delete(product.productKey);
      for (const sku of product.skus) next.delete(skuToken(product.productKey, sku.skuId));
      if (checked) next.add(product.productKey);
      return Array.from(next);
    });
  }

  function toggleSku(product: ActivityProduct, sku: ActivityProduct["skus"][number], checked: boolean) {
    if (ANNUAL_GIFT_KEY_SET.has(product.productKey)) return;
    setSelected(previous => {
      const next = new Set(previous);
      const token = skuToken(product.productKey, sku.skuId);
      if (next.has(product.productKey)) {
        if (checked) return previous;
        // 从整商品勾选切换为单规格：保留除当前规格外的全部规格。
        next.delete(product.productKey);
        for (const other of product.skus) {
          if (other.skuId !== sku.skuId) next.add(skuToken(product.productKey, other.skuId));
        }
        return Array.from(next);
      }
      if (checked) next.add(token);
      else next.delete(token);
      if (product.skus.length > 0 && product.skus.every(item => next.has(skuToken(product.productKey, item.skuId)))) {
        for (const item of product.skus) next.delete(skuToken(product.productKey, item.skuId));
        next.add(product.productKey);
      }
      return Array.from(next);
    });
  }

  function toggleGroup(group: ActivityGroup, checked: boolean) {
    setSelected(previous => {
      const next = new Set(previous);
      for (const product of group.products) {
        next.delete(product.productKey);
        for (const sku of product.skus) next.delete(skuToken(product.productKey, sku.skuId));
        if (checked) next.add(product.productKey);
      }
      // 年单商品不允许被分类清空。
      for (const key of ANNUAL_GIFT_PRODUCT_KEYS) next.add(key);
      return Array.from(next);
    });
  }

  function selectAll() {
    setSelected(Array.from(new Set([...products.map(product => product.productKey), ...ANNUAL_GIFT_PRODUCT_KEYS])));
  }

  function clearAll() {
    setSelected([...ANNUAL_GIFT_PRODUCT_KEYS]);
  }

  function handleBack() {
    if (dirty && !window.confirm("当前设置尚未保存，返回后会丢失。确认返回？")) return;
    onBack();
  }

  async function save() {
    if (saveMutation.isPending) return;
    if (enabled && participatingProducts.length === 0) {
      toast.error("请至少选择一个参加活动的商品");
      return;
    }
    const productKeys = Array.from(new Set([...selected, ...(enabled ? ANNUAL_GIFT_PRODUCT_KEYS : [])]));
    try {
      const result = await saveMutation.mutateAsync({ enabled, productKeys });
      setEnabled(result.enabled);
      setSelected(result.productKeys);
      initialSnapshot.current = JSON.stringify([result.enabled, [...result.productKeys].sort()]);
      await utils.limitedProduct.afGiftSettings.invalidate();
      toast.success("米伴 × 以太坊设置已保存");
    } catch (error: unknown) {
      toast.error("米伴 × 以太坊保存失败", {
        description: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const loading = settingsQuery.isLoading || catalog.loading;
  const queryError = settingsQuery.error || (catalog.error ? new Error(catalog.error) : null);

  return (
    <div className="miban-benefits min-h-screen bg-[#f6f7f9] pb-28">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label="返回优惠设置"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[16px] font-bold text-gray-900">米伴 × 以太坊</h1>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${enabled ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-500"}`}>
          {enabled ? "已开启" : "未开启"}
        </span>
      </header>

      <div className="mx-auto max-w-3xl space-y-4 px-4 py-4">
        <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={enabled}
              onChange={event => setEnabled(event.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300"
            />
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-gray-900">开启活动</span>
              <span className="mt-1 block text-[11px] leading-5 text-gray-500">
                关闭后不再生成新米单；年单商品必须参加。
              </span>
            </span>
          </label>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-gray-50 px-2 py-2.5 text-center">
              <p className="text-[11px] text-gray-500">全部商品</p>
              <p className="mt-0.5 text-[18px] font-bold text-gray-900">{products.length}</p>
            </div>
            <div className="rounded-xl bg-red-50 px-2 py-2.5 text-center">
              <p className="text-[11px] text-red-700">已参加</p>
              <p className="mt-0.5 text-[18px] font-bold text-red-600">{participatingProducts.length}</p>
            </div>
            <div className="rounded-xl bg-gray-50 px-2 py-2.5 text-center">
              <p className="text-[11px] text-gray-500">已选规格</p>
              <p className="mt-0.5 text-[18px] font-bold text-gray-900">{selectedSkuTotal}</p>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-5 text-gray-400">付款到账后生成米单；年单按全年金额赠送，保存后立即生效。</p>
        </section>

        <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
            <div className="min-w-0">
              <h2 className="text-[14px] font-bold text-gray-900">活动商品</h2>
              <p className="mt-0.5 text-[11px] text-gray-500">按精选分类展开，可勾选商品或规格</p>
            </div>
            <div className="flex shrink-0 items-center gap-3 text-[12px]">
              <button type="button" onClick={selectAll} disabled={loading} className="font-semibold text-red-600 disabled:opacity-50">全选</button>
              <button type="button" onClick={clearAll} disabled={loading} className="text-gray-500 disabled:opacity-50">清空</button>
            </div>
          </div>

          {loading && <p role="status" className="px-4 py-6 text-center text-[12px] text-gray-400">正在读取活动商品…</p>}
          {!loading && queryError && (
            <div role="alert" className="px-4 py-6 text-center text-[12px] text-red-600">
              {queryError.message}
              <button type="button" onClick={() => { void settingsQuery.refetch(); void catalog.refresh(); }} className="ml-2 font-semibold text-[#FF6900]">重新读取</button>
            </div>
          )}
          {!loading && !queryError && groups.length === 0 && (
            <p className="px-4 py-6 text-center text-[12px] text-gray-400">商品目录为空。</p>
          )}

          {!loading && !queryError && groups.map(group => {
            const expanded = expandedGroups.has(group.name);
            const annualOnly = group.products.every(product => ANNUAL_GIFT_KEY_SET.has(product.productKey));
            return (
              <div key={group.name} className="border-b border-gray-100 last:border-b-0">
                <div className="flex items-center gap-3 bg-gray-50/80 px-4 py-3">
                  <TriStateCheckbox
                    checked={groupFullySelected(group)}
                    indeterminate={groupPartiallySelected(group)}
                    disabled={annualOnly}
                    label={`选择${group.name}全部商品`}
                    onChange={checked => toggleGroup(group, checked)}
                  />
                  <button
                    type="button"
                    onClick={() => toggleGroupExpanded(group.name)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-gray-900">{group.name}</span>
                      <span className="mt-0.5 block text-[11px] text-gray-500">
                        {group.products.length} 个商品 · 已参加 {groupParticipatingCount(group)} 个
                      </span>
                    </span>
                    {expanded ? <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />}
                  </button>
                </div>

                {expanded && group.products.map(product => {
                  const annual = ANNUAL_GIFT_KEY_SET.has(product.productKey);
                  const productExpanded = expandedProducts.has(product.productKey);
                  return (
                    <div key={product.productKey} className="border-t border-gray-100">
                      <div className="flex items-start gap-3 px-4 py-3">
                        <TriStateCheckbox
                          checked={fullySelected(product)}
                          indeterminate={partiallySelected(product)}
                          disabled={annual}
                          label={`选择${product.name}`}
                          onChange={checked => toggleProduct(product, checked)}
                        />
                        <button
                          type="button"
                          onClick={() => toggleProductExpanded(product.productKey)}
                          className="flex min-w-0 flex-1 items-start gap-2 text-left"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[13px] font-medium text-gray-900">{product.name}</span>
                              {annual && <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">年单 · 必选</span>}
                            </span>
                            <span className="mt-1 block text-[11px] text-gray-500">
                              {product.category} · {product.skus.length} 个规格 · 已选 {selectedSkuCount(product)} 个
                            </span>
                          </span>
                          {product.skus.length > 0 && (productExpanded ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />)}
                        </button>
                      </div>

                      {productExpanded && product.skus.length > 0 && (
                        <div className="space-y-1 pb-3 pl-10 pr-4">
                          {product.skus.map(sku => {
                            const checked = annual || selectedSet.has(product.productKey) || selectedSet.has(skuToken(product.productKey, sku.skuId));
                            return (
                              <label key={sku.skuId} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${annual ? "opacity-80" : "hover:bg-gray-50"}`}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={annual}
                                  onChange={event => toggleSku(product, sku, event.target.checked)}
                                  className="h-[17px] w-[17px] shrink-0 rounded border-gray-300"
                                />
                                <span className="min-w-0 flex-1 truncate text-[12px] text-gray-700">{sku.name}</span>
                                <span className="shrink-0 text-[11px] text-gray-400">¥{sku.price.toFixed(2)}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </section>

      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white px-4 pt-3" style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}>
        <div className="mx-auto flex max-w-3xl gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={handleBack} disabled={saveMutation.isPending}>取消</Button>
          <Button type="button" className="flex-[2]" onClick={() => void save()} disabled={saveMutation.isPending || loading || !!queryError}>
            {saveMutation.isPending ? "保存中…" : "保存设置"}
          </Button>
        </div>
      </div>
    </div>
  );
}
