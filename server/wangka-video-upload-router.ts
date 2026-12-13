import { execFile } from "node:child_process";
import fsSync from "node:fs";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { Router } from "express";
import multer from "multer";
import { sdk } from "./_core/sdk";
import { uploadFileToCOS, uploadFileToCOSFromPath } from "./cos-upload";

const router = Router();
const execFileAsync = promisify(execFile);

// 微信朋友圈当前最长支持 5 分钟视频；超过 5 分钟需要先截取片段。
// 手机 5 分钟原片可能很大，先落盘再压缩，避免 multer 把整段视频读进内存。
// 单文件上限 1GB，Nginx 对上传路由单独放宽到 1050MB。
const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 300;
const UPLOAD_DIR = path.join(os.tmpdir(), "wangka-video-uploads");
fsSync.mkdirSync(UPLOAD_DIR, { recursive: true });

const VIDEO_EXTENSIONS = new Set(["mp4", "m4v", "mov", "qt", "webm", "3gp", "3g2", "avi", "mkv"]);

function videoNameExtension(originalName = "") {
  const suffix = originalName.split(".").pop()?.toLowerCase() || "";
  return VIDEO_EXTENSIONS.has(suffix) ? suffix : "";
}

function isVideoUpload(mimeType = "", originalName = "") {
  if (mimeType.startsWith("video/")) return true;
  const genericMime = !mimeType || mimeType === "application/octet-stream";
  return genericMime && Boolean(videoNameExtension(originalName));
}

// 部分手机浏览器（尤其通过文件选择器上传时）会给出空 MIME 或
// application/octet-stream；此时按原文件名扩展名兜底，避免上传直接失败。
function videoExtension(mimeType = "", originalName = "") {
  if (mimeType.includes("quicktime")) return "mov";
  if (mimeType.includes("webm")) return "webm";
  const fromName = videoNameExtension(originalName);
  if (fromName === "m4v" || fromName === "qt") return "mp4";
  return fromName || "mp4";
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, UPLOAD_DIR),
    filename: (_req, file, callback) => {
      const suffix = Math.random().toString(36).slice(2, 10);
      callback(null, `upload-${Date.now()}-${suffix}.${videoExtension(file.mimetype, file.originalname)}`);
    },
  }),
  limits: { fileSize: MAX_VIDEO_BYTES, files: 1 },
});

type ProcessedVideo = {
  buffer: Buffer;
  contentType: string;
  ext: string;
  durationSeconds: number;
};

async function probeVideoDuration(filePath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=nw=1:nk=1",
      filePath,
    ]);
    return Number(stdout.trim()) || 0;
  } catch {
    return 0;
  }
}

/**
 * 裁剪并压缩视频。所有上传的视频都会走一次 H.264/AAC 转码：
 * - 最长边限制在 1280，横屏约 720p，竖屏约 720p；
 * - 30fps、CRF 28、最高 2.5Mbps，和微信朋友圈的压缩思路一致；
 * - 同时截取用户选中的片段，输出可直接在手机浏览器播放的 MP4。
 */
async function transcodeVideoFile(
  inputPath: string,
  startSeconds: number,
  clipDurationSeconds: number
): Promise<ProcessedVideo> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "wangka-video-"));
  const outputPath = path.join(workDir, "output.mp4");
  try {
    const scaleFilter = [
      "scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:flags=lanczos",
      "scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "fps=30",
      "format=yuv420p",
    ].join(",");
    const args = [
      "-hide_banner",
      "-loglevel", "error",
      "-nostdin",
      "-ss", String(Math.max(0, startSeconds)),
      "-t", String(Math.max(1, clipDurationSeconds)),
      "-i", inputPath,
      "-map", "0:v:0?",
      "-map", "0:a:0?",
      "-vf", scaleFilter,
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "28",
      "-maxrate", "2500k",
      "-bufsize", "5000k",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "96k",
      "-movflags", "+faststart",
      "-y", outputPath,
    ];
    await execFileAsync("ffmpeg", args, { maxBuffer: 20 * 1024 * 1024 });

    const processed = await fs.readFile(outputPath);
    const actualDuration = await probeVideoDuration(outputPath);
    return {
      buffer: processed,
      contentType: "video/mp4",
      ext: "mp4",
      durationSeconds: Math.max(1, Math.min(MAX_VIDEO_SECONDS, Math.round(actualDuration || clipDurationSeconds))),
    };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

export async function trimVideoBuffer(
  buffer: Buffer,
  inputExt: string,
  startSeconds: number,
  clipDurationSeconds: number
): Promise<ProcessedVideo> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "wangka-video-buffer-"));
  const inputPath = path.join(workDir, `input.${inputExt}`);
  try {
    await fs.writeFile(inputPath, buffer);
    return await transcodeVideoFile(inputPath, startSeconds, clipDurationSeconds);
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

async function authenticateUpload(req: any, res: any, next: any) {
  try {
    const user = await sdk.authenticateRequest(req);
    if (!user?.id) return res.status(401).json({ error: "请先登录" });
    req.wangkaUploadUser = user;
    next();
  } catch {
    return res.status(401).json({ error: "请先登录" });
  }
}

router.post("/api/wangka/upload-video", authenticateUpload, upload.single("video"), async (req: any, res: any) => {
  const inputPath = req.file?.path as string | undefined;
  try {
    const user = req.wangkaUploadUser;
    const file = req.file;
    if (!file?.path) return res.status(400).json({ error: "未收到视频文件" });
    const mimeType = String(file.mimetype || "");
    if (!isVideoUpload(mimeType, file.originalname)) {
      return res.status(400).json({ error: "请选择视频文件" });
    }

    const originalDuration = Number(req.body?.durationSeconds || 0);
    if (!Number.isFinite(originalDuration) || originalDuration <= 0) {
      return res.status(400).json({ error: "无法读取视频时长，请换一个视频" });
    }

    const requestedStart = Math.max(0, Number(req.body?.startSeconds || 0));
    const requestedClip = Number(req.body?.clipDurationSeconds || 0);
    const startSeconds = Math.min(requestedStart, Math.max(0, originalDuration - 1));
    const exceedsLimit = originalDuration > MAX_VIDEO_SECONDS + 0.5;

    if (exceedsLimit && (!Number.isFinite(requestedClip) || requestedClip <= 0)) {
      return res.status(400).json({ error: "视频超过 5 分钟，请选择要发布的片段" });
    }

    const clipDurationSeconds = Math.max(
      1,
      Math.min(
        MAX_VIDEO_SECONDS,
        Number.isFinite(requestedClip) && requestedClip > 0 ? requestedClip : originalDuration,
        Math.max(1, originalDuration - startSeconds)
      )
    );
    const trimmed = startSeconds > 0.5 || clipDurationSeconds < originalDuration - 0.5;

    const ext = videoExtension(mimeType, file.originalname);
    let uploadBuffer: Buffer | null = null;
    let uploadPath = "";
    let uploadMimeType = mimeType.startsWith("video/") ? mimeType : "video/mp4";
    let uploadExt = ext;
    let resultDuration = clipDurationSeconds;
    let resultStart = 0;
    let compressed = false;

    try {
      // 短视频也统一压缩，避免把手机原片直接塞进相册。
      const result = await transcodeVideoFile(file.path, startSeconds, clipDurationSeconds);
      uploadBuffer = result.buffer;
      uploadMimeType = result.contentType;
      uploadExt = result.ext;
      resultDuration = result.durationSeconds;
      resultStart = 0;
      compressed = true;
    } catch (error) {
      // ffmpeg 不可用时退回“上传原片 + 只播放选中片段”，不阻断用户发布。
      console.error("[WangkaVideo] 裁剪压缩失败，回退为片段播放:", error);
      uploadPath = file.path;
      resultDuration = Math.round(clipDurationSeconds);
      resultStart = Math.round(startSeconds);
    }

    const filename = `video-${user.id}-${Date.now()}.${uploadExt}`;
    const url = uploadBuffer
      ? await uploadFileToCOS(uploadBuffer, "wangka-pet-moments", filename, uploadMimeType)
      : await uploadFileToCOSFromPath(uploadPath, "wangka-pet-moments", filename, uploadMimeType);
    return res.json({
      url,
      durationSeconds: Math.round(resultDuration),
      startSeconds: resultStart,
      trimmed,
      compressed,
    });
  } catch (error: any) {
    console.error("[WangkaVideo] 上传失败:", error);
    return res.status(500).json({ error: error?.message || "视频上传失败" });
  } finally {
    if (inputPath) {
      await fs.rm(inputPath, { force: true }).catch(() => {});
    }
  }
});

router.use((error: any, req: any, res: any, next: any) => {
  if (!error) return next();
  if (req.file?.path) {
    void fs.rm(req.file.path, { force: true }).catch(() => {});
  }
  if (error?.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "视频不能超过 1GB" });
  }
  console.error("[WangkaVideo] 路由错误:", error);
  return res.status(500).json({ error: error?.message || "视频上传失败" });
});

export default router;
