/**
 * 奢贝美容院 - 超声炮 / 超声刀项目图片（腾讯云 COS，WebP 已压缩）
 * 超声炮（半岛大超炮 MicroUltra）：素材来自半岛医疗官网产品图 + 门店实物屏幕照片，设备为哑光黑 / 枪灰配色
 */
const B = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/beauty/ultra";

export const ULTRA_IMAGES = {
  // 超声炮
  // 1:1 方形项目卡图（官方 D4.5 炮头，图文居中）
  cannonCardV: `${B}/cannon-card-sq-v2.webp`,
  // 首屏 9:16：官方海报整机
  cannonHero: `${B}/cannon-hero-v5.webp`,
  // 设备区整机（透明背景，叠在浅灰渐变上）
  cannonSystem: `${B}/cannon-system-v4.webp`,
  cannonBefore: `${B}/cannon-ba-before.webp`,
  cannonAfter: `${B}/cannon-ba-after.webp`,
  // 超声刀
  // 1:1 方形项目卡图（产品与标题完整居中）
  knifeCardV: `${B}/knife-card-sq.webp?v=1`,
  knifeHero: `${B}/knife-hero-pro.webp`,
  knifeTip: `${B}/knife-system-pro.webp`,
  knifeBefore: `${B}/knife-ba-before.webp`,
  knifeAfter: `${B}/knife-ba-after.webp`,
};

/** 五大治疗头轮播图目录（官方产品图抠图，透明背景：tip-d20 / d30 / d45 / m30 / m45 .webp） */
export const TIP_BASE = `${B}/tips`;
