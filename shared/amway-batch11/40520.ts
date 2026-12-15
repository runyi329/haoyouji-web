import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40520_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40520";

export const amwayProduct40520: AmwayProduct = {
  key: "amway-product-40520",
  skuCode: "40520",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "美肤护理",
  name: "雅姿保湿水凝霜",
  shortName: "保湿水凝霜",
  subtitle: "清爽果冻质地，作为护肤最后一步补水保湿",
  description:
    "雅姿保湿水凝霜为50g面霜，官方商品资料标注长效保湿，详情图呈现清透水绿色凝霜质地。介绍中提及蓝色龙舌兰提取物、玻尿酸钠、水解米糠蛋白及雅姿特色复配成分；适合在早晚护肤的最后一步使用。参考价格350元。具体成分、用法与包装信息以到货产品标示为准。",
  priceCny: 350,
  officialPriceCny: 350,
  salesText: "官网参考销量 5,732",
  collectionCount: 0,
  badges: ["50g 单瓶", "长效保湿", "清爽凝霜质地"],
  galleryMode: "product",
  theme: {
    forest: "#087d83",
    forestDeep: "#07545b",
    green: "#17aeb1",
    greenSoft: "#e5f8f7",
    heroBg: "#effbfa",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40520_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40520_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40520_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "雅姿日常保湿",
    title: "轻盈凝霜，融入早晚护肤",
    description:
      "清透的水绿色凝霜包装与银色旋盖罐是这款面霜的视觉特点。按官方详情页说明，可在晨间或夜间作为护肤最后一步使用。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "保湿锁水护理",
      description:
        "官方商品图以长效保湿、补水锁水为产品介绍重点，并标注24小时保湿相关信息。实际肤感与效果因人而异。",
    },
    {
      icon: "sparkles",
      title: "清爽果冻质地",
      description:
        "详情图展示半透明水润的凝霜外观，并描述清爽不黏腻、吸收快的使用感；个人感受可能不同。",
    },
    {
      icon: "leaf",
      title: "官方介绍的特色成分",
      description:
        "商品详情图提及蓝色龙舌兰提取物、玻尿酸钠、水解米糠蛋白，以及针叶樱桃、黑莓与雏菊相关复配信息；完整配方与成分排序以包装标示为准。",
    },
    {
      icon: "shield",
      title: "日常护肤末步",
      description:
        "官方问答说明可于早晚使用，并将面霜安排在护肤最后一步；与其他产品搭配时可按个人护理习惯调整。",
    },
  ],
  story: {
    kicker: "护肤日常",
    title: "在护肤最后一步，添一层清润保湿",
    description:
      "完成日常清洁与前序护肤后，取适量水凝霜轻柔涂抹于面部，作为晨间或夜间护理的最后一步。清爽凝霜质地适合希望在保湿护理中减少厚重感的人；使用感受因人而异。",
    note:
      "本商品为雅姿保湿水凝霜单品，规格50g；详情图展示为水绿色罐身搭配银色旋盖，商品图另有新旧外盒包装展示并说明随机发货。图片中的其他雅姿护肤品、成分示意、模特及搭配产品均不属于本商品。外盒与标签具体信息以实际收到的包装为准。",
    captionLabel: "官方商品资料",
    captionNote:
      "商品信息核对自安利云购官方商品页资料及本 SKU 的官方商品图、详情长图；官方核验日期为2026年12月16日。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "产品信息与特色介绍",
    unit: "单瓶 50g",
    note:
      "本品为护肤用面霜，不适用营养成分表。下列特色成分和产品描述据官方商品详情图整理，不代表完整配方或成分含量；请以实物包装标示为准。",
    items: [
      {
        label: "产品类型",
        value: "保湿面霜／水凝霜",
        note: "官方 SKU 名称标注为保湿面霜",
      },
      {
        label: "净含量",
        value: "50g",
        note: "官方商品规格及目录资料",
      },
      {
        label: "质地描述",
        value: "清爽凝霜",
        note: "官方详情图展示果冻质地并描述清爽不黏腻",
      },
      {
        label: "特色成分介绍",
        value: "蓝色龙舌兰提取物、玻尿酸钠、水解米糠蛋白",
        note: "详情图展示的成分介绍；完整成分表以包装标示为准",
      },
      {
        label: "其他详情图所示特色",
        value: "针叶樱桃、黑莓与雏菊复配；奇亚籽相关成分",
        note: "官方详情图的产品介绍内容，不据此推断具体含量或适用效果",
      },
      {
        label: "包装形式",
        value: "罐装，银色旋盖；外盒新旧包装随机发货",
        note: "外观据官方商品图与包装展示图整理，实物可能因包装更新略有不同",
      },
      {
        label: "备案信息",
        value: "粤G妆网备字2021108439",
        note: "官方商品资料所列备案号",
      },
    ],
  },
  specs: [
    { label: "商品编号", value: "40520" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®保湿水凝霜[保湿面霜]" },
    { label: "产品类别", value: "保湿面霜" },
    { label: "净含量", value: "50g" },
    { label: "包装形式", value: "罐装；银色旋盖，外盒新旧包装随机发货" },
    { label: "参考价格", value: "人民币350元" },
    { label: "产品备案号", value: "粤G妆网备字2021108439" },
    {
      label: "特色成分信息",
      value:
        "官方详情图提及蓝色龙舌兰提取物、玻尿酸钠、水解米糠蛋白及其他植物成分；完整成分及含量以包装标示为准",
    },
    { label: "使用时间", value: "官方问答说明早晚均可使用" },
  ],
  notice: {
    kicker: "使用前须知",
    title: "规格、包装与使用提示",
    description:
      "本商品为50g雅姿保湿水凝霜单品，官方参考价格350元。详情页展示新旧外盒并注明随机发货，请以收到的实物包装为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么保存",
    warningTitle: "注意事项",
  },
  closing: {
    kicker: "日常保湿护理",
    title: "一罐水凝霜，接上早晚护肤的最后一步",
    description:
      "50g罐装面霜，官方建议可早晚使用。薄涂或按个人肤感取适量，使用中如有不适请停止使用并查看包装提示。",
  },
  usage:
    "官方详情问答说明本品早晚均可使用，可在护肤最后一步涂抹于面部。清洁并完成前序护肤后，取适量轻柔均匀涂开；具体用量及注意事项请依实物包装说明。",
  storage:
    "本次可读的官方资料图片未清楚显示完整保存条件，请以产品外盒或容器上的保存标示为准；使用后盖紧瓶盖并妥善放置。",
  warning:
    "本次可读的官方资料未显示专门的不适宜人群或完整安全提示，不作额外推断。初次使用或肌肤较敏感者可先按包装建议谨慎使用；如出现不适，请停止使用并按包装提示处理。避免误入眼睛；具体注意事项以实物标签为准。",
  suitableFor:
    "希望在晨间或夜间护肤最后一步使用保湿面霜、偏好凝霜质地的消费者。不同肤质与个人感受可能不同，建议结合自身肤况和产品包装说明选择。",
  notSuitableFor:
    "官方资料未标明专门的不适宜人群。对产品成分已知敏感者应先核对包装成分表；如使用后感到不适，请停止使用。",
  skus: [
    {
      id: "amway-product-40520-50g",
      name: "50g 单瓶装",
      subtitle: "雅姿保湿水凝霜",
      priceCny: 350,
      netContentText: "50g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40520",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};
