import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40370_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40370";

export const amwayProduct40370: AmwayProduct = {
  key: "amway-product-40370",
  skuCode: "40370",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "美肤护理 · 精华",
  name: "雅姿复合果酸活肤精华液",
  shortName: "复合果酸活肤精华",
  subtitle: "天然果酸细腻焕肤，日常护肤中的精华一步",
  description:
    "雅姿复合果酸活肤精华液，30毫升单瓶装。官方图文介绍复合果酸配方，并标注甘蔗、茶叶、苹果及柑橘类水果来源的果酸；同时提及燕麦精华、针叶樱桃精粹及保湿脂类基质。质地与效果因人而异，请按个人肤况循序使用；完整配方和使用说明以实物包装为准。",
  priceCny: 430,
  officialPriceCny: 430,
  salesText: "官网参考销量 1,536",
  collectionCount: 0,
  badges: ["30毫升单瓶", "复合果酸配方", "雅姿精华"],
  galleryMode: "product",
  theme: {
    forest: "#9b6c18",
    forestDeep: "#593b12",
    green: "#c1943b",
    greenSoft: "#fbf2df",
    heroBg: "#fffaf0",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40370_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40370_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40370_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "雅姿护肤",
    title: "把精华这一步，融入每日护肤顺序",
    description:
      "白色瓶身搭配金色细节，30毫升单瓶精华。官方图文将其定位为洁面、柔肤水及肌底液之后，眼霜和面霜之前使用的护肤步骤。",
  },
  highlights: [
    {
      icon: "flask",
      title: "复合果酸配方",
      description:
        "官方图文标注甘蔗、茶叶、苹果及柑橘类水果等来源的果酸，并提到复配乳酸；此处为商品资料描述，不代表医疗功效。",
    },
    {
      icon: "leaf",
      title: "配方中的植萃信息",
      description:
        "官方详情图另标注燕麦精华与针叶樱桃精粹。完整成分名称、排序及含量请以实物包装配料表为准。",
    },
    {
      icon: "droplets",
      title: "护肤流程中的精华步骤",
      description:
        "详情图将精华置于洁面、柔肤水和肌底液之后、眼霜与面霜之前；白天护肤流程还标示防晒步骤。",
    },
  ],
  story: {
    kicker: "日常护肤",
    title: "洁面之后，按顺序加入精华",
    description:
      "官方示意的日间顺序为卸妆、洁面、柔肤水、肌底液、精华、眼霜、面霜或乳液，之后使用防晒；夜间流程使用至面霜或乳液。结合个人肤况与实物标签安排使用。",
    note:
      "本商品为 SKU 40370 雅姿复合果酸活肤精华液，规格为净含量30毫升、单瓶；不含详情图中搭配展示的面霜、防晒产品或其他护肤品。官方包装图注明新旧包装随机发货，实际包装以收到的商品为准。",
    captionLabel: "官方商品资料",
    captionNote:
      "产品信息与详情图文依据安利云购官方商品资料整理，核验日期为2026年12月16日。详情图中的测试描述为其所述测试结果，实际体验因人而异；包装、配方及使用要求以到货实物标示为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "商品信息与配方要点",
    unit: "单瓶 30毫升",
    note:
      "本品为护肤精华，不适用营养成分表。下列配方信息来自官方详情图的文字标注，不替代完整配料表；配料名称、含量与备案信息以商品包装为准。",
    items: [
      {
        label: "净含量",
        value: "30毫升",
        note: "官方 SKU 规格及包装图标注；单瓶装",
      },
      {
        label: "产品类别",
        value: "面部精华液",
        note: "官方商品类目为美肤护理、精华",
      },
      {
        label: "配方类型",
        value: "复合果酸配方",
        note: "详情图提及天然来源果酸及复配乳酸",
      },
      {
        label: "详情图标注的果酸来源",
        value: "甘蔗、茶叶、苹果及柑橘类水果",
        note: "图文列示原料来源；具体成分及含量以包装配料表为准",
      },
      {
        label: "其他详情图标注",
        value: "燕麦精华、针叶樱桃精粹、保湿脂类基质",
        note: "按官方详情图用语概述，不据此推断配料浓度",
      },
      {
        label: "建议流程位置",
        value: "柔肤水、肌底液之后，眼霜及面霜之前",
        note: "详情图所示护肤步骤；具体按个人习惯及包装说明使用",
      },
      {
        label: "产品备案信息",
        value: "粤G妆网备字 2024001447",
        note: "官方 SKU 商品资料所列备案号",
      },
    ],
  },
  specs: [
    { label: "商品编号", value: "40370" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿复合果酸活肤精华液" },
    { label: "净含量", value: "30毫升" },
    { label: "包装规格", value: "单瓶装；新旧包装随机发货" },
    { label: "商品类别", value: "美肤护理 · 精华" },
    { label: "官方参考价格", value: "人民币430元" },
    { label: "产品备案号", value: "粤G妆网备字 2024001447" },
    {
      label: "配方信息",
      value:
        "官方详情图提及甘蔗、茶叶、苹果及柑橘类水果来源的果酸、复配乳酸、燕麦精华、针叶樱桃精粹及保湿脂类基质；完整配料表以包装标示为准",
    },
  ],
  notice: {
    kicker: "使用前须知",
    title: "了解顺序、肤况与包装信息",
    description:
      "这是一款含复合果酸的面部精华。首次使用及调整护肤步骤时，留意肌肤反应，具体按实物包装说明操作。",
    usageTitle: "怎么用",
    storageTitle: "怎么保存",
    warningTitle: "使用时留意",
  },
  closing: {
    kicker: "护肤精华",
    title: "30毫升一瓶，按护肤顺序使用",
    description:
      "洁面和基础护肤之后加入精华步骤。白天配合防晒；请依包装说明与个人肤况使用，实际感受因人而异。",
  },
  usage:
    "洁面后按日常护肤顺序使用。官方步骤图示为：柔肤水、肌底液之后涂用精华，再使用眼霜与面霜或乳液；日间护肤最后做好防晒。详情图建议早晚各一次，并介绍连续使用的步骤；首次使用请从少量、低频开始并观察肌肤反应。避免与其他去角质功效产品混搭；如有不适，停止使用。若包装说明与此处不同，以实物包装为准。",
  storage:
    "请按商品包装所示储存条件保存，盖紧瓶盖并置于儿童不易触及处；避免不当存放。当前可核对资料未清晰提供具体温度或避光要求，详细条件以实物包装标示为准。",
  warning:
    "使用前确认皮肤没有伤口或明显过敏现象；详情图提示避免与其他去角质功效产品混搭，并建议白天做好防晒。首次使用或肤况敏感时先少量试用并观察反应；如出现不适，立即停止使用。避免接触眼睛；若不慎入眼，请按包装说明处理。当前资料未标示其他专门禁忌人群，不据此推断人人适用；有疑问可咨询专业人士。",
  suitableFor:
    "希望在日常面部护理中加入精华步骤，并愿意根据自身肤况观察与调整用法的成年人。具体适用性因人而异；首次使用宜先少量试用并参照包装说明。",
  notSuitableFor:
    "官方资料没有列出专门的不适宜人群。皮肤有伤口或明显过敏现象时，先不要使用；使用后若不适应立即停用。对产品成分有疑问或肤况特殊者，使用前咨询专业人士，并以包装说明为准。",
  skus: [
    {
      id: "amway-product-40370-30ml",
      name: "30毫升单瓶装",
      subtitle: "雅姿复合果酸活肤精华液",
      priceCny: 430,
      netContentText: "30毫升",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40370",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};
