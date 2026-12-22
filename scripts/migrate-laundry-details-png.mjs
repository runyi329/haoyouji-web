/**
 * 洗衣服务详情图迁移：下载旧图 -> 压缩 WebP（宽 1080）-> 上传腾讯云 COS
 * 用法：node scripts/migrate-laundry-details.mjs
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

const OLD = 'https://d2xsxph8kpxj0f.cloudfront.net/310519663346422697/cSuKEEZ8CGmJveg8PVZXzb';
const SOURCES = [
  'detail1_faceswap_917d2ee3.png',
  'detail6_faceswap_v2_5bc63264.png',
  'detail10_final_0a18931d.png',
  'detail11_final_6f9d6b8d.png',
];

const upload = (key, body) => new Promise((resolve, reject) => {
  cos.putObject({ Bucket: BUCKET, Region: REGION, Key: key, Body: body,
    ContentType: 'image/webp', CacheControl: 'public, max-age=31536000' },
  (err, data) => (err ? reject(err) : resolve(data)));
});

for (const [i, name] of SOURCES.entries()) {
  const res = await fetch(`${OLD}/${name}`);
  if (!res.ok) throw new Error(`${name} HTTP ${res.status}`);
  const src = Buffer.from(await res.arrayBuffer());
  const out = await sharp(src).resize({ width: 1080, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const slug = name.split('_')[0];
  const key = `assets/beauty/laundry/${slug}.webp`;
  await upload(key, out);
  console.log(`${key}\t${(src.length / 1024).toFixed(0)}KB -> ${(out.length / 1024).toFixed(0)}KB`);
}
