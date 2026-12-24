import { Fragment, useEffect, useRef, useState } from "react";
import { useLocation, useRoute } from "wouter";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  FolderInput,
  Images,
  LayoutGrid,
  Rows3,
  Square,
  Crop,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  MoreHorizontal,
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
import { ImageCropDialog } from "@/components/ImageCropDialog";

type GalleryImageItem = {
  id: number;
  categoryId: number | null;
  title: string;
  caption: string | null;
  imageUrl: string;
  sortOrder: number;
};

type GalleryCategoryItem = {
  id: number;
  name: string;
  sortOrder: number;
  coverUrl: string | null;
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

function coverSourceUrl(src: string) {
  return src.startsWith("http") ? `${window.location.origin}/api/gallery/cover-source?url=${encodeURIComponent(src)}` : src;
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

function UploadCoverButton({ onPicked }: { onPicked: (url: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { upload, uploading } = useImageUpload();
  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const url = await upload(file);
    if (url) onPicked(url);
  };
  return (
    <>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#E4CFB1] bg-[#FFF9F0] text-xs font-semibold text-[#8A5A2B] disabled:opacity-60">
        {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
        上传封面照片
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
  const updateView = trpc.ledgerGallery.updateView.useMutation();

  const [editing, setEditing] = useState(false);
  const [activeTab, setActiveTab] = useState<number | "all" | "menu">("all");
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [imageEditor, setImageEditor] = useState<{ image?: GalleryImageItem; categoryId?: number } | null>(null);
  const [categoryEditor, setCategoryEditor] = useState<{ category?: GalleryCategoryItem } | null>(null);
  const [coverEditor, setCoverEditor] = useState(false);
  const [albumOpen, setAlbumOpen] = useState<number | null>(null);
  const [moveTarget, setMoveTarget] = useState<GalleryImageItem | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menuOpen]);

  const gallery = galleryQuery.data;
  const cover = coverQuery.data;
  const canManage = Boolean(gallery?.canManage || cover?.canManage);
  const config = resolveVenueCover(ledgerId).config;
  const ledgerName = gallery?.ledgerName || cover?.ledgerName || config?.name || `门店 ${ledgerId}`;
  const subtitle = cover?.subtitle || config?.subtitle || "";
  const headerUrl = cover?.headerUrl || config?.headerImage || null;
  const categories: GalleryCategoryItem[] = (gallery?.categories || []) as GalleryCategoryItem[];
  const menuEnabled = Boolean(menuQuery.data?.enabled);
  const viewMode: "album" | "list" = gallery?.viewMode || "list";
  const albumColumns: 1 | 2 = gallery?.albumColumns === 1 ? 1 : 2;
  const albumMode = viewMode === "album" && activeTab !== "menu";
  const openedAlbum = albumMode && albumOpen ? categories.find((category) => category.id === albumOpen) || null : null;

  const invalidate = async () => {
    await Promise.all([
      utils.ledgerGallery.get.invalidate({ ledgerId }),
      utils.ledgerGallery.getCover.invalidate({ ledgerId }),
    ]);
  };

  const listColumns: 1 | 2 = (gallery as any)?.listColumns === 2 ? 2 : 1;
  const saveView = async (nextView: "album" | "list", nextColumns?: 1 | 2) => {
    try {
      await updateView.mutateAsync({ ledgerId, viewMode: nextView, albumColumns: nextColumns || albumColumns });
      await utils.ledgerGallery.get.invalidate({ ledgerId });
    } catch (error: any) {
      toast.error(error?.message || "切换失败");
    }
  };

  const saveListColumns = async (nextColumns: 1 | 2) => {
    try {
      await updateView.mutateAsync({ ledgerId, listColumns: nextColumns });
      await utils.ledgerGallery.get.invalidate({ ledgerId });
    } catch (error: any) {
      toast.error(error?.message || "切换失败");
    }
  };

  const unassignedImages: GalleryImageItem[] = (galleryQuery.data as any)?.unassigned || [];

  const moveImageTo = async (image: GalleryImageItem, targetCategoryId: number | null) => {
    if (image.categoryId === targetCategoryId) {
      setMoveTarget(null);
      return;
    }
    try {
      await updateImage.mutateAsync({ ledgerId, imageId: image.id, categoryId: targetCategoryId });
      await invalidate();
      toast.success(targetCategoryId ? `已移动到「${categories.find((category) => category.id === targetCategoryId)?.name || "相册"}」` : "已移出相册");
    } catch (error: any) {
      toast.error(error?.message || "移动失败");
    } finally {
      setMoveTarget(null);
    }
  };

  const setAlbumCover = async (category: GalleryCategoryItem, image: GalleryImageItem | null) => {
    try {
      await updateCategory.mutateAsync({ ledgerId, categoryId: category.id, coverUrl: image ? image.imageUrl : null });
      await invalidate();
      toast.success(image ? "相册封面已设置" : "已恢复默认封面");
    } catch (error: any) {
      toast.error(error?.message || "设置封面失败");
    }
  };

  const visibleImages: GalleryImageItem[] = (() => {
    if (activeTab === "menu") return [];
    if (activeTab === "all") return [...unassignedImages, ...categories.flatMap((category) => category.images)];
    return categories.find((category) => category.id === activeTab)?.images || [];
  })();

  const activeCategory = categories.find((category) => category.id === activeTab) || null;
  const viewerImages: GalleryImageItem[] = openedAlbum ? openedAlbum.images : visibleImages;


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
      await reorderImages.mutateAsync({ ledgerId, categoryId: category.id, orderedIds: list.map((item) => item.id) });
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
          {canManage && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-label="相册设置"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((value) => !value)}
                className={`flex h-8 w-8 items-center justify-center rounded-full border text-white backdrop-blur-md active:scale-95 ${editing ? "border-[#E7B36A] bg-[#B71C1C]" : "border-white/25 bg-black/40"}`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-10 z-30 w-36 overflow-hidden rounded-2xl border border-[#EFE4D5] bg-[#FFFDF8] py-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setCoverEditor(true);
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] font-semibold text-[#2E1B10] active:bg-[#F5EDE1]"
                  >
                    <ImageIcon className="h-4 w-4 text-[#B71C1C]" />
                    编辑封面
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setEditing((value) => !value);
                    }}
                    className="flex w-full items-center gap-2.5 border-t border-[#F1E7D8] px-3.5 py-2.5 text-left text-[13px] font-semibold text-[#2E1B10] active:bg-[#F5EDE1]"
                  >
                    {editing ? <Check className="h-4 w-4 text-[#B71C1C]" /> : <Pencil className="h-4 w-4 text-[#B71C1C]" />}
                    {editing ? "完成编辑" : "编辑相册"}
                  </button>
                </div>
              )}
            </div>
          )}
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
      <div className={`sticky top-0 z-10 ${albumMode ? "hidden" : ""}`}>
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
                {openedAlbum ? (
                  <button type="button" onClick={() => setAlbumOpen(null)} className="flex h-7 items-center gap-1 rounded-full bg-[#F5EDE1] px-2.5 text-xs font-semibold text-[#6B4A2D]">
                    <ChevronLeft className="h-3.5 w-3.5" />
                    全部相册
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-[#6B4A2D]">
                    {activeCategory ? `分类：${activeCategory.name}` : "全部照片"}
                  </span>
                )}
                <div className="flex items-center gap-1 rounded-full bg-[#F5EDE1] p-0.5">
                  <button
                    type="button"
                    onClick={() => { setActiveTab("all"); void saveView("list", albumColumns); }}
                    className={`flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-semibold ${viewMode === "list" ? "bg-white text-[#B71C1C] shadow-sm" : "text-[#7A5A3E]"}`}
                  >
                    <Rows3 className="h-3 w-3" />
                    陈列
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveView("album", albumColumns)}
                    className={`flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-semibold ${viewMode === "album" ? "bg-white text-[#B71C1C] shadow-sm" : "text-[#7A5A3E]"}`}
                  >
                    <Images className="h-3 w-3" />
                    相册
                  </button>
                </div>
                {viewMode === "list" && editing && (
                  <div className="flex items-center gap-1 rounded-full bg-[#F5EDE1] p-0.5">
                    <button
                      type="button"
                      aria-label="陈列一行两张"
                      onClick={() => void saveListColumns(2)}
                      className={`flex h-6 w-6 items-center justify-center rounded-full ${listColumns === 2 ? "bg-white text-[#B71C1C] shadow-sm" : "text-[#7A5A3E]"}`}
                    >
                      <LayoutGrid className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="陈列一行一张"
                      onClick={() => void saveListColumns(1)}
                      className={`flex h-6 w-6 items-center justify-center rounded-full ${listColumns === 1 ? "bg-white text-[#B71C1C] shadow-sm" : "text-[#7A5A3E]"}`}
                    >
                      <Rows3 className="h-3 w-3" />
                    </button>
                  </div>
                )}
                {viewMode === "album" && (
                  <div className="flex items-center gap-1 rounded-full bg-[#F5EDE1] p-0.5">
                    <button
                      type="button"
                      aria-label="一行两个相册"
                      onClick={() => void saveView("album", 2)}
                      className={`flex h-6 w-6 items-center justify-center rounded-full ${albumColumns === 2 ? "bg-white text-[#B71C1C] shadow-sm" : "text-[#7A5A3E]"}`}
                    >
                      <LayoutGrid className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="一行一个相册"
                      onClick={() => void saveView("album", 1)}
                      className={`flex h-6 w-6 items-center justify-center rounded-full ${albumColumns === 1 ? "bg-white text-[#B71C1C] shadow-sm" : "text-[#7A5A3E]"}`}
                    >
                      <Square className="h-3 w-3" />
                    </button>
                  </div>
                )}
                <div className="ml-auto flex items-center gap-2">
                  {openedAlbum ? (
                    <button type="button" onClick={() => setCategoryEditor({ category: openedAlbum })} className="flex h-7 items-center gap-1 rounded-full bg-[#F5EDE1] px-2.5 text-xs font-semibold text-[#6B4A2D]">
                      <Pencil className="h-3 w-3" />
                      相册设置
                    </button>
                  ) : null}
                  {activeCategory && !openedAlbum && (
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
                    onClick={() => setImageEditor(openedAlbum?.id ? { categoryId: openedAlbum.id } : {})}
                    className="flex h-7 items-center gap-1 rounded-full bg-[#B71C1C] px-3 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Plus className="h-3 w-3" />
                    添加照片
                  </button>
                </div>
              </div>
            )}

            {albumMode && !openedAlbum ? (
              galleryQuery.isLoading ? (
                <div className="flex items-center justify-center py-16 text-sm text-[#A58B72]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  加载中...
                </div>
              ) : categories.length === 0 && unassignedImages.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-[22px] border border-dashed border-[#DCC7A9] bg-[#FFFDF8]/60 px-6 py-14 text-center">
                  <Images className="h-10 w-10 text-[#CBA471]" strokeWidth={1.4} />
                  <p className="mt-3 text-sm font-semibold text-[#6B4A2D]">还没有相册</p>
                  <p className="mt-1 text-xs text-[#A58B72]">{canManage ? "添加照片时可直接新建相册，或者先不选相册。" : "商家还没有上传照片。"}</p>
                </div>
              ) : (
                <div className={`grid gap-2.5 ${albumColumns === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
                  {categories.map((category, albumIndex) => {
                    const cover = category.coverUrl || category.images[0]?.imageUrl || "";
                    const newTile = editing && albumIndex === 0 ? (
                      <button
                        type="button"
                        onClick={() => setCategoryEditor({})}
                        className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-[18px] border-[1.5px] border-dashed border-[#C9A471] bg-white/50 text-xs font-semibold text-[#A07A4C] ${albumColumns === 2 ? "aspect-square" : "h-24"}`}
                      >
                        <ImagePlus className="h-5 w-5" />
                        新建相册
                      </button>
                    ) : null;
                    const card = (
                      <div key={category.id} className="overflow-hidden rounded-[18px] border border-[#EADFCF] bg-white shadow-[0_4px_14px_rgba(105,66,32,0.05)]">
                        <button type="button" onClick={() => setAlbumOpen(category.id)} className="block w-full text-left">
                          <div className={`relative w-full overflow-hidden bg-[#F3EADF] ${albumColumns === 2 ? "aspect-square" : "aspect-[16/9]"}`}>
                            {cover ? (
                              <img src={cover} alt={category.name} className="h-full w-full object-cover" loading="lazy" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#CBA471]">
                                <Images className="h-8 w-8" strokeWidth={1.3} />
                              </div>
                            )}
                            <span
                              style={{ position: "absolute", top: "auto", left: "auto", right: 8, bottom: 8, width: "auto", height: "auto" }}
                              className="rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold leading-4 text-white"
                            >
                              {category.images.length} 张
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 px-3 py-2">
                            <p className="truncate text-[13px] font-bold text-[#2E1B10]">{category.name}</p>
                            {category.coverUrl && <span className="flex-shrink-0 rounded-full bg-[#FBEDEC] px-1.5 py-px text-[9px] font-semibold text-[#B71C1C]">自定封面</span>}
                          </div>
                        </button>
                        {editing && (
                          <div className="flex gap-1.5 border-t border-[#F1E7D8] px-3 py-2">
                            <button type="button" onClick={() => setCategoryEditor({ category })} className="flex h-7 flex-1 items-center justify-center gap-1 rounded-full bg-[#F5EDE1] text-[11px] font-semibold text-[#6B4A2D]">
                              <ImageIcon className="h-3 w-3" />
                              封面
                            </button>
                            <button type="button" onClick={() => moveCategory(category, -1)} aria-label="相册前移" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F7EFE3] text-[#6B4A2D]">
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => moveCategory(category, 1)} aria-label="相册后移" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F7EFE3] text-[#6B4A2D]">
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                    return editing && albumIndex === 0 ? (
                      <Fragment key={`album-${category.id}`}>{newTile}{card}</Fragment>
                    ) : card;
                  })}
                  {editing && categories.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setCategoryEditor({})}
                      className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-[18px] border-[1.5px] border-dashed border-[#C9A471] bg-white/50 text-xs font-semibold text-[#A07A4C] ${albumColumns === 2 ? "aspect-square" : "h-24"}`}
                    >
                      <ImagePlus className="h-5 w-5" />
                      新建相册
                    </button>
                  )}
                  {unassignedImages.length > 0 && (
                    <div className={`${albumColumns === 2 ? "col-span-2" : ""}`}>
                      <p className="mb-1.5 px-0.5 text-xs font-semibold text-[#6B4A2D]">未放入相册 · {unassignedImages.length} 张</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        {unassignedImages.map((image) => (
                          <div key={image.id} className="overflow-hidden rounded-[18px] border border-[#EADFCF] bg-white">
                            <button type="button" onClick={() => { setAlbumOpen(null); setViewerIndex(visibleImages.indexOf(image)); }} className="block aspect-square w-full">
                              <img src={image.imageUrl} alt={image.title} className="h-full w-full object-cover" loading="lazy" />
                            </button>
                            {editing && (
                              <div className="flex justify-center gap-1.5 border-t border-[#F1E7D8] px-2 py-2">
                                <button type="button" onClick={() => setImageEditor({ image })} aria-label="编辑照片" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F7EFE3] text-[#6B4A2D]">
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button type="button" onClick={() => setMoveTarget(image)} aria-label="移动到相册" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F7EFE3] text-[#6B4A2D]">
                                  <FolderInput className="h-3.5 w-3.5" />
                                </button>
                                <button type="button" onClick={() => void handleDeleteImage(image)} aria-label="删除照片" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FBEDEC] text-[#B71C1C]">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            ) : galleryQuery.isLoading ? (
              <div className="flex items-center justify-center py-16 text-sm text-[#A58B72]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                加载中...
              </div>
            ) : visibleImages.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-[22px] border border-dashed border-[#DCC7A9] bg-[#FFFDF8]/60 px-6 py-14 text-center">
                <ImageIcon className="h-10 w-10 text-[#CBA471]" strokeWidth={1.4} />
                <p className="mt-3 text-sm font-semibold text-[#6B4A2D]">还没有照片</p>
                <p className="mt-1 text-xs text-[#A58B72]">
                  {canManage ? "点击右上角「⋯」菜单进入编辑相册，添加门头、环境或菜品的照片。" : "商家还没有上传照片。"}
                </p>
              </div>
            ) : openedAlbum ? (
              <>
                {openedAlbum.images.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-[22px] border border-dashed border-[#DCC7A9] bg-[#FFFDF8]/60 px-6 py-12 text-center">
                    <ImageIcon className="h-9 w-9 text-[#CBA471]" strokeWidth={1.4} />
                    <p className="mt-3 text-sm font-semibold text-[#6B4A2D]">「{openedAlbum.name}」还没有照片</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {openedAlbum.images.map((image, index) => (
                      <div key={image.id} className="relative overflow-hidden rounded-[14px] border border-[#EADFCF] bg-white">
                        <button type="button" onClick={() => setViewerIndex(index)} className="block aspect-square w-full">
                          <img src={image.imageUrl} alt={image.title} className="h-full w-full object-cover" loading="lazy" />
                        </button>
                        <div className="flex items-center gap-1 px-2 py-1.5">
                          <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-[#2E1B10]">{image.title}</p>
                          {editing && (
                            <>
                              <button type="button" onClick={() => setImageEditor({ image })} aria-label="编辑照片" className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#F7EFE3] text-[#6B4A2D]">
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button type="button" onClick={() => setMoveTarget(image)} aria-label="移动到相册" className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#F7EFE3] text-[#6B4A2D]">
                                <FolderInput className="h-3 w-3" />
                              </button>
                              <button type="button" onClick={() => void handleDeleteImage(image)} aria-label="删除照片" className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#FFF1F1] text-[#B71C1C]">
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {editing && (
                  <button
                    type="button"
                    onClick={() => setImageEditor({ categoryId: openedAlbum.id })}
                    className="mt-2 flex h-20 w-full flex-col items-center justify-center gap-1 rounded-[16px] border-[1.5px] border-dashed border-[#C9A471] bg-white/50 text-xs font-semibold text-[#A07A4C]"
                  >
                    <ImagePlus className="h-5 w-5" />
                    添加照片
                  </button>
                )}
              </>
            ) : listColumns === 2 ? (
              <div className="grid grid-cols-2 gap-2.5">
                {visibleImages.map((image) => (
                  <div key={image.id} className="relative overflow-hidden rounded-[18px] border border-[#EADFCF] bg-white shadow-[0_4px_14px_rgba(105,66,32,0.05)]">
                    <button type="button" onClick={() => setViewerIndex(visibleImages.indexOf(image))} className="relative block aspect-square w-full">
                      <img src={image.imageUrl} alt={image.title} className="h-full w-full object-cover" loading="lazy" />
                      {editing && (
                        <span className="absolute right-1.5 top-1.5 flex gap-1">
                          <span onClick={(event) => { event.stopPropagation(); setImageEditor({ image }); }} className="flex h-6 w-6 items-center justify-center rounded-full bg-white/92 text-[#6B4A2D] shadow" role="button" aria-label="编辑照片">
                            <Pencil className="h-3 w-3" />
                          </span>
                          <span onClick={(event) => { event.stopPropagation(); setMoveTarget(image); }} className="flex h-6 w-6 items-center justify-center rounded-full bg-white/92 text-[#6B4A2D] shadow" role="button" aria-label="移动到相册">
                            <FolderInput className="h-3 w-3" />
                          </span>
                          <span onClick={(event) => { event.stopPropagation(); void handleDeleteImage(image); }} className="flex h-6 w-6 items-center justify-center rounded-full bg-white/92 text-[#B71C1C] shadow" role="button" aria-label="删除照片">
                            <Trash2 className="h-3 w-3" />
                          </span>
                        </span>
                      )}
                    </button>
                    <div className="px-2.5 py-2">
                      <p className="truncate text-[12px] font-bold text-[#2E1B10]">{image.title}</p>
                    </div>
                  </div>
                ))}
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
                        <span onClick={(event) => { event.stopPropagation(); setMoveTarget(image); }} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/92 text-[#6B4A2D] shadow" role="button" aria-label="移动到相册">
                          <FolderInput className="h-3.5 w-3.5" />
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
                        {categories.find((category) => category.id === image.categoryId)?.name || "未放入相册"}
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

            {editing && visibleImages.length > 0 && (
              <button
                type="button"
                onClick={() => setImageEditor(activeCategory?.id ? { categoryId: activeCategory.id } : {})}
                className="mb-3 flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-[16px] border-[1.5px] border-dashed border-[#C9A471] bg-white/50 text-xs font-semibold text-[#A07A4C]"
              >
                <ImagePlus className="h-6 w-6" />
                添加照片（自动压缩上传）
              </button>
            )}
          </>
        )}
      </div>

      {viewerIndex !== null && viewerImages[viewerIndex] && (
        <div className="fixed inset-0 z-[90] flex flex-col bg-black">
          <div className="flex items-center justify-between px-4 py-3">
            <button type="button" onClick={() => setViewerIndex(null)} aria-label="关闭" className="text-white">
              <X className="h-6 w-6" />
            </button>
            <span className="text-sm text-white">
              {viewerIndex + 1} / {viewerImages.length}
            </span>
            <span className="w-6" />
          </div>
          <div className="relative flex flex-1 items-center justify-center px-2">
            {viewerIndex > 0 && (
              <button type="button" onClick={() => setViewerIndex((value) => (value ?? 0) - 1)} className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white">
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <img src={viewerImages[viewerIndex].imageUrl} alt={viewerImages[viewerIndex].title} className="max-h-full max-w-full object-contain" />
            {viewerIndex < viewerImages.length - 1 && (
              <button type="button" onClick={() => setViewerIndex((value) => (value ?? 0) + 1)} className="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white">
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>
          <div className="bg-black/80 px-4 py-4">
            <p className="text-sm font-semibold text-white">{viewerImages[viewerIndex].title}</p>
            {viewerImages[viewerIndex].caption && <p className="mt-1 text-xs text-gray-300">{viewerImages[viewerIndex].caption}</p>}
          </div>
        </div>
      )}

      {moveTarget && (
        <div className="fixed inset-0 z-[85] flex items-end justify-center bg-black/45 backdrop-blur-[2px]" onClick={() => setMoveTarget(null)}>
          <div className="w-full rounded-t-[28px] bg-[#FFFDF8] px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-4" style={{ maxWidth: PAGE_MAX }} onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2E1B10]">移动到相册</h2>
              <button type="button" onClick={() => setMoveTarget(null)} aria-label="关闭" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5EDE1] text-[#6B4A2D]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 truncate text-xs text-[#A58B72]">照片：{moveTarget.title}</p>
            <div className="mt-3 max-h-[50dvh] overflow-y-auto">
              {categories.length === 0 && (
                <p className="mb-2 rounded-xl bg-[#FFF8EE] px-3 py-3 text-center text-xs text-[#A58B72]">还没有相册，可在编辑相册中新建。</p>
              )}
              {moveTarget.categoryId !== null && moveTarget.categoryId !== undefined && (
                <button
                  type="button"
                  onClick={() => void moveImageTo(moveTarget, null)}
                  className="mb-1.5 flex h-11 w-full items-center justify-between rounded-xl bg-white px-3.5 text-sm font-semibold text-[#B71C1C] active:bg-[#F5EDE1]"
                  style={{ border: "1px solid #EADFCF" }}
                >
                  <span>移出相册（不放入相册）</span>
                </button>
              )}
              {categories.map((category) => {
                const current = category.id === moveTarget.categoryId;
                return (
                  <button
                    key={category.id}
                    type="button"
                    disabled={current}
                    onClick={() => void moveImageTo(moveTarget, category.id)}
                    className={`mb-1.5 flex h-11 w-full items-center justify-between rounded-xl px-3.5 text-sm font-semibold ${current ? "bg-[#F3EADF] text-[#A58B72]" : "bg-white text-[#2E1B10] active:bg-[#F5EDE1]"}`}
                    style={{ border: "1px solid #EADFCF" }}
                  >
                    <span className="truncate">{category.name}</span>
                    <span className="ml-2 flex-shrink-0 text-[11px] font-medium text-[#A58B72]">{current ? "当前相册" : `${category.images.length} 张`}</span>
                  </button>
                );
              })}
            </div>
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
          createCategory={createCategory}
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
          onCreate={async (name, coverUrl) => {
            const result = await createCategory.mutateAsync({ ledgerId, name });
            if (coverUrl) await updateCategory.mutateAsync({ ledgerId, categoryId: result.id, coverUrl });
            if (!albumMode) setActiveTab(result.id);
          }}
          onUpdate={async (id, name, coverUrl) => {
            await updateCategory.mutateAsync({ ledgerId, categoryId: id, name, coverUrl });
          }}
          onSetCover={async (category, image) => { await setAlbumCover(category, image); }}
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
  createCategory,
}: {
  ledgerId: number;
  categories: GalleryCategoryItem[];
  createCategory: any;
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
  const [categoryId, setCategoryId] = useState<number>(image?.categoryId || initial.categoryId || 0);
  const [saving, setSaving] = useState(false);
  const [creatingAlbum, setCreatingAlbum] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState("");

  const submit = async () => {
    if (!imageUrl) return toast.error("请先上传照片");
    if (!title.trim()) return toast.error("请填写照片标题");
    let targetCategoryId: number | null = creatingAlbum ? 0 : categoryId || null;
    if (creatingAlbum) {
      if (!newAlbumName.trim()) return toast.error("请填写相册名称");
    }
    setSaving(true);
    try {
      if (targetCategoryId === 0) {
        const created = await createCategory.mutateAsync({ ledgerId, name: newAlbumName.trim() });
        targetCategoryId = created.id;
      }
      const payload = { ledgerId, categoryId: targetCategoryId, title: title.trim(), caption: caption.trim() || null, imageUrl };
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
      <Field label="放入相册">
        {creatingAlbum ? (
          <div className="flex gap-2">
            <input className={inputCls} value={newAlbumName} maxLength={40} placeholder="新相册名称，例如：人鱼写真" onChange={(event) => setNewAlbumName(event.target.value)} />
            {categories.length > 0 && (
              <button type="button" onClick={() => setCreatingAlbum(false)} className="flex-shrink-0 rounded-xl bg-[#F5EDE1] px-3 text-xs font-semibold text-[#6B4A2D]">
                选已有
              </button>
            )}
          </div>
        ) : (
          <div className="flex gap-2">
            <select className={inputCls} value={categoryId} onChange={(event) => setCategoryId(Number(event.target.value))}>
              <option value={0}>不放入相册</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
            <button type="button" onClick={() => setCreatingAlbum(true)} className="flex flex-shrink-0 items-center gap-1 rounded-xl bg-[#F5EDE1] px-3 text-xs font-semibold text-[#6B4A2D]">
              <Plus className="h-3 w-3" />
              新相册
            </button>
          </div>
        )}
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
  onSetCover,
}: {
  ledgerId: number;
  category?: GalleryCategoryItem;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onCreate: (name: string, coverUrl?: string | null) => Promise<void>;
  onUpdate: (id: number, name: string, coverUrl: string | null) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onSetCover: (category: GalleryCategoryItem, image: GalleryImageItem | null) => Promise<void>;
}) {
  const [name, setName] = useState(category?.name || "");
  const [coverUrl, setCoverUrl] = useState(category?.coverUrl || "");
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const { upload, uploading } = useImageUpload();
  const pickFromPhoto = (image: GalleryImageItem) => {
    if (!category) return;
    setCropSrc(image.imageUrl);
  };
  const finishCrop = async (file: File) => {
    setCropSrc(null);
    if (!category) {
      const url = await upload(file);
      if (url) setCoverUrl(url);
      return;
    }
    setSaving(true);
    try {
      const url = await upload(file);
      if (url) {
        await onSetCover(category, { id: 0, categoryId: category.id, title: "", caption: null, imageUrl: url, sortOrder: 0 });
        setCoverUrl(url);
      }
    } finally {
      setSaving(false);
    }
  };
  const resetCover = async () => {
    if (!category) return;
    setSaving(true);
    try {
      await onSetCover(category, null);
      setCoverUrl("");
    } finally {
      setSaving(false);
    }
  };
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!name.trim()) return toast.error("请填写分类名称");
    setSaving(true);
    try {
      if (category) {
        await onUpdate(category.id, name.trim(), coverUrl || null);
      } else if (coverUrl) {
        await onCreate(name.trim(), coverUrl);
      } else {
        await onCreate(name.trim());
      }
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
    <>
    {cropSrc && (
      <ImageCropDialog
        open
        imageSrc={coverSourceUrl(cropSrc)}
        onClose={() => setCropSrc(null)}
        title="调整相册封面"
        cropShape="rect"
        onCropComplete={(blob) => void finishCrop(new File([blob], "album-cover.jpg", { type: blob.type || "image/jpeg" }))}
      />
    )}
    <Modal title={category ? "相册设置" : "新建相册"} onClose={onClose}>
      <Field label={category ? "相册名称" : "分类名称"}>
        <input className={inputCls} value={name} maxLength={40} placeholder="例如：门头、内部环境、客片、菜品" onChange={(event) => setName(event.target.value)} />
      </Field>
      {category && (
        <>
          <Field label="相册封面">
            <div className="w-32">
              <button
                type="button"
                disabled={uploading}
                onClick={() => { if (coverUrl) setCropSrc(coverUrl); }}
                className="block aspect-square w-32 overflow-hidden rounded-2xl border border-dashed border-[#DCC7A9] bg-[#FFF8EE]"
              >
                {coverUrl ? (
                  <img src={coverUrl} alt="相册封面" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-[10px] font-medium text-[#B98952]">
                    <ImagePlus className="h-6 w-6" strokeWidth={1.4} />
                    选下方照片
                  </span>
                )}
              </button>
              {coverUrl && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setCropSrc(coverUrl)}
                  className="mt-1.5 flex h-7 w-32 items-center justify-center gap-1 rounded-full bg-[#F5EDE1] text-[11px] font-semibold text-[#6B4A2D]"
                >
                  <Crop className="h-3 w-3" />
                  缩放位置
                </button>
              )}
            </div>
          </Field>
          <UploadCoverButton onPicked={setCropSrc} />
          {category.images.length > 0 && (
            <div className="mt-2">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B4A2D]">从本相册选封面</span>
                {(category.coverUrl || coverUrl) && (
                  <button type="button" onClick={() => void resetCover()} className="text-xs font-semibold text-[#B71C1C]">恢复默认</button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {category.images.map((image) => {
                  const on = coverUrl === image.imageUrl;
                  return (
                    <button key={image.id} type="button" onClick={() => pickFromPhoto(image)} className={`relative aspect-square overflow-hidden rounded-lg ${on ? "ring-2 ring-[#B71C1C]" : ""}`}>
                      <img src={image.imageUrl} alt={image.title} className="h-full w-full object-cover" loading="lazy" />
                      {on && <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#B71C1C] text-white"><Check className="h-2.5 w-2.5" /></span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <p className="mt-1.5 text-[10px] text-[#A58B72]">点照片后可双指或滑杆缩放、拖动调整位置，和头像一样；不设置时默认用第一张照片。</p>
        </>
      )}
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
    </>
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
