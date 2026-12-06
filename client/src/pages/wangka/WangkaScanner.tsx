import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff, Loader2, Pause, Play, RefreshCw, ScanLine } from "lucide-react";
import { WK } from "./wangka-theme";
import type { BrowserMultiFormatReader } from "@zxing/browser";

type ScanMode = "native" | "fallback" | "manual";

type WangkaScannerProps = {
  onDetected: (code: string) => void;
  active?: boolean;
  onStart?: () => void;
  onStop?: () => void;
  startLabel?: string;
  hint?: string;
};

/**
 * 相机扫码组件。
 * 优先使用浏览器原生 BarcodeDetector（Android Chrome / Edge 支持较好）；
 * iPhone Safari 等不支持原生接口的浏览器自动回退到 ZXing（兼容二维码与一维条形码），
 * ZXing 仍失败时再用 jsQR 兜底；都无法调用相机时提示手动输入。
 *
 * active=false 时只显示待机扫描界面，不会申请相机权限；
 * active=true 后连续识别，同一个条码离开画面后再次扫描会再次触发。
 */
export function WangkaScanner({
  onDetected,
  active = true,
  onStart,
  onStop,
  startLabel = "开始扫码",
  hint,
}: WangkaScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const callbackRef = useRef(onDetected);
  callbackRef.current = onDetected;
  const presentCodeRef = useRef("");
  const absentSinceRef = useRef(0);
  const lastEmitAtRef = useRef(0);
  const [mode, setMode] = useState<ScanMode>("native");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) {
      setRunning(false);
      setError("");
      return;
    }

    const detectorCtor = (window as any).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia) {
      setMode("manual");
      setError("当前浏览器无法调用相机，请使用下方手动输入");
      return;
    }

    let stopped = false;
    let timer: number | undefined;
    let detector: any = null;
    let reader: BrowserMultiFormatReader | null = null;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    const stop = () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if (detectorCtor) {
          detector = new detectorCtor({ formats: ["qr_code", "ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e"] });
          setMode("native");
        } else {
          // 商品条码多为一维码，jsQR 只能识别二维码，因此用 ZXing 做兼容回退。
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          if (stopped) return;
          reader = new BrowserMultiFormatReader();
          setMode("fallback");
        }
        setRunning(true);
        setError("");
        presentCodeRef.current = "";
        absentSinceRef.current = 0;
        lastEmitAtRef.current = 0;

        const tick = async () => {
          if (stopped) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2 && video.videoWidth) {
            let raw = "";
            try {
              if (detector) {
                const results = await detector.detect(video);
                raw = results?.[0]?.rawValue || "";
              } else if (reader && context) {
                // 缩小到 640px 宽再解码，兼顾识别率与手机性能。
                const width = Math.min(640, video.videoWidth);
                const height = Math.round((video.videoHeight * width) / video.videoWidth);
                canvas.width = width;
                canvas.height = height;
                context.drawImage(video, 0, 0, width, height);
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
        setError(err?.name === "NotAllowedError" ? "相机权限被拒绝，请在浏览器设置中允许访问相机" : "相机启动失败，请改用手动输入");
        setMode("manual");
        setRunning(false);
      }
    };

    void start();
    return stop;
  }, [active, attempt]);

  return (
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
          <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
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

        {active && running ? (
          <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-semibold text-white" style={{ background: "rgba(20,10,15,0.6)", backdropFilter: "blur(8px)" }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#5BE39A", boxShadow: "0 0 8px #5BE39A" }} />
            连续扫描中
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
            <div>
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>
                <Camera size={25} className="text-white/80" />
              </div>
              <p className="mt-3 text-[13px] font-bold text-white">相机待机</p>
              <p className="mt-1 max-w-[230px] text-[10px] leading-5 text-white/60">{hint || "点击开始后，将连续识别商品条码"}</p>
              <button
                type="button"
                onClick={onStart}
                className="mt-3 inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12px] font-bold text-white"
                style={{ background: WK.success, boxShadow: "0 8px 22px rgba(46,158,107,0.32)" }}
              >
                <Play size={14} /> {startLabel}
              </button>
            </div>
          </div>
        ) : null}

        {active && !running ? (
          <div className="absolute inset-0 grid place-items-center px-6 text-center" style={{ background: "rgba(35,21,28,0.92)" }}>
            <div>
              {mode === "manual" ? (
                <CameraOff size={26} className="mx-auto text-white/70" />
              ) : (
                <Loader2 size={26} className="mx-auto animate-spin text-white/70" />
              )}
              <p className="mt-2 max-w-[250px] text-[11px] leading-5 text-white/80">
                {error || (mode === "manual" ? "当前浏览器无法调用相机，请使用下方手动输入" : "正在启动相机…")}
              </p>
              {error ? (
                <button
                  type="button"
                  onClick={() => setAttempt((value) => value + 1)}
                  className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[11px] font-semibold text-white"
                  style={{ background: "rgba(255,255,255,0.14)" }}
                >
                  <RefreshCw size={13} /> 重新启动
                </button>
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
      <div className="flex items-center justify-between px-3 py-2 text-[10px]" style={{ color: "rgba(255,255,255,0.65)" }}>
        <span className="inline-flex items-center gap-1">
          <ScanLine size={12} />
          {active
            ? mode === "native"
              ? "自动识别条形码 / 二维码"
              : mode === "fallback"
                ? "相机扫码（兼容条形码）"
                : "手动输入模式"
            : "扫描线已就绪"}
        </span>
        <span style={{ color: WK.accentSoft }}>{active ? "识别后自动累加" : "点击按钮开启相机"}</span>
      </div>
    </div>
  );
}
