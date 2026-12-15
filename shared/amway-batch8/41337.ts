import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41337_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41337";

export const amwayProduct41337: AmwayProduct = {
  key: "amway-product-41337",
  skuCode: "41337",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精华",
  name: "雅姿御妍精华液",
  shortName: "御妍精华液",
  subtitle: "速修维稳，8周年轻抚纹",
  description:
    "以首用的白奇亚籽蛋白肽与复配纽崔莱植萃为核心，搭配掌状海带提取物，为易敏感、常泛红的脆弱肌肤做日常屏障修护与维稳。质地轻盈如露，早晚在柔肤水、肌底液之后使用，帮助肌肤在换季、熬夜与忙碌之间保持稳定。",
  priceCny: 735,
  officialPriceCny: 735,
  salesText: "已售 736",
  collectionCount: 478,
  badges: ["速修维稳", "色修褪红", "8周抚纹"],
  galleryMode: "poster",
  theme: {
    forest: "#0e5450",
    forestDeep: "#073a37",
    green: "#1e8a7e",
    greenSoft: "#e2f2ee",
    heroBg: "#f4faf8",
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_41337_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 20 },
    (_, index) =>
      `${AMWAY_41337_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41337_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41337_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY DEFYING SERUM",
    title: "两层「滤镜」，先稳住再抚纹",
    description:
      "第 1 重色修「滤镜」强屏障、速褪红；第 2 重抚纹「滤镜」促生年轻蛋白、温和淡纹。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "白奇亚籽蛋白肽",
      description:
        "雅姿产品中首次使用白奇亚籽蛋白肽，配合专利白奇亚籽微脂囊技术，帮助强韧屏障、长效锁水；官方数据显示强屏障 +31.81%、舒缓 +41.25%。",
    },
    {
      icon: "shield",
      title: "复配纽崔莱植萃",
      description:
        "睡茄根、油橄榄果、羽衣甘蓝叶与圣罗勒叶复配成多重植物修红因子；官方资料显示可显著下调 6 大泛红因子，单次使用评价中 5 分钟闪褪泛红。",
    },
    {
      icon: "sparkles",
      title: "深海褐藻",
      description:
        "掌状海带提取物，官方体外测试显示可激活 SIRT-1/3/6 三大年轻蛋白活性；8 周人体功效评价显示淡纹 -21%。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把脆弱时刻，交给一层轻盈的「滤镜」",
    description:
      "早晚清洁调肤后，两泵精华在掌心推开，像一层薄薄的水光落在脸上。换季的紧绷、熬夜后的暗沉、过度清洁后的泛红，护肤的第一步先把屏障稳住。",
    note: "雅姿御妍精华液（昵称「滤镜精华」）把色修与抚纹两层思路放进同一支精华：白奇亚籽蛋白肽与复配植萃先稳住屏障，掌状海带提取物再照顾细纹；轻盈如露的质地，适合作为日常维稳精华早晚使用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与实测",
    unit: "关键信息",
    note: "成分、专利与测试数据整理自官方详情页注释；测试数据仅供参考，实际效果因人而异。",
    items: [
      {
        label: "核心成分",
        value: "白奇亚籽蛋白肽",
        note: "雅姿产品中首次使用，指西班牙鼠尾草籽提取物与乳酸杆菌发酵产物",
      },
      {
        label: "专利技术",
        value: "白奇亚籽微脂囊技术",
        note: "美国发明专利，专利号 9,445,975",
      },
      {
        label: "植物修红因子",
        value: "4 重植萃复配",
        note: "睡茄根、油橄榄果、羽衣甘蓝叶、圣罗勒叶",
      },
      {
        label: "年轻蛋白",
        value: "SIRT-1/3/6",
        note: "官方体外测试提升 59%、29%、22%",
      },
      {
        label: "淡纹实测",
        value: "8 周 -21%",
        note: "37 名女性受试者 8 周人体功效评价",
      },
      {
        label: "纯净配方",
        value: "5 项 0% 添加",
        note: "尼泊金酯类防腐剂、邻苯二甲酸盐、矿物油、硫酸盐表面活性剂、环状硅油",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、保存方式与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CALMER GLOW",
    title: "先把屏障稳住，再谈年轻。",
    description: "每天早晚两泵，让肌肤在换季、熬夜与忙碌之间，多一点从容。",
  },
  specs: [
    { label: "商品编号", value: "41337" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿御妍精华液（昵称「雅姿滤镜精华」）" },
    { label: "净含量", value: "30ml" },
    { label: "产品类型", value: "面部精华液" },
    {
      label: "主要成分",
      value:
        "水、异壬酸异壬酯、1,3-丙二醇、聚二甲基硅氧烷、甘油、睡茄根提取物、掌状海带提取物、油橄榄果提取物、羽衣甘蓝叶提取物、圣罗勒叶提取物、西班牙鼠尾草籽提取物、透明质酸钠、神经酰胺 NP 等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "清洁调肤后，取适量精华液均匀涂抹于面部及颈部，每天早晚使用",
    },
    {
      label: "使用顺序",
      value: "柔肤水、肌底液之后，眼霜、面霜之前；晨间使用后搭配防晒",
    },
    { label: "保存方法", value: "储存在阴凉干燥处，避免阳光直射" },
    { label: "执行标准", value: "Q/ALZG 108" },
    {
      label: "产品执行的标准编号",
      value: "粤G妆网备字2023474526",
    },
    { label: "生产许可证号", value: "粤妆20160506" },
    { label: "备案人", value: "安利（中国）日用品有限公司" },
    { label: "生产企业", value: "广州捷丽日用品有限公司" },
    { label: "官方定价", value: "¥735.00" },
  ],
  usage:
    "清洁调肤后，取适量精华液均匀涂抹于面部及颈部，每天早晚使用；建议在柔肤水、肌底液之后，眼霜、面霜之前使用，晨间使用后搭配防晒。肌肤出现敏感泛红等脆弱状况时，可早晚持续使用。",
  storage: "储存在阴凉干燥处，避免阳光直射；开封后请在包装标示的限期使用日期前用完。",
  warning:
    "仅限外用。避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。首次使用建议先在耳后或手腕内侧少量试用。",
  suitableFor:
    "各种肤质均可作为日常精华早晚使用，尤其适合换季、熬夜、过度清洁后出现敏感泛红、干燥紧绷等脆弱状态，以及开始关注细纹的肌肤。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-defying-serum-41337-30ml",
      name: "30ml 正装",
      subtitle: "速修维稳 · 8 周抚纹",
      priceCny: 735,
      netContentText: "30ml",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41337",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};
