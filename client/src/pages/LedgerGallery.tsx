import { useRef, useState } from "react";
import { useLocation, useRoute } from "wouter";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { resolveVenueCover } from "@/data/venueLedgers";
import { autoCompressImage } from "@/utils/imageUtils";

type GalleryImageItem = {
  id: number;
  categoryId: number;
  title: string;
  caption: string | null;
  imageUrl: string;
  sortOrder: number;
};

type GalleryCategoryItem = {
  id: number;
  name: string;
  sortOrder: number;
  images: GalleryImageItem[];
};

const PAGE_MAX = 620;
const ACCENT = "#B71C1C";
const DEFAULT_HEADER_BG =
  "radial-gradient(circle at 80% 18%, rgba(231,179,106,0.26), transparent 52%), linear-gradient(160deg, #4A100A 0%, #1A0A00 62%, #0D0400 100%)";

function useImageUpload() {
  const uploadImage = trpc.ledger.uploadLedgerImage.useMutation();
  const [uploading, setUploading] = useState(false);
  const upload = async (file: File): Promise<string | null> => {
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return null;
    }
    setUploading(true);
    try {
      const { base64 } = await autoCompressImage(file, "normal");
      const result = await uploadImage.mutateAsync({ imageData: base64 });
      if (!result?.imageUrl) throw new Error("上传未返回图片地址");
      return result.imageUrl;
    } catch (error: any) {
      toast.error(error?.message || "图片上传失败，请重试");
      return null;
    } finally {
      setUploading(false);
    }
  };
  return { upload, uploading };
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-[#FFFDF8] shadow-2xl"
        style={{ maxWidth: PAGE_MAX }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EFE4D5] px-5 pb-3 pt-4">
          <h2 className="text-lg font-bold text-[#2E1B10]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="关闭" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5EDE1] text-[#6B4A2D]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function ImagePicker({ imageUrl, onChange }: { imageUrl: string; onChange: (url: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { upload, uploading } = useImageUpload();
  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const url = await upload(file);
    if (url) onChange(url);
  };
  return (
    <>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="relative block w-full overflow-hidden rounded-[20px] border border-dashed border-[#DCC7A9] bg-[#FFF8EE] text-left"
      >
        <div className="aspect-[16/9] w-full">
          {imageUrl ? (
            <img src={imageUrl} alt="照片预览" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#B98952]">
              {uploading ? <Loader2 className="h-8 w-8 animate-spin" /> : <ImagePlus className="h-9 w-9" strokeWidth={1.4} />}
              <span className="text-xs font-medium">{uploading ? "图片上传中..." : "点击拍照或选择照片"}</span>
              <span className="text-[10px] text-[#B98952]/70">图片自动压缩后保存到腾讯云</span>
            </div>
          )}
        </div>
        {imageUrl && !uploading && (
          <span className="absolute right-2 top-2 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-semibold text-white">更换照片</span>
        )}
      </button>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="mt-4 block">
      <span className="mb-1.5 block text-xs font-semibold text-[#6B4A2D]">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-xl border border-[#E7DCCB] bg-white px-3 py-2.5 text-sm text-[#2E1B10] outline-none transition focus:border-[#B71C1C]";

export default function LedgerGallery() {
  const [, params] = useRoute("/ledger/:id/gallery");
  const [, setLocation] = useLocation();
  const ledgerId = params?.id ? Number(params.id) : 0;

  const utils = trpc.useUtils();
  const galleryQuery = trpc.ledgerGallery.get.useQuery({ ledgerId }, { enabled: Number.isFinite(ledgerId) && ledgerId > 0 });
  const coverQuery = trpc.ledgerGallery.getCover.useQuery({ ledgerId }, { enabled: Number.isFinite(ledgerId) && ledgerId > 0 });
  const menuQuery = trpc.ledgerMenu.get.useQuery({ ledgerId }, { enabled: Number.isFinite(ledgerId) && ledgerId > 0 });

  const createCategory = trpc.ledgerGallery.createCategory.useMutation();
  const updateCategory = trpc.ledgerGallery.updateCategory.useMutation();
  const deleteCategory = trpc.ledgerGallery.deleteCategory.useMutation();
  const reorderCategories = trpc.ledgerGallery.reorderCategories.useMutation();
  const createImage = trpc.ledgerGallery.createImage.useMutation();
  const updateImage = trpc.ledgerGallery.updateImage.useMutation();
  const deleteImage = trpc.ledgerGallery.deleteImage.useMutation();
  const reorderImages = trpc.ledgerGallery.reorderImages.useMutation();
  const updateCover = trpc.ledgerGallery.updateCover.useMutation();

  const [editing, setEditing] = useState(false);
  const [activeTab, setActiveTab] = useState<number | "all" | "menu">("all");
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [imageEditor, setImageEditor] = useState<{ image?: GalleryImageItem; categoryId?: number } | null>(null);
  const [categoryEditor, setCategoryEditor] = useState<{ category?: GalleryCategoryItem } | null>(null);
  const [coverEditor, setCoverEditor] = useState(false);

  const gallery = galleryQuery.data;
  const cover = coverQuery.data;
  const canManage = Boolean(gallery?.canManage || cover?.canManage);
  const config = resolveVenueCover(ledgerId).config;
  const ledgerName = gallery?.ledgerName || cover?.ledgerName || config?.name || `门店 ${ledgerId}`;
  const subtitle = cover?.subtitle || config?.subtitle || "";
  const headerUrl = cover?.headerUrl || config?.headerImage || null;
  const categories: GalleryCategoryItem[] = (gallery?.categories || []) as GalleryCategoryItem[];
  const menuEnabled = Boolean(menuQuery.data?.enabled);

  const invalidate = async () => {
    await Promise.all([
      utils.ledgerGallery.get.invalidate({ ledgerId }),
      utils.ledgerGallery.getCover.invalidate({ ledgerId }),
    ]);
  };

  const visibleImages: GalleryImageItem[] = (() => {
    if (activeTab === "menu") return [];
    if (activeTab === "all") return categories.flatMap((category) => category.images);
    return categories.find((category) => category.id === activeTab)?.images || [];
  })();

  const activeCategory = categories.find((category) => category.id === activeTab) || null;

  if (!galleryQuery.isLoading && !Number.isFinite(ledgerId)) {
    return <div className="p-10 text-center text-sm text-[#8B6B4F]">账本不存在</div>;
  }

  const handleDeleteImage = async (image: GalleryImageItem) => {
    if (!window.confirm(`确定删除照片「${image.title}」吗？`)) return;
    try {
      await deleteImage.mutateAsync({ ledgerId, imageId: image.id });
      await invalidate();
      toast.success("照片已删除");
    } catch (error: any) {
      toast.error(error?.message || "删除失败");
    }
  };

  const moveImage = async (image: GalleryImageItem, direction: -1 | 1) => {
    const category = categories.find((item) => item.id === image.categoryId);
    if (!category) return;
    const list = [...category.images];
    const index = list.findIndex((item) => item.id === image.id);
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    try {
      await reorderImages.mutateAsync({ ledgerId, categoryId: image.categoryId, orderedIds: list.map((item) => item.id) });
      await invalidate();
    } catch (error: any) {
      toast.error(error?.message || "排序失败");
    }
  };

  const moveCategory = async (category: GalleryCategoryItem, direction: -1 | 1) => {
    const list = [...categories];
    const index = list.findIndex((item) => item.id === category.id);
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    try {
      await reorderCategories.mutateAsync({ ledgerId, orderedIds: list.map((item) => item.id) });
      await invalidate();
    } catch (error: any) {
      toast.error(error?.message || "排序失败");
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F1E8] pb-[calc(32px+env(safe-area-inset-bottom))]" style={{ fontFamily: "inherit" }}>
      {/* 头图 */}
      <div
        className="relative overflow-hidden bg-[#2E1B10]"
        style={{ height: 228, backgroundImage: headerUrl ? `url(${headerUrl})` : DEFAULT_HEADER_BG, backgroundSize: "cover", backgroundPosition: config?.headerPosition || "center 45%" }}
      >
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(20,6,4,0.42) 0%, rgba(20,6,4,0.06) 32%, rgba(20,6,4,0.18) 62%, rgba(20,6,4,0.86) 100%)" }} />
        <div className="absolute inset-x-3 top-3 flex items-center justify-between">
          <button
            type="button"
            aria-label="返回账本"
            onClick={() => setLocation(`/ledger/${ledgerId}`)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/40 text-white backdrop-blur-md active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={() => setCoverEditor(true)}
                className="flex h-8 items-center gap-1.5 rounded-full border border-white/30 bg-black/45 px-3 text-[11px] font-semibold text-white backdrop-blur-md active:scale-95"
              >
                <Pencil className="h-3.5 w-3.5" />
                编辑封面
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => setEditing((value) => !value)}
                className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold backdrop-blur-md active:scale-95 ${editing ? "border-[#E7B36A] bg-[#B71C1C] text-white" : "border-white/30 bg-black/45 text-white"}`}
              >
                {editing ? <Check className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                {editing ? "完成" : "编辑相册"}
              </button>
            )}
          </div>
        </div>
        <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
          <p className="text-[9px] font-semibold tracking-[0.24em] text-[#F0D7A6]">VENUE · {ledgerId}</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-wide" style={{ textShadow: "0 2px 10px rgba(0,0,0,0.45)" }}>
            {ledgerName}
          </h1>
          {subtitle && <p className="mt-0.5 text-[11px] text-white/85">{subtitle}</p>}
          <span className="absolute bottom-0 right-0 flex h-6 items-center rounded-full border border-white/25 bg-black/40 px-2.5 text-[10px] font-semibold backdrop-blur-md">
            共 {gallery?.imageCount ?? 0} 张照片
          </span>
        </div>
      </div>

      {/* 分类标签 */}
      <div className="sticky top-0 z-10 flex overflow-x-auto border-b border-[#EADFCF] bg-[#FFFDF8]/97 px-3 py-2 whitespace-nowrap [scrollbar-width:none]">
        {([
          { key: "all" as const, label: "全部", count: gallery?.imageCount ?? 0 },
          ...categories.map((category) => ({ key: category.id, label: category.name, count: category.images.length })),
          ...(menuEnabled ? [{ key: "menu" as const, label: "菜单", count: menuQuery.data?.activeItemCount ?? 0 }] : []),
        ] as { key: number | "all" | "menu"; label: string; count: number }[]).map((tab) => {
          const on = activeTab === tab.key;
          return (
            <button
              key={String(tab.key)}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`mr-1.5 inline-flex h-7 items-center gap-1 rounded-full px-3 text-xs font-semibold ${on ? "bg-[#B71C1C] text-white" : "bg-[#F3EADF] text-[#7A5A3E]"}`}
            >
              {tab.label}
              <span className={`text-[10px] font-medium ${on ? "text-white/80" : "text-[#A58B72]"}`}>{tab.count}</span>
            </button>
          );
        })}
        {editing && (
          <button
            type="button"
            onClick={() => setCategoryEditor({})}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-[#C9A471] px-3 text-xs font-semibold text-[#A07A4C]"
          >
            <Plus className="h-3 w-3" />
            新建分类
          </button>
        )}
      </div>

      <div className="mx-auto px-3 pt-3" style={{ maxWidth: PAGE_MAX }}>
        {activeTab === "menu" ? (
          <MenuPanel
            menu={menuQuery.data}
            loading={menuQuery.isLoading}
            canManage={canManage}
            onEdit={() => setLocation(`/ledger/${ledgerId}/menu`)}
          />
        ) : (
          <>
            {/* 编辑工具条 */}
            {editing && (
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-[#EADFCF] bg-[#FFFDF8] px-3 py-2.5">
                <span className="text-xs font-semibold text-[#6B4A2D]">
                  {activeCategory ? `分类：${activeCategory.name}` : "全部照片"}
                </span>
                <div className="ml-auto flex items-center gap-2">
                  {activeCategory && (
                    <>
                      <button type="button" onClick={() => moveCategory(activeCategory, -1)} aria-label="分类前移" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5EDE1] text-[#6B4A2D]">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => moveCategory(activeCategory, 1)} aria-label="分类后移" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5EDE1] text-[#6B4A2D]">
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => setCategoryEditor({ category: activeCategory })} className="flex h-7 items-center gap-1 rounded-full bg-[#F5EDE1] px-2.5 text-xs font-semibold text-[#6B4A2D]">
                        <Pencil className="h-3 w-3" />
                        改分类
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setImageEditor({ categoryId: activeCategory?.id || categories[0]?.id })}
                    disabled={categories.length === 0}
                    className="flex h-7 items-center gap-1 rounded-full bg-[#B71C1C] px-3 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Plus className="h-3 w-3" />
                    添加照片
                  </button>
                </div>
              </div>
            )}

            {galleryQuery.isLoading ? (
              <div className="flex items-center justify-center py-16 text-sm text-[#A58B72]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                加载中...
              </div>
            ) : visibleImages.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-[22px] border border-dashed border-[#DCC7A9] bg-[#FFFDF8]/60 px-6 py-14 text-center">
                <ImageIcon className="h-10 w-10 text-[#CBA471]" strokeWidth={1.4} />
                <p className="mt-3 text-sm font-semibold text-[#6B4A2D]">还没有照片</p>
                <p className="mt-1 text-xs text-[#A58B72]">
                  {canManage ? "点击右上角「编辑相册」，添加门头、环境或菜品的照片。" : "商家还没有上传照片。"}
                </p>
              </div>
            ) : (
              visibleImages.map((image) => (
                <div key={image.id} className="relative mb-3 overflow-hidden rounded-[18px] border border-[#EADFCF] bg-white shadow-[0_4px_14px_rgba(105,66,32,0.05)]">
                  <button type="button" onClick={() => setViewerIndex(visibleImages.indexOf(image))} className="relative block w-full">
                    <img src={image.imageUrl} alt={image.title} className="block max-h-[460px] w-full object-cover" loading="lazy" />
                    {editing && (
                      <span className="absolute right-2.5 top-2.5 flex gap-1.5">
                        <span onClick={(event) => { event.stopPropagation(); setImageEditor({ image }); }} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/92 text-[#6B4A2D] shadow" role="button" aria-label="编辑照片">
                          <Pencil className="h-3.5 w-3.5" />
                        </span>
                        <span onClick={(event) => { event.stopPropagation(); void handleDeleteImage(image); }} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/92 text-[#B71C1C] shadow" role="button" aria-label="删除照片">
                          <Trash2 className="h-3.5 w-3.5" />
                        </span>
                      </span>
                    )}
                  </button>
                  <div className="flex items-center gap-2 px-3 pb-2.5 pt-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#2E1B10]">{image.title}</p>
                      <p className="mt-0.5 truncate text-[10px] text-[#A58B72]">
                        {categories.find((category) => category.id === image.categoryId)?.name}
                        {image.caption ? ` · ${image.caption}` : ""}
                      </p>
                    </div>
                    {editing && (
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => moveImage(image, -1)} aria-label="前移" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F7EFE3] text-[#6B4A2D]">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => moveImage(image, 1)} aria-label="后移" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F7EFE3] text-[#6B4A2D]">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {editing && categories.length > 0 && visibleImages.length > 0 && (
              <button
                type="button"
                onClick={() => setImageEditor({ categoryId: activeCategory?.id || categories[0]?.id })}
                className="mb-3 flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-[16px] border-[1.5px] border-dashed border-[#C9A471] bg-white/50 text-xs font-semibold text-[#A07A4C]"
              >
                <ImagePlus className="h-6 w-6" />
                添加照片（自动压缩上传）
              </button>
            )}
          </>
        )}
      </div>

      {viewerIndex !== null && visibleImages[viewerIndex] && (
        <div className="fixed inset-0 z-[90] flex flex-col bg-black">
          <div className="flex items-center justify-between px-4 py-3">
            <button type="button" onClick={() => setViewerIndex(null)} aria-label="关闭" className="text-white">
              <X className="h-6 w-6" />
            </button>
            <span className="text-sm text-white">
              {viewerIndex + 1} / {visibleImages.length}
            </span>
            <span className="w-6" />
          </div>
          <div className="relative flex flex-1 items-center justify-center px-2">
            {viewerIndex > 0 && (
              <button type="button" onClick={() => setViewerIndex((value) => (value ?? 0) - 1)} className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white">
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <img src={visibleImages[viewerIndex].imageUrl} alt={visibleImages[viewerIndex].title} className="max-h-full max-w-full object-contain" />
            {viewerIndex < visibleImages.length - 1 && (
              <button type="button" onClick={() => setViewerIndex((value) => (value ?? 0) + 1)} className="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white">
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>
          <div className="bg-black/80 px-4 py-4">
            <p className="text-sm font-semibold text-white">{visibleImages[viewerIndex].title}</p>
            {visibleImages[viewerIndex].caption && <p className="mt-1 text-xs text-gray-300">{visibleImages[viewerIndex].caption}</p>}
          </div>
        </div>
      )}

      {imageEditor && (
        <ImageEditorModal
          ledgerId={ledgerId}
          categories={categories}
          initial={imageEditor}
          onClose={() => setImageEditor(null)}
          onSaved={async () => {
            await invalidate();
            setImageEditor(null);
          }}
          createImage={createImage}
          updateImage={updateImage}
        />
      )}

      {categoryEditor && (
        <CategoryEditorModal
          ledgerId={ledgerId}
          category={categoryEditor.category}
          onClose={() => setCategoryEditor(null)}
          onSaved={async () => {
            await invalidate();
            setCategoryEditor(null);
          }}
          onCreate={async (name) => {
            const result = await createCategory.mutateAsync({ ledgerId, name });
            setActiveTab(result.id);
          }}
          onUpdate={async (id, name) => {
            await updateCategory.mutateAsync({ ledgerId, categoryId: id, name });
          }}
          onDelete={async (id) => {
            await deleteCategory.mutateAsync({ ledgerId, categoryId: id });
            if (activeTab === id) setActiveTab("all");
          }}
        />
      )}

      {coverEditor && (
        <CoverEditorModal
          ledgerId={ledgerId}
          current={cover}
          fallbackSubtitle={subtitle}
          onClose={() => setCoverEditor(false)}
          onSaved={async () => {
            await invalidate();
            setCoverEditor(false);
          }}
          save={async (cardUrl, headerUrl, nextSubtitle) => {
            await updateCover.mutateAsync({ ledgerId, cardUrl, headerUrl, subtitle: nextSubtitle });
          }}
        />
      )}
    </div>
  );
}

function MenuPanel({
  menu,
  loading,
  canManage,
  onEdit,
}: {
  menu: any;
  loading: boolean;
  canManage: boolean;
  onEdit: () => void;
}) {
  const [activeCategory, setActiveCategory] = useState<number | null>(null);
  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-[#A58B72]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        加载中...
      </div>
    );
  }
  const categories = menu?.categories || [];
  const current = categories.find((item: any) => item.id === activeCategory) || categories[0];
  const items = current?.items?.filter((item: any) => item.isActive) || [];
  return (
    <>
      {categories.length > 0 && (
        <div className="mb-3 flex gap-1.5 overflow-x-auto whitespace-nowrap">
          {categories.map((category: any) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setActiveCategory(category.id)}
              className={`h-7 rounded-full px-3 text-xs font-semibold ${current?.id === category.id ? "bg-[#B71C1C] text-white" : "bg-[#F3EADF] text-[#7A5A3E]"}`}
            >
              {category.name}
            </button>
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[22px] border border-dashed border-[#DCC7A9] bg-[#FFFDF8]/60 px-6 py-14 text-center">
          <UtensilsCrossed className="h-10 w-10 text-[#CBA471]" strokeWidth={1.4} />
          <p className="mt-3 text-sm font-semibold text-[#6B4A2D]">还没有菜品</p>
          <p className="mt-1 text-xs text-[#A58B72]">菜单和相册共用，分类、菜品和价格由商家自己编辑。</p>
        </div>
      ) : (
        items.map((item: any) => (
          <div key={item.id} className="mb-2.5 flex gap-2.5 rounded-[16px] border border-[#EADFCF] bg-white p-2.5 shadow-[0_3px_12px_rgba(105,66,32,0.05)]">
            <div className="h-[78px] w-[78px] flex-shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-[#F7C97B] to-[#C25A2C]">
              {item.imageUrl ? (
                <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[9px] font-semibold tracking-[0.18em] text-white/90">菜品图</div>
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="truncate text-sm font-bold text-[#2E1B10]">{item.name}</p>
              {item.subtitle && <p className="mt-0.5 truncate text-[10px] text-[#A58B72]">{item.subtitle}</p>}
              <p className="mt-auto text-base font-extrabold text-[#C62828]">{item.priceText || "价格待定"}</p>
            </div>
          </div>
        ))
      )}
      {canManage && (
        <button type="button" onClick={onEdit} className="flex h-14 w-full items-center justify-center gap-1.5 rounded-[16px] border border-[#E4CFB1] bg-[#FFF9F0] text-sm font-semibold text-[#8A5A2B]">
          <Pencil className="h-4 w-4" />
          编辑菜单
        </button>
      )}
    </>
  );
}

function ImageEditorModal({
  ledgerId,
  categories,
  initial,
  onClose,
  onSaved,
  createImage,
  updateImage,
}: {
  ledgerId: number;
  categories: GalleryCategoryItem[];
  initial: { image?: GalleryImageItem; categoryId?: number };
  onClose: () => void;
  onSaved: () => Promise<void>;
  createImage: any;
  updateImage: any;
}) {
  const image = initial.image;
  const [title, setTitle] = useState(image?.title || "");
  const [caption, setCaption] = useState(image?.caption || "");
  const [imageUrl, setImageUrl] = useState(image?.imageUrl || "");
  const [categoryId, setCategoryId] = useState<number>(image?.categoryId || initial.categoryId || categories[0]?.id || 0);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!imageUrl) return toast.error("请先上传照片");
    if (!title.trim()) return toast.error("请填写照片标题");
    if (!categoryId) return toast.error("请选择分类");
    setSaving(true);
    try {
      const payload = { ledgerId, categoryId, title: title.trim(), caption: caption.trim() || null, imageUrl };
      if (image) await updateImage.mutateAsync({ ...payload, imageId: image.id });
      else await createImage.mutateAsync(payload);
      toast.success(image ? "照片已更新" : "照片已添加");
      await onSaved();
    } catch (error: any) {
      toast.error(error?.message || "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={image ? "编辑照片" : "添加照片"} onClose={onClose}>
      <ImagePicker imageUrl={imageUrl} onChange={setImageUrl} />
      <Field label="照片标题">
        <input className={inputCls} value={title} maxLength={80} placeholder="例如：门店门头" onChange={(event) => setTitle(event.target.value)} />
      </Field>
      <Field label="分类">
        <select className={inputCls} value={categoryId} onChange={(event) => setCategoryId(Number(event.target.value))}>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
      </Field>
      <Field label="说明（选填）">
        <input className={inputCls} value={caption} maxLength={160} placeholder="例如：营业时间 09:00-21:00" onChange={(event) => setCaption(event.target.value)} />
      </Field>
      <button type="button" disabled={saving} onClick={submit} className="mt-5 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#B71C1C] text-sm font-semibold text-white disabled:opacity-60">
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        保存
      </button>
    </Modal>
  );
}

function CategoryEditorModal({
  ledgerId,
  category,
  onClose,
  onSaved,
  onCreate,
  onUpdate,
  onDelete,
}: {
  ledgerId: number;
  category?: GalleryCategoryItem;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onCreate: (name: string) => Promise<void>;
  onUpdate: (id: number, name: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const [name, setName] = useState(category?.name || "");
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!name.trim()) return toast.error("请填写分类名称");
    setSaving(true);
    try {
      if (category) await onUpdate(category.id, name.trim());
      else await onCreate(name.trim());
      toast.success(category ? "分类已更新" : "分类已新建");
      await onSaved();
    } catch (error: any) {
      toast.error(error?.message || "保存失败");
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!category) return;
    if (!window.confirm(`确定删除分类「${category.name}」吗？`)) return;
    setSaving(true);
    try {
      await onDelete(category.id);
      toast.success("分类已删除");
      await onSaved();
    } catch (error: any) {
      toast.error(error?.message || "删除失败");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title={category ? "改分类" : "新建分类"} onClose={onClose}>
      <Field label="分类名称">
        <input className={inputCls} value={name} maxLength={40} placeholder="例如：门头、内部环境、包间、菜品" onChange={(event) => setName(event.target.value)} />
      </Field>
      <button type="button" disabled={saving} onClick={submit} className="mt-5 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#B71C1C] text-sm font-semibold text-white disabled:opacity-60">
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        保存
      </button>
      {category && (
        <button type="button" disabled={saving} onClick={remove} className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[#F0C9C9] bg-[#FFF5F5] text-sm font-semibold text-[#B71C1C]">
          <Trash2 className="h-4 w-4" />
          删除分类
        </button>
      )}
    </Modal>
  );
}

function CoverEditorModal({
  ledgerId,
  current,
  fallbackSubtitle,
  onClose,
  onSaved,
  save,
}: {
  ledgerId: number;
  current?: { cardUrl?: string | null; headerUrl?: string | null; subtitle?: string | null } | null;
  fallbackSubtitle: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
  save: (cardUrl: string | null, headerUrl: string | null, subtitle: string | null) => Promise<void>;
}) {
  const [cardUrl, setCardUrl] = useState(current?.cardUrl || "");
  const [headerUrl, setHeaderUrl] = useState(current?.headerUrl || "");
  const [subtitle, setSubtitle] = useState(current?.subtitle || fallbackSubtitle);
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    setSaving(true);
    try {
      await save(cardUrl || null, headerUrl || null, subtitle.trim() || null);
      toast.success("封面已保存");
      await onSaved();
    } catch (error: any) {
      toast.error(error?.message || "保存失败");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title="编辑封面" onClose={onClose}>
      <p className="mb-3 text-xs leading-5 text-[#8B6B4F]">上传一张门店门头照片：列表卡片和详情页头图都用这张图。建议宽图（约 2:1），横向、正对平视。</p>
      <Field label="门头照片">
        <ImagePicker imageUrl={headerUrl} onChange={(url) => { setHeaderUrl(url); if (!cardUrl) setCardUrl(url); }} />
      </Field>
      <Field label="副标题（选填）">
        <input className={inputCls} value={subtitle} maxLength={160} placeholder="例如：皮肤管理 · SPA · 美肌" onChange={(event) => setSubtitle(event.target.value)} />
      </Field>
      <button type="button" disabled={saving} onClick={submit} className="mt-5 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#B71C1C] text-sm font-semibold text-white disabled:opacity-60">
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        保存封面
      </button>
    </Modal>
  );
}
