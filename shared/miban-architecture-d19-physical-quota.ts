import { z } from "zod";

const evidenceText = z.string().trim().min(1).max(500).refine(value => !/[<>\u0000-\u001f]/.test(value), "实物额度资料不接受HTML或控制字符");
const confirmation = z.object({ actorId: z.string().regex(/^[1-9]\d*$/), confirmedAtMs: z.number().int().positive().max(8640000000000000) }).strict();
export const d19PhysicalQuotaSchema = z.object({
  mode: z.enum(["independent_packaging", "non_overlapping_allocation", "shared_components"]),
  allocationKey: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/, "额度标识仅支持字母数字及_.:-"),
  sourceReference: evidenceText,
  sourceConfirmed: z.boolean(),
  sourceConfirmation: confirmation.optional(),
  platformConfirmation: confirmation.extend({ reference: evidenceText }).strict().optional(),
}).strict();
export const d19PhysicalQuotaReviewsSchema = z.array(z.object({ skuId: z.string().min(1).max(80), reference: evidenceText }).strict()).min(1).max(100);
export type D19PhysicalQuota = z.infer<typeof d19PhysicalQuotaSchema>;
export type D19PhysicalQuotaReview = z.infer<typeof d19PhysicalQuotaReviewsSchema>[number];
export type D19QuotaSku = { id: string; physicalQuota?: D19PhysicalQuota; sourceSkuId?: string; netContentText?: string; quantityPerOrder?: number | string; unitLabel?: string; fruitCountPerUnit?: number | string };

export const D19_PHYSICAL_QUOTA_NOTICE = "默认仅支持独立包装或互不重叠可卖额度；sourceSkuId只继承素材，不共享实物库存。共用组成库存未启用。新套餐须来源确认、平台核对和有限库存后才能上架；全年计划仍扣全年承诺，不只扣首月。";

function declaration(quota?: D19PhysicalQuota): unknown {
  return quota ? { mode: quota.mode, allocationKey: quota.allocationKey, sourceReference: quota.sourceReference, sourceConfirmed: quota.sourceConfirmed } : null;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Called only with the CURRENT actor already read under the existing transaction's role/scope locks.
 * Incoming stamps are never trusted. The existing basics overlay/audit/UUID tables own all persistence.
 * No quantity is stored here: miban_limited_sku_state.stock_qty remains the sole quantity source. */
export function prepareD19PhysicalQuotaSave<T extends D19QuotaSku>(
  current: readonly D19QuotaSku[], next: readonly T[], actor: { id: number; role: string },
  reviews: readonly D19PhysicalQuotaReview[] = [], nowMs: number = Date.now(),
): T[] {
  if (!Number.isSafeInteger(actor.id) || actor.id <= 0 || !Number.isSafeInteger(nowMs) || nowMs <= 0 || nowMs > 8640000000000000) throw new Error("实物额度核对身份或时间无效");
  const reviewMap = new Map<string, D19PhysicalQuotaReview>();
  for (const review of reviews) {
    const parsed = d19PhysicalQuotaReviewsSchema.element.parse(review);
    if (actor.role !== "super_admin") throw new Error("仅平台当前超级管理员可核对实物额度");
    if (reviewMap.has(parsed.skuId) || !next.some(sku => sku.id === parsed.skuId)) throw new Error("实物额度核对规格无效或重复");
    reviewMap.set(parsed.skuId, parsed);
  }
  const output = next.map(sku => {
    const previous = current.find(old => old.id === sku.id)?.physicalQuota;
    const incoming = sku.physicalQuota ? d19PhysicalQuotaSchema.parse(sku.physicalQuota) : undefined;
    if (previous && !incoming) throw new Error("已有实物额度声明不可删除；请更新来源并重新核对");
    if (!incoming) {
      if (reviewMap.has(sku.id)) throw new Error("核对前须填写来源声明");
      return { ...sku };
    }
    // A caller may round-trip existing stamps, but may never forge, alter or copy them.
    if ((incoming.sourceConfirmation && !same(incoming.sourceConfirmation, previous?.sourceConfirmation)) ||
        (incoming.platformConfirmation && !same(incoming.platformConfirmation, previous?.platformConfirmation))) throw new Error("确认身份和时间只能由服务端写入，不可复制其他SKU的确认");
    const physicalIdentity = (item?: D19QuotaSku) => item ? [item.sourceSkuId, item.netContentText, item.quantityPerOrder, item.unitLabel, item.fruitCountPerUnit] : null;
    const changed = !same(declaration(previous), declaration(incoming)) || !same(physicalIdentity(current.find(old => old.id === sku.id)), physicalIdentity(sku));
    const quota: D19PhysicalQuota = {
      mode: incoming.mode, allocationKey: incoming.allocationKey, sourceReference: incoming.sourceReference, sourceConfirmed: incoming.sourceConfirmed,
      ...(!changed && previous?.sourceConfirmation ? { sourceConfirmation: previous.sourceConfirmation } : {}),
      ...(!changed && previous?.platformConfirmation ? { platformConfirmation: previous.platformConfirmation } : {}),
    };
    if (quota.mode === "shared_components") throw new Error("共用组成库存未启用；请使用独立包装或互不重叠可卖额度，不得分别不限可售");
    if (changed && quota.sourceConfirmed) quota.sourceConfirmation = { actorId: String(actor.id), confirmedAtMs: nowMs };
    const review = reviewMap.get(sku.id);
    if (review) {
      if (!quota.sourceConfirmed || !quota.sourceConfirmation) throw new Error("来源尚未确认，不能进行平台核对");
      quota.platformConfirmation = { actorId: String(actor.id), confirmedAtMs: nowMs, reference: review.reference };
    }
    return { ...sku, physicalQuota: quota };
  });
  assertD19UniqueAllocationKeys([{ key: "current", skus: output }]);
  return output;
}

/** Allocation identifiers identify separate physical packages/partitions, NOT a shared source document.
 * Distinct partitions must be checked by people; different strings are not proof of real separation. */
export function assertD19UniqueAllocationKeys(products: readonly { key: string; skus: readonly D19QuotaSku[] }[]): void {
  const seen = new Set<string>();
  for (const product of products) for (const sku of product.skus) {
    if (!sku.physicalQuota) continue;
    const quota = d19PhysicalQuotaSchema.parse(sku.physicalQuota);
    if (seen.has(quota.allocationKey)) throw new Error("同一独立实物额度标识不可分配给多个SKU，请先拆分互不重叠额度并重新核对");
    seen.add(quota.allocationKey);
  }
}

export function assertD19PhysicalQuotaSellable(sku: D19QuotaSku): D19PhysicalQuota {
  const quota = d19PhysicalQuotaSchema.safeParse(sku.physicalQuota);
  if (!quota.success || quota.data.mode === "shared_components" || !quota.data.sourceConfirmed || !quota.data.sourceConfirmation || !quota.data.platformConfirmation) throw new Error("实物额度待核对：须确认独立包装或不重叠可卖额度的来源，并由平台核对后再上架成交；共用组成库存未启用");
  return quota.data;
}

/** Quota mode is finite-only; -1 never proves independently allocated physical goods. */
export function assertD19PhysicalQuotaStock(stockQty: number): void {
  if (!Number.isSafeInteger(stockQty) || stockQty < 0 || stockQty > 2147483647) throw new Error("独立实物额度仅支持有限库存；不能以不限量代替实物核对");
}

export function isD19PhysicalQuotaSellable(sku: D19QuotaSku, stockQty: number): boolean {
  try { assertD19PhysicalQuotaSellable(sku); assertD19PhysicalQuotaStock(stockQty); return stockQty > 0; }
  catch { return false; }
}

/** Public catalog must not disclose internal evidence references or staff identifiers.
 * Preserve a marker so availability cannot mistake missing internal proof for an approval. */
export function redactD19PhysicalQuota<T extends { skus: readonly D19QuotaSku[] }>(product: T): T {
  return { ...product, skus: product.skus.map(sku => {
    const { physicalQuota: _physicalQuota, ...publicSku } = sku;
    return publicSku;
  }) } as T;
}

/** Copies images/description, never a source declaration or another SKU's review. */
export function resetD19CopiedQuota<T extends D19QuotaSku>(sku: T): T {
  const { physicalQuota: _physicalQuota, ...copy } = sku;
  return copy as T;
}
