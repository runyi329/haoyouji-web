import { assertD11CapabilityInTransaction } from "./miban-architecture-d11-capabilities";
import { authorizeMibanD10ServiceInTransaction, assertMibanD10FullSupplierAccessInTransaction } from "./miban-architecture-d10";
import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbTransactionConnection } from "./db";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { authorizeSupplier } from "./miban-supplier";
import { readMibanOrderFinancialEvidenceInTransaction, mibanEvidenceRows, type MibanEvidenceExecutor } from "./miban-order-financial-evidence";
import { mibanEvidenceId } from "../shared/miban-order-financial-evidence";
import * as C from "../shared/miban-architecture-d33-review";

type Actor = { id: number; role?: string };
type Connection = MibanEvidenceExecutor & { beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>; release?: () => unknown; end?: () => Promise<unknown> };
export type D33Dependencies = { connection?: () => Promise<Connection | null>; now?: () => number };
const parse = (v: unknown): any => typeof v === "string" ? JSON.parse(v) : v;
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical((v as Record<string,unknown>)[k])]));
  return v;
}
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(canonical(v))).digest("hex");
const fail = (code: "FORBIDDEN" | "NOT_FOUND" | "PRECONDITION_FAILED" | "CONFLICT", message: string): never => { throw new TRPCError({ code, message }); };
const reviewSelect = `SELECT CAST(id AS CHAR) AS id,CAST(order_id AS CHAR) AS orderId,user_id AS userId,CAST(supplier_id AS CHAR) AS supplierId,line_key AS lineKey,sku_id AS skuId,product_key AS productKey,source_hash AS sourceHash,target_json AS targetJson,rating,content,is_anonymous AS isAnonymous,created_at_ms AS createdAtMs,UNIX_TIMESTAMP(createdAt)*1000 AS legacyCreatedAtMs FROM miban_reviews`;
async function row(db: MibanEvidenceExecutor, id: string, lock = true) {
  const found = await mibanEvidenceRows(db, `${reviewSelect} WHERE id=?${lock ? " FOR UPDATE" : ""}`, [id]);
  if (found.length !== 1) fail("NOT_FOUND", "评价不存在");
  return found[0];
}
function targetFromRow(r: any): C.D33Target | null {
  if (!r.lineKey || !r.sourceHash || !r.targetJson || !r.supplierId || !r.skuId) return null;
  if (!/^[a-f0-9]{64}$/.test(r.sourceHash)) throw new Error("评价归属摘要无效");
  const t = parse(r.targetJson);
  if (!t || t.lineKey !== r.lineKey || t.productKey !== r.productKey || t.skuId !== r.skuId || typeof t.name !== "string" || typeof t.skuName !== "string" || !Number.isSafeInteger(t.quantity) || t.quantity < 1) throw new Error("评价冻结行资料损坏");
  return { lineKey: t.lineKey, productKey: t.productKey, skuId: t.skuId, name: t.name, skuName: t.skuName, quantity: t.quantity };
}
async function publicReview(db: MibanEvidenceExecutor, r: any): Promise<C.D33PublicReview> {
  const target = targetFromRow(r);
  const entries = target ? await mibanEvidenceRows(db, "SELECT id,kind,content,created_at_ms AS createdAtMs FROM miban_d33_review_entries WHERE review_id=? ORDER BY created_at_ms,id", [r.id]) : [];
  return {
    id: mibanEvidenceId(r.id), rating: Number(r.rating), content: r.content ?? "",
    isAnonymous: !!Number(r.isAnonymous), userName: Number(r.isAnonymous) ? "匿名用户" : "已购用户",
    createdAtMs: r.createdAtMs == null ? r.legacyCreatedAtMs == null ? null : Number(r.legacyCreatedAtMs) : Number(r.createdAtMs),
    attribution: target ? "verified_order_line" : "historical_unverified", target,
    entries: entries.map(e => { if (!["merchant_reply", "buyer_followup"].includes(e.kind)) throw new Error("评价追加类型无效"); return { id: String(e.id), kind: e.kind, content: String(e.content), createdAtMs: Number(e.createdAtMs) }; }),
  };
}
async function ownedOrder(db: MibanEvidenceExecutor, actor: Actor, orderId: string, requireDelivered: boolean) {
  const [o] = await mibanEvidenceRows(db, "SELECT CAST(id AS CHAR) AS id,userId,orderNo,status,ingredients FROM miban_orders WHERE id=? FOR UPDATE", [orderId]);
  if (!o || String(o.id) !== orderId || Number(o.userId) !== actor.id) fail("NOT_FOUND", "订单不存在或非本人订单");
  if (requireDelivered && o.status !== "delivered") fail("PRECONDITION_FAILED", "请先确认收货后再评价");
  return o;
}
async function proofTargets(db: MibanEvidenceExecutor, orderId: string, o: any) {
  const proof = await readMibanOrderFinancialEvidenceInTransaction(db, orderId);
  if (!proof.verified || !proof.sourceHash || proof.buyerId !== Number(o.userId) || proof.supplierId == null) fail("PRECONDITION_FAILED", proof.reason ?? "商品行证据待平台核对，不能评价或自动认领历史归属");
  const frozen = parse(o.ingredients);
  const targets = proof.lines.map(l => {
    const index = Number(l.lineKey.slice(0, l.lineKey.indexOf(":")));
    const f = frozen[index];
    if (!f || f.productKey !== l.productKey || f.skuId !== l.skuId || f.quantity !== l.quantity) throw new Error("评价商品与原冻结行不一致");
    return { lineKey: l.lineKey, productKey: l.productKey, skuId: l.skuId, quantity: l.quantity, name: typeof f.name === "string" ? f.name : l.productKey, skuName: typeof f.skuName === "string" ? f.skuName : l.skuId };
  });
  return { proof, targets };
}
async function scopeReview(db: MibanEvidenceExecutor, actor: Actor, reviewId: string, kind: "merchant_reply" | "buyer_followup") {
  const current = await readCurrentMibanActor(db, actor);
  const peek = await row(db, reviewId, false);
  if (!targetFromRow(peek)) fail("PRECONDITION_FAILED", "历史评价归属未核实，仅保留只读原评");
  if (kind === "merchant_reply") {
    const supplierId = Number(peek.supplierId);
    if (!Number.isSafeInteger(supplierId) || supplierId < 1) fail("FORBIDDEN", "历史卖家范围不可核验");
    const supplier = await authorizeSupplier(db, { ...current }, supplierId);
    const [member] = await mibanEvidenceRows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [peek.supplierId, actor.id]);
    if (!supplier.active || !member?.active) fail("FORBIDDEN", "只有当前活动商家成员可公开回复，平台不得冒充商家");
    await assertD11CapabilityInTransaction(db, actor, String(supplierId), "aftersale");
    await authorizeMibanD10ServiceInTransaction(db, actor, String(supplierId), "aftersale", String(peek.orderId));
  }
  const [o] = await mibanEvidenceRows(db, "SELECT CAST(id AS CHAR) AS id,userId,orderNo,status,ingredients FROM miban_orders WHERE id=? FOR UPDATE", [peek.orderId]);
  if (!o || (kind === "buyer_followup" && Number(o.userId) !== actor.id)) fail("FORBIDDEN", "不能追加他人的评价");
  const r = await row(db, reviewId);
  if (r.orderId !== peek.orderId || r.supplierId !== peek.supplierId || (kind === "buyer_followup" && Number(r.userId) !== actor.id)) fail("FORBIDDEN", "评价归属已变化");
  const { proof, targets } = await proofTargets(db, r.orderId, o);
  if (proof.sourceHash !== r.sourceHash || String(proof.supplierId) !== r.supplierId || !targets.some(t => digest(t) === digest(targetFromRow(r)))) fail("PRECONDITION_FAILED", "原评冻结归属变化，待平台核对");
  return r;
}
const requestSelect = "SELECT action,CAST(order_id AS CHAR) AS orderId,CAST(review_id AS CHAR) AS reviewId,input_hash AS inputHash,response_json AS responseJson FROM miban_d33_review_requests WHERE actor_id=? AND request_id=? FOR UPDATE";
async function replay(db: MibanEvidenceExecutor, actor: Actor, i: { requestId: string }, action: string, inputHash: string) {
  const [old] = await mibanEvidenceRows(db, requestSelect, [actor.id, i.requestId]);
  if (!old) return null;
  if (old.action !== action || old.inputHash !== inputHash) fail("CONFLICT", "同一请求UUID不能用于不同评价输入");
  return parse(old.responseJson);
}
async function receipt(db: MibanEvidenceExecutor, actor: Actor, i: { requestId: string }, action: string, orderId: string, reviewId: string, inputHash: string, result: unknown, at: number) {
  await db.execute("INSERT INTO miban_d33_review_requests (actor_id,request_id,action,order_id,review_id,input_hash,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?,?)", [actor.id,i.requestId,action,orderId,reviewId,inputHash,JSON.stringify(result),at]);
}
export function createD33ReviewService(deps: D33Dependencies = {}) {
  const factory = deps.connection ?? getDbTransactionConnection;
  const now = deps.now ?? Date.now;
  async function transaction<T>(write: boolean, work: (db: Connection) => Promise<T>): Promise<T> {
    const db = await factory();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "评价服务暂不可用，不能显示为零评价" });
    let began = false, ended = false, committing = false;
    try {
      await db.beginTransaction(); began = true;
      const value = await work(db);
      if (write) { committing = true; await db.commit(); } else await db.rollback();
      ended = true; return value;
    } catch (error) {
      if (began && !ended) { try { await db.rollback(); } catch (rollbackError) { throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "评价事务状态不可确认，请按原请求UUID只读核对", cause: rollbackError }); } }
      if (committing) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "评价提交结果不确定，请保留原请求UUID，只读核对结果，不要更换编号重做", cause: error });
      throw error;
    } finally { if ("release" in db && typeof db.release === "function") await db.release(); else await (db as { end?: () => Promise<unknown> }).end?.(); }
  }
  return {
    async targets(actor: Actor, raw: unknown) {
      const i = C.d33OrderInput.parse(raw);
      return transaction(false, async db => {
        await readCurrentMibanActor(db, actor);
        const o = await ownedOrder(db, actor, i.orderId, false);
        const reviews = await mibanEvidenceRows(db, `${reviewSelect} WHERE order_id=? AND user_id=? ORDER BY id`, [i.orderId,actor.id]);
        let eligibility: "eligible" | "not_received" | "historical_unverified" = "eligible", reason: string | null = null, targets: C.D33Target[] = [];
        if (o.status !== "delivered") { eligibility = "not_received"; reason = "请先确认收货"; }
        else { try { targets = (await proofTargets(db,i.orderId,o)).targets; } catch (e) { if (!(e instanceof TRPCError) || e.code !== "PRECONDITION_FAILED") throw e; eligibility = "historical_unverified"; reason = e.message; } }
        return { orderId: i.orderId, eligibility, reason, targets, reviews: await Promise.all(reviews.map(r => publicReview(db,r))), historicalNotice: C.D33_HISTORY_NOTICE };
      });
    },
    async submit(actor: Actor, raw: unknown) {
      const i = C.d33SubmitInput.parse(raw), inputHash = digest(i);
      return transaction(true, async db => {
        await readCurrentMibanActor(db, actor);
        const o = await ownedOrder(db,actor,i.orderId,true);
        const { proof,targets } = await proofTargets(db,i.orderId,o);
        const target = targets.find(t => t.lineKey === i.lineKey);
        if (!target) return fail("FORBIDDEN", "评价目标不属于本订单冻结商品/SKU行");
        const previous = await replay(db,actor,i,"submit",inputHash); if (previous) return previous;
        const existing = await mibanEvidenceRows(db, "SELECT CAST(id AS CHAR) AS id FROM miban_reviews WHERE order_id=? AND line_key=? FOR UPDATE", [i.orderId,i.lineKey]);
        if (existing.length) fail("CONFLICT", "该商品行已评价；可追加，不能覆盖原评");
        const at = now();
        const [insert] = await db.execute("INSERT INTO miban_reviews (order_id,order_no,user_id,product_key,sku_id,supplier_id,line_key,source_hash,target_json,rating,content,images,is_anonymous,created_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [i.orderId,o.orderNo,actor.id,target.productKey,target.skuId,String(proof.supplierId),target.lineKey,proof.sourceHash,JSON.stringify(target),i.rating,i.content,JSON.stringify([]),i.isAnonymous?1:0,at]);
        const id = mibanEvidenceId(insert.insertId);
        const result = { success: true, reviewId: id, requestId: i.requestId, target, createdAtMs: at };
        await receipt(db,actor,i,"submit",i.orderId,id,inputHash,result,at); return result;
      });
    },
    async append(actor: Actor, raw: unknown, kind: "merchant_reply" | "buyer_followup") {
      const i = C.d33AppendInput.parse(raw), inputHash = digest({ kind,...i });
      return transaction(true, async db => {
        const r = await scopeReview(db,actor,i.reviewId,kind);
        const previous = await replay(db,actor,i,kind,inputHash); if (previous) return previous;
        const count = await mibanEvidenceRows(db, "SELECT COUNT(*) AS total FROM miban_d33_review_entries WHERE review_id=? AND kind=?", [i.reviewId,kind]);
        if (Number(count[0]?.total) >= 20) fail("PRECONDITION_FAILED", "单条评价此类追加已达20条，请联系平台处理，不修改或删除原评");
        const id = randomUUID(), at = now();
        await db.execute("INSERT INTO miban_d33_review_entries (id,review_id,actor_id,kind,content,request_id,created_at_ms) VALUES (?,?,?,?,?,?,?)", [id,i.reviewId,actor.id,kind,i.content,i.requestId,at]);
        const result = { success: true, reviewId: i.reviewId, entryId: id, requestId: i.requestId, kind, createdAtMs: at };
        await receipt(db,actor,i,kind,r.orderId,i.reviewId,inputHash,result,at); return result;
      });
    },
    async result(actor: Actor, raw: unknown) {
      const i = C.d33ResultInput.parse(raw);
      return transaction(false, async db => {
        await readCurrentMibanActor(db,actor);
        const [old] = await mibanEvidenceRows(db, requestSelect.replace(" FOR UPDATE", ""), [actor.id,i.requestId]);
        if (!old) return { status: "not_found" as const, requestId: i.requestId, guidance: "未找到本站回执；不代表可靠回滚，保留原编号与输入交平台核对" };
        if (old.action === "submit") {
          const o = await ownedOrder(db,actor,old.orderId,false); const p = await proofTargets(db,old.orderId,o);
          const r = await row(db,old.reviewId); if (p.proof.sourceHash !== r.sourceHash || Number(r.userId) !== actor.id) fail("FORBIDDEN","原请求归属不可核验");
        } else if (["merchant_reply","buyer_followup"].includes(old.action)) await scopeReview(db,actor,old.reviewId,old.action);
        else throw new Error("评价请求类型未知");
        const [locked] = await mibanEvidenceRows(db, requestSelect, [actor.id,i.requestId]);
        if (!locked || digest(locked) !== digest(old)) fail("PRECONDITION_FAILED", "原请求回执变化，请交平台核对");
        return { status: "confirmed" as const, requestId: i.requestId, receipt: parse(locked.responseJson) };
      });
    },
    async list(raw: unknown): Promise<C.D33PublicList> {
      const i = C.d33ListInput.parse(raw);
      return transaction(false, async db => {
        const predicate = "product_key=? AND line_key IS NOT NULL AND source_hash IS NOT NULL AND target_json IS NOT NULL AND supplier_id IS NOT NULL AND sku_id IS NOT NULL" + (i.skuId ? " AND sku_id=?" : "");
        const values = i.skuId ? [i.productKey,i.skuId] : [i.productKey];
        const reviews = await mibanEvidenceRows(db,`${reviewSelect} WHERE ${predicate} ORDER BY created_at_ms DESC,id DESC LIMIT ? OFFSET ?`,[...values,i.limit,i.offset]);
        const [count] = await mibanEvidenceRows(db,`SELECT COUNT(*) AS total,AVG(rating) AS avgRating FROM miban_reviews WHERE ${predicate}`,values);
        if (!count || !Number.isSafeInteger(Number(count.total))) throw new Error("评价统计不可用");
        return { status: "available", reviews: await Promise.all(reviews.map(r=>publicReview(db,r))), total: Number(count.total), avgRating: count.avgRating == null ? null : Number(count.avgRating), historicalNotice: C.D33_HISTORY_NOTICE };
      });
    },
    async historical(raw: unknown) {
      const i = C.d33HistoryInput.parse(raw);
      return transaction(false, async db => {
        const reviews = await mibanEvidenceRows(db,`${reviewSelect} WHERE line_key IS NULL OR source_hash IS NULL OR target_json IS NULL OR supplier_id IS NULL OR sku_id IS NULL ORDER BY id DESC LIMIT ? OFFSET ?`,[i.limit,i.offset]);
        return { status: "available" as const, reviews: await Promise.all(reviews.map(r=>publicReview(db,r))), historicalNotice: C.D33_HISTORY_NOTICE };
      });
    },
    async supplierInbox(actor: Actor, raw: unknown) {
      const i = C.d33SupplierInput.parse(raw);
      return transaction(false, async db => {
        const current = await readCurrentMibanActor(db,actor), id = Number(i.supplierId);
        if (!Number.isSafeInteger(id) || id < 1) fail("FORBIDDEN","商家编号超出现有范围");
        await authorizeSupplier(db,current,id);
        if (current.role !== "super_admin") { await assertMibanD10FullSupplierAccessInTransaction(db, i.supplierId); await assertD11CapabilityInTransaction(db, actor, i.supplierId, "aftersale"); }
        const reviews = await mibanEvidenceRows(db,`${reviewSelect} WHERE supplier_id=? AND line_key IS NOT NULL AND source_hash IS NOT NULL AND target_json IS NOT NULL AND sku_id IS NOT NULL ORDER BY created_at_ms DESC,id DESC LIMIT ? OFFSET ?`,[i.supplierId,i.limit,i.offset]);
        return { status: "available" as const, reviews: await Promise.all(reviews.map(r=>publicReview(db,r))) };
      });
    },
  };
}
