import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40859_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40859";

export const amwayShaker40859: AmwayProduct = {
  key: "amway-shaker-40859",
  skuCode: "40859",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "其他",
  name: "纽崔莱摇摇杯-绿",
  shortName: "纽崔莱摇摇杯",
  subtitle: "轻巧随身，营养丝滑",
  description:
    "绿色杯盖搭配透明杯身，杯体为聚丙烯（PP），杯盖为高密度聚乙烯（HDPE）；杯壁自带 100–400ml 刻度条与双凹槽，广口设计好倒粉、好清洗。倒入不超过 40°C 的液体，加入蛋白粉后拧紧杯盖摇匀，早餐、办公室或健身后都能随手冲一杯。",
  priceCny: 36,
  officialPriceCny: 36,
  salesText: "已售 1,311",
  collectionCount: 1306,
  badges: ["PP 杯体", "400ml 刻度", "密封防漏"],
  galleryMode: "poster",
  theme: {
    forest: "#2f6b3a",
    forestDeep: "#1f4a28",
    green: "#5fa34a",
    greenSoft: "#eaf3e2",
    heroBg: "#f8fbf4",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_40859_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40859_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40859_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40859_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "一只杯子，把营养摇匀",
    description:
      "从刻度、密封到材质，纽崔莱摇摇杯把冲调蛋白粉的几个小麻烦，逐一处理妥当。",
  },
  highlights: [
    {
      icon: "shield",
      title: "杯体 PP，杯盖 HDPE",
      description:
        "杯体为聚丙烯（PP），杯盖为高密度聚乙烯（HDPE）；官方标示杯体耐热 100°C、杯盖耐热 80°C，两者耐冷均为 -10°C。",
    },
    {
      icon: "flask",
      title: "400ml 刻度，配比看得见",
      description:
        "杯身自带 100、200、300、400ml 刻度条，倒水、加粉不必另找量杯；刻度线建议最大容量 400ml，实际最大容量 550ml。",
    },
    {
      icon: "droplets",
      title: "密封防漏，广口好洗",
      description:
        "杯口与杯盖咬合严密，装进包里也不怕洒；杯壁两侧凹槽让湿手握得更稳，广口设计倒粉不挂壁，用完温水一冲即净。",
    },
  ],
  story: {
    kicker: "SHAKE IT SIMPLE",
    title: "早上多睡十分钟，也能喝上一杯",
    description:
      "起床后先倒半杯温水，舀一勺蛋白粉进去，拧紧杯盖摇几下，奶泡在杯壁上转一圈；出门前塞进包里，到办公室打开，杯口还是干干净净。",
    note: "摇摇杯的价值在于把冲调这一步做简单：广口好倒粉，刻度条帮你看清水量，密封杯盖让摇匀和带走都不必另找容器。用完以温清水冲净、晾干，下次打开还是清爽的。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "产品规格与细节",
    unit: "官方参数",
    note: "参数整理自官方详情长图的产品名片；材质、容量与耐温以包装标示为准。",
    items: [
      {
        label: "容量",
        value: "400ml 刻度 / 550ml 实际",
        note: "刻度线建议最大容量 400ml",
      },
      {
        label: "材质",
        value: "杯体 PP / 杯盖 HDPE",
        note: "聚丙烯杯体，高密度聚乙烯杯盖",
      },
      {
        label: "耐热温度",
        value: "杯体 100°C / 杯盖 80°C",
        note: "官方产品名片标示",
      },
      { label: "耐冷温度", value: "-10°C", note: "杯体与杯盖均为 -10°C" },
      {
        label: "冲调水温",
        value: "40°C 以下",
        note: "官方答疑建议 40–50°C 温水或冷水，勿用沸水",
      },
      {
        label: "杯盖",
        value: "两用设计",
        note: "深口杯盖可平放，当小杯子分饮",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "水温、清洗与使用细节，开杯前请先确认。",
    usageTitle: "怎么冲",
    storageTitle: "怎么洗与存",
    warningTitle: "要注意什么",
  },
  closing: {
    kicker: "SHAKE, THEN GO",
    title: "摇一摇，把这杯带走。",
    description: "一只杯子，让每天的营养不再将就。",
  },
  specs: [
    { label: "商品编号", value: "40859" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱摇摇杯-绿" },
    { label: "净含量", value: "1 个" },
    { label: "产品类型", value: "摇摇杯（冲调杯）" },
    { label: "颜色", value: "绿色杯盖，透明杯身" },
    { label: "材质", value: "杯体-聚丙烯（PP），杯盖-高密度聚乙烯（HDPE）" },
    {
      label: "容量",
      value: "刻度线建议最大容量 400ml，实际最大容量 550ml",
    },
    { label: "耐热温度", value: "杯体 100°C，杯盖 80°C" },
    { label: "耐冷温度", value: "杯体 -10°C，杯盖 -10°C" },
    { label: "包装标示编号", value: "310132CH" },
    {
      label: "使用方法",
      value:
        "先倒入不超过 40°C 的温水或冷水，加入适量纽崔莱蛋白粉，拧紧杯盖后摇匀；冲泡后尽快饮用",
    },
    {
      label: "保存方法",
      value:
        "每次使用后以温清水洗净、晾干，杯盖与杯身拧紧收纳于阴凉干燥处",
    },
    { label: "官方定价", value: "¥36.00" },
  ],
  usage:
    "先向杯中倒入不超过 40°C 的温水或冷水，再加入适量纽崔莱蛋白粉；摇晃前请拧紧杯盖，确认杯盖与杯身咬合到位，避免咬合错位，摇匀后即可饮用。冲泡后请尽快饮用。",
  storage:
    "每次使用后尽快用温清水洗净，晾干后再将杯盖与杯身拧紧收纳；杯口与杯盖边沿若有蛋白粉凝结，及时清洗以免影响密封。请置于阴凉干燥处，避免阳光直射；洗碗机、消毒柜等清洁方式官方未作标示，请以包装标示为准。",
  warning:
    "杯体耐热 100°C、杯盖耐热 80°C，请勿倒入沸水或长时间盛放高温液体；不建议用沸水冲泡蛋白粉，水温过高会让蛋白质变性，影响口感。摇晃前务必拧紧杯盖并确认咬合到位，以免饮品溢出烫伤。若出现漏水，请先检查杯盖是否咬合错位，或杯口、杯盖边沿是否有蛋白粉凝结，重新拧紧或洗净后再用。杯体出现裂纹、变形或异味时请停止使用；请置于儿童不易触及的地方。",
  suitableFor:
    "日常冲调纽崔莱蛋白粉等粉状饮品的人群；早餐、办公室、健身前后或出行途中，需要一只带刻度、可密封携带的摇摇杯。",
  notSuitableFor:
    "需要保温保冷或长时间盛放沸水的场景（本品非保温杯，杯盖耐热 80°C）；杯体已出现裂纹、变形或异味时不宜继续使用。",
  skus: [
    {
      id: "amway-shaker-40859-1",
      name: "摇摇杯 1 个",
      subtitle: "绿色杯盖 · 400ml 刻度",
      priceCny: 36,
      netContentText: "1 个",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40859",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};
