import type { LimitedProduct } from "./miban-limited-products";

/**
 * 限时商品的人体营养成分标签。
 *
 * 一个商品可以同时属于多个营养分类；这里的标签只描述商品作为食物或营养补充
 * 的主要营养来源，不把牙膏、护肤品、宠物粮等非人体营养商品强行归入七类。
 * 后台分类管理上线后，可将本映射替换为后台维护的商品标签。
 */
export type MibanProductNutritionKey =
  | "protein"
  | "fat"
  | "carbs"
  | "vitamins"
  | "minerals"
  | "water"
  | "fiber";

export const MIBAN_PRODUCT_NUTRITION_ORDER: MibanProductNutritionKey[] = [
  "protein",
  "fat",
  "carbs",
  "vitamins",
  "minerals",
  "water",
  "fiber",
];

export const MIBAN_PRODUCT_NUTRITION_LABELS: Record<MibanProductNutritionKey, string> = {
  protein: "蛋白质",
  fat: "脂肪",
  carbs: "碳水",
  vitamins: "维生素",
  minerals: "矿物质",
  water: "水",
  fiber: "膳食纤维",
};

export const MIBAN_PRODUCT_NUTRITION_ALIASES: Record<MibanProductNutritionKey, string[]> = {
  protein: ["蛋白质", "蛋白", "氨基酸", "肉蛋奶", "鱼虾", "豆制品"],
  fat: ["脂肪", "油脂", "脂肪酸", "鱼油", "坚果", "牛油果"],
  carbs: ["碳水", "碳水化合物", "主食", "谷物", "糖"],
  vitamins: ["维生素", "维他命", "维C", "维B", "果蔬"],
  minerals: ["矿物质", "微量元素", "钙", "铁", "锌", "硒", "镁"],
  water: ["水", "补水", "饮水", "饮品", "茶饮", "汤"],
  fiber: ["膳食纤维", "纤维", "全谷物", "肠道"],
};

/**
 * 当前可售商品的人工归类。键不存在时返回空数组，避免把未知商品误归入营养分类。
 * 同一商品可以出现在多个分类中，例如蛋白奶昔同时含蛋白质、纤维、维生素和矿物质。
 */
const MIBAN_PRODUCT_NUTRITION_TAGS: Record<string, MibanProductNutritionKey[]> = {
  // 酒类不是人体营养来源，不进入七类。
  "moutai-feitian": [],
  "spain-romanico": [],
  "spain-marthu": [],
  "spain-fidencio": [],

  // 康宝莱营养与饮品
  "herbalife-red-ginseng": ["water", "vitamins"],
  "herbalife-herbal-tea-lemon": ["water"],
  "herbalife-aloe-nutrition": ["fiber", "water"],
  "herbalife-protein-shake-portable": ["protein", "fiber", "vitamins", "minerals"],
  "herbalife-ningyouran-sleep-5in1": ["water", "minerals"],
  "herbalife-youth-protein-portable": ["protein", "fiber", "vitamins", "minerals"],
  "herbalife-protein-400g": ["protein"],
  "herbalife-left-carnitine-1309": ["fat"],
  "herbalife-fiber-1330": ["fiber"],
  "herbalife-vitamin-b-1345": ["vitamins"],
  "herbalife-probiotic-1829": ["fiber"],
  "herbalife-vitamin-c-1346": ["vitamins"],
  "herbalife-garden9-1229": ["vitamins"],
  "herbalife-fish-oil-l879": ["fat"],
  "herbalife-arginine-taurine-1398": ["protein"],
  "herbalife-cordyceps-1307": ["vitamins"],
  "herbalife-next-1316": ["protein", "fiber", "vitamins", "minerals"],
  "herbalife-next-l859": ["protein", "vitamins", "minerals"],
  "herbalife-next-l858": ["vitamins", "minerals"],
  "herbalife-next-l857": ["vitamins", "minerals"],
  "herbalife-next-l849": ["vitamins", "minerals"],
  "herbalife-next-1375": ["fiber", "minerals"],
  "herbalife-next-1409": ["fat", "protein"],
  "herbalife-next-1343": ["vitamins", "minerals"],
  "herbalife-next-l862": ["fat"],
  "herbalife-next-l851": ["vitamins", "minerals"],
  "herbalife-next-l860": ["vitamins", "minerals"],
  "herbalife-next-l848": ["protein", "vitamins"],
  "herbalife-next-l863": ["protein", "vitamins", "water"],
  "herbalife-next-1324": ["vitamins", "minerals"],
  "herbalife-next-0267": ["carbs", "fiber"],
  "herbalife-next-1439": ["minerals", "vitamins"],
  "herbalife-next-l882": ["carbs"],
  "herbalife-next-l850": ["protein", "vitamins", "minerals"],
  "herbalife-next-l855": ["protein"],

  // 凌创营养固体饮料
  "lingchuang-amino-sugar-hyaluronate": ["minerals"],
  "lingchuang-pqq-sodium-hyaluronate-brightening": ["vitamins"],

  // 鲜果、大米、火腿
  "guangfeng-majiayou": ["vitamins", "fiber", "water", "carbs"],
  "midaniang-classic-rice-gift": ["carbs", "fiber"],
  "midaniang-family-rice-gift": ["carbs", "fiber"],
  "spain-ham-clover-white": ["protein", "fat", "minerals"],
  "spain-ham-clover-green": ["protein", "fat", "minerals"],
  "spain-ham-clover-red": ["protein", "fat", "minerals"],
  "spain-ham-clover-black": ["protein", "fat", "minerals"],
  "spain-ham-rodriguez": ["protein", "fat", "minerals"],

  // 非人体营养商品，不进入七类。
  "tuoquetang-blue-cloth-herbal-toothpaste": [],
  "tuoquetang-revigor-one": [],
  "herbalife-niacinamide-30ml": [],
  "herbalife-daycream-spf30-50ml": [],
  "herbalife-cleanser-147ml": [],
  "wangka-granatapet-surf-turf": [],
};

export function getMibanProductNutritionTags(
  product: Pick<LimitedProduct, "key">
): MibanProductNutritionKey[] {
  return MIBAN_PRODUCT_NUTRITION_TAGS[product.key] ?? [];
}
