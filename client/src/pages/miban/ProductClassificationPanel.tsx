import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Tags,
} from "lucide-react";
import { toast } from "sonner";
import type {
  MibanClassificationTags,
} from "@shared/miban-product-classification";
import { MIBAN_CLASSIFICATION_DIMENSIONS } from "@shared/miban-product-classification";
import { MIBAN_PRODUCT_SEARCH_INDEX } from "@shared/miban-limited-product-search";
import { mtrpc } from "./mibanTrpc";
import { isMibanCategoryPreview } from "./useMibanLimitedCollections";

type TaxonomyOption = { key: string; label: string; isActive: boolean };

type TaxonomyDimension = {
  key: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
  options: TaxonomyOption[];
};

type ClassificationModes = Record<string, "auto" | "manual">;

type AdminProduct = {
  key: string;
  title: string;
  brand: string;
  category: string;
  image: string;
  autoTags: MibanClassificationTags;
  manualTags: MibanClassificationTags;
  modes: ClassificationModes;
  effectiveTags: MibanClassificationTags;
};

const PREVIEW_TAXONOMY: TaxonomyDimension[] = MIBAN_CLASSIFICATION_DIMENSIONS.map(dimension => ({
  key: dimension.key,
  label: dimension.label,
  sortOrder: dimension.sortOrder,
  isActive: true,
  options: dimension.options.map(option => ({ ...option, isActive: true })),
}));

function buildPreviewProducts(): AdminProduct[] {
  return MIBAN_PRODUCT_SEARCH_INDEX.map(item => {
    const tags: MibanClassificationTags = Object.fromEntries(
      Object.entries(item.tags).map(([key, values]) => [key, [...values]])
    );
    return {
      key: item.key,
      title: item.title,
      brand: item.brandName,
      category: item.categoryLabel,
      image: item.image,
      autoTags: tags,
      manualTags: tags,
      modes: Object.fromEntries(
        MIBAN_CLASSIFICATION_DIMENSIONS.map(dimension => [dimension.key, "auto"])
      ) as ClassificationModes,
      effectiveTags: tags,
    };
  });
}

function emptyTags(): MibanClassificationTags {
  return {};
}

function TagChip({
  label,
  selected,
  disabled,
  muted,
  onClick,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  muted?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-8 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
        selected
          ? "border-orange-300 bg-orange-50 text-orange-700"
          : "border-gray-200 bg-white text-gray-500"
      } ${disabled ? "cursor-default opacity-70" : "hover:border-orange-200"} ${
        muted ? "border-dashed" : ""
      }`}
    >
      {label}
    </button>
  );
}

function ProductThumb({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-500">
        <Tags className="h-5 w-5" />
      </span>
    );
  }
  return (
    <img src={src} alt="" loading="lazy" onError={() => setFailed(true)}
      className="h-12 w-12 shrink-0 rounded-xl object-cover" />
  );
}

function ProductClassificationCard({
  product,
  taxonomy,
  preview,
  onPreviewSave,
}: {
  product: AdminProduct;
  taxonomy: TaxonomyDimension[];
  preview: boolean;
  onPreviewSave: (product: AdminProduct) => void;
}) {
  const [open, setOpen] = useState(false);
  const [modes, setModes] = useState<ClassificationModes>(product.modes);
  const [manual, setManual] = useState<MibanClassificationTags>(product.manualTags);
  const utils = mtrpc.useUtils();
  const mutation = mtrpc.limitedProduct.adminSaveProductClassification.useMutation();

  const dimensions = taxonomy.filter(dimension => dimension.isActive);
  const save = async () => {
    if (preview) {
      const effectiveTags = emptyTags();
      for (const dimension of dimensions) {
        const mode = modes[dimension.key] ?? "auto";
        effectiveTags[dimension.key] = mode === "manual"
          ? (manual[dimension.key] ?? [])
          : (product.autoTags[dimension.key] ?? []);
      }
      onPreviewSave({ ...product, modes, manualTags: manual, effectiveTags });
      toast.success(`${product.title} 的预览归类已更新（未写数据库）`);
      return;
    }
    try {
      const updated = (await mutation.mutateAsync({
        productKey: product.key,
        dimensions: dimensions.map(dimension => ({
          dimensionKey: dimension.key,
          mode: modes[dimension.key] ?? "auto",
          tags: modes[dimension.key] === "manual" ? (manual[dimension.key] ?? []) : [],
        })),
      })) as AdminProduct;
      setModes(updated.modes);
      setManual(updated.manualTags);
      toast.success(`${product.title} 的分类已保存`);
      await utils.limitedProduct.adminClassificationCatalog.invalidate();
      await utils.limitedProduct.classificationTags.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "分类保存失败，请稍后重试");
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm" data-product-classification={product.key}>
      <button type="button" onClick={() => setOpen(value => !value)}
        className="flex w-full min-w-0 items-center gap-3 p-3 text-left">
        <ProductThumb src={product.image} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[13px] font-bold text-gray-900">{product.title}</span>
          <span className="mt-1 block text-[10px] text-gray-400">{product.brand} · {product.category}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-orange-600">
          {open ? "收起" : "归类"}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-gray-50 px-3 pb-3">
          <p className="pt-2.5 text-[10px] leading-4 text-gray-400">直接点标签即可点亮或关闭；点亮后该维度改为手动归类，再点“恢复自动”可回到系统匹配。保存后立即影响前台。</p>
          <div className="mt-2 space-y-3">
            {dimensions.map(dimension => {
              const mode = modes[dimension.key] ?? "auto";
              const selected = manual[dimension.key] ?? [];
              const auto = product.autoTags[dimension.key] ?? [];
              const available = dimension.options.filter(option => option.isActive || selected.includes(option.key));
              const labels = new Map(dimension.options.map(option => [option.key, option.label]));
              const toggleTag = (key: string) => {
                setModes(previous => ({ ...previous, [dimension.key]: "manual" }));
                setManual(previous => {
                  const current = mode === "manual"
                    ? (previous[dimension.key] ?? [])
                    : [...auto];
                  const next = current.includes(key)
                    ? current.filter(item => item !== key)
                    : [...current, key];
                  return { ...previous, [dimension.key]: next };
                });
              };
              return (
                <div key={dimension.key} className="rounded-xl bg-gray-50/70 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-gray-700">{dimension.label}</span>
                    <span className="flex items-center gap-1.5">
                      <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${mode === "auto" ? "bg-gray-100 text-gray-400" : "bg-orange-100 text-orange-600"}`}>
                        {mode === "auto" ? "自动匹配" : "手动"}
                      </span>
                      {mode === "manual" && (
                        <button type="button"
                          onClick={() => {
                            setModes(previous => ({ ...previous, [dimension.key]: "auto" }));
                            setManual(previous => ({ ...previous, [dimension.key]: [...auto] }));
                          }}
                          className="text-[9px] font-medium text-gray-400 underline underline-offset-2">
                          恢复自动
                        </button>
                      )}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {mode === "auto" ? (
                      auto.length > 0 ? auto.map(key => (
                        <TagChip key={key} label={labels.get(key) ?? key} selected onClick={() => toggleTag(key)} />
                      )) : <span className="text-[10px] text-gray-400">系统未匹配到该维度，可直接点选项设置</span>
                    ) : available.length > 0 ? available.map(option => (
                      <TagChip key={option.key} label={option.label} selected={selected.includes(option.key)}
                        muted={!option.isActive} onClick={() => toggleTag(option.key)} />
                    )) : <span className="text-[10px] text-gray-400">该维度暂无可用选项</span>}
                  </div>
                  {mode === "auto" && available.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {available.filter(option => !auto.includes(option.key)).map(option => (
                        <TagChip key={option.key} label={option.label} selected={false}
                          muted={!option.isActive} onClick={() => toggleTag(option.key)} />
                      ))}
                    </div>
                  )}
                  <p className="mt-1.5 text-[9px] text-gray-400">点一下点亮，再点一下取消；没有点选的标签表示该维度不归类。</p>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[10px] text-gray-400">前台只显示归类结果，不显示这些标签。</span>
            <button type="button" onClick={() => void save()} disabled={mutation.isPending || dimensions.length === 0}
              className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-orange-500 px-3 text-[11px] font-bold text-white disabled:opacity-50">
              {mutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              保存归类
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function DimensionOptionEditor({
  dimension,
  preview,
  onPreviewChange,
}: {
  dimension: TaxonomyDimension;
  preview: boolean;
  onPreviewChange: (dimension: TaxonomyDimension) => void;
}) {
  const [label, setLabel] = useState("");
  const utils = mtrpc.useUtils();
  const mutation = mtrpc.limitedProduct.adminSaveClassificationOption.useMutation();
  const dimensionMutation = mtrpc.limitedProduct.adminSaveClassificationDimension.useMutation();

  const saveOption = async (input: {
    optionKey?: string;
    label: string;
    isActive: boolean;
    sortOrder: number;
  }) => {
    if (preview) {
      onPreviewChange({
        ...dimension,
        options: input.optionKey
          ? dimension.options.map(option => option.key === input.optionKey
            ? { ...option, label: input.label, isActive: input.isActive }
            : option)
          : [...dimension.options, {
            key: `preview-${Date.now()}`,
            label: input.label,
            isActive: true,
          }],
      });
      toast.success("预览分类选项已更新（未写数据库）");
      return;
    }
    try {
      await mutation.mutateAsync({ dimensionKey: dimension.key, ...input });
      toast.success("分类选项已更新");
      await utils.limitedProduct.adminClassificationCatalog.invalidate();
      await utils.limitedProduct.classificationTaxonomy.invalidate();
      await utils.limitedProduct.classificationTags.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "分类选项更新失败");
    }
  };

  const add = async () => {
    const value = label.trim();
    if (!value) return;
    await saveOption({
      label: value,
      isActive: true,
      sortOrder: dimension.options.length,
    });
    setLabel("");
  };

  const toggleDimension = async () => {
    const isActive = !dimension.isActive;
    if (preview) {
      onPreviewChange({ ...dimension, isActive });
      toast.success(`预览维度已${isActive ? "恢复" : "隐藏"}（未写数据库）`);
      return;
    }
    try {
      await dimensionMutation.mutateAsync({
        dimensionKey: dimension.key,
        label: dimension.label,
        sortOrder: dimension.sortOrder,
        isActive,
      });
      toast.success(`分类维度已${isActive ? "恢复" : "隐藏"}`);
      await utils.limitedProduct.adminClassificationCatalog.invalidate();
      await utils.limitedProduct.classificationTaxonomy.invalidate();
      await utils.limitedProduct.classificationTags.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "分类维度更新失败");
    }
  };

  return (
    <div className={`rounded-xl border bg-white p-3 ${dimension.isActive ? "border-gray-100" : "border-dashed border-gray-300 opacity-75"}`}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex min-w-0 items-center gap-1.5 text-[12px] font-bold text-gray-800">
          <span className="truncate">{dimension.label}</span>
          {!dimension.isActive && <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[8px] font-semibold text-gray-400">已隐藏</span>}
        </h4>
        <span className="flex shrink-0 items-center gap-1.5 text-[9px] text-gray-400">
          {dimension.options.length} 个选项
          <button type="button" aria-label={dimension.isActive ? `隐藏${dimension.label}维度` : `恢复${dimension.label}维度`}
            disabled={dimensionMutation.isPending} onClick={() => void toggleDimension()}
            className="text-gray-400 hover:text-orange-500 disabled:opacity-40">
            {dimension.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {dimension.options.map((option, index) => (
          <span key={option.key}
            className={`inline-flex min-h-8 items-center gap-1 rounded-full border px-2 text-[10px] ${
              option.isActive ? "border-gray-200 bg-gray-50 text-gray-600" : "border-dashed border-gray-200 bg-white text-gray-300"
            }`}>
            {option.label}
            <button type="button" aria-label={option.isActive ? `隐藏${option.label}` : `恢复${option.label}`}
              disabled={mutation.isPending}
              onClick={() => void saveOption({
                optionKey: option.key,
                label: option.label,
                isActive: !option.isActive,
                sortOrder: index,
              })}
              className="text-gray-400 hover:text-orange-500 disabled:opacity-40">
              {option.isActive ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5">
        <input value={label} onChange={event => setLabel(event.target.value)}
          onKeyDown={event => { if (event.key === "Enter") void add(); }}
          maxLength={64} placeholder={`新增${dimension.label}选项`}
          disabled={!dimension.isActive}
          className="min-h-9 min-w-0 flex-1 rounded-lg border border-gray-200 px-2 text-[11px] text-gray-700 outline-none focus:border-orange-400 disabled:bg-gray-50" />
        <button type="button" onClick={() => void add()} disabled={!label.trim() || mutation.isPending || !dimension.isActive}
          className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-orange-50 px-2.5 text-[10px] font-semibold text-orange-600 disabled:opacity-40">
          <Plus className="h-3 w-3" />添加
        </button>
      </div>
      {!dimension.isActive && <p className="mt-1.5 text-[9px] text-gray-400">维度已隐藏，前台不再显示；恢复后可继续维护选项。</p>}
    </div>
  );
}

function AddDimensionEditor({
  preview,
  onPreviewAdd,
  nextSortOrder,
}: {
  preview: boolean;
  onPreviewAdd: (dimension: TaxonomyDimension) => void;
  nextSortOrder: number;
}) {
  const [label, setLabel] = useState("");
  const utils = mtrpc.useUtils();
  const mutation = mtrpc.limitedProduct.adminSaveClassificationDimension.useMutation();

  const add = async () => {
    const value = label.trim();
    if (!value) return;
    if (preview) {
      onPreviewAdd({
        key: `preview-dim-${Date.now()}`,
        label: value,
        sortOrder: nextSortOrder,
        isActive: true,
        options: [],
      });
      setLabel("");
      toast.success("预览分类维度已新增（未写数据库）");
      return;
    }
    try {
      await mutation.mutateAsync({ label: value, sortOrder: nextSortOrder });
      setLabel("");
      toast.success("分类维度已新增");
      await utils.limitedProduct.adminClassificationCatalog.invalidate();
      await utils.limitedProduct.classificationTaxonomy.invalidate();
      await utils.limitedProduct.classificationTags.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "分类维度新增失败");
    }
  };

  return (
    <div className="rounded-xl border border-orange-100 bg-orange-50/50 p-3">
      <p className="text-[10px] font-semibold text-orange-700">新增分类维度</p>
      <p className="mt-0.5 text-[9px] leading-4 text-gray-400">维度不限于品牌、品类、营养成分、产地、用途、价格。比如“功效”“适用人群”“口味”，新增后再添加选项。</p>
      <div className="mt-2 flex gap-1.5">
        <input value={label} onChange={event => setLabel(event.target.value)}
          onKeyDown={event => { if (event.key === "Enter") void add(); }}
          maxLength={32} placeholder="例如：功效、适用人群"
          className="min-h-9 min-w-0 flex-1 rounded-lg border border-orange-100 bg-white px-2 text-[11px] text-gray-700 outline-none focus:border-orange-400" />
        <button type="button" onClick={() => void add()} disabled={!label.trim() || mutation.isPending}
          className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-orange-500 px-2.5 text-[10px] font-semibold text-white disabled:opacity-40">
          <Plus className="h-3 w-3" />新增维度
        </button>
      </div>
    </div>
  );
}

function CategoryBatchPanel({
  products,
  taxonomy,
  preview,
  onPreviewSave,
}: {
  products: AdminProduct[];
  taxonomy: TaxonomyDimension[];
  preview: boolean;
  onPreviewSave: (updates: AdminProduct[]) => void;
}) {
  const activeDimensions = taxonomy.filter(dimension => dimension.isActive);
  const [dimensionKey, setDimensionKey] = useState("");
  const [optionKey, setOptionKey] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const utils = mtrpc.useUtils();
  const mutation = mtrpc.limitedProduct.adminSaveClassificationBatch.useMutation();
  const preferredDimension =
    activeDimensions.find(item => item.key === "nutrition") ?? activeDimensions[0];
  const dimension = activeDimensions.find(item => item.key === dimensionKey) ?? preferredDimension;
  const options = dimension?.options.filter(option => option.isActive) ?? [];
  const option = options.find(item => item.key === optionKey) ?? options[0];

  useEffect(() => {
    if (!dimension) return;
    if (dimension.key !== dimensionKey) setDimensionKey(dimension.key);
    if (option && option.key !== optionKey) setOptionKey(option.key);
  }, [dimension, dimensionKey, option, optionKey]);

  useEffect(() => {
    if (!dimension || !option) {
      setDraft({});
      return;
    }
    setDraft(Object.fromEntries(
      products.map(product => [
        product.key,
        [...(product.effectiveTags[dimension.key] ?? [])],
      ])
    ));
  }, [dimension, option, products]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return products;
    return products.filter(product =>
      `${product.title} ${product.brand} ${product.category}`.toLowerCase().includes(keyword)
    );
  }, [products, query]);

  const changed = useMemo(() => {
    if (!dimension) return [];
    return products.filter(product => {
      const before = product.effectiveTags[dimension.key] ?? [];
      const after = draft[product.key] ?? before;
      return before.length !== after.length || before.some(value => !after.includes(value));
    });
  }, [products, dimension, draft]);

  const toggle = (product: AdminProduct) => {
    if (!dimension || !option) return;
    setDraft(previous => {
      const current = previous[product.key] ?? product.effectiveTags[dimension.key] ?? [];
      const next = current.includes(option.key)
        ? current.filter(value => value !== option.key)
        : [...current, option.key];
      return { ...previous, [product.key]: next };
    });
  };

  const save = async () => {
    if (!dimension || !option || changed.length === 0) return;
    if (preview) {
      onPreviewSave(changed.map(product => {
        const tags = draft[product.key] ?? [];
        return {
          ...product,
          modes: { ...product.modes, [dimension.key]: "manual" },
          manualTags: { ...product.manualTags, [dimension.key]: tags },
          effectiveTags: { ...product.effectiveTags, [dimension.key]: tags },
        };
      }));
      toast.success(`预览：已点亮 ${changed.length} 个商品`);
      return;
    }
    try {
      await mutation.mutateAsync({
        dimensionKey: dimension.key,
        items: changed.map(product => ({
          productKey: product.key,
          tags: draft[product.key] ?? [],
        })),
      });
      toast.success(`已保存 ${changed.length} 个商品的「${option.label}」归类`);
      await utils.limitedProduct.adminClassificationCatalog.invalidate();
      await utils.limitedProduct.classificationTags.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "批量归类保存失败，请稍后重试");
    }
  };

  if (activeDimensions.length === 0) {
    return <p className="rounded-xl border border-dashed border-gray-200 bg-white py-8 text-center text-[11px] text-gray-400">暂无启用的分类维度</p>;
  }

  return (
    <section className="rounded-2xl border border-orange-100 bg-white p-3" data-testid="category-batch-panel">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-[12px] font-bold text-gray-800">按分类批量点亮</h4>
          <p className="mt-0.5 text-[9px] leading-4 text-gray-400">先选分类和选项，再点商品后面的“点亮”。可以搜索商品，最后统一保存。</p>
        </div>
        <span className="shrink-0 rounded-full bg-orange-50 px-2 py-1 text-[9px] font-semibold text-orange-600">{changed.length} 个待保存</span>
      </div>

      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {activeDimensions.map(item => (
          <button key={item.key} type="button" onClick={() => { setDimensionKey(item.key); setOptionKey(""); }}
            className={`min-h-8 shrink-0 rounded-full border px-2.5 text-[10px] font-semibold ${dimension?.key === item.key ? "border-orange-400 bg-orange-50 text-orange-700" : "border-gray-200 bg-white text-gray-500"}`}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {options.map(item => (
          <button key={item.key} type="button" onClick={() => setOptionKey(item.key)}
            className={`min-h-8 rounded-full border px-2.5 text-[10px] font-medium ${option?.key === item.key ? "border-orange-400 bg-orange-50 text-orange-700" : "border-gray-200 bg-white text-gray-500"}`}>
            {item.label}
          </button>
        ))}
        {options.length === 0 && <span className="text-[10px] text-gray-400">该维度暂无可用选项</span>}
      </div>

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
        <input value={query} onChange={event => setQuery(event.target.value)}
          placeholder="搜索商品名称、品牌或品类"
          className="min-h-10 w-full rounded-xl border border-gray-100 bg-gray-50/60 pl-9 pr-3 text-[11px] text-gray-700 outline-none focus:border-orange-400" />
      </div>

      <div className="mt-2 space-y-1.5">
        {filtered.map(product => {
          const tags = draft[product.key] ?? product.effectiveTags[dimension?.key ?? ""] ?? [];
          const selected = option ? tags.includes(option.key) : false;
          return (
            <button key={product.key} type="button" aria-pressed={selected}
              data-testid="batch-product-row" onClick={() => toggle(product)}
              className={`flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition-colors ${selected ? "border-orange-200 bg-orange-50/60" : "border-gray-100 bg-white"}`}>
              <ProductThumb src={product.image} />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[11px] font-bold text-gray-800">{product.title}</span>
                <span className="mt-0.5 block text-[9px] text-gray-400">{product.brand} · {product.category}</span>
              </span>
              <span className={`flex min-h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[9px] font-semibold ${selected ? "bg-orange-500 text-white" : "bg-gray-100 text-gray-500"}`}>
                {selected && <Check className="h-3 w-3" />}
                {selected ? "已点亮" : "点亮"}
              </span>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="rounded-xl border border-dashed border-gray-200 bg-white py-6 text-center text-[10px] text-gray-400">没有匹配的商品</p>
        )}
      </div>

      <div className="sticky bottom-2 z-10 mt-3 rounded-xl bg-white/95 p-1 shadow-sm">
        <button type="button" onClick={() => void save()} disabled={mutation.isPending || changed.length === 0 || !option}
          className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-3 text-[11px] font-bold text-white disabled:opacity-40">
          {mutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          保存 {changed.length} 个商品的归类
        </button>
      </div>
    </section>
  );
}

export default function ProductClassificationPanel() {
  const preview = isMibanCategoryPreview();
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"product" | "category">("product");
  const [showTaxonomy, setShowTaxonomy] = useState(false);
  const [previewProducts, setPreviewProducts] = useState<AdminProduct[]>(buildPreviewProducts);
  const [previewTaxonomy, setPreviewTaxonomy] = useState<TaxonomyDimension[]>(PREVIEW_TAXONOMY);
  const catalog = mtrpc.limitedProduct.adminClassificationCatalog.useQuery(undefined, {
    staleTime: 30_000,
    retry: 1,
    enabled: !preview,
  });
  const taxonomy = preview ? previewTaxonomy : (catalog.data?.taxonomy.dimensions ?? []) as TaxonomyDimension[];
  const products = preview ? previewProducts : (catalog.data?.products ?? []) as AdminProduct[];

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return products;
    return products.filter(product =>
      `${product.title} ${product.brand} ${product.category}`.toLowerCase().includes(keyword)
    );
  }, [products, query]);

  if (!preview && catalog.isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-gray-100 bg-white py-12 text-[12px] text-gray-400">
        <Loader2 className="h-4 w-4 animate-spin" />正在读取分类目录…
      </div>
    );
  }

  if (!preview && catalog.isError) {
    return (
      <div className="rounded-2xl border border-orange-100 bg-orange-50/60 p-4 text-center">
        <p className="text-[12px] font-semibold text-orange-700">分类目录暂时无法读取</p>
        <p className="mt-1 text-[10px] leading-5 text-orange-600/70">请确认已执行分类表迁移，或稍后重试。</p>
        <button type="button" onClick={() => void catalog.refetch()}
          className="mt-2 min-h-9 rounded-lg bg-white px-3 text-[11px] font-semibold text-orange-600">重新加载</button>
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="product-classification">
      <section className="rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50 to-white p-3.5">
        <h3 className="flex items-center gap-2 text-[13px] font-bold text-gray-900">
          <ShieldCheck className="h-4 w-4 text-orange-500" />产品分类管理
          <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[9px] font-semibold text-orange-600">仅管理员可见</span>
        </h3>
        <p className="mt-1 text-[10px] leading-5 text-gray-500">每个商品可按任意多维归类：品牌、品类、营养成分、产地、用途、价格是内置维度，也可以自己新增“功效”“适用人群”“口味”等维度。未设置时系统自动匹配；手动设置后以管理员标签为准。前台只看到归类结果，不会看到后台标签。</p>
        <p className="mt-1 text-[10px] font-medium leading-5 text-orange-600">两种方式：按商品逐个点亮标签，或按分类反查一批商品批量点亮。</p>
        {preview && (
          <p className="mt-2 rounded-lg bg-white/80 px-2 py-1.5 text-[9px] font-semibold leading-4 text-orange-600">预览模式：归类与选项修改只在本页演示，不会写入数据库。确认界面后再部署。</p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5 text-[9px] font-semibold text-gray-500">
          <span className="rounded-full bg-white px-2 py-1">{products.length} 个商品</span>
          <span className="rounded-full bg-white px-2 py-1">{taxonomy.filter(dimension => dimension.isActive).length} 个启用维度</span>
          <span className="rounded-full bg-white px-2 py-1">点标签即归类</span>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-gray-100 bg-white p-1">
        {([
          ["product", "按商品归类"],
          ["category", "按分类批量归类"],
        ] as const).map(([value, label]) => (
          <button key={value} type="button" onClick={() => setViewMode(value)}
            className={`min-h-9 rounded-lg text-[11px] font-semibold transition-colors ${viewMode === value ? "bg-orange-500 text-white" : "text-gray-500"}`}>
            {label}
          </button>
        ))}
      </div>

      {viewMode === "product" ? (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input value={query} onChange={event => setQuery(event.target.value)}
              placeholder="搜索商品名称、品牌或品类"
              className="min-h-11 w-full rounded-xl border border-gray-100 bg-white pl-9 pr-3 text-[12px] text-gray-700 shadow-sm outline-none focus:border-orange-400" />
          </div>

          <div className="space-y-2">
            {filtered.map(product => (
              <ProductClassificationCard key={product.key} product={product} taxonomy={taxonomy} preview={preview}
                onPreviewSave={updated => setPreviewProducts(previous =>
                  previous.map(item => item.key === updated.key ? updated : item)
                )} />
            ))}
            {filtered.length === 0 && (
              <p className="rounded-xl border border-dashed border-gray-200 bg-white py-8 text-center text-[11px] text-gray-400">没有匹配的商品</p>
            )}
          </div>
        </>
      ) : (
        <CategoryBatchPanel products={products} taxonomy={taxonomy} preview={preview}
          onPreviewSave={updates => setPreviewProducts(previous =>
            previous.map(item => updates.find(update => update.key === item.key) ?? item)
          )} />
      )}

      <section className="rounded-2xl border border-gray-100 bg-gray-50/60 p-3">
        <button type="button" onClick={() => setShowTaxonomy(value => !value)}
          className="flex w-full items-center justify-between gap-2 text-left">
          <span>
            <span className="block text-[12px] font-bold text-gray-800">分类维度与选项维护</span>
            <span className="mt-0.5 block text-[9px] text-gray-400">可新增任意维度，再添加选项；维度或选项都可以隐藏和恢复。</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-orange-600">
            {showTaxonomy ? "收起" : "展开"}
            {showTaxonomy ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </span>
        </button>
        {showTaxonomy && (
          <div className="mt-3 space-y-2">
            <AddDimensionEditor preview={preview} nextSortOrder={taxonomy.length}
              onPreviewAdd={dimension => setPreviewTaxonomy(previous => [...previous, dimension])} />
            <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-2">
            {taxonomy.map(dimension => (
              <DimensionOptionEditor key={dimension.key} dimension={dimension} preview={preview}
                onPreviewChange={updated => setPreviewTaxonomy(previous =>
                  previous.map(item => item.key === updated.key ? updated : item)
                )} />
            ))}
            </div>
          </div>
        )}
      </section>

      <p className="px-1 text-[9px] leading-4 text-gray-400">保存归类后，限时商品列表的关键词搜索与快捷筛选会立即使用新标签。已隐藏的选项不再参与前台筛选，但历史标签仍可在商品卡片中移除。</p>
    </div>
  );
}
