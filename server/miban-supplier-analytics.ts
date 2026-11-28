import { assertMibanD10FullSupplierAccessInTransaction } from "./miban-architecture-d10";
import { assertD11CapabilityInTransaction, readD11CapabilitiesInTransaction } from "./miban-architecture-d11-capabilities";
import { createHash } from "node:crypto";
import { createD42ReadMeter, type D42ReadMeter } from "./miban-architecture-d42-performance";
import { TRPCError } from "@trpc/server";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import type { MibanOrderFinancialEvidence } from "../shared/miban-order-financial-evidence";
import type { SettlementDetailDTO } from "../shared/miban-settlement";
import {
  supplierAnalyticsInputSchema, analyticsIdSchema, analyticsAssetSchema, analyticsUnits, analyticsUnitsText,
  analyticsBeijingDayBoundary, ANALYTICS_SETTLEMENT_CATEGORIES, MIBAN_SUPPLIER_ANALYTICS_VERSION,
  type SupplierAnalyticsInput, type SupplierAnalyticsDTO, type AnalyticsSettlementCategory,
} from "../shared/miban-supplier-analytics";

export interface AnalyticsSqlExecutor { execute(sql: string, values?: any[]): Promise<any> }
export interface AnalyticsConnection extends AnalyticsSqlExecutor {
  beginTransaction(): Promise<any>; commit(): Promise<any>; rollback(): Promise<any>;
  release?: () => void; end?: () => Promise<any>;
}
export type AnalyticsConnectionFactory = () => Promise<AnalyticsConnection | null>;
export type AnalyticsActor = { id: number; role?: string };
export type AnalyticsEvidenceReader = (db: AnalyticsSqlExecutor, orderId: string) => Promise<MibanOrderFinancialEvidence>;
export type AnalyticsProjection = { orderId: string; sourceDigest: string; detail: SettlementDetailDTO; classification: string };
export type AnalyticsProjectionReader = (db: AnalyticsSqlExecutor, input: {
  actor: AnalyticsActor; supplierId: string; orderId: string; administrator: boolean; now: number;
  financialEvidence: AnalyticsEvidenceReader;
}) => Promise<AnalyticsProjection>;
export type AnalyticsDependencies = { connection?: AnalyticsConnectionFactory; now?: () => number; readFinancialEvidence?: AnalyticsEvidenceReader; readSettlementProjection?: AnalyticsProjectionReader };
const unavailable = (message = "统计来源不可用，已停止读取；不会按零金额或空订单处理"): never => { throw new TRPCError({ code: "PRECONDITION_FAILED", message }); };
const forbidden = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "无此商家的当前经营统计权限" }); };
const idText = (v: unknown): string => analyticsIdSchema.parse(typeof v === "string" ? v : typeof v === "number" && Number.isSafeInteger(v) ? String(v) : "");
const parseJson = (v: any): any => typeof v === "string" ? JSON.parse(v) : v;
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const zero = BigInt(0);
const defaultConnection: AnalyticsConnectionFactory = async () => {
  if (process.env.NETWORK_FAIL_CLOSED === "1") unavailable();
  const { getDbTransactionConnection } = await import("./db");
  return getDbTransactionConnection();
};
const defaultEvidence: AnalyticsEvidenceReader = async (db, orderId) => {
  const { readMibanOrderFinancialEvidenceInTransaction } = await import("./miban-order-financial-evidence");
  return readMibanOrderFinancialEvidenceInTransaction(db, orderId);
};
const defaultProjection: AnalyticsProjectionReader = async (db, input) => {
  // Original B supplier schema is INT. Explicitly reject rather than round a bigint ID.
  if (BigInt(input.supplierId) > BigInt(2147483647) || BigInt(input.orderId) > BigInt(2147483647)) unavailable("当前应结源尚不支持此大编号，待平台核对");
  const { readMibanSettlementProjectionInTransaction } = await import("./miban-settlement");
  return readMibanSettlementProjectionInTransaction(db, { ...input, supplierId: Number(input.supplierId) });
};
async function rows(db: AnalyticsSqlExecutor, sql: string, values: any[] = []): Promise<any[]> {
  const [result] = await db.execute(sql, values);
  if (!Array.isArray(result)) unavailable("统计 SQL 返回异常");
  return result;
}
/** One read-only facade, one physical connection. Tag otherwise-untyped SQL faults so
 * a proof reader cannot mistake a driver failure for merely missing evidence. */
function readExecutor(connection: AnalyticsConnection, meter: D42ReadMeter): AnalyticsSqlExecutor {
  return { async execute(sql, values = []) {
    if (!/^SELECT\s/i.test(sql.trim()) || /;|\/\*|--|#|\b(?:INTO|OUTFILE|DUMPFILE|GET_LOCK|RELEASE_LOCK|SLEEP|BENCHMARK)\b/i.test(sql)) unavailable("经营统计只允许读取无副作用的单条SELECT，不允许写入或DDL");
    try {
      const response = await meter.measureSql(sql, () => connection.execute(sql, values));
      if (!Array.isArray(response) || !Array.isArray(response[0])) unavailable("统计SQL读取结果损坏，未返回空金额");
      return response;
    }
    catch (error: any) {
      if ((error?.code ?? error?.cause?.code) === "ER_NO_SUCH_TABLE") unavailable("统计必需表尚未就绪，不能显示假零");
      if (error && typeof error === "object" && !error.code) error.code = "MIBAN_ANALYTICS_SQL_FAILURE";
      throw error;
    }
  } };
}
async function transaction<T>(factory: AnalyticsConnectionFactory, work: (db: AnalyticsSqlExecutor) => Promise<T>, meter: D42ReadMeter): Promise<T> {
  const connection = await factory(); if (!connection) return unavailable();
  let began = false;
  try {
    await connection.beginTransaction(); began = true;
    const result = await work(readExecutor(connection, meter));
    await connection.commit(); began = false;
    return result;
  } catch (error) {
    if (began) { try { await connection.rollback(); } catch { unavailable("统计事务回滚结果不确定，必须重新核对；未返回成功"); } }
    throw error;
  } finally { if (connection.release) connection.release(); else await connection.end?.(); }
}
function timestamp(v: unknown): number {
  const ms = typeof v === "number" ? v : typeof v === "string" && /^\d+(?:\.0+)?$/.test(v) ? Number(v) : NaN;
  if (!Number.isSafeInteger(ms) || ms < 0) unavailable("订单 TIMESTAMP 瞬间不可解释，不能猜测时区");
  return ms;
}
function stableLines(order: any): Array<{ productKey: string; skuId: string; quantity: number }> {
  try {
    const raw = parseJson(order.ingredients);
    if (!Array.isArray(raw) || !raw.length) return [];
    if (raw.some(l => l.kind !== "limited_product" || typeof l.productKey !== "string" || !l.productKey || typeof l.skuId !== "string" || !l.skuId || !Number.isSafeInteger(l.quantity) || l.quantity < 1)) return [];
    return raw.map(l => ({ productKey: l.productKey, skuId: l.skuId, quantity: l.quantity }));
  } catch { return []; }
}
function selected(line: {productKey: string; skuId: string}, input: SupplierAnalyticsInput): boolean {
  return (!input.productKey || line.productKey === input.productKey) && (!input.skuId || line.skuId === input.skuId);
}
function add(map: Map<string, bigint>, code: string, units: bigint) { map.set(code, (map.get(code) ?? zero) + units); }
function quantitySum(lines: Array<{quantity: number}>): number {
  const sum = lines.reduce((s, l) => s + l.quantity, 0);
  if (!Number.isSafeInteger(sum)) unavailable("件数超出安全计数范围");
  return sum;
}
/** Proof remains A-owned. F checks adapter scope and all-asset conservation, never allocates. */
function validateProof(proof: MibanOrderFinancialEvidence, order: any, supplierId: string): void {
  if (!proof.verified || idText(proof.orderId) !== idText(order.id) || String(proof.supplierId) !== supplierId || proof.buyerId !== Number(order.userId) || !proof.sourceHash || !proof.lines.length || !proof.payments.length) throw new Error("逐行证据归属或摘要不一致");
  const orderLines = stableLines(order);
  if (orderLines.length !== proof.lines.length || orderLines.some((l,i) => l.productKey !== proof.lines[i].productKey || l.skuId !== proof.lines[i].skuId || l.quantity !== proof.lines[i].quantity)) throw new Error("冻结证据与真实订单稳定商品行不一致");
  const keys = new Set<string>(), assets = new Set<string>();
  for (const payment of proof.payments) {
    analyticsAssetSchema.parse(payment.assetCode); analyticsIdSchema.parse(payment.paymentEntryId);
    if (assets.has(payment.assetCode) || analyticsUnits(payment.amount) <= zero) throw new Error("付款币种重复或额度无效");
    assets.add(payment.assetCode);
  }
  const gross = new Map<string, bigint>(), refund = new Map<string, bigint>();
  for (const line of proof.lines) {
    if (!line.lineKey || keys.has(line.lineKey) || !line.productKey || !line.skuId || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || !Number.isSafeInteger(line.refundedQuantity) || line.refundedQuantity < 0 || line.refundedQuantity > line.quantity || line.remainingQuantity !== line.quantity - line.refundedQuantity) throw new Error("冻结商品行或数量不一致");
    keys.add(line.lineKey);
    const codes = new Set<string>();
    for (const a of line.assets) {
      if (!assets.has(a.assetCode) || codes.has(a.assetCode)) throw new Error("冻结行币种重复或未知");
      codes.add(a.assetCode);
      const g = analyticsUnits(a.amount), r = analyticsUnits(a.refundedAmount);
      if (r > g || analyticsUnits(a.remainingAmount) !== g - r) throw new Error("逐行累计原币退款超额或不守恒");
      add(gross, a.assetCode, g); add(refund, a.assetCode, r);
    }
    if (codes.size !== assets.size) throw new Error("冻结行缺少付款币种");
  }
  const executed = new Map<string, bigint>(), executions = new Set<string>(), entries = new Set<string>();
  for (const e of proof.executions) {
    const pay = proof.payments.find(p => p.assetCode === e.assetCode), key = e.executionId + ":" + e.assetCode, entry = e.assetCode + ":" + e.refundEntryId;
    analyticsIdSchema.parse(e.refundEntryId);
    if (!pay || e.paymentEntryId !== pay.paymentEntryId || executions.has(key) || entries.has(entry) || !Number.isSafeInteger(e.createdAtMs) || !e.items.length) throw new Error("实际退款执行重复或付款绑定缺失");
    executions.add(key); entries.add(entry); add(executed, e.assetCode, analyticsUnits(e.amount));
  }
  for (const p of proof.payments) if (gross.get(p.assetCode) !== analyticsUnits(p.amount) || (refund.get(p.assetCode) ?? zero) !== (executed.get(p.assetCode) ?? zero)) throw new Error("冻结行与实际付款/退款不守恒");
}

export function createMibanSupplierAnalyticsService(deps: AnalyticsDependencies = {}) {
  const factory = deps.connection ?? defaultConnection, now = deps.now ?? Date.now;
  const readFinancialEvidence = deps.readFinancialEvidence ?? defaultEvidence, readProjection = deps.readSettlementProjection ?? defaultProjection;
  return { async summary(actor: AnalyticsActor, raw: SupplierAnalyticsInput): Promise<SupplierAnalyticsDTO> {
    const input = supplierAnalyticsInputSchema.parse(raw);
    const meter = createD42ReadMeter("supplier_analytics");
    const result = await transaction(factory, async db => {
      const current = await readCurrentMibanActor(db, actor);
      const [supplier] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [input.supplierId]);
      if (!supplier || idText(supplier.id) !== input.supplierId || Number(supplier.active) !== 1) forbidden();
      if (current.role !== "super_admin") {
        const [member] = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [input.supplierId, actor.id]);
        if (Number(member?.active) !== 1) forbidden();
        await assertMibanD10FullSupplierAccessInTransaction(db, input.supplierId);
        await assertD11CapabilityInTransaction(db, current, input.supplierId, "financeConfirm");
      }
      const asOf = timestamp(now()), startAt = input.startDate ? analyticsBeijingDayBoundary(input.startDate) : null, endAt = input.endDate ? analyticsBeijingDayBoundary(input.endDate) : null;
      const candidates = await rows(db, "SELECT s.order_id FROM miban_supplier_order_scope s JOIN miban_orders o ON o.id=s.order_id WHERE s.supplier_id=? AND UNIX_TIMESTAMP(o.createdAt)*1000<=? AND (? IS NULL OR UNIX_TIMESTAMP(o.createdAt)*1000>=?) AND (? IS NULL OR UNIX_TIMESTAMP(o.createdAt)*1000<?) ORDER BY s.order_id ASC LIMIT 501", [input.supplierId, asOf, startAt, startAt, endAt, endAt]);
      meter.candidates(candidates.length);
      if (candidates.length > 500) unavailable("日期范围超过500订单，请缩小日期后查询；未返回部分合计");
      const candidateIds = candidates.map(c => idText(c.order_id));
      if (new Set(candidateIds).size !== candidateIds.length) unavailable("订单候选重复，不能重复统计金额");
      candidateIds.sort((a,b) => BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0);
      // Lock all candidate orders first: no order/case interleaving or a paginated total.
      const orders: any[] = [];
      for (const orderId of candidateIds) {
        const [order] = await rows(db, "SELECT id,userId,status,ingredients,scheduledShipDate,UNIX_TIMESTAMP(createdAt)*1000 AS order_created_at_ms FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [orderId]);
        if (!order || idText(order.id) !== orderId) forbidden();
        const createdAt = timestamp(order.order_created_at_ms);
        if (createdAt <= asOf && (startAt === null || createdAt >= startAt) && (endAt === null || createdAt < endAt)) orders.push(order);
      }
      const result: SupplierAnalyticsDTO = {
        definitionVersion: MIBAN_SUPPLIER_ANALYTICS_VERSION, actorId: String(actor.id), supplierId: input.supplierId, readOnly: true,
        asOf, timezone: "Asia/Shanghai", dateBasis: "order_created", startAt, endAt, sourceDigest: "",
        matchedOrders: 0, matchedQuantity: 0, unresolvedCandidateOrders: 0, verifiedOrders: 0, unknownOrders: 0, complete: true, nativeAssets: [],
        referenceCny: { amount: null, basis: "frozen_payment_reference_whole_order_only", knownOrders: 0, unknownOrders: 0 },
        settlement: ANALYTICS_SETTLEMENT_CATEGORIES.map(category => ({ category, orderCount: 0, unknownOrderCount: 0, assets: [] })),
        shipping: { unshippedOrders: 0, dueOrders: 0, futureOrders: 0, aftersaleHoldOrders: 0, refundReviewOrders: 0, fullyRefundedOrders: 0, unknownOrders: 0 },
        review: [], options: [],
      };
      const gross = new Map<string,bigint>(), refunds = new Map<string,bigint>(), settlements = new Map<AnalyticsSettlementCategory, Map<string,bigint>>(), options = new Map<string,{productKey:string;skuId:string}>(), sources: unknown[] = [];
      let reference = zero;
      for (const order of orders) {
        const orderId = idText(order.id), reasons: string[] = [];
        const scopes = await rows(db, "SELECT supplier_id,source FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [orderId]);
        if (scopes.length !== 1 || idText(scopes[0].supplier_id) !== input.supplierId) forbidden();
        const sellers = await rows(db, "SELECT supplier_id,seller_json FROM miban_order_sellers WHERE order_id=? FOR SHARE", [orderId]);
        if (sellers.length > 1 || sellers[0] && idText(sellers[0].supplier_id) !== input.supplierId) forbidden();
        let trusted = false;
        try { const s = parseJson(sellers[0]?.seller_json); trusted = scopes[0].source === "new_order" && s?.status === "verified" && s?.source === "order_snapshot" && !!s?.legalName && String(s.supplierId) === input.supplierId; } catch { /* unknown seller is not inherited from current catalogue */ }
        // Fixed order -> all aftersale cases -> proof/payment -> ledger source order.
        const cases = await rows(db, "SELECT user_id,supplier_id,status,refund_status FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE", [orderId]);
        const legacy = await rows(db, "SELECT status FROM miban_aftersale_requests WHERE order_id=? ORDER BY id FOR UPDATE", [orderId]);
        const itemCases = await rows(db, "SELECT id,user_id,supplier_id,status,active_order_id,data_json FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE", [orderId]);
        if (cases.concat(itemCases).some(c => Number(c.user_id) !== Number(order.userId) || c.supplier_id != null && String(c.supplier_id) !== input.supplierId)) forbidden();
        const failures = await rows(db, "SELECT failure_code FROM miban_operation_refund_failures WHERE order_id=? ORDER BY failure_key FOR UPDATE", [orderId]);
        let proof: MibanOrderFinancialEvidence | null = null;
        if (trusted) { proof = await readFinancialEvidence(db, orderId); if (proof.verified) { try { validateProof(proof, order, input.supplierId); } catch (e) { reasons.push(e instanceof Error ? e.message : "原币行证据异常"); } } else reasons.push(proof.reason || "缺逐行原币证据，待核对"); }
        else reasons.push("缺可信法定卖家/新订单冻结归属，历史不自动认领");
        if (proof?.verified && proof.executions.some(e => e.createdAtMs > asOf)) reasons.push("实际退款时间晚于统计asOf，源时钟待核对，未拼接未来退款");
        const verified = proof?.verified === true && reasons.length === 0;
        const lines = verified ? proof!.lines : stableLines(order);
        if (trusted) for (const l of lines) options.set(JSON.stringify([l.productKey,l.skuId]), {productKey:l.productKey,skuId:l.skuId});
        const matched = lines.filter(l => selected(l,input));
        if (input.productKey && !matched.length && lines.length) continue;
        if (!lines.length) reasons.push("真实订单缺稳定商品行，筛选命中数量不可确定；保留待核对候选而非可靠空结果");
        const allLines = lines.length > 0 && matched.length === lines.length;
        if (input.productKey && !lines.length) result.unresolvedCandidateOrders++; else result.matchedOrders++;
        result.matchedQuantity += quantitySum(matched);
        if (!Number.isSafeInteger(result.matchedQuantity)) unavailable("总件数超安全范围");
        if (verified) {
          result.verifiedOrders++;
          for (const l of proof!.lines.filter(l => selected(l,input))) for (const a of l.assets) { add(gross,a.assetCode,analyticsUnits(a.amount)); add(refunds,a.assetCode,analyticsUnits(a.refundedAmount)); }
        } else { result.unknownOrders++; result.complete = false; }
        // All dispute/refund facts read directly; never writes operations tasks for counts.
        const fullyRefunded = verified && proof!.lines.every(l => l.assets.every(a => analyticsUnits(a.remainingAmount) === zero));
        const refundReview = !verified || failures.length > 0 && !fullyRefunded || cases.some(c => ["needs_review","failed"].includes(c.refund_status) || (c.status === "refunded" || c.refund_status === "refunded") && !fullyRefunded) || order.status === "cancelled" && !fullyRefunded;
        let itemHold = false;
        for (const c of itemCases) {
          if (c.active_order_id != null || !["rejected","refunded","received"].includes(c.status)) { itemHold = true; break; }
          if (c.status === "rejected") continue;
          if (!verified) { itemHold = true; break; }
          const { readMibanAftersaleItemsTerminalInTransaction } = await import("./miban-aftersale-items-terminal");
          if (!(await readMibanAftersaleItemsTerminalInTransaction(db, {orderId,buyerId:Number(order.userId),supplierId:input.supplierId}, c, proof)).terminal) { itemHold = true; break; }
        }
        const hold = legacy.some(c => c.status !== "rejected") || cases.some(c => c.status !== "rejected" && !(c.status === "refunded" && c.refund_status === "refunded" && fullyRefunded)) || itemHold;
        if (["pending","confirmed","packing"].includes(order.status)) {
          result.shipping.unshippedOrders++;
          if (!trusted || !verified) result.shipping.unknownOrders++;
          else if (fullyRefunded) result.shipping.fullyRefundedOrders++;
          else if (refundReview) result.shipping.refundReviewOrders++;
          else if (hold) result.shipping.aftersaleHoldOrders++;
          else {
            let dueAt: number | null = null;
            try { dueAt = order.scheduledShipDate ? analyticsBeijingDayBoundary(String(order.scheduledShipDate)) : asOf; } catch { reasons.push("计划发货日期不可解释"); }
            if (dueAt === null) result.shipping.unknownOrders++; else if (dueAt <= asOf) result.shipping.dueOrders++; else result.shipping.futureOrders++;
          }
        }
        let category: AnalyticsSettlementCategory = "needs_review", projection: AnalyticsProjection | null = null, payableKnown = false;
        const [ledger] = await rows(db, "SELECT supplier_id,snapshot_json FROM miban_settlement_ledgers WHERE order_id=? FOR UPDATE", [orderId]);
        if (ledger) {
          const snapshot = parseJson(ledger.snapshot_json);
          if (String(ledger.supplier_id) !== input.supplierId || String(snapshot.supplierId) !== input.supplierId) forbidden();
        }
        if (!ledger) reasons.push("原应结账本不存在，未同步或补造，金额待核对");
        else if (verified) {
          projection = await readProjection(db, { actor: current, supplierId: input.supplierId, orderId, administrator: current.role === "super_admin", now: asOf, financialEvidence: async (executor,id) => { if (executor !== db || id !== orderId) unavailable("应结证据读取跨执行器/订单"); return proof!; } });
          if (idText(projection.orderId) !== orderId || String(projection.detail.supplierId) !== input.supplierId || !projection.sourceDigest) forbidden();
          const d = projection.detail;
          category = d.recoveryRequired ? "recovery_required" : ({ reconcilable:"due", not_due:"not_due", aftersale_hold:"aftersale_hold", needs_review:"needs_review", external_payment_recorded:"external_payment_recorded", refunded:"refunded" } as Record<string,AnalyticsSettlementCategory>)[projection.classification] ?? "needs_review";
          // No implicit fee/externally-paid allocation. Partial-line selection remains unknown.
          if (!allLines) { category = "needs_review"; reasons.push("商品/SKU仅命中部分行，应结缺冻结逐行投影，不计整单应结"); }
          else if (d.reviewReasons.length || category === "needs_review") reasons.push(...d.reviewReasons, "应结来源待核对");
          else {
            const monetary = category === "recovery_required" ? d.recoveryAssets : category === "external_payment_recorded" ? d.externalPayment?.assets ?? [] : d.assets.map(a => ({assetCode:a.assetCode,amount:a.payable}));
            payableKnown = monetary.length > 0 && monetary.every(a => a.amount !== null);
            if (payableKnown) {
              const map = settlements.get(category) ?? new Map<string,bigint>(), seen = new Set<string>();
              for (const a of monetary) { analyticsAssetSchema.parse(a.assetCode); if (seen.has(a.assetCode)) unavailable("应结投影币种重复"); seen.add(a.assetCode); add(map,a.assetCode,analyticsUnits(a.amount!)); }
              settlements.set(category,map);
            } else reasons.push("当前应结/登记/待扣回币量未知");
          }
          // B's reference is frozen and never used as native CNY. Subset intentionally unknown.
          if (allLines && !d.reviewReasons.length && d.assets.length && d.assets.every(a => a.referenceCny !== null)) {
            reference += d.assets.reduce((sum,a) => sum + analyticsUnits(a.referenceCny!),zero); result.referenceCny.knownOrders++;
          } else result.referenceCny.unknownOrders++;
        }
        if (!projection) result.referenceCny.unknownOrders++;
        const bucket = result.settlement.find(b => b.category === category)!; bucket.orderCount++; if (!payableKnown) bucket.unknownOrderCount++;
        if (reasons.length) result.review.push({orderId,reasons:Array.from(new Set(reasons))});
        sources.push({orderId,createdAt:timestamp(order.order_created_at_ms),status:order.status,proofHash:proof?.sourceHash??null,executions:proof?.executions??null,verified,projectionDigest:projection?.sourceDigest??null,lines:matched,cases,legacy,itemCases,failures,scheduledShipDate:order.scheduledShipDate,reasons});
      }
      if (input.productKey && !result.unresolvedCandidateOrders && !Array.from(options.values()).some(o => o.productKey === input.productKey && (!input.skuId || o.skuId === input.skuId))) throw new TRPCError({code:"BAD_REQUEST",message:"筛选商品/SKU不在当前授权订单范围，不能按名称猜测"});
      result.options = Array.from(options.values()).sort((a,b) => (a.productKey+":"+a.skuId).localeCompare(b.productKey+":"+b.skuId));
      result.nativeAssets = Array.from(gross.keys()).sort().map(assetCode => ({assetCode,gross:analyticsUnitsText(gross.get(assetCode)!),refunded:analyticsUnitsText(refunds.get(assetCode)??zero),net:analyticsUnitsText(gross.get(assetCode)!-(refunds.get(assetCode)??zero))}));
      for (const bucket of result.settlement) bucket.assets = Array.from(settlements.get(bucket.category)?.entries() ?? []).sort((a,b)=>a[0].localeCompare(b[0])).map(([assetCode,amount])=>({assetCode,amount:analyticsUnitsText(amount)}));
      result.referenceCny.amount = result.referenceCny.knownOrders ? analyticsUnitsText(reference) : null;
      result.sourceDigest = digest({definitionVersion:result.definitionVersion,input,asOf,sources});
      return result;
    }, meter);
    return { ...result, readMetrics: meter.snapshot(Date.now()) };
  } };
}
export function createMibanSupplierAnalyticsRouter(deps: AnalyticsDependencies = {}) {
  const service = createMibanSupplierAnalyticsService(deps);
  return router({summary:mibanProtectedProcedure.input(supplierAnalyticsInputSchema).query(({ctx,input}) => service.summary(ctx.user!,input))});
}
export const mibanSupplierAnalyticsRouter = createMibanSupplierAnalyticsRouter();
