/**
 * 压缩热玛吉项目图片（WebP，宽 1080）并上传腾讯云 COS
 * 用法：node scripts/upload-thermage.mjs
 */
import { createRequire } from 'module';
import { readFileSync, existsSync, readdirSync, mkdirSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const SRC_DIR = process.env.THERMAGE_SRC || '/home/ubuntu/work/thermage-img';
const OUT_DIR = path.join(SRC_DIR, 'webp');
const PREFIX = 'assets/beauty/thermage';
const COS_SECRET_ID = process.env.COS_SECRET_ID;
const COS_SECRET_KEY = process.env.COS_SECRET_KEY;
const BUCKET = process.env.COS_BUCKET || 'haoyouji-images-1396946788';
const REGION = process.env.COS_REGION || 'ap-shanghai';

if (!COS_SECRET_ID || !COS_SECRET_KEY) {
  console.error('未找到 COS 密钥');
  process.exit(1);
}

const COS = require('cos-nodejs-sdk-v5');
const sharp = require('sharp');
const cos = new COS({ SecretId: COS_SECRET_ID, SecretKey: COS_SECRET_KEY });

const files = readdirSync(SRC_DIR).filter(f => /\.(jpe?g|png)$/i.test(f));
if (!files.length) {
  console.error('没有找到待处理图片');
  process.exit(1);
}
if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

const urls = {};
for (const f of files) {
  const base = path.parse(f).name;
  const outPath = path.join(OUT_DIR, `${base}.webp`);
  await sharp(path.join(SRC_DIR, f))
    .resize({ width: 1080, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(outPath);
  const buf = readFileSync(outPath);
  const key = `${PREFIX}/${base}.webp`;
  const res = await cos.putObject({
    Bucket: BUCKET,
    Region: REGION,
    Key: key,
    Body: buf,
    ContentType: 'image/webp',
  });
  const url = `https://${BUCKET}.cos.${REGION}.myqcloud.com/${key}`;
  urls[base] = url;
  console.log(`${base}.webp  ${(buf.length / 1024).toFixed(0)}KB  ${res.statusCode}  ${url}`);
}
writeFileSync(path.join(SRC_DIR, 'urls.json'), JSON.stringify(urls, null, 2));
console.log('完成，URL 已写入 urls.json');
