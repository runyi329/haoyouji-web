/**
 * 奢贝美容院 - 素材展示
 * 路径: /beauty/showcase
 * 功能:
 * 1. 照片对比Tab: 管理多组照片，裁剪上传，横向滑动展示
 * 2. PPT对比Tab: 上传2个PPT，自动转成逐页图片，上下排列同步横向滑动对比
 * 3. 展示页: 每组照片/PPT显示为独立横向滑动轮播列表
 */
import { useLocation } from "wouter";
import {
  ImageIcon,
  Presentation,
  Plus,
  Trash2,
  X,
  Check,
  Loader2,
  Edit2,
  Upload,
  FileUp,
  Share2,
  Copy,
} from "lucide-react";
import { useState, useCallback, useRef, useEffect } from "react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from "@/components/ui/carousel";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import Cropper from "react-easy-crop";
import type { Area } from "react-easy-crop";
import {
  BEAUTY_UI,
  BeautyPrimaryButton,
  BeautyShopTopBar,
} from "./beauty-shop-ui";

const managementButtonClass =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1 border px-2 text-[11px] transition-colors active:opacity-70 disabled:opacity-40";
const managementButtonStyle = {
  borderColor: BEAUTY_UI.line,
  background: BEAUTY_UI.surface,
  color: BEAUTY_UI.sub,
};
const dangerButtonStyle = {
  ...managementButtonStyle,
  borderColor: BEAUTY_UI.accent,
  color: BEAUTY_UI.accent,
};
const editorInputClass =
  "h-9 min-w-0 flex-1 border px-2 text-[13px] outline-none";
const editorInputStyle = {
  borderColor: BEAUTY_UI.line,
  background: BEAUTY_UI.surface,
  color: BEAUTY_UI.ink,
};

function ShareDialog({
  url,
  onClose,
  onCopy,
}: {
  url: string;
  onClose: () => void;
  onCopy: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="absolute inset-0"
        style={{ background: BEAUTY_UI.ink, opacity: 0.35 }}
      />
      <div
        className="relative z-10 w-full max-w-sm border p-4"
        style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}
        onClick={event => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3
            className="text-[14px] font-semibold"
            style={{ color: BEAUTY_UI.ink }}
          >
            分享链接
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭分享链接"
            className={managementButtonClass}
            style={managementButtonStyle}
          >
            <X className="h-4 w-4" strokeWidth={1.4} />
          </button>
        </div>
        <div
          className="mb-4 border p-3"
          style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.bg }}
        >
          <p
            className="select-all break-all text-[11px]"
            style={{ color: BEAUTY_UI.sub }}
          >
            {url}
          </p>
        </div>
        <div className="flex gap-2">
          <div className="flex-1">
            <BeautyPrimaryButton onClick={onCopy}>
              <Copy className="h-4 w-4" strokeWidth={1.4} />
              复制链接
            </BeautyPrimaryButton>
          </div>
          <div className="flex-1">
            <BeautyPrimaryButton
              variant="ghost"
              onClick={() => window.open(url, "_blank")}
            >
              打开预览
            </BeautyPrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}

// ===== 裁剪工具函数 =====
function createImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", error => reject(error));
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

  // 限制输出尺寸，限制最长边不超过maxWidth（横竖图都适用）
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
    <div
      className="fixed inset-0 z-[100] flex flex-col"
      style={{ background: BEAUTY_UI.surface, color: BEAUTY_UI.ink }}
    >
      {/* 顶部操作栏 */}
      <div
        className="flex items-center justify-between gap-3 border-b px-4 py-3"
        style={{ borderColor: BEAUTY_UI.line }}
      >
        <button
          type="button"
          onClick={onCancel}
          aria-label="取消裁剪"
          className={managementButtonClass}
          style={managementButtonStyle}
        >
          <X className="h-4 w-4" strokeWidth={1.4} />
          取消
        </button>
        <span
          className="text-[14px] font-semibold"
          style={{ color: BEAUTY_UI.ink }}
        >
          调整显示区域
        </span>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={processing}
          className="inline-flex h-8 shrink-0 items-center justify-center gap-1 border px-3 text-[12px] font-semibold disabled:opacity-40"
          style={{
            background: BEAUTY_UI.ink,
            color: BEAUTY_UI.surface,
            borderColor: BEAUTY_UI.ink,
          }}
        >
          {processing ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.4} />
          ) : (
            <Check className="h-4 w-4" strokeWidth={1.4} />
          )}
          确认
        </button>
      </div>

      {/* 比例选择栏 */}
      <div
        className="scrollbar-hide flex items-center justify-center gap-1.5 overflow-x-auto border-b px-3 py-3"
        style={{ borderColor: BEAUTY_UI.line }}
      >
        {ASPECT_OPTIONS.map(opt => {
          const isActive = selectedAspect === opt.value;
          return (
            <button
              type="button"
              key={opt.label}
              onClick={() => handleAspectChange(opt.value)}
              className="h-8 shrink-0 border px-2 text-[11px] transition-colors"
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

      {/* 裁剪区域 */}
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
            containerStyle: { background: BEAUTY_UI.ink },
            cropAreaStyle: { border: `1px solid ${BEAUTY_UI.rose}` },
          }}
        />
      </div>

      {/* 缩放滑块 */}
      <div
        className="border-t px-5 py-4"
        style={{ borderColor: BEAUTY_UI.line }}
      >
        <div className="flex items-center gap-3">
          <span className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>
            缩小
          </span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={e => setZoom(Number(e.target.value))}
            className="h-1 flex-1"
            style={{ accentColor: BEAUTY_UI.ink }}
          />
          <span className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>
            放大
          </span>
        </div>
        <p
          className="mt-2 text-center text-[11px]"
          style={{ color: BEAUTY_UI.faint }}
        >
          拖动照片调整位置，双指缩放调整大小
        </p>
      </div>
    </div>
  );
}

// ===== 照片组管理页面 =====
function PhotoGroupManager() {
  const { user } = useAuth();
  const utils = trpc.useUtils();

  const groupsQuery = trpc.beauty.showcase.listGroups.useQuery();
  const createGroupMutation = trpc.beauty.showcase.createGroup.useMutation({
    onSuccess: () => utils.beauty.showcase.listGroups.invalidate(),
  });
  const uploadPhotoMutation = trpc.beauty.showcase.uploadPhoto.useMutation({
    onSuccess: () => utils.beauty.showcase.listGroups.invalidate(),
  });
  const deleteGroupMutation = trpc.beauty.showcase.deleteGroup.useMutation({
    onSuccess: () => utils.beauty.showcase.listGroups.invalidate(),
  });
  const deletePhotoMutation = trpc.beauty.showcase.deletePhoto.useMutation({
    onSuccess: () => utils.beauty.showcase.listGroups.invalidate(),
  });
  const updateTitleMutation = trpc.beauty.showcase.updateGroupTitle.useMutation(
    {
      onSuccess: () => utils.beauty.showcase.listGroups.invalidate(),
    }
  );
  const generateShareTokenMutation =
    trpc.beauty.showcase.generateShareToken.useMutation();

  const [cropImage, setCropImage] = useState<string | null>(null);
  const [uploadingGroupId, setUploadingGroupId] = useState<number | null>(null);
  const [editingTitleId, setEditingTitleId] = useState<number | null>(null);
  const [editTitleValue, setEditTitleValue] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const groups = groupsQuery.data || [];

  // 新建照片组
  const handleCreateGroup = async () => {
    await createGroupMutation.mutateAsync({ title: "新照片组" });
  };

  // 选择图片（触发文件选择器）
  const handleSelectImage = (groupId: number) => {
    setUploadingGroupId(groupId);
    fileInputRef.current?.click();
  };

  // 文件选择后读取为base64，弹出裁剪框
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCropImage(reader.result as string);
    };
    reader.readAsDataURL(file);
    // 重置input以允许重复选择同一文件
    e.target.value = "";
  };

  // 裁剪确认后上传
  const handleCropConfirm = async (croppedBase64: string) => {
    if (uploadingGroupId === null) return;
    setCropImage(null);
    try {
      const group = groups.find(g => g.id === uploadingGroupId);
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

  // 编辑标题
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

  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const handleShareGroup = async (groupId: number) => {
    try {
      const { token } = await generateShareTokenMutation.mutateAsync({
        groupId,
      });
      const url = `${window.location.origin}/beauty/showcase/share?token=${token}&type=photo`;
      const group = groups.find(g => g.id === groupId);
      const title = group?.title || "照片对比";
      // 优先使用系统原生分享
      if (navigator.share) {
        try {
          await navigator.share({
            title,
            text: `${title} - 奢贝美容院素材展示`,
            url,
          });
          return;
        } catch (e: any) {
          // 用户取消分享不算错误
          if (e?.name === "AbortError") return;
        }
      }
      // 降级：弹窗显示链接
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
      <div
        className="mx-3 flex flex-col items-center justify-center border py-16"
        style={{ ...managementButtonStyle, color: BEAUTY_UI.sub }}
      >
        <p className="text-[13px]">请先登录后管理照片组</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 px-3 pt-3">
      {/* 分享链接弹窗 */}
      {shareUrl && (
        <ShareDialog
          url={shareUrl}
          onClose={() => setShareUrl(null)}
          onCopy={handleCopyShareUrl}
        />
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
      <button
        onClick={handleCreateGroup}
        disabled={createGroupMutation.isPending}
        className="flex h-10 w-full items-center justify-center gap-2 border text-[13px] font-semibold disabled:opacity-40"
        style={{
          background: BEAUTY_UI.ink,
          color: BEAUTY_UI.surface,
          borderColor: BEAUTY_UI.ink,
        }}
      >
        {createGroupMutation.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.4} />
        ) : (
          <Plus className="h-4 w-4" strokeWidth={1.4} />
        )}
        新建照片组
      </button>

      {/* 加载中 */}
      {groupsQuery.isLoading && (
        <div className="flex justify-center py-8">
          <Loader2
            className="h-6 w-6 animate-spin"
            strokeWidth={1.4}
            style={{ color: BEAUTY_UI.sub }}
          />
        </div>
      )}

      {/* 照片组列表 */}
      {groups.map(group => (
        <div
          key={group.id}
          className="border"
          style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}
        >
          {/* 组头部 */}
          <div
            className="flex items-center justify-between gap-2 border-b px-3 py-3"
            style={{ borderColor: BEAUTY_UI.line }}
          >
            {editingTitleId === group.id ? (
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <input
                  value={editTitleValue}
                  onChange={e => setEditTitleValue(e.target.value)}
                  className={editorInputClass}
                  style={editorInputStyle}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleSaveTitle}
                  aria-label="保存照片组名称"
                  className="flex h-8 w-8 shrink-0 items-center justify-center border"
                  style={{
                    background: BEAUTY_UI.ink,
                    color: BEAUTY_UI.surface,
                    borderColor: BEAUTY_UI.ink,
                  }}
                >
                  <Check className="h-4 w-4" strokeWidth={1.4} />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTitleId(null)}
                  aria-label="取消编辑照片组名称"
                  className={managementButtonClass}
                  style={managementButtonStyle}
                >
                  <X className="h-4 w-4" strokeWidth={1.4} />
                </button>
              </div>
            ) : (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <h3
                    className="min-w-0 truncate text-[14px] font-semibold"
                    style={{ color: BEAUTY_UI.ink }}
                  >
                    {group.title || "未命名"}
                  </h3>
                  <span
                    className="shrink-0 text-[11px]"
                    style={{ color: BEAUTY_UI.faint }}
                  >
                    {group.photos?.length || 0}张
                  </span>
                  <button
                    type="button"
                    aria-label="编辑照片组名称"
                    onClick={() =>
                      handleStartEditTitle(group.id, group.title || "")
                    }
                    className="flex h-8 w-8 shrink-0 items-center justify-center border"
                    style={managementButtonStyle}
                  >
                    <Edit2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                  </button>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleShareGroup(group.id)}
                    disabled={generateShareTokenMutation.isPending}
                    className={managementButtonClass}
                    style={managementButtonStyle}
                    title="分享这组照片"
                  >
                    {generateShareTokenMutation.isPending ? (
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        strokeWidth={1.4}
                      />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                    )}
                    分享
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm("确定删除这个照片组及其所有照片?")) {
                        deleteGroupMutation.mutate({ groupId: group.id });
                      }
                    }}
                    className={managementButtonClass}
                    style={dangerButtonStyle}
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                    删除
                  </button>
                </div>
              </>
            )}
          </div>

          {/* 组内照片 - 横向滚动 */}
          <div className="px-3 py-3">
            <div className="scrollbar-hide flex gap-2 overflow-x-auto pb-1">
              {group.photos?.map(photo => (
                <div
                  key={photo.id}
                  className="relative h-32 w-24 shrink-0 overflow-hidden border"
                  style={{
                    background: BEAUTY_UI.surface,
                    borderColor: BEAUTY_UI.line,
                  }}
                >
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
                    aria-label="删除这张照片"
                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center border"
                    style={{
                      background: BEAUTY_UI.surface,
                      borderColor: BEAUTY_UI.accent,
                      color: BEAUTY_UI.accent,
                    }}
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.4} />
                  </button>
                </div>
              ))}

              {/* 添加照片按钮（每组最多50张） */}
              {(!group.photos || group.photos.length < 50) && (
                <button
                  type="button"
                  onClick={() => handleSelectImage(group.id)}
                  disabled={
                    uploadPhotoMutation.isPending &&
                    uploadingGroupId === group.id
                  }
                  className="flex h-32 w-24 shrink-0 flex-col items-center justify-center gap-1.5 border border-dashed text-[11px] disabled:opacity-40"
                  style={{
                    background: BEAUTY_UI.surface,
                    borderColor: BEAUTY_UI.line,
                    color: BEAUTY_UI.sub,
                  }}
                >
                  {uploadPhotoMutation.isPending &&
                  uploadingGroupId === group.id ? (
                    <Loader2
                      className="h-5 w-5 animate-spin"
                      strokeWidth={1.4}
                    />
                  ) : (
                    <>
                      <Plus className="h-5 w-5" strokeWidth={1.4} />
                      <span>添加照片</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      ))}

      {/* 空状态 */}
      {!groupsQuery.isLoading && groups.length === 0 && (
        <div
          className="flex flex-col items-center justify-center border py-12"
          style={managementButtonStyle}
        >
          <ImageIcon
            className="mb-3 h-8 w-8"
            strokeWidth={1.4}
            style={{ color: BEAUTY_UI.sub }}
          />
          <p
            className="text-[13px] font-medium"
            style={{ color: BEAUTY_UI.ink }}
          >
            还没有照片组
          </p>
          <p className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.sub }}>
            点击上方按钮创建第一个照片组
          </p>
        </div>
      )}
    </div>
  );
}

// ===== 自适应比例的照片卡片 =====
function AutoAspectPhoto({
  src,
  fixedHeight = 240,
}: {
  src: string;
  fixedHeight?: number;
}) {
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);

  const onLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    setDims({ w: img.naturalWidth, h: img.naturalHeight });
  }, []);

  // 根据图片原始比例计算宽度
  const computedWidth = dims
    ? Math.round((dims.w / dims.h) * fixedHeight)
    : fixedHeight * 0.75; // 默认3:4占位

  return (
    <div
      className="shrink-0 overflow-hidden border"
      style={{
        width: `${computedWidth}px`,
        height: `${fixedHeight}px`,
        background: BEAUTY_UI.surface,
        borderColor: BEAUTY_UI.line,
      }}
    >
      <img
        src={src}
        alt=""
        className="w-full h-full object-cover"
        loading="lazy"
        decoding="async"
        onLoad={onLoad}
      />
    </div>
  );
}

// ===== 照片展示页面（多组横向轮播） =====
function PhotoShowcase() {
  const groupsQuery = trpc.beauty.showcase.listGroups.useQuery();
  const generateShareTokenMutation =
    trpc.beauty.showcase.generateShareToken.useMutation();
  const groups = (groupsQuery.data || []).filter(
    g => g.photos && g.photos.length > 0
  );

  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const handleShare = async (groupId: number) => {
    try {
      const { token } = await generateShareTokenMutation.mutateAsync({
        groupId,
      });
      const url = `${window.location.origin}/beauty/showcase/share?token=${token}&type=photo`;
      const group = groups.find(g => g.id === groupId);
      const title = group?.title || "照片对比";
      // 优先使用系统原生分享
      if (navigator.share) {
        try {
          await navigator.share({
            title,
            text: `${title} - 奢贝美容院素材展示`,
            url,
          });
          return;
        } catch (e: any) {
          if (e?.name === "AbortError") return;
        }
      }
      // 降级：弹窗显示链接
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
        <Loader2
          className="h-6 w-6 animate-spin"
          strokeWidth={1.4}
          style={{ color: BEAUTY_UI.sub }}
        />
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div
        className="mx-3 mt-3 flex flex-col items-center justify-center border py-16"
        style={managementButtonStyle}
      >
        <ImageIcon
          className="mb-3 h-8 w-8"
          strokeWidth={1.4}
          style={{ color: BEAUTY_UI.sub }}
        />
        <p className="text-[13px] font-medium" style={{ color: BEAUTY_UI.ink }}>
          暂无照片数据
        </p>
        <p className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.sub }}>
          请在"照片对比"中添加照片组
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 px-3 pt-3">
      {/* 分享链接弹窗 */}
      {shareUrl && (
        <ShareDialog
          url={shareUrl}
          onClose={() => setShareUrl(null)}
          onCopy={handleCopyShareUrl}
        />
      )}

      {groups.map(group => (
        <div
          key={group.id}
          className="border"
          style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}
        >
          {/* 组标题 + 分享按钮 */}
          <div className="mb-2 flex items-center justify-between gap-3 px-3 py-3">
            <h3
              className="min-w-0 truncate text-[14px] font-semibold"
              style={{ color: BEAUTY_UI.ink }}
            >
              {group.title || "未命名"}
            </h3>
            <button
              type="button"
              onClick={() => handleShare(group.id)}
              disabled={generateShareTokenMutation.isPending}
              className={managementButtonClass}
              style={managementButtonStyle}
              title="分享这组照片"
            >
              {generateShareTokenMutation.isPending ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  strokeWidth={1.4}
                />
              ) : (
                <Share2 className="h-3.5 w-3.5" strokeWidth={1.4} />
              )}
              分享
            </button>
          </div>

          {/* 横向滑动轮播 */}
          <Carousel
            className="w-full"
            opts={{
              loop: false,
              align: "start",
              dragFree: true,
            }}
          >
            <CarouselContent className="-ml-2 pl-3">
              {group.photos?.map(photo => (
                <CarouselItem key={photo.id} className="pl-2 basis-auto">
                  <AutoAspectPhoto src={photo.imageUrl} fixedHeight={240} />
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>

          {/* 滑动提示 */}
          <div
            className="mt-2 border-t px-3 py-2.5"
            style={{ borderColor: BEAUTY_UI.line }}
          >
            <p className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>
              左右滑动查看 ({group.photos?.length || 0}张)
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ===== PPT对比管理页面 =====
function PptCompareManager() {
  const { user } = useAuth();
  const utils = trpc.useUtils();

  const groupsQuery = trpc.beauty.pptCompare.listGroups.useQuery();
  const createGroupMutation = trpc.beauty.pptCompare.createGroup.useMutation({
    onSuccess: () => utils.beauty.pptCompare.listGroups.invalidate(),
  });
  const uploadPageMutation = trpc.beauty.pptCompare.uploadPage.useMutation();
  const clearSideMutation = trpc.beauty.pptCompare.clearSide.useMutation();
  const deleteGroupMutation = trpc.beauty.pptCompare.deleteGroup.useMutation({
    onSuccess: () => utils.beauty.pptCompare.listGroups.invalidate(),
  });
  const updateGroupMutation = trpc.beauty.pptCompare.updateGroup.useMutation({
    onSuccess: () => utils.beauty.pptCompare.listGroups.invalidate(),
  });
  const generateShareTokenMutation =
    trpc.beauty.pptCompare.generateShareToken.useMutation();

  const uploadingSideRef = useRef<{ groupId: number; side: "A" | "B" } | null>(
    null
  ); // 用ref同步记录uploadingSide，避免异步state导致上传函数读不到最新值
  const [uploadingSide, setUploadingSide] = useState<{
    groupId: number;
    side: "A" | "B";
  } | null>(null); // 仅用于UI显示
  const pendingSideRef = useRef<{ groupId: number; side: "A" | "B" } | null>(
    null
  ); // 用ref同步记录，避免React异步state更新导致handleFileChange读不到最新值
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [editingTitleId, setEditingTitleId] = useState<number | null>(null);
  const [editTitleValue, setEditTitleValue] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 裁剪队列状态
  const [cropQueue, setCropQueue] = useState<string[]>([]); // 待裁剪的base64图片队列
  const [cropQueueIndex, setCropQueueIndex] = useState(0); // 当前裁剪到第几张
  const [croppedResults, setCroppedResults] = useState<string[]>([]); // 已裁剪完的结果
  const [isCropMode, setIsCropMode] = useState(false); // 是否在裁剪模式

  const groups = groupsQuery.data || [];

  const handleCreateGroup = async () => {
    await createGroupMutation.mutateAsync({ title: "新对比组" });
  };

  const handleSelectImages = (groupId: number, side: "A" | "B") => {
    // 用ref同步记录，避免React异步state更新导致handleFileChange读不到最新值
    pendingSideRef.current = { groupId, side };
    fileInputRef.current?.click();
  };

  // 将图片文件读取为base64
  const readFileAsBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  // 文件选择后，读取所有图片为base64，进入裁剪队列
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    // 用户取消选择或没有文件，清空pendingSideRef
    if (!files.length || !pendingSideRef.current) {
      pendingSideRef.current = null;
      return;
    }

    // 确认有文件，才正式设置uploadingSide（ref同步 + state用于UI）
    uploadingSideRef.current = pendingSideRef.current;
    setUploadingSide(pendingSideRef.current);
    pendingSideRef.current = null;

    // 读取所有文件为base64
    const base64List: string[] = [];
    for (const file of files) {
      const b64 = await readFileAsBase64(file);
      base64List.push(b64);
    }

    // 进入裁剪队列模式
    setCropQueue(base64List);
    setCropQueueIndex(0);
    setCroppedResults([]);
    setIsCropMode(true);
  };

  // 裁剪队列：完成当前张，继续下一张
  const handleCropQueueConfirm = async (croppedDataUrl: string) => {
    const newResults = [...croppedResults, croppedDataUrl];
    setCroppedResults(newResults);

    if (cropQueueIndex + 1 < cropQueue.length) {
      setCropQueueIndex(cropQueueIndex + 1);
    } else {
      setIsCropMode(false);
      // 传入当前已有图片数量，用于追加pageNum（用ref读取，避免stale state）
      const currentSide = uploadingSideRef.current;
      const existingCount = currentSide
        ? groups?.find((g: any) => g.id === currentSide.groupId)?.[
            currentSide.side === "A" ? "pagesA" : "pagesB"
          ]?.length || 0
        : 0;
      handleUploadCroppedImages(newResults, existingCount);
    }
  };

  // 裁剪队列：取消（跳过当前张，继续下一张）
  const handleCropQueueCancel = () => {
    if (cropQueueIndex + 1 < cropQueue.length) {
      setCropQueueIndex(cropQueueIndex + 1);
    } else {
      // 全部跳过或取消，如果有已裁剪的就上传，否则取消
      setIsCropMode(false);
      if (croppedResults.length > 0) {
        handleUploadCroppedImages(croppedResults);
      } else {
        setUploadingSide(null);
        setCropQueue([]);
        setCroppedResults([]);
      }
    }
  };

  // 上传已裁剪的图片列表（追加模式，不清空旧图片）
  const handleUploadCroppedImages = async (
    images: string[],
    existingCount: number = 0
  ) => {
    const currentSide = uploadingSideRef.current;
    if (!currentSide || images.length === 0) return;
    const { groupId, side } = currentSide;
    setUploadProgress({ current: 0, total: images.length });

    try {
      for (let i = 0; i < images.length; i++) {
        await uploadPageMutation.mutateAsync({
          groupId,
          side,
          imageData: images[i],
          pageNum: existingCount + i + 1,
        });
        setUploadProgress({ current: i + 1, total: images.length });
      }

      await utils.beauty.pptCompare.listGroups.invalidate();
    } catch (err) {
      console.error("上传失败:", err);
      alert("上传失败，请重试");
    } finally {
      uploadingSideRef.current = null;
      setUploadingSide(null);
      setUploadProgress(null);
      setCropQueue([]);
      setCroppedResults([]);
    }
  };

  const handleStartEditTitle = (groupId: number, currentTitle: string) => {
    setEditingTitleId(groupId);
    setEditTitleValue(currentTitle || "");
  };

  const handleSaveTitle = async () => {
    if (editingTitleId === null) return;
    await updateGroupMutation.mutateAsync({
      groupId: editingTitleId,
      title: editTitleValue,
    });
    setEditingTitleId(null);
  };

  const [pptShareUrl, setPptShareUrl] = useState<string | null>(null);

  const handleShareGroup = async (groupId: number) => {
    try {
      const { token } = await generateShareTokenMutation.mutateAsync({
        groupId,
      });
      const url = `${window.location.origin}/beauty/showcase/share?token=${token}&type=ppt`;
      const group = groups.find(g => g.id === groupId);
      const title = group?.title || "PPT对比";
      // 优先使用系统原生分享
      if (navigator.share) {
        try {
          await navigator.share({
            title,
            text: `${title} - 奢贝美容院素材展示`,
            url,
          });
          return;
        } catch (e: any) {
          if (e?.name === "AbortError") return;
        }
      }
      // 降级：弹窗显示链接
      setPptShareUrl(url);
    } catch (err) {
      console.error("生成分享链接失败:", err);
      alert("生成分享链接失败，请重试");
    }
  };

  const handleCopyPptShareUrl = async () => {
    if (!pptShareUrl) return;
    try {
      await navigator.clipboard.writeText(pptShareUrl);
      alert("链接已复制到剪贴板");
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = pptShareUrl;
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
      <div
        className="mx-3 flex flex-col items-center justify-center border py-16"
        style={managementButtonStyle}
      >
        <p className="text-[13px]" style={{ color: BEAUTY_UI.sub }}>
          请先登录后管理对比组
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 px-3 pt-3">
      {/* PPT分享链接弹窗 */}
      {pptShareUrl && (
        <ShareDialog
          url={pptShareUrl}
          onClose={() => setPptShareUrl(null)}
          onCopy={handleCopyPptShareUrl}
        />
      )}

      {/* 裁剪弹窗：逐张裁剪队列 */}
      {isCropMode && cropQueue.length > 0 && (
        <div className="fixed inset-0 z-[200] flex flex-col">
          {/* 顶部进度提示 */}
          <div
            className="pointer-events-none absolute left-0 right-0 top-0 z-10 flex items-center justify-between gap-3 px-4 pt-safe"
            style={{ paddingTop: "env(safe-area-inset-top, 12px)" }}
          >
            <div
              className="pointer-events-auto mt-2 border px-3 py-2 text-[11px]"
              style={{
                background: BEAUTY_UI.surface,
                borderColor: BEAUTY_UI.line,
                color: BEAUTY_UI.ink,
              }}
            >
              第 {cropQueueIndex + 1} / {cropQueue.length} 张
            </div>
            <button
              type="button"
              onClick={() => {
                setIsCropMode(false);
                if (croppedResults.length > 0) {
                  handleUploadCroppedImages(croppedResults);
                } else {
                  setUploadingSide(null);
                  setCropQueue([]);
                  setCroppedResults([]);
                }
              }}
              className="pointer-events-auto mt-2 border px-3 py-2 text-[11px]"
              style={{
                background: BEAUTY_UI.ink,
                borderColor: BEAUTY_UI.ink,
                color: BEAUTY_UI.surface,
              }}
            >
              完成({croppedResults.length}张)
            </button>
          </div>
          <CropDialog
            imageSrc={cropQueue[cropQueueIndex]}
            onConfirm={handleCropQueueConfirm}
            onCancel={handleCropQueueCancel}
          />
        </div>
      )}

      {/* 隐藏的图片多选输入 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      {/* 新建对比组 */}
      <button
        onClick={handleCreateGroup}
        disabled={createGroupMutation.isPending}
        className="flex h-10 w-full items-center justify-center gap-2 border text-[13px] font-semibold disabled:opacity-40"
        style={{
          background: BEAUTY_UI.ink,
          color: BEAUTY_UI.surface,
          borderColor: BEAUTY_UI.ink,
        }}
      >
        <Plus className="h-4 w-4" strokeWidth={1.4} />
        新建对比组
      </button>

      {/* 对比组列表 */}
      {groups.map(group => (
        <div
          key={group.id}
          className="space-y-4 border p-3"
          style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}
        >
          {/* 组标题 */}
          <div className="flex items-center gap-2">
            {editingTitleId === group.id ? (
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <input
                  type="text"
                  value={editTitleValue}
                  onChange={e => setEditTitleValue(e.target.value)}
                  className={editorInputClass}
                  style={editorInputStyle}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleSaveTitle}
                  aria-label="保存对比组名称"
                  className="flex h-8 w-8 shrink-0 items-center justify-center border"
                  style={{
                    background: BEAUTY_UI.ink,
                    color: BEAUTY_UI.surface,
                    borderColor: BEAUTY_UI.ink,
                  }}
                >
                  <Check className="h-4 w-4" strokeWidth={1.4} />
                </button>
              </div>
            ) : (
              <>
                <Presentation
                  className="h-4 w-4 shrink-0"
                  strokeWidth={1.4}
                  style={{ color: BEAUTY_UI.sub }}
                />
                <span
                  className="min-w-0 flex-1 truncate text-[14px] font-semibold"
                  style={{ color: BEAUTY_UI.ink }}
                >
                  {group.title || "未命名对比"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleStartEditTitle(group.id, group.title || "")
                  }
                  aria-label="编辑对比组名称"
                  className={managementButtonClass}
                  style={managementButtonStyle}
                >
                  <Edit2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                </button>
                <button
                  type="button"
                  onClick={() => handleShareGroup(group.id)}
                  disabled={generateShareTokenMutation.isPending}
                  className={managementButtonClass}
                  style={managementButtonStyle}
                  title="分享这组PPT对比"
                >
                  {generateShareTokenMutation.isPending ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      strokeWidth={1.4}
                    />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("确定删除该对比组？")) {
                      deleteGroupMutation.mutate({ groupId: group.id });
                    }
                  }}
                  aria-label="删除对比组"
                  className={managementButtonClass}
                  style={dangerButtonStyle}
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                </button>
              </>
            )}
          </div>

          {/* A侧 和 B侧 上传区域 */}
          {(["A", "B"] as const).map(side => {
            const pages = side === "A" ? group.pagesA : group.pagesB;
            const sideTitle =
              side === "A" ? group.titleA || "方案A" : group.titleB || "方案B";
            // isUploading：只有在裁剪模式或实际上传进度中才显示上传中，避免取消选择后卡住
            const isUploading =
              uploadingSide?.groupId === group.id &&
              uploadingSide?.side === side &&
              (isCropMode || uploadProgress !== null);

            return (
              <div key={side} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className="border px-2 py-1 text-[11px] font-semibold"
                    style={managementButtonStyle}
                  >
                    {sideTitle}
                  </span>
                  <span
                    className="text-[11px]"
                    style={{ color: BEAUTY_UI.faint }}
                  >
                    {pages && pages.length > 0
                      ? `${pages.length}张图片`
                      : "未上传"}
                  </span>
                </div>

                {pages && pages.length > 0 && (
                  <div className="scrollbar-hide flex gap-2 overflow-x-auto pb-1">
                    {pages.map((page: any) => (
                      <div
                        key={page.id}
                        className="h-[60px] w-20 shrink-0 overflow-hidden border"
                        style={{
                          width: "80px",
                          height: "60px",
                          background: BEAUTY_UI.surface,
                          borderColor: BEAUTY_UI.line,
                        }}
                      >
                        <img
                          src={page.imageUrl}
                          alt={`第${page.pageNum}张`}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* 上传按鈕 */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleSelectImages(group.id, side)}
                    disabled={isUploading || (pages && pages.length >= 50)}
                    className="flex min-h-11 flex-1 items-center justify-center gap-2 border border-dashed px-2 py-2.5 text-[11px] font-medium disabled:opacity-40"
                    style={{
                      borderColor: BEAUTY_UI.line,
                      color: BEAUTY_UI.sub,
                      background: BEAUTY_UI.surface,
                    }}
                  >
                    {isUploading ? (
                      <>
                        <Loader2
                          className="h-4 w-4 shrink-0 animate-spin"
                          strokeWidth={1.4}
                        />
                        {uploadProgress
                          ? `上传中 ${uploadProgress.current}/${uploadProgress.total}...`
                          : "上传中..."}
                      </>
                    ) : pages && pages.length >= 50 ? (
                      <span>已达上限50张</span>
                    ) : (
                      <>
                        <Upload
                          className="h-4 w-4 shrink-0"
                          strokeWidth={1.4}
                        />
                        {pages && pages.length > 0
                          ? `继续添加图片（${pages.length}/50）`
                          : "上传图片（最多50张）"}
                      </>
                    )}
                  </button>
                  {pages && pages.length > 0 && !isUploading && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm("确定清空所有图片重新上传？")) return;
                        await clearSideMutation.mutateAsync({
                          groupId: group.id,
                          side,
                        });
                        await utils.beauty.pptCompare.listGroups.invalidate();
                      }}
                      className={managementButtonClass}
                      style={managementButtonStyle}
                    >
                      清空
                    </button>
                  )}
                </div>
                {!isUploading && !(pages && pages.length >= 50) && (
                  <p
                    className="text-center text-[11px]"
                    style={{ color: BEAUTY_UI.faint }}
                  >
                    支持同时选择多张，按顺序追加
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ))}

      {groups.length === 0 && (
        <div
          className="flex flex-col items-center justify-center border py-12"
          style={managementButtonStyle}
        >
          <Presentation
            className="mb-3 h-8 w-8"
            strokeWidth={1.4}
            style={{ color: BEAUTY_UI.sub }}
          />
          <p className="text-[12px]" style={{ color: BEAUTY_UI.sub }}>
            点击上方按钮创建对比组
          </p>
        </div>
      )}
    </div>
  );
}

// ===== PPT对比展示页面（上下排列同步滑动） =====
function PptCompareShowcase() {
  const groupsQuery = trpc.beauty.pptCompare.listGroups.useQuery();
  const generateShareTokenMutation =
    trpc.beauty.pptCompare.generateShareToken.useMutation();
  const groups = (groupsQuery.data || []).filter(
    g => (g.pagesA && g.pagesA.length > 0) || (g.pagesB && g.pagesB.length > 0)
  );

  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const handleShare = async (groupId: number) => {
    try {
      const { token } = await generateShareTokenMutation.mutateAsync({
        groupId,
      });
      const url = `${window.location.origin}/beauty/showcase/share?token=${token}&type=ppt`;
      const group = groups.find(g => g.id === groupId);
      const title = group?.title || "PPT对比";
      // 优先使用系统原生分享
      if (navigator.share) {
        try {
          await navigator.share({
            title,
            text: `${title} - 奢贝美容院素材展示`,
            url,
          });
          return;
        } catch (e: any) {
          if (e?.name === "AbortError") return;
        }
      }
      // 降级：弹窗显示链接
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
        <Loader2
          className="h-6 w-6 animate-spin"
          strokeWidth={1.4}
          style={{ color: BEAUTY_UI.sub }}
        />
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div
        className="mx-3 mt-3 flex flex-col items-center justify-center border py-16"
        style={managementButtonStyle}
      >
        <Presentation
          className="mb-3 h-8 w-8"
          strokeWidth={1.4}
          style={{ color: BEAUTY_UI.sub }}
        />
        <p className="text-[13px] font-medium" style={{ color: BEAUTY_UI.ink }}>
          暂无PPT对比数据
        </p>
        <p className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.sub }}>
          请在"管理"模式中上传PPT
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 px-3 pt-3">
      {/* PPT分享链接弹窗 */}
      {shareUrl && (
        <ShareDialog
          url={shareUrl}
          onClose={() => setShareUrl(null)}
          onCopy={handleCopyShareUrl}
        />
      )}

      {groups.map(group => (
        <PptCompareGroupView
          key={group.id}
          group={group}
          onShare={() => handleShare(group.id)}
          shareLoading={generateShareTokenMutation.isPending}
        />
      ))}
    </div>
  );
}

// 单个PPT对比组的展示（上下同步滑动）
function PptCompareGroupView({
  group,
  onShare,
  shareLoading,
}: {
  group: any;
  onShare?: () => void;
  shareLoading?: boolean;
}) {
  const scrollRefA = useRef<HTMLDivElement>(null);
  const scrollRefB = useRef<HTMLDivElement>(null);
  const isSyncing = useRef(false);

  // 同步滑动
  const handleScroll = useCallback((source: "A" | "B") => {
    if (isSyncing.current) return;
    isSyncing.current = true;
    const srcRef = source === "A" ? scrollRefA : scrollRefB;
    const tgtRef = source === "A" ? scrollRefB : scrollRefA;
    if (srcRef.current && tgtRef.current) {
      tgtRef.current.scrollLeft = srcRef.current.scrollLeft;
    }
    requestAnimationFrame(() => {
      isSyncing.current = false;
    });
  }, []);

  const maxPages = Math.max(
    group.pagesA?.length || 0,
    group.pagesB?.length || 0
  );
  const SLIDE_W = 280;
  const SLIDE_H = 158; // 16:9比例

  return (
    <div
      className="border"
      style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}
    >
      {/* 组标题 + 分享按钮 */}
      <div className="flex items-center justify-between gap-3 px-3 py-3">
        <h3
          className="min-w-0 truncate text-[14px] font-semibold"
          style={{ color: BEAUTY_UI.ink }}
        >
          {group.title || "未命名"}
        </h3>
        {onShare && (
          <button
            type="button"
            onClick={onShare}
            disabled={shareLoading}
            className={managementButtonClass}
            style={managementButtonStyle}
            title="分享这组PPT对比"
          >
            {shareLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.4} />
            ) : (
              <Share2 className="h-3.5 w-3.5" strokeWidth={1.4} />
            )}
            分享
          </button>
        )}
      </div>

      {/* PPT-A */}
      {group.pagesA && group.pagesA.length > 0 && (
        <div
          className="mb-2 border-t pt-3"
          style={{ borderColor: BEAUTY_UI.line }}
        >
          <div className="mb-2 px-3">
            <span
              className="border px-2 py-1 text-[11px] font-semibold"
              style={managementButtonStyle}
            >
              {group.titleA || "PPT-A"}
            </span>
          </div>
          <div
            ref={scrollRefA}
            onScroll={() => handleScroll("A")}
            className="scrollbar-hide flex gap-2 overflow-x-auto px-3 pb-2"
          >
            {group.pagesA.map((page: any) => (
              <div
                key={page.id}
                className="shrink-0 overflow-hidden border"
                style={{
                  width: `${SLIDE_W}px`,
                  height: `${SLIDE_H}px`,
                  background: BEAUTY_UI.surface,
                  borderColor: BEAUTY_UI.line,
                }}
              >
                <img
                  src={page.imageUrl}
                  alt={`第${page.pageNum}页`}
                  className="w-full h-full object-contain"
                  style={{ background: BEAUTY_UI.surface }}
                  loading="lazy"
                  decoding="async"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PPT-B */}
      {group.pagesB && group.pagesB.length > 0 && (
        <div
          className="mb-2 border-t pt-3"
          style={{ borderColor: BEAUTY_UI.line }}
        >
          <div className="mb-2 px-3">
            <span
              className="border px-2 py-1 text-[11px] font-semibold"
              style={managementButtonStyle}
            >
              {group.titleB || "PPT-B"}
            </span>
          </div>
          <div
            ref={scrollRefB}
            onScroll={() => handleScroll("B")}
            className="scrollbar-hide flex gap-2 overflow-x-auto px-3 pb-2"
          >
            {group.pagesB.map((page: any) => (
              <div
                key={page.id}
                className="shrink-0 overflow-hidden border"
                style={{
                  width: `${SLIDE_W}px`,
                  height: `${SLIDE_H}px`,
                  background: BEAUTY_UI.surface,
                  borderColor: BEAUTY_UI.line,
                }}
              >
                <img
                  src={page.imageUrl}
                  alt={`第${page.pageNum}页`}
                  className="w-full h-full object-contain"
                  style={{ background: BEAUTY_UI.surface }}
                  loading="lazy"
                  decoding="async"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ===== 主页面 =====
export default function BeautyShowcase() {
  const [, navigate] = useLocation();
  const [activeTab, setActiveTab] = useState<"photo" | "ppt">("photo");
  const [viewMode, setViewMode] = useState<"showcase" | "manage">("showcase");

  return (
    <div
      className="min-h-screen pb-10"
      style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}
    >
      <BeautyShopTopBar
        title="素材管理"
        subtitle="CASE & PPT"
        onBack={() => navigate("/beauty/material")}
        right={
          <button
            type="button"
            onClick={() =>
              setViewMode(viewMode === "showcase" ? "manage" : "showcase")
            }
            className={managementButtonClass}
            style={managementButtonStyle}
          >
            {viewMode === "showcase" ? "管理" : "展示"}
          </button>
        }
      />

      {/* Tab 切换 */}
      <div
        className="sticky top-12 z-20 border-b px-3 pt-3"
        style={{ background: BEAUTY_UI.bg, borderColor: BEAUTY_UI.line }}
      >
        <div
          className="mx-auto grid max-w-lg grid-cols-2 border"
          style={{ borderColor: BEAUTY_UI.line }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("photo")}
            className="flex h-11 items-center justify-center gap-2 border-b-2 text-[13px] transition-colors"
            style={{
              background:
                activeTab === "photo" ? BEAUTY_UI.surface : BEAUTY_UI.bg,
              color: activeTab === "photo" ? BEAUTY_UI.ink : BEAUTY_UI.sub,
              borderBottomColor:
                activeTab === "photo" ? BEAUTY_UI.rose : BEAUTY_UI.line,
              fontWeight: activeTab === "photo" ? 600 : 400,
            }}
          >
            <ImageIcon className="h-4 w-4" strokeWidth={1.4} />
            照片对比
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ppt")}
            className="flex h-11 items-center justify-center gap-2 border-b-2 text-[13px] transition-colors"
            style={{
              background:
                activeTab === "ppt" ? BEAUTY_UI.surface : BEAUTY_UI.bg,
              color: activeTab === "ppt" ? BEAUTY_UI.ink : BEAUTY_UI.sub,
              borderBottomColor:
                activeTab === "ppt" ? BEAUTY_UI.rose : BEAUTY_UI.line,
              fontWeight: activeTab === "ppt" ? 600 : 400,
            }}
          >
            <Presentation className="h-4 w-4" strokeWidth={1.4} />
            PPT对比
          </button>
        </div>
      </div>

      {/* 内容区域 */}
      <div className="mx-auto max-w-lg">
        {activeTab === "photo" && (
          <>
            {viewMode === "manage" ? <PhotoGroupManager /> : <PhotoShowcase />}
          </>
        )}

        {activeTab === "ppt" && (
          <>
            {viewMode === "manage" ? (
              <PptCompareManager />
            ) : (
              <PptCompareShowcase />
            )}
          </>
        )}
      </div>
    </div>
  );
}
