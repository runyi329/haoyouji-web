import { isMibanD32SettledComplaintInTransaction } from "./miban-architecture-d32-communication";
import { assertD11CapabilityInTransaction, readD11CapabilitiesInTransaction } from "./miban-architecture-d11-capabilities";
import { authorizeMibanD10ServiceInTransaction, filterMibanD10ServiceOrdersInTransaction } from "./miban-architecture-d10";
import { readyD08Settlement } from "./miban-architecture-d08-runtime";
import { createHash } from "node:crypto";
import { assertD02FundingPolicyInTransaction } from "./miban-architecture-d02-policy";
import { d02FundingPolicyReviewReasons } from "../shared/miban-architecture-d02-policy";
import { TRPCError } from "@trpc/server";
import { router } from "./_core/trpc";
import { readMibanAftersaleItemsTerminalInTransaction } from "./miban-aftersale-items-terminal";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { MIBAN_SETTLEMENT_DDL } from "./miban-settlement-schema";
import { paymentDecimalUnits, paymentUnitsText, normalizeMibanPaymentAssetCode } from "../shared/miban-wallet-payment";
import type { StatementProjection, StatementClassification } from "../shared/miban-settlement-statements";
import {
  SETTLEMENT_EXTERNAL_PAYMENT_LABEL, settlementRuleSchema, settlementUnits, settlementMoney,
  settlementListSchema, settlementMyListSchema, settlementDetailSchema, settlementMyDetailSchema,
  settlementRuleInputSchema, settlementSaveRuleSchema, settlementReviewSchema, settlementRegisterPaymentSchema,
  type SettlementDetailDTO, type SettlementAssetDTO, type SettlementRuleDTO, type ExternalPaymentDTO,
  type SettlementSaveRuleInput, type SettlementReviewInput, type SettlementRegisterPaymentInput,
  type SettlementPageDTO, type SettlementListInput,
} from "../shared/miban-settlement";
export interface SettlementSqlExecutor { execute(sql: string, values?: any[]): Promise<any> }
export interface SettlementConnection extends SettlementSqlExecutor {
  beginTransaction(): Promise<any>; commit(): Promise<any>; rollback(): Promise<any>;
  release?: () => void; end?: () => Promise<any>;
}
export type SettlementConnectionFactory = () => Promise<SettlementConnection | null>;
export type SettlementActor = { id: number; role?: string };
// Lazy default connector: injected factories do not import/open the production connector.
const defaultConnection: SettlementConnectionFactory = async () => {
  if (process.env.NETWORK_FAIL_CLOSED === "1") unavailable();
  const { getDbTransactionConnection } = await import("./db");
  return await getDbTransactionConnection();
};
const forbidden = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "无此账本或规则的当前权限" }); };
const bad = (message: string): never => { throw new TRPCError({ code: "BAD_REQUEST", message }); };
const conflict = (message = "账本或规则版本已变化，请刷新后重试"): never => { throw new TRPCError({ code: "CONFLICT", message }); };
const unavailable = (): never => { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "结算基础设施或证据不可用，已停止操作；不会按空账本处理" }); };
const missing = (e: any) => (e?.code ?? e?.cause?.code) === "ER_NO_SUCH_TABLE";
const json = <T>(v: any): T => typeof v === "string" ? JSON.parse(v) : v;
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
/** JSON columns may reorder object keys. Compare every evidence field recursively,
 * preserving array order and scalar/decimal strings. Keep persisted event/UUID
 * input hashes above unchanged so existing requests retain their replay contract. */
const evidenceHash = (v: unknown) => createHash("sha256").update(JSON.stringify(v, (_key, value) => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
  const sorted: Record<string, unknown> = Object.create(null);
  for (const key of Object.keys(value).sort()) sorted[key] = value[key];
  return sorted;
})).digest("hex");
const zero = BigInt(0);
const scale = paymentDecimalUnits("1");
function validId(id: number, system = false) {
  if (!Number.isSafeInteger(id) || id < (system ? 0 : 1) || id > 2147483647) bad("编号无效");
}
/** MySQL DATETIME is UTC wall clock, independent of the process timezone. */
export function settlementUtcMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value !== "string") throw new Error("时间证据无效");
  const t = value.trim();
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,6})?$/.test(t) ? t.replace(" ", "T") + "Z" : t;
  if (!/(?:Z|[+-]\d{2}:\d{2})$/.test(iso)) throw new Error("时间证据缺少时区");
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) throw new Error("时间证据无效");
  return ms;
}
const iso = (ms: number) => new Date(ms).toISOString();
async function rows(db: SettlementSqlExecutor, sql: string, values: any[] = []): Promise<any[]> {
  try {
    const [result] = await db.execute(sql, values);
    if (!Array.isArray(result)) throw new Error("结算读取结果异常");
    return result;
  } catch (e) { if (missing(e)) unavailable(); throw e; }
}
async function connection<T>(factory: SettlementConnectionFactory, work: (db: SettlementConnection) => Promise<T>): Promise<T> {
  const db = await factory(); if (!db) return unavailable();
  try { return await work(db); } finally { if (db.release) db.release(); else await db.end?.(); }
}
async function transaction<T>(factory: SettlementConnectionFactory, work: (db: SettlementSqlExecutor) => Promise<T>): Promise<T> {
  return connection(factory, async db => {
    await db.beginTransaction();
    try { const out = await work(db); await db.commit(); return out; }
    catch (e) { try { await db.rollback(); } catch { /* original error */ } throw e; }
  });
}
/** Explicit mutation preflight outside business transaction; never called by reads/hooks. */
export async function ensureMibanSettlementInfrastructure(factory: SettlementConnectionFactory = defaultConnection): Promise<void> {
  await connection(factory, async db => { for (const ddl of MIBAN_SETTLEMENT_DDL) await db.execute(ddl, []); });
}
async function admin(db: SettlementSqlExecutor, actor: SettlementActor) {
  const user = await readCurrentMibanActor(db, actor);
  if (user.role !== "super_admin") forbidden();
  return user;
}
async function supplierLock(db: SettlementSqlExecutor, supplierId: number, actor?: SettlementActor) {
  const [supplier] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  if (Number(supplier?.active) !== 1) forbidden();
  if (actor) {
    const [member] = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, actor.id]);
    if (Number(member?.active) !== 1) forbidden();
    await assertD11CapabilityInTransaction(db, actor, String(supplierId), "financeConfirm");
  }
}
const orderSql = "SELECT id,orderNo,userId,ingredients,totalPrice,status,createdAt,confirmedAt,UNIX_TIMESTAMP(createdAt)*1000 AS order_created_at_ms,UNIX_TIMESTAMP(confirmedAt)*1000 AS confirmed_at_ms FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE";
async function orderLock(db: SettlementSqlExecutor, orderId: number) {
  const [order] = await rows(db, orderSql, [orderId]); if (!order) forbidden();
  // SQL epoch is authoritative for production TIMESTAMP; legacy injected fixtures
  // lacking this new alias retain the old explicit DATETIME parser contract.
  if (Object.prototype.hasOwnProperty.call(order, "order_created_at_ms")) {
    if (order.order_created_at_ms == null || !Number.isSafeInteger(Number(order.order_created_at_ms))) unavailable();
    order.createdAt = iso(Number(order.order_created_at_ms));
    if (order.confirmedAt != null) {
      if (order.confirmed_at_ms == null || !Number.isSafeInteger(Number(order.confirmed_at_ms))) unavailable();
      order.confirmedAt = iso(Number(order.confirmed_at_ms));
    }
  }
  return order;
}
function sourceSeller(seller: any, scope: any) {
  if (!seller || !scope || scope.source !== "new_order" || seller.supplier_id == null || Number(seller.supplier_id) !== Number(scope.supplier_id)) return null;
  try {
    const s = json<any>(seller.seller_json);
    if (s.source !== "order_snapshot" || s.status !== "verified" || !s.legalName || Number(s.supplierId) !== Number(seller.supplier_id)) return null;
    return { supplierId: Number(seller.supplier_id), legalName: String(s.legalName), entityType: s.entityType ?? null, profileVersion: s.profileVersion ?? null, source: "order_snapshot" };
  } catch { return null; }
}
async function sellerScope(db: SettlementSqlExecutor, orderId: number) {
  const ss = await rows(db, "SELECT * FROM miban_order_sellers WHERE order_id=? FOR SHARE", [orderId]);
  const sc = await rows(db, "SELECT * FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [orderId]);
  if (ss.length > 1 || sc.length > 1) forbidden();
  return { seller: ss[0] ?? null, scope: sc[0] ?? null, trusted: sourceSeller(ss[0], sc[0]) };
}
async function aftersale(db: SettlementSqlExecutor, order: any) {
  const current = await rows(db, "SELECT id,type,status,refund_status,user_id,order_id,order_no,supplier_id,version,active_order_id,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE", [order.id]);
  const legacy = await rows(db, "SELECT id,status FROM miban_aftersale_requests WHERE order_id=? ORDER BY id FOR UPDATE", [order.id]);
  return { current, legacy };
}
async function payments(db: SettlementSqlExecutor, orderId: number) {
  return rows(db, "SELECT * FROM miban_order_wallet_payments WHERE order_id=? ORDER BY asset_code FOR SHARE", [orderId]);
}
async function benefits(db: SettlementSqlExecutor, order: any) {
  return rows(db, "SELECT u.*,x.total_cents FROM miban_benefit_usages u JOIN miban_benefit_usage_orders x ON x.storefront=u.storefront AND x.usage_id=u.id AND x.user_id=u.user_id WHERE u.storefront='miban-limited' AND x.order_id=? ORDER BY u.rule_id FOR SHARE", [order.id]);
}
function positiveEntry(value: unknown): string {
  const s = String(value ?? ""); if (!/^[1-9]\d{0,19}$/.test(s)) throw new Error("缺少资金流水证据"); return s;
}
function canonicalPayments(raw: any[], order: any): { assets: SettlementAssetDTO[]; reasons: string[]; originals: any[] } {
  const assets: SettlementAssetDTO[] = [], reasons: string[] = [], originals: any[] = [], seen = new Set<string>();
  if (!raw.length) reasons.push("缺少实际原币付款记录，历史扣款字段不可替代");
  for (const p of raw) {
    try {
      const assetCode = normalizeMibanPaymentAssetCode(p.asset_code);
      if (assetCode !== p.asset_code || seen.has(assetCode) || Number(p.user_id) !== Number(order.userId) || Number(p.order_id) !== Number(order.id)) throw new Error("付款记录归属或币种重复异常");
      seen.add(assetCode);
      const received = settlementMoney(p.amount); if (settlementUnits(received) <= zero) throw new Error("原币付款必须大于零");
      const paymentEntryId = positiveEntry(p.payment_entry_id);
      const ref = settlementMoney(p.cny_value);
      // Validate valuation too, but never use it as native revenue.
      settlementMoney(p.price_cny); settlementMoney(p.price_usdt);
      let refunded = "0", refundEntryId: string | null = null;
      if (![0, 1].includes(Number(p.refunded))) throw new Error("退款标记异常");
      if (Number(p.refunded) === 1) {
        refundEntryId = positiveEntry(p.refund_entry_id);
        if (!p.refunded_at) throw new Error("退款缺少时间证据");
        settlementUtcMillis(p.refunded_at); refunded = received;
      } else if (p.refund_entry_id != null || p.refunded_at != null) throw new Error("退款证据与状态不一致");
      assets.push({ assetCode, received, refunded, fee: null, payable: null, referenceCny: ref, paymentEntryId, refundEntryId });
      originals.push({ assetCode, amount: received, paymentEntryId, referenceCny: ref, priceCny: settlementMoney(p.price_cny), priceUsdt: settlementMoney(p.price_usdt), quotedAt: iso(settlementUtcMillis(p.quoted_at)), savedAt: iso(settlementUtcMillis(p.created_at)) });
    } catch (e) { reasons.push(e instanceof Error ? e.message : "原币付款证据异常"); }
  }
  return { assets, reasons, originals };
}
/** Legacy numeric snapshot fields are accepted only if exact decimal text is representable in safe integer cents. No Number money arithmetic. */
function legacyCny(value: unknown): string {
  const text = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  const u = settlementUnits(text);
  if (u % paymentDecimalUnits("0.01") !== zero || u / paymentDecimalUnits("0.01") > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("历史优惠金额精度不可可靠解释");
  return paymentUnitsText(u);
}
function discountSnapshot(order: any, usageRows: any[]) {
  let originalCny: string | null = null, saleCny: string | null = null, discountCny: string | null = null;
  const reasons: string[] = [];
  try {
    saleCny = settlementMoney(order.totalPrice);
    const lines = json<any[]>(order.ingredients);
    if (!Array.isArray(lines) || !lines.length) throw new Error("缺少成交优惠快照");
    let original = zero, paid = zero;
    for (const line of lines) {
      const b = line.benefitSnapshot;
      if (!b || b.storefront !== "miban-limited") throw new Error("缺少可靠原始/成交/优惠金额快照");
      // Subscription snapshots explicitly retain per-period original values if present.
      const o = settlementUnits(legacyCny(b.originalCny)), p = settlementUnits(legacyCny(b.paidCny));
      const saved = settlementUnits(legacyCny(b.savedCny));
      if (o < p || o - p !== saved) throw new Error("优惠快照金额不一致");
      original += o; paid += p;
      if (b.ruleId != null && !usageRows.some(u => u.rule_id === b.ruleId)) throw new Error("缺少优惠使用记录证据");
    }
    if (paid !== settlementUnits(saleCny)) throw new Error("成交快照与订单金额不一致（订阅/历史金额待核对）");
    for (const u of usageRows) {
      if (Number(u.user_id) !== Number(order.userId)) throw new Error("优惠使用归属异常");
      const usage = json<any>(u.snapshot_json);
      if (!usage?.rule || usage.rule.id !== u.rule_id || !Array.isArray(usage.orders)) throw new Error("优惠使用快照异常");
      const entry = usage.orders.find((o: any) => Number(o.orderId) === Number(order.id));
      if (!entry || String(entry.totalCents) !== String(u.total_cents) || BigInt(String(u.total_cents)) * paymentDecimalUnits("0.01") !== paid) throw new Error("优惠使用与成交金额不一致");
    }
    originalCny = paymentUnitsText(original); discountCny = paymentUnitsText(original - paid);
  } catch (e) { reasons.push(e instanceof Error ? e.message : "优惠快照异常"); }
  return { originalCny, saleCny, discountCny, reasons };
}
type Snapshot = {
  orderId: number; orderNo: string; userId: number; orderCreatedAt: string;
  supplierId: number | null; seller: SettlementDetailDTO["seller"];
  rule: SettlementRuleDTO | null; assetsOriginal: any[]; benefitsOriginal: any[];
  originalCny: string | null; saleCny: string | null; discountCny: string | null;
  reviewReasons: string[]; historical: boolean;
};
async function selectedRule(db: SettlementSqlExecutor, supplierId: number, order: any): Promise<SettlementRuleDTO | null> {
  const created = settlementUtcMillis(order.createdAt);
  const [r] = await rows(db, "SELECT * FROM miban_settlement_rules WHERE supplier_id=? AND saved_at<=? AND order_cutoff<? ORDER BY version DESC LIMIT 1 FOR SHARE", [supplierId, created, Number(order.id)]);
  if (!r) return null;
  return { supplierId, version: Number(r.version), rule: settlementRuleSchema.parse(json(r.rule_json)), savedAt: iso(Number(r.saved_at)) };
}
async function buildSnapshot(db: SettlementSqlExecutor, order: any, historical: boolean): Promise<Snapshot> {
  const sc = await sellerScope(db, Number(order.id));
  const ps = canonicalPayments(await payments(db, Number(order.id)), order);
  const usages = await benefits(db, order);
  const d = discountSnapshot(order, usages);
  const reasons = [...ps.reasons, ...d.reasons];
  if (!sc.trusted) reasons.push("不可变法定卖家及新订单归属快照缺失或不一致，不能历史认领");
  let rule: SettlementRuleDTO | null = null;
  if (!historical && sc.trusted) rule = await selectedRule(db, sc.trusted.supplierId, order);
  if (!rule) reasons.push("下单时未保存适用合同规则，费率/周期/优惠承担方待核对");
  if (!historical && rule?.rule) reasons.push(...d02FundingPolicyReviewReasons(rule.rule));
  if (historical) reasons.push("历史订单未在付款事务建立账本，不套用新规则");
  if (rule?.rule?.discountBearer === "none" && d.discountCny != null && settlementUnits(d.discountCny) > zero) reasons.push("存在优惠但合同未指定承担方");
  return {
    orderId: Number(order.id), orderNo: String(order.orderNo), userId: Number(order.userId), orderCreatedAt: iso(settlementUtcMillis(order.createdAt)),
    supplierId: sc.trusted?.supplierId ?? null,
    seller: sc.trusted ? { legalName: sc.trusted.legalName, entityType: sc.trusted.entityType, profileVersion: sc.trusted.profileVersion, source: sc.trusted.source } : { legalName: null, entityType: null, profileVersion: null, source: "legacy_unknown" },
    rule, assetsOriginal: ps.originals, benefitsOriginal: usages.map(u => ({ ruleId: u.rule_id, snapshot: json(u.snapshot_json), totalCents: String(u.total_cents) })),
    originalCny: d.originalCny, saleCny: d.saleCny, discountCny: d.discountCny, reviewReasons: reasons, historical,
  };
}
function labels(state: SettlementDetailDTO) {
  state.statusLabel = state.recoveryRequired ? state.status === "refunded" ? "已退款／待扣回（未自动扣回）" : "已登记线下付款／原币退款待扣回（未自动扣回、未经渠道到账核验）" : ({ needs_review: "待核对", pending_settlement: "待结算", aftersale_hold: "售后暂缓", external_payment_recorded: SETTLEMENT_EXTERNAL_PAYMENT_LABEL, refunded: "已退款（原币证据）" })[state.status];
  return state;
}
async function calculate(db: SettlementSqlExecutor, order: any, ledger: any, now: number, cases?: Awaited<ReturnType<typeof aftersale>>, financialEvidence?: any): Promise<SettlementDetailDTO> {
  const snapshot = json<Snapshot>(ledger.snapshot_json);
  if (snapshot.orderId !== Number(order.id) || snapshot.userId !== Number(order.userId) || snapshot.orderNo !== String(order.orderNo)) forbidden();
  const current = cases ?? await aftersale(db, order);
  const ps = canonicalPayments(await payments(db, Number(order.id)), order);
  const sc = await sellerScope(db, Number(order.id));
  const usages = await benefits(db, order);
  const d = discountSnapshot(order, usages);
  const reasons = [...snapshot.reviewReasons, ...ps.reasons, ...d.reasons];
  if (snapshot.supplierId !== (sc.trusted?.supplierId ?? null) || snapshot.seller.legalName !== (sc.trusted?.legalName ?? null) || snapshot.seller.profileVersion !== (sc.trusted?.profileVersion ?? null)) reasons.push("当前卖家快照与账本原始快照不一致");
  const originalPaymentsMatch = evidenceHash(snapshot.assetsOriginal) === evidenceHash(ps.originals);
  if (!originalPaymentsMatch) reasons.push("原始付款记录与已冻结快照不一致");
  if (evidenceHash(snapshot.benefitsOriginal) !== evidenceHash(usages.map(u => ({ ruleId: u.rule_id, snapshot: json(u.snapshot_json), totalCents: String(u.total_cents) })))) reasons.push("优惠使用证据与已冻结快照不一致");
  if (snapshot.originalCny !== d.originalCny || snapshot.saleCny !== d.saleCny || snapshot.discountCny !== d.discountCny) reasons.push("订单成交优惠金额与已冻结快照不一致");
  if (ledger.review_flag_json != null) reasons.push("管理员标记待核对：" + String(json<any>(ledger.review_flag_json).note));
  const settledComplaints = new Set<string>();
  for (const c of current.current) if (c.status === "settled" && await isMibanD32SettledComplaintInTransaction(db, c)) settledComplaints.add(String(c.id));
  const disputed = current.current.some(c => {
    if (Number(c.user_id) !== Number(order.userId) || c.order_no !== order.orderNo) { reasons.push("售后证据归属异常"); return true; }
    if (c.status === "rejected" || settledComplaints.has(String(c.id))) return false;
    // Proven closed requires actual native refund evidence; the label alone cannot unblock payment.
    return !(c.status === "refunded" && c.refund_status === "refunded" && ps.assets.length > 0 && !ps.reasons.length && ps.assets.every(a => a.refundEntryId != null));
  }) || current.legacy.some(c => c.status !== "rejected");
  const external = ledger.external_payment_json == null ? null : json<ExternalPaymentDTO>(ledger.external_payment_json);
  const allRefunded = ps.assets.length > 0 && ps.reasons.length === 0 && originalPaymentsMatch && ps.assets.length === snapshot.assetsOriginal.length && ps.assets.every(a => settlementUnits(a.refunded) === settlementUnits(a.received));
  let eligibleAt: string | null = null;
  if (snapshot.rule?.rule) {
    const r = snapshot.rule.rule;
    let anchor: number | null = null;
    try {
      anchor = r.settlementTrigger === "payment_saved" ? snapshot.assetsOriginal.length ? Math.max(...snapshot.assetsOriginal.map(a => settlementUtcMillis(a.savedAt))) : null : order.status === "delivered" && order.confirmedAt != null ? settlementUtcMillis(order.confirmedAt) : null;
      if (anchor != null) eligibleAt = iso(anchor + r.delayDays * 86400000);
    } catch { reasons.push("结算周期时间证据异常"); }
  }
  if (order.status === "cancelled" && !allRefunded) reasons.push("取消标签不是退款证据，需核对原币退款");
  if (!["pending", "confirmed", "packing", "shipped", "delivered", "cancelled"].includes(order.status)) reasons.push("订单状态不可解释");
  const uniqueReasons = Array.from(new Set(reasons));
  const calculable = uniqueReasons.length === 0 && snapshot.rule?.rule != null;
  for (const a of ps.assets) {
    if (allRefunded) { a.fee = "0"; a.payable = "0"; }
    else if (calculable) {
      const net = settlementUnits(a.received) - settlementUnits(a.refunded);
      const fee = net * settlementUnits(snapshot.rule!.rule!.feeRate) / scale;
      a.fee = paymentUnitsText(fee); a.payable = paymentUnitsText(net - fee);
    }
  }
  const recoveryAssets = external ? external.assets.flatMap(p => {
    const a = ps.assets.find(x => x.assetCode === p.assetCode);
    const original = snapshot.assetsOriginal.find(x => x.assetCode === p.assetCode);
    if (!a || !original || !a.refundEntryId || a.received !== original.amount || a.paymentEntryId !== original.paymentEntryId || !snapshot.rule?.rule) return [];
    // An admin flag/dispute may make current payable unknown, but cannot erase a proven
    // native refund after external registration. This is a recovery flag, NOT a debit.
    const net = settlementUnits(a.received) - settlementUnits(a.refunded);
    const remaining = net - net * settlementUnits(snapshot.rule.rule.feeRate) / scale;
    const recovery = settlementUnits(p.amount) - remaining;
    return recovery > zero ? [{ assetCode: p.assetCode, amount: paymentUnitsText(recovery) }] : [];
  }) : [];
  const state: SettlementDetailDTO = {
    id: Number(ledger.id), orderId: snapshot.orderId, orderNo: snapshot.orderNo, supplierId: snapshot.supplierId, seller: copy(snapshot.seller),
    version: Number(ledger.version), status: allRefunded ? "refunded" : disputed ? "aftersale_hold" : uniqueReasons.length ? "needs_review" : external ? "external_payment_recorded" : "pending_settlement",
    statusLabel: "", assets: ps.assets, originalCny: snapshot.originalCny, saleCny: snapshot.saleCny, discountCny: snapshot.discountCny,
    discountBearer: snapshot.rule?.rule?.discountBearer ?? null, rule: copy(snapshot.rule), eligibleAt,
    reviewReasons: uniqueReasons, externalPayment: external, recoveryRequired: recoveryAssets.length > 0, recoveryAssets,
    createdAt: iso(Number(ledger.created_at)), updatedAt: iso(Number(ledger.updated_at)), readOnly: true, audits: [],
  };
  // Only stable new limited-product rows enter the new actual-entry proof layer.
  // Legacy whole-order fixtures/payloads retain their existing strict semantics;
  // no positive legacy entry ID is promoted into a verified partial-refund proof.
  const lines = json<any[]>(order.ingredients);
  if (Array.isArray(lines) && lines.length && lines.every(l => l.kind === "limited_product" && typeof l.productKey === "string" && l.skuId != null && Number.isSafeInteger(l.quantity))) {
    const proof = financialEvidence ?? await readMibanSettlementFinancialEvidence(db, String(order.id));
    applyFinancialEvidence(state, proof, order);
    const itemCases = await rows(db, "SELECT id,user_id,supplier_id,status,active_order_id,data_json FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE", [String(order.id)]);
    if (itemCases.some(c => Number(c.user_id) !== Number(order.userId) || Number(c.supplier_id) !== state.supplierId)) forbidden();
    if (!state.reviewReasons.length && await settlementItemsHold(db, itemCases, proof, order, state.supplierId!)) state.status = "aftersale_hold";
  }
  return labels(state);
}
async function recordEvent(db: SettlementSqlExecutor, key: string, action: string, actorId: number, input: unknown, before: unknown, response: any, ledgerId: number | null, supplierId: number | null, now: number, evidenceReference: string | null = null, note: string | null = null) {
  await db.execute("INSERT INTO miban_settlement_events (event_key,ledger_id,supplier_id,actor_id,action,input_hash,before_json,after_json,response_json,evidence_reference,note,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", [key, ledgerId, supplierId, actorId, action, hash(input), JSON.stringify(before ?? null), JSON.stringify(response), JSON.stringify(response), evidenceReference, note, now]);
}
async function replay<T>(db: SettlementSqlExecutor, key: string, input: unknown): Promise<T | null> {
  const [e] = await rows(db, "SELECT * FROM miban_settlement_events WHERE event_key=? FOR UPDATE", [key]);
  if (!e) return null;
  if (e.input_hash !== hash(input)) conflict("同一 UUID/eventKey 已用于不同内容，请核对后使用新请求");
  return json<T>(e.response_json);
}
async function persistState(db: SettlementSqlExecutor, ledger: any, state: SettlementDetailDTO, now: number) {
  state.version = Number(ledger.version) + 1; state.updatedAt = iso(now);
  const [result] = await db.execute("UPDATE miban_settlement_ledgers SET state_json=?,version=version+1,updated_at=? WHERE id=? AND version=?", [JSON.stringify(state), now, ledger.id, ledger.version]);
  if (Number(result.affectedRows) !== 1) conflict();
}
/** Existing physical transaction + actor/merchant/order locks owned by caller. Actor 0 is internal system only. */
export async function snapshotMibanSettlementInTransaction(db: SettlementSqlExecutor, orderId: number, actorId: number): Promise<SettlementDetailDTO> {
  validId(orderId); validId(actorId, true);
  const order = await orderLock(db, orderId);
  const cases = await aftersale(db, order);
  const [existing] = await rows(db, "SELECT * FROM miban_settlement_ledgers WHERE order_id=? FOR UPDATE", [orderId]);
  if (existing) return calculate(db, order, existing, Date.now(), cases);
  return insertSnapshot(db, order, actorId, false, cases);
}
async function insertSnapshot(db: SettlementSqlExecutor, order: any, actorId: number, historical: boolean, cases: Awaited<ReturnType<typeof aftersale>>) {
  const snapshot = await buildSnapshot(db, order, historical), now = Date.now();
  const placeholder = { id: 0, order_id: order.id, supplier_id: snapshot.supplierId, version: 1, snapshot_json: snapshot, state_json: {}, external_payment_json: null, review_flag_json: null, created_at: now, updated_at: now };
  const state = await calculate(db, order, placeholder, now, cases);
  const [r] = await db.execute("INSERT INTO miban_settlement_ledgers (order_id,supplier_id,version,snapshot_json,state_json,created_at,updated_at) VALUES (?,?,1,?,?,?,?)", [order.id, snapshot.supplierId, JSON.stringify(snapshot), JSON.stringify(state), now, now]);
  state.id = Number(r.insertId);
  await db.execute("UPDATE miban_settlement_ledgers SET state_json=? WHERE id=?", [JSON.stringify(state), state.id]);
  await recordEvent(db, `snapshot:${order.id}`, actorId === 0 ? "system_snapshot" : "snapshot", actorId, { orderId: Number(order.id), snapshot }, null, state, state.id, state.supplierId, now);
  return state;
}
/** No DDL/connection/commit/wallet writes. Same order lock serializes with refund and external payment. */
export async function syncMibanSettlementInTransaction(db: SettlementSqlExecutor, orderId: number, actorId: number, eventKey?: string): Promise<SettlementDetailDTO> {
  validId(orderId); validId(actorId, true);
  if (eventKey != null && (!eventKey.trim() || eventKey.length > 160 || /[\u0000-\u001f]/.test(eventKey))) bad("事件标识无效");
  const order = await orderLock(db, orderId), cases = await aftersale(db, order);
  let [ledger] = await rows(db, "SELECT * FROM miban_settlement_ledgers WHERE order_id=? FOR UPDATE", [orderId]);
  if (!ledger) {
    await insertSnapshot(db, order, actorId, true, cases);
    [ledger] = await rows(db, "SELECT * FROM miban_settlement_ledgers WHERE order_id=? FOR UPDATE", [orderId]);
    if (!ledger) unavailable();
  }
  const now = Date.now(), state = await calculate(db, order, ledger, now, cases);
  const input = { orderId, actorId, orderStatus: order.status, confirmedAt: order.confirmedAt == null ? null : iso(settlementUtcMillis(order.confirmedAt)), assets: state.assets, cases, reviewReasons: state.reviewReasons, externalPayment: state.externalPayment };
  const key = eventKey == null ? `sync:${orderId}:${hash(input)}` : `sync:${orderId}:${eventKey}`;
  const previous = await replay<SettlementDetailDTO>(db, key, input); if (previous) return previous;
  await persistState(db, ledger, state, now);
  await recordEvent(db, key, actorId === 0 ? "system_sync" : "sync", actorId, input, json(ledger.state_json), state, state.id, state.supplierId, now);
  return state;
}
export interface SettlementDependencies { connection?: SettlementConnectionFactory; ensureInfrastructure?: () => Promise<void>; now?: () => number }
export type MibanSettlementFinancialEvidenceReader = (db: SettlementSqlExecutor, orderId: string) => Promise<any>;
/** New paths consume A's verified actual-entry proof; legacy whole-refund payloads remain unchanged. */
export const readMibanSettlementFinancialEvidence: MibanSettlementFinancialEvidenceReader = async (db, orderId) => {
  const proof = await import("./miban-order-financial-evidence");
  const strictSql: SettlementSqlExecutor = { execute: async (sql, values) => {
    try { return await db.execute(sql, values); }
    catch (error: any) {
      if ((error?.code ?? error?.cause?.code) === "ER_NO_SUCH_TABLE") unavailable();
      // Logical proof failures may become verified:false; actual executor failures
      // must reject even if a fake driver omitted the usual MySQL error code.
      if (error && typeof error === "object" && !error.code) error.code = "MIBAN_EVIDENCE_SQL_UNAVAILABLE";
      throw error;
    }
  } };
  return proof.readMibanOrderFinancialEvidenceInTransaction(strictSql, orderId);
};
function applyFinancialEvidence(detail: SettlementDetailDTO, proof: any, order: any) {
  if (!proof?.verified || String(proof.orderId) !== String(order.id) || Number(proof.buyerId) !== Number(order.userId) || Number(proof.supplierId) !== detail.supplierId) {
    detail.reviewReasons.push("逐行原币与真实退款证据待核对：" + String(proof?.reason ?? "证据未验证"));
    for (const asset of detail.assets) { asset.fee = null; asset.payable = null; }
    detail.status = "needs_review"; return labels(detail);
  }
  try {
    if (!Array.isArray(proof.lines) || !proof.lines.length || !Array.isArray(proof.payments) || !Array.isArray(proof.executions)) throw new Error("原币分配缺失");
    const seen = new Set<string>();
    for (const asset of detail.assets) {
      const payment = proof.payments.find((p: any) => p.assetCode === asset.assetCode);
      if (!payment || String(payment.paymentEntryId) !== asset.paymentEntryId || settlementUnits(payment.amount) !== settlementUnits(asset.received)) throw new Error("实际付款与冻结分配不一致");
      let lineReceived = zero, lineRefunded = zero, executed = zero;
      for (const line of proof.lines) {
        const a = line.assets.find((p: any) => p.assetCode === asset.assetCode);
        if (!a) throw new Error("逐行资产缺失");
        const amount = settlementUnits(a.amount), refund = settlementUnits(a.refundedAmount);
        if (refund > amount || settlementUnits(a.remainingAmount) !== amount - refund) throw new Error("逐行累计退款超额或不守恒");
        lineReceived += amount; lineRefunded += refund;
      }
      for (const e of proof.executions.filter((e: any) => e.assetCode === asset.assetCode)) {
        const key = String(e.executionId) + ":" + e.assetCode;
        if (seen.has(key) || String(e.paymentEntryId) !== asset.paymentEntryId || !/^[1-9]\d{0,19}$/.test(String(e.refundEntryId)) || !Number.isSafeInteger(e.createdAtMs)) throw new Error("退款执行证据重复或不完整");
        seen.add(key); executed += settlementUnits(e.amount);
      }
      if (lineReceived !== settlementUnits(asset.received) || lineRefunded !== executed || executed > lineReceived) throw new Error("实际退款执行与逐行冻结不守恒");
      // Old whole-refund boolean and new verified executions are separate evidence layers.
      if (settlementUnits(asset.refunded) > executed) throw new Error("旧全额退款未纳入真实累计证据");
      asset.refunded = paymentUnitsText(executed);
      if (!detail.reviewReasons.length && detail.rule?.rule) {
        const net = lineReceived - executed, fee = net * settlementUnits(detail.rule.rule.feeRate) / scale;
        asset.fee = paymentUnitsText(fee); asset.payable = paymentUnitsText(net - fee);
      }
    }
    detail.recoveryAssets = detail.externalPayment ? detail.externalPayment.assets.flatMap(p => {
      const a = detail.assets.find(a => a.assetCode === p.assetCode);
      if (!a || !detail.rule?.rule) return [];
      const net = settlementUnits(a.received) - settlementUnits(a.refunded);
      const remaining = net - net * settlementUnits(detail.rule.rule.feeRate) / scale;
      const recovery = settlementUnits(p.amount) - remaining;
      return recovery > zero ? [{assetCode:p.assetCode,amount:paymentUnitsText(recovery)}] : [];
    }) : [];
    detail.recoveryRequired = detail.recoveryAssets.length > 0;
    if (!detail.reviewReasons.length && detail.assets.length && detail.assets.every(a => settlementUnits(a.refunded) === settlementUnits(a.received))) detail.status = "refunded";
  } catch (e) {
    detail.reviewReasons.push(e instanceof Error ? e.message : "退款来源异常"); detail.status = "needs_review";
    for (const a of detail.assets) { a.fee = null; a.payable = null; }
  }
  return labels(detail);
}
async function settlementItemsHold(db: SettlementSqlExecutor, itemCases: any[], proof: any, order: any, supplierId: number): Promise<boolean> {
  for (const c of itemCases) {
    if (c.active_order_id != null || !["rejected", "refunded", "received"].includes(c.status)) return true;
    if (c.status === "rejected") continue;
    if (!(await readMibanAftersaleItemsTerminalInTransaction(db, {orderId:String(order.id),buyerId:Number(order.userId),supplierId}, c, proof)).terminal) return true;
  }
  return false;
}
/** Read-only same-executor source for B/F. No DDL, sync, connection, commit or money writes. */
export async function readMibanSettlementProjectionInTransaction(db: SettlementSqlExecutor, input: {
  actor: SettlementActor; supplierId: number; orderId: number | string; administrator?: boolean; now?: number; financialEvidence?: MibanSettlementFinancialEvidenceReader;
}): Promise<StatementProjection> {
  validId(input.supplierId);
  if (!/^[1-9]\d{0,19}$/.test(String(input.orderId)) || (input.now != null && (!Number.isSafeInteger(input.now) || input.now < 0))) bad("订单或快照时间无效");
  const user = await readCurrentMibanActor(db, input.actor);
  if (input.administrator && user.role !== "super_admin") forbidden();
  await supplierLock(db, input.supplierId, input.administrator ? undefined : input.actor);
  if (!input.administrator) await authorizeMibanD10ServiceInTransaction(db, input.actor, String(input.supplierId), "settlement", String(input.orderId));
  const [order] = await rows(db, "SELECT id,orderNo,userId,ingredients,totalPrice,status,confirmedAt,UNIX_TIMESTAMP(createdAt)*1000 AS order_created_at_ms,UNIX_TIMESTAMP(confirmedAt)*1000 AS confirmed_at_ms FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [String(input.orderId)]);
  if (!order || order.order_created_at_ms == null || !Number.isSafeInteger(Number(order.order_created_at_ms))) unavailable();
  order.createdAt = iso(Number(order.order_created_at_ms));
  if (order.confirmedAt != null) { if (order.confirmed_at_ms == null || !Number.isSafeInteger(Number(order.confirmed_at_ms))) unavailable(); order.confirmedAt = iso(Number(order.confirmed_at_ms)); }
  const sc = await sellerScope(db, Number(order.id));
  if (!sc.trusted || sc.trusted.supplierId !== input.supplierId) forbidden();
  const cases = await aftersale(db, order);
  const itemCases = await rows(db, "SELECT id,user_id,supplier_id,status,active_order_id,data_json FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE", [String(order.id)]);
  if (itemCases.some(c => Number(c.user_id) !== Number(order.userId) || Number(c.supplier_id) !== input.supplierId)) forbidden();
  const proof = await (input.financialEvidence ?? readMibanSettlementFinancialEvidence)(db, String(order.id));
  const [ledger] = await rows(db, "SELECT * FROM miban_settlement_ledgers WHERE order_id=? FOR UPDATE", [String(order.id)]);
  if (!ledger) unavailable();
  const snapshot = json<Snapshot>(ledger.snapshot_json);
  if (Number(ledger.supplier_id) !== input.supplierId || snapshot.supplierId !== input.supplierId) forbidden();
  const asOf = input.now ?? Date.now();
  const detail = applyFinancialEvidence(await calculate(db, order, ledger, asOf, cases, proof), proof, order);
  if (!detail.reviewReasons.length && await settlementItemsHold(db, itemCases, proof, order, input.supplierId)) detail.status = "aftersale_hold";
  detail.audits = []; detail.readOnly = true;
  const classification: StatementClassification = detail.reviewReasons.length ? "needs_review" : detail.status === "aftersale_hold" ? "aftersale_hold" : detail.externalPayment ? "external_payment_recorded" : detail.status === "refunded" ? "refunded" : detail.eligibleAt == null || settlementUtcMillis(detail.eligibleAt) > asOf ? "not_due" : "reconcilable";
  return {orderId:String(order.id),ledgerId:String(ledger.id),orderCreatedAt:Number(order.order_created_at_ms),sourceDigest:evidenceHash({order,sc,cases,itemCases,snapshot,proof,ledgerVersion:ledger.version,reviewFlag:ledger.review_flag_json,externalPayment:ledger.external_payment_json,detail}),detail,financialEvidence:proof,classification};
}
export function createMibanSettlementService(deps: SettlementDependencies = {}) {
  const factory = deps.connection ?? defaultConnection, now = deps.now ?? Date.now;
  const ensure = deps.ensureInfrastructure ?? (() => readyD08Settlement(factory));
  // Unauthorized users cannot trigger DDL, even if cached ctx role still says administrator.
  const preflight = async (actor: SettlementActor): Promise<void> => {
    // DDL must wait for verified rollback and release, not merely a completed auth query.
    const db = await factory(); if (!db) return unavailable();
    try {
      await db.beginTransaction();
      try { await admin(db, actor); }
      finally { await db.rollback(); }
    } finally {
      if (db.release) await db.release();
      else if (db.end) await db.end();
      else unavailable();
    }
  };
  async function hint(id: number) {
    return connection(factory, async db => {
      const [row] = await rows(db, "SELECT id,order_id,supplier_id FROM miban_settlement_ledgers WHERE id=? LIMIT 1", [id]);
      if (!row) forbidden(); return row;
    });
  }
  async function authorizedLedger(db: SettlementSqlExecutor, actor: SettlementActor, input: { id: number; supplierId?: number }, administrator: boolean, initial: any) {
    const user = await readCurrentMibanActor(db, actor);
    if (administrator) { if (user.role !== "super_admin") forbidden(); }
    else { if (!input.supplierId) return forbidden(); await supplierLock(db, input.supplierId, actor); }
    if (administrator && initial.supplier_id != null) await supplierLock(db, Number(initial.supplier_id));
    if (!administrator) await authorizeMibanD10ServiceInTransaction(db, actor, String(input.supplierId), "settlement", String(initial.order_id));
    const order = await orderLock(db, Number(initial.order_id));
    const sc = await sellerScope(db, Number(order.id));
    if (!administrator && (!sc.trusted || sc.trusted.supplierId !== input.supplierId)) forbidden();
    const cases = await aftersale(db, order);
    const [ledger] = await rows(db, "SELECT * FROM miban_settlement_ledgers WHERE id=? FOR UPDATE", [input.id]);
    if (!ledger || Number(ledger.order_id) !== Number(order.id)) forbidden();
    const snapshot = json<Snapshot>(ledger.snapshot_json);
    if (!administrator && (Number(ledger.supplier_id) !== input.supplierId || snapshot.supplierId !== input.supplierId)) forbidden();
    return { order, ledger, cases };
  }
  async function detail(actor: SettlementActor, raw: { id: number; supplierId?: number }, administrator: boolean) {
    const input = administrator ? settlementDetailSchema.parse(raw) : settlementMyDetailSchema.parse(raw);
    const initial = await hint(input.id);
    return transaction(factory, async db => {
      const a = await authorizedLedger(db, actor, input, administrator, initial);
      const dto = await calculate(db, a.order, a.ledger, now(), a.cases);
      dto.readOnly = !administrator;
      if (administrator) dto.audits = (await rows(db, "SELECT action,actor_id,evidence_reference,note,created_at FROM miban_settlement_events WHERE ledger_id=? ORDER BY id DESC", [dto.id])).map(e => ({ action: e.action, actorId: Number(e.actor_id), evidenceReference: e.evidence_reference ?? null, note: e.note ?? null, createdAt: iso(Number(e.created_at)) }));
      return dto;
    });
  }
  async function list(actor: SettlementActor, raw: SettlementListInput, administrator: boolean): Promise<SettlementPageDTO> {
    const input = administrator ? settlementListSchema.parse(raw) : settlementMyListSchema.parse(raw);
    return transaction(factory, async db => {
      const user = await readCurrentMibanActor(db, actor);
      if (administrator) { if (user.role !== "super_admin") forbidden(); }
      else { if (!input.supplierId) return forbidden(); await supplierLock(db, input.supplierId, actor); }
      let candidates = await rows(db, `SELECT id,order_id,supplier_id FROM miban_settlement_ledgers${input.supplierId == null ? "" : " WHERE supplier_id=?"} ORDER BY order_id ASC`, input.supplierId == null ? [] : [input.supplierId]);
      if (!administrator) candidates = await filterMibanD10ServiceOrdersInTransaction(db, actor, String(input.supplierId), "settlement", candidates, candidate => String(candidate.order_id));
      const result: SettlementDetailDTO[] = [];
      for (const candidate of candidates) {
        const order = await orderLock(db, Number(candidate.order_id));
        const sc = await sellerScope(db, Number(order.id));
        if (!administrator && (!sc.trusted || sc.trusted.supplierId !== input.supplierId)) continue;
        const cases = await aftersale(db, order);
        const [ledger] = await rows(db, "SELECT * FROM miban_settlement_ledgers WHERE id=? FOR UPDATE", [candidate.id]);
        if (!ledger) forbidden();
        const snap = json<Snapshot>(ledger.snapshot_json);
        if (!administrator && (Number(ledger.supplier_id) !== input.supplierId || snap.supplierId !== input.supplierId)) continue;
        const dto = await calculate(db, order, ledger, now(), cases); dto.readOnly = !administrator;
        if (!input.status || input.status === dto.status) result.push(dto);
      }
      result.sort((a, b) => b.id - a.id);
      const offset = (input.page - 1) * input.pageSize;
      return { items: result.slice(offset, offset + input.pageSize), total: result.length, page: input.page, pageSize: input.pageSize };
    });
  }
  async function getRule(db: SettlementSqlExecutor, supplierId: number): Promise<SettlementRuleDTO> {
    const [r] = await rows(db, "SELECT * FROM miban_settlement_rules WHERE supplier_id=? ORDER BY version DESC LIMIT 1 FOR UPDATE", [supplierId]);
    return r ? { supplierId, version: Number(r.version), rule: settlementRuleSchema.parse(json(r.rule_json)), savedAt: iso(Number(r.saved_at)) } : { supplierId, version: 0, rule: null, savedAt: null };
  }
  async function writeLedger(actor: SettlementActor, input: SettlementReviewInput | SettlementRegisterPaymentInput, payment: boolean) {
    await preflight(actor); await ensure();
    const initial = await hint(input.id);
    return transaction(factory, async db => {
      const a = await authorizedLedger(db, actor, input, true, initial);
      if (payment) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "请在双方确认周期内登记外付凭证、由不同本人复核及商家确认收到资料后逐单登记；旧记录保留为未独立复核" });
      const operation = payment ? "external_payment_recorded" : "review";
      const eventInput = { operation, ...input }, key = `request:${actor.id}:${input.requestId}`;
      const previous = await replay<SettlementDetailDTO>(db, key, eventInput); if (previous) return previous;
      if (Number(a.ledger.version) !== input.expectedVersion) conflict();
      const before = await calculate(db, a.order, a.ledger, now(), a.cases);
      if (payment) {
        await persistMibanD24ExternalPaymentInTransaction(db, actor, input as SettlementRegisterPaymentInput, a, now(), before);
      } else {
        const p = input as SettlementReviewInput;
        // A confirmation can clear an explicit admin flag, never missing seller/payment/contract proofs.
        const flag = p.action === "flag_review" ? { evidenceReference: p.evidenceReference, note: p.note, actorId: actor.id } : null;
        await db.execute("UPDATE miban_settlement_ledgers SET review_flag_json=? WHERE id=? AND version=?", [flag == null ? null : JSON.stringify(flag), a.ledger.id, input.expectedVersion]);
        a.ledger.review_flag_json = flag;
      }
      const after = await calculate(db, a.order, a.ledger, now(), a.cases); after.readOnly = false;
      await persistState(db, a.ledger, after, now());
      await recordEvent(db, key, operation, actor.id, eventInput, before, after, after.id, after.supplierId, now(), input.evidenceReference, input.note);
      return after;
    });
  }
  return {
    adminList: (actor: SettlementActor, raw: SettlementListInput = {}) => list(actor, raw, true),
    myList: (actor: SettlementActor, raw: SettlementListInput & { supplierId: number }) => list(actor, raw, false),
    adminDetail: (actor: SettlementActor, raw: { id: number }) => detail(actor, raw, true),
    myDetail: (actor: SettlementActor, raw: { id: number; supplierId: number }) => detail(actor, raw, false),
    adminGetRule: (actor: SettlementActor, raw: { supplierId: number }) => {
      const input = settlementRuleInputSchema.parse(raw);
      return transaction(factory, async db => { await admin(db, actor); await supplierLock(db, input.supplierId); return getRule(db, input.supplierId); });
    },
    adminSaveRule: async (actor: SettlementActor, raw: SettlementSaveRuleInput): Promise<SettlementRuleDTO> => {
      const input = settlementSaveRuleSchema.parse(raw);
      await preflight(actor); await ensure();
      return transaction(factory, async db => {
        await admin(db, actor); await supplierLock(db, input.supplierId);
        await assertD02FundingPolicyInTransaction(db, input.supplierId, input.rule.fundingPolicy, now());
        const eventInput = { operation: "save_rule", ...input }, key = `request:${actor.id}:${input.requestId}`;
        const before = await getRule(db, input.supplierId);
        const previous = await replay<SettlementRuleDTO>(db, key, eventInput); if (previous) return previous;
        if (before.version !== input.expectedVersion) conflict();
        const [cutoff] = await rows(db, "SELECT COALESCE(MAX(id),0) AS orderCutoff FROM miban_orders");
        const saved = now();
        const after = { supplierId: input.supplierId, version: before.version + 1, rule: input.rule, savedAt: iso(saved) };
        await db.execute("INSERT INTO miban_settlement_rules (supplier_id,version,rule_json,saved_at,order_cutoff,actor_id) VALUES (?,?,?,?,?,?)", [input.supplierId, after.version, JSON.stringify(input.rule), saved, Number(cutoff.orderCutoff), actor.id]);
        await recordEvent(db, key, "save_rule", actor.id, eventInput, before, after, null, input.supplierId, saved, input.rule.contractReference, input.rule.note);
        return after;
      });
    },
    adminReview: async (actor: SettlementActor, raw: SettlementReviewInput) => writeLedger(actor, settlementReviewSchema.parse(raw), false),
    adminRegisterExternalPayment: async (actor: SettlementActor, raw: SettlementRegisterPaymentInput) => writeLedger(actor, settlementRegisterPaymentSchema.parse(raw), true),
  };
}
export function createMibanSettlementRouter(deps: SettlementDependencies = {}) {
  const service = createMibanSettlementService(deps);
  return router({
    adminList: mibanProtectedProcedure.input(settlementListSchema).query(({ ctx, input }) => service.adminList(ctx.user, input)),
    myList: mibanProtectedProcedure.input(settlementMyListSchema).query(({ ctx, input }) => service.myList(ctx.user, input)),
    adminDetail: mibanProtectedProcedure.input(settlementDetailSchema).query(({ ctx, input }) => service.adminDetail(ctx.user, input)),
    myDetail: mibanProtectedProcedure.input(settlementMyDetailSchema).query(({ ctx, input }) => service.myDetail(ctx.user, input)),
    adminGetRule: mibanProtectedProcedure.input(settlementRuleInputSchema).query(({ ctx, input }) => service.adminGetRule(ctx.user, input)),
    adminSaveRule: mibanProtectedProcedure.input(settlementSaveRuleSchema).mutation(({ ctx, input }) => service.adminSaveRule(ctx.user, input)),
    adminReview: mibanProtectedProcedure.input(settlementReviewSchema).mutation(({ ctx, input }) => service.adminReview(ctx.user, input)),
    adminRegisterExternalPayment: mibanProtectedProcedure.input(settlementRegisterPaymentSchema).mutation(({ ctx, input }) => service.adminRegisterExternalPayment(ctx.user, input)),
  });
}
export const mibanSettlementRouter = createMibanSettlementRouter();

/** One original persistence core for D24 and the legacy code path. The public legacy path is closed below. */
async function persistMibanD24ExternalPaymentInTransaction(db: SettlementSqlExecutor, actor: SettlementActor, input: Omit<SettlementRegisterPaymentInput, "id"> & { id: string | number }, a: { order: any; ledger: any; cases: Awaited<ReturnType<typeof aftersale>> }, nowMs: number, before: SettlementDetailDTO, d24Verification?: NonNullable<ExternalPaymentDTO["d24Verification"]>) {
        const p = input;
        if (before.status !== "pending_settlement" || before.reviewReasons.length || before.externalPayment || before.eligibleAt == null || settlementUtcMillis(before.eligibleAt) > nowMs) bad("本单尚不可登记付款：请核对合同、周期、原币证据及新旧售后");
        if (settlementUtcMillis(p.paidAt) > nowMs) bad("外部付款时间不得在未来");
        const expected = before.assets.filter(x => x.payable != null && settlementUnits(x.payable) > zero).map(x => ({ assetCode: x.assetCode, amount: x.payable! }));
        const supplied = p.assets.map(x => ({ assetCode: x.assetCode, amount: settlementMoney(x.amount) })).sort((x, y) => x.assetCode.localeCompare(y.assetCode));
        expected.sort((x, y) => x.assetCode.localeCompare(y.assetCode));
        if (!expected.length || hash(expected) !== hash(supplied)) bad("必须逐原币登记完整应结金额，不能换币、合并CNY估值、部分或超额登记");
        const external: ExternalPaymentDTO = { label: SETTLEMENT_EXTERNAL_PAYMENT_LABEL, evidenceReference: p.evidenceReference, note: p.note, paidAt: iso(settlementUtcMillis(p.paidAt)), recordedAt: iso(nowMs), recordedBy: actor.id, assets: supplied, ...(d24Verification ? { d24Verification } : {}) };
        await db.execute("UPDATE miban_settlement_ledgers SET external_payment_json=? WHERE id=? AND version=?", [JSON.stringify(external), a.ledger.id, input.expectedVersion]);
        a.ledger.external_payment_json = external;
}
/** Same physical transaction only. Caller has checked the entire confirmed statement before mutating any order.
 * This entry still verifies current platform role, active supplier, original ownership and persisted three-person proof. */
export async function registerMibanD24ExternalPaymentInTransaction(db: SettlementSqlExecutor, actor: SettlementActor, input: Omit<SettlementRegisterPaymentInput, "id"> & { id: string }, verification: NonNullable<ExternalPaymentDTO["d24Verification"]>, nowMs = Date.now()) {
  if (!/^[1-9]\d{0,19}$/.test(input.id)) bad("账本编号无效");
  await admin(db, actor);
  const [hint] = await rows(db, "SELECT id,order_id,supplier_id FROM miban_settlement_ledgers WHERE id=? LIMIT 1", [input.id]);
  if (!hint || hint.supplier_id == null) forbidden();
  await supplierLock(db, Number(hint.supplier_id));
  const order = await orderLock(db, hint.order_id), sc = await sellerScope(db, order.id);
  if (!sc.trusted || sc.trusted.supplierId !== Number(hint.supplier_id)) return forbidden();
  const cases = await aftersale(db, order);
  const [ledger] = await rows(db, "SELECT * FROM miban_settlement_ledgers WHERE id=? FOR UPDATE", [input.id]);
  if (!ledger || String(ledger.order_id) !== String(order.id) || Number(ledger.supplier_id) !== sc.trusted.supplierId || json<Snapshot>(ledger.snapshot_json).supplierId !== sc.trusted.supplierId) forbidden();
  const [confirmed] = await rows(db, "SELECT * FROM miban_settlement_statements WHERE id=? AND supplier_id=? FOR UPDATE", [verification.statementId, sc.trusted.supplierId]);
  if (!confirmed || Number(confirmed.revision) !== verification.revision || Number(confirmed.version) !== verification.statementVersion || confirmed.content_hash !== verification.contentHash || confirmed.platform_actor == null || confirmed.supplier_actor == null || Number(confirmed.platform_actor) === Number(confirmed.supplier_actor) || Number(confirmed.open_dispute) !== 0) conflict("当前双方确认已失效，不得沿旧凭证执行");
  const [revision] = await rows(db, "SELECT snapshot_json,content_hash FROM miban_settlement_statement_revisions WHERE statement_id=? AND revision=?", [verification.statementId, verification.revision]);
  if (!revision || revision.content_hash !== verification.contentHash) unavailable();
  const frozen = json<any>(revision.snapshot_json), frozenLine = frozen.lines?.find((x: any) => x.orderId === String(order.id) && x.ledgerId === input.id);
  const current = await readMibanSettlementProjectionInTransaction(db, { actor, supplierId: sc.trusted.supplierId, orderId: String(order.id), administrator: true, now: frozen.asOf });
  if (!frozenLine || frozenLine.sourceDigest !== current.sourceDigest || current.classification !== "reconcilable") conflict("本单实际资金或售后来源已变化，不得沿旧确认登记");
  const [saved] = await rows(db, "SELECT proof_json FROM miban_d24_external_proofs WHERE id=? AND supplier_id=? AND statement_id=? FOR UPDATE", [verification.proofId, sc.trusted.supplierId, verification.statementId]);
  const p = saved ? json<any>(saved.proof_json) : null, allocation = p?.input?.allocations?.find((x: any) => x.orderId === String(order.id));
  if (!p || p.appliedAtMs != null || p.recordedBy !== verification.recordedBy || p.reviewedBy !== verification.reviewedBy || p.merchantBy !== verification.merchantBy || new Set([p.recordedBy,p.reviewedBy,p.merchantBy]).size !== 3 || p.reviewedBy == null || p.merchantBy == null || p.input.expectedRevision !== verification.revision || p.input.expectedVersion !== verification.statementVersion || p.input.expectedContentHash !== verification.contentHash || !allocation || hash(allocation.assets) !== hash(input.assets) || p.input.evidenceReference !== input.evidenceReference || p.input.note !== input.note || new Date(p.input.paidAtMs).toISOString() !== input.paidAt) forbidden();
  const operation = "external_payment_recorded", eventInput = { operation, ...input, d24Verification: verification }, key = `d24-apply:${verification.proofId}:${input.id}`;
  const previous = await replay<SettlementDetailDTO>(db, key, eventInput); if (previous) return previous;
  if (Number(ledger.version) !== input.expectedVersion) conflict();
  const before = await calculate(db, order, ledger, nowMs, cases);
  await persistMibanD24ExternalPaymentInTransaction(db, actor, input, {order,ledger,cases}, nowMs, before, verification);
  const after = await calculate(db, order, ledger, nowMs, cases); after.readOnly = false;
  await persistState(db, ledger, after, nowMs);
  await recordEvent(db, key, operation, actor.id, eventInput, before, after, after.id, after.supplierId, nowMs, input.evidenceReference, input.note);
  return after;
}
