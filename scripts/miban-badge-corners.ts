/**
 * 生成 shared/miban-activity-badge-corners.ts。
 *
 * 做法：把每张商品图缩到 160px，分别统计四个角 30% 区域的透明度、边缘密度、
 * 亮度标准差，按“越空分数越低”排序。分数相同时优先右上角，保持视觉习惯。
 *
 * 运行：pnpm exec tsx scripts/miban-badge-corners.ts
 * 需要联网下载图片；图片更新后重跑即可。
 */
import fs from "node:fs";
import https from "node:https";
import sharp from "sharp";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { midaniangSelectionAssets } from "../shared/midaniang-selection-assets";
import { mibanOfficialProducts } from "../shared/miban-official-selection";
import { mibanOfficialCardVisuals } from "../shared/miban-official-card-visuals";
import { WANGKA_ASSETS } from "../shared/wangka-selection-assets";
import { mibanImageAssets } from "../shared/miban-image-assets";

type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
const CORNERS: Corner[] = ["top-right", "top-left", "bottom-right", "bottom-left"];
const candidates = new Map<string, string[]>();

function add(url: string | undefined, source: string) {
  if (!url || !(/^https?:\/\//.test(url) || url.startsWith("/"))) return;
  const list = candidates.get(url) ?? [];
  if (!list.includes(source)) list.push(source);
  candidates.set(url, list);
}

for (const product of mibanLimitedProducts) {
  add(product.card.image, `${product.key}.card`);
  add(product.detail.productImage, `${product.key}.product`);
  for (const url of product.detail.heroImages ?? []) add(url, `${product.key}.hero`);
  for (const sku of product.skus) {
    add(sku.image, `${product.key}.${sku.id}.image`);
    for (const url of sku.heroImages ?? []) add(url, `${product.key}.${sku.id}.hero`);
  }
}
for (const [key, url] of Object.entries(midaniangSelectionAssets.grid)) {
  add(url, `midaniang.${key}`);
}
for (const product of mibanOfficialProducts) {
  add(product.heroImageUrl, `${product.key}.hero`);
  add(product.cardImageUrl, `${product.key}.card`);
  for (const image of product.gallery ?? []) {
    if (image.kind === "packaging") add(image.url, `${product.key}.gallery`);
  }
}
for (const [key, visual] of Object.entries(mibanOfficialCardVisuals)) {
  add(visual.image, `${key}.list-visual`);
}
add(WANGKA_ASSETS.card, "wangka.card");
add(WANGKA_ASSETS.official, "wangka.official");
add(
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guangfeng-majiayou/v1/majiayou-hero.webp",
  "fruit.majiayou",
);
add(
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-pear/pear_main.webp",
  "fruit.pear",
);
add(
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-pear/hero_fresh.webp",
  "tiangui.hero",
);
add(
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-pear/hero_juicy.webp",
  "tiangui.juicy",
);
add(
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-pear/hero_giftbox_scene.webp",
  "tiangui.giftbox",
);
add(
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guizhou/feitian/v1/feitian-hero-purchase-v3-65a7c3dfe3fe.jpg",
  "moutai.hero",
);

// 康宝莱等商品由后台维护，静态目录里没有；从生产公开目录补齐，保证新上架商品也能按图选角。
async function addCatalogImages() {
  const input = encodeURIComponent(JSON.stringify({ 0: { json: { storefront: "miban-limited" } } }));
  try {
    const buffer = await download(
      `https://124.223.54.69/api/trpc/productBasics.catalog?batch=1&input=${input}`,
    );
    const payload = JSON.parse(buffer.toString("utf8"));
    const products = payload?.[0]?.result?.data?.json?.products;
    if (!Array.isArray(products)) throw new Error("目录响应缺少 products");
    for (const product of products) {
      add(product.card?.image, `${product.key}.card`);
      add(product.detail?.productImage, `${product.key}.product`);
      for (const url of product.detail?.heroImages ?? []) add(url, `${product.key}.hero`);
      for (const url of product.detail?.detailImages ?? []) add(url, `${product.key}.detail`);
      for (const sku of product.skus ?? []) {
        add(sku.image, `${product.key}.${sku.id}.image`);
        for (const url of sku.heroImages ?? []) add(url, `${product.key}.${sku.id}.hero`);
      }
    }
    console.log(`生产目录补充 ${products.length} 个商品`);
  } catch (error) {
    console.warn(`生产目录读取失败，仅分析静态商品：${(error as Error).message}`);
  }
}

function download(url: string): Promise<Buffer> {
  if (url.startsWith("/")) return fs.promises.readFile(`client/public${url}`);
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { "User-Agent": "Mozilla/5.0" }, rejectUnauthorized: false }, response => {
        if (response.statusCode !== 200) {
          reject(new Error(`HTTP ${response.statusCode}`));
          return;
        }
        const chunks: Buffer[] = [];
        response.on("data", chunk => chunks.push(chunk));
        response.on("end", () => resolve(Buffer.concat(chunks)));
      })
      .on("error", reject);
  });
}

function regionStats(data: Buffer, width: number, x0: number, y0: number, size: number) {
  let alphaSum = 0;
  let edgeSum = 0;
  let luminanceSum = 0;
  let luminanceSquareSum = 0;
  let pixels = 0;
  for (let y = y0; y < y0 + size; y++) {
    for (let x = x0; x < x0 + size; x++) {
      const index = (y * width + x) * 4;
      const alpha = data[index + 3] / 255;
      const luminance = 0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2];
      alphaSum += alpha;
      luminanceSum += luminance;
      luminanceSquareSum += luminance * luminance;
      if (x + 1 < x0 + size && y + 1 < y0 + size) {
        const right = (y * width + x + 1) * 4;
        const down = ((y + 1) * width + x) * 4;
        const dx = Math.abs(
          luminance - (0.299 * data[right] + 0.587 * data[right + 1] + 0.114 * data[right + 2]),
        );
        const dy = Math.abs(
          luminance - (0.299 * data[down] + 0.587 * data[down + 1] + 0.114 * data[down + 2]),
        );
        edgeSum += (dx + dy) / 2;
      }
      pixels++;
    }
  }
  const alpha = alphaSum / pixels;
  const edge = edgeSum / pixels / 255;
  const mean = luminanceSum / pixels;
  const standardDeviation = Math.sqrt(Math.max(0, luminanceSquareSum / pixels - mean * mean)) / 255;
  return { score: alpha * 4 + edge * 1.5 + standardDeviation * 0.5 };
}

async function analyze(url: string): Promise<Corner[]> {
  const buffer = await download(url);
  const { data, info } = await sharp(buffer)
    .resize(160, 160, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const size = Math.round(Math.min(info.width, info.height) * 0.3);
  const scores: Record<Corner, number> = {
    "top-left": regionStats(data, info.width, 0, 0, size).score,
    "top-right": regionStats(data, info.width, info.width - size, 0, size).score,
    "bottom-left": regionStats(data, info.width, 0, info.height - size, size).score,
    "bottom-right": regionStats(data, info.width, info.width - size, info.height - size, size).score,
  };
  return [...CORNERS].sort((a, b) => scores[a] - scores[b]);
}

(async () => {
  await addCatalogImages();
  const entries = [...candidates.entries()];
  const results = new Map<string, Corner[]>();
  let cursor = 0;
  console.log(`分析 ${entries.length} 张图片…`);
  async function worker() {
    while (cursor < entries.length) {
      const [url, sources] = entries[cursor++];
      try {
        const order = await analyze(url);
        results.set(url, order);
        console.log(`${results.size}/${entries.length} ${order[0]} ${sources[0]}`);
      } catch (error) {
        console.error(`跳过 ${url}: ${(error as Error).message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));

  // 页面实际使用 thumbnail/card/hero 等压缩变体，把原图的角序同步到所有变体，
  // 避免运行时因 URL 不同退回默认右上角。
  for (const [original, order] of [...results]) {
    const asset = mibanImageAssets[original];
    if (!asset) continue;
    for (const variant of Object.values(asset.variants)) {
      if (!variant) continue;
      results.set(variant.src, order);
      for (const part of variant.parts ?? []) results.set(part.src, order);
    }
  }

  const sorted = Object.fromEntries([...results.entries()].sort(([a], [b]) => a.localeCompare(b)));
  const header = `/** Generated by scripts/miban-badge-corners.ts. Per-image corner order by alpha/edge emptiness; top-right wins ties. */\nexport type MibanActivityBadgeCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";\n\nexport const mibanActivityBadgeCornerOrder: Record<string, MibanActivityBadgeCorner[]> = ${JSON.stringify(sorted, null, 2)};\n`;
  fs.writeFileSync("shared/miban-activity-badge-corners.ts", header);
  const distribution: Record<string, number> = {};
  for (const order of results.values()) distribution[order[0]] = (distribution[order[0]] ?? 0) + 1;
  console.log(`完成：${results.size} 张`, distribution);
})();
