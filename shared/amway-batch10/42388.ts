import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42388_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42388";

export const amwayProduct42388: AmwayProduct = {
  key: "amway-product-42388",
  skuCode: "42388",
  status: "preview",
  brand: "雅蜜",
  brandEn: "G&H",
  category: "身体护理",
  name: "雅蜜滋润身体乳-冬日限定版[冬日吨吨瓶]",
  shortName: "雅蜜冬日吨吨瓶",
  subtitle: "远离沙漠肌，润住整个冬天",
  description:
    "雅蜜滋润身体乳冬日限定版，1L按压式大容量包装，橙色瓶身搭配雪花图案。官方冬日图文介绍乳木果油、透明质酸钠、白奇亚籽油与神经酰胺NP等配方成分，为手、腿、背、腰、腹等身体区域提供日常身体护理选择。",
  priceCny: 258,
  officialPriceCny: 258,
  salesText: "已售 19,708（官网参考）",
  collectionCount: 0,
  badges: ["冬日限定", "1L大容量", "乳木果油", "白奇亚籽"],
  galleryMode: "poster",
  theme: {
    forest: "#6f4323",
    forestDeep: "#4a2a19",
    green: "#c77824",
    greenSoft: "#fae9d4",
    heroBg: "#fff9f2",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_42388_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_42388_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42388_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "YAMEI BODY CARE",
    title: "冬日大容量，把滋润留给全身",
    description:
      "1L按压包装，让日常涂抹更顺手；结合冬日图文介绍的植萃成分与身体护理步骤，给干燥季节留一瓶从容的滋润。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "1L按压式大容量",
      description:
        "冬日限定橙色瓶身搭配雪花图案与按压泵头，瓶身标示1L；官方用法涵盖手、腿、背、腰、腹五大身体区域。",
    },
    {
      icon: "leaf",
      title: "乳木果油与玻尿酸成分",
      description:
        "冬日图文介绍乳木果油与透明质酸钠；乳木果油在详情脚注中对应牛油果树果脂，具体成分名称及含量以包装标示为准。",
    },
    {
      icon: "flask",
      title: "白奇亚籽与神经酰胺NP",
      description:
        "冬日图文介绍白奇亚籽与神经酰胺NP双萃搭配。脚注列示西班牙鼠尾草籽油与来自橄榄油的神经酰胺NP；不将其表述为未经标示的添加浓度。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "沐浴之后，让冬日护理更从容",
    description:
      "按压取用，把滋润涂抹在需要照顾的身体区域；冬日限定包装，把1L大容量的日常护理做得更顺手。",
    note: "本品为雅蜜滋润身体乳冬日限定版，官方以“雅蜜冬日吨吨瓶”作为产品昵称。详情介绍1L容量、5+1速润用法及圆弧瓶底设计；余量不多时可轻叩瓶底，帮助乳液集中挤出。所见图文未展示完整背面标签，完整配方、禁忌与保存要求请以实物包装标示为准。",
    captionLabel: "官方商品资料与产品图",
    captionNote:
      "以下图片整理自安利云购官方商品页；部分画面注明使用AI技术，仅作产品展示，不替代实际包装或产品检测报告。",
  },
  facts: {
    kicker: "PRODUCT FACTS",
    title: "规格与配方信息",
    unit: "包装标示1L",
    note: "本品为身体护理产品，所见图文未列营养表，不引用食品营养数值。以下为标签或官方介绍明确列出的成分，并非完整配料表；添加量倍数不等于最终浓度，具体数值以包装标示为准。",
    items: [
      {
        label: "净含量",
        value: "1L",
        note: "官网产品规格与瓶身正面标示均为1L",
      },
      {
        label: "牛油果树果脂",
        value: "标示成分",
        note: "对应冬日图文中的乳木果油；脚注列示BUTYROSPERMUM PARKII果脂，含量以包装标示为准",
      },
      {
        label: "透明质酸钠",
        value: "标示成分",
        note: "冬日图文称玻尿酸；脚注将透明质酸钠说明为玻尿酸的钠盐形式，含量以包装标示为准",
      },
      {
        label: "西班牙鼠尾草籽油",
        value: "标示成分",
        note: "脚注列示SALVIA HISPANICA籽油，对应白奇亚籽；含量以包装标示为准",
      },
      {
        label: "神经酰胺NP",
        value: "标示成分",
        note: "官方详情脚注注为来源于橄榄油的神经酰胺NP，含量以包装标示为准",
      },
      {
        label: "乳木果油添加量",
        value: "旧款的3倍",
        note: "指与自身产品旧款相比的添加量倍数，非3%含量或3倍吸收率",
      },
      {
        label: "包装设计",
        value: "按压式吨吨瓶",
        note: "冬日雪花图案与圆弧瓶底；余量少时可轻叩瓶底，帮助乳液集中挤出",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU USE",
    title: "取用与保存提示",
    description:
      "用法按官方图文的涂抹步骤；所见图文未标示每日使用频次、完整禁忌与贮存条件，请先核对实物包装。",
    usageTitle: "怎么涂抹",
    storageTitle: "怎么保存",
    warningTitle: "使用前核对",
  },
  closing: {
    kicker: "A WARMER WINTER",
    title: "为冬日，留一瓶从容的滋润",
    description:
      "1L按压瓶，沐浴后按需涂抹；让手、腿、背、腰、腹的身体护理更顺手。",
  },
  specs: [
    { label: "商品编号", value: "42388" },
    { label: "品牌", value: "雅蜜 G&H" },
    {
      label: "产品名称",
      value: "雅蜜滋润身体乳-冬日限定版[冬日吨吨瓶]",
    },
    { label: "净含量", value: "1L" },
    {
      label: "产品类型",
      value: "身体护理产品（身体乳）；备案名称雅蜜滋润身体乳",
    },
    { label: "备案号", value: "粤G妆网备字2023112050" },
    {
      label: "标示成分",
      value:
        "牛油果树果脂（乳木果油）、透明质酸钠、西班牙鼠尾草籽油（白奇亚籽）、神经酰胺NP等；完整配料表以包装标示为准",
    },
    {
      label: "使用说明",
      value:
        "手、腿、背、腰、腹五大区域均匀涂抹，每区1–2泵；干燥部位叠加1层。每日使用频次未标示，请以包装标示为准",
    },
    {
      label: "保存方法",
      value: "所见图文未标示完整贮存条件，请以包装标示为准",
    },
    {
      label: "不适宜人群",
      value: "所见图文未标示，不代表无禁忌；请以包装标示及自身情况为准",
    },
    {
      label: "包装特点",
      value: "冬日限定橙色瓶身、雪花图案、圆弧瓶底与按压泵头",
    },
    { label: "官方定价", value: "¥258.00" },
  ],
  usage:
    "按官方详情“5+1速润法”涂抹：先在手、腿、背、腰、腹五大区域均匀涂抹，每区1–2泵；再在干燥部位叠加1层。所见图文未标示每日使用频次，不据此推定每日一次。",
  storage:
    "本品所见图文未标示完整贮存条件，请以包装标示为准。开封后按包装说明保存；使用中保持瓶口及泵头清洁，避免内容物受到污染。",
  warning:
    "本品所见图文未标示完整使用禁忌，不表示无禁忌。使用前请核对实物包装的成分及适用提示；仅按身体护理用途使用，若皮肤出现不适，请停止使用。",
  suitableFor:
    "希望为手、腿、背、腰、腹等身体区域做日常保湿护理的人群；具体适用年龄及使用限制以包装标示和自身情况为准。",
  notSuitableFor:
    "所见图文未标示不适宜人群或明确年龄限制，不代表无禁忌；完整使用限制请以实物包装标示为准。",
  skus: [
    {
      id: "amway-product-42388-1l",
      name: "1L冬日限定版",
      subtitle: "冬日吨吨瓶 · 按压式包装",
      priceCny: 258,
      netContentText: "1L",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42388",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};
