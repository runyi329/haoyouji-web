import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41304_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41304";

export const amwaySettingSpray41304: AmwayProduct = {
  key: "amway-setting-spray-41304",
  skuCode: "41304",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "定妆",
  name: "雅姿定妆喷雾",
  shortName: "雅姿定妆喷雾",
  subtitle: "一喷成膜，清透持妆",
  description:
    "以水、聚酰亚胺-1、甘油等成分组成极简配方，喷出后快速成膜，帮助定妆锁妆而不显厚重。定制细腻孔径喷头带来均匀水雾，妆后轻喷即可呈现自然透亮的水光妆效，也适合在底妆前使用。",
  priceCny: 190,
  officialPriceCny: 190,
  salesText: "已售 1,019",
  collectionCount: 464,
  badges: ["水感定妆", "细腻喷头", "极简配方"],
  galleryMode: "poster",
  theme: {
    forest: "#3a322b",
    forestDeep: "#211c18",
    green: "#b08d57",
    greenSoft: "#f3e9da",
    heroBg: "#fbf6ee",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41304_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41304_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41304_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41304_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "定妆，也可以清透会呼吸",
    description:
      "从喷头到配方，为妆后最后一步而设计；水雾落下，妆面依然轻薄。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "一喷成膜，锁妆不花妆",
      description:
        "水雾喷出后快速成膜，帮助定妆锁妆；轻薄一层，妆面透气不厚重。",
    },
    {
      icon: "sparkles",
      title: "自然透亮水光肌",
      description:
        "保湿持妆，打造水润光泽妆效；第三方测试中，受试者带妆 8 小时后妆容完整匀净，实际效果因人而异。",
    },
    {
      icon: "flask",
      title: "极简配方，细腻喷头",
      description:
        "成分表简洁，以水、聚酰亚胺-1、甘油等为主；定制细腻孔径喷头，水雾均匀，不融妆、不花妆。",
    },
  ],
  story: {
    kicker: "FUTURE GLOW",
    title: "妆后最后一步，把光泽留住",
    description:
      "完成全脸妆容之后，摇匀瓶身，闭眼轻喷一层；等约 10 秒成膜，再继续后续彩妆。",
    note: "雅姿定妆喷雾属于 FUTURE GLOW 系列，50mL 瓶装便于随身携带；保湿持妆的水润光泽妆效，适合日常通勤与长时间带妆场景。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "关键信息",
    note: "参数与用法整理自官方详情页及包装标示；8 小时数据来自第三方测试，使用效果因人而异。",
    items: [
      { label: "净含量", value: "50mL", note: "瓶装喷雾，便于随身携带" },
      {
        label: "核心成分",
        value: "聚酰亚胺-1",
        note: "配合水、甘油等组成极简配方",
      },
      {
        label: "喷头",
        value: "定制细腻孔径",
        note: "水雾均匀，不融妆、不花妆",
      },
      {
        label: "成膜时间",
        value: "约 10 秒",
        note: "官方建议成膜后再上后续彩妆",
      },
      {
        label: "使用距离",
        value: "约一臂",
        note: "用前摇匀，X+T 手法覆盖全脸",
      },
      {
        label: "持妆表现",
        value: "8h 持久水光",
        note: "第三方测试结果，因人而异",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "妆后使用、喷洒距离与保存条件，都会影响定妆效果，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LASTING GLOW",
    title: "最后一喷，让妆容从容收尾。",
    description: "把成膜与光泽交给一瓶喷雾，把时间留给更重要的事。",
  },
  specs: [
    { label: "商品编号", value: "41304" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿定妆喷雾" },
    { label: "净含量", value: "50mL" },
    { label: "产品类型", value: "定妆喷雾（化妆品）" },
    { label: "产品标准号", value: "QB/T 2660" },
    { label: "备案编号", value: "粤G妆网备字2024004475" },
    {
      label: "主要成分",
      value:
        "水、聚酰亚胺-1、甘油、1,2-己二醇、对羟基苯乙酮；其他微量成分：柠檬酸、抗坏血酸葡糖苷、马齿苋提取物、极大螺旋藻提取物；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "用前摇匀，妆容完成后在面部轻喷定妆；建议距离面部约一臂，以 X+T 手法均匀覆盖，等待约 10 秒成膜后再上后续彩妆",
    },
    {
      label: "保存方法",
      value: "置于通风阴凉处保存，避免高温、冷冻或阳光直射",
    },
    { label: "官方定价", value: "¥190.00" },
  ],
  usage:
    "用前先摇匀瓶身，闭眼，距离面部约一臂（喷雾使用距离仅为建议），以 X+T 手法均匀喷洒全脸；妆容完成后使用可定妆锁妆，也可在底妆前轻喷。喷后等待约 10 秒成膜，再上后续彩妆。",
  storage:
    "请于通风阴凉处保存，避免高温、冷冻或阳光直射；使用后盖紧瓶盖。",
  warning:
    "仅供外用，避免吸入眼、口、鼻；请勿在皮肤破损、发炎、瘙痒时使用，如有不适请暂停使用。如不慎入眼，请立即用大量清水冲洗，症状持续或严重时请咨询医生。请远离火源、热源使用，并置于儿童不易触及的地方。",
  suitableFor:
    "有妆后定妆、长效持妆需求的人群；喜欢水润光泽妆效者可按需使用，也可与定妆蜜粉叠加。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；皮肤破损、发炎、瘙痒时请勿使用。",
  skus: [
    {
      id: "amway-setting-spray-41304-50ml",
      name: "50mL 正装",
      subtitle: "定妆不花妆 · 清透水光",
      priceCny: 190,
      netContentText: "50mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41304",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};
