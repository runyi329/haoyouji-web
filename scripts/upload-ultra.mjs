/**
 * 压缩超声炮 / 超声刀项目图片（WebP，宽 1080）并上传腾讯云 COS
 * 用法：node scripts/upload-ultra.mjs
 */
import { createRequire } from 'module';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const SRC_DIR = process.env.ULTRA_SRC || '/home/ubuntu/work/ultra-img';
const OUT_DIR = path.join(SRC_DIR, 'webp');
const PREFIX = 'assets/beauty/ultra';
const COS_SECRET_ID = process.env.COS_SECRET_ID;
const COS_SECRET_KEY = process.env.COS_SECRET_KEY;
const BUCKET = process.env.COS_BUCKET || 'haoyouji-images-1396946788';
const REGION = process.env.COS_REGION || 'ap-shanghai';

if (!COS_SECRET_ID || !COS_SECRET_KEY) {
  console.error('未找到 COS 密钥');
  process.exit(1);
}

const FILES = [
  'cannon-card-v.png',
  'cannon-hero-pro.png',
  'cannon-system-pro.png',
  'cannon-screen-pro.png',
  'cannon-tips-set.png',
  'cannon-ba-before.png',
  'cannon-ba-after.png',
  'knife-card-v.png',
  'knife-hero-pro.png',
  'knife-system-pro.png',
  'knife-ba-before.png',
  'knife-ba-after.png',
];

const COS = require('cos-nodejs-sdk-v5');
const sharp = require('sharp');
const cos = new COS({ SecretId: COS_SECRET_ID, SecretKey: COS_SECRET_KEY });

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

const urls = {};
for (const f of FILES) {
  const src = path.join(SRC_DIR, f);
  if (!existsSync(src)) {
    console.error(`缺少文件 ${f}`);
    process.exit(1);
  }
  const base = path.parse(f).name;
  const outPath = path.join(OUT_DIR, `${base}.webp`);
  await sharp(src).resize({ width: 1080, withoutEnlargement: true }).webp({ quality: 80 }).toFile(outPath);
  const buf = readFileSync(outPath);
  const key = `${PREFIX}/${base}.webp`;
  const res = await cos.putObject({ Bucket: BUCKET, Region: REGION, Key: key, Body: buf, ContentType: 'image/webp' });
  const url = `https://${BUCKET}.cos.${REGION}.myqcloud.com/${key}`;
  urls[base] = url;
  console.log(`${base}.webp  ${(buf.length / 1024).toFixed(0)}KB  ${res.statusCode}  ${url}`);
}
writeFileSync(path.join(SRC_DIR, 'urls.json'), JSON.stringify(urls, null, 2));
console.log('完成，URL 已写入 urls.json');
