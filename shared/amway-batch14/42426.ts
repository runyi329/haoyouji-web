import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42426_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42426";

export const amwayProduct42426: AmwayProduct = {
  key: "amway-product-42426",
  skuCode: "42426",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿植愈香薰机",
  shortName: "香薰机",
  subtitle: "暖光伴香，悠然香氛时光",
  description: "采用手工温润哑光陶瓷外罩与木纹外观底座，搭配超声波雾化技术，细腻雾气温柔释放精油香气。升级 200ml 水箱，减少频繁加水，支持持续喷雾与 1/3/5 小时定时，暖光灯可独立开关。",
  priceCny: 408,
  officialPriceCny: 408,
  salesText: "已售 30",
  collectionCount: 23,
  badges: ["暖光伴香", "三档定时", "200ml 水箱"],
  galleryMode: "poster",
  theme: {
    forest: "#5c4638",
    forestDeep: "#3c2e25",
    green: "#ad875e",
    greenSoft: "#f2e9df",
    heroBg: "#f8f3ec",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_42426_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_42426_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42426_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42426_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "AROMA & LIGHT",
    title: "香气细腻，暖光随心",
    description: "手工温润哑光陶瓷外罩、多档喷雾模式与独立暖光，让日常香氛按自己的节奏展开。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "暖光伴香",
      description: "手工温润哑光陶瓷外罩透出柔和暖光；灯光按钮可独立控制开关。",
    },
    {
      icon: "droplets",
      title: "三档定时",
      description: "短按开关循环选择 AUTO 持续喷雾或 1H、3H、5H 定时模式，按日常节奏选择。",
    },
    {
      icon: "package",
      title: "200ml 扩容水箱",
      description: "升级 200ml 水箱，减少频繁加水；超声波雾化技术让精油香气细腻释放。",
    },
  ],
  story: {
    kicker: "AROMA IN EVERYDAY",
    title: "让香氛与暖光，陪在日常旁",
    description: "白天为桌面留一个香氛角落，夜晚点亮柔和暖光；加入适配精油，让香气随着喷雾慢慢弥漫。",
    note: "香薰机将手工温润哑光陶瓷外罩、独立暖光与多档喷雾模式放入同一台设备。搭配适配精油，让日常香氛按自己的节奏展开。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY FEATURES",
    title: "产品配置与操作",
    unit: "主机 1 件",
    note: "水箱、外罩与操作信息整理自官方详情图；随附配件、套装内容与包装版本以包装标示为准。",
    items: [
      { label: "水箱容量", value: "200ml", note: "升级水箱，减少频繁加水" },
      { label: "雾化方式", value: "超声波", note: "细腻雾气释放精油香气" },
      { label: "外罩", value: "哑光陶瓷", note: "官方标注手工温润哑光陶瓷外罩" },
      { label: "喷雾模式", value: "持续 + 三档定时", note: "短按切换 AUTO 与 1H、3H、5H" },
      { label: "暖光灯", value: "独立开关", note: "短按灯光按钮控制开关" },
      { label: "精油用量", value: "2–3 滴 / 100ml 纯水", note: "使用适配的单方精油，不可超过最高水位线" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "下单前请确认随附配件与套装内容；使用纯水与适配精油，并留意水箱水位及电源条件。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与保存",
    warningTitle: "安全注意",
  },
  closing: {
    kicker: "A GENTLE AROMA",
    title: "把香气与暖光，留在日常。",
    description: "香氛释放与暖光调节各按节奏，搭配适配精油，为桌面或卧室留一点从容。",
  },
  specs: [
    { label: "商品编号", value: "42426" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿植愈香薰机" },
    { label: "净含量", value: "主机 1 件；随附配件与套装内容以包装标示为准" },
    { label: "产品类型", value: "香薰机" },
    { label: "使用方法", value: "加入纯水及适配单方精油，盖回内盖与外罩后，短按开关选择喷雾模式" },
    { label: "保存方法", value: "置于平稳、干燥台面，避免阳光直射或高温；清洁前先关机并拔掉电源线" },
    { label: "官方定价", value: "¥408.00" },
    { label: "水箱容量", value: "200ml" },
    { label: "外罩", value: "手工温润哑光陶瓷外罩" },
    { label: "雾化方式", value: "超声波雾化技术" },
    { label: "喷雾模式", value: "AUTO 持续喷雾；1H、3H、5H 定时模式" },
    { label: "暖光灯", value: "独立开关" },
    { label: "电源要求", value: "5V/1A" },
    { label: "精油用量", value: "每 100ml 纯水推荐加入 2–3 滴单方精油，不可超过最高水位线" },
    { label: "清洁频率", value: "每使用 5–6 次或每 3–5 天清洁一次；具体按产品说明操作" },
    { label: "配件与套装", value: "主机 1 件；随附配件与套装内容以包装标示为准" },
  ],
  usage: "打开陶瓷外罩与内盖，每 100ml 纯水推荐加入 2–3 滴单方精油，纯水与精油用量不可超过最高水位线；盖回内盖与外罩后，短按开关循环选择 AUTO 持续喷雾或 1H、3H、5H 定时模式。短按灯光按钮可独立控制暖光灯。精油请使用与本品适配的产品；未适配精油的使用条件以产品说明及包装标示为准。",
  storage: "建议每使用 5–6 次或每 3–5 天清洁一次。先关机、拔掉电源线，打开上盖，从排水侧倒净余水；将少量厨房洗涤剂稀释于温水后，用抹布擦拭。若送风口内侧有污垢，可取下容器盖后清理。更换精油前请先清洁水箱。清洁前确认电源线已拔下，待擦干后再按说明使用。",
  warning: "严禁将主机、电源接口或电源线浸入水中；运行时请勿倾斜、倒置或移动。请勿用抹布、纸巾等覆盖出雾口，以免机身积水；请勿将喷雾直接对准电视、音箱、衣服、墙壁、窗帘等。机器应置于平稳、干燥台面，远离火源、热源，避免阳光直射或高温。请使用 5V/1A 电源；水箱无水时会触发自动关机保护，补水后重新开机。含化学成分的香薰精油可能损坏产品，请勿使用；请勿使用医用稀释剂或其他可能损伤产品或标识的清洁剂。机器无法启动时请停止使用，并联系销售或售后服务。",
  suitableFor: "希望为桌面、卧室等日常空间营造香氛环境的成年人；具体适配精油与使用条件请按官方及产品说明确认。",
  notSuitableFor: "未确认与本品适配的精油，或无法满足平稳干燥、远离火源与热源使用条件的场景，不建议使用。",
  skus: [
    {
      id: "amway-product-42426-main",
      name: "雅姿植愈香薰机 · 主机 1 件",
      subtitle: "200ml 水箱 · 独立暖光 · 多档喷雾",
      priceCny: 408,
      netContentText: "主机 1 件；随附配件与套装内容以包装标示为准",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42426",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};
