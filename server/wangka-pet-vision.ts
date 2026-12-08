import { createHash } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";

/**
 * 旺咔宠物照片识别。
 *
 * 使用本地 DINOv2 图像特征（Transformers.js + ONNX，约 24MB），
 * 把每条时光照片和用户宠物档案里的照片做相似度比较。
 * 不把用户照片发送到第三方，也不依赖外部 API Key。
 *
 * 识别只是“自动打标”，结果不确定时留空，让用户手动选择；
 * 不会因为识别失败而阻止发布。
 */

export type PetVisionPet = {
  id: number;
  name: string;
  species?: string;
  avatarUrl?: string | null;
  photos?: string[];
};

export type PetPhotoTag = {
  petIds: number[];
  scores: Record<string, number>;
  confidence: number;
  auto: boolean;
};

const MODEL_ID = process.env.WANGKA_VISION_MODEL || "onnx-community/dinov2-small";
const REMOTE_HOST = process.env.WANGKA_VISION_REMOTE_HOST || "https://hf-mirror.com";
const CACHE_DIR =
  process.env.WANGKA_VISION_CACHE_DIR || path.join(homedir(), ".cache", "wangka-pet-vision");
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_PETS = 8;
const MAX_REFS_PER_PET = 4;
const MIN_SCORE = Number(process.env.WANGKA_VISION_MIN_SCORE || 0.62);
const MIN_MARGIN = Number(process.env.WANGKA_VISION_MIN_MARGIN || 0.06);
const EMBEDDING_TTL_MS = 30 * 60 * 1000;

type CachedVector = { vector: Float32Array; expiresAt: number };

let extractorPromise: Promise<any> | null = null;
const vectorCache = new Map<string, CachedVector>();

function imageHostAllowed(hostname: string) {
  const host = hostname.toLowerCase();
  if (host === "haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com") return true;
  if (host === "www.jiangyuchen.cn" || host === "jiangyuchen.cn") return true;
  // 腾讯云 COS / CDN 的常见公开域名；只允许 HTTPS，且仍然只从这些域名下载。
  return host.endsWith(".myqcloud.com") || host.endsWith(".file.myqcloud.com");
}

function isSafeImageUrl(raw: string) {
  if (!raw || raw.length > 2048 || /\s|[\u0000-\u001f\u007f\\]/.test(raw)) return false;
  try {
    const url = new URL(raw);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      imageHostAllowed(url.hostname)
    );
  } catch {
    return false;
  }
}

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.remoteHost = REMOTE_HOST;
      env.cacheDir = CACHE_DIR;
      env.allowLocalModels = true;
      return pipeline("image-feature-extraction", MODEL_ID, { dtype: "q8" });
    })().catch((error) => {
      extractorPromise = null;
      throw error;
    });
  }
  return extractorPromise;
}

async function downloadImage(url: string) {
  if (!isSafeImageUrl(url)) throw new Error("不支持的图片地址");
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { accept: "image/*" },
  });
  if (!response.ok) throw new Error(`图片读取失败（HTTP ${response.status}）`);
  const type = (response.headers.get("content-type") || "").toLowerCase();
  if (!type.startsWith("image/")) throw new Error("图片格式不支持");
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_IMAGE_BYTES) throw new Error("图片过大");
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_IMAGE_BYTES) throw new Error("图片过大");
  return { buffer, type };
}

function normalize(vector: ArrayLike<number>) {
  let sum = 0;
  for (let i = 0; i < vector.length; i += 1) sum += Number(vector[i]) * Number(vector[i]);
  const length = Math.sqrt(sum) || 1;
  const out = new Float32Array(vector.length);
  for (let i = 0; i < vector.length; i += 1) out[i] = Number(vector[i]) / length;
  return out;
}

async function embedImage(url: string): Promise<Float32Array> {
  const cached = vectorCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.vector;

  const extractor = await getExtractor();
  const { RawImage } = await import("@huggingface/transformers");
  const { buffer, type } = await downloadImage(url);
  const image = await RawImage.fromBlob(new Blob([buffer], { type }));
  const output = await extractor(image);
  const data = output?.data as ArrayLike<number>;
  const dims = output?.dims as number[] | undefined;
  if (!data?.length) throw new Error("图片特征为空");
  const dim = dims?.length ? dims[dims.length - 1] : data.length;
  // DINOv2 输出 [1, tokens, dim]；取第一个 CLS token。若模型已池化则直接使用。
  const vector = normalize(Array.from({ length: dim }, (_, index) => data[index]));
  vectorCache.set(url, { vector, expiresAt: Date.now() + EMBEDDING_TTL_MS });
  if (vectorCache.size > 300) {
    const now = Date.now();
    for (const [key, value] of vectorCache) {
      if (value.expiresAt <= now) vectorCache.delete(key);
      if (vectorCache.size <= 240) break;
    }
  }
  return vector;
}

function cosine(a: Float32Array, b: Float32Array) {
  let sum = 0;
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i += 1) sum += a[i] * b[i];
  return sum;
}

function uniquePhotos(pet: PetVisionPet) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const photo of [pet.avatarUrl || "", ...(pet.photos || [])]) {
    if (!photo || seen.has(photo) || !isSafeImageUrl(photo)) continue;
    seen.add(photo);
    result.push(photo);
    if (result.length >= MAX_REFS_PER_PET) break;
  }
  return result;
}

async function petReferenceVectors(pets: PetVisionPet[]) {
  const result: { pet: PetVisionPet; vectors: Float32Array[] }[] = [];
  for (const pet of pets.slice(0, MAX_PETS)) {
    const vectors: Float32Array[] = [];
    for (const photo of uniquePhotos(pet)) {
      try {
        vectors.push(await embedImage(photo));
      } catch {
        // 单张档案照片读取失败不影响其它宠物；识别结果会留空或降级。
      }
    }
    if (vectors.length) result.push({ pet, vectors });
  }
  return result;
}

/**
 * 返回与 photos 一一对应的宠物标记。
 * 没有把握时 petIds 为空；用户可以在前端手动选择。
 */
export async function recognizePetPhotos(
  photos: string[],
  pets: PetVisionPet[]
): Promise<PetPhotoTag[]> {
  const usablePhotos = photos.filter((photo) => isSafeImageUrl(photo)).slice(0, 9);
  if (!usablePhotos.length || !pets.length) {
    return photos.map(() => ({ petIds: [], scores: {}, confidence: 0, auto: true }));
  }

  const references = await petReferenceVectors(pets);
  const tags: PetPhotoTag[] = [];
  for (const photo of photos) {
    if (!isSafeImageUrl(photo)) {
      tags.push({ petIds: [], scores: {}, confidence: 0, auto: true });
      continue;
    }
    try {
      const query = await embedImage(photo);
      const ranked = references
        .map(({ pet, vectors }) => ({
          petId: pet.id,
          score: vectors.reduce((best, vector) => Math.max(best, cosine(query, vector)), 0),
        }))
        .sort((a, b) => b.score - a.score);
      const scores: Record<string, number> = {};
      for (const item of ranked) scores[String(item.petId)] = Number(item.score.toFixed(4));
      const top = ranked[0];
      const second = ranked[1];
      const confident =
        !!top &&
        top.score >= MIN_SCORE &&
        (!second || top.score - second.score >= MIN_MARGIN);
      tags.push({
        petIds: confident ? [top.petId] : [],
        scores,
        confidence: top ? Number(top.score.toFixed(4)) : 0,
        auto: true,
      });
    } catch {
      tags.push({ petIds: [], scores: {}, confidence: 0, auto: true });
    }
  }
  return tags;
}

export function mergePetIds(tags: PetPhotoTag[]) {
  const ids: number[] = [];
  for (const tag of tags) {
    for (const id of tag.petIds) if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function hashImageUrl(url: string) {
  return createHash("sha1").update(url).digest("hex").slice(0, 16);
}
