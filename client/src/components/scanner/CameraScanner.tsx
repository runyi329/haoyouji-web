import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { CameraOff, ImageUp, Loader2, Pause, Play, RefreshCw, ScanLine } from "lucide-react";
import { WK } from "@/pages/wangka/wangka-theme";
import type { BrowserMultiFormatReader } from "@zxing/browser";

type ScanMode = "native" | "fallback" | "manual";

type WangkaScannerProps = {
  onDetected: (code: string) => void;
  active?: boolean;
  onStart?: () => void;
  onStop?: () => void;
  startLabel?: string;
  brandLogo?: string;
  brandTitle?: string;
  brandSubtitle?: string;
};

const DETECT_FORMATS = ["qr_code", "ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e"];

/**
 * 相机扫码组件。
 * 优先使用浏览器原生 BarcodeDetector（Android Chrome / Edge 支持较好）；
 * iPhone Safari 等不支持原生接口的浏览器自动回退到 ZXing（兼容二维码与一维条形码），
 * ZXing 仍失败时再用 jsQR 兜底；都无法调用相机时提示手动输入。
 *
 * iOS 注意事项：
 * - video 必须同时带 playsinline / webkit-playsinline，且等 loadedmetadata 后再 play，
 *   否则 WKWebView 可能把预览交给系统全屏播放器（看起来像打开了录像界面）。
 * - 部分 App 内置浏览器没有开启 allowsInlineMediaPlayback，网页无法强制内嵌预览，
 *   此时监听 webkitbeginfullscreen 并自动切换到“拍照识别”，用系统拍照后回传图片解码。
 *
 * active=false 时只显示待机扫描界面，不会申请相机权限；
 * active=true 后连续识别，同一个条码离开画面后再次扫描会再次触发。
 */
export function CameraScanner({
  onDetected,
  active = true,
  onStart,
  onStop,
  startLabel = "开始扫码",
  brandLogo,
  brandTitle,
  brandSubtitle,
}: WangkaScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const callbackRef = useRef(onDetected);
  callbackRef.current = onDetected;
  const presentCodeRef = useRef("");
  const absentSinceRef = useRef(0);
  const lastEmitAtRef = useRef(0);
  const [mode, setMode] = useState<ScanMode>("native");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMessage, setPhotoMessage] = useState("");
  const [photoError, setPhotoError] = useState("");

  useEffect(() => {
    if (!active) {
      setRunning(false);
      setError("");
      return;
    }

    const detectorCtor = (window as any).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia) {
      setMode("manual");
      setError("当前浏览器无法直接调用相机，可改用拍照识别或手动输入");
      return;
    }

    let stopped = false;
    let timer: number | undefined;
    let previewTimer: number | undefined;
    let detector: any = null;
    let reader: BrowserMultiFormatReader | null = null;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    const video = videoRef.current as (HTMLVideoElement & { webkitExitFullscreen?: () => void }) | null;
    const handleBeginFullscreen = () => {
      // WKWebView 未开启 allowsInlineMediaPlayback 时，iOS 会把 video 推进系统全屏播放器。
      // 立即退出全屏、释放相机，并提示改用拍照识别。
      try {
        video?.webkitExitFullscreen?.();
      } catch {
        /* 忽略退出全屏失败 */
      }
      stop();
      setRunning(false);
      setError("当前内置浏览器不支持页面内相机预览，请点“拍照识别”用系统相机拍照");
    };
    video?.addEventListener("webkitbeginfullscreen", handleBeginFullscreen);

    const stop = () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      if (previewTimer) window.clearTimeout(previewTimer);
      video?.removeEventListener("webkitbeginfullscreen", handleBeginFullscreen);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };

    const waitForVideoReady = (element: HTMLVideoElement, timeout = 3000) =>
      new Promise<void>((resolve) => {
        if (element.readyState >= 1 && element.videoWidth > 0) {
          resolve();
          return;
        }
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          element.removeEventListener("loadedmetadata", finish);
          window.clearTimeout(waitTimer);
          resolve();
        };
        const waitTimer = window.setTimeout(finish, timeout);
        element.addEventListener("loadedmetadata", finish, { once: true });
      });

    const start = async () => {
      try {
        setError("");
        setPhotoMessage("");
        setPhotoError("");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const element = videoRef.current;
        if (element) {
          // 在设置 srcObject 之前把内嵌播放属性全部补齐，兼容旧版 WKWebView。
          element.setAttribute("playsinline", "true");
          element.setAttribute("webkit-playsinline", "true");
          element.playsInline = true;
          element.muted = true;
          element.controls = false;
          element.disablePictureInPicture = true;
          element.srcObject = stream;
          // 先布好预览超时检测，再等待元数据；某些内置浏览器里 play() 会一直挂起。
          previewTimer = window.setTimeout(() => {
            if (stopped) return;
            if (videoRef.current && videoRef.current.videoWidth === 0) {
              stop();
              setRunning(false);
              setError("相机没有在页面内显示，请点“拍照识别”用系统相机拍照");
            }
          }, 4500);
          await waitForVideoReady(element);
          // 不手动调用 play()：iOS 上手动 play() 可能把视频交给系统全屏播放器。
          // 依赖 autoPlay + muted + playsInline，让浏览器直接在页面内播放相机流。
        }

        let nativeReady = false;
        if (detectorCtor) {
          try {
            detector = new detectorCtor({ formats: DETECT_FORMATS });
            nativeReady = true;
            setMode("native");
          } catch {
            // 有些浏览器暴露了 BarcodeDetector，但不支持一维码格式，继续用 ZXing。
            detector = null;
          }
        }
        if (!nativeReady) {
          // 商品条码多为一维码，jsQR 只能识别二维码，因此用 ZXing 做兼容回退。
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          if (stopped) return;
          reader = new BrowserMultiFormatReader();
          setMode("fallback");
        }
        setRunning(true);
        presentCodeRef.current = "";
        absentSinceRef.current = 0;
        lastEmitAtRef.current = 0;

        const tick = async () => {
          if (stopped) return;
          const currentVideo = videoRef.current;
          if (currentVideo && currentVideo.readyState >= 2 && currentVideo.videoWidth) {
            let raw = "";
            try {
              if (detector) {
                const results = await detector.detect(currentVideo);
                raw = results?.[0]?.rawValue || "";
              } else if (reader && context) {
                // 缩小到 640px 宽再解码，兼顾识别率与手机性能。
                const width = Math.min(640, currentVideo.videoWidth);
                const height = Math.round((currentVideo.videoHeight * width) / currentVideo.videoWidth);
                canvas.width = width;
                canvas.height = height;
                context.drawImage(currentVideo, 0, 0, width, height);
                try {
                  raw = reader.decodeFromCanvas(canvas).getText();
                } catch {
                  // ZXing 未识别时再用 jsQR 兜底，避免个别二维码漏识别。
                  const imageData = context.getImageData(0, 0, width, height);
                  const result = jsQR(imageData.data, width, height, { inversionAttempts: "attemptBoth" });
                  raw = result?.data || "";
                }
              }
            } catch {
              /* 单帧识别失败忽略，下一帧继续 */
            }

            const now = Date.now();
            if (!raw) {
              if (!absentSinceRef.current) absentSinceRef.current = now;
              // 条码离开画面一小段时间后才重新布防，避免画面抖动导致重复计数。
              if (now - absentSinceRef.current > 650) presentCodeRef.current = "";
            } else {
              absentSinceRef.current = 0;
              if (raw !== presentCodeRef.current && now - lastEmitAtRef.current >= 320) {
                presentCodeRef.current = raw;
                lastEmitAtRef.current = now;
                callbackRef.current(String(raw));
              }
            }
          }
          if (!stopped) timer = window.setTimeout(tick, 420);
        };
        timer = window.setTimeout(tick, 350);
      } catch (err: any) {
        if (stopped) return;
        setError(err?.name === "NotAllowedError" ? "相机权限被拒绝，请在浏览器设置中允许访问相机，或改用拍照识别" : "相机启动失败，请改用拍照识别或手动输入");
        setMode("manual");
        setRunning(false);
      }
    };

    void start();
    return stop;
  }, [active, attempt]);

  const openPhoto = () => {
    setPhotoError("");
    setPhotoMessage("");
    photoInputRef.current?.click();
  };

  const handlePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError("");
    setPhotoMessage("");

    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("image"));
        image.src = url;
      });

      // 限制最长边 1600px，既保留一维码细节，又避免手机大图解码过慢。
      const naturalWidth = image.naturalWidth || image.width;
      const naturalHeight = image.naturalHeight || image.height;
      const scale = Math.min(1, 1600 / Math.max(naturalWidth, naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(naturalHeight * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("canvas");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      let raw = "";
      const detectorCtor = (window as any).BarcodeDetector;
      if (detectorCtor) {
        try {
          const detector = new detectorCtor({ formats: DETECT_FORMATS });
          const results = await detector.detect(canvas);
          raw = results?.[0]?.rawValue || "";
        } catch {
          /* 原生识别失败后继续用 ZXing */
        }
      }
      if (!raw) {
        try {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const reader = new BrowserMultiFormatReader();
          raw = reader.decodeFromCanvas(canvas).getText();
        } catch {
          /* ZXing 未识别时再用 jsQR */
        }
      }
      if (!raw) {
        try {
          const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
          const result = jsQR(imageData.data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
          raw = result?.data || "";
        } catch {
          /* 忽略 */
        }
      }

      if (raw) {
        setPhotoMessage(`已识别：${raw}`);
        presentCodeRef.current = raw;
        absentSinceRef.current = 0;
        lastEmitAtRef.current = Date.now();
        callbackRef.current(String(raw));
      } else {
        setPhotoError("没有识别到条形码，请靠近商品条码、保持清晰后重拍");
      }
    } catch {
      setPhotoError("图片读取失败，请重新拍照");
    } finally {
      URL.revokeObjectURL(url);
      setPhotoBusy(false);
    }
  };

  return (
    <div>
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePhoto}
      />
      <div className="overflow-hidden rounded-[22px]" style={{ background: "#23151C" }}>
        <style>{`
          @keyframes wangka-scanline {
            0% { top: 10%; opacity: 0; }
            12% { opacity: 1; }
            88% { opacity: 1; }
            100% { top: 90%; opacity: 0; }
          }
        `}</style>
        <div className="relative aspect-[4/3] w-full overflow-hidden">
          {active ? (
            <video
              key={attempt}
              ref={videoRef}
              autoPlay
              playsInline
              muted
              controls={false}
              disablePictureInPicture
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0"
              style={{ background: "radial-gradient(circle at 50% 32%, rgba(184,51,103,0.22), transparent 58%), #23151C" }}
            />
          )}
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.28), transparent 30%, transparent 70%, rgba(0,0,0,0.38))" }}
          />

          <div className="pointer-events-none absolute inset-[9%]">
            <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-lg border-l-2 border-t-2" style={{ borderColor: "rgba(91,227,154,0.9)" }} />
            <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-lg border-r-2 border-t-2" style={{ borderColor: "rgba(91,227,154,0.9)" }} />
            <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-lg border-b-2 border-l-2" style={{ borderColor: "rgba(91,227,154,0.9)" }} />
            <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-lg border-b-2 border-r-2" style={{ borderColor: "rgba(91,227,154,0.9)" }} />
          </div>

          <div
            className="pointer-events-none absolute h-[2px]"
            style={{
              left: "12%",
              right: "12%",
              background: "linear-gradient(90deg, transparent, #5BE39A 18%, #C7FFE1 50%, #5BE39A 82%, transparent)",
              boxShadow: "0 0 16px rgba(91,227,154,0.9)",
              animation: "wangka-scanline 2.4s cubic-bezier(.4,0,.6,1) infinite",
            }}
          />

          {brandTitle ? (
            <div className="pointer-events-none absolute left-3 top-3 flex max-w-[68%] items-center gap-2 rounded-2xl px-2.5 py-1.5 text-white" style={{ background: "rgba(20,10,15,0.62)", backdropFilter: "blur(8px)" }}>
              {brandLogo ? <img src={brandLogo} alt="旺咔" className="h-7 w-7 shrink-0 rounded-full bg-white object-contain p-0.5" /> : null}
              <div className="min-w-0">
                <div className="truncate text-[11px] font-bold leading-4">{brandTitle}</div>
                {brandSubtitle ? (
                  <div className="flex items-center gap-1 truncate text-[8px] leading-3 text-white/70">
                    <span className="h-1 w-1 shrink-0 rounded-full" style={{ background: active && running ? "#5BE39A" : "#F0B45A", boxShadow: active && running ? "0 0 6px #5BE39A" : undefined }} />
                    {brandSubtitle}
                  </div>
                ) : null}
              </div>
            </div>
          ) : active && running ? (
            <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-semibold text-white" style={{ background: "rgba(20,10,15,0.6)", backdropFilter: "blur(8px)" }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#5BE39A", boxShadow: "0 0 8px #5BE39A" }} />
              扫描中
            </div>
          ) : null}
          {active && running && onStop ? (
            <button
              type="button"
              onClick={onStop}
              className="absolute right-3 top-3 inline-flex h-8 items-center gap-1 rounded-full px-3 text-[10px] font-semibold text-white"
              style={{ background: "rgba(20,10,15,0.6)", backdropFilter: "blur(8px)" }}
            >
              <Pause size={12} /> 暂停
            </button>
          ) : null}

          {!active ? (
            <div className="absolute inset-0 grid place-items-center px-6 text-center">
              <button
                type="button"
                onClick={onStart}
                className="inline-flex h-11 items-center gap-2 rounded-full px-6 text-[13px] font-bold text-white"
                style={{ background: WK.success, boxShadow: "0 8px 22px rgba(46,158,107,0.32)" }}
              >
                <Play size={15} /> {startLabel}
              </button>
            </div>
          ) : null}

          {active && !running ? (
            <div className="absolute inset-0 grid place-items-center px-6 text-center" style={{ background: "rgba(35,21,28,0.92)" }}>
              <div>
                {error || mode === "manual" ? (
                  <CameraOff size={26} className="mx-auto text-white/70" />
                ) : (
                  <Loader2 size={26} className="mx-auto animate-spin text-white/70" />
                )}
                <p className="mt-2 max-w-[260px] text-[11px] leading-5 text-white/80">
                  {error || (mode === "manual" ? "当前浏览器无法调用相机，请使用拍照识别或下方手动输入" : "正在启动相机…")}
                </p>
                {error ? (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={openPhoto}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[11px] font-bold text-white"
                      style={{ background: WK.success }}
                    >
                      <ImageUp size={13} /> 拍照识别
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttempt((value) => value + 1)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[11px] font-semibold text-white"
                      style={{ background: "rgba(255,255,255,0.14)" }}
                    >
                      <RefreshCw size={13} /> 重新启动
                    </button>
                  </div>
                ) : null}
                {onStop ? (
                  <button type="button" onClick={onStop} className="mt-3 block w-full text-center text-[10px] text-white/55">
                    取消
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
        {active ? (
          <div className="flex items-center justify-between px-3 py-2 text-[10px]" style={{ color: "rgba(255,255,255,0.65)" }}>
            <span className="inline-flex items-center gap-1">
              <ScanLine size={12} />
              {mode === "native"
                ? "自动识别条形码 / 二维码"
                : mode === "fallback"
                  ? "相机扫码（兼容条形码）"
                  : "手动输入模式"}
            </span>
            {running ? (
              <button
                type="button"
                onClick={openPhoto}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold text-white"
                style={{ background: "rgba(255,255,255,0.12)" }}
              >
                <ImageUp size={11} /> 拍照识别
              </button>
            ) : (
              <span style={{ color: WK.accentSoft }}>相机未启动</span>
            )}
          </div>
        ) : null}
      </div>
      {photoBusy || photoError || photoMessage ? (
        <p className="mt-2 px-1 text-[11px] leading-5" style={{ color: photoError ? WK.danger : photoBusy ? WK.muted : WK.success }}>
          {photoBusy ? "正在识别照片中的条形码…" : photoError || photoMessage}
        </p>
      ) : null}
    </div>
  );
}
