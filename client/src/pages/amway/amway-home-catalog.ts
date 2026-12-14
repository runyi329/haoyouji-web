import {
  amwayAromaDiffuser41410,
  amwayBodyLotion41204,
  amwayBodyWash41235,
  amwayCleaner3222,
  amwayDeodorant41205,
  amwayEyeCream40524,
  amwayFiberPowder40736,
  amwayHanbenDrink40872,
  amwayLaundryLiquid2532,
  amwayLipBalm40831,
  amwayMakeupRemover40521,
  amwayProbiotic41104,
  amwayQueenCookware54695,
  amwaySerum40656,
  amwaySettingPowder41472,
  amwayToothpaste40860,
  amwayWaterPurifier41897,
} from "@shared/amway-products";

export type CategoryKey =
  | "all"
  | "nutrition"
  | "hometech"
  | "homecare"
  | "personal"
  | "beauty"
  | "makeup"
  | "accessory";

export type Product = {
  key: string;
  skuCode?: string;
  category: Exclude<CategoryKey, "all">;
  subCategory: string;
  name: string;
  desc: string;
  price: number;
  spec: string;
  badge: string;
  image: string;
  listThumb: string;
  modalImage: string;
  kicker: string;
};

const COS_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway";

export const products: Product[] = [
  {
    key: amwayProbiotic41104.key,
    skuCode: amwayProbiotic41104.skuCode,
    category: "nutrition",
    subCategory: "肠胃健康",
    name: amwayProbiotic41104.name,
    desc: amwayProbiotic41104.subtitle,
    price: amwayProbiotic41104.priceCny,
    spec: "2g × 30 包",
    badge: "官方新品",
    image: `${COS_BASE}/41104/list-v3.webp`,
    listThumb: `${COS_BASE}/41104/list-v3.webp`,
    modalImage: amwayProbiotic41104.galleryImages[0],
    kicker: "NUTRILITE / 营养健康",
  },
  {
    key: amwayToothpaste40860.key,
    skuCode: amwayToothpaste40860.skuCode,
    category: "personal",
    subCategory: "口腔护理",
    name: amwayToothpaste40860.name,
    desc: amwayToothpaste40860.subtitle,
    price: amwayToothpaste40860.priceCny,
    spec: "200g",
    badge: "五重保护",
    image: `${COS_BASE}/40860/list.webp`,
    listThumb: `${COS_BASE}/40860/list.webp`,
    modalImage: amwayToothpaste40860.galleryImages[0],
    kicker: "GLISTER / 个人护理",
  },
  {
    key: amwayBodyLotion41204.key,
    skuCode: amwayBodyLotion41204.skuCode,
    category: "personal",
    subCategory: "身体护理",
    name: amwayBodyLotion41204.name,
    desc: amwayBodyLotion41204.subtitle,
    price: amwayBodyLotion41204.priceCny,
    spec: "400ml",
    badge: "48 小时保湿",
    image: `${COS_BASE}/41204/list-v2.webp`,
    listThumb: `${COS_BASE}/41204/list-v2.webp`,
    modalImage: amwayBodyLotion41204.galleryImages[0],
    kicker: "BODY CARE / 个人护理",
  },
  {
    key: amwayWaterPurifier41897.key,
    skuCode: amwayWaterPurifier41897.skuCode,
    category: "hometech",
    subCategory: "净水器/配件",
    name: amwayWaterPurifier41897.name,
    desc: amwayWaterPurifier41897.subtitle,
    price: amwayWaterPurifier41897.priceCny,
    spec: "台下式",
    badge: "光芯双舱",
    image: `${COS_BASE}/41897/list.webp`,
    listThumb: `${COS_BASE}/41897/list.webp`,
    modalImage: amwayWaterPurifier41897.galleryImages[0],
    kicker: "eSpring / 家居科技",
  },
  {
    key: amwayCleaner3222.key,
    skuCode: amwayCleaner3222.skuCode,
    category: "homecare",
    subCategory: "家用清洁",
    name: amwayCleaner3222.name,
    desc: amwayCleaner3222.subtitle,
    price: amwayCleaner3222.priceCny,
    spec: "1L",
    badge: "1 瓶多用",
    image: `${COS_BASE}/3222/list-v3.webp`,
    listThumb: `${COS_BASE}/3222/list-v3.webp`,
    modalImage: amwayCleaner3222.galleryImages[0],
    kicker: "AMWAY HOME / 家居护理",
  },
  {
    key: amwayMakeupRemover40521.key,
    skuCode: amwayMakeupRemover40521.skuCode,
    category: "beauty",
    subCategory: "卸妆",
    name: amwayMakeupRemover40521.name,
    desc: amwayMakeupRemover40521.subtitle,
    price: amwayMakeupRemover40521.priceCny,
    spec: "118g",
    badge: "温和洁颜",
    image: `${COS_BASE}/40521/list-v2.webp`,
    listThumb: `${COS_BASE}/40521/list-v2.webp`,
    modalImage: amwayMakeupRemover40521.galleryImages[0],
    kicker: "ARTISTRY / 美肤护理",
  },
  {
    key: amwayLipBalm40831.key,
    skuCode: amwayLipBalm40831.skuCode,
    category: "makeup",
    subCategory: "唇妆",
    name: amwayLipBalm40831.name,
    desc: amwayLipBalm40831.subtitle,
    price: amwayLipBalm40831.priceCny,
    spec: "3g",
    badge: "透明打底",
    image: `${COS_BASE}/40831/list-v2.webp`,
    listThumb: `${COS_BASE}/40831/list-v2.webp`,
    modalImage: amwayLipBalm40831.galleryImages[0],
    kicker: "ARTISTRY / 时尚美妆",
  },
  {
    key: amwayFiberPowder40736.key,
    skuCode: amwayFiberPowder40736.skuCode,
    category: "nutrition",
    subCategory: amwayFiberPowder40736.category,
    name: amwayFiberPowder40736.name,
    desc: amwayFiberPowder40736.subtitle,
    price: amwayFiberPowder40736.priceCny,
    spec: amwayFiberPowder40736.skus[0].netContentText,
    badge: amwayFiberPowder40736.badges[0],
    image: amwayFiberPowder40736.listImage ?? amwayFiberPowder40736.cardImage,
    listThumb: amwayFiberPowder40736.listImage ?? amwayFiberPowder40736.cardImage,
    modalImage: amwayFiberPowder40736.galleryImages[0],
    kicker: "NUTRILITE / 营养健康",
  },
  {
    key: amwayHanbenDrink40872.key,
    skuCode: amwayHanbenDrink40872.skuCode,
    category: "nutrition",
    subCategory: amwayHanbenDrink40872.category,
    name: amwayHanbenDrink40872.name,
    desc: amwayHanbenDrink40872.subtitle,
    price: amwayHanbenDrink40872.priceCny,
    spec: amwayHanbenDrink40872.skus[0].netContentText,
    badge: amwayHanbenDrink40872.badges[0],
    image: amwayHanbenDrink40872.listImage ?? amwayHanbenDrink40872.cardImage,
    listThumb: amwayHanbenDrink40872.listImage ?? amwayHanbenDrink40872.cardImage,
    modalImage: amwayHanbenDrink40872.galleryImages[0],
    kicker: "NUTRILITE / 营养健康",
  },
  {
    key: amwayQueenCookware54695.key,
    skuCode: amwayQueenCookware54695.skuCode,
    category: "hometech",
    subCategory: amwayQueenCookware54695.category,
    name: amwayQueenCookware54695.name,
    desc: amwayQueenCookware54695.subtitle,
    price: amwayQueenCookware54695.priceCny,
    spec: "28cm 连盖",
    badge: amwayQueenCookware54695.badges[0],
    image: amwayQueenCookware54695.listImage ?? amwayQueenCookware54695.cardImage,
    listThumb: amwayQueenCookware54695.listImage ?? amwayQueenCookware54695.cardImage,
    modalImage: amwayQueenCookware54695.galleryImages[0],
    kicker: "AMWAY QUEEN / 家居科技",
  },
  {
    key: amwayLaundryLiquid2532.key,
    skuCode: amwayLaundryLiquid2532.skuCode,
    category: "homecare",
    subCategory: amwayLaundryLiquid2532.category,
    name: amwayLaundryLiquid2532.name,
    desc: amwayLaundryLiquid2532.subtitle,
    price: amwayLaundryLiquid2532.priceCny,
    spec: amwayLaundryLiquid2532.skus[0].netContentText,
    badge: amwayLaundryLiquid2532.badges[0],
    image: amwayLaundryLiquid2532.listImage ?? amwayLaundryLiquid2532.cardImage,
    listThumb: amwayLaundryLiquid2532.listImage ?? amwayLaundryLiquid2532.cardImage,
    modalImage: amwayLaundryLiquid2532.galleryImages[0],
    kicker: "AMWAY HOME / 家居护理",
  },
  {
    key: amwayDeodorant41205.key,
    skuCode: amwayDeodorant41205.skuCode,
    category: "personal",
    subCategory: amwayDeodorant41205.category,
    name: amwayDeodorant41205.name,
    desc: amwayDeodorant41205.subtitle,
    price: amwayDeodorant41205.priceCny,
    spec: amwayDeodorant41205.skus[0].netContentText,
    badge: amwayDeodorant41205.badges[0],
    image: amwayDeodorant41205.listImage ?? amwayDeodorant41205.cardImage,
    listThumb: amwayDeodorant41205.listImage ?? amwayDeodorant41205.cardImage,
    modalImage: amwayDeodorant41205.galleryImages[0],
    kicker: "BODY CARE / 个人护理",
  },
  {
    key: amwayBodyWash41235.key,
    skuCode: amwayBodyWash41235.skuCode,
    category: "personal",
    subCategory: amwayBodyWash41235.category,
    name: amwayBodyWash41235.name,
    desc: amwayBodyWash41235.subtitle,
    price: amwayBodyWash41235.priceCny,
    spec: amwayBodyWash41235.skus[0].netContentText,
    badge: amwayBodyWash41235.badges[0],
    image: amwayBodyWash41235.listImage ?? amwayBodyWash41235.cardImage,
    listThumb: amwayBodyWash41235.listImage ?? amwayBodyWash41235.cardImage,
    modalImage: amwayBodyWash41235.galleryImages[0],
    kicker: "BODY CARE / 个人护理",
  },
  {
    key: amwayEyeCream40524.key,
    skuCode: amwayEyeCream40524.skuCode,
    category: "beauty",
    subCategory: amwayEyeCream40524.category,
    name: amwayEyeCream40524.name,
    desc: amwayEyeCream40524.subtitle,
    price: amwayEyeCream40524.priceCny,
    spec: amwayEyeCream40524.skus[0].netContentText,
    badge: amwayEyeCream40524.badges[0],
    image: amwayEyeCream40524.listImage ?? amwayEyeCream40524.cardImage,
    listThumb: amwayEyeCream40524.listImage ?? amwayEyeCream40524.cardImage,
    modalImage: amwayEyeCream40524.galleryImages[0],
    kicker: "ARTISTRY / 美肤护理",
  },
  {
    key: amwaySerum40656.key,
    skuCode: amwaySerum40656.skuCode,
    category: "beauty",
    subCategory: amwaySerum40656.category,
    name: amwaySerum40656.name,
    desc: amwaySerum40656.subtitle,
    price: amwaySerum40656.priceCny,
    spec: amwaySerum40656.skus[0].netContentText,
    badge: amwaySerum40656.badges[0],
    image: amwaySerum40656.listImage ?? amwaySerum40656.cardImage,
    listThumb: amwaySerum40656.listImage ?? amwaySerum40656.cardImage,
    modalImage: amwaySerum40656.galleryImages[0],
    kicker: "ARTISTRY / 美肤护理",
  },
  {
    key: amwaySettingPowder41472.key,
    skuCode: amwaySettingPowder41472.skuCode,
    category: "makeup",
    subCategory: amwaySettingPowder41472.category,
    name: amwaySettingPowder41472.name,
    desc: amwaySettingPowder41472.subtitle,
    price: amwaySettingPowder41472.priceCny,
    spec: amwaySettingPowder41472.skus[0].netContentText,
    badge: amwaySettingPowder41472.badges[0],
    image: amwaySettingPowder41472.listImage ?? amwaySettingPowder41472.cardImage,
    listThumb: amwaySettingPowder41472.listImage ?? amwaySettingPowder41472.cardImage,
    modalImage: amwaySettingPowder41472.galleryImages[0],
    kicker: "ARTISTRY / 时尚美妆",
  },
  {
    key: amwayAromaDiffuser41410.key,
    skuCode: amwayAromaDiffuser41410.skuCode,
    category: "accessory",
    subCategory: amwayAromaDiffuser41410.category,
    name: amwayAromaDiffuser41410.name,
    desc: amwayAromaDiffuser41410.subtitle,
    price: amwayAromaDiffuser41410.priceCny,
    spec: "100ml 储水",
    badge: amwayAromaDiffuser41410.badges[0],
    image: amwayAromaDiffuser41410.listImage ?? amwayAromaDiffuser41410.cardImage,
    listThumb: amwayAromaDiffuser41410.listImage ?? amwayAromaDiffuser41410.cardImage,
    modalImage: amwayAromaDiffuser41410.galleryImages[0],
    kicker: "ARTISTRY / 辅销产品",
  },
];

export const categories: Array<{ key: CategoryKey; label: string }> = [
  { key: "all", label: "全部" },
  { key: "nutrition", label: "营养健康" },
  { key: "hometech", label: "家居科技" },
  { key: "homecare", label: "家居护理" },
  { key: "personal", label: "个人护理" },
  { key: "beauty", label: "美肤护理" },
  { key: "makeup", label: "时尚美妆" },
  { key: "accessory", label: "辅销产品" },
];

export const categoryRank: Record<Exclude<CategoryKey, "all">, number> = {
  nutrition: 0,
  hometech: 1,
  homecare: 2,
  personal: 3,
  beauty: 4,
  makeup: 5,
  accessory: 6,
};

export function categoryLabel(key: Exclude<CategoryKey, "all">) {
  return categories.find(category => category.key === key)?.label ?? "";
}

export function favoriteKeyForProduct(product: Product) {
  return `amway:${product.key}`;
}

export function productUrlForFavorite(product: Product) {
  return product.skuCode
    ? `/p/proj_6nbd4c/product/${product.skuCode}`
    : `/p/proj_6nbd4c?product=${product.key}`;
}
