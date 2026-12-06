import { Router } from "express";
import multer from "multer";
import convertHeic from "heic-convert";
import { sdk } from "./_core/sdk";
import { getSignedWangkaPhotoUrl, uploadImageToCOS } from "./cos-upload";

const router = Router();

// 相册原图兜底上传：iPhone HEIC 或浏览器压缩失败时，先把原文件交给服务端转码。
// 单文件上限 30MB，避免手机原图或异常请求占用过多内存。
const MAX_PHOTO_BYTES = 30 * 1024 * 1024;
const COS_PUBLIC_ORIGIN = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com";
const COS_BACKUP_ORIGIN = "https://haoyouji-images-1396946788.cos.ap-shanghai.tencentcos.cn";
const DOWNLOADABLE_PREFIXES = ["/wangka-pets/", "/wangka-pet-moments/"];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
});

function isAcceptedImage(file: any) {
  const mimeType = String(file?.mimetype || "").toLowerCase();
  if (mimeType.startsWith("image/")) return true;
  // iOS 通过部分文件选择器传 HEIC 时可能只给 application/octet-stream。
  const name = String(file?.originalname || "").toLowerCase();
  return mimeType === "application/octet-stream" && /\.(heic|heif|jpe?g|png|webp)$/.test(name);
}

function isHeicImage(file: any) {
  const mimeType = String(file?.mimetype || "").toLowerCase();
  const name = String(file?.originalname || "").toLowerCase();
  if (mimeType === "image/heic" || mimeType === "image/heif") return true;
  if (/\.(heic|heif)$/.test(name)) return true;
  // 有些 iOS 文件选择器把 MIME 报成 application/octet-stream，再按文件头识别。
  const header = String(file?.buffer?.subarray?.(0, 32).toString("latin1") || "");
  return /ftyp(heic|heix|hevc|hevx|heim|heis)/.test(header);
}

// 相册照片保存在公开 COS，但 COS 没有开放浏览器跨域读取。普通下载走 COS
// 短时签名附件地址；分享预取带 proxy=1，由同源服务端代取后交给 Web Share。
router.get("/api/wangka/photo-download", async (req: any, res: any) => {
  try {
    let user: any = null;
    try {
      user = await sdk.authenticateRequest(req);
    } catch {
      user = null;
    }
    if (!user?.id) return res.status(401).json({ error: "请先登录" });

    let target: URL;
    try {
      target = new URL(String(req.query.url || ""));
    } catch {
      return res.status(400).json({ error: "照片地址无效" });
    }
    if (
      target.origin !== COS_PUBLIC_ORIGIN ||
      !DOWNLOADABLE_PREFIXES.some((prefix) => target.pathname.startsWith(prefix)) ||
      target.search
    ) {
      return res.status(400).json({ error: "照片地址无效" });
    }

    const isProxy = req.query.proxy === "1";
    if (!isProxy) {
      // 普通下载：直接签发 COS 附件地址，浏览器从 CDN 下载，速度快且不占应用带宽。
      const extension = (target.pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1] || "jpg").toLowerCase();
      const signedUrl = await getSignedWangkaPhotoUrl(target.toString(), `wangka-photo-${Date.now()}.${extension}`);
      res.setHeader("Cache-Control", "private, no-store");
      return res.redirect(302, signedUrl);
    }

    // myqcloud.com 的部分边缘节点在沙箱出口偶发 TLS 连接超时。改用同一存储桶的
    // tencentcos.cn 备用域名，并在两个域名之间轻量重试，避免点下载时直接失败。
    let upstream: Response | null = null;
    let lastError: any = null;
    for (const origin of [COS_BACKUP_ORIGIN, COS_PUBLIC_ORIGIN]) {
      try {
        const response = await fetch(new URL(target.pathname, origin), {
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        if (response.ok) {
          upstream = response;
          break;
        }
        lastError = new Error(`COS ${response.status}`);
      } catch (error) {
        lastError = error;
      }
    }
    if (!upstream) throw lastError || new Error("照片读取超时");
    if (!upstream.ok) return res.status(502).json({ error: "照片读取失败，请稍后重试" });

    const contentType = String(upstream.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) return res.status(415).json({ error: "文件类型不正确" });
    const declaredLength = Number(upstream.headers.get("content-length") || 0);
    if (declaredLength > MAX_PHOTO_BYTES) return res.status(413).json({ error: "照片文件过大" });

    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (!buffer.length) return res.status(502).json({ error: "照片内容为空" });
    if (buffer.length > MAX_PHOTO_BYTES) return res.status(413).json({ error: "照片文件过大" });

    const extensionMap: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/heic": "heic",
      "image/heif": "heif",
    };
    const extension = extensionMap[contentType] || "jpg";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader("Content-Disposition", `attachment; filename="wangka-photo-${Date.now()}.${extension}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(buffer);
  } catch (error: any) {
    console.error("[WangkaPhoto] 下载失败:", error);
    return res.status(500).json({ error: "照片下载失败，请稍后重试" });
  }
});

router.post("/api/wangka/upload-photo", upload.single("photo"), async (req: any, res: any) => {
  try {
    let user: any = null;
    try {
      user = await sdk.authenticateRequest(req);
    } catch {
      user = null;
    }
    if (!user?.id) return res.status(401).json({ error: "请先登录" });

    const file = req.file;
    if (!file?.buffer?.length) return res.status(400).json({ error: "未收到照片文件" });
    if (!isAcceptedImage(file)) return res.status(400).json({ error: "请选择照片文件" });

    let photoBuffer = file.buffer;
    if (isHeicImage(file)) {
      try {
        const jpeg = await convertHeic({ buffer: photoBuffer, format: "JPEG", quality: 0.9 });
        photoBuffer = Buffer.from(jpeg as ArrayBuffer);
        console.log(`[WangkaPhoto] HEIC 转 JPEG: ${Math.round(file.buffer.length / 1024)}KB → ${Math.round(photoBuffer.length / 1024)}KB`);
      } catch (error: any) {
        console.error("[WangkaPhoto] HEIC 转码失败:", error);
        return res.status(400).json({ error: "这张 iPhone 原图暂时无法读取，请在相册设置里选择「兼容性最佳」后重试，或换一张照片" });
      }
    }

    const purpose = String(req.body?.purpose || "moment");
    const folder = purpose === "profile" ? "wangka-pets" : "wangka-pet-moments";
    const url = await uploadImageToCOS(photoBuffer, folder);
    return res.json({ url });
  } catch (error: any) {
    console.error("[WangkaPhoto] 上传失败:", error);
    return res.status(500).json({ error: error?.message || "照片上传失败" });
  }
});

router.use((error: any, _req: any, res: any, next: any) => {
  if (!error) return next();
  if (error?.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "照片不能超过 30MB" });
  }
  console.error("[WangkaPhoto] 路由错误:", error);
  return res.status(500).json({ error: error?.message || "照片上传失败" });
});

export default router;
