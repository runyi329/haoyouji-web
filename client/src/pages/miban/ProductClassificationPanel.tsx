import { useMemo, useState } from "react";
import {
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
          <p className="pt-2.5 text-[10px] leading-4 text-gray-400">每一维可单独选择自动或手动。手动保存后立即覆盖前台归类；没有保存的维度继续使用系统自动匹配。</p>
          <div className="mt-2 space-y-3">
            {dimensions.map(dimension => {
              const mode = modes[dimension.key] ?? "auto";
              const selected = manual[dimension.key] ?? [];
              const auto = product.autoTags[dimension.key] ?? [];
              const available = dimension.options.filter(option => option.isActive || selected.includes(option.key));
              const labels = new Map(dimension.options.map(option => [option.key, option.label]));
              const toggleTag = (key: string) => {
                if (mode !== "manual") return;
                setManual(previous => {
                  const current = previous[dimension.key] ?? [];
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
                    <div role="tablist" aria-label={`${dimension.label}归类方式`} className="flex rounded-lg bg-white p-0.5">
                      {(["auto", "manual"] as const).map(value => (
                        <button key={value} type="button" role="tab" aria-selected={mode === value}
                          onClick={() => setModes(previous => ({ ...previous, [dimension.key]: value }))}
                          className={`min-h-7 rounded-md px-2 text-[10px] font-semibold ${mode === value ? "bg-orange-500 text-white" : "text-gray-400"}`}>
                          {value === "auto" ? "自动" : "手动"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {mode === "auto" ? (
                      auto.length > 0 ? auto.map(key => (
                        <TagChip key={key} label={labels.get(key) ?? key} selected disabled />
                      )) : <span className="text-[10px] text-gray-400">系统未匹配到该维度</span>
                    ) : available.length > 0 ? available.map(option => (
                      <TagChip key={option.key} label={option.label} selected={selected.includes(option.key)}
                        muted={!option.isActive} onClick={() => toggleTag(option.key)} />
                    )) : <span className="text-[10px] text-gray-400">该维度暂无可用选项</span>}
                  </div>
                  {mode === "manual" && (
                    <p className="mt-1.5 text-[9px] text-gray-400">点选标签即可增删；未点选任何标签表示该维度不归类。</p>
                  )}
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

export default function ProductClassificationPanel() {
  const preview = isMibanCategoryPreview();
  const [query, setQuery] = useState("");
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
        {preview && (
          <p className="mt-2 rounded-lg bg-white/80 px-2 py-1.5 text-[9px] font-semibold leading-4 text-orange-600">预览模式：归类与选项修改只在本页演示，不会写入数据库。确认界面后再部署。</p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5 text-[9px] font-semibold text-gray-500">
          <span className="rounded-full bg-white px-2 py-1">{products.length} 个商品</span>
          <span className="rounded-full bg-white px-2 py-1">{taxonomy.filter(dimension => dimension.isActive).length} 个启用维度</span>
          <span className="rounded-full bg-white px-2 py-1">自动 + 手动双模式</span>
        </div>
      </section>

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
