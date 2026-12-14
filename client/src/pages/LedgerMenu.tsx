import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useLocation, useRoute } from "wouter";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  Check,
  ChefHat,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { autoCompressImage } from "@/utils/imageUtils";

type MenuItem = {
  id: number;
  ledgerId: number;
  categoryId: number;
  name: string;
  subtitle: string | null;
  description: string | null;
  priceText: string | null;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
};

type MenuCategory = {
  id: number;
  ledgerId: number;
  name: string;
  sortOrder: number;
  items: MenuItem[];
};

type MenuPayload = {
  enabled: boolean;
  canManage: boolean;
  ledgerId: number;
  ledgerName: string;
  title: string;
  subtitle: string;
  categories: MenuCategory[];
  itemCount: number;
  activeItemCount: number;
};

function imagePlaceholderClass() {
  return "flex h-full w-full items-center justify-center bg-gradient-to-br from-[#FFF4E4] via-[#F8E7D2] to-[#EFD8BC]";
}

function MenuImage({ item, className = "" }: { item: MenuItem; className?: string }) {
  if (item.imageUrl) {
    return (
      <img
        src={item.imageUrl}
        alt={item.name}
        className={`h-full w-full object-cover ${className}`}
        loading="lazy"
      />
    );
  }
  return (
    <div className={`${imagePlaceholderClass()} ${className}`}>
      <div className="flex flex-col items-center gap-1 text-[#B98952]/70">
        <UtensilsCrossed className="h-7 w-7" strokeWidth={1.4} />
        <span className="text-[9px] tracking-[0.18em]">MENU</span>
      </div>
    </div>
  );
}

function PriceLabel({ value, large = false }: { value: string | null; large?: boolean }) {
  if (!value) {
    return <span className="text-xs text-gray-400">价格待定</span>;
  }
  return (
    <span className={`font-bold tabular-nums text-[#C62828] ${large ? "text-lg" : "text-[15px]"}`}>
      {value}
    </span>
  );
}

function ManageIconButton({
  label,
  onClick,
  disabled,
  children,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`flex h-8 w-8 items-center justify-center rounded-full border shadow-sm transition active:scale-95 disabled:opacity-35 ${
        danger
          ? "border-red-100 bg-white text-red-500"
          : "border-[#EADFCF] bg-white text-[#6B4A2D]"
      }`}
    >
      {children}
    </button>
  );
}

function MenuCard({
  item,
  featured,
  canManage,
  isFirst,
  isLast,
  moving,
  onEdit,
  onMove,
  onDelete,
}: {
  item: MenuItem;
  featured: boolean;
  canManage: boolean;
  isFirst: boolean;
  isLast: boolean;
  moving: boolean;
  onEdit: () => void;
  onMove: (direction: -1 | 1) => void;
  onDelete: () => void;
}) {
  const controls = canManage ? (
    <div className="flex items-center gap-1">
      <ManageIconButton label="上移" disabled={isFirst || moving} onClick={() => onMove(-1)}>
        <ArrowUp className="h-3.5 w-3.5" />
      </ManageIconButton>
      <ManageIconButton label="下移" disabled={isLast || moving} onClick={() => onMove(1)}>
        <ArrowDown className="h-3.5 w-3.5" />
      </ManageIconButton>
      <ManageIconButton label="编辑菜品" onClick={onEdit}>
        <Pencil className="h-3.5 w-3.5" />
      </ManageIconButton>
      <ManageIconButton label="删除菜品" danger onClick={onDelete}>
        <Trash2 className="h-3.5 w-3.5" />
      </ManageIconButton>
    </div>
  ) : null;

  if (featured) {
    return (
      <article className="overflow-hidden rounded-[22px] border border-[#EADFCF] bg-white shadow-[0_8px_24px_rgba(105,66,32,0.08)]">
        <div className="relative aspect-[16/9] overflow-hidden">
          <MenuImage item={item} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 to-transparent" />
          {item.priceText && (
            <div className="absolute bottom-3 right-3 rounded-full bg-[#B71C1C] px-3 py-1 text-sm font-bold text-white shadow-lg">
              {item.priceText}
            </div>
          )}
          {!item.isActive && (
            <div className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-medium text-white">
              已下架
            </div>
          )}
          {canManage && <div className="absolute right-2 top-2">{controls}</div>}
        </div>
        <div className="px-4 pb-4 pt-3">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[17px] font-bold leading-snug text-[#2E1B10]">{item.name}</h3>
            <Sparkles className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#B98952]" />
          </div>
          {item.subtitle && (
            <p className="mt-1 text-xs font-medium text-[#9A6A3E]">{item.subtitle}</p>
          )}
          {item.description && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-gray-500">{item.description}</p>
          )}
        </div>
      </article>
    );
  }

  return (
    <article className="flex gap-3 rounded-[18px] border border-[#EADFCF] bg-white p-3 shadow-[0_6px_18px_rgba(105,66,32,0.06)]">
      <div className="relative h-[108px] w-[108px] flex-shrink-0 overflow-hidden rounded-2xl bg-[#F8E7D2]">
        <MenuImage item={item} />
        {!item.isActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
            <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
              已下架
            </span>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-[#2E1B10]">{item.name}</h3>
        </div>
        {item.subtitle && (
          <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-[#9A6A3E]">{item.subtitle}</p>
        )}
        {item.description && (
          <p className="mt-1 line-clamp-2 text-[11px] leading-[18px] text-gray-500">{item.description}</p>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <PriceLabel value={item.priceText} />
          {canManage && <div className="flex flex-wrap justify-end gap-1">{controls}</div>}
        </div>
      </div>
    </article>
  );
}

function ItemEditor({
  ledgerId,
  categories,
  item,
  defaultCategoryId,
  onClose,
}: {
  ledgerId: number;
  categories: MenuCategory[];
  item: MenuItem | null;
  defaultCategoryId?: number;
  onClose: () => void;
}) {
  const utils = trpc.useUtils();
  const uploadImage = trpc.ledger.uploadLedgerImage.useMutation();
  const createItem = trpc.ledgerMenu.createItem.useMutation();
  const updateItem = trpc.ledgerMenu.updateItem.useMutation();
  const deleteItem = trpc.ledgerMenu.deleteItem.useMutation();
  const fileRef = useRef<HTMLInputElement>(null);

  const initialCategoryId = item?.categoryId || defaultCategoryId || categories[0]?.id || 0;
  const [name, setName] = useState(item?.name || "");
  const [subtitle, setSubtitle] = useState(item?.subtitle || "");
  const [description, setDescription] = useState(item?.description || "");
  const [priceText, setPriceText] = useState(item?.priceText || "");
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [imageUrl, setImageUrl] = useState<string | null>(item?.imageUrl || null);
  const [isActive, setIsActive] = useState(item?.isActive ?? true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const invalidate = async () => {
    await utils.ledgerMenu.get.invalidate({ ledgerId });
  };

  const handleImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return;
    }
    try {
      setUploading(true);
      toast.loading("图片压缩并上传中...");
      const { base64 } = await autoCompressImage(file, "normal");
      const result = await uploadImage.mutateAsync({ imageData: base64 });
      toast.dismiss();
      if (result.success && result.imageUrl) {
        setImageUrl(result.imageUrl);
        toast.success("图片已上传");
      } else {
        toast.error("图片上传失败");
      }
    } catch (error: any) {
      toast.dismiss();
      toast.error(error?.message || "图片上传失败，请重试");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("请填写菜品名称");
      return;
    }
    if (!categoryId) {
      toast.error("请先选择分类");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ledgerId,
        categoryId,
        name: name.trim(),
        subtitle: subtitle.trim() || null,
        description: description.trim() || null,
        priceText: priceText.trim() || null,
        imageUrl,
        isActive,
      };
      if (item) {
        await updateItem.mutateAsync({ ...payload, itemId: item.id });
      } else {
        await createItem.mutateAsync(payload);
      }
      await invalidate();
      toast.success(item ? "菜品已更新" : "菜品已添加");
      onClose();
    } catch (error: any) {
      toast.error(error?.message || "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!item) return;
    if (!window.confirm(`确定删除“${item.name}”吗？`)) return;
    try {
      await deleteItem.mutateAsync({ ledgerId, itemId: item.id });
      await invalidate();
      toast.success("菜品已删除");
      onClose();
    } catch (error: any) {
      toast.error(error?.message || "删除失败");
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 px-0 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="flex max-h-[92dvh] w-full max-w-[620px] flex-col overflow-hidden rounded-t-[28px] bg-[#FFFDF8] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EFE4D5] px-5 pb-3 pt-4">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#B98952]">MENU EDITOR</p>
            <h2 className="mt-0.5 text-lg font-bold text-[#2E1B10]">{item ? "编辑菜品" : "新增菜品"}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5EDE1] text-[#6B4A2D]"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImage} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="relative block w-full overflow-hidden rounded-[20px] border border-dashed border-[#DCC7A9] bg-[#FFF8EE] text-left"
          >
            <div className="aspect-[16/9] w-full">
              {imageUrl ? (
                <img src={imageUrl} alt="菜品图片" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#B98952]">
                  {uploading ? <Loader2 className="h-8 w-8 animate-spin" /> : <ImagePlus className="h-9 w-9" strokeWidth={1.4} />}
                  <span className="text-xs font-medium">{uploading ? "图片上传中..." : "点击拍照或选择菜品图片"}</span>
                  <span className="text-[10px] text-[#B98952]/65">图片会自动压缩后保存到腾讯云</span>
                </div>
              )}
            </div>
            {imageUrl && (
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/55 to-transparent px-3 pb-2 pt-8 text-xs text-white">
                <span>菜品展示图</span>
                <span className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-1">
                  <Camera className="h-3 w-3" />
                  更换
                </span>
              </div>
            )}
          </button>

          <div className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#6B4A2D]">菜品名称 <span className="text-[#C62828]">*</span></span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                placeholder="例如：招牌羊肉炉"
                className="w-full rounded-xl border border-[#E7DCCB] bg-white px-3 py-2.5 text-sm text-[#2E1B10] outline-none transition focus:border-[#B71C1C]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#6B4A2D]">分类 <span className="text-[#C62828]">*</span></span>
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(Number(event.target.value))}
                className="w-full rounded-xl border border-[#E7DCCB] bg-white px-3 py-2.5 text-sm text-[#2E1B10] outline-none focus:border-[#B71C1C]"
              >
                {categories.length === 0 && <option value={0}>请先创建分类</option>}
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#6B4A2D]">副标题</span>
              <input
                value={subtitle}
                onChange={(event) => setSubtitle(event.target.value)}
                maxLength={160}
                placeholder="例如：炭火慢炖 · 两人份"
                className="w-full rounded-xl border border-[#E7DCCB] bg-white px-3 py-2.5 text-sm text-[#2E1B10] outline-none transition focus:border-[#B71C1C]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#6B4A2D]">价格</span>
              <input
                value={priceText}
                onChange={(event) => setPriceText(event.target.value)}
                maxLength={40}
                placeholder="例如：¥168/锅、时价"
                className="w-full rounded-xl border border-[#E7DCCB] bg-white px-3 py-2.5 text-sm text-[#2E1B10] outline-none transition focus:border-[#B71C1C]"
              />
              <span className="mt-1 block text-[10px] text-[#9B8064]">可以写固定价格，也可以写“时价”“按份”等文字。</span>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[#6B4A2D]">菜品介绍</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={2000}
                rows={3}
                placeholder="介绍口味、食材、份量或推荐吃法（选填）"
                className="w-full resize-none rounded-xl border border-[#E7DCCB] bg-white px-3 py-2.5 text-sm leading-6 text-[#2E1B10] outline-none transition focus:border-[#B71C1C]"
              />
            </label>

            <button
              type="button"
              onClick={() => setIsActive((value) => !value)}
              className="flex w-full items-center justify-between rounded-xl border border-[#E7DCCB] bg-white px-3 py-3 text-left"
            >
              <div>
                <p className="text-xs font-semibold text-[#6B4A2D]">在菜单中展示</p>
                <p className="mt-0.5 text-[10px] text-[#9B8064]">关闭后观察者看不到，管理员仍可编辑。</p>
              </div>
              <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${isActive ? "justify-end bg-[#B71C1C]" : "justify-start bg-gray-300"}`}>
                <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>
          </div>
        </div>

        <div className="border-t border-[#EFE4D5] bg-[#FFFDF8] px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
          <div className="flex gap-2">
            {item && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteItem.isPending || saving}
                className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-500 disabled:opacity-40"
                aria-label="删除菜品"
              >
                {deleteItem.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-xl border border-[#E7DCCB] bg-white text-sm font-semibold text-[#6B4A2D]"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || uploading}
              className="flex h-11 flex-[1.6] items-center justify-center gap-1.5 rounded-xl bg-[#B71C1C] text-sm font-semibold text-white shadow-sm disabled:opacity-45"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {saving ? "保存中..." : "保存菜品"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CategoryManager({
  ledgerId,
  categories,
  onClose,
}: {
  ledgerId: number;
  categories: MenuCategory[];
  onClose: () => void;
}) {
  const utils = trpc.useUtils();
  const createCategory = trpc.ledgerMenu.createCategory.useMutation();
  const updateCategory = trpc.ledgerMenu.updateCategory.useMutation();
  const deleteCategory = trpc.ledgerMenu.deleteCategory.useMutation();
  const reorderCategories = trpc.ledgerMenu.reorderCategories.useMutation();
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [busy, setBusy] = useState(false);

  const invalidate = async () => {
    await utils.ledgerMenu.get.invalidate({ ledgerId });
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await createCategory.mutateAsync({ ledgerId, name });
      await invalidate();
      setNewName("");
      toast.success("分类已添加");
    } catch (error: any) {
      toast.error(error?.message || "添加分类失败");
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async (id: number) => {
    const name = editingName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await updateCategory.mutateAsync({ ledgerId, categoryId: id, name });
      await invalidate();
      setEditingId(null);
      setEditingName("");
      toast.success("分类已更新");
    } catch (error: any) {
      toast.error(error?.message || "更新分类失败");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (category: MenuCategory) => {
    if (!window.confirm(`确定删除分类“${category.name}”吗？`)) return;
    setBusy(true);
    try {
      await deleteCategory.mutateAsync({ ledgerId, categoryId: category.id });
      await invalidate();
      toast.success("分类已删除");
    } catch (error: any) {
      toast.error(error?.message || "删除分类失败");
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= categories.length) return;
    const ids = categories.map((category) => category.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setBusy(true);
    try {
      await reorderCategories.mutateAsync({ ledgerId, orderedIds: ids });
      await invalidate();
    } catch (error: any) {
      toast.error(error?.message || "调整顺序失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="flex max-h-[82dvh] w-full max-w-[620px] flex-col overflow-hidden rounded-t-[28px] bg-[#FFFDF8] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EFE4D5] px-5 pb-3 pt-4">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#B98952]">CATEGORIES</p>
            <h2 className="mt-0.5 text-lg font-bold text-[#2E1B10]">分类管理</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5EDE1] text-[#6B4A2D]"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="flex gap-2">
            <input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={40}
              placeholder="新分类名称，例如：烧烤"
              className="min-w-0 flex-1 rounded-xl border border-[#E7DCCB] bg-white px-3 py-2.5 text-sm text-[#2E1B10] outline-none focus:border-[#B71C1C]"
            />
            <button
              type="button"
              onClick={handleCreate}
              disabled={busy || !newName.trim()}
              className="flex h-[42px] items-center gap-1 rounded-xl bg-[#B71C1C] px-3.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              添加
            </button>
          </div>

          <div className="mt-4 space-y-2">
            {categories.map((category, index) => {
              const isEditing = editingId === category.id;
              return (
                <div key={category.id} className="flex items-center gap-2 rounded-2xl border border-[#EADFCF] bg-white p-2.5">
                  <div className="flex flex-col gap-0.5">
                    <ManageIconButton label="分类上移" disabled={index === 0 || busy} onClick={() => handleMove(index, -1)}>
                      <ArrowUp className="h-3 w-3" />
                    </ManageIconButton>
                    <ManageIconButton label="分类下移" disabled={index === categories.length - 1 || busy} onClick={() => handleMove(index, 1)}>
                      <ArrowDown className="h-3 w-3" />
                    </ManageIconButton>
                  </div>
                  {isEditing ? (
                    <input
                      value={editingName}
                      onChange={(event) => setEditingName(event.target.value)}
                      maxLength={40}
                      autoFocus
                      className="min-w-0 flex-1 rounded-lg border border-[#DCC7A9] bg-[#FFF8EE] px-2.5 py-2 text-sm outline-none"
                    />
                  ) : (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#2E1B10]">{category.name}</p>
                      <p className="mt-0.5 text-[10px] text-[#9B8064]">{category.items.length} 道菜</p>
                    </div>
                  )}
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleRename(category.id)}
                        disabled={busy || !editingName.trim()}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#B71C1C] text-white disabled:opacity-40"
                        aria-label="保存分类名称"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => { setEditingId(null); setEditingName(""); }}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5EDE1] text-[#6B4A2D]"
                        aria-label="取消编辑"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <ManageIconButton label="重命名分类" onClick={() => { setEditingId(category.id); setEditingName(category.name); }}>
                        <Pencil className="h-3.5 w-3.5" />
                      </ManageIconButton>
                      <ManageIconButton label="删除分类" danger onClick={() => handleDelete(category)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </ManageIconButton>
                    </>
                  )}
                </div>
              );
            })}
            {categories.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#DCC7A9] px-4 py-8 text-center text-xs text-[#9B8064]">
                还没有分类，先在上方添加“活动、主菜、饮料”等分类。
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LedgerMenu() {
  const [, params] = useRoute("/ledger/:id/menu");
  const [, setLocation] = useLocation();
  const ledgerId = params?.id ? Number(params.id) : 0;
  const utils = trpc.useUtils();

  const { data, isLoading, error } = trpc.ledgerMenu.get.useQuery(
    { ledgerId },
    { enabled: Number.isFinite(ledgerId) && ledgerId > 0, retry: false },
  );
  const menu = data as MenuPayload | undefined;

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | "all">("all");
  const [manageMode, setManageMode] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editorCategoryId, setEditorCategoryId] = useState<number | undefined>(undefined);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);

  const reorderItems = trpc.ledgerMenu.reorderItems.useMutation();
  const deleteItemMutation = trpc.ledgerMenu.deleteItem.useMutation();

  useEffect(() => {
    if (selectedCategoryId === "all") return;
    if (menu && !menu.categories.some((category) => category.id === selectedCategoryId)) {
      setSelectedCategoryId("all");
    }
  }, [menu, selectedCategoryId]);

  const visibleCategories = useMemo(() => {
    if (!menu) return [];
    if (selectedCategoryId === "all") {
      return menu.categories.filter((category) => menu.canManage || category.items.length > 0);
    }
    return menu.categories.filter((category) => category.id === selectedCategoryId);
  }, [menu, selectedCategoryId]);

  const openNewItem = (categoryId?: number) => {
    setEditingItem(null);
    setEditorCategoryId(
      categoryId
      || (selectedCategoryId !== "all" ? selectedCategoryId : undefined)
      || menu?.categories[0]?.id,
    );
    setEditorOpen(true);
  };

  const openEditItem = (item: MenuItem) => {
    setEditingItem(item);
    setEditorCategoryId(item.categoryId);
    setEditorOpen(true);
  };

  const handleMoveItem = (category: MenuCategory, item: MenuItem, direction: -1 | 1) => {
    const index = category.items.findIndex((entry) => entry.id === item.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= category.items.length) return;
    const ids = category.items.map((entry) => entry.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorderItems.mutate(
      { ledgerId, categoryId: category.id, orderedIds: ids },
      {
        onSuccess: async () => {
          await utils.ledgerMenu.get.invalidate({ ledgerId });
        },
        onError: (moveError: any) => {
          toast.error(moveError?.message || "调整顺序失败");
        },
      },
    );
  };

  const handleDeleteItem = async (item: MenuItem) => {
    if (!window.confirm(`确定删除“${item.name}”吗？`)) return;
    try {
      await deleteItemMutation.mutateAsync({ ledgerId, itemId: item.id });
      await utils.ledgerMenu.get.invalidate({ ledgerId });
      toast.success("菜品已删除");
    } catch (error: any) {
      toast.error(error?.message || "删除失败");
    }
  };

  if (!Number.isFinite(ledgerId) || ledgerId <= 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F1E8] px-6 text-center text-sm text-[#6B4A2D]">
        账本地址不正确。
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F6F1E8]">
        <div className="h-[196px] animate-pulse bg-gradient-to-br from-[#B71C1C] to-[#8E1414]" />
        <div className="mx-auto max-w-[620px] px-4 py-4">
          <div className="h-11 animate-pulse rounded-full bg-white/80" />
          <div className="mt-4 space-y-3">
            <div className="h-44 animate-pulse rounded-[22px] bg-white/80" />
            <div className="h-32 animate-pulse rounded-[18px] bg-white/80" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F1E8] px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FFEBEE] text-[#B71C1C]">
          <ChefHat className="h-8 w-8" strokeWidth={1.5} />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#2E1B10]">菜单暂时打不开</h1>
        <p className="mt-1 max-w-xs text-sm leading-6 text-[#8B6B4F]">
          {error.message?.includes("登录") ? "请先登录后再查看菜单。" : error.message || "请稍后重试。"}
        </p>
        <button
          type="button"
          onClick={() => setLocation(`/ledger/${ledgerId}`)}
          className="mt-5 rounded-full bg-[#B71C1C] px-5 py-2.5 text-sm font-semibold text-white"
        >
          返回账本
        </button>
      </div>
    );
  }

  if (!menu) return null;

  if (!menu.enabled) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F1E8] px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FFEBEE] text-[#B71C1C]">
          <UtensilsCrossed className="h-8 w-8" strokeWidth={1.5} />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#2E1B10]">这个账本还没有开通菜单</h1>
        <p className="mt-1 max-w-xs text-sm leading-6 text-[#8B6B4F]">菜单功能会先在 105 号羊肉炉账本试点。</p>
        <button
          type="button"
          onClick={() => setLocation(`/ledger/${ledgerId}`)}
          className="mt-5 rounded-full bg-[#B71C1C] px-5 py-2.5 text-sm font-semibold text-white"
        >
          返回账本
        </button>
      </div>
    );
  }

  const hasVisibleItems = visibleCategories.some((category) => category.items.length > 0);
  const canManage = menu.canManage;

  return (
    <div className="min-h-screen bg-[#F6F1E8] pb-28">
      <header
        className="relative overflow-hidden bg-gradient-to-br from-[#B71C1C] via-[#C62828] to-[#8E1414] text-white"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full border-[28px] border-white/5" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-black/10 blur-2xl" />
        <div className="pointer-events-none absolute bottom-5 right-8 h-20 w-20 rounded-full border border-[#F6D7A9]/20" />

        <div className="relative mx-auto max-w-[620px] px-4 pb-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setLocation(`/ledger/${ledgerId}`)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm active:scale-95"
              aria-label="返回账本"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() => setManageMode((value) => !value)}
                    className={`flex h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold backdrop-blur-sm transition ${
                      manageMode ? "bg-white text-[#B71C1C]" : "bg-white/15 text-white"
                    }`}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    {manageMode ? "完成" : "管理"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewItem()}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#B71C1C] shadow-sm active:scale-95"
                    aria-label="新增菜品"
                  >
                    <Plus className="h-5 w-5" strokeWidth={2.4} />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-5 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="flex h-5 items-center rounded-full bg-[#F6D7A9]/20 px-2 text-[9px] font-semibold tracking-[0.18em] text-[#FBE4BF]">
                  饭店菜单
                </span>
                <span className="text-[10px] text-white/55">MENU</span>
              </div>
              <h1 className="mt-2 truncate text-[28px] font-bold leading-tight tracking-tight">{menu.ledgerName}</h1>
              <p className="mt-1 text-xs font-medium text-white/75">{menu.subtitle}</p>
            </div>
            <div className="flex flex-shrink-0 flex-col items-end pb-1 text-right">
              <span className="text-[10px] text-white/55">共</span>
              <span className="text-2xl font-bold leading-none text-[#FBE4BF]">{menu.activeItemCount}</span>
              <span className="mt-1 text-[10px] text-white/65">道菜品</span>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 text-[10px] text-white/60">
            <span className="flex items-center gap-1">
              <UtensilsCrossed className="h-3 w-3" />
              {menu.categories.length} 个分类
            </span>
            <span className="h-3 w-px bg-white/20" />
            <span>商家实时维护 · 价格以店内为准</span>
          </div>
        </div>
      </header>

      <div className="sticky top-0 z-30 border-b border-[#EADFCF]/80 bg-[#F6F1E8]/95 backdrop-blur-md">
        <div className="mx-auto max-w-[620px] px-4 py-2.5">
          <div className="flex gap-2 overflow-x-auto pb-0.5" style={{ scrollbarWidth: "none" }}>
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={`flex h-9 flex-shrink-0 items-center rounded-full px-4 text-xs font-semibold transition ${
                selectedCategoryId === "all"
                  ? "bg-[#B71C1C] text-white shadow-sm"
                  : "border border-[#E2D3BF] bg-white text-[#6B4A2D]"
              }`}
            >
              全部
            </button>
            {menu.categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => setSelectedCategoryId(category.id)}
                className={`flex h-9 flex-shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition ${
                  selectedCategoryId === category.id
                    ? "bg-[#B71C1C] text-white shadow-sm"
                    : "border border-[#E2D3BF] bg-white text-[#6B4A2D]"
                }`}
              >
                {category.name}
                <span className={`text-[10px] ${selectedCategoryId === category.id ? "text-white/65" : "text-[#B98952]"}`}>
                  {category.items.length}
                </span>
              </button>
            ))}
            {canManage && (
              <button
                type="button"
                onClick={() => setCategorySheetOpen(true)}
                className="flex h-9 flex-shrink-0 items-center gap-1 rounded-full border border-dashed border-[#C9AF8E] bg-[#FFF8EE] px-3 text-xs font-semibold text-[#9A6A3E]"
              >
                <Settings2 className="h-3.5 w-3.5" />
                分类
              </button>
            )}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[620px] px-4 pt-4">
        {!hasVisibleItems && (
          <div className="rounded-[24px] border border-dashed border-[#D9C7AE] bg-white/70 px-6 py-12 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FFEBEE] text-[#B71C1C]">
              <ChefHat className="h-8 w-8" strokeWidth={1.5} />
            </div>
            <h2 className="mt-4 text-base font-bold text-[#2E1B10]">
              {selectedCategoryId === "all" ? "菜单正在准备中" : "这个分类还没有菜品"}
            </h2>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-6 text-[#8B6B4F]">
              {canManage
                ? "点击右上角或右下角的加号，把第一道招牌菜放上来。图片、副标题和价格都可以一起设置。"
                : "商家正在整理菜单，稍后再来看看。"}
            </p>
            {canManage && (
              <button
                type="button"
                onClick={() => openNewItem(selectedCategoryId === "all" ? undefined : selectedCategoryId)}
                className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#B71C1C] px-5 py-2.5 text-sm font-semibold text-white shadow-sm"
              >
                <Plus className="h-4 w-4" />
                新增菜品
              </button>
            )}
          </div>
        )}

        <div className="space-y-7">
          {visibleCategories.map((category) => {
            const featured = category.name.includes("活动");
            return (
              <section key={category.id}>
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-1 rounded-full bg-[#B71C1C]" />
                    <h2 className="text-[17px] font-bold text-[#2E1B10]">{category.name}</h2>
                    <span className="rounded-full bg-[#EADFCF]/70 px-2 py-0.5 text-[10px] font-medium text-[#9A6A3E]">
                      {category.items.length} 道
                    </span>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openNewItem(category.id)}
                      className="flex items-center gap-0.5 text-[11px] font-semibold text-[#B98952]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      添加
                    </button>
                  )}
                </div>

                {category.items.length > 0 ? (
                  <div className={featured ? "space-y-3" : "grid grid-cols-1 gap-3"}>
                    {category.items.map((item, index) => (
                      <MenuCard
                        key={item.id}
                        item={item}
                        featured={featured}
                        canManage={canManage && manageMode}
                        isFirst={index === 0}
                        isLast={index === category.items.length - 1}
                        moving={reorderItems.isPending}
                        onEdit={() => openEditItem(item)}
                        onMove={(direction) => handleMoveItem(category, item, direction)}
                        onDelete={() => handleDeleteItem(item)}
                      />
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => openNewItem(category.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-[18px] border border-dashed border-[#D9C7AE] bg-white/55 px-4 py-6 text-xs font-medium text-[#9A6A3E] disabled:cursor-default"
                  >
                    <Plus className="h-4 w-4" />
                    {canManage ? `在“${category.name}”里添加菜品` : "这个分类还没有菜品"}
                  </button>
                )}
              </section>
            );
          })}
        </div>

        <div className="mt-8 flex items-center justify-center gap-2 pb-2 text-[10px] text-[#B7A38C]">
          <span className="h-px w-8 bg-[#DCCDBA]" />
          <span>菜单由商家维护 · 图片仅供参考</span>
          <span className="h-px w-8 bg-[#DCCDBA]" />
        </div>
      </main>

      {canManage && (
        <button
          type="button"
          onClick={() => openNewItem()}
          className="fixed bottom-[max(22px,env(safe-area-inset-bottom))] right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#B71C1C] text-white shadow-[0_10px_28px_rgba(183,28,28,0.35)] transition active:scale-95"
          aria-label="新增菜品"
        >
          <Plus className="h-7 w-7" strokeWidth={2.2} />
        </button>
      )}

      {editorOpen && (
        <ItemEditor
          key={editingItem ? `edit-${editingItem.id}` : `new-${editorCategoryId || "default"}`}
          ledgerId={ledgerId}
          categories={menu.categories}
          item={editingItem}
          defaultCategoryId={editorCategoryId}
          onClose={() => setEditorOpen(false)}
        />
      )}

      {categorySheetOpen && (
        <CategoryManager
          ledgerId={ledgerId}
          categories={menu.categories}
          onClose={() => setCategorySheetOpen(false)}
        />
      )}
    </div>
  );
}
