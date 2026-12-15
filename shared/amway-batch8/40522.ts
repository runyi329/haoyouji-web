import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40522_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40522";

export const amwayProduct40522: AmwayProduct = {
  key: "amway-product-40522",
  skuCode: "40522",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "基础护理",
  name: "雅姿焕活洁面乳",
  shortName: "焕活洁面乳",
  subtitle: "氨基酸表活，洁净不紧绷",
  description:
    "以椰油酰甘氨酸钠、椰油酰基丙氨酸TEA盐等氨基酸衍生物为清洁体系，加水揉搓出绵密泡沫，温和带走面部多余油脂与污垢；配方中加入甘油、库拉索芦荟叶汁与紫苏叶提取物，洗后肌肤净澈不紧绷。作为早晚护肤的第一步，在卸妆之后、柔肤水之前使用。",
  priceCny: 299,
  officialPriceCny: 299,
  salesText: "已售 4,842",
  collectionCount: 1242,
  badges: ["氨基酸表活", "云感泡沫", "洁净不紧绷"],
  galleryMode: "poster",
  theme: {
    forest: "#0f5f66",
    forestDeep: "#093f45",
    green: "#1f8f8f",
    greenSoft: "#ddf1ef",
    heroBg: "#f3fbfa",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40522_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_40522_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40522_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40522_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "温和，是洁面的第一步",
    description:
      "把每天两次的清洁做得轻一点：氨基酸衍生物起泡，绵密泡沫带走多余油脂与污垢，甘油与芦荟、紫苏复合物留住肌肤原本的润泽。",
  },
  highlights: [
    {
      icon: "flask",
      title: "氨基酸衍生物表活",
      description:
        "清洁体系取自成分表中的椰油酰甘氨酸钠与椰油酰基丙氨酸TEA盐，泡沫细腻，温和带走面部多余油脂与污垢。",
    },
    {
      icon: "droplets",
      title: "云感泡沫，洁净不紧绷",
      description:
        "取适量加水揉搓，即可起出绵密泡沫；配方中的甘油帮助肌肤保持水分，洗后净澈，不干不紧。",
    },
    {
      icon: "leaf",
      title: "芦荟与紫苏，舒缓润养",
      description:
        "库拉索芦荟叶汁搭配紫苏叶提取物，舒缓润泽；另含雅姿研发的宏邦奇亚白奇亚籽提取物与三重浆果发酵成分。",
    },
  ],
  story: {
    kicker: "FIRST STEP",
    title: "早上第一步，先把脸洗干净",
    description:
      "温水打湿面部，挤适量洁面乳在掌心，加几滴水揉出泡沫，从两颊、额头到鼻翼轻轻打圈，再用清水冲净。泡沫绵密，冲水后皮肤摸起来是滑的，不紧绷。",
    note: "洁面放在卸妆之后、柔肤水之前，是雅姿推荐护肤步骤里的清洁环节。125g 一支，早晚各一次，用量按个人习惯；洗后接着用柔肤水、精华与面霜，日常流程就完整了。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & USE",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "成分、用法与数据整理自官方详情页；受试者问卷为 158 名 18–55 岁女性每日使用 2 次、连续 4 周后的评价，效果因人而异；完整成分与包装版本以实物标示为准。",
    items: [
      {
        label: "清洁体系",
        value: "氨基酸衍生物",
        note: "椰油酰甘氨酸钠、椰油酰基丙氨酸TEA盐",
      },
      {
        label: "泡沫质地",
        value: "云感泡沫",
        note: "加水揉搓出绵密泡沫，温和带走多余油脂与污垢",
      },
      {
        label: "保湿成分",
        value: "甘油",
        note: "帮助肌肤保持水分，洗后净澈不紧绷",
      },
      {
        label: "舒缓成分",
        value: "库拉索芦荟 + 紫苏",
        note: "芦荟叶汁与紫苏叶提取物复配",
      },
      {
        label: "植萃成分",
        value: "宏邦奇亚白奇亚籽",
        note: "雅姿研发的美国专利奇亚籽品种，经微脂囊技术处理",
      },
      {
        label: "净含量",
        value: "125g",
        note: "单支装，早晚各使用一次",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "RENEW, EVERY DAY",
    title: "把温和清洁，留作每天的第一步。",
    description:
      "早晚各一次，用绵密泡沫洗净多余油脂与污垢，再交给柔肤水、精华与面霜。",
  },
  specs: [
    { label: "商品编号", value: "40522" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿焕活洁面乳（RENEWING FOAMING CLEANSER）" },
    { label: "净含量", value: "125g/支" },
    { label: "产品类型", value: "洁面乳（氨基酸表活泡沫洁面）" },
    {
      label: "主要成分",
      value:
        "甘油、水、椰油酰甘氨酸钠、1,3-丙二醇、椰油酰基丙氨酸TEA盐、柠檬酸、苯氧乙醇、透明质酸钠、库拉索芦荟（ALOE BARBADENSIS）叶汁、紫苏（PERILLA OCYMOIDES）叶提取物、西班牙鼠尾草（SALVIA HISPANICA）籽油、枸杞（LYCIUM CHINENSE）果提取物、狭叶越桔（VACCINIUM ANGUSTIFOLIUM）果提取物、大果越桔（VACCINIUM MACROCARPON）果提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "用温水湿润肌肤后，取适量本品于掌心，加适量水揉搓出泡沫，轻轻按摩整个脸部，然后清洗干净",
    },
    {
      label: "使用顺序",
      value: "卸妆之后、柔肤水之前使用；早晚各一次",
    },
    { label: "保存方法", value: "于干燥阴凉处保存，避免阳光直射" },
    { label: "产品标准号", value: "Q/ALZG 23（以包装标示为准）" },
    {
      label: "产品执行的标准编号",
      value: "粤G妆网备字2021057328（以包装标示为准）",
    },
    { label: "生产许可证号", value: "粤妆 20160506（以包装标示为准）" },
    {
      label: "包装版本",
      value: "新旧包装随机发货，瓶身与纸盒外观以实物为准",
    },
    { label: "官方定价", value: "¥299.00" },
  ],
  usage:
    "用温水湿润肌肤后，取适量本品于掌心，加适量水揉搓出泡沫，轻轻按摩整个脸部，然后清洗干净。早晚各一次，建议在卸妆之后、柔肤水之前使用；洗后搭配雅姿柔肤水、精华与面霜，构成完整的日常护肤流程。",
  storage:
    "于干燥阴凉处保存，避免阳光直射。使用后请盖紧瓶盖，并请于包装标注日期前使用。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。对本品任何成分过敏者慎用，初次使用建议先在耳后小面积试用。",
  suitableFor:
    "官方说明多种肤质均可使用；适合干性肌肤及在意洁面后紧绷感的日常护肤人群，早晚清洁均可。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；产品性状发生改变时请勿使用。",
  skus: [
    {
      id: "amway-artistry-renewing-cleanser-40522-125g",
      name: "125g 正装",
      subtitle: "氨基酸表活 · 云感泡沫",
      priceCny: 299,
      netContentText: "125g",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40522",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};
