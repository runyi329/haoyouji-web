import { d30DispatchPromiseSchema, type D30DispatchPromise } from "./miban-architecture-d30";
import { z } from "zod";
import { d19PhysicalQuotaSchema, d19PhysicalQuotaReviewsSchema } from "./miban-architecture-d19-physical-quota";
import type { LimitedProduct, LimitedProductSku } from "./miban-limited-products";

export const MIBAN_PRODUCT_BASICS_STOREFRONT = "miban-limited" as const;
export const PRODUCT_BASIC_INFORMATION_KEYS = ["origin", "standard", "storage", "shelfLife", "manufacturer", "dispatchLocation"] as const;
export type ProductBasicInformation = Partial<Record<(typeof PRODUCT_BASIC_INFORMATION_KEYS)[number], string>>;
export const PRODUCT_BASIC_INFORMATION_LABELS: Record<(typeof PRODUCT_BASIC_INFORMATION_KEYS)[number], string> = {
  origin: "产地", standard: "执行标准", storage: "储存", shelfLife: "保质期", manufacturer: "生产商", dispatchLocation: "发货地",
};
export const MIBAN_SHIPPING_PROVINCES = [
  "北京市", "天津市", "河北省", "山西省", "内蒙古自治区", "辽宁省", "吉林省", "黑龙江省", "上海市", "江苏省", "浙江省", "安徽省", "福建省", "江西省", "山东省", "河南省", "湖北省", "湖南省", "广东省", "广西壮族自治区", "海南省", "重庆市", "四川省", "贵州省", "云南省", "西藏自治区", "陕西省", "甘肃省", "青海省", "宁夏回族自治区", "新疆维吾尔自治区", "台湾省", "香港特别行政区", "澳门特别行政区",
] as const;
export const MIBAN_SHIPPING_COLLECT_NOTICE = "商品款线上支付，运费收货时向承运商另付";
export const MIBAN_SHIPPING_COLLECT_ACKNOWLEDGEMENT = "已知晓运费到付";
export type ProductShippingPolicy = {
  mode: "inherit" | "free" | "collect";
  coverage: "all" | "exclude" | "only";
  provinces: string[];
  dispatchPromise?: D30DispatchPromise;
};
export const DEFAULT_MIBAN_PRODUCT_SHIPPING: ProductShippingPolicy = { mode: "inherit", coverage: "all", provinces: [] };

const text = (max: number) => z.string().trim().min(1, "内容不能为空；未设置时请省略字段以保留原说明").max(max).refine(v => !/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v), "基础资料不接受HTML或控制字符");
/** Decimal text validation, not epsilon rounding: 1.001 or 0.1+0.2 are rejected. */
export function mibanProductPriceToCents(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 10_000_000)
    throw new Error("价格须为正数且不超过1000万元");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) throw new Error("价格最多两位小数，不可四舍五入保存");
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error("价格整数分无效");
  return cents;
}
const price = z.number().refine(value => {
  try { mibanProductPriceToCents(value); return true; } catch { return false; }
}, "价格须为正数、最多两位小数且不超过1000万元");
export const productBasicInformationSchema = z.object({
  origin: text(500).optional(), standard: text(500).optional(), storage: text(500).optional(),
  shelfLife: text(500).optional(), manufacturer: text(500).optional(), dispatchLocation: text(500).optional(),
}).strict();
export const productShippingPolicySchema = z.object({
  mode: z.enum(["inherit", "free", "collect"]),
  coverage: z.enum(["all", "exclude", "only"]),
  provinces: z.array(z.enum(MIBAN_SHIPPING_PROVINCES)).max(34),
  dispatchPromise: d30DispatchPromiseSchema.optional(),
}).strict().superRefine((s, ctx) => {
  if (new Set(s.provinces).size !== s.provinces.length) ctx.addIssue({ code: "custom", message: "配送省份不可重复", path: ["provinces"] });
  if (s.coverage === "all" && s.provinces.length) ctx.addIssue({ code: "custom", message: "全部地区模式不可附带省份", path: ["provinces"] });
  if (s.coverage !== "all" && !s.provinces.length) ctx.addIssue({ code: "custom", message: "限制配送范围须选择至少一个省级地区", path: ["provinces"] });
}).transform(s => ({ ...s, provinces: MIBAN_SHIPPING_PROVINCES.filter(p => s.provinces.includes(p)) }));
const skuId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/, "规格ID须为1至80位字母、数字、短横线或下划线");
export const productBasicsSkuSchema = z.object({
  id: skuId, sourceSkuId: skuId.optional(), physicalQuota: d19PhysicalQuotaSchema.optional(), name: text(100), subtitle: text(500), netContentText: text(500),
  packagingText: text(500).optional(), compositionText: text(500).optional(),
  priceCny: price, marketPriceCny: price.optional(), quantityPerOrder: z.number().int().min(1).max(10000),
  unitLabel: z.enum(["盒", "瓶", "套", "箱", "袋", "包", "支", "个", "份", "件", "只", "罐"]),
  fruitCountPerUnit: z.number().int().min(1).max(10000).optional(),
  maxPurchaseQty: z.number().int().min(1).max(20), active: z.boolean().default(false),
}).strict();
export type ProductBasicsSkuInput = z.input<typeof productBasicsSkuSchema>;
export type ProductBasicsSku = z.output<typeof productBasicsSkuSchema>;
export const productBasicsPatchSchema = z.object({
  name: text(100).optional(), information: productBasicInformationSchema.optional(),
  removeInformation: z.array(z.enum(PRODUCT_BASIC_INFORMATION_KEYS)).max(6).optional(),
  shipping: productShippingPolicySchema.optional(), skus: z.array(productBasicsSkuSchema).min(1).max(100).optional(),
}).strict().refine(p => (p.removeInformation?.length ?? 0) > 0 || p.name !== undefined || p.shipping !== undefined || p.skus !== undefined || (p.information && Object.keys(p.information).length > 0), "请提交至少一个基础资料字段");
export type ProductBasicsPatch = z.input<typeof productBasicsPatchSchema>;
/** Stored overlay contains only mutable fields; never serialize templates/images as an overlay. */
export type ProductBasicsOverride = {
  name?: string; information?: ProductBasicInformation; removeInformation?: (typeof PRODUCT_BASIC_INFORMATION_KEYS)[number][]; shipping?: ProductShippingPolicy; skus?: ProductBasicsSku[];
};
export type ProductBasicsAdminRecord = {
  productKey: string; version: number; name: string; information: ProductBasicInformation;
  shipping: ProductShippingPolicy; skus: ProductBasicsSku[]; baseProduct: LimitedProduct;
  canReviewPhysicalQuota?: boolean;
};
export const productBasicsStorefrontSchema = z.object({ storefront: z.literal(MIBAN_PRODUCT_BASICS_STOREFRONT) }).strict();
export const productBasicsSaveSchema = z.object({
  storefront: z.literal(MIBAN_PRODUCT_BASICS_STOREFRONT), productKey: skuId,
  version: z.number().int().min(0).max(2147483646), requestId: z.string().uuid(), patch: productBasicsPatchSchema,
  physicalQuotaReviews: d19PhysicalQuotaReviewsSchema.optional(),
}).strict();
export type ProductBasicsSaveInput = z.input<typeof productBasicsSaveSchema>;

const labelAliases: Record<keyof ProductBasicInformation, readonly string[]> = {
  origin: ["产地", "产区", "原产地", "产区资料"], standard: ["执行标准", "产品标准", "标准"],
  storage: ["储存", "储存方式", "储存条件", "贮存", "贮存条件", "保存方式"],
  shelfLife: ["保质期"], manufacturer: ["生产商", "生产厂家", "生产企业", "制造商"],
  dispatchLocation: ["发货地", "发货地点", "发货地址", "发货地区"],
};
export function getMibanProductBasicInformation(product: LimitedProduct): ProductBasicInformation {
  const result: ProductBasicInformation = {};
  for (const key of PRODUCT_BASIC_INFORMATION_KEYS) {
    const notice = product.detail.notices.find(n => labelAliases[key].includes(n.label));
    const logistics = product.detail.logistics.find(n => labelAliases[key].includes(n.title));
    const value = notice?.text ?? logistics?.description;
    if (value) result[key] = value;
  }
  return { ...result, ...product.productBasics?.information };
}
export function formatMibanProductShipping(policy: ProductShippingPolicy, product?: LimitedProduct): string {
  const shipping = productShippingPolicySchema.parse(policy);
  let modeText: string;
  if (shipping.mode === "free") modeText = "包邮";
  else if (shipping.mode === "collect") modeText = `不包邮／运费到付：${MIBAN_SHIPPING_COLLECT_NOTICE}`;
  else {
    const original = product && [
      ...product.detail.notices.filter(n => /^(配送|配送说明|配送范围|运费|物流说明|包邮|发货说明)$/.test(n.label)).map(n => n.text),
      ...product.detail.logistics.filter(n => /^(配送|配送说明|配送范围|运费|物流说明|包邮|发货说明)$/.test(n.title)).map(n => n.description),
    ].filter(Boolean).join("；");
    modeText = original || "配送及运费沿用商品原有说明，不新增包邮承诺";
  }
  if (shipping.dispatchPromise) {
    const p = shipping.dispatchPromise;
    const basis = (v: "tracking_entered" | "carrier_collected") => v === "carrier_collected" ? "按本运单揽收证据" : "仅按填单（非交付）";
    modeText += `；普通发货：${p.ordinary ? `付款成交后${p.ordinary.afterPaymentHours}自然小时内，${basis(p.ordinary.basis)}` : "无明确承诺，期限未知"}`;
    modeText += `；订阅每期：${p.subscription ? `本期计划日期后${p.subscription.calendarDaysAfterScheduledDate}自然日北京时间当日结束前，${basis(p.subscription.basis)}` : "无明确承诺，期限未知"}；发货不等于送达`;
  }
  if (shipping.coverage === "exclude") return `${modeText}；不配送地区：${shipping.provinces.join("、")}`;
  if (shipping.coverage === "only") return `${modeText}；仅配送地区：${shipping.provinces.join("、")}`;
  return modeText;
}
export const formatMibanProductShippingPolicy = formatMibanProductShipping;
export function parseMibanAddressProvince(address: string): string | null {
  if (typeof address !== "string") return null;
  const value = address.trim();
  return MIBAN_SHIPPING_PROVINCES.find(province => value.startsWith(province)) ?? null;
}
export type MibanProductShippingAddress = string | { province?: string | null; receiverAddress?: string | null; detail?: string | null };
export function assertMibanProductShipping(product: LimitedProduct, address: MibanProductShippingAddress, shippingPolicyAcknowledged = false): void {
  const policy = productShippingPolicySchema.parse(product.productBasics?.shipping ?? DEFAULT_MIBAN_PRODUCT_SHIPPING);
  if (policy.mode === "collect" && shippingPolicyAcknowledged !== true) throw new Error(`请先勾选“${MIBAN_SHIPPING_COLLECT_ACKNOWLEDGEMENT}”：${MIBAN_SHIPPING_COLLECT_NOTICE}`);
  if (policy.coverage === "all") return;
  // Structured province takes precedence, even when invalid. Never search an address's body for a province.
  const province = typeof address === "string" ? parseMibanAddressProvince(address)
    : address?.province ? (MIBAN_SHIPPING_PROVINCES.includes(address.province as any) ? address.province : null)
    : parseMibanAddressProvince(address?.receiverAddress ?? address?.detail ?? "");
  if (!province) throw new Error("无法识别收货省份，请选择规范省级地区或以完整省级名称填写地址");
  const isListedProvince = policy.provinces.some(allowed => allowed === province);
  if ((policy.coverage === "only" && !isListedProvince) || (policy.coverage === "exclude" && isListedProvince)) throw new Error(`商品暂不配送至${province}，请选择支持配送的收货地址`);
}
export function toProductBasicsSku(sku: LimitedProductSku): ProductBasicsSku {
  return {
    id: sku.id, ...(sku.sourceSkuId ? { sourceSkuId: sku.sourceSkuId } : {}), name: sku.name,
    ...(sku.physicalQuota ? { physicalQuota: structuredClone(sku.physicalQuota) } : {}),
    subtitle: sku.subtitle, netContentText: sku.netContentText, priceCny: sku.priceCny,
    ...(sku.packagingText !== undefined ? { packagingText: sku.packagingText } : {}),
    ...(sku.compositionText !== undefined ? { compositionText: sku.compositionText } : {}),
    ...(sku.marketPriceCny !== undefined ? { marketPriceCny: sku.marketPriceCny } : {}),
    quantityPerOrder: sku.quantityPerOrder, unitLabel: sku.unitLabel,
    ...(sku.fruitCountPerUnit !== undefined ? { fruitCountPerUnit: sku.fruitCountPerUnit } : {}),
    maxPurchaseQty: sku.maxPurchaseQty, active: sku.active,
  };
}
/** Pure merge validator. skus is a full list: omitted existing IDs are rejected, not deleted. */
export function validateMibanProductBasicsPatch(base: LimitedProduct, current: LimitedProduct, raw: ProductBasicsPatch, catalog: LimitedProduct[] = [current]): ProductBasicsOverride {
  const patch = productBasicsPatchSchema.parse(raw);
  const result: ProductBasicsOverride = {
    ...(current.card.title !== base.card.title || current.detail.title !== base.detail.title ? { name: current.detail.title } : {}),
    information: { ...current.productBasics?.information, ...patch.information },
    shipping: patch.shipping ?? current.productBasics?.shipping ?? { ...DEFAULT_MIBAN_PRODUCT_SHIPPING, provinces: [] },
    skus: current.skus.map(toProductBasicsSku),
    ...(patch.name !== undefined ? { name: patch.name } : {}),
  };
  const removed = new Set(current.productBasics?.removeInformation ?? []);
  for (const key of patch.removeInformation ?? []) { removed.add(key); delete result.information?.[key]; }
  for (const key of PRODUCT_BASIC_INFORMATION_KEYS) if (patch.information?.[key] !== undefined) removed.delete(key);
  for (const key of Array.from(removed)) delete result.information?.[key];
  result.removeInformation = PRODUCT_BASIC_INFORMATION_KEYS.filter(key => removed.has(key));
  if (!patch.skus) return result;
  const ids = new Set(patch.skus.map(s => s.id));
  if (ids.size !== patch.skus.length) throw new Error("规格ID不可重复");
  if (current.skus.some(s => !ids.has(s.id))) throw new Error("已有规格不可删除；请保留稳定ID并设置停用");
  result.skus = patch.skus.map(sku => {
    const original = base.skus.find(s => s.id === sku.id);
    const existing = current.skus.find(s => s.id === sku.id);
    if (!existing && catalog.some(p => p.key !== base.key && p.skus.some(s => s.id === sku.id))) throw new Error("规格ID已属于其他商品，不可挪用");
    if (original && sku.sourceSkuId) throw new Error("已有模板规格不可替换图片来源或身份");
    if (existing && !original && sku.sourceSkuId !== existing.sourceSkuId) throw new Error("新增规格的图片来源身份一经保存不可变");
    if (!original && (!sku.sourceSkuId || !base.skus.some(s => s.id === sku.sourceSkuId))) throw new Error("新增规格须选择本商品既有模板sourceSkuId，不可跨商品复制");
    return sku;
  });
  return result;
}
/** Always returns a fresh object with version=0 metadata, even when the override table is absent. */
export function resolveMibanProductBasics(base: LimitedProduct, override?: ProductBasicsOverride | null, version = 0): LimitedProduct {
  const product: LimitedProduct = structuredClone(base);
  if (!Number.isSafeInteger(version) || version < 0) throw new Error("商品基础资料版本无效");
  if (override) {
    override = productBasicsPatchSchema.parse(override);
    if (override.skus) {
      if (new Set(override.skus.map(s => s.id)).size !== override.skus.length) throw new Error("规格ID不可重复");
      if (base.skus.some(s => !override!.skus!.some(next => next.id === s.id))) throw new Error("已有规格不可删除；请设置停用");
      if (override.skus.some(s => base.skus.some(original => original.id === s.id) && s.sourceSkuId)) throw new Error("已有模板规格不可替换图片来源或身份");
    }
  }
  if (override?.name !== undefined) { product.card.title = override.name; product.detail.title = override.name; }
  const information = { ...getMibanProductBasicInformation(base), ...override?.information };
  for (const key of override?.removeInformation ?? []) {
    // A tombstone must suppress template fallback as well as an override value.
    information[key] = "";
    product.detail.notices = product.detail.notices.filter(n => !labelAliases[key].includes(n.label));
    product.detail.logistics = product.detail.logistics.filter(n => !labelAliases[key].includes(n.title));
  }
  for (const key of PRODUCT_BASIC_INFORMATION_KEYS) {
    if (override?.information?.[key] === undefined || override?.removeInformation?.includes(key)) continue;
    const notice = product.detail.notices.find(n => labelAliases[key].includes(n.label));
    const logistics = product.detail.logistics.find(n => labelAliases[key].includes(n.title));
    if (notice) notice.text = information[key]!;
    if (logistics) logistics.description = information[key]!;
    if (!notice && !logistics) product.detail.notices.push({ label: PRODUCT_BASIC_INFORMATION_LABELS[key], text: information[key]! });
  }
  if (override?.skus) product.skus = override.skus.map(sku => {
    const original = base.skus.find(s => s.id === sku.id);
    if (original) return { ...structuredClone(original), ...sku };
    const source = base.skus.find(s => s.id === sku.sourceSkuId);
    if (!source) throw new Error("新增规格图片来源无效");
    // Do NOT clone source prices, featured flag, quantity or other mutable defaults. Images only.
    return { ...sku,
      ...(source.image ? { image: source.image } : {}),
      ...(source.heroImages ? { heroImages: [...source.heroImages] } : {}),
      ...(source.detailImage ? { detailImage: source.detailImage } : {}),
      ...(source.detailImages ? { detailImages: [...source.detailImages] } : {}),
      productBasics: { isNew: true as const, sourceSkuId: source.id },
    };
  });
  const shipping = structuredClone(override?.shipping ?? DEFAULT_MIBAN_PRODUCT_SHIPPING);
  product.productBasics = { version, information, removeInformation: [...(override?.removeInformation ?? [])], shipping, shippingText: formatMibanProductShipping(shipping, base), addedSkuIds: product.skus.filter(s => s.productBasics?.isNew).map(s => s.id) };
  return product;
}
export function toProductBasicsAdminRecord(base: LimitedProduct, resolved: LimitedProduct): ProductBasicsAdminRecord {
  return { productKey: base.key, version: resolved.productBasics?.version ?? 0, name: resolved.detail.title,
    information: getMibanProductBasicInformation(resolved), shipping: structuredClone(resolved.productBasics?.shipping ?? DEFAULT_MIBAN_PRODUCT_SHIPPING),
    skus: resolved.skus.map(toProductBasicsSku), baseProduct: structuredClone(base) };
}
