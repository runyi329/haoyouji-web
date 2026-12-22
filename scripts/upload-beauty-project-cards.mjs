/**
 * 首页/商城 医美项目卡图片：裁剪内嵌边框 -> 压缩 WebP -> 上传腾讯云 COS
 * 用法：node scripts/upload-beauty-project-cards.mjs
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

const SRC = '/home/ubuntu/work/venue109/shots/featured_check/gen';
const JOBS = [
  // 热玛吉：9:16 竖图，缩放到宽 720
  { file: 'thermage-card-916.png', key: 'assets/beauty/thermage/probe-card-v3.webp', resize: { width: 720 } },
  // 超声炮：去掉四周灰白边框，裁出内嵌正方形
  { file: 'cannon-card-11.png', key: 'assets/beauty/ultra/cannon-card-sq.webp', extract: { left: 220, top: 204, width: 1612, height: 1616 }, resize: { width: 900, height: 900 } },
  // 超声刀：去掉四周白边，裁出内嵌正方形
  { file: 'knife-card-11.png', key: 'assets/beauty/ultra/knife-card-sq.webp', extract: { left: 130, top: 132, width: 1782, height: 1782 }, resize: { width: 900, height: 900 } },
];

const upload = (key, body) => new Promise((resolve, reject) => {
  cos.putObject({ Bucket: BUCKET, Region: REGION, Key: key, Body: body,
    ContentType: 'image/webp', CacheControl: 'public, max-age=31536000' },
  (err, data) => (err ? reject(err) : resolve(data)));
});

for (const job of JOBS) {
  const srcPath = path.join(SRC, job.file);
  let pipe = sharp(srcPath);
  if (job.extract) pipe = pipe.extract(job.extract);
  const out = await pipe.resize(job.resize).webp({ quality: 82 }).toBuffer();
  await upload(job.key, out);
  const meta = await sharp(out).metadata();
  console.log(`${job.key}\t${meta.width}x${meta.height}\t${(out.length / 1024).toFixed(0)}KB`);
}
