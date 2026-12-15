import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41472_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41472";

export const amwaySettingPowder41472: AmwayProduct = {
  key: "amway-setting-powder-41472",
  skuCode: "41472",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "定妆",
  name: "雅姿持久无瑕定妆蜜粉",
  shortName: "持久无瑕蜜粉",
  subtitle: "植萃入粉，柔光定妆",
  description:
    "以红石榴精华、针叶樱桃精华与白奇亚籽精粹入粉，复配白池花籽油等植物油；粉体粒径细至 6 微米，轻拍后呈现微光雾面妆效，帮助控油持妆。",
  priceCny: 310,
  officialPriceCny: 310,
  salesText: "已售 1,939",
  collectionCount: 585,
  badges: ["植萃入粉", "6 小时控油", "柔光无瑕"],
  galleryMode: "poster",
  theme: {
    forest: "#4a3628",
    forestDeep: "#2f2118",
    green: "#b08a5e",
    greenSoft: "#f4e9dd",
    heroBg: "#fcf7f1",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41472_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_41472_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41472_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41472_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一层轻拍，把柔光留在脸上",
    description: "定妆不只是压住油光，也要保留妆容的细腻与光泽。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "植萃入粉",
      description:
        "红石榴精华、针叶樱桃精华与白奇亚籽精粹加入粉体，复配白池花籽油、蓖麻籽油与向日葵籽油，定妆同时保留肌肤柔润感。",
    },
    {
      icon: "droplets",
      title: "6 小时控油",
      description:
        "多孔硅帮助吸附多余油脂，官方资料显示每 100g 粉可吸收 130ml 油脂；第三方测试条件下可持续 6 小时控油。",
    },
    {
      icon: "sparkles",
      title: "微光雾面",
      description:
        "粉体粒径细至 6 微米，轻拍后呈现微光雾面妆效；94% 受试者认可自然光泽，使用效果因人而异。",
    },
  ],
  story: {
    kicker: "SETTING POWDER RITUAL",
    title: "定妆，是妆容的最后一道柔光",
    description:
      "底妆之后，用粉扑轻压一层蜜粉，把油光收住，也把细腻的雾面感留在脸上。",
    note: "雅姿持久无瑕定妆蜜粉把红石榴、针叶樱桃等植萃精华加入粉体，以细至 6 微米的粉体与多孔硅控油配方，帮助妆容在日常里保持清爽与柔光。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方",
    unit: "关键成分",
    note: "配方与测试数据整理自官方产品页；具体成分与含量以包装标示为准，使用效果因人而异。",
    items: [
      { label: "红石榴精华", value: "石榴果提取物", note: "植萃入粉" },
      { label: "针叶樱桃精华", value: "凹缘金虎尾果提取物", note: "植萃入粉" },
      { label: "白奇亚籽精粹", value: "西班牙鼠尾草籽提取物", note: "复配植萃" },
      { label: "粉体粒径", value: "细至 6 微米", note: "精研磨配方" },
      { label: "多孔硅", value: "每 100g 吸油 130ml", note: "有效吸附油脂" },
      { label: "自然光泽", value: "94% 受试者认可", note: "150 名 18-55 岁女性，持续 7 天" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、储存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LASTING FINISH",
    title: "让妆容，在柔光里停留久一点。",
    description: "一层轻拍，收住油光，也留住细腻的雾面质感。",
  },
  specs: [
    { label: "商品编号", value: "41472" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿持久无瑕定妆蜜粉" },
    { label: "净含量", value: "16g" },
    { label: "产品类型", value: "定妆蜜粉（散粉）" },
    { label: "适用肤质", value: "各种肤质" },
    {
      label: "主要成分",
      value:
        "云母、硅石、辛酸/癸酸甘油三酯、聚二甲基硅氧烷、白池花籽油、石榴果提取物等；完整成分以包装标示为准",
    },
    { label: "粉体特征", value: "粒径细至 6 微米；多孔硅吸油" },
    { label: "使用方法", value: "底妆后，用粉扑沾取适量蜜粉，轻拍并均匀涂于面部" },
    { label: "保存方法", value: "室温阴凉避光处储存" },
    { label: "备案号", value: "国妆网备进字（粤）2024000288" },
    { label: "产地", value: "韩国" },
    { label: "官方定价", value: "¥310.00" },
  ],
  usage:
    "底妆完成后，倒扣蜜粉盒取粉，用粉扑沾取适量蜜粉，少量多次分区轻拍于面部；易出油位置可稍加力度，帮助锁住柔雾感。",
  storage:
    "室温阴凉避光处储存；不用时请将粉扑放回粉盒，轻压于出粉口之上，防止蜜粉洒漏。",
  warning:
    "仅限外用。避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。",
  suitableFor: "各种肤质，尤其是希望定妆控油、打造微光雾面妆效的成年人。",
  notSuitableFor: "对本品任何成分过敏者慎用；肌肤有伤口、红肿或不适时请暂停使用。",
  skus: [
    {
      id: "amway-setting-powder-41472-16g",
      name: "16g 正装",
      subtitle: "植萃入粉 · 柔光定妆",
      priceCny: 310,
      netContentText: "16g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41472",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};
