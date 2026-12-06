import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff, ScanLine } from "lucide-react";
import { WK } from "./wangka-theme";
import type { BrowserMultiFormatReader } from "@zxing/browser";

type ScanMode = "native" | "fallback" | "manual";

/**
 * 相机扫码组件。
 * 优先使用浏览器原生 BarcodeDetector（Android Chrome / Edge 支持较好）；
 * iPhone Safari 等不支持原生接口的浏览器自动回退到 ZXing（兼容二维码与一维条形码），
 * ZXing 仍失败时再用 jsQR 兜底；都无法调用相机时提示手动输入。
 */
export function WangkaScanner({ onDetected, paused = false }: { onDetected: (code: string) => void; paused?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastCodeRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const callbackRef = useRef(onDetected);
  callbackRef.current = onDetected;
  const [mode, setMode] = useState<ScanMode>("native");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const detectorCtor = (window as any).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia) {
      setMode("manual");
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
      if (timer) window.clearInterval(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setRunning(false);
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
          reader = new BrowserMultiFormatReader();
          setMode("fallback");
        }
        setRunning(true);
        setError("");
        timer = window.setInterval(async () => {
          const video = videoRef.current;
          if (paused || !video || video.readyState < 2 || !video.videoWidth) return;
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
          if (!raw) return;
          const now = Date.now();
          if (raw === lastCodeRef.current.code && now - lastCodeRef.current.at < 2200) return;
          lastCodeRef.current = { code: raw, at: now };
          callbackRef.current(String(raw));
        }, 480);
      } catch (err: any) {
        setError(err?.name === "NotAllowedError" ? "相机权限被拒绝，请在浏览器设置中允许访问相机" : "相机启动失败，请改用手动输入");
        setMode("manual");
        setRunning(false);
      }
    };

    void start();
    return stop;
  }, [paused]);

  return (
    <div className="overflow-hidden rounded-[22px]" style={{ background: "#2A1720" }}>
      <div className="relative aspect-[4/3] w-full">
        <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="relative h-[58%] w-[72%] rounded-2xl border-2" style={{ borderColor: "rgba(255,255,255,0.85)" }}>
            <span className="absolute left-1/2 top-full mt-3 -translate-x-1/2 whitespace-nowrap text-[11px] text-white/85">
              <ScanLine size={13} className="mr-1 inline" /> 把商品条码放进框内
            </span>
          </div>
        </div>
        {!running ? (
          <div className="absolute inset-0 grid place-items-center px-6 text-center" style={{ background: "rgba(42,23,32,0.92)" }}>
            <div>
              {mode === "manual" ? <CameraOff size={26} className="mx-auto text-white/70" /> : <Camera size={26} className="mx-auto text-white/70" />}
              <p className="mt-2 text-[12px] leading-5 text-white/80">
                {error || (mode === "manual" ? "当前浏览器无法调用相机，请使用下方手动输入" : "正在启动相机…")}
              </p>
            </div>
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-between px-3 py-2 text-[10px]" style={{ color: "rgba(255,255,255,0.65)" }}>
        <span>
          {mode === "native" ? "自动识别二维码 / 条形码" : mode === "fallback" ? "相机扫码（兼容条形码）" : "手动输入模式"}
        </span>
        <span style={{ color: WK.accentSoft }}>识别后自动带入</span>
      </div>
    </div>
  );
}
