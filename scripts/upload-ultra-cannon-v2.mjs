/**
 * 超声炮（半岛大超炮 MicroUltra）真实素材：压缩 WebP -> 上传腾讯云 COS
 * 素材来源：半岛医疗官网产品图（官网海报整机、五大治疗头）+ 门店实物屏幕照片
 * 用法：node scripts/upload-ultra-cannon-v2.mjs
 */
import { createRequire } from 'module';
import path from 'path';
import dotenv from 'dotenv';

const ROOT = '/home/ubuntu/work/haoyouji-src';
const require = createRequire(path.join(ROOT, 'package.json'));
dotenv.config({ path: path.join(ROOT, '.env'), quiet: true });

const BUCKET = process.env.COS_BUCKET || 'haoyouji-images-1396946788';
const REGION = process.env.COS_REGION || 'ap-shanghai';
const COS = require('cos-nodejs-sdk-v5');
const sharp = require('sharp');
const cos = new COS({ SecretId: process.env.COS_SECRET_ID, SecretKey: process.env.COS_SECRET_KEY });

const SRC = '/home/ubuntu/work/venue109/ultra_check/out';
const JOBS = [
  { file: 'cannon-hero-v5.jpg', key: 'assets/beauty/ultra/cannon-hero-v5.webp', resize: { width: 1080 } },
  { file: 'cannon-system-v4.png', key: 'assets/beauty/ultra/cannon-system-v4.webp', resize: { width: 720 } },
  { file: 'cannon-card-sq-v5.jpg', key: 'assets/beauty/ultra/cannon-card-sq-v5.webp', resize: { width: 900, height: 900 } },
];

const upload = (key, body) => new Promise((resolve, reject) => {
  cos.putObject({ Bucket: BUCKET, Region: REGION, Key: key, Body: body,
    ContentType: 'image/webp', CacheControl: 'public, max-age=31536000' },
  (err, data) => (err ? reject(err) : resolve(data)));
});

for (const job of JOBS) {
  const srcPath = path.join(SRC, job.file);
  const out = await sharp(srcPath).resize(job.resize).webp({ quality: job.file.includes('system') ? 68 : 80, smartSubsample: true }).toBuffer();
  await upload(job.key, out);
  const meta = await sharp(out).metadata();
  console.log(`${job.key}\t${meta.width}x${meta.height}\t${(out.length / 1024).toFixed(0)}KB`);
}
