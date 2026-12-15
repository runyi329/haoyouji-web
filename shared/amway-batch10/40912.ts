import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40912_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40912";

export const amwayProduct40912: AmwayProduct = {
  key: "amway-product-40912",
  skuCode: "40912",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面部护理",
  name: "雅姿®保湿方案套装",
  shortName: "保湿方案套装",
  subtitle: "洁面、调理、保湿，三步基础护理",
  description:
    "雅姿®保湿方案套装包含雅姿®保湿洁面慕斯145ml、雅姿®保湿柔肤水200ml、雅姿®保湿水凝霜50g，按洁面、调理、保湿三步组成基础护肤套装。使用顺序、用量与贮存要求以各单品实际包装标示为准。",
  priceCny: 780,
  officialPriceCny: 780,
  salesText: "官网参考销量：3136 件",
  collectionCount: 0,
  badges: ["三步基础护理", "白奇亚籽植物精萃", "145ml + 200ml + 50g"],
  galleryMode: "product",
  theme: {
    forest: "#174f50",
    forestDeep: "#10383d",
    green: "#218c8c",
    greenSoft: "#e0f2f0",
    heroBg: "#f1f8f7",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40912_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_40912_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40912_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "THREE-STEP HYDRATION",
    title: "三件套装，把基础护理按顺序展开",
    description:
      "从洁面到柔肤水，再到水凝霜，三步分别对应清洁、调理与保湿；各单品包装标示的特色组合各不相同。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "氨基酸衍生物 + 紫苏",
      description:
        "145ml 雅姿®保湿洁面慕斯，包装标示特色组合为氨基酸衍生物与紫苏；揉出泡沫清洁面部后，冲洗干净再进行后续护理。",
    },
    {
      icon: "droplets",
      title: "益生元 + 甘草",
      description:
        "200ml 雅姿®保湿柔肤水，包装标示特色组合为益生元与甘草；洁面后取适量于掌心，轻拍面部及颈部，避开眼周。",
    },
    {
      icon: "package",
      title: "酵母提取物 + 水解米糠蛋白",
      description:
        "50g 雅姿®保湿水凝霜，包装标示特色组合为酵母提取物与水解米糠蛋白；在柔肤水之后取适量，沿面部及颈部向上涂抹至吸收。",
    },
  ],
  story: {
    kicker: "YOUR SKINCARE ROUTINE",
    title: "把保湿护理，按三步展开",
    description:
      "先洁面，再使用柔肤水，随后涂上水凝霜。套装包含三款完整单品，让护理顺序简单清晰，用量仍以包装标示为准。",
    note:
      "本套装由保湿洁面慕斯145ml、保湿柔肤水200ml与保湿水凝霜50g组成，不拆分或增加规格中未列明的产品。详情资料同时展示不同包装版本，实际外观与标签请以到货实物为准。",
    captionLabel: "官方产品资料",
    captionNote:
      "以下图文整理自安利云购官方商品页，已查看真实包装与详情长图；具体成分、用量及包装版本以到货实物标示为准。",
  },
  facts: {
    kicker: "SET CONTENTS",
    title: "套装组成与标示",
    unit: "3 件单品",
    note:
      "本品为护肤套装，不是食品，无营养成分表。以下内容整理自真实包装标签；特色成分已核对，完整配料、配方排序与包装版本以到货实物标示为准。",
    items: [
      {
        label: "洁面慕斯",
        value: "145ml",
        note: "雅姿®保湿洁面慕斯；包装标示特色组合：氨基酸衍生物 + 紫苏",
      },
      {
        label: "柔肤水",
        value: "200ml",
        note: "雅姿®保湿柔肤水；包装标示特色组合：益生元 + 甘草",
      },
      {
        label: "水凝霜",
        value: "50g",
        note: "雅姿®保湿水凝霜；包装标示特色组合：酵母提取物 + 水解米糠蛋白",
      },
      {
        label: "产品类型",
        value: "护肤套装",
        note: "洁面、调理与保湿三步日常护理；非食品，无营养表数值及单位",
      },
      {
        label: "产品执行的标准编号",
        value: "2021108438 / 2021108436 / 2021108439",
        note: "分别对应洁面慕斯、柔肤水与水凝霜，完整编号以各单品包装标示为准",
      },
      {
        label: "完整配料",
        value: "见单品包装标示",
        note: "不将其他雅姿产品的成分、功效或使用要求套用于本套装",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU USE",
    title: "三步护理，先确认使用要求",
    description:
      "按洁面、柔肤水、水凝霜的顺序使用，具体用量以包装标示为准；敏感肌肤建议先做局部测试。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用前注意",
  },
  closing: {
    kicker: "A SIMPLE HYDRATING RITUAL",
    title: "清洁、调理、保湿，一套三步。",
    description:
      "从包装标示的用量开始，把套装里的每件单品按顺序用上，组成自己的日常基础护理。",
  },
  specs: [
    { label: "商品编号", value: "40912" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®保湿方案套装" },
    {
      label: "套装组成",
      value: "保湿洁面慕斯145ml；保湿柔肤水200ml；保湿水凝霜50g",
    },
    { label: "产品类型", value: "护肤套装（日常护肤用品，非食品）" },
    {
      label: "主要成分",
      value:
        "洁面慕斯：氨基酸衍生物、紫苏等；柔肤水：益生元、甘草等；水凝霜：酵母提取物、水解米糠蛋白等。完整配料及排序以包装标示为准",
    },
    {
      label: "使用说明",
      value: "先洁面，再用柔肤水，随后使用水凝霜；用量以各单品包装标示为准",
    },
    { label: "保存方法", value: "阴凉干燥处，避免高温及阳光直射" },
    {
      label: "产品执行的标准编号",
      value:
        "洁面慕斯：粤G妆网备字2021108438；柔肤水：粤G妆网备字2021108436；水凝霜：粤G妆网备字2021108439",
    },
    {
      label: "不适宜人群",
      value: "包装未标示特定年龄、孕期或哺乳期禁忌；敏感肌肤建议先做局部测试",
    },
    { label: "包装说明", value: "存在不同包装版本，实际外观与标签以到货实物为准" },
    { label: "官方定价", value: "¥780.00" },
  ],
  usage:
    "按洁面慕斯、柔肤水、水凝霜的顺序使用。洁面慕斯：湿润手部及面部后，取适量于掌心揉出泡沫，清洁整个面部，随后冲洗干净。柔肤水：洁面后取适量于掌心，轻拍面部及颈部，避开眼周，或按单品包装标示配合化妆棉使用。水凝霜：柔肤水之后取适量，沿面部及颈部向上涂抹至柔顺均匀。具体用量以各单品包装标示为准。",
  storage:
    "包装标示：请置于阴凉干燥处，避免高温及阳光直射。开封后使用期限包装未标示；具体开封使用要求以各单品包装标示为准。",
  warning:
    "本品为日常护肤用品，不能代替药物治疗。包装未标示特定年龄、孕期或哺乳期禁忌，这并不表示所有人群均无使用风险。敏感肌肤或首次使用者建议先做局部测试；若出现红肿、瘙痒、刺痛等不适，请停止使用，必要时咨询医生。避免产品进入眼睛，使用后保持容器清洁。",
  suitableFor:
    "需要按洁面、调理与基础保湿三步完成日常护理，并愿意遵循各单品包装使用要求的人群；包装未标示特定年龄限制。",
  notSuitableFor:
    "包装未标示特定不适宜人群；实际使用前仍需确认自身肤质与成分耐受性，出现皮肤不适时请停止使用，必要时咨询医生。",
  skus: [
    {
      id: "amway-product-40912-set",
      name: "保湿洁面慕斯145ml + 保湿柔肤水200ml + 保湿水凝霜50g",
      subtitle: "雅姿®保湿方案套装 · 三件基础护理套装",
      priceCny: 780,
      netContentText: "145ml + 200ml + 50g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40912",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};
