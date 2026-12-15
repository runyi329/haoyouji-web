import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40241_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40241";

export const amwayProduct40241: AmwayProduct = {
  key: "amway-product-40241",
  skuCode: "40241",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "补水",
  name: "雅姿男仕®唤能保湿乳",
  shortName: "唤能保湿乳",
  subtitle: "润泽保湿，平衡修护",
  description:
    "以 PCA 锌、鳄梨油酸丁酯与北美金缕梅提取物组成 3 重控油精粹，搭配甘油、透明质酸钠、神经酰胺 NP 等复合保湿成分，配合微脂囊技术传递保湿精粹。清润细腻的乳液质地，上脸滋润不油腻，早晚于爽肤水、精华之后使用。",
  priceCny: 335,
  officialPriceCny: 335,
  salesText: "已售 1,620",
  collectionCount: 2146,
  badges: ["保湿锁水", "平衡水油", "修护肌肤"],
  galleryMode: "poster",
  theme: {
    forest: "#3b2a22",
    forestDeep: "#241a15",
    green: "#3f6f8c",
    greenSoft: "#e7eef2",
    heroBg: "#f7f6f2",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40241_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40241_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40241_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40241_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY MEN",
    title: "男士肌肤，润而不油",
    description:
      "控油精粹与保湿成分收在同一瓶里：先平衡水油，再锁住水分，早晚两步就够，不必层层叠加。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "3 重控油精粹",
      description:
        "PCA 锌、鳄梨油酸丁酯与北美金缕梅树皮/嫩枝提取物搭配，帮助平衡皮肤水油，减少油光。",
    },
    {
      icon: "shield",
      title: "复合保湿，修护屏障",
      description:
        "甘油、透明质酸钠、神经酰胺 NP、卵磷脂等保湿成分配合微脂囊技术，有助皮肤修护天然脂质屏障。",
    },
    {
      icon: "sparkles",
      title: "清润乳液，淡雅木香",
      description:
        "轻柔乳液质地，上脸滋润不油腻、不黏腻；前调小豆蔻，中调苹果与柑橘，后调檀香木、雪松与琥珀。",
    },
  ],
  story: {
    kicker: "BALANCE & HYDRATE",
    title: "洗完脸之后，给肌肤一层轻薄的水润",
    description:
      "洁面、爽肤水、精华之后，倒出适量乳液在掌心，由面部中间向两颊推开，再用指腹轻轻带过眼周与嘴角。乳液推开即化，皮肤上留下的是淡淡的木质香，不黏也不闷。",
    note: "男士肌肤同样需要保湿与修护。唤能保湿乳把 3 重控油精粹与复合保湿成分放在同一支乳液里，配合微脂囊技术，让保湿精粹更好地传递；怕厚重、怕出油的人，可以从这一瓶开始。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与规格",
    unit: "关键信息",
    note: "整理自官方详情页与包装标示；4 周数据为 31 名 18–50 岁男性每天使用两次、连续 28 天的第三方测试结果，效果因人而异。",
    items: [
      { label: "净含量", value: "150 mL", note: "单瓶装，按压式瓶口" },
      {
        label: "控油精粹",
        value: "3 重",
        note: "PCA 锌、鳄梨油酸丁酯、北美金缕梅树皮/嫩枝提取物",
      },
      {
        label: "保湿成分",
        value: "甘油、透明质酸钠等",
        note: "另含神经酰胺 NP、卵磷脂、酵母提取物，配合微脂囊技术",
      },
      {
        label: "使用频率",
        value: "早晚各一次",
        note: "平衡保湿爽肤水后，取适量涂于面部与颈部",
      },
      {
        label: "4 周使用感受",
        value: "93% 认为滋润效果好",
        note: "96% 受试者认为肌肤屏障有改善；数据来源于第三方测试机构",
      },
      {
        label: "香调",
        value: "木质芳香调",
        note: "前调小豆蔻，中调苹果、柑橘、葡萄柚、鸢尾花，后调檀香木、雪松、琥珀、麝香",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、用量、保存条件与注意事项，下单前请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "ARTISTRY MEN",
    title: "清爽一点，水润一点。",
    description:
      "早晚各一次，让肌肤在保湿与控油之间找到自己的平衡。",
  },
  specs: [
    { label: "商品编号", value: "40241" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿男仕®唤能保湿乳" },
    { label: "净含量", value: "150毫升" },
    { label: "产品类型", value: "保湿乳（面部护肤类化妆品）" },
    {
      label: "主要成分",
      value:
        "水、甘油、牛油果树果脂、霍霍巴籽油、鳄梨油酸丁酯、PCA 锌、北美金缕梅树皮/嫩枝提取物、透明质酸钠、神经酰胺 NP、卵磷脂、泛醇、酵母提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "使用平衡保湿爽肤水后，取适量轻柔涂于面部和颈部皮肤，早晚使用",
    },
    { label: "保存方法", value: "请避免阳光直射，存放于阴凉处" },
    {
      label: "香调",
      value:
        "前调小豆蔻；中调苹果、柑橘、葡萄柚、鸢尾花；后调檀香木、雪松、琥珀、麝香",
    },
    { label: "适用肤质", value: "男士日常护肤，干性、油性与混合性肌肤均可参考使用" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2017153296" },
    { label: "产品标准号", value: "Q/ALZG 108" },
    { label: "生产许可证号", value: "粤妆20160506" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥335.00" },
  ],
  usage:
    "早晚于洁面、爽肤水（及精华）之后使用。取适量乳液于掌心，先点涂面部中间，再向两颊推开，最后按眼周、嘴角的顺序带过；用指腹轻柔涂抹至吸收，可延伸至颈部。",
  storage:
    "请避免阳光直射，存放于阴凉处；生产批号及限期使用日期见包装，请于标注日期前使用。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及处。",
  suitableFor:
    "官方资料显示本品为男士护肤需求设计，适合希望兼顾保湿与控油、偏好清润不油腻质地的日常护肤人群。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-40241-150ml",
      name: "150毫升 单瓶装",
      subtitle: "PCA锌控油 · 复合保湿",
      priceCny: 335,
      netContentText: "150毫升",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40241",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};
