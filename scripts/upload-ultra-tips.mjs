/**
 * 超声炮五大治疗头（官方产品图抠图，透明背景）：压缩 WebP -> 腾讯云 COS
 * 用法：node scripts/upload-ultra-tips.mjs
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

const SRC = '/home/ubuntu/work/venue109/ultra_check/tips';
const KEYS = ['d20', 'd30', 'd45', 'm30', 'm45'];

const upload = (key, body) => new Promise((resolve, reject) => {
  cos.putObject({ Bucket: BUCKET, Region: REGION, Key: key, Body: body,
    ContentType: 'image/webp', CacheControl: 'public, max-age=31536000' },
  (err, data) => (err ? reject(err) : resolve(data)));
});

for (const k of KEYS) {
  const out = await sharp(path.join(SRC, `${k}_card2.png`)).resize({ width: 720 }).webp({ quality: 82 }).toBuffer();
  const key = `assets/beauty/ultra/tips/tip-${k}-c.webp`;
  await upload(key, out);
  console.log(`${key}\t${(out.length / 1024).toFixed(0)}KB`);
}
