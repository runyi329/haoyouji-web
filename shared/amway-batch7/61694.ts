import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_61694_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/61694";

export const amwayPortableBottle61694: AmwayProduct = {
  key: "amway-portable-bottle-61694",
  skuCode: "61694",
  status: "preview",
  brand: "必速",
  brandEn: "PURSUE",
  category: "清洁工具",
  name: "必速便携瓶",
  shortName: "必速便携瓶",
  subtitle: "小瓶分装，随身轻一点",
  description:
    "25mL 的 PET 透明瓶身配 PP 翻盖，内径广口方便把必速®净手消毒凝胶分装进来，尖嘴瓶口便于控制每次用量，翻盖单手即可打开。瓶体柔软耐用、反复挤压不易变形，装进书包、随身包或行李箱都不占地方，适合上学、通勤与出行时随手取用。",
  priceCny: 4,
  officialPriceCny: 4,
  salesText: "已售 3,182",
  collectionCount: 5131,
  badges: ["25mL 便携", "PET 瓶身", "翻盖取用"],
  galleryMode: "poster",
  theme: {
    forest: "#165a6e",
    forestDeep: "#0c3947",
    green: "#3895ab",
    greenSoft: "#e2f2f6",
    heroBg: "#f7fcfd",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_61694_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_61694_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_61694_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_61694_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY PURSUE",
    title: "小瓶分装，把凝胶带在身边",
    description:
      "25mL 容量、广口分装、尖嘴控量与翻盖取用，四个细节组成一只随身携带瓶。",
  },
  highlights: [
    {
      icon: "package",
      title: "25mL 小瓶，随身不占地",
      description:
        "官方标示净含量 25 毫升，体形小巧，可放进书包侧袋、随身包或行李箱网袋；出门带一小瓶，比拎着大瓶轻松。",
    },
    {
      icon: "droplets",
      title: "广口进、尖嘴出，分装不撒漏",
      description:
        "内径广口设计，从必速®净手消毒凝胶泵瓶倒入时不易撒漏；尖嘴瓶口方便控制用量，减少浪费。",
    },
    {
      icon: "sparkles",
      title: "PET 瓶身配 PP 翻盖",
      description:
        "瓶身采用 PET 材质，柔软耐用，反复挤压不易变形；瓶盖为 PP 材质，翻盖式设计，单手即可打开取用。",
    },
  ],
  story: {
    kicker: "PACK LIGHT",
    title: "把大瓶留在家里，把小瓶带出门",
    description:
      "出门前在洗手台边翻开瓶盖，把 400mL 的必速®净手消毒凝胶沿广口慢慢倒进 25mL 的小瓶，合盖、擦净瓶口，塞进书包侧袋。地铁上、旅途里，单手翻开瓶盖，挤出一小段凝胶，搓完手再合上，包里的东西还是干的。",
    note: "便携瓶的意义是把使用场景从洗手台延伸到路上：容量小、翻盖密封、尖嘴控量，让分装这件事变得干净利落。它本身是空瓶容器，凝胶需要另配，官方说明用于内装必速®净手消毒凝胶。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "产品规格与细节",
    unit: "官方参数",
    note: "参数整理自官方详情长图与包装标示；官方页面未标注耐温范围与保质期，实际以包装标示为准。",
    items: [
      { label: "容量", value: "25mL", note: "官方标示净含量 25 毫升" },
      {
        label: "瓶身材质",
        value: "PET",
        note: "柔软耐用，反复挤压不易变形",
      },
      { label: "瓶盖材质", value: "PP", note: "翻盖式设计，单手可取用" },
      {
        label: "瓶口设计",
        value: "内径广口 + 尖嘴",
        note: "广口方便分装，尖嘴控制用量",
      },
      {
        label: "适配内容物",
        value: "必速®净手消毒凝胶",
        note: "官方说明用于内装该凝胶，请勿口服",
      },
      {
        label: "包装版本",
        value: "新老包装随机发货",
        note: "老包装深蓝盖，新包装浅蓝盖",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一只空瓶：分装方法、清洗存放与注意事项，使用前请先确认。",
    usageTitle: "怎么分装与取用",
    storageTitle: "怎么清洗与存放",
    warningTitle: "要注意什么",
  },
  closing: {
    kicker: "CARRY IT LIGHT",
    title: "把小瓶放进口袋，把从容带在路上。",
    description: "25mL 的分装，装得下一次出门的用量。",
  },
  specs: [
    { label: "商品编号", value: "61694" },
    { label: "品牌", value: "必速 PURSUE" },
    { label: "产品名称", value: "必速便携瓶" },
    { label: "净含量", value: "25 毫升（25mL）" },
    { label: "产品类型", value: "分装瓶（空瓶，不含内容物）" },
    { label: "瓶身材质", value: "PET" },
    { label: "瓶盖材质", value: "PP，翻盖式设计" },
    { label: "瓶口设计", value: "内径广口；瓶嘴为尖嘴" },
    { label: "容量标示", value: "瓶身标示 e 25mL" },
    {
      label: "适配产品",
      value: "用于内装必速®净手消毒凝胶；如需分装其他产品，请先确认与瓶身材质相容",
    },
    {
      label: "使用方法",
      value:
        "翻开瓶盖，将必速®净手消毒凝胶沿广口倒入瓶内，装至标示容量附近，合盖后擦净瓶身；取用时单手翻盖、轻挤瓶身，从尖嘴取用",
    },
    {
      label: "清洗方法",
      value:
        "换装前用清水冲洗瓶身与瓶盖，充分晾干后再注入；请勿用热水烫洗或强溶剂清洗，具体以包装标示为准",
    },
    {
      label: "保存方法",
      value:
        "合盖直立存放于随身包或阴凉干燥处，避免倒置、挤压、阳光直射与靠近热源",
    },
    {
      label: "耐温范围",
      value: "官方页面未标注，建议常温使用，避免装填过热液体；具体以包装标示为准",
    },
    { label: "产品责任单位", value: "安利（中国）日用品有限公司" },
    { label: "包装版本", value: "新老包装随机发货，以到货实物为准" },
    { label: "官方定价", value: "¥4.00" },
  ],
  usage:
    "官方说明用于内装必速®净手消毒凝胶，方便使用。分装时翻开或取下瓶盖，将凝胶沿广口缓慢倒入瓶中，装至瓶身标示容量附近即可，不要装得过满；合上翻盖，擦净瓶身外壁。取用时单手翻开瓶盖，轻挤瓶身，让凝胶从尖嘴流出，按需要控制用量，用完随手合盖，减少漏液。",
  storage:
    "分装后请合好瓶盖，直立放在随身包或行李中，避免倒置挤压与重物压住瓶身。不使用时清空内容物，以清水冲洗后充分晾干，存放于阴凉干燥处，远离热源与阳光直射。官方页面未标注耐温范围与保质期，建议常温使用，具体以包装标示为准。",
  warning:
    "本品为分装容器，不含凝胶等内容物，请勿当作食品或饮水容器使用。官方包装提示：请勿口服净手消毒凝胶。请勿装填过热液体、腐蚀性液体或与 PET 材质不相容的溶剂；请勿靠近明火与热源，避免长时间暴晒，也不要放进洗碗机或微波炉。请置于儿童不易触及的地方；如瓶身出现裂纹、明显变形或密封不严，请停止使用并更换。",
  suitableFor:
    "习惯把大瓶净手消毒凝胶分装随身携带的人群；学生放书包侧袋、上班族放通勤包、出行时放行李箱网袋都合适，也适合作为必速®净手消毒凝胶 400mL 的搭配分装瓶。",
  notSuitableFor:
    "需要盛装食品、饮品或药品者不适用；不建议用于盛装腐蚀性、强溶剂类液体，也不适用于需要耐高温或高温灭菌的场景。",
  skus: [
    {
      id: "amway-portable-bottle-61694-25ml",
      name: "25mL 便携瓶 1 件",
      subtitle: "PET 瓶身 · PP 翻盖 · 广口分装",
      priceCny: 4,
      netContentText: "25mL",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=61694",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};
