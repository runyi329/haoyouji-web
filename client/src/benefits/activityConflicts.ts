import {
  baseProductKey,
  findRuleConflicts,
  giftActivityConflicts,
  isActivityRuleOccupying,
  productKeyOf,
  ruleCoveredProductKeys,
  skuTokenOf,
  type ActivityRule,
  type GiftActivitySetting,
} from "@shared/miban-activity-conflicts";
import {
  kindNames,
  isCoupon,
  scopeText,
  valueText,
  type CatalogProduct,
} from "./types";

export type { ActivityRule, GiftActivitySetting };
export { productKeyOf, skuTokenOf, ruleCoveredProductKeys };

export type ActivityConflict = {
  id: string;
  name: string;
  typeLabel: string;
  value: string;
  scope: string;
  userName?: string;
  starts?: string;
  ends?: string;
  custom?: boolean;
};

function conflictForRule(
  rule: ActivityRule,
  products: CatalogProduct[]
): ActivityConflict {
  return {
    id: `rule-${rule.id}`,
    name: rule.name || kindNames[rule.kind] || "常规活动",
    typeLabel: isCoupon(rule) ? "常规活动 · 优惠券" : "常规活动 · 专属优惠",
    value: valueText(rule),
    scope: scopeText(rule, products),
    userName: rule.userName,
    starts: rule.starts,
    ends: rule.ends,
  };
}

/** 商品键 -> 当前生效的常规活动。商品级互斥，任一规格命中即视为整个商品冲突。 */
export function buildConflictMap(
  products: CatalogProduct[],
  rules: ActivityRule[]
): Map<string, ActivityConflict[]> {
  const map = new Map<string, ActivityConflict[]>();
  for (const rule of rules) {
    if (!isActivityRuleOccupying(rule)) continue;
    const keys = ruleCoveredProductKeys(rule, products);
    if (!keys.length) continue;
    const conflict = conflictForRule(rule, products);
    for (const key of keys) {
      const list = map.get(key) || [];
      if (!list.some(item => item.id === conflict.id)) list.push(conflict);
      map.set(key, list);
    }
  }
  return map;
}

export function conflictsForSelection(
  map: Map<string, ActivityConflict[]>,
  selectedKeys: string[]
): ActivityConflict[] {
  const result: ActivityConflict[] = [];
  const seen = new Set<string>();
  for (const key of new Set(selectedKeys.map(baseProductKey))) {
    for (const conflict of map.get(key) || []) {
      if (seen.has(conflict.id)) continue;
      seen.add(conflict.id);
      result.push(conflict);
    }
  }
  return result;
}

/** 保存常规活动前，检查其覆盖商品是否已被其他生效常规活动占用。 */
export function regularRuleConflicts(
  products: CatalogProduct[],
  rules: ActivityRule[],
  candidateKeys: string[],
  excludeRuleId?: string
): ActivityConflict[] {
  return findRuleConflicts(products, rules, candidateKeys, excludeRuleId).map(rule =>
    conflictForRule(rule, products)
  );
}

/** 保存常规活动前，检查其覆盖商品是否已参加米伴 × 以太坊定制活动。 */
export function customActivityConflicts(
  products: CatalogProduct[],
  settings: GiftActivitySetting | null | undefined,
  candidateKeys: string[]
): ActivityConflict[] {
  if (!giftActivityConflicts(settings, candidateKeys)) return [];
  const giftKeys = new Set((settings?.productKeys || []).map(baseProductKey));
  const candidateProductKeys = new Set(candidateKeys.map(baseProductKey));
  const productNames = products
    .filter(product => {
      const key = productKeyOf(product);
      return candidateProductKeys.has(key) && giftKeys.has(key);
    })
    .map(product => product.name)
    .slice(0, 5);
  return [
    {
      id: "custom-miban-ethereum",
      name: "米伴 × 以太坊",
      typeLabel: "定制活动",
      value: "米单赠送",
      scope: productNames.length
        ? `指定活动商品：${productNames.join("、")}`
        : "指定活动商品",
      custom: true,
    },
  ];
}
