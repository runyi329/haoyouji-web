/**
 * 奢贝美容院 - 素材展示
 * 路径: /beauty/material
 * 功能: 照片对比展示，每张照片支持文字说明，横向滑动轮播
 */
import { Link } from "wouter";
import {
  ImageIcon,
  Plus,
  Trash2,
  X,
  Check,
  Loader2,
  Edit2,
  Share2,
  Copy,
  Settings,
  AlignLeft,
} from "lucide-react";
import { useState, useCallback, useRef } from "react";
import { VersionIcon } from "@/components/VersionIcon";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from "@/components/ui/carousel";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import Cropper from "react-easy-crop";
import type { Area } from "react-easy-crop";
import BeautyBottomTab from "./BeautyBottomTab";
import { BEAUTY_UI, BeautyPrimaryButton } from "./beauty-shop-ui";
import { THERMAGE_IMAGES } from "./thermage-assets";
import { ULTRA_IMAGES } from "./ultra-assets";


// ===== 裁剪工具函数 =====
function createImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", (error) => reject(error));
    image.setAttribute("crossOrigin", "anonymous");
    image.src = url;
  });
}

async function getCroppedImg(
  imageSrc: string,
  pixelCrop: Area,
  maxWidth = 800
): Promise<string> {
  const image = await createImage(imageSrc);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context not available");

  let outW = pixelCrop.width;
  let outH = pixelCrop.height;
  const maxSide = Math.max(outW, outH);
  if (maxSide > maxWidth) {
    const scale = maxWidth / maxSide;
    outW = Math.round(outW * scale);
    outH = Math.round(outH * scale);
  }

  canvas.width = outW;
  canvas.height = outH;

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    outW,
    outH
  );

  return canvas.toDataURL("image/jpeg", 0.72);
}

// ===== 比例选项 =====
const ASPECT_OPTIONS = [
  { label: "横 16:9", value: 16 / 9 },
  { label: "横 4:3", value: 4 / 3 },
  { label: "1:1", value: 1 },
  { label: "竖 9:16", value: 9 / 16 },
  { label: "竖 3:4", value: 3 / 4 },
] as const;

// ===== 裁剪弹窗组件 =====
function CropDialog({
  imageSrc,
  onConfirm,
  onCancel,
}: {
  imageSrc: string;
  onConfirm: (croppedBase64: string) => void;
  onCancel: () => void;
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [processing, setProcessing] = useState(false);
  const [selectedAspect, setSelectedAspect] = useState(3 / 4);

  const onCropComplete = useCallback((_: Area, croppedPixels: Area) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  const handleAspectChange = (aspect: number) => {
    setSelectedAspect(aspect);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  };

  const handleConfirm = async () => {
    if (!croppedAreaPixels) return;
    setProcessing(true);
    try {
      const croppedBase64 = await getCroppedImg(imageSrc, croppedAreaPixels);
      onConfirm(croppedBase64);
    } catch (e) {
      console.error("裁剪失败:", e);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col" style={{ background: BEAUTY_UI.surface, color: BEAUTY_UI.ink }}>
      <div className="flex items-center justify-between gap-3 border-b px-3 py-3" style={{ borderColor: BEAUTY_UI.line }}>
        <button
          type="button"
          onClick={onCancel}
          aria-label="取消裁剪"
          className="flex h-9 w-9 shrink-0 items-center justify-center border rounded-none"
          style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
        >
          <X className="w-5 h-5" strokeWidth={1.4} />
        </button>
        <h2 className="flex-1 text-center text-sm font-semibold">调整显示区域</h2>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={processing}
          aria-label="确认裁剪"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-none disabled:opacity-50"
          style={{ background: BEAUTY_UI.ink, color: BEAUTY_UI.surface }}
        >
          {processing ? (
            <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.4} />
          ) : (
            <Check className="w-5 h-5" strokeWidth={1.4} />
          )}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 border-b px-3 py-3" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
        {ASPECT_OPTIONS.map((opt) => {
          const isActive = selectedAspect === opt.value;
          return (
            <button
              key={opt.label}
              type="button"
              onClick={() => handleAspectChange(opt.value)}
              className="min-h-7 rounded-none border px-3 py-1 text-xs font-medium transition-colors"
              style={{
                background: isActive ? BEAUTY_UI.ink : BEAUTY_UI.surface,
                color: isActive ? BEAUTY_UI.surface : BEAUTY_UI.sub,
                borderColor: isActive ? BEAUTY_UI.ink : BEAUTY_UI.line,
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 relative">
        <Cropper
          image={imageSrc}
          crop={crop}
          zoom={zoom}
          aspect={selectedAspect}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={onCropComplete}
          showGrid={true}
          style={{
            containerStyle: { background: BEAUTY_UI.surface },
            cropAreaStyle: { border: `1px solid ${BEAUTY_UI.ink}`, borderRadius: 0, color: "transparent", boxShadow: "none" },
          }}
        />
      </div>

      <div className="border-t px-6 py-4" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
        <div className="flex items-center gap-3">
          <span className="text-xs" style={{ color: BEAUTY_UI.sub }}>缩小</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="h-1 flex-1"
            style={{ accentColor: BEAUTY_UI.accent }}
          />
          <span className="text-xs" style={{ color: BEAUTY_UI.sub }}>放大</span>
        </div>
        <p className="mt-2 text-center text-[11px]" style={{ color: BEAUTY_UI.faint }}>
          拖动照片调整位置，双指缩放调整大小
        </p>
      </div>
    </div>
  );
}

// ===== 竖版照片卡片（带文字说明） =====
function AutoAspectPhotoWithCaption({
  src,
  caption,
}: {
  src: string;
  caption?: string | null;
  fixedHeight?: number;
}) {
  return (
    <div className="flex w-[180px] shrink-0 flex-col" style={{ color: BEAUTY_UI.sub }}>
      <div
        className="aspect-[3/4] w-full overflow-hidden rounded-none"
        style={{ background: BEAUTY_UI.bg }}
      >
        <img
          src={src}
          alt=""
          className="w-full h-full object-cover"
          loading="lazy"
          decoding="async"
        />
      </div>
      {caption && (
        <p className="mt-2 text-[11px] leading-snug line-clamp-2">
          {caption}
        </p>
      )}
    </div>
  );
}

// ===== 照片组管理页面（带文字说明编辑） =====
function MaterialGroupManager() {
  const { user } = useAuth();
  const utils = trpc.useUtils();

  const groupsQuery = trpc.beauty.material.listGroups.useQuery();
  const createGroupMutation = trpc.beauty.material.createGroup.useMutation({
    onSuccess: () => utils.beauty.material.listGroups.invalidate(),
  });
  const uploadPhotoMutation = trpc.beauty.material.uploadPhoto.useMutation({
    onSuccess: () => utils.beauty.material.listGroups.invalidate(),
  });
  const deleteGroupMutation = trpc.beauty.material.deleteGroup.useMutation({
    onSuccess: () => utils.beauty.material.listGroups.invalidate(),
  });
  const deletePhotoMutation = trpc.beauty.material.deletePhoto.useMutation({
    onSuccess: () => utils.beauty.material.listGroups.invalidate(),
  });
  const updateTitleMutation = trpc.beauty.material.updateGroupTitle.useMutation({
    onSuccess: () => utils.beauty.material.listGroups.invalidate(),
  });
  const updateCaptionMutation = trpc.beauty.material.updatePhotoCaption.useMutation({
    onSuccess: () => utils.beauty.material.listGroups.invalidate(),
  });
  const generateShareTokenMutation = trpc.beauty.material.generateShareToken.useMutation();

  const [cropImage, setCropImage] = useState<string | null>(null);
  const [uploadingGroupId, setUploadingGroupId] = useState<number | null>(null);
  const [editingTitleId, setEditingTitleId] = useState<number | null>(null);
  const [editTitleValue, setEditTitleValue] = useState("");
  const [editingCaptionPhotoId, setEditingCaptionPhotoId] = useState<number | null>(null);
  const [editCaptionValue, setEditCaptionValue] = useState("");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const groups = groupsQuery.data || [];

  const handleCreateGroup = async () => {
    await createGroupMutation.mutateAsync({ title: "新照片组" });
  };

  const handleSelectImage = (groupId: number) => {
    setUploadingGroupId(groupId);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCropImage(reader.result as string);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleCropConfirm = async (croppedBase64: string) => {
    if (uploadingGroupId === null) return;
    setCropImage(null);
    try {
      const group = groups.find((g) => g.id === uploadingGroupId);
      const sortOrder = group?.photos?.length || 0;
      await uploadPhotoMutation.mutateAsync({
        groupId: uploadingGroupId,
        imageData: croppedBase64,
        sortOrder,
      });
    } catch (err) {
      console.error("上传失败:", err);
    }
    setUploadingGroupId(null);
  };

  const handleStartEditTitle = (groupId: number, currentTitle: string) => {
    setEditingTitleId(groupId);
    setEditTitleValue(currentTitle || "");
  };

  const handleSaveTitle = async () => {
    if (editingTitleId === null) return;
    await updateTitleMutation.mutateAsync({
      groupId: editingTitleId,
      title: editTitleValue,
    });
    setEditingTitleId(null);
  };

  const handleStartEditCaption = (photoId: number, currentCaption: string | null) => {
    setEditingCaptionPhotoId(photoId);
    setEditCaptionValue(currentCaption || "");
  };

  const handleSaveCaption = async () => {
    if (editingCaptionPhotoId === null) return;
    await updateCaptionMutation.mutateAsync({
      photoId: editingCaptionPhotoId,
      caption: editCaptionValue,
    });
    setEditingCaptionPhotoId(null);
  };

  const handleShareGroup = async (groupId: number) => {
    try {
      const { token } = await generateShareTokenMutation.mutateAsync({ groupId });
      const url = `${window.location.origin}/beauty/material/share?token=${token}`;
      const group = groups.find((g) => g.id === groupId);
      const title = group?.title || "照片对比";
      if (navigator.share) {
        try {
          await navigator.share({ title, text: `${title} - 奢贝美容院素材展示`, url });
          return;
        } catch (e: any) {
          if (e?.name === "AbortError") return;
        }
      }
      setShareUrl(url);
    } catch (err) {
      console.error("生成分享链接失败:", err);
      alert("生成分享链接失败，请重试");
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      alert("链接已复制到剪贴板");
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = shareUrl;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        alert("链接已复制到剪贴板");
      } catch {
        // 弹窗里已经有链接可以手动复制
      }
    }
  };

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <p className="text-sm" style={{ color: BEAUTY_UI.sub }}>请先登录后管理照片组</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* 分享链接弹窗 */}
      {shareUrl && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center px-4"
          style={{ background: `color-mix(in srgb, ${BEAUTY_UI.ink} 45%, transparent)` }}
          onClick={() => setShareUrl(null)}
        >
          <div
            className="w-full max-w-sm rounded-none border p-4"
            style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">分享链接</h3>
              <button
                type="button"
                onClick={() => setShareUrl(null)}
                aria-label="关闭分享链接"
                className="flex h-7 w-7 items-center justify-center border rounded-none"
                style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
              >
                <X className="w-4 h-4" strokeWidth={1.4} />
              </button>
            </div>
            <div className="mb-4 border rounded-none p-3" style={{ background: BEAUTY_UI.bg, borderColor: BEAUTY_UI.line }}>
              <p className="break-all text-xs select-all" style={{ color: BEAUTY_UI.accent }}>{shareUrl}</p>
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <BeautyPrimaryButton onClick={handleCopyShareUrl}>
                  <Copy className="w-4 h-4" strokeWidth={1.4} />
                  复制链接
                </BeautyPrimaryButton>
              </div>
              <div className="flex-1">
                <BeautyPrimaryButton variant="ghost" onClick={() => window.open(shareUrl, "_blank")}>
                  打开预览
                </BeautyPrimaryButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 文字说明编辑弹窗 */}
      {editingCaptionPhotoId !== null && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center"
          style={{ background: `color-mix(in srgb, ${BEAUTY_UI.ink} 45%, transparent)` }}
          onClick={() => setEditingCaptionPhotoId(null)}
        >
          <div
            className="w-full max-w-lg rounded-none border-t p-4 pb-8"
            style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">编辑照片说明</h3>
              <button
                type="button"
                onClick={() => setEditingCaptionPhotoId(null)}
                aria-label="关闭说明编辑"
                className="flex h-7 w-7 items-center justify-center border rounded-none"
                style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
              >
                <X className="w-4 h-4" strokeWidth={1.4} />
              </button>
            </div>
            <textarea
              value={editCaptionValue}
              onChange={(e) => setEditCaptionValue(e.target.value)}
              placeholder="输入照片说明文字（可选）"
              className="w-full resize-none rounded-none border px-3 py-2.5 text-sm outline-none focus:border-[var(--beauty-accent)]"
              style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink, "--beauty-accent": BEAUTY_UI.accent } as React.CSSProperties}
              rows={3}
              autoFocus
              maxLength={200}
            />
            <p className="mt-1 text-right text-[11px]" style={{ color: BEAUTY_UI.faint }}>{editCaptionValue.length}/200</p>
            <div className="flex gap-2 mt-3">
              <div className="flex-1">
                <BeautyPrimaryButton variant="ghost" onClick={() => setEditingCaptionPhotoId(null)}>取消</BeautyPrimaryButton>
              </div>
              <div className="flex-1">
                <BeautyPrimaryButton onClick={handleSaveCaption} disabled={updateCaptionMutation.isPending}>
                  {updateCaptionMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.4} />
                  ) : (
                    "保存"
                  )}
                </BeautyPrimaryButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 隐藏的文件输入 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* 裁剪弹窗 */}
      {cropImage && (
        <CropDialog
          imageSrc={cropImage}
          onConfirm={handleCropConfirm}
          onCancel={() => {
            setCropImage(null);
            setUploadingGroupId(null);
          }}
        />
      )}

      {/* 新建照片组按钮 */}
      <BeautyPrimaryButton onClick={handleCreateGroup} disabled={createGroupMutation.isPending}>
        {createGroupMutation.isPending ? (
          <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.4} />
        ) : (
          <Plus className="w-4 h-4" strokeWidth={1.4} />
        )}
        新建照片组
      </BeautyPrimaryButton>

      {groupsQuery.isLoading && (
        <div className="flex justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin" strokeWidth={1.4} style={{ color: BEAUTY_UI.accent }} />
        </div>
      )}

      {groups.map((group) => (
        <div
          key={group.id}
          className="rounded-none border"
          style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}
        >
          {/* 组头部 */}
          <div className="flex items-center justify-between gap-2 border-b p-3" style={{ borderColor: BEAUTY_UI.line }}>
            {editingTitleId === group.id ? (
              <div className="flex items-center gap-2 flex-1">
                <input
                  value={editTitleValue}
                  onChange={(e) => setEditTitleValue(e.target.value)}
                  aria-label="照片组标题"
                  className="min-w-0 flex-1 rounded-none border px-2 py-1 text-sm outline-none focus:border-[var(--beauty-accent)]"
                  style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink, "--beauty-accent": BEAUTY_UI.accent } as React.CSSProperties}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleSaveTitle}
                  aria-label="保存照片组标题"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-none"
                  style={{ background: BEAUTY_UI.ink, color: BEAUTY_UI.surface }}
                >
                  <Check className="w-4 h-4" strokeWidth={1.4} />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTitleId(null)}
                  aria-label="取消标题编辑"
                  className="flex h-7 w-7 shrink-0 items-center justify-center border rounded-none"
                  style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                >
                  <X className="w-4 h-4" strokeWidth={1.4} />
                </button>
              </div>
            ) : (
              <>
                <div className="flex min-w-0 items-center gap-2">
                  <h3 className="min-w-0 truncate text-[14px] font-semibold" style={{ color: BEAUTY_UI.ink }}>
                    {group.title || "未命名"}
                  </h3>
                  <span className="shrink-0 text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                    {group.photos?.length || 0}张
                  </span>
                  <button
                    type="button"
                    onClick={() => handleStartEditTitle(group.id, group.title || "")}
                    aria-label="编辑照片组标题"
                    className="flex h-7 w-7 shrink-0 items-center justify-center border rounded-none"
                    style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                  >
                    <Edit2 className="w-3.5 h-3.5" strokeWidth={1.4} />
                  </button>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleShareGroup(group.id)}
                    disabled={generateShareTokenMutation.isPending}
                    aria-label="分享这组照片"
                    className="flex h-7 w-7 items-center justify-center border rounded-none disabled:opacity-50"
                    style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                    title="分享这组照片"
                  >
                    {generateShareTokenMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.4} />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" strokeWidth={1.4} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm("确定删除这个照片组及其所有照片?")) {
                        deleteGroupMutation.mutate({ groupId: group.id });
                      }
                    }}
                    aria-label="删除照片组"
                    className="flex h-7 w-7 items-center justify-center border rounded-none"
                    style={{ borderColor: BEAUTY_UI.accent, color: BEAUTY_UI.accent }}
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.4} />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* 组内照片 - 横向滚动，带文字说明编辑 */}
          <div className="p-3">
            <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
              {group.photos?.map((photo) => (
                <div key={photo.id} className="flex w-24 shrink-0 flex-col" style={{ color: BEAUTY_UI.sub }}>
                  <div className="relative aspect-[3/4] w-full overflow-hidden rounded-none border" style={{ background: BEAUTY_UI.bg, borderColor: BEAUTY_UI.line }}>
                    <img
                      src={photo.imageUrl}
                      alt=""
                      className="w-full h-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm("确定删除这张照片?")) {
                          deletePhotoMutation.mutate({ photoId: photo.id });
                        }
                      }}
                      aria-label="删除照片"
                      className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center border rounded-none"
                      style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.accent, color: BEAUTY_UI.accent }}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.4} />
                    </button>
                  </div>
                  {/* 文字说明 */}
                  <button
                    type="button"
                    aria-label="编辑照片说明"
                    onClick={() => handleStartEditCaption(photo.id, (photo as any).caption || null)}
                    className="mt-2 flex min-h-7 items-center gap-1 border rounded-none px-1.5 py-1 text-left"
                    style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                  >
                    {(photo as any).caption ? (
                      <p className="flex-1 text-[11px] leading-snug line-clamp-2">
                        {(photo as any).caption}
                      </p>
                    ) : (
                      <span className="flex items-center gap-1 text-[11px]">
                        <AlignLeft className="w-3 h-3" strokeWidth={1.4} />
                        添加说明
                      </span>
                    )}
                  </button>
                </div>
              ))}

              {/* 添加照片按钮 */}
              {(!group.photos || group.photos.length < 50) && (
                <button
                  type="button"
                  onClick={() => handleSelectImage(group.id)}
                  disabled={uploadPhotoMutation.isPending && uploadingGroupId === group.id}
                  className="flex aspect-[3/4] w-24 shrink-0 flex-col items-center justify-center gap-2 rounded-none border disabled:opacity-50"
                  style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                >
                  {uploadPhotoMutation.isPending && uploadingGroupId === group.id ? (
                    <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.4} />
                  ) : (
                    <>
                      <Plus className="w-5 h-5" strokeWidth={1.4} />
                      <span className="text-[11px]">
                        添加
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      ))}

      {!groupsQuery.isLoading && groups.length === 0 && (
        <div className="flex flex-col items-center justify-center border py-12" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          <div className="mb-4 flex h-12 w-12 items-center justify-center border rounded-none" style={{ color: BEAUTY_UI.sub, borderColor: BEAUTY_UI.line }}>
            <ImageIcon className="w-6 h-6" strokeWidth={1.4} />
          </div>
          <p className="text-sm font-medium" style={{ color: BEAUTY_UI.ink }}>还没有照片组</p>
          <p className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.faint }}>点击上方按钮创建第一个照片组</p>
        </div>
      )}
    </div>
  );
}

// ===== 照片展示页面（多组横向轮播，带文字说明） =====
function TreatmentProjectCard({ href, src, alt }: { href: string; src: string; alt: string }) {
  return (
    <Link href={href} className="block h-full">
      <div className="relative h-full min-h-[180px] overflow-hidden rounded-none" style={{ background: BEAUTY_UI.bg }}>
        <img src={src} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-center" />
      </div>
    </Link>
  );
}

function TreatmentProjects() {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="h-3 w-0.5 shrink-0" style={{ background: BEAUTY_UI.rose }} />
          <h2 className="text-[13px] font-semibold tracking-wide" style={{ color: BEAUTY_UI.ink }}>医美项目</h2>
        </div>
        <span className="text-[10px] tracking-[0.2em]" style={{ color: BEAUTY_UI.gold }}>TREATMENT GUIDE</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <TreatmentProjectCard href="/beauty/thermage" src={THERMAGE_IMAGES.probeCardV} alt="超玛吉 FLX" />
        <div className="grid gap-2">
          <div className="aspect-square">
            <TreatmentProjectCard href="/beauty/ultrasound-cannon" src={ULTRA_IMAGES.cannonCardV} alt="半岛大超炮" />
          </div>
          <div className="aspect-square">
            <TreatmentProjectCard href="/beauty/ultrasound-knife" src={ULTRA_IMAGES.knifeCardV} alt="超声刀" />
          </div>
        </div>
      </div>
    </section>
  );
}

function MaterialShowcase() {
  const groupsQuery = trpc.beauty.material.listGroups.useQuery();
  const generateShareTokenMutation = trpc.beauty.material.generateShareToken.useMutation();
  const groups = (groupsQuery.data || []).filter(
    (g) => g.photos && g.photos.length > 0
  );

  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const handleShare = async (groupId: number) => {
    try {
      const { token } = await generateShareTokenMutation.mutateAsync({ groupId });
      const url = `${window.location.origin}/beauty/material/share?token=${token}`;
      const group = groups.find((g) => g.id === groupId);
      const title = group?.title || "照片对比";
      if (navigator.share) {
        try {
          await navigator.share({ title, text: `${title} - 奢贝美容院素材展示`, url });
          return;
        } catch (e: any) {
          if (e?.name === "AbortError") return;
        }
      }
      setShareUrl(url);
    } catch {
      alert("生成分享链接失败，请重试");
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      alert("链接已复制到剪贴板");
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = shareUrl;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        alert("链接已复制到剪贴板");
      } catch {
        // 弹窗里已经有链接可以手动复制
      }
    }
  };

  if (groupsQuery.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin" strokeWidth={1.4} style={{ color: BEAUTY_UI.accent }} />
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center border py-16" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
        <div className="mb-4 flex h-12 w-12 items-center justify-center border rounded-none" style={{ color: BEAUTY_UI.sub, borderColor: BEAUTY_UI.line }}>
          <ImageIcon className="w-6 h-6" strokeWidth={1.4} />
        </div>
        <p className="text-sm font-medium" style={{ color: BEAUTY_UI.ink }}>暂无素材数据</p>
        <p className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.faint }}>管理员可在管理模式下添加照片组</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* 分享链接弹窗 */}
      {shareUrl && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center px-4"
          style={{ background: `color-mix(in srgb, ${BEAUTY_UI.ink} 45%, transparent)` }}
          onClick={() => setShareUrl(null)}
        >
          <div
            className="w-full max-w-sm rounded-none border p-4"
            style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">分享链接</h3>
              <button
                type="button"
                onClick={() => setShareUrl(null)}
                aria-label="关闭分享链接"
                className="flex h-7 w-7 items-center justify-center border rounded-none"
                style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
              >
                <X className="w-4 h-4" strokeWidth={1.4} />
              </button>
            </div>
            <div className="mb-4 border rounded-none p-3" style={{ background: BEAUTY_UI.bg, borderColor: BEAUTY_UI.line }}>
              <p className="break-all text-xs select-all" style={{ color: BEAUTY_UI.accent }}>{shareUrl}</p>
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <BeautyPrimaryButton onClick={handleCopyShareUrl}>
                  <Copy className="w-4 h-4" strokeWidth={1.4} />
                  复制链接
                </BeautyPrimaryButton>
              </div>
              <div className="flex-1">
                <BeautyPrimaryButton variant="ghost" onClick={() => window.open(shareUrl, "_blank")}>
                  打开预览
                </BeautyPrimaryButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.id} className="overflow-hidden rounded-none border" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          {/* 组标题 + 分享按钮 */}
          <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-3 w-0.5 shrink-0" style={{ background: BEAUTY_UI.rose }} />
              <h3 className="min-w-0 truncate text-[14px] font-semibold" style={{ color: BEAUTY_UI.ink }}>{group.title || "未命名"}</h3>
            </div>
            <button
              type="button"
              onClick={() => handleShare(group.id)}
              disabled={generateShareTokenMutation.isPending}
              aria-label="分享这组照片"
              className="flex h-7 w-7 shrink-0 items-center justify-center border rounded-none disabled:opacity-50"
              style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
              title="分享这组照片"
            >
              {generateShareTokenMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.4} />
              ) : (
                <Share2 className="w-3.5 h-3.5" strokeWidth={1.4} />
              )}
            </button>
          </div>

          {/* 横向滑动轮播（照片+文字说明一起滑动） */}
          <Carousel
            className="w-full"
            opts={{ loop: false, align: "start", dragFree: true }}
          >
            <CarouselContent className="-ml-2 pb-3 pl-3 pr-3">
              {group.photos?.map((photo) => (
                <CarouselItem key={photo.id} className="pl-2 basis-auto">
                  <AutoAspectPhotoWithCaption
                    src={photo.imageUrl}
                    caption={(photo as any).caption}
                    fixedHeight={240}
                  />
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>

          <div className="border-t px-3 py-2" style={{ borderColor: BEAUTY_UI.line }}>
            <p className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>
              左右滑动查看 ({group.photos?.length || 0}张)
            </p>
          </div>
        </section>
      ))}
    </div>
  );
}

// ===== 主页面 =====
export default function BeautyMaterial() {
  const { user } = useAuth();
  const [isManaging, setIsManaging] = useState(false);

  return (
    <div className="flex min-h-screen flex-col pb-24" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      {/* 顶部导航 */}
      <div
        className="sticky top-0 z-30 border-b"
        style={{
          background: "rgba(247,245,242,0.94)",
          borderColor: BEAUTY_UI.line,
          backdropFilter: "blur(14px)",
        }}
      >
        <div className="mx-auto flex min-h-[60px] max-w-lg items-center gap-3 px-3 py-2">
          <Link href="/beauty" aria-label="返回奢贝美容院首页" className="flex shrink-0 items-center gap-2.5">
            <VersionIcon versionKey="shebei" name="奢贝版" size={26} />
            <div className="min-w-0">
              <h1 className="text-[14px] font-semibold leading-tight">项目案例</h1>
              <p className="mt-0.5 text-[9px] leading-tight tracking-[0.2em]" style={{ color: BEAUTY_UI.faint }}>CASE GALLERY</p>
            </div>
          </Link>
          {user ? (
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setIsManaging(!isManaging)}
                className="flex h-7 items-center justify-center rounded-none border px-2.5 text-[11px]"
                style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
              >
                {isManaging ? "完成" : "管理"}
              </button>
              <button
                type="button"
                onClick={() => setIsManaging(true)}
                aria-label="新增照片组"
                className="flex h-7 items-center justify-center gap-1 rounded-none border px-2.5 text-[11px] font-semibold"
                style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.ink, color: BEAUTY_UI.ink }}
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.4} />
                新增
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* 内容区域 */}
      <div className="mx-auto w-full max-w-lg flex-1 px-3 pt-3">
        {!isManaging && <div className="mb-4"><TreatmentProjects /></div>}
        {isManaging ? <MaterialGroupManager /> : <MaterialShowcase />}
      </div>
      <BeautyBottomTab />
    </div>
  );
}
