import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Pause, Play, X } from "lucide-react";

const MAX_CLIP_SECONDS = 300;
const MIN_CLIP_SECONDS = 1;

function formatDuration(seconds: number) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * 从视频中抽取若干帧作为时间轴缩略图。单次视频最多 8 帧，
 * 失败或移动端迟迟不回调时返回已有帧，编辑页仍可正常使用。
 */
function createVideoThumbnails(file: File, duration: number, count = 8): Promise<string[]> {
  return new Promise((resolve) => {
    if (typeof document === "undefined" || duration <= 0) return resolve([]);
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    const thumbs: string[] = [];
    let index = 0;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(thumbs);
    };
    const timeout = window.setTimeout(finish, 8000);
    const seekNext = () => {
      if (index >= count) return finish();
      video.currentTime = clamp((duration * (index + 0.5)) / count, 0, Math.max(0, duration - 0.05));
    };
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = seekNext;
    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 90;
        const context = canvas.getContext("2d");
        if (context) {
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          thumbs.push(canvas.toDataURL("image/jpeg", 0.72));
        }
      } catch {
        // 单帧失败不影响其余缩略图。
      }
      index += 1;
      seekNext();
    };
    video.onerror = finish;
    video.src = objectUrl;
  });
}

export type WangkaVideoSelection = {
  startSeconds: number;
  endSeconds: number;
};

export function WangkaVideoEditor({
  file,
  duration,
  poster,
  previewUrl,
  saving = false,
  onCancel,
  onConfirm,
}: {
  file: File;
  duration: number;
  poster?: string;
  previewUrl: string;
  saving?: boolean;
  onCancel: () => void;
  onConfirm: (selection: WangkaVideoSelection) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [thumbsLoading, setThumbsLoading] = useState(true);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(Math.min(MAX_CLIP_SECONDS, Math.max(MIN_CLIP_SECONDS, duration)));
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const selectionRef = useRef({ start: 0, end: Math.min(MAX_CLIP_SECONDS, duration) });
  const dragRef = useRef<{
    mode: "start" | "end" | "move";
    pointerX: number;
    initialStart: number;
    initialEnd: number;
  } | null>(null);

  useEffect(() => {
    selectionRef.current = { start, end };
  }, [start, end]);

  useEffect(() => {
    let cancelled = false;
    setThumbsLoading(true);
    void createVideoThumbnails(file, duration, 8).then((frames) => {
      if (cancelled) return;
      setThumbs(frames);
      setThumbsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [file, duration]);

  useEffect(() => {
    if (!dragging) return;
    const move = (event: PointerEvent) => {
      const drag = dragRef.current;
      const track = trackRef.current;
      if (!drag || !track) return;
      event.preventDefault();
      const delta = ((event.clientX - drag.pointerX) / Math.max(1, track.getBoundingClientRect().width)) * duration;
      if (drag.mode === "start") {
        const nextStart = clamp(
          drag.initialStart + delta,
          Math.max(0, drag.initialEnd - MAX_CLIP_SECONDS),
          drag.initialEnd - MIN_CLIP_SECONDS
        );
        setStart(nextStart);
        setPlaying(false);
        const video = videoRef.current;
        if (video) {
          video.pause();
          video.currentTime = nextStart;
          setCurrentTime(nextStart);
        }
      } else if (drag.mode === "end") {
        const nextEnd = clamp(
          drag.initialEnd + delta,
          drag.initialStart + MIN_CLIP_SECONDS,
          Math.min(duration, drag.initialStart + MAX_CLIP_SECONDS)
        );
        setEnd(nextEnd);
        setPlaying(false);
        const video = videoRef.current;
        if (video) {
          video.pause();
          video.currentTime = Math.max(drag.initialStart, nextEnd - 0.15);
          setCurrentTime(Math.max(drag.initialStart, nextEnd - 0.15));
        }
      } else {
        const length = drag.initialEnd - drag.initialStart;
        const nextStart = clamp(drag.initialStart + delta, 0, Math.max(0, duration - length));
        setStart(nextStart);
        setEnd(nextStart + length);
        setPlaying(false);
        const video = videoRef.current;
        if (video) {
          video.pause();
          video.currentTime = nextStart;
          setCurrentTime(nextStart);
        }
      }
    };
    const stop = () => {
      setDragging(false);
      dragRef.current = null;
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [dragging, duration]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const video = videoRef.current;
      if (video) {
        setCurrentTime(video.currentTime);
        if (video.currentTime >= end - 0.03) {
          video.pause();
          video.currentTime = start;
          setCurrentTime(start);
          setPlaying(false);
          return;
        }
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, start, end]);

  useEffect(() => {
    return () => {
      videoRef.current?.pause();
    };
  }, []);

  const beginDrag = (mode: "start" | "end" | "move", event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const current = selectionRef.current;
    dragRef.current = {
      mode,
      pointerX: event.clientX,
      initialStart: current.start,
      initialEnd: current.end,
    };
    setDragging(true);
  };

  const seekFromTrack = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const track = trackRef.current;
    if (!track) return;
    const ratio = clamp((event.clientX - track.getBoundingClientRect().left) / Math.max(1, track.getBoundingClientRect().width), 0, 1);
    const next = ratio * duration;
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    setPlaying(false);
    const inside = next >= start && next <= end ? next : start;
    video.currentTime = inside;
    setCurrentTime(inside);
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      video.pause();
      setPlaying(false);
      return;
    }
    if (video.currentTime < start || video.currentTime >= end - 0.03) {
      video.currentTime = start;
      setCurrentTime(start);
    }
    void video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  const selectFull = () => {
    setStart(0);
    setEnd(Math.min(MAX_CLIP_SECONDS, Math.max(MIN_CLIP_SECONDS, duration)));
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
      setCurrentTime(0);
    }
    setPlaying(false);
  };

  const confirm = () => {
    if (saving) return;
    const roundedStart = clamp(Math.round(start), 0, Math.max(0, Math.round(duration) - 1));
    const roundedEnd = clamp(
      Math.max(roundedStart + MIN_CLIP_SECONDS, Math.round(end)),
      roundedStart + MIN_CLIP_SECONDS,
      Math.min(Math.round(duration), roundedStart + MAX_CLIP_SECONDS)
    );
    onConfirm({ startSeconds: roundedStart, endSeconds: roundedEnd });
  };

  const startPercent = clamp((start / Math.max(0.001, duration)) * 100, 0, 100);
  const endPercent = clamp((end / Math.max(0.001, duration)) * 100, 0, 100);
  const playPercent = clamp((currentTime / Math.max(0.001, duration)) * 100, 0, 100);
  const selectedSeconds = Math.max(0, end - start);

  return createPortal(
    <div className="fixed inset-0 z-[140] flex h-[100dvh] flex-col bg-black text-white">
      <header className="flex h-[54px] shrink-0 items-center justify-between px-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="grid h-9 w-9 place-items-center rounded-full text-white/90 active:bg-white/10 disabled:opacity-40"
          aria-label="取消视频编辑"
        >
          <X size={22} strokeWidth={1.7} />
        </button>
        <div className="text-[15px] font-semibold">编辑视频</div>
        <button
          type="button"
          onClick={confirm}
          disabled={saving || selectedSeconds < MIN_CLIP_SECONDS}
          className="h-9 rounded-full px-3 text-[13px] font-semibold text-white disabled:opacity-40"
          style={{ background: "#B83367" }}
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : "完成"}
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <video
          ref={videoRef}
          src={previewUrl}
          poster={poster}
          playsInline
          preload="auto"
          className="h-full w-full object-contain"
          onClick={togglePlay}
        />
        <button
          type="button"
          onClick={togglePlay}
          className="absolute inset-0 grid place-items-center"
          aria-label={playing ? "暂停预览" : "播放预览"}
        >
          {!playing ? (
            <span className="grid h-14 w-14 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm">
              <Play size={26} fill="currentColor" className="ml-0.5" />
            </span>
          ) : null}
        </button>
        <div className="pointer-events-none absolute bottom-4 left-4 rounded-full bg-black/45 px-2.5 py-1 text-[11px] tabular-nums text-white/90">
          {formatDuration(currentTime)} / {formatDuration(duration)}
        </div>
      </div>

      <div className="shrink-0 px-4 pb-[calc(env(safe-area-inset-bottom)+18px)] pt-3">
        <div className="mb-2 flex items-center justify-between text-[11px] text-white/65">
          <span>已选 {formatDuration(selectedSeconds)}</span>
          <button type="button" onClick={selectFull} className="rounded-full bg-white/10 px-2 py-1 text-[10px] text-white/80">
            全选
          </button>
          <span>视频总长 {formatDuration(duration)}</span>
        </div>

        <div
          ref={trackRef}
          className="relative h-[64px] touch-none select-none rounded-[10px]"
          onPointerDown={seekFromTrack}
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[10px] bg-white/10">
            <div className="absolute inset-0 flex">
              {thumbs.length ? (
                thumbs.map((thumb, index) => (
                  <img key={`${thumb.slice(-12)}-${index}`} src={thumb} alt="" className="h-full min-w-0 flex-1 object-cover" draggable={false} />
                ))
              ) : (
                <div className="grid h-full w-full place-items-center bg-gradient-to-r from-[#3A2730] via-[#6B4556] to-[#3A2730] text-white/50">
                  {thumbsLoading ? <Loader2 size={20} className="animate-spin" /> : null}
                </div>
              )}
            </div>
            <div className="absolute inset-y-0 bg-black/55" style={{ left: 0, width: `${startPercent}%` }} />
            <div className="absolute inset-y-0 bg-black/55" style={{ left: `${endPercent}%`, right: 0 }} />
          </div>

          <div
            className="absolute inset-y-0 z-10 cursor-grab active:cursor-grabbing"
            style={{ left: `${startPercent}%`, width: `${Math.max(0, endPercent - startPercent)}%` }}
            onPointerDown={(event) => beginDrag("move", event)}
          >
            <div className="pointer-events-none absolute inset-0 border-y-[3px] border-[#F5C451]" />
            <button
              type="button"
              onPointerDown={(event) => beginDrag("start", event)}
              className="absolute left-0 top-1/2 z-20 grid h-12 w-6 -translate-y-1/2 touch-none place-items-center rounded-[5px] bg-[#F5C451] text-black shadow-lg"
              aria-label="调整视频片段起点"
            >
              <span className="h-5 w-[2px] rounded bg-black/45" />
            </button>
            <button
              type="button"
              onPointerDown={(event) => beginDrag("end", event)}
              className="absolute right-0 top-1/2 z-20 grid h-12 w-6 -translate-y-1/2 touch-none place-items-center rounded-[5px] bg-[#F5C451] text-black shadow-lg"
              aria-label="调整视频片段终点"
            >
              <span className="h-5 w-[2px] rounded bg-black/45" />
            </button>
          </div>

          <div className="pointer-events-none absolute inset-y-0 z-30 w-[2px] bg-white shadow-[0_0_4px_rgba(0,0,0,0.5)]" style={{ left: `${playPercent}%` }} />
        </div>

        <div className="mt-2 flex items-center justify-between text-[10px] tabular-nums text-white/55">
          <span>起点 {formatDuration(start)}</span>
          <span>终点 {formatDuration(end)}</span>
        </div>
        <p className="mt-2 text-center text-[10px] leading-relaxed text-white/40">
          拖动两端选择要保留的片段，最长 5 分钟；发布后只播放这一段。
        </p>
      </div>
    </div>,
    document.body
  );
}
