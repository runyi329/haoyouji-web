import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, Check, ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { useBenefitCatalog } from "./BenefitCatalogContext";
import { useUserDirectory } from "./useUserDirectory";
import { STOREFRONT, type CatalogProduct, type CatalogSku } from "./types";
import ActivityConflictDialog from "./ActivityConflictDialog";
import {
  buildConflictMap,
  conflictsForSelection,
  type ActivityConflict,
} from "./activityConflicts";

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

function formatUserBalance(value: number | undefined) {
  return Number(value ?? 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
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
  const activityRulesQuery = trpc.benefits.activityRules.useQuery(
    { storefront: STOREFRONT },
    { staleTime: 15_000, refetchOnWindowFocus: false }
  );
  const saveMutation = trpc.limitedProduct.saveAfGiftSettings.useMutation();
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [saveMessage, setSaveMessage] = useState("");

  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [userKeyword, setUserKeyword] = useState("");
  const [activeTab, setActiveTab] = useState<"products" | "users">("products");
  const [initialized, setInitialized] = useState(false);
  const [conflictDialog, setConflictDialog] = useState<{
    title: string;
    conflicts: ActivityConflict[];
  } | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [expandedProducts, setExpandedProducts] = useState<Set<string>>(new Set());
  const initialSnapshot = useRef("");
  const userDirectory = useUserDirectory(userKeyword, "all");

  const products = useMemo(() => normalizeProducts(catalog.products), [catalog.products]);
  const groups = useMemo(() => groupProducts(products), [products]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const selectedUserSet = useMemo(() => new Set(selectedUsers), [selectedUsers]);
  const conflictMap = useMemo(
    () => buildConflictMap(products, activityRulesQuery.data ?? []),
    [products, activityRulesQuery.data]
  );

  useEffect(() => {
    if (initialized || !settingsQuery.data) return;
    const keys = new Set(settingsQuery.data.productKeys);
    const userIds = Array.from(new Set((settingsQuery.data.userIds ?? []).map(String)));
    setEnabled(settingsQuery.data.enabled);
    setSelected(Array.from(keys));
    setSelectedUsers(userIds);
    initialSnapshot.current = JSON.stringify([settingsQuery.data.enabled, Array.from(keys).sort(), [...userIds].sort()]);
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
    JSON.stringify([enabled, [...selected].sort(), [...selectedUsers].sort()]) !== initialSnapshot.current;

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

  function ensureNoConflicts(keys: string[], title: string): boolean {
    if (activityRulesQuery.isLoading) {
      toast.error("正在检查商品活动冲突，请稍候");
      return false;
    }
    if (activityRulesQuery.error) {
      toast.error("商品活动规则读取失败，暂时无法勾选", {
        description: "请刷新页面后重试，避免与其他活动叠加。",
      });
      return false;
    }
    const conflicts = conflictsForSelection(conflictMap, keys);
    if (conflicts.length) {
      setConflictDialog({ title, conflicts });
      return false;
    }
    return true;
  }

  function toggleProduct(product: ActivityProduct, checked: boolean) {
    if (checked && !ensureNoConflicts([product.productKey], "该商品无法参加米伴 × 以太坊")) return;
    setSelected(previous => {
      const next = new Set(previous);
      next.delete(product.productKey);
      for (const sku of product.skus) next.delete(skuToken(product.productKey, sku.skuId));
      if (checked) next.add(product.productKey);
      return Array.from(next);
    });
  }

  function toggleSku(product: ActivityProduct, sku: ActivityProduct["skus"][number], checked: boolean) {
    if (checked && !ensureNoConflicts([skuToken(product.productKey, sku.skuId)], "该规格无法参加米伴 × 以太坊")) return;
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
    if (checked && !ensureNoConflicts(group.products.map(product => product.productKey), `「${group.name}」中有商品无法参加活动`)) return;
    setSelected(previous => {
      const next = new Set(previous);
      for (const product of group.products) {
        next.delete(product.productKey);
        for (const sku of product.skus) next.delete(skuToken(product.productKey, sku.skuId));
        if (checked) next.add(product.productKey);
      }
      return Array.from(next);
    });
  }

  function selectAll() {
    if (!ensureNoConflicts(products.map(product => product.productKey), "部分商品无法参加米伴 × 以太坊")) return;
    setSelected(Array.from(new Set(products.map(product => product.productKey))));
  }

  function clearAll() {
    setSelected([]);
  }

  function toggleUser(userId: string, checked: boolean) {
    setSelectedUsers(previous => {
      const next = new Set(previous);
      if (checked) next.add(userId);
      else next.delete(userId);
      return Array.from(next);
    });
  }

  function selectCurrentUsers() {
    setSelectedUsers(previous => Array.from(new Set([
      ...previous,
      ...userDirectory.items.map(user => user.id),
    ])));
  }

  function handleBack() {
    if (dirty && !window.confirm("当前设置尚未保存，返回后会丢失。确认返回？")) return;
    onBack();
  }

  async function save(nextEnabled = enabled, successText = "米伴 × 以太坊设置已保存") {
    if (saveMutation.isPending) return;
    if (!dirty && nextEnabled === enabled) {
      setSaveStatus("success");
      setSaveMessage("设置没有变化，当前已是最新");
      return;
    }
    if (nextEnabled) {
      if (activityRulesQuery.isLoading) {
        setSaveStatus("error");
        setSaveMessage("正在检查商品活动冲突，请稍候再保存");
        toast.error("正在检查商品活动冲突，请稍候再保存");
        return;
      }
      if (activityRulesQuery.error) {
        setSaveStatus("error");
        setSaveMessage("商品活动规则读取失败，暂时无法保存，请刷新页面后重试");
        toast.error("商品活动规则读取失败，暂时无法保存", {
          description: "请刷新页面后重试，避免与其他活动叠加。",
        });
        return;
      }
      const conflicts = conflictsForSelection(conflictMap, selected);
      if (conflicts.length) {
        setSaveStatus("error");
        setSaveMessage("已选商品存在活动冲突，请先处理冲突后再保存");
        setConflictDialog({
          title: "已选商品存在活动冲突",
          conflicts,
        });
        return;
      }
    }
    const productKeys = Array.from(new Set(selected));
    const userIds = Array.from(new Set(selectedUsers));
    setSaveStatus("saving");
    setSaveMessage("正在保存设置，请稍候…");
    try {
      const result = await saveMutation.mutateAsync({ enabled: nextEnabled, productKeys, userIds });
      setEnabled(result.enabled);
      setSelected(result.productKeys);
      setSelectedUsers(result.userIds ?? []);
      initialSnapshot.current = JSON.stringify([result.enabled, [...result.productKeys].sort(), [...(result.userIds ?? [])].sort()]);
      await utils.limitedProduct.afGiftSettings.invalidate();
      setSaveStatus("success");
      setSaveMessage(`${successText} · ${result.enabled ? "已开启" : "未开启"} · ${result.productKeys.length} 个商品 · ${result.userIds?.length ?? 0} 位用户`);
      toast.success(successText);
    } catch (error: unknown) {
      setSaveStatus("error");
      setSaveMessage(error instanceof Error ? error.message : String(error));
      toast.error("米伴 × 以太坊保存失败", {
        description: error instanceof Error ? error.message : String(error),
      });
    }
  }

  function toggleActivity() {
    if (saveMutation.isPending) return;
    const nextEnabled = !enabled;
    if (!nextEnabled) {
      const extra = dirty ? "当前商品和用户设置也会一起保存。" : "";
      if (!window.confirm(`关闭后不再生成新米单，已生成的米单不受影响。${extra}确认关闭？`)) return;
    }
    void save(nextEnabled, nextEnabled ? "米伴 × 以太坊活动已开启" : "米伴 × 以太坊活动已关闭");
  }

  const loading = settingsQuery.isLoading || catalog.loading;
  const queryError = settingsQuery.error || (catalog.error ? new Error(catalog.error) : null);
  const feedbackTone = saveMutation.isPending || saveStatus === "saving"
    ? "saving"
    : saveStatus === "error"
      ? "error"
      : dirty
        ? "dirty"
        : saveStatus === "success"
          ? "success"
          : "idle";
  const feedbackText = feedbackTone === "saving"
    ? "正在保存设置，请稍候…"
    : feedbackTone === "error"
      ? saveMessage || "保存失败，请重试"
      : feedbackTone === "dirty"
        ? "有未保存的修改，点击「保存设置」生效"
        : feedbackTone === "success"
          ? saveMessage || "设置已保存"
          : "当前设置已是最新";

  return (
    <div className="miban-benefits min-h-screen bg-white pb-36">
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
        <div className="flex shrink-0 items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${enabled ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-500"}`}>
            {enabled ? "已开启" : "未开启"}
          </span>
          <button
            type="button"
            onClick={toggleActivity}
            aria-label={enabled ? "关闭米伴 × 以太坊活动" : "开启米伴 × 以太坊活动"}
            disabled={saveMutation.isPending || loading || !!queryError}
            className="rounded-full border border-red-600 bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
          >
            {saveMutation.isPending ? "处理中…" : enabled ? "关闭活动" : "开启活动"}
          </button>
        </div>
      </header>

      <div className="w-full">
        <section className="border-b border-gray-100 px-4 py-4">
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
                关闭后不再生成新米单；年单商品也需手动勾选。
              </span>
            </span>
          </label>
          <div className="mt-4 grid grid-cols-4 divide-x divide-gray-100">
            <div className="px-1 text-center">
              <p className="text-[11px] text-gray-500">全部商品</p>
              <p className="mt-0.5 text-[18px] font-bold text-gray-900">{products.length}</p>
            </div>
            <div className="px-1 text-center">
              <p className="text-[11px] text-red-700">已参加</p>
              <p className="mt-0.5 text-[18px] font-bold text-red-600">{participatingProducts.length}</p>
            </div>
            <div className="px-1 text-center">
              <p className="text-[11px] text-red-700">已开启用户</p>
              <p className="mt-0.5 text-[18px] font-bold text-red-600">{selectedUsers.length}</p>
            </div>
            <div className="px-1 text-center">
              <p className="text-[11px] text-gray-500">已选规格</p>
              <p className="mt-0.5 text-[18px] font-bold text-gray-900">{selectedSkuTotal}</p>
            </div>
          </div>
          {enabled && participatingProducts.length === 0 && (
            <p className="mt-2 text-[11px] font-medium text-red-600">当前没有选择任何商品，购买商品不会生成米单。</p>
          )}
          <p className="mt-3 text-[11px] leading-5 text-gray-400">商品和用户同时开启才生成米单；所有商品均由管理员手动勾选，年单按全年金额赠送。</p>
          <p className="mt-1 text-[11px] leading-5 text-gray-400">一个商品只能参加一个活动。已有常规活动的商品会标记「冲突」，需先停用原活动再勾选。</p>
        </section>

        <div role="tablist" aria-label="米伴 × 以太坊设置" className="flex border-b border-gray-200">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "products"}
            onClick={() => setActiveTab("products")}
            className={`flex flex-1 items-center justify-center gap-2 border-b-2 py-3 text-[13px] font-semibold ${activeTab === "products" ? "-mb-px border-red-600 text-red-600" : "border-transparent text-gray-500"}`}
          >
            活动商品
            <span className={`rounded-full px-2 py-0.5 text-[10px] ${activeTab === "products" ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-500"}`}>
              {participatingProducts.length}/{products.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "users"}
            onClick={() => setActiveTab("users")}
            className={`flex flex-1 items-center justify-center gap-2 border-b-2 py-3 text-[13px] font-semibold ${activeTab === "users" ? "-mb-px border-red-600 text-red-600" : "border-transparent text-gray-500"}`}
          >
            活动用户
            <span className={`rounded-full px-2 py-0.5 text-[10px] ${activeTab === "users" ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-500"}`}>
              {selectedUsers.length} 人
            </span>
          </button>
        </div>

        <section className={`border-b border-gray-100 ${activeTab === "products" ? "" : "hidden"}`}>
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
            return (
              <div key={group.name} className="border-b border-gray-100 last:border-b-0">
                <div className="flex items-center gap-3 bg-gray-50/80 px-4 py-3">
                  <TriStateCheckbox
                    checked={groupFullySelected(group)}
                    indeterminate={groupPartiallySelected(group)}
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
                  const productExpanded = expandedProducts.has(product.productKey);
                  const productConflicts = conflictMap.get(product.productKey) ?? [];
                  return (
                    <div key={product.productKey} className="border-t border-gray-100">
                      <div className="flex items-start gap-3 px-4 py-3">
                        <TriStateCheckbox
                          checked={fullySelected(product)}
                          indeterminate={partiallySelected(product)}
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
                              <span className="truncate text-[13px] font-medium text-gray-900">{product.name}</span>
                              {productConflicts.length > 0 && (
                                <span className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">
                                  冲突 {productConflicts.length}
                                </span>
                              )}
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
                            const checked = selectedSet.has(product.productKey) || selectedSet.has(skuToken(product.productKey, sku.skuId));
                            return (
                              <label key={sku.skuId} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-gray-50">
                                <input
                                  type="checkbox"
                                  checked={checked}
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

        <section className={`border-b border-gray-100 ${activeTab === "users" ? "" : "hidden"}`}>
          <div className="border-b border-gray-100 px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[14px] font-bold text-gray-900">活动用户</h2>
                <p className="mt-0.5 text-[11px] text-gray-500">用户默认关闭，需要手动开启</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[11px] text-gray-500">已开启</p>
                <p className="text-[16px] font-bold text-red-600">{selectedUsers.length} 人</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input
                type="search"
                value={userKeyword}
                onChange={event => setUserKeyword(event.target.value)}
                placeholder="姓名 / 账号 / ID"
                className="h-9 min-w-0 flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 text-[12px] text-gray-900 outline-none placeholder:text-gray-400 focus:border-red-300 focus:bg-white"
              />
              <button type="button" onClick={selectCurrentUsers} disabled={userDirectory.items.length === 0 || userDirectory.loading} className="shrink-0 text-[12px] font-semibold text-red-600 disabled:opacity-40">全选当前</button>
              <button type="button" onClick={() => setSelectedUsers([])} disabled={selectedUsers.length === 0} className="shrink-0 text-[12px] text-gray-500 disabled:opacity-40">清空</button>
            </div>
          </div>

          {userDirectory.loading && <p role="status" className="px-4 py-5 text-center text-[12px] text-gray-400">正在读取用户…</p>}
          {!userDirectory.loading && userDirectory.error && (
            <div role="alert" className="px-4 py-5 text-center text-[12px] text-red-600">
              {userDirectory.error}
              <button type="button" onClick={userDirectory.reload} className="ml-2 font-semibold text-[#FF6900]">重新读取</button>
            </div>
          )}
          {!userDirectory.loading && !userDirectory.error && userDirectory.items.length === 0 && (
            <p className="px-4 py-5 text-center text-[12px] text-gray-400">没有找到匹配的用户。</p>
          )}

          {!userDirectory.loading && !userDirectory.error && userDirectory.items.map(user => {
            const checked = selectedUserSet.has(user.id);
            return (
              <label key={user.id} className="flex cursor-pointer items-center gap-3 border-t border-gray-100 px-4 py-3 hover:bg-gray-50">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={event => toggleUser(user.id, event.target.checked)}
                  className="h-[18px] w-[18px] shrink-0 rounded border-gray-300"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium text-gray-900">{user.name}</span>
                    {user.isAdmin && (
                      <span className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">管理员</span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-gray-500">
                    钱包余额：{formatUserBalance(user.balance)} USDT
                  </span>
                </span>
                <span className={`shrink-0 text-[11px] font-semibold ${checked ? "text-red-600" : "text-gray-400"}`}>
                  {checked ? "已开启" : "未开启"}
                </span>
              </label>
            );
          })}

          {!userDirectory.loading && !userDirectory.error && userDirectory.hasMore && (
            <button type="button" onClick={userDirectory.loadMore} className="block w-full border-t border-gray-100 py-3 text-center text-[12px] font-semibold text-red-600">
              加载更多
            </button>
          )}

          <p className={`border-t border-gray-100 px-4 py-3 text-[11px] leading-5 ${enabled && selectedUsers.length === 0 ? "text-red-600" : "text-gray-400"}`}>
            {enabled && selectedUsers.length === 0
              ? "当前没有开启任何用户，购买活动商品也不会生成米单。"
              : "用户和商品两项都开启才会生成米单；已开启但不在当前列表中的用户会继续保留。"}
          </p>
        </section>

      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white px-4 pt-3" style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}>
        <div
          role="status"
          aria-live="polite"
          className={`mb-2 flex items-start gap-2 rounded-xl px-3 py-2 text-[12px] leading-5 ${
            feedbackTone === "saving"
              ? "bg-blue-50 text-blue-700"
              : feedbackTone === "error"
                ? "bg-red-50 text-red-700"
                : feedbackTone === "dirty"
                  ? "bg-amber-50 text-amber-800"
                  : feedbackTone === "success"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-gray-50 text-gray-500"
          }`}
        >
          {feedbackTone === "saving" ? (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
          ) : feedbackTone === "error" || feedbackTone === "dirty" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <Check className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="min-w-0 flex-1">{feedbackText}</span>
        </div>
        <div className="flex w-full gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={handleBack} disabled={saveMutation.isPending}>{dirty ? "取消" : "返回"}</Button>
          <Button type="button" className="flex-[2]" onClick={() => void save()} disabled={saveMutation.isPending || loading || !!queryError}>
            {saveMutation.isPending ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                保存中…
              </>
            ) : saveStatus === "success" && !dirty ? (
              <>
                <Check className="mr-1.5 h-4 w-4" />
                已保存
              </>
            ) : saveStatus === "error" ? (
              "重新保存"
            ) : (
              "保存设置"
            )}
          </Button>
        </div>
      </div>

      <ActivityConflictDialog
        open={!!conflictDialog}
        title={conflictDialog?.title}
        conflicts={conflictDialog?.conflicts ?? []}
        onClose={() => setConflictDialog(null)}
      />
    </div>
  );
}
