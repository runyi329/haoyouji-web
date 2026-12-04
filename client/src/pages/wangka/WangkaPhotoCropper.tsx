import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { WK } from "./wangka-theme";

const MAX_UPLOAD_BYTES = 700 * 1024;

function dataUrlByteSize(dataUrl: string): number {
  const base64 = dataUrl.split(",")[1] || "";
  return Math.ceil((base64.length * 3) / 4);
}

function scaleCanvas(source: HTMLCanvasElement, width: number): HTMLCanvasElement {
  const target = document.createElement("canvas");
  target.width = width;
  target.height = Math.round((width * source.height) / source.width);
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

export function WangkaPhotoCropper({
  file,
  uploading = false,
  aspect,
  outputWidth = 1200,
  title = "裁剪照片",
  note = "照片会在浏览器内按此比例裁剪并压缩后上传，服务端再统一压缩存储到腾讯云 COS。",
  onCancel,
  onConfirm,
}: {
  file: File;
  uploading?: boolean;
  aspect: number;
  outputWidth?: number;
  title?: string;
  note?: string;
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
    const outputHeight = Math.round(outputWidth / aspect);
    const canvas = document.createElement("canvas");
    canvas.width = outputWidth;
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
      outputWidth,
      outputHeight
    );
    onConfirm(canvasToUploadImage(canvas));
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col" style={{ background: "#24151B" }}>
      <header
        className="grid min-h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 text-white"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <button type="button" onClick={onCancel} disabled={uploading} className="justify-self-start text-[13px] disabled:opacity-40">
          取消
        </button>
        <span className="text-center text-[14px] font-semibold">{title}</span>
        <button
          type="button"
          onClick={confirmCrop}
          disabled={!image || uploading}
          className="justify-self-end rounded-full px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40"
          style={{ background: WK.primary }}
        >
          {uploading ? "上传中" : "使用"}
        </button>
      </header>

      <div className="flex flex-1 flex-col justify-center px-4 pb-6">
        <div
          ref={frameRef}
          className="relative w-full touch-none select-none overflow-hidden rounded-[18px] bg-black/30"
          style={{ aspectRatio: `${aspect}` }}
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
          {note}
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
