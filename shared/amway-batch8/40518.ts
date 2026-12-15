import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40518_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40518";

export const amwayProduct40518: AmwayProduct = {
  key: "amway-product-40518",
  skuCode: "40518",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "眼部护理",
  name: "雅姿®保湿眼霜",
  shortName: "保湿眼霜",
  subtitle: "保湿提亮，改善暗沉眼周",
  description:
    "以柔光因子与昆诺阿藜籽提取物为核心，搭配 AcquaCell、透明质酸钠与酵母提取物等保湿成分，针对眼周干燥、暗沉与细纹做日常护理。晶莹啫喱质地，取适量轻拍于眼周，放在精华之后、面霜之前使用。",
  priceCny: 310,
  officialPriceCny: 310,
  salesText: "已售 2,800",
  collectionCount: 1129,
  badges: ["柔光因子", "昆诺阿藜籽", "保湿提亮"],
  galleryMode: "poster",
  theme: {
    forest: "#1d6a68",
    forestDeep: "#0f4442",
    green: "#35b0a8",
    greenSoft: "#def5f2",
    heroBg: "#f4fdfb",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40518_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40518_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40518_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40518_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY HYDRATING",
    title: "一支眼霜，柔光与保湿",
    description:
      "针对熬夜、刷屏带来的眼周干燥与暗沉，把柔焦提亮、长效保湿与植萃润养放进同一支啫喱眼霜。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "柔光因子，提亮眼周",
      description:
        "配方中的 HDI/三羟甲基己基内酯交联聚合物、二氧化钛与硅石，借助对光线的散射达到柔焦效果，帮助提亮眼周、改善暗沉疲态。",
    },
    {
      icon: "droplets",
      title: "三重保湿成分，长效锁水",
      description:
        "AcquaCell 复合物（水、甘油、西瓜果提取物、苹果果提取物、兵豆果提取物、PCA 钠、乳酸钠）、透明质酸钠与酵母提取物搭配，官方称有助提升眼周肌肤锁水力。",
    },
    {
      icon: "leaf",
      title: "白奇亚籽植萃，源自纽崔莱农场",
      description:
        "雅姿宏邦奇亚白奇亚籽来自纽崔莱农场，奇亚籽油富含 Omega-3 与 Omega-6；搭配奇亚籽微脂囊技术，帮助成分深入润养眼周。",
    },
  ],
  story: {
    kicker: "FROM SEED TO SKIN",
    title: "从种子到肌肤的润养",
    description:
      "雅姿臻萃美肌系列以源自纽崔莱农场的白奇亚籽为核心植萃。白色籽粒里的奇亚籽油富含 Omega-3 与 Omega-6，经微脂囊技术处理后加入配方，与柔光因子、昆诺阿藜籽提取物一起，成为眼周每天早晚的润养与提亮。",
    note: "眼周肌肤相对娇嫩，护理更讲究轻拍与坚持。这支 15g 啫喱眼霜把保湿与柔光成分放在同一支里，在精华之后、面霜之前轻轻拍上，让提亮成为日常护肤里不费力的一步。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心成分与用法",
    unit: "关键信息",
    note: "成分与用法整理自官方详情页与包装标示；完整成分、包装版本及产品执行标准以实物标示为准。",
    items: [
      {
        label: "柔光因子",
        value: "光线散射柔焦",
        note: "HDI/三羟甲基己基内酯交联聚合物、二氧化钛与硅石",
      },
      {
        label: "植萃成分",
        value: "昆诺阿藜籽提取物",
        note: "官方称有助焕发眼周肌肤光彩",
      },
      {
        label: "保湿体系",
        value: "AcquaCell + 透明质酸钠 + 酵母提取物",
        note: "官方详情页标注的“长效保湿3大科学成分”",
      },
      {
        label: "防御组合",
        value: "针叶樱桃、黑莓、雏菊",
        note: "数据源自体外细胞实验，可能与实际功效存在差异",
      },
      {
        label: "质地",
        value: "晶莹啫喱",
        note: "沁润眼周肌底，不黏腻易吸收",
      },
      {
        label: "净含量",
        value: "15g",
        note: "单支装，官方功效测试为每天使用 2 次",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、用量、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "HYDRATING EYE GEL CREAM",
    title: "把柔光，留在眼周。",
    description:
      "早晚各一次，取适量轻轻拍于眼周；放在精华之后、面霜之前，晨间再搭配防晒。",
  },
  specs: [
    { label: "商品编号", value: "40518" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®保湿眼霜（HYDRATING EYE GEL CREAM）" },
    { label: "净含量", value: "15g" },
    { label: "产品类型", value: "眼霜（啫喱霜质地）" },
    {
      label: "主要成分",
      value:
        "水、聚二甲基硅氧烷、丁二醇、甘油、甜菜碱、角鲨烷、透明质酸钠、昆诺阿藜（CHENOPODIUM QUINOA）籽提取物、西班牙鼠尾草（SALVIA HISPANICA）籽油、枸杞（LYCIUM CHINENSE）果提取物、狭叶越桔（VACCINIUM ANGUSTIFOLIUM）果提取物、大果越桔（VACCINIUM MACROCARPON）果提取物、神经酰胺、棕榈酰四肽-7、二肽-4 等；完整成分以包装标示为准",
    },
    { label: "使用方法", value: "取适量本品，轻轻拍于眼周部位" },
    {
      label: "使用顺序",
      value: "柔肤水、肌底液、精华之后，面霜、防晒之前",
    },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "产品标准号", value: "Q/ALZG 22（以包装标示为准）" },
    {
      label: "产品执行的标准编号",
      value: "粤G妆网备字2021029666（以包装标示为准）",
    },
    { label: "包装版本", value: "新旧包装随机发货，品质如一" },
    { label: "官方定价", value: "¥310.00" },
  ],
  usage:
    "早晚洁面、柔肤水、精华之后，取适量本品，轻轻拍于眼周部位，再使用面霜；晨间最后搭配防晒。官方功效测试的使用方式为每天使用 2 次，用量以个人习惯为准。",
  storage:
    "于干燥阴凉处储存，避免阳光直射。使用后请盖紧软管盖，并请于包装标注的限期使用日期前用完。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。产品效果因人而异，官方测试数据仅供参考。",
  suitableFor:
    "适合关注眼周干燥、暗沉与细纹，希望在日常护肤中加入眼部保湿与提亮步骤的成年人，早晚均可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；眼周肌肤有破损、红肿或明显不适时请暂停使用；如使用后出现不适，请停止使用。",
  skus: [
    {
      id: "amway-product-40518-15g",
      name: "15g 正装",
      subtitle: "柔光提亮 · 沁润眼周",
      priceCny: 310,
      netContentText: "15g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40518",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};
