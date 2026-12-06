import { Router } from "express";
import multer from "multer";
import { sdk } from "./_core/sdk";
import { uploadFileToCOS } from "./cos-upload";

const router = Router();

// 朋友圈当前最长支持 5 分钟视频；单文件上限 200MB，避免一次性占用过多内存。
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 300;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VIDEO_BYTES, files: 1 },
});

router.post("/api/wangka/upload-video", upload.single("video"), async (req: any, res: any) => {
  try {
    let user: any = null;
    try {
      user = await sdk.authenticateRequest(req);
    } catch {
      user = null;
    }
    if (!user?.id) return res.status(401).json({ error: "请先登录" });

    const file = req.file;
    if (!file?.buffer?.length) return res.status(400).json({ error: "未收到视频文件" });
    const mimeType = String(file.mimetype || "");
    if (!mimeType.startsWith("video/")) return res.status(400).json({ error: "请选择视频文件" });

    const duration = Number(req.body?.durationSeconds || 0);
    if (!Number.isFinite(duration) || duration <= 0) {
      return res.status(400).json({ error: "无法读取视频时长，请换一个视频" });
    }
    if (duration > MAX_VIDEO_SECONDS + 0.5) {
      return res.status(400).json({ error: "视频最长 5 分钟" });
    }

    const ext = mimeType.includes("quicktime") ? "mov" : mimeType.includes("webm") ? "webm" : "mp4";
    const filename = `video-${user.id}-${Date.now()}.${ext}`;
    const url = await uploadFileToCOS(file.buffer, "wangka-pet-moments", filename, mimeType);
    return res.json({ url, durationSeconds: Math.round(duration) });
  } catch (error: any) {
    console.error("[WangkaVideo] 上传失败:", error);
    return res.status(500).json({ error: error?.message || "视频上传失败" });
  }
});

router.use((error: any, _req: any, res: any, next: any) => {
  if (!error) return next();
  if (error?.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "视频不能超过 200MB" });
  }
  console.error("[WangkaVideo] 路由错误:", error);
  return res.status(500).json({ error: error?.message || "视频上传失败" });
});

export default router;
