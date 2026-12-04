import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  PawPrint,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Loading, PageShell, TopBar } from "./WangkaUi";
import { WK, WK_BANNER_ASPECT, wkPath } from "./wangka-theme";

const ALBUM_LIMIT = 6;
const OUTPUT_WIDTH = 1200;
const MAX_UPLOAD_BYTES = 700 * 1024;

function dataUrlByteSize(dataUrl: string): number {
  const base64 = dataUrl.split(",")[1] || "";
  return Math.ceil((base64.length * 3) / 4);
}

function scaleCanvas(source: HTMLCanvasElement, width: number): HTMLCanvasElement {
  const target = document.createElement("canvas");
  target.width = width;
  target.height = Math.round(width / WK_BANNER_ASPECT);
  const context = target.getContext("2d");
  if (!context) return source;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, target.width, target.height);
  return target;
}

/**
 * Safari 可能不支持 canvas 输出 WebP，toDataURL 会静默回退成体积很大的 PNG。
 * 优先 WebP，失败时用 JPEG；仍超过 700KB 则缩小到 1000px 再编码。
 */
function canvasToUploadImage(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL("image/webp", 0.84);
  if (webp.startsWith("data:image/webp") && dataUrlByteSize(webp) <= MAX_UPLOAD_BYTES) {
    return webp;
  }

  const jpeg = canvas.toDataURL("image/jpeg", 0.82);
  if (dataUrlByteSize(jpeg) <= MAX_UPLOAD_BYTES) return jpeg;

  const smaller = scaleCanvas(canvas, 1000);
  return smaller.toDataURL("image/jpeg", 0.78);
}

export function WangkaHomeAlbumPage() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const album = trpc.wangka.homeAlbum.list.useQuery(undefined, { retry: 1 });
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const addPhoto = trpc.wangka.homeAlbum.add.useMutation();
  const setSlideshow = trpc.wangka.homeAlbum.setSlideshow.useMutation({
    onSuccess: (_data, variables) => {
      utils.wangka.homeAlbum.list.invalidate();
      toast.success(
        variables.enabled ? "已开启幻灯模式，首页每 3 秒切换一张" : "已关闭幻灯模式，首页只展示选中的照片"
      );
    },
    onError: (error) => toast.error(error.message || "设置失败"),
  });
  const selectPhoto = trpc.wangka.homeAlbum.selectPhoto.useMutation({
    onSuccess: () => {
      utils.wangka.homeAlbum.list.invalidate();
      toast.success("已设为当前展示，幻灯模式已关闭");
    },
    onError: (error) => toast.error(error.message || "设置失败"),
  });
  const removePhoto = trpc.wangka.homeAlbum.remove.useMutation({
    onSuccess: () => {
      toast.success("已从首页相册移除");
      utils.wangka.homeAlbum.list.invalidate();
    },
    onError: (error) => toast.error(error.message || "删除失败"),
  });
  const reorderPhotos = trpc.wangka.homeAlbum.reorder.useMutation({
    onSuccess: () => utils.wangka.homeAlbum.list.invalidate(),
    onError: (error) => toast.error(error.message || "调整顺序失败"),
  });

  const photos = album.data?.photos ?? [];
  const slideshowEnabled = album.data?.slideshowEnabled ?? true;
  const selectedPhotoId = album.data?.selectedPhotoId ?? photos[0]?.id ?? null;
  const selectedPhoto = photos.find((photo) => photo.id === selectedPhotoId) ?? photos[0];
  const previewPhoto = slideshowEnabled ? photos[0] : selectedPhoto;

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return;
    }
    if (photos.length >= ALBUM_LIMIT) {
      toast.error(`首页相册最多保存 ${ALBUM_LIMIT} 张照片`);
      return;
    }
    setPendingFile(file);
  };

  const uploadCroppedPhoto = async (imageData: string) => {
    if (uploading) return;
    try {
      setUploading(true);
      await addPhoto.mutateAsync({ imageData });
      await utils.wangka.homeAlbum.list.invalidate();
      setPendingFile(null);
      toast.success("已添加到首页相册");
    } catch (error: any) {
      const message = error?.message === "Load failed"
        ? "照片上传失败，请检查网络后重试"
        : error?.message || "照片上传失败，请重试";
      toast.error(message);
    } finally {
      setUploading(false);
    }
  };

  const remove = (id: number) => {
    if (!window.confirm("从首页相册移除这张照片？")) return;
    removePhoto.mutate({ id });
  };

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= photos.length) return;
    const ids = photos.map((photo) => photo.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorderPhotos.mutate({ ids });
  };

  return (
    <PageShell className="pb-10">
      <TopBar title="首页相册" back={() => navigate(wkPath("/me"))} />
      <main className="space-y-3 px-4 pt-3">
        <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-bold" style={{ color: WK.ink }}>毛孩子的首页相册</h2>
              <p className="mt-1 text-[11px] leading-5" style={{ color: WK.muted }}>
                首页横幅固定为 16:9，上传时会按这个比例裁剪。开启幻灯模式后，首页每 3 秒轮播一张；也可以关闭幻灯模式，只展示选中的照片。
              </p>
            </div>
            <span className="shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold" style={{ background: WK.primarySoft, color: WK.primary }}>
              {photos.length}/{ALBUM_LIMIT}
            </span>
          </div>

          <div
            className="relative mt-3 overflow-hidden rounded-[18px]"
            style={{ aspectRatio: `${WK_BANNER_ASPECT}`, background: WK.primarySoft }}
          >
            {previewPhoto ? (
              <img src={previewPhoto.photoUrl} alt="首页相册预览" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full w-full place-items-center text-center" style={{ color: WK.primary }}>
                <div>
                  <PawPrint size={26} className="mx-auto" />
                  <div className="mt-1.5 text-[11px] font-semibold">还没有首页照片</div>
                </div>
              </div>
            )}
            <div
              className="absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-7"
              style={{ background: "linear-gradient(180deg, rgba(35,18,24,0) 0%, rgba(35,18,24,0.58) 100%)" }}
            >
              <span className="text-[10px] font-medium text-white/90">首页效果预览</span>
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-4" style={{ color: WK.subtle }}>
            照片会在浏览器内按 16:9 裁剪、压缩，再上传到腾讯云 COS。
          </p>
          <button
            type="button"
            onClick={() => navigate(wkPath("/pets"))}
            className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[10px] leading-4"
            style={{ background: "#FFF4F7", color: WK.primary }}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <PawPrint size={12} className="shrink-0" />
              <span className="min-w-0">照片可以是多只宠物的合影；名字、品种、出生年份、出生地请到「档案」里填写</span>
            </span>
            <ChevronRight size={13} className="shrink-0" />
          </button>
        </section>

        <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[13px] font-bold" style={{ color: WK.ink }}>幻灯模式</h2>
              <p className="mt-1 text-[10.5px] leading-4" style={{ color: WK.muted }}>
                {slideshowEnabled
                  ? photos.length > 1
                    ? `已开启，首页每 3 秒在 ${photos.length} 张照片之间切换`
                    : "已开启，添加第二张照片后首页会自动切换"
                  : "已关闭，首页只展示选中的那一张照片"}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={slideshowEnabled}
              aria-label="幻灯模式"
              disabled={setSlideshow.isPending}
              onClick={() => setSlideshow.mutate({ enabled: !slideshowEnabled })}
              className="relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50"
              style={{ background: slideshowEnabled ? WK.primary : "#E9DDE2" }}
            >
              <span
                className="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all"
                style={{ left: slideshowEnabled ? 26 : 4 }}
              />
            </button>
          </div>
          {!slideshowEnabled ? (
            <p className="mt-2 rounded-xl px-3 py-2 text-[10px] leading-4" style={{ background: "#FFF4F7", color: WK.primary }}>
              点下方任意一张照片，即可设为首页当前展示的那一张。
            </p>
          ) : null}
        </section>

        <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[13px] font-bold" style={{ color: WK.ink }}>相册照片</h2>
            <span className="text-[10px]" style={{ color: WK.subtle }}>
              {slideshowEnabled ? "按顺序自动轮播" : "点选一张作为当前展示"}
            </span>
          </div>

          {album.isLoading ? (
            <Loading text="正在读取相册…" />
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {photos.map((photo, index) => {
                const isCurrent = !slideshowEnabled && photo.id === selectedPhotoId;
                return (
                <div
                  key={photo.id}
                  className="overflow-hidden rounded-[16px]"
                  style={{ background: WK.canvas, boxShadow: isCurrent ? `0 0 0 2px ${WK.primary}` : undefined }}
                >
                  <div className="relative" style={{ aspectRatio: `${WK_BANNER_ASPECT}` }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!slideshowEnabled) selectPhoto.mutate({ id: photo.id });
                      }}
                      disabled={selectPhoto.isPending}
                      className="block h-full w-full disabled:opacity-70"
                      aria-label={slideshowEnabled ? `第 ${index + 1} 张照片` : `将第 ${index + 1} 张设为首页当前展示`}
                    >
                      <img src={photo.photoUrl} alt={`首页照片 ${index + 1}`} className="h-full w-full object-cover" />
                    </button>
                    <span className="absolute left-1.5 top-1.5 z-10 rounded-full bg-black/45 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {isCurrent ? (
                      <span
                        className="absolute left-1/2 top-1.5 z-10 -translate-x-1/2 rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-white"
                        style={{ background: WK.primary }}
                      >
                        当前展示
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => remove(photo.id)}
                      disabled={removePhoto.isPending}
                      className="absolute right-1.5 top-1.5 z-10 grid h-6 w-6 place-items-center rounded-full bg-black/45 text-white disabled:opacity-40"
                      aria-label="删除照片"
                    >
                      <Trash2 size={12} />
                    </button>
                    <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between px-1.5 pb-1.5 pt-5" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.38) 100%)" }}>
                      <button
                        type="button"
                        onClick={() => move(index, -1)}
                        disabled={index === 0 || reorderPhotos.isPending}
                        className="grid h-6 w-6 place-items-center rounded-full bg-white/85 disabled:opacity-30"
                        style={{ color: WK.ink }}
                        aria-label="前移"
                      >
                        <ChevronLeft size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(index, 1)}
                        disabled={index === photos.length - 1 || reorderPhotos.isPending}
                        className="grid h-6 w-6 place-items-center rounded-full bg-white/85 disabled:opacity-30"
                        style={{ color: WK.ink }}
                        aria-label="后移"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}

              {photos.length < ALBUM_LIMIT ? (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="grid place-items-center rounded-[16px] border border-dashed text-center disabled:opacity-60"
                  style={{ aspectRatio: `${WK_BANNER_ASPECT}`, borderColor: WK.line, background: "#FFF4F7", color: WK.primary }}
                >
                  <div>
                    <ImagePlus size={20} className="mx-auto" />
                    <span className="mt-1 block text-[10px] font-semibold">添加照片</span>
                  </div>
                </button>
              ) : null}
            </div>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              pickFile(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
          />

          <div className="mt-3 flex items-center gap-1.5 text-[10px]" style={{ color: WK.subtle }}>
            <Camera size={12} />
            首页固定 16:9；建议使用横向宠物照片，竖图也可以拖动、双指缩放选择要显示的部分。
          </div>
        </section>
      </main>

      {pendingFile ? (
        <WangkaPhotoCropper
          file={pendingFile}
          uploading={uploading}
          onCancel={() => {
            if (!uploading) setPendingFile(null);
          }}
          onConfirm={uploadCroppedPhoto}
        />
      ) : null}
    </PageShell>
  );
}

function WangkaPhotoCropper({
  file,
  uploading,
  onCancel,
  onConfirm,
}: {
  file: File;
  uploading: boolean;
  onCancel: () => void;
  onConfirm: (imageData: string) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pinchRef = useRef<{
    startDistance: number;
    startZoom: number;
    startOffset: { x: number; y: number };
    startMid: { x: number; y: number };
  } | null>(null);
  const zoomRef = useRef(1);
  const offsetRef = useRef({ x: 0, y: 0 });
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState("");
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const applyTransform = useCallback((nextZoom: number, nextOffset: { x: number; y: number }) => {
    zoomRef.current = nextZoom;
    offsetRef.current = nextOffset;
    setZoom(nextZoom);
    setOffset(nextOffset);
  }, []);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    const nextImage = new Image();
    nextImage.onload = () => setImage(nextImage);
    nextImage.onerror = () => setLoadError("图片读取失败，请换一张试试");
    nextImage.src = objectUrl;
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      setFrame({ width: rect.width, height: rect.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const baseScale =
    image && frame.width > 0
      ? Math.max(frame.width / image.naturalWidth, frame.height / image.naturalHeight)
      : 1;

  const clampOffset = useCallback(
    (nextX: number, nextY: number, nextZoom: number) => {
      if (!image || frame.width <= 0) return { x: nextX, y: nextY };
      const scale = baseScale * nextZoom;
      const displayWidth = image.naturalWidth * scale;
      const displayHeight = image.naturalHeight * scale;
      return {
        x: Math.min(0, Math.max(frame.width - displayWidth, nextX)),
        y: Math.min(0, Math.max(frame.height - displayHeight, nextY)),
      };
    },
    [baseScale, frame.height, frame.width, image]
  );

  useEffect(() => {
    if (!image || frame.width <= 0) return;
    const scale = baseScale;
    const displayWidth = image.naturalWidth * scale;
    const displayHeight = image.naturalHeight * scale;
    applyTransform(1, {
      x: (frame.width - displayWidth) / 2,
      y: (frame.height - displayHeight) / 2,
    });
  }, [applyTransform, baseScale, frame.height, frame.width, image]);

  const displayWidth = image ? image.naturalWidth * baseScale * zoom : 0;
  const displayHeight = image ? image.naturalHeight * baseScale * zoom : 0;

  useEffect(() => {
    const element = frameRef.current;
    if (!element || !image || uploading) return;
    const points = pointersRef.current;

    const reinitGesture = () => {
      const entries = [...points.entries()];
      if (entries.length === 0) {
        panRef.current = null;
        pinchRef.current = null;
        return;
      }
      if (entries.length === 1) {
        const [pointerId, point] = entries[0];
        panRef.current = {
          pointerId,
          startX: point.x,
          startY: point.y,
          originX: offsetRef.current.x,
          originY: offsetRef.current.y,
        };
        pinchRef.current = null;
        return;
      }
      const rect = element.getBoundingClientRect();
      const [first, second] = entries;
      pinchRef.current = {
        startDistance: Math.max(1, Math.hypot(first[1].x - second[1].x, first[1].y - second[1].y)),
        startZoom: zoomRef.current,
        startOffset: { ...offsetRef.current },
        startMid: {
          x: (first[1].x + second[1].x) / 2 - rect.left,
          y: (first[1].y + second[1].y) / 2 - rect.top,
        },
      };
      panRef.current = null;
    };

    const onPointerDown = (event: PointerEvent) => {
      event.preventDefault();
      try {
        element.setPointerCapture(event.pointerId);
      } catch {
        // 忽略不支持指针捕获的浏览器
      }
      points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      reinitGesture();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!points.has(event.pointerId)) return;
      event.preventDefault();
      points.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (points.size >= 2) {
        const pinch = pinchRef.current;
        if (!pinch) return;
        const [first, second] = [...points.values()];
        const rect = element.getBoundingClientRect();
        const distance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y));
        const nextZoom = Math.min(3, Math.max(1, (pinch.startZoom * distance) / pinch.startDistance));
        const mid = {
          x: (first.x + second.x) / 2 - rect.left,
          y: (first.y + second.y) / 2 - rect.top,
        };
        const startScale = baseScale * pinch.startZoom;
        const imageX = (pinch.startMid.x - pinch.startOffset.x) / startScale;
        const imageY = (pinch.startMid.y - pinch.startOffset.y) / startScale;
        const nextScale = baseScale * nextZoom;
        applyTransform(
          nextZoom,
          clampOffset(mid.x - imageX * nextScale, mid.y - imageY * nextScale, nextZoom)
        );
        return;
      }

      const pan = panRef.current;
      if (!pan || pan.pointerId !== event.pointerId) return;
      applyTransform(
        zoomRef.current,
        clampOffset(
          pan.originX + event.clientX - pan.startX,
          pan.originY + event.clientY - pan.startY,
          zoomRef.current
        )
      );
    };

    const onPointerEnd = (event: PointerEvent) => {
      if (!points.has(event.pointerId)) return;
      points.delete(event.pointerId);
      reinitGesture();
    };

    element.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    return () => {
      element.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
      points.clear();
      panRef.current = null;
      pinchRef.current = null;
    };
  }, [applyTransform, baseScale, clampOffset, image, uploading]);

  useEffect(() => {
    const element = frameRef.current;
    if (!element || !image || uploading) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const factor = event.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.min(3, Math.max(1, zoomRef.current * factor));
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const oldScale = baseScale * zoomRef.current;
      const imageX = (px - offsetRef.current.x) / oldScale;
      const imageY = (py - offsetRef.current.y) / oldScale;
      const nextScale = baseScale * nextZoom;
      applyTransform(
        nextZoom,
        clampOffset(px - imageX * nextScale, py - imageY * nextScale, nextZoom)
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [applyTransform, baseScale, clampOffset, image, uploading]);

  const confirmCrop = () => {
    if (!image || frame.width <= 0 || uploading) return;
    const scale = baseScale * zoom;
    const sourceWidth = frame.width / scale;
    const sourceHeight = frame.height / scale;
    const sourceX = Math.min(Math.max(0, -offset.x / scale), image.naturalWidth - sourceWidth);
    const sourceY = Math.min(Math.max(0, -offset.y / scale), image.naturalHeight - sourceHeight);
    const outputHeight = Math.round(OUTPUT_WIDTH / WK_BANNER_ASPECT);
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_WIDTH;
    canvas.height = outputHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      toast.error("当前浏览器无法处理图片");
      return;
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      OUTPUT_WIDTH,
      outputHeight
    );
    onConfirm(canvasToUploadImage(canvas));
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col" style={{ background: "rgba(35,18,24,0.94)" }}>
      <header className="flex h-14 shrink-0 items-center justify-between px-4 text-white">
        <button type="button" onClick={onCancel} disabled={uploading} className="text-[13px] disabled:opacity-40">
          取消
        </button>
        <span className="text-[14px] font-semibold">裁剪首页封面</span>
        <button
          type="button"
          onClick={confirmCrop}
          disabled={!image || uploading}
          className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40"
          style={{ background: WK.primary }}
        >
          {uploading ? "上传中" : "使用"}
        </button>
      </header>

      <div className="flex flex-1 flex-col justify-center px-4 pb-6">
        <div
          ref={frameRef}
          className="relative w-full touch-none select-none overflow-hidden rounded-[18px] bg-black/30"
          style={{ aspectRatio: `${WK_BANNER_ASPECT}` }}
        >
          {image ? (
            <img
              src={image.src}
              alt="裁剪预览"
              draggable={false}
              className="absolute max-w-none select-none"
              style={{
                width: displayWidth,
                height: displayHeight,
                left: offset.x,
                top: offset.y,
              }}
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-center text-[11px] text-white/70">
              {loadError ? (
                <span>{loadError}</span>
              ) : (
                <span className="inline-flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin" /> 正在读取照片…
                </span>
              )}
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 border border-white/20" />
          <div className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/15" />
          <div className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/15" />
          <div className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/15" />
          <div className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-white/15" />
        </div>

        <p className="mt-3 text-center text-[11px] leading-5 text-white/65">
          单指拖动照片调整上下左右，双指捏合缩放画面，选到最合适的部分
        </p>

        <div className="mt-4 rounded-xl bg-white/10 px-3 py-2 text-[10px] leading-4 text-white/55">
          首页固定为 16:9 横幅；照片会在浏览器内按此比例裁剪并压缩后上传，服务端再统一压缩存储到腾讯云 COS。
        </div>
      </div>

      {uploading ? (
        <div className="absolute inset-0 grid place-items-center bg-black/25">
          <div className="rounded-2xl bg-white/95 px-5 py-4 text-center">
            <Loader2 size={20} className="mx-auto animate-spin" style={{ color: WK.primary }} />
            <div className="mt-2 text-[11px] font-semibold" style={{ color: WK.ink }}>正在压缩并上传…</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
