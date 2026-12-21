import { createRequire } from 'module';
import { readFileSync } from 'fs';
import path from 'path';
import dotenv from 'dotenv';
const require = createRequire(import.meta.url);
dotenv.config({ path: '/home/ubuntu/work/haoyouji-src/.env' });
const COS = require('cos-nodejs-sdk-v5');
const cos = new COS({ SecretId: process.env.COS_SECRET_ID, SecretKey: process.env.COS_SECRET_KEY });
const BUCKET='haoyouji-images-1396946788', REGION='ap-shanghai';
for (const w of [400,500,600,700]) {
  const buf = readFileSync(`/home/ubuntu/work/fonts/inter-${w}.woff2`);
  const key = `assets/fonts/inter/inter-latin-${w}.woff2`;
  const r = await cos.putObject({ Bucket: BUCKET, Region: REGION, Key: key, Body: buf, ContentType: 'font/woff2', CacheControl: 'public, max-age=31536000' });
  console.log(w, r.statusCode, `https://${BUCKET}.cos.${REGION}.myqcloud.com/${key}`);
}
