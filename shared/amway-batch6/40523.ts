import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40523_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40523";

export const amwaySofteningToner40523: AmwayProduct = {
  key: "amway-softening-toner-40523",
  skuCode: "40523",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "补水",
  name: "雅姿焕活柔肤水",
  shortName: "焕活柔肤水",
  subtitle: "柔滑细腻，拍出年轻水光",
  description:
    "以益生元与水解燕麦为核心成分，搭配专利「宏邦奇亚」白奇亚籽萃取，以及枸杞、蓝莓、越桔三重浆果发酵成分，帮助强韧肌肤屏障、锁水保湿。精华水质地轻盈好吸收，洁面后轻拍于面部及颈部，为后续精华与面霜打底。",
  priceCny: 425,
  officialPriceCny: 425,
  salesText: "已售 5,879",
  collectionCount: 1401,
  badges: ["益生元+水解燕麦", "白奇亚籽萃取", "200mL"],
  galleryMode: "poster",
  theme: {
    forest: "#0e5c68",
    forestDeep: "#073b44",
    green: "#46b3c0",
    greenSoft: "#e2f5f7",
    heroBg: "#f3fbfc",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40523_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_40523_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40523_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40523_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "柔滑细腻，拍出年轻水光",
    description:
      "洁面后的第一层水，把补水与屏障照顾放进每天早晚的几分钟里。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "强韧屏障，锁水保湿",
      description:
        "益生元与水解燕麦搭配，帮助强韧肌肤屏障、锁水保湿；质地细腻柔滑，拍开后在肌肤表面留下润泽感。",
    },
    {
      icon: "leaf",
      title: "专利「宏邦奇亚」白奇亚籽",
      description:
        "官方详情页标注的专利白奇亚籽萃取，配合奇亚籽凝胶（乳酸杆菌发酵产物与西班牙鼠尾草籽提取物），平衡调理肌肤。",
    },
    {
      icon: "sparkles",
      title: "精华水质地，轻盈好吸收",
      description:
        "水感质地，取适量于掌心或浸透化妆棉后轻拍面部及颈部，清爽好吸收，为后续精华、面霜打底。",
    },
  ],
  story: {
    kicker: "RENEWING RITUAL",
    title: "洁面之后，轻拍一层水光",
    description:
      "洁面后，把柔肤水倒于掌心或浸透化妆棉，从面部中央向外轻拍至颈部；水感质地铺开，留下柔滑细腻的触感。",
    note: "柔肤水处在洁面与精华之间，负责调理肌肤与补水。益生元、水解燕麦与白奇亚籽萃取协同，让这一步不只是打湿脸，也为后续的精华、面霜做准备。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与使用信息",
    unit: "关键信息",
    note: "成分与测试信息整理自官方详情页与包装标示；使用感受因人而异，具体以包装标示为准。",
    items: [
      { label: "核心成分", value: "益生元 + 水解燕麦", note: "包装标示的配方组合" },
      {
        label: "专利植萃",
        value: "「宏邦奇亚」白奇亚籽",
        note: "官方详情页标注，美国发明专利号 10,357,006",
      },
      {
        label: "复配成分",
        value: "枸杞、蓝莓、越桔",
        note: "三重浆果发酵成分",
      },
      {
        label: "奇亚籽凝胶",
        value: "乳酸杆菌发酵产物 + 西班牙鼠尾草籽提取物",
        note: "官方注释所指的成分组合",
      },
      {
        label: "受试者测试",
        value: "155 名 · 4 周",
        note: "18–55 岁女性每日 2 次问卷评估，95% 认为肌肤柔软",
      },
      { label: "净含量", value: "200mL", note: "瓶装，银色瓶盖" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、储存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LIGHT LAYER OF CARE",
    title: "把补水，放进每天的第一步。",
    description: "洁面之后轻拍一层，让柔滑细腻的触感，接住后面的精华与面霜。",
  },
  specs: [
    { label: "商品编号", value: "40523" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿焕活柔肤水" },
    { label: "净含量", value: "200mL" },
    { label: "产品类型", value: "化妆水（柔肤水）" },
    {
      label: "核心成分",
      value:
        "水、西班牙鼠尾草籽提取物、水解燕麦、乳酸杆菌发酵产物、枸杞果提取物、狭叶越桔果提取物、大果越桔果提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "洁面后，取适量倒于化妆棉上或手上，轻柔拍打于面部及颈部，避开眼周区域",
    },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "包装", value: "新旧包装随机发货，包装换新、品质如一" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2021062835" },
    { label: "产品标准号", value: "Q/ALZG 21" },
    { label: "生产许可证号", value: "粤妆20160506" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥425.00" },
  ],
  usage:
    "早晚均可使用。洁面后，取适量本品倒于化妆棉上或手上，轻柔拍打于面部及颈部，避开眼周区域；推荐顺序为卸妆、洁面、柔肤水、肌底液、精华、眼霜、面霜或乳液。",
  storage: "于干燥阴凉处储存，避免阳光直射。",
  warning:
    "仅限外用，避免直接触及眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。",
  suitableFor:
    "多种肤质适用，尤其适合关注肌肤干燥、粗糙、紧绷，有抗初老需求的人群；早晚均可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；眼周区域请避开。",
  skus: [
    {
      id: "amway-softening-toner-40523-200ml",
      name: "200mL 正装",
      subtitle: "益生元+水解燕麦 · 精华水质地",
      priceCny: 425,
      netContentText: "200mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40523",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};
