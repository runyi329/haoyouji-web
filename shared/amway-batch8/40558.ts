import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40558_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40558";

export const amwayProduct40558: AmwayProduct = {
  key: "amway-product-40558",
  skuCode: "40558",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿玑因14活颜精华液",
  shortName: "雅姿玑因14",
  subtitle: "7 重密集活颜，14 天焕肤可见",
  description:
    "一盒 14 支、每支 1.5mL，晚间洁肤与调肤后一次用完一支，连续使用 14 天为一套。以 T4 酵素搭配 Ultrasomes 微脂囊，配合艳山姜叶、迷迭香、积雪草、松果菊等植萃，围绕肌底修护、紧致、舒缓、提亮、保湿等七个方向做密集护理。",
  priceCny: 1750,
  officialPriceCny: 1750,
  salesText: "已售 974",
  collectionCount: 1948,
  badges: ["7 重密集活颜", "14 天焕肤", "单支 1.5mL"],
  galleryMode: "poster",
  theme: {
    forest: "#1d4d5c",
    forestDeep: "#0c2a34",
    green: "#3f8fa3",
    greenSoft: "#e3f0f3",
    heroBg: "#f4f8f9",
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_40558_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_40558_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40558_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40558_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "14 支，14 个夜晚的密集修护",
    description:
      "把肌底修护、紧致、舒缓、提亮、保湿、柔嫩与抵御收进同一支精华，按夜使用，14 天为一套。",
  },
  highlights: [
    {
      icon: "flask",
      title: "T4 酵素 + Ultrasomes 微脂囊",
      description:
        "核心成分 T4 酵素指成分表中的微球菌溶胞产物，以脂质体包裹的 Ultrasomes 微脂囊技术搭载，用于肌底修护。",
    },
    {
      icon: "leaf",
      title: "七重配方，各有分工",
      description:
        "艳山姜叶提取物帮助紧致肌肤；迷迭香、积雪草与松果菊三重植萃复合物维稳肌肤状态；维生素 C 衍生物（四己基癸醇抗坏血酸酯）强化肌肤通透度。",
    },
    {
      icon: "droplets",
      title: "一次一支，连续 14 天",
      description:
        "单支 1.5mL 即一次用量，透明液体质地，一抹湿润好吸收；晚间洁肤、调肤后一次用完一支，涂抹面部与颈部并轻轻按摩。",
    },
  ],
  story: {
    kicker: "14 NIGHT RITUAL",
    title: "14 个夜晚，把修护留给肌底",
    description:
      "晚间洁面、调肤之后，取出一支深蓝小瓶，把 1.5mL 精华液由下而上涂满面部与颈部，再用指腹轻轻按压。质地透明，一抹润泽好吸收，之后照常叠加晚霜。",
    note: "雅姿把这款精华做成 14 支独立小瓶，一支即一次用量，开瓶即用、不必反复取用。官方建议连续使用 14 天，每三个月用一套，也可在季节转换或重要场合前后使用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & USE",
    title: "核心配方与使用节奏",
    unit: "关键信息",
    note: "成分、用法与检测数据整理自官方详情页；完整成分及包装版本以实物标示为准。",
    items: [
      {
        label: "核心成分",
        value: "T4 酵素",
        note: "指成分表中的微球菌溶胞产物",
      },
      {
        label: "包裹技术",
        value: "Ultrasomes 微脂囊",
        note: "T4 酵素（微球菌溶胞产物）搭载的脂质体包裹技术",
      },
      {
        label: "七重修护",
        value: "修 · 弹 · 稳 · 亮 · 润 · 柔 · 御",
        note: "分别对应肌底修护、抚淡细纹、舒缓肌肤、通透提亮、水润保湿、柔嫩肤质与抵御侵害",
      },
      {
        label: "保湿表现",
        value: "即刻 60.18%，长效 24 小时",
        note: "第三方机构仪器检测，32 名 18–65 岁女性受试者；实际效果因人而异",
      },
      {
        label: "14 天检测",
        value: "皱纹减缓 31.08%",
        note: "31 名 35–60 岁女性每晚使用一次、连续 14 天的仪器检测结果；紧致度提高 13.36%、平滑度提高 27.91%、弹性提高 11.63%，实际效果因人而异",
      },
      {
        label: "规格",
        value: "14 × 1.5mL",
        note: "单支为一次用量，一盒即 14 天的用量",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、单次用量、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "14 NIGHTS",
    title: "14 个夜晚，给自己一段密集护理。",
    description:
      "一盒 14 支，一次一支；按官方建议连续用完这一套，把修护与滋润留在肌底。",
  },
  specs: [
    { label: "商品编号", value: "40558" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®玑因14®活颜精华液" },
    { label: "净含量", value: "14 × 1.5mL（14 × 0.05 FL.OZ）" },
    { label: "产品类型", value: "面部精华液（单支一次性包装，一盒 14 支）" },
    {
      label: "主要成分",
      value:
        "水、甘油、丁二醇、水解燕麦、甘草酸二钾、泛醇、透明质酸钠等；含微球菌溶胞产物（T4 酵素）、艳山姜（ALPINIA SPECIOSA）叶提取物、迷迭香（ROSMARINUS OFFICINALIS）叶提取物、积雪草（CENTELLA ASIATICA）叶提取物、紫松果菊（ECHINACEA PURPUREA）提取物、四己基癸醇抗坏血酸酯（维生素 C 衍生物）、向日葵（HELIANTHUS ANNUUS）籽提取物、胀果甘草（GLYCYRRHIZA INFLATA）根提取物；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "于晚间洁肤和调肤后使用，每次使用一整支；将精华液均匀涂抹于脸部和颈部皮肤，用指腹轻轻按摩促进吸收，之后使用晚霜类产品效果更佳",
    },
    {
      label: "使用顺序",
      value: "洁面 → 柔肤水 → 肌底液 → 本品 → 眼部精华 → 眼霜 → 面霜/乳液",
    },
    {
      label: "使用频率",
      value: "建议连续使用 14 天，每三个月用一套；也可在季节转换或重要场合前后使用",
    },
    { label: "备案编号", value: "粤G妆网备字2023403234" },
    {
      label: "保存方法",
      value: "于干燥阴凉处储存，避免阳光直射；单支开封后一次用完",
    },
    { label: "官方定价", value: "¥1750.00" },
  ],
  usage:
    "于晚间洁肤和调肤后使用，每次使用一整支：将精华液均匀涂抹于脸部和颈部皮肤，用指腹轻轻按摩促进吸收，之后使用晚霜类产品。官方建议连续使用 14 天，每三个月用一套，也可在季节转换或重要场合前后使用；可按洁面、柔肤水、肌底液、本品、眼部精华、眼霜、面霜/乳液的顺序使用。",
  storage:
    "于干燥阴凉处储存，避免阳光直射。单支为一次性包装，开封后请一次用完。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。敏感肌肤请根据皮肤适应情况谨慎使用，如出现泛红等不适请立即停用。请置于儿童不易触及处。",
  suitableFor:
    "官方资料显示产品温和舒适，适合关注细纹、松弛、暗沉与干燥，希望做密集抗老护理的人群；敏感肌肤建议先做局部试用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；使用后如出现泛红、刺痛等不适，请立即停用。",
  skus: [
    {
      id: "amway-artistry-14-night-reset-40558-14x1.5ml",
      name: "一盒 14 支 × 1.5mL",
      subtitle: "7 重密集活颜 · 14 天焕肤",
      priceCny: 1750,
      netContentText: "14 × 1.5mL",
      unitLabel: "套",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40558",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};
