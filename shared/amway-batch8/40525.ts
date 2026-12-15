import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40525_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40525";

export const amwayProduct40525: AmwayProduct = {
  key: "amway-product-40525",
  skuCode: "40525",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿焕活面霜",
  shortName: "雅姿焕活面霜",
  subtitle: "三段御龄，淡褪细纹",
  description:
    "以抗氧肌活酵素、三重年轻因子与双分子玻尿酸为核心，配合雅姿宏邦奇亚白奇亚籽油，按抵御、修护、焕活三段式思路做日常抗老护理。取适量在面部及颈部以向上推抹方式轻柔抹匀，作为早晚护肤的最后一步使用。",
  priceCny: 550,
  officialPriceCny: 550,
  salesText: "已售 4,471",
  collectionCount: 1305,
  badges: ["三段御龄", "双分子玻尿酸", "白奇亚籽"],
  galleryMode: "poster",
  theme: {
    forest: "#1b5f63",
    forestDeep: "#0f3d40",
    green: "#2b8a86",
    greenSoft: "#dcf1ef",
    heroBg: "#f2fbfa",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_40525_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_40525_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40525_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40525_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一罐面霜，三段御龄",
    description:
      "把抵御、修护、焕活放进同一罐面霜：先抵御氧化侵害，再提升肌肤活力，最后帮助肌肤保持弹性与润泽。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "抵御、修护、焕活",
      description:
        "抗氧肌活酵素由枸杞、蓝莓、越桔三重浆果发酵而来；三重年轻因子取姜黄、桂花、菠菜；再以二肽-4 与小球藻提取物搭配，构成三段式御龄组合。",
    },
    {
      icon: "droplets",
      title: "双分子玻尿酸，淡纹盈润",
      description:
        "大分子玻尿酸在表面即刻充盈，小分子玻尿酸帮助储水弹润；官方资料称，持续使用可帮助淡化细纹、长效保湿，让肌肤更有弹性。",
    },
    {
      icon: "sparkles",
      title: "宏邦奇亚白奇亚籽",
      description:
        "雅姿研发的美国专利奇亚籽品种，经微脂囊技术处理；奇亚籽油富含 Omega-3、Omega-6，官方资料称有助改善肌肤屏障功能，减少外部环境侵袭。",
    },
  ],
  story: {
    kicker: "THREE STAGES",
    title: "早晚最后一步，向上推抹",
    description:
      "洁面、柔肤水、精华之后，取适量面霜点在两颊、额头与下颌，从面部中央向两侧、由下往上轻柔推开，再带到颈部。膏体在掌心化开，抹完皮肤是柔滑的，不黏腻。",
    note: "雅姿把抗老拆成三段：抵御氧化侵害、提升肌肤活力、帮助胶原生成；面霜放在护肤流程的最后一步，日间再叠加防晒。50g 一瓶，早晚各一次，用量以个人习惯为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & USE",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "成分、用法与数据整理自官方详情页；完整成分、包装版本及产品执行标准以实物标示为准。",
    items: [
      {
        label: "御龄思路",
        value: "抵御 · 修护 · 焕活",
        note: "三段式搭配，对应抗氧化、修护与胶原护理",
      },
      {
        label: "抗氧成分",
        value: "抗氧肌活酵素",
        note: "枸杞、蓝莓、越桔三重浆果发酵",
      },
      {
        label: "修护成分",
        value: "三重年轻因子",
        note: "姜黄、桂花、菠菜提取物",
      },
      {
        label: "焕活成分",
        value: "二肽-4 + 小球藻提取物",
        note: "官方体外细胞实验资料显示，有助促进 I 型、III 型胶原蛋白生成",
      },
      {
        label: "保湿体系",
        value: "双分子玻尿酸",
        note: "指成分表中的透明质酸钠，大小分子分层搭配",
      },
      {
        label: "净含量",
        value: "50g",
        note: "单瓶装，早晚各使用一次",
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
    kicker: "RENEW, EVERY DAY",
    title: "把御龄，放进每天早晚。",
    description:
      "从抵御到修护，再到焕活，一罐 50g 的面霜，陪你把日常护肤做成可以坚持的事。",
  },
  specs: [
    { label: "商品编号", value: "40525" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿焕活面霜（RENEWING REACTIVATION CREAM）" },
    { label: "净含量", value: "50g/瓶" },
    { label: "产品类型", value: "面霜（面部乳霜）" },
    {
      label: "主要成分",
      value:
        "水、甘油、异硬脂醇棕榈酸酯、角鲨烷、白池花（LIMNANTHES ALBA）籽油、西班牙鼠尾草（SALVIA HISPANICA）籽油、牛油果树（BUTYROSPERMUM PARKII）果脂、泛醇、透明质酸钠、二肽-4、小球藻（CHLORELLA VULGARIS）提取物、姜黄（CURCUMA LONGA）根提取物、桂花（OSMANTHUS FRAGRANS）花提取物、菠菜（SPINACEA OLERACEA）叶提取物、枸杞（LYCIUM CHINENSE）果提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "取适量本品，在面部及颈部以向上推抹方式轻柔抹匀",
    },
    {
      label: "使用顺序",
      value:
        "早晚洁面、柔肤水、精华之后使用，作为面霜放在护肤流程的最后一步；日间使用后请搭配防晒",
    },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "产品标准号", value: "Q/ALZG 22（以包装标示为准）" },
    {
      label: "产品执行的标准编号",
      value: "粤G妆网备字2021041310（以包装标示为准）",
    },
    {
      label: "包装版本",
      value: "新旧包装随机发货，瓶身与纸盒外观以实物为准",
    },
    { label: "官方定价", value: "¥550.00" },
  ],
  usage:
    "早晚洁面、柔肤水、精华之后，取适量本品，在面部及颈部以向上推抹方式轻柔抹匀。面霜放在护肤流程的最后一步，日间使用后请搭配防晒。用量以个人习惯为准，首次使用可先在耳后小面积试用。",
  storage:
    "于干燥阴凉处储存，避免阳光直射。使用后请盖紧瓶盖，并请于包装标注日期前使用。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。对本品任何成分过敏者慎用，初次使用建议先在耳后小面积试用。",
  suitableFor:
    "官方资料建议 25 岁以上人群使用，各种肤质均可使用；适合关注细纹、干燥、松弛与初老状态的日常护肤人群。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；产品性状发生改变时请勿使用。",
  skus: [
    {
      id: "amway-artistry-renewing-cream-40525-50g",
      name: "50g 正装",
      subtitle: "三段御龄 · 双分子玻尿酸",
      priceCny: 550,
      netContentText: "50g",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40525",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};
