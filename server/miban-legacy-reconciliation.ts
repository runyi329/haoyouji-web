import { createHash, randomUUID } from "node:crypto";
import { readyD08Legacy } from "./miban-architecture-d08-runtime";
import { TRPCError } from "@trpc/server";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { MIBAN_LEGACY_RECONCILIATION_DDL } from "./miban-legacy-reconciliation-schema";
import { MIBAN_PAYMENT_ASSETS } from "../shared/miban-wallet-payment";
import { LEGACY_REVIEW_LABEL, legacyIdSchema, legacyMoney, legacyUnits, legacyListSchema, legacyDetailSchema, legacyRegisterSchema, legacyReviewSchema, type LegacyEvidenceInput, type LegacyEvidenceDTO, type LegacyDetailDTO, type LegacyListInput, type LegacyRegisterInput, type LegacyReviewInput, type LegacyPageDTO } from "../shared/miban-legacy-reconciliation";

export interface LegacySqlExecutor { execute(sql: string, values?: any[]): Promise<any> }
export interface LegacyConnection extends LegacySqlExecutor { beginTransaction(): Promise<any>; commit(): Promise<any>; rollback(): Promise<any>; release?: () => void; end?: () => Promise<any> }
export type LegacyConnectionFactory = () => Promise<LegacyConnection | null>;
export type LegacyActor = { id: number; role?: string };
function unavailable(message = "历史证据基础设施不可用，已停止核对；不按空清单处理"): never { throw new TRPCError({ code: "PRECONDITION_FAILED", message }); }
function bad(message: string): never { throw new TRPCError({ code: "BAD_REQUEST", message }); }
function conflict(message = "版本或真实来源已变化，请刷新核对；草稿可以保留"): never { throw new TRPCError({ code: "CONFLICT", message }); }
function forbidden(): never { throw new TRPCError({ code: "FORBIDDEN", message: "仅本人当前平台管理员可核对历史证据" }); }
const defaultConnection: LegacyConnectionFactory = async () => {
  if (process.env.NETWORK_FAIL_CLOSED === "1") unavailable("NETWORK_FAIL_CLOSED：未配置隔离来源，停止核对");
  const { getDbTransactionConnection } = await import("./db");
  return getDbTransactionConnection();
};
const parse = <T>(value: any): T => typeof value === "string" ? JSON.parse(value) : value;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
export function mibanLegacySourceHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value, (_key, v) => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return v;
    const sorted: Record<string, unknown> = Object.create(null);
    for (const key of Object.keys(v).sort()) sorted[key] = v[key];
    return sorted;
  })).digest("hex");
}
async function rows(db: LegacySqlExecutor, sql: string, values: any[] = []): Promise<any[]> {
  try { const [result] = await db.execute(sql, values); if (!Array.isArray(result)) throw new Error("历史证据读取结果异常"); return result; }
  catch (e: any) { if ((e?.code ?? e?.cause?.code) === "ER_NO_SUCH_TABLE") unavailable(); throw e; }
}
async function connected<T>(factory: LegacyConnectionFactory, work: (db: LegacyConnection) => Promise<T>): Promise<T> {
  const db = await factory(); if (!db) return unavailable();
  try { return await work(db); } finally { if (db.release) db.release(); else await db.end?.(); }
}
async function transaction<T>(factory: LegacyConnectionFactory, work: (db: LegacySqlExecutor) => Promise<T>): Promise<T> {
  return connected(factory, async db => {
    await db.beginTransaction();
    let committing = false;
    try { const out = await work(db); committing = true; await db.commit(); return out; }
    catch (e) {
      try { await db.rollback(); } catch { return unavailable("回滚结果不确定：停止操作，请人工核对同一UUID，勿自动重投"); }
      if (committing) return unavailable("提交结果不确定：停止操作，请人工核对同一UUID，勿自动重投");
      throw e;
    }
  });
}
async function admin(db: LegacySqlExecutor, actor: LegacyActor) {
  const current = await readCurrentMibanActor(db, actor); if (current.role !== "super_admin") forbidden(); return current;
}
/** Explicit authorized mutation preflight only; never inside business transaction or a query. */
export async function ensureMibanLegacyReconciliationInfrastructure(factory: LegacyConnectionFactory = defaultConnection): Promise<void> {
  await connected(factory, async db => { for (const ddl of MIBAN_LEGACY_RECONCILIATION_DDL) await db.execute(ddl, []); });
}
const orderSql = "SELECT CAST(id AS CHAR) AS id,orderNo,CAST(userId AS CHAR) AS userId,status,ingredients,CAST(totalPrice AS CHAR) AS totalPrice,CAST(walletDeductCny AS CHAR) AS walletDeductCny,CAST(walletDeductUsdt AS CHAR) AS walletDeductUsdt,subscriptionGroupId,UNIX_TIMESTAMP(createdAt)*1000 AS order_created_at_ms FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE";
async function orderLock(db: LegacySqlExecutor, orderId: string): Promise<any> { const [order] = await rows(db, orderSql, [orderId]); if (!order) forbidden(); return order; }
function instant(value: any): number | null {
  if (value === null || value === undefined) return null;
  const ms = Number(value); return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
}
function exactId(value: any): string { return legacyIdSchema.parse(typeof value === "string" ? value : Number.isSafeInteger(value) ? String(value) : ""); }
function positive(value: any): string { const amount = legacyMoney(value); if (legacyUnits(amount) <= BigInt(0)) bad("原币额度必须大于零"); return amount; }
async function original(db: LegacySqlExecutor, orderId: string) {
  const sellers = await rows(db, "SELECT order_id,CAST(supplier_id AS CHAR) AS supplier_id,seller_json FROM miban_order_sellers WHERE order_id=? FOR SHARE", [orderId]);
  const scopes = await rows(db, "SELECT order_id,CAST(supplier_id AS CHAR) AS supplier_id,source FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [orderId]);
  const payments = await rows(db, "SELECT CAST(order_id AS CHAR) AS order_id,CAST(user_id AS CHAR) AS user_id,asset_code,CAST(amount AS CHAR) AS amount,CAST(payment_entry_id AS CHAR) AS payment_entry_id,price_cny,price_usdt,cny_value,quoted_at,refunded,CAST(refund_entry_id AS CHAR) AS refund_entry_id,refunded_at FROM miban_order_wallet_payments WHERE order_id=? ORDER BY asset_code FOR SHARE", [orderId]);
  const ledgers = await rows(db, "SELECT version,snapshot_json,state_json,external_payment_json FROM miban_settlement_ledgers WHERE order_id=? FOR SHARE", [orderId]);
  if (sellers.length > 1 || scopes.length > 1 || ledgers.length > 1) unavailable("原订单归属或账本重复，停止核对");
  return { seller: sellers[0] ?? null, scope: scopes[0] ?? null, payments, ledger: ledgers[0] ?? null };
}
function originalSeller(source: Awaited<ReturnType<typeof original>>): LegacyDetailDTO["originalSeller"] {
  try {
    const s = parse<any>(source.seller?.seller_json);
    if (!s || s.source !== "order_snapshot" || s.status !== "verified" || !s.legalName || !source.scope || source.scope.source !== "new_order" || exactId(source.seller.supplier_id) !== exactId(source.scope.supplier_id) || exactId(s.supplierId) !== exactId(source.seller.supplier_id)) return null;
    return { supplierId: exactId(source.seller.supplier_id), legalName: String(s.legalName) };
  } catch { return null; }
}
/** Require an actual instant. TIMESTAMP is absolute; DATETIME only with explicitly UTC session. */
async function sourceTime(db: LegacySqlExecutor, table: string): Promise<void> {
  const [column] = await rows(db, "SELECT DATA_TYPE AS data_type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME='created_at'", [table]);
  if (!column) unavailable("原资金来源表或时间字段不可用，停止核对");
  if (String(column?.data_type).toLowerCase() === "timestamp") return;
  if (String(column?.data_type).toLowerCase() === "datetime") {
    const [session] = await rows(db, "SELECT @@session.time_zone AS time_zone", []);
    if (["+00:00", "UTC"].includes(String(session?.time_zone))) return;
  }
  bad("原资金时间无法证明真实instant，保持待核对");
}
type PaymentInput = Extract<LegacyEvidenceInput, { kind: "payment" }>;
type SourceProof = { digest: string; total: string; allocation: string; paidAt: number };
/** Read-only actual funding source, not positive-ID trust. Caller owns transaction. */
export async function verifyMibanLegacyPaymentSourceInTransaction(db: LegacySqlExecutor, order: any, evidence: PaymentInput, lock = false): Promise<SourceProof | null> {
  if (!(MIBAN_PAYMENT_ASSETS as readonly string[]).includes(evidence.assetCode)) bad("实际来源资产不在原商城支付范围");
  if (evidence.sourceKind === "external_document") return null;
  const table = evidence.sourceKind;
  const funding = evidence.assetCode === "CNY" || evidence.assetCode === "USDT";
  if ((table === "af_manual_balances") !== funding) bad("来源表与资产不一致");
  await sourceTime(db, table);
  const select = table === "af_manual_balances"
    ? "SELECT CAST(id AS CHAR) AS id,CAST(user_id AS CHAR) AS user_id,CAST(amount AS CHAR) AS amount,note,UNIX_TIMESTAMP(created_at)*1000 AS source_created_at_ms FROM af_manual_balances WHERE id=? LIMIT 1"
    : "SELECT CAST(id AS CHAR) AS id,CAST(user_id AS CHAR) AS user_id,asset_code,CAST(amount AS CHAR) AS amount,event_type,request_id,note,UNIX_TIMESTAMP(created_at)*1000 AS source_created_at_ms FROM ai_wallet_asset_entries WHERE id=? LIMIT 1";
  const [source] = await rows(db, select + (lock ? " FOR UPDATE" : ""), [evidence.sourceEntryId]);
  if (!source) bad("原始付款流水不存在");
  if (exactId(source.user_id) !== exactId(order.userId)) bad("原始付款流水不属于订单买家");
  const signed = legacyUnits(source.amount); if (signed >= BigInt(0)) bad("来源不是负向实际扣款，充值／退款不能作为支付证据");
  let anchor: string | null = null;
  if (table === "ai_wallet_asset_entries") {
    if (source.asset_code !== evidence.assetCode || source.event_type !== "miban_payment") bad("原始流水资产或事件方向不符");
    const m = /^miban_payment_([1-9]\d{0,19})_([A-Z0-9]+)$/.exec(String(source.request_id));
    if (!m || m[2] !== evidence.assetCode) bad("缺少可信订单付款锚点"); anchor = m[1];
  } else {
    const pattern = evidence.assetCode === "CNY" ? /^\[CNY\]米伴订单原币扣款 #([1-9]\d{0,19})$/ : /^\[扣款\] 米伴订单原币扣款 #([1-9]\d{0,19})$/;
    const m = pattern.exec(String(source.note)); if (!m) bad("原始资金记录没有严格订单／资产锚点，自由备注不能自动认领"); anchor = m[1];
  }
  const paidAt = instant(source.source_created_at_ms); if (paidAt === null || paidAt !== evidence.paidAt || paidAt > Date.now()) bad("付款时间缺失、未来或与原始流水不符");
  const orderPayments = await rows(db, "SELECT asset_code,CAST(amount AS CHAR) AS amount,CAST(payment_entry_id AS CHAR) AS payment_entry_id FROM miban_order_wallet_payments WHERE order_id=? AND asset_code=?", [exactId(order.id), evidence.assetCode]);
  if (orderPayments.length > 1 || orderPayments.some(p => p.asset_code !== evidence.assetCode || exactId(p.payment_entry_id) !== evidence.sourceEntryId || legacyUnits(positive(p.amount)) !== legacyUnits(evidence.amount))) bad("与该订单已有原币付款引用或分摊份额冲突，不允许替换原支付");
  // Source row serializes claims; immutable committed allocations use the same snapshot.
  // Do not acquire other order locks after the source lock (shared-entry reverse lock graph).
  const allocations = await rows(db, "SELECT CAST(p.order_id AS CHAR) AS order_id,CAST(p.user_id AS CHAR) AS user_id,CAST(o.userId AS CHAR) AS buyer_id,p.asset_code,CAST(p.amount AS CHAR) AS amount FROM miban_order_wallet_payments p JOIN miban_orders o ON o.id=p.order_id WHERE p.payment_entry_id=? AND p.asset_code=? ORDER BY p.order_id", [evidence.sourceEntryId, evidence.assetCode]);
  let allocation = positive(evidence.amount);
  const total = legacyMoney(source.amount.slice(1));
  if (allocations.length) {
    let sum = BigInt(0); const seen = new Set<string>();
    for (const a of allocations) {
      const id = exactId(a.order_id); if (seen.has(id) || exactId(a.user_id) !== exactId(order.userId) || exactId(a.buyer_id) !== exactId(order.userId) || a.asset_code !== evidence.assetCode) bad("付款组订单／买家／币种分摊不一致");
      seen.add(id); sum += legacyUnits(positive(a.amount));
    }
    if (!seen.has(anchor as string) || sum !== -signed) bad("共享原付款流水与全组分摊不守恒");
    const selected = allocations.find(a => exactId(a.order_id) === exactId(order.id));
    if (!selected || legacyUnits(selected.amount) !== legacyUnits(evidence.amount)) bad("原始付款组没有该订单的精确原币份额");
    allocation = positive(selected.amount);
  } else {
    if (order.subscriptionGroupId != null) bad("历史订阅组缺少可信原币分摊，不猜订单组");
    if (anchor !== exactId(order.id) || legacyUnits(evidence.amount) !== -signed) bad("无原分摊的历史付款必须精确对应单单完整扣款；不猜订单组");
  }
  return { digest: mibanLegacySourceHash({ source, allocations }), total, allocation, paidAt };
}
async function sellerEvidence(db: LegacySqlExecutor, orderSource: Awaited<ReturnType<typeof original>>, evidence: Extract<LegacyEvidenceInput, { kind: "seller" }>) {
  const [supplier] = await rows(db, "SELECT CAST(id AS CHAR) AS id FROM miban_suppliers WHERE id=? LIMIT 1 FOR SHARE", [evidence.supplierId]);
  if (!supplier) bad("历史主体候选不存在");
  if (orderSource.scope?.supplier_id != null && exactId(orderSource.scope.supplier_id) !== evidence.supplierId) bad("历史履约归属已属于其他商家，不能借补证转移");
  if (orderSource.seller?.supplier_id != null && exactId(orderSource.seller.supplier_id) !== evidence.supplierId) bad("原卖家快照已属于其他商家，不能覆盖");
  const seller = originalSeller(orderSource); if (seller && seller.legalName !== evidence.legalName) bad("与原法定卖家主体冲突，不能覆盖原快照");
  if (evidence.occurredAt > Date.now()) bad("历史证据时间不能在未来");
}
async function detail(db: LegacySqlExecutor, order: any, includeAudits = true): Promise<LegacyDetailDTO> {
  const source = await original(db, exactId(order.id));
  const baseSourceHash = mibanLegacySourceHash({ order: { ...order, ingredients: parse<any>(order.ingredients) }, source: { ...source, seller: source.seller ? { ...source.seller, seller_json: parse<any>(source.seller.seller_json) } : null, ledger: source.ledger ? { ...source.ledger, snapshot_json: parse<any>(source.ledger.snapshot_json), state_json: parse<any>(source.ledger.state_json), external_payment_json: parse<any>(source.ledger.external_payment_json) } : null } });
  // Caller already holds the actual order row lock, serializing all C writers for
  // this order. Empty case/evidence ranges must not gap-lock other orders before
  // a shared funding entry lock (or block their subsequent sidecar INSERTs).
  const [caseRow] = await rows(db, "SELECT version FROM miban_legacy_reconciliation_cases WHERE order_id=?", [exactId(order.id)]);
  const evidenceRows = await rows(db, "SELECT id,evidence_json FROM miban_legacy_reconciliation_evidence WHERE order_id=? ORDER BY id", [exactId(order.id)]);
  // A missing claims/audit table is never silently hidden on reads, including untouched orders.
  await rows(db, "SELECT evidence_id FROM miban_legacy_reconciliation_claims WHERE order_id=?", [exactId(order.id)]);
  const auditRows = await rows(db, "SELECT request_id,actor_id,action,created_at,before_json,after_json FROM miban_legacy_reconciliation_audits WHERE order_id=? ORDER BY created_at,request_id", [exactId(order.id)]);
  const reasons: string[] = []; const seller = originalSeller(source);
  if (!seller) reasons.push("原法定卖家待核对，履约归属不是法定卖家证据");
  if (!source.payments.length) reasons.push("缺少原币付款侧表证据；历史显示不可替代实际来源");
  const paymentSnapshots: LegacyDetailDTO["paymentSnapshots"] = [];
  const paymentProofs: Array<{ assetCode: string; digest: string | null; error: string | null }> = [];
  const seen = new Set<string>();
  for (const p of source.payments) {
    let amount: string | null = null, entryId: string | null = null, error: string | null = null, digest: string | null = null;
    try {
      amount = positive(p.amount); entryId = exactId(p.payment_entry_id);
      if (seen.has(p.asset_code) || exactId(p.user_id) !== exactId(order.userId)) bad("原币付款归属或币重复异常"); seen.add(p.asset_code);
      const table = p.asset_code === "CNY" || p.asset_code === "USDT" ? "af_manual_balances" : "ai_wallet_asset_entries";
      await sourceTime(db, table);
      const [t] = await rows(db, `SELECT UNIX_TIMESTAMP(created_at)*1000 AS source_created_at_ms FROM ${table} WHERE id=? LIMIT 1`, [entryId]);
      const paidAt = instant(t?.source_created_at_ms); if (paidAt === null) bad("原资金时间不可核验");
      digest = (await verifyMibanLegacyPaymentSourceInTransaction(db, order, { kind: "payment", sourceKind: table, sourceEntryId: entryId, assetCode: p.asset_code, amount, paidAt, internalReference: "source-read", note: "只读核验" }))?.digest ?? null;
    } catch (e: any) { if (e?.code === "PRECONDITION_FAILED" || !(e instanceof TRPCError) && !/精度|编号/.test(String(e?.message))) throw e; error = e instanceof Error ? e.message : "付款来源待核对"; reasons.push(error); }
    paymentSnapshots.push({ assetCode: String(p.asset_code), amount, entryId, verified: !error, reason: error });
    paymentProofs.push({ assetCode: String(p.asset_code), digest, error });
  }
  const sourceHash = mibanLegacySourceHash({ baseSourceHash, paymentProofs });
  const evidence: LegacyEvidenceDTO[] = [];
  for (const row of evidenceRows) {
    const e = copy(parse<LegacyEvidenceDTO>(row.evidence_json)); e.stale = e.baseHash !== sourceHash; e.sourceError = null;
    if (e.evidence.kind === "payment" && e.evidence.sourceKind !== "external_document") {
      try { const proof = await verifyMibanLegacyPaymentSourceInTransaction(db, order, e.evidence); if (proof?.digest !== e.sourceDigest) e.stale = true; }
      catch (error: any) { if (error?.code === "PRECONDITION_FAILED" || !(error instanceof TRPCError) && !/精度|编号/.test(String(error?.message))) throw error; e.stale = true; e.sourceError = error instanceof Error ? error.message : "来源待核对"; }
    }
    if (e.stale) reasons.push("已登记证据来源变化，仍需核对，原审核保留");
    if (e.status === "pending") reasons.push("历史证据待人工审核");
    evidence.push(e);
  }
  return { orderId: exactId(order.id), orderNo: String(order.orderNo), buyerId: exactId(order.userId), status: String(order.status), createdAt: instant(order.order_created_at_ms), fulfillmentSupplierId: source.scope?.supplier_id == null ? null : exactId(source.scope.supplier_id), originalSeller: seller, paymentSnapshots, reasons: Array.from(new Set(reasons)), version: caseRow?.version ?? 0, sourceHash, evidence, audits: includeAudits ? auditRows.map(a => ({ action: String(a.action), actorId: String(a.actor_id), createdAt: Number(a.created_at), before: parse<any>(a.before_json), after: parse<any>(a.after_json), requestId: String(a.request_id) })) : [], reviewLabel: LEGACY_REVIEW_LABEL, financialUseAllowed: false };
}
export async function assertMibanLegacyEvidenceDeletableInTransaction(db: LegacySqlExecutor, orderId: string | number): Promise<void> {
  const id = exactId(orderId);
  for (const table of ["miban_legacy_reconciliation_cases", "miban_legacy_reconciliation_evidence", "miban_legacy_reconciliation_audits", "miban_legacy_reconciliation_claims"]) {
    if ((await rows(db, `SELECT order_id FROM ${table} WHERE order_id=? LIMIT 1 FOR SHARE`, [id])).length) bad("历史核对证据／审计必须保全，禁止硬删除订单，请保留或由平台决定归档");
  }
}
export function createMibanLegacyReconciliationService(factory: LegacyConnectionFactory = defaultConnection) {
  async function authorized<T>(actor: LegacyActor, work: (db: LegacySqlExecutor) => Promise<T>) { return transaction(factory, async db => { await admin(db, actor); return work(db); }); }
  async function preflight(actor: LegacyActor) { await authorized(actor, async () => undefined); await readyD08Legacy(factory); }
  async function command(actor: LegacyActor, input: LegacyRegisterInput | LegacyReviewInput, action: "register" | "review"): Promise<LegacyDetailDTO> {
    await preflight(actor);
    return authorized(actor, async db => {
      const order = await orderLock(db, input.orderId);
      const current = await detail(db, order, false);
      const inputHash = mibanLegacySourceHash({ action, input });
      // Same-order replay is serialized by orderLock. A new global UUID must
      // not hold an audit-index gap while waiting for a shared funding entry.
      // Cross-order UUID races are resolved only by the unique final INSERT.
      const [replay] = await rows(db, "SELECT order_id,input_hash,response_json FROM miban_legacy_reconciliation_audits WHERE request_id=?", [input.requestId]);
      if (replay) { if (String(replay.order_id) !== input.orderId || replay.input_hash !== inputHash) conflict("同UUID内容冲突，不能覆盖历史请求"); return parse<LegacyDetailDTO>(replay.response_json); }
      if (current.version !== input.expectedVersion || current.sourceHash !== input.sourceHash) conflict();
      const source = await original(db, input.orderId); const now = Date.now(); let updated: LegacyEvidenceDTO;
      if (action === "register") {
        const body = (input as LegacyRegisterInput).evidence; let digest: string | null = null;
        if (body.kind === "seller") await sellerEvidence(db, source, body);
        else {
          if (body.paidAt > now) bad("历史支付时间不能在未来");
          digest = (await verifyMibanLegacyPaymentSourceInTransaction(db, order, body, true))?.digest ?? null;
          if (body.sourceKind !== "external_document") {
            const observed = await verifyMibanLegacyPaymentSourceInTransaction(db, order, body);
            if (observed?.digest !== digest) conflict("原付款来源在核对后发生变化，请刷新");
          }
        }
        updated = { id: randomUUID(), evidence: copy(body), status: "pending", registeredBy: String(actor.id), registeredAt: now, reviewedBy: null, reviewedAt: null, reviewNote: null, baseHash: current.sourceHash, sourceDigest: digest, verifiedInternalSource: false, stale: false, sourceError: null };
        await db.execute("INSERT INTO miban_legacy_reconciliation_evidence (id,order_id,evidence_json) VALUES (?,?,?)", [updated.id, input.orderId, JSON.stringify(updated)]);
      } else {
        const review = input as LegacyReviewInput; const existing = current.evidence.find(e => e.id === review.evidenceId);
        if (!existing) bad("证据不存在");
        if (existing.status !== "pending") conflict("该证据已审核；审核结果保留，不重复占用原额度");
        if (existing.stale) conflict("证据来源已变化，请重新登记，旧审核保留");
        updated = copy(existing);
        if (review.decision === "approved") {
          if (updated.evidence.kind === "seller") await sellerEvidence(db, source, updated.evidence);
          else {
            const body = updated.evidence; const proof = await verifyMibanLegacyPaymentSourceInTransaction(db, order, body, true);
            if (proof) {
              if (proof.digest !== updated.sourceDigest) conflict("真实付款来源已变化");
              const claims = await rows(db, "SELECT order_id,evidence_id,amount FROM miban_legacy_reconciliation_claims WHERE source_kind=? AND source_entry_id=? AND asset_code=? ORDER BY order_id FOR UPDATE", [body.sourceKind, body.sourceEntryId, body.assetCode]);
              if (claims.some(c => exactId(c.order_id) === input.orderId)) conflict("该原付款订单份额已经核对，不能重复占用");
              let claimed = BigInt(0); for (const c of claims) claimed += legacyUnits(positive(c.amount));
              if (claimed + legacyUnits(body.amount) > legacyUnits(proof.total)) bad("累计原币核对份额超真实扣款，已阻断");
              await db.execute("INSERT INTO miban_legacy_reconciliation_claims (source_kind,source_entry_id,asset_code,order_id,evidence_id,amount,source_digest) VALUES (?,?,?,?,?,?,?)", [body.sourceKind, body.sourceEntryId, body.assetCode, input.orderId, updated.id, positive(body.amount), proof.digest]);
              updated.verifiedInternalSource = true;
            }
          }
        }
        updated.status = review.decision; updated.reviewedBy = String(actor.id); updated.reviewedAt = now; updated.reviewNote = review.note;
        await db.execute("UPDATE miban_legacy_reconciliation_evidence SET evidence_json=? WHERE id=? AND order_id=?", [JSON.stringify(updated), updated.id, input.orderId]);
      }
      if (current.version === 0) await db.execute("INSERT INTO miban_legacy_reconciliation_cases (order_id,version,updated_at) VALUES (?,1,?)", [input.orderId, now]);
      else { const [cas] = await db.execute("UPDATE miban_legacy_reconciliation_cases SET version=version+1,updated_at=? WHERE order_id=? AND version=?", [now, input.orderId, current.version]); if (Number(cas.affectedRows) !== 1) conflict(); }
      const after = await detail(db, order, false);
      try {
        await db.execute("INSERT INTO miban_legacy_reconciliation_audits (request_id,order_id,actor_id,action,input_hash,before_json,after_json,response_json,created_at) VALUES (?,?,?,?,?,?,?,?,?)", [input.requestId, input.orderId, actor.id, action, inputHash, JSON.stringify(current), JSON.stringify(after), JSON.stringify(after), now]);
      } catch (error: any) {
        // Only this unique UUID INSERT maps 1062. The enclosing transaction
        // must confirm rollback of evidence/claim/CAS before exposing CONFLICT.
        if (error?.code === "ER_DUP_ENTRY" || error?.errno === 1062 || error?.cause?.code === "ER_DUP_ENTRY" || error?.cause?.errno === 1062) conflict("同UUID已被其他请求占用，本次核对已回滚，请刷新并使用独立UUID");
        throw error;
      }
      return after;
    });
  }
  return {
    async adminList(actor: LegacyActor, raw: unknown): Promise<LegacyPageDTO> {
      const input: LegacyListInput = legacyListSchema.parse(raw);
      return authorized(actor, async db => {
        for (const table of ["miban_order_sellers", "miban_supplier_order_scope", "miban_order_wallet_payments", "miban_settlement_ledgers", "miban_legacy_reconciliation_cases", "miban_legacy_reconciliation_evidence", "miban_legacy_reconciliation_audits", "miban_legacy_reconciliation_claims"]) {
          await rows(db, `SELECT order_id FROM ${table} WHERE order_id=? LIMIT 0`, ["0"]);
        }
        const values: any[] = [input.afterId ?? "0"]; let filter = "o.id>?";
        if (input.orderNo) { filter += " AND o.orderNo=?"; values.push(input.orderNo); }
        if (input.supplierId) { filter += " AND (EXISTS (SELECT 1 FROM miban_supplier_order_scope sc WHERE sc.order_id=o.id AND sc.supplier_id=?) OR EXISTS (SELECT 1 FROM miban_order_sellers ss WHERE ss.order_id=o.id AND ss.supplier_id=?))"; values.push(input.supplierId, input.supplierId); }
        values.push(input.limit + 1);
        const selected = await rows(db, `SELECT CAST(o.id AS CHAR) AS id FROM miban_orders o WHERE ${filter} ORDER BY o.id LIMIT ?`, values);
        const items: LegacyDetailDTO[] = [];
        for (const row of selected.slice(0, input.limit)) {
          const d = await detail(db, await orderLock(db, exactId(row.id)), false);
          if (input.issue === "all" || input.issue === "seller_unknown" && !d.originalSeller || input.issue === "payment_missing" && (!d.paymentSnapshots.length || d.paymentSnapshots.some(p => !p.verified)) || input.issue === "needs_review" && (d.reasons.length > 0 || d.evidence.some(e => e.status === "pending" || e.stale))) items.push(d);
        }
        return { items, nextCursor: selected.length > input.limit ? exactId(selected[input.limit - 1].id) : null };
      });
    },
    async adminDetail(actor: LegacyActor, raw: unknown) { const input = legacyDetailSchema.parse(raw); return authorized(actor, async db => detail(db, await orderLock(db, input.orderId))); },
    async adminRegisterEvidence(actor: LegacyActor, raw: unknown) { return command(actor, legacyRegisterSchema.parse(raw), "register"); },
    async adminReviewEvidence(actor: LegacyActor, raw: unknown) { return command(actor, legacyReviewSchema.parse(raw), "review"); },
  };
}
export function createMibanLegacyReconciliationRouter(factory: LegacyConnectionFactory = defaultConnection) {
  const service = createMibanLegacyReconciliationService(factory);
  const procedure = mibanProtectedProcedure.use(({ ctx, next }) => {
    if (ctx.isGuest) forbidden();
    return next();
  });
  return router({
    adminList: procedure.input(legacyListSchema).query(({ ctx, input }) => service.adminList(ctx.user, input)),
    adminDetail: procedure.input(legacyDetailSchema).query(({ ctx, input }) => service.adminDetail(ctx.user, input)),
    adminRegisterEvidence: procedure.input(legacyRegisterSchema).mutation(({ ctx, input }) => service.adminRegisterEvidence(ctx.user, input)),
    adminReviewEvidence: procedure.input(legacyReviewSchema).mutation(({ ctx, input }) => service.adminReviewEvidence(ctx.user, input)),
  });
}
