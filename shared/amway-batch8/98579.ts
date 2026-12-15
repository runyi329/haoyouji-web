import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_98579_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/98579";

export const amwayProduct98579: AmwayProduct = {
  key: "amway-product-98579",
  skuCode: "98579",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精华",
  name: "雅姿玻尿酸钠维C多效精华液体验装5盒",
  shortName: "小橘灯体验装",
  subtitle: "鲜存10%维C，一盒三支",
  description:
    "以 72mg 维生素C粉与 0.65mL 玻尿酸钠精华液现混现用，混合后维C浓度为 10%，再搭配三重玻尿酸钠、二重胜肽与宏邦奇亚白奇亚籽。体验装每盒 3 支、共 5 盒，早晚清洁调理后涂抹全脸，适合想先试肤感再决定是否换正装的人。",
  priceCny: 580,
  officialPriceCny: 580,
  salesText: "已售 81",
  collectionCount: 283,
  badges: ["10%维C", "三重玻尿酸", "2重胜肽"],
  galleryMode: "poster",
  theme: {
    forest: "#7a3e12",
    forestDeep: "#43220a",
    green: "#e07a1f",
    greenSoft: "#fbe9d6",
    heroBg: "#fff9f3",
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_98579_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 20 },
    (_, index) =>
      `${AMWAY_98579_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_98579_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_98579_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一支一激活，四步现混",
    description:
      "维生素C粉封在瓶底，玻尿酸钠精华液装在上部，拉开、推动、摇匀、折断，四步得到一支新鲜的 10% 维C 精华；一盒三支，五盒正好是一段完整的体验。",
  },
  highlights: [
    {
      icon: "flask",
      title: "10% 精纯左旋维C",
      description:
        "每支含 72mg 维生素C粉，与 0.65mL 玻尿酸钠精华液混合后浓度为 10%；官方体外测试中，其自由基清除率为雅姿玻尿酸维C双效精华液的 2.42 倍。",
    },
    {
      icon: "droplets",
      title: "三重玻尿酸钠",
      description:
        "透明质酸钠（两种分子量）与水解透明质酸钠分层搭配：大分子润泽干纹、让表皮平滑，中分子充盈饱满，微分子深透肌底。",
    },
    {
      icon: "package",
      title: "鲜存安瓶，一盒三支",
      description:
        "粉液分开封存，激活后现混现用；早晚清洁和调理后涂抹全脸，每支建议分 2–3 次用完，开封后 2 天内用完。",
    },
  ],
  story: {
    kicker: "LITTLE ORANGE LAMP",
    title: "像点亮一盏小灯",
    description:
      "洗漱完，从灰色小盒里取出一支橙色安瓶。拉开底部拉环，把瓶底的白色粉末推入上方的液体，轻轻摇晃，液体渐渐变得清透；折断瓶头，倒出适量在掌心抹开，再按压上脸。",
    note: "官方资料把这支产品称作“小橘灯精华”：10% 精纯维C 负责抗氧与焕亮，三重玻尿酸钠负责保湿，二重胜肽与宏邦奇亚白奇亚籽分别照顾纹路与屏障。体验装是 5 个独立小盒、每盒 3 支，出差或旅行时可以只带一盒；先试肤感，再决定是否换成正装。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "配方、含量与试验信息整理自官方产品详情页；具体成分与包装版本以实物标示为准。",
    items: [
      {
        label: "核心成分",
        value: "10% 精纯左旋维C",
        note: "72mg 维生素C粉与 0.65mL 精华液混合后的浓度",
      },
      {
        label: "保湿体系",
        value: "三重玻尿酸钠",
        note: "透明质酸钠（两种分子量）+ 水解透明质酸钠",
      },
      {
        label: "紧致成分",
        value: "2 重胜肽",
        note: "乙酰基八肽-3、二肽二氨基丁酰苄基酰胺二乙酸盐",
      },
      {
        label: "抗氧组合",
        value: "4 大抗氧成分",
        note: "10%维C、抗氧肌活酵素、针叶樱桃精萃、人参根提取物",
      },
      {
        label: "净含量",
        value: "72mg×3 + 0.65mL×3 / 盒",
        note: "5 盒共 15 支，维生素C粉与玻尿酸钠精华液分装",
      },
      {
        label: "开封后使用",
        value: "2 天内用完",
        note: "每支可分 2–3 次，每天早晚各一次",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "激活步骤、使用顺序、保存条件与注意事项，下单前建议先确认。",
    usageTitle: "怎么激活与使用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LITTLE ORANGE LAMP",
    title: "先试五盒，再决定要不要常备。",
    description:
      "一盒三支，拉开、推动、摇匀、折断，把新鲜的 10% 维C 留在每天的早晚护肤里。",
  },
  specs: [
    { label: "商品编号", value: "98579" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿玻尿酸钠维C多效精华液体验装5盒" },
    {
      label: "净含量",
      value:
        "维生素C粉 72mg×3 + 玻尿酸钠精华液 0.65mL×3（每盒，共 5 盒，合计 15 支）",
    },
    {
      label: "产品类型",
      value: "面部精华液（双剂型：维生素C粉 + 玻尿酸钠精华液）",
    },
    {
      label: "主要成分",
      value:
        "抗坏血酸（维生素C）；水、透明质酸钠、水解透明质酸钠、泛醇、甘草酸二钾、人参根提取物、乙酰基八肽-3、二肽二氨基丁酰苄基酰胺二乙酸盐、西班牙鼠尾草籽油等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "拉开瓶底拉环，推动瓶底使粉体落入上部液体，摇匀后折断瓶头倒出；早晚清洁和调理后涂抹全脸",
    },
    {
      label: "使用期限",
      value: "每支开封后 2 天内用完；未开封保质期 3 年",
    },
    {
      label: "保存方法",
      value: "低温避光保存；混合前不可冷冻，混合后放入冰箱冷藏室",
    },
    { label: "备案人", value: "安利（中国）日用品有限公司" },
    {
      label: "生产企业",
      value: "中山中研化妆品有限公司（生产许可证号 粤妆20160510）",
    },
    { label: "官方定价", value: "¥580.00" },
  ],
  usage:
    "早晚清洁和调理后使用：拉开瓶底拉环，推动瓶底让维生素C粉落入上部液体，轻轻摇晃至充分混合，再折断瓶头倒出。取适量涂抹于全脸，每支建议分 2–3 次、平均分配每次用量，每天早晚各一次，开封后 2 天内用完。",
  storage:
    "未激活时低温避光保存，不可冷冻；激活后放入冰箱冷藏室保存，并在 2 天内用完。精华液由透明逐渐变黄，是维生素C受温度、光照影响的正常变化，轻微变黄不影响使用；变为深褐色时请勿使用。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。维生素C激活后会逐渐变黄，深褐色时不可使用。请置于儿童不易触及处。",
  suitableFor:
    "官方资料显示适用于各类肤质，适合关注肌肤暗沉、干燥、细纹与松弛，想先体验小橘灯精华的人群。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；精华液变为深褐色时请勿使用。",
  skus: [
    {
      id: "amway-artistry-vitc-serum-98579-5box",
      name: "5 盒体验装（每盒 3 支）",
      subtitle: "共 15 支 · 每支 72mg 维C粉 + 0.65mL 精华液",
      priceCny: 580,
      netContentText: "维生素C粉 72mg×3 + 玻尿酸钠精华液 0.65mL×3 / 盒 × 5 盒",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=98579",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};
