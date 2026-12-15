import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41185_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41185";

export const amwayProduct41185: AmwayProduct = {
  key: "amway-product-41185",
  skuCode: "41185",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜清爽去角质沐浴露 50mL",
  shortName: "清爽沐浴露50",
  subtitle: "磨砂抛光，浴见嫩滑肌",
  description:
    "以胡桃壳粉、甜扁桃壳粉与杏籽粉三种天然磨砂粒子，搭配 pH 5.3–6.7 的弱酸性表活，沐浴时轻柔带走老废角质；再加入橄榄油神经酰胺、玻尿酸钠与纽崔莱绿色针叶樱桃提取物，洗后水润不拔干。50mL 软管装，出差、健身或想先试用的场景都方便带上。",
  priceCny: 18,
  officialPriceCny: 18,
  salesText: "已售 5,058",
  collectionCount: 829,
  badges: ["天然磨砂颗粒", "弱酸性表活", "6 大不添加"],
  galleryMode: "poster",
  theme: {
    forest: "#3a6a5a",
    forestDeep: "#22463b",
    green: "#87bfa4",
    greenSoft: "#e8f4ee",
    heroBg: "#f6fbf8",
  },
  galleryImages: Array.from(
    { length: 9 },
    (_, index) => `${AMWAY_41185_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_41185_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41185_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41185_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY G&H",
    title: "50mL，把磨砂带进日常",
    description:
      "磨砂、清洁、保湿在同一支里完成：洗澡时多花半分钟打圈，冲净后皮肤摸起来更细滑，不必另备一罐磨砂膏。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三种天然磨砂粒子",
      description:
        "胡桃壳粉、甜扁桃壳粉与杏籽粉，颗粒圆滑细腻，揉搓无痛感，日常沐浴时也能温和去角质。",
    },
    {
      icon: "droplets",
      title: "弱酸性表活，洗后不拔干",
      description:
        "pH 值 5.3–6.7 的温和弱酸性配方，泡沫细腻、一冲即净；橄榄油神经酰胺与玻尿酸钠组成双重保湿因子，帮助肌肤留住水分。",
    },
    {
      icon: "sparkles",
      title: "6 大不添加，清新花果香",
      description:
        "不含硫酸盐表面活性剂、邻苯二甲酸盐、尼泊金酯类防腐剂、动物来源成分、卡松类防腐剂与人工色素；前中后调为清新花果香。",
    },
  ],
  story: {
    kicker: "SHOWER RITUAL",
    title: "洗澡的最后半分钟，留给手肘和膝盖",
    description:
      "挤一截在掌心，加水揉出细密泡沫，从肩膀推到后背，再在手肘、膝盖、脚踝这些容易粗糙的地方多打几圈；温水一冲，磨砂粒随水带走，皮肤摸上去是干净的滑。",
    note: "身体肌肤的角质堆积往往比脸上更明显：关节处发暗、手臂外侧有小颗粒、小腿一到秋冬就起皮。这支把磨砂与清洁做在同一步里，弱酸性表活负责温和洗净，橄榄油神经酰胺与玻尿酸钠在洗后留下一层水润感，50mL 的软管适合先试或随身带。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "配方与使用要点",
    unit: "关键信息",
    note: "配方与数据整理自官方详情长图；试验数据来自官方引用的第三方评估，实际效果因人而异。",
    items: [
      {
        label: "磨砂粒子",
        value: "胡桃壳粉 · 甜扁桃壳粉 · 杏籽粉",
        note: "天然来源，颗粒圆滑，揉搓无痛感",
      },
      {
        label: "表活体系",
        value: "弱酸性 pH 5.3–6.7",
        note: "温和亲肤，细腻泡沫一冲即净不假滑",
      },
      {
        label: "保湿因子",
        value: "橄榄油神经酰胺 + 玻尿酸钠",
        note: "神经酰胺 NP 帮助锁水，透明质酸钠为肌肤补充水分",
      },
      {
        label: "植萃精华",
        value: "纽崔莱绿色针叶樱桃提取物",
        note: "成分表中为凹缘金虎尾果提取物，抗氧化舒缓",
      },
      {
        label: "即时表现",
        value: "肌肤粗糙度 -45.38%",
        note: "第三方评估，33 位受访者使用产品 30 分钟后测得",
      },
      {
        label: "配方特点",
        value: "6 大不添加",
        note: "不含硫酸盐表活、邻苯二甲酸盐、尼泊金酯类与卡松类防腐剂、动物来源成分、人工色素",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用频次、使用部位、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SMOOTHER EVERYDAY",
    title: "把嫩滑，洗进每天的浴室。",
    description:
      "不必等到周末才做一次身体护理，洗澡时多打几圈，冲净擦干，就是一次轻量的去角质。",
  },
  specs: [
    { label: "商品编号", value: "41185" },
    { label: "品牌", value: "雅蜜 BODY CARE" },
    { label: "产品名称", value: "雅蜜清爽去角质沐浴露 50mL" },
    { label: "净含量", value: "50mL" },
    { label: "产品类型", value: "沐浴露（去角质型，化妆品）" },
    {
      label: "主要成分",
      value:
        "水、C14-16 烯烃磺酸钠、椰油酰胺丙基羟基磺基甜菜碱、甘油、凹缘金虎尾果提取物等；微量成分含胡桃壳粉、甜扁桃壳粉、杏籽粉、透明质酸钠、油橄榄果油、神经酰胺 NP 等；完整成分以包装标示为准",
    },
    {
      label: "香型",
      value:
        "清新花果调：前调 混合柑橘、橙子、薰衣草；中调 洋甘菊、天竺葵、葡萄柚；后调 檀香、香根草、广藿香",
    },
    {
      label: "使用方法",
      value:
        "取适量于掌心，加水揉搓起泡后涂抹全身，在手肘、膝盖等角质较厚处轻柔打圈按摩，再用清水冲净",
    },
    {
      label: "保存方法",
      value: "储存在阴凉干燥处，避免阳光直射；请于包装标注的限期使用日期前使用",
    },
    { label: "执行标准", value: "Q/ALZG 114（以包装标示为准）" },
    { label: "备案编号", value: "粤G妆网备字2023113418" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥18.00" },
  ],
  usage:
    "沐浴时取适量于掌心，加水揉搓起泡后涂抹全身，在手肘、膝盖、脚踝等角质较厚处轻柔打圈按摩，再用清水冲净。官方资料显示可每日使用；也可用于卸除身体防晒。",
  storage:
    "储存在阴凉干燥处，避免阳光直射；生产批号及限期使用日期见包装，请于标注日期前使用。",
  warning:
    "仅限外用，本品通过物理作用去角质。如不慎入眼，请立即用大量清水冲洗，症状持续或严重时请咨询医生；如有不适请暂停使用。请置于儿童不易触及的地方，儿童使用建议在成人看护下进行。",
  suitableFor:
    "希望在日常沐浴中温和去角质、改善身体肌肤粗糙与暗沉的人群；关节角质堆积、手臂外侧有小颗粒、小腿容易起皮的人可重点使用；50mL 软管装也适合出差、健身或初次试用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿、晒伤或明显不适时请暂停使用。本品为身体沐浴露，建议用于身体肌肤。",
  skus: [
    {
      id: "amway-product-41185-50ml",
      name: "50mL 便携装",
      subtitle: "三种天然磨砂粒子 · 清新花果香",
      priceCny: 18,
      netContentText: "50mL",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41185",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};
