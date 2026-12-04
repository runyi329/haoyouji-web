import { status, type CatalogProduct, type Rule } from "./miban-benefits";

export type ActivityRule = Rule & {
  userName?: string;
  userAccount?: string;
};

export type GiftActivitySetting = {
  enabled: boolean;
  productKeys: string[];
};

export function productKeyOf(product: CatalogProduct): string {
  return product.productKey || product.id.replace(/^limited:/, "");
}

export function skuIdOf(sku: CatalogProduct["skus"][number]): string {
  return (
    sku.skuId ||
    (sku.id.startsWith("limited:")
      ? sku.id.slice(sku.id.lastIndexOf(":") + 1)
      : sku.id)
  );
}

export function skuTokenOf(
  product: CatalogProduct,
  sku: CatalogProduct["skus"][number]
): string {
  return `${productKeyOf(product)}::${skuIdOf(sku)}`;
}

export function baseProductKey(token: string): string {
  return token.split("::")[0];
}

export function ruleCoversProduct(
  rule: Pick<ActivityRule, "scope" | "targets">,
  product: CatalogProduct
): boolean {
  const key = productKeyOf(product);
  if (rule.scope === "all") return true;
  if (rule.scope === "category") return rule.targets.includes(product.category);
  if (rule.scope === "series") return rule.targets.includes(product.series);
  if (rule.scope === "product")
    return (
      rule.targets.includes(product.id) ||
      rule.targets.includes(`limited:${key}`) ||
      rule.targets.includes(key)
    );
  if (rule.scope === "sku")
    return product.skus.some(sku => {
      const skuId = skuIdOf(sku);
      return (
        rule.targets.includes(sku.id) ||
        rule.targets.includes(`limited:${key}:${skuId}`) ||
        rule.targets.includes(`${key}::${skuId}`)
      );
    });
  return false;
}

/** 商品级展开：规则命中任一规格，即视为整个商品被该规则占用。 */
export function ruleCoveredProductKeys(
  rule: Pick<ActivityRule, "scope" | "targets">,
  products: CatalogProduct[]
): string[] {
  return products.filter(product => ruleCoversProduct(rule, product)).map(productKeyOf);
}

export function selectedProductKeys(
  rule: Pick<ActivityRule, "scope" | "targets">,
  products: CatalogProduct[]
): string[] {
  return ruleCoveredProductKeys(rule, products);
}

/** 已生效或即将生效的常规活动都会占用商品；停用、过期、次数用尽不算。 */
export function isActivityRuleOccupying(rule: ActivityRule): boolean {
  const state = status(rule);
  return state === "生效中" || state === "未开始";
}

/** 生效中或即将生效的常规活动，与候选商品键有交集即返回。 */
export function findRuleConflicts(
  products: CatalogProduct[],
  rules: ActivityRule[],
  candidateKeys: string[],
  excludeRuleId?: string
): ActivityRule[] {
  const candidates = new Set(candidateKeys.map(baseProductKey));
  if (!candidates.size) return [];
  return rules.filter(rule => {
    if (rule.id === excludeRuleId || !isActivityRuleOccupying(rule)) return false;
    return ruleCoveredProductKeys(rule, products).some(key => candidates.has(key));
  });
}

/** 米伴 × 以太坊已开启时，候选商品是否已被定制活动占用。 */
export function giftActivityConflicts(
  settings: GiftActivitySetting | null | undefined,
  candidateKeys: string[]
): boolean {
  if (!settings?.enabled || !candidateKeys.length) return false;
  const giftKeys = new Set((settings.productKeys || []).map(baseProductKey));
  return candidateKeys.some(key => giftKeys.has(baseProductKey(key)));
}
