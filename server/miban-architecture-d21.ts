import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbTransactionConnection } from "./db";
import { readCurrentMibanActor, mibanProtectedProcedure } from "./miban-execution-identity";
import { router } from "./_core/trpc";
import { rememberMibanTransactionFailureProof } from "./wallet-funding-guard";
import { MIBAN_D21_DDL } from "./miban-architecture-d21-schema";
import {
  MIBAN_D21_DEFAULT_POLICY, MIBAN_D21_CANCELLATION_NOTICE, MIBAN_D21_BENEFIT_NOTICE,
  mibanD21DetailSchema, mibanD21PolicySchema, mibanD21SavePolicySchema, mibanD21PolicyResultSchema,
  mibanD21BenefitProgress, mibanD21AssistanceProgress,
  type MibanD21Detail, type MibanD21Policy, type MibanD21CaseProgress,
} from "../shared/miban-architecture-d21";

type Executor = { execute(sql: string, values?: any[]): Promise<any> };
type Connection = Executor & { beginTransaction(): Promise<any>; commit(): Promise<any>; rollback(): Promise<any>; release?: () => void; end?: () => Promise<any> };
type Factory = () => Promise<Connection | null>;
type Actor = { id: number };
const parse = (value: any): any => typeof value === "string" ? JSON.parse(value) : value;
const hash = (value: any) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const missing = (error: any) => (error?.code ?? error?.cause?.code) === "ER_NO_SUCH_TABLE";
const fail = (code: "FORBIDDEN" | "CONFLICT" | "PRECONDITION_FAILED" | "BAD_REQUEST", message: string): never => { throw new TRPCError({ code, message }); };
const denied = (): never => fail("FORBIDDEN", "无当前订单或取消政策权限");
const stringId = (value: unknown): string => {
  const text = String(value ?? "");
  if (!/^[1-9]\d{0,19}$/.test(text) || (typeof value === "number" && !Number.isSafeInteger(value))) fail("PRECONDITION_FAILED", "ID精度待核对");
  return text;
};
const ms = (value: unknown): number | null => { if (value == null) return null; const n = Number(value); return Number.isSafeInteger(n) && n > 0 ? n : null; };
async function rows(db: Executor, sql: string, values: any[] = []): Promise<any[]> {
  const [result] = await db.execute(sql, values);
  if (!Array.isArray(result)) fail("PRECONDITION_FAILED", "取消政策读取异常，待核对");
  return result;
}
async function close(db: Connection) { if (db.release) db.release(); else await db.end?.(); }
async function transaction<T>(factory: Factory, work: (db: Executor) => Promise<T>): Promise<T> {
  const db = await factory(); if (!db) return fail("PRECONDITION_FAILED", "取消政策数据库不可用");
  let failed: unknown, commitAttempted = false, rollbackConfirmed = false;
  try { await db.beginTransaction(); const result = await work(db); commitAttempted = true; await db.commit(); return result; }
  catch (error) { failed = error; try { await db.rollback(); rollbackConfirmed = true; } catch {} throw error; }
  finally {
    let releaseConfirmed = false;
    try { await close(db); releaseConfirmed = true; } catch (error) { if (!failed) throw error; }
    finally { if (failed) rememberMibanTransactionFailureProof(failed, { commitAttempted, rollbackConfirmed, releaseConfirmed }); }
  }
}
function mappedPolicy(row: any): MibanD21Policy {
  const policy = mibanD21PolicySchema.parse(parse(row.policy_json));
  if (!Number.isSafeInteger(Number(row.version)) || Number(row.version) < 1 || !ms(row.recorded_at_ms)) fail("PRECONDITION_FAILED", "取消政策版本证据异常");
  return { ...policy, version: Number(row.version), source: "approved_record", approvedBy: stringId(row.approved_by), recordedAtMs: ms(row.recorded_at_ms) };
}
/** Only absence of the new policy table uses the explicit review default; outages never become defaults. */
export async function readMibanD21PolicyInTransaction(db: Executor, now = Date.now()): Promise<MibanD21Policy> {
  let records: any[];
  try { records = await rows(db, "SELECT * FROM miban_d21_cancellation_policies ORDER BY version DESC FOR SHARE"); }
  catch (error) { if (missing(error)) return { ...MIBAN_D21_DEFAULT_POLICY }; throw error; }
  for (const row of records) { const policy = mappedPolicy(row); if (policy.effectiveFromMs <= now) return policy; }
  return { ...MIBAN_D21_DEFAULT_POLICY };
}
/** Existing submit owns the wallet/order locks, case creation, UUID and commit. No new transaction or DDL. */
export async function freezeMibanD21CancellationPolicyInTransaction(db: Executor, input: { caseId: number; orderId: number; buyerId: number }, now = Date.now()): Promise<void> {
  if (![input.caseId, input.orderId, input.buyerId].every(v => Number.isSafeInteger(v) && v > 0) || !ms(now)) fail("BAD_REQUEST", "取消申请规则快照参数异常");
  const policy = await readMibanD21PolicyInTransaction(db, now);
  await db.execute("INSERT INTO miban_d21_case_policy_snapshots (case_id,order_id,user_id,policy_json,requested_at_ms) VALUES (?,?,?,?,?)", [input.caseId, input.orderId, input.buyerId, JSON.stringify(policy), now]);
}
export async function ensureMibanD21Infrastructure(factory: Factory = getDbTransactionConnection): Promise<void> {
  const db = await factory(); if (!db) return fail("PRECONDITION_FAILED", "取消政策准备不可用");
  try { for (const ddl of MIBAN_D21_DDL) await db.execute(ddl, []); } finally { await close(db); }
}
/** Uses the authoritative original usage and association snapshot, never computes coupon shares or issues refunds. */
export async function readMibanD21BenefitProgressInTransaction(db: Executor, buyerId: number, orderId: string) {
  const usages = await rows(db, "SELECT u.*,CAST(u.id AS CHAR) AS usage_id_text FROM miban_benefit_usages u JOIN miban_benefit_usage_orders x ON x.storefront=u.storefront AND x.user_id=u.user_id AND x.usage_id=u.id WHERE u.storefront=? AND u.user_id=? AND x.order_id=? ORDER BY u.rule_id FOR SHARE", ["miban-limited", buyerId, orderId]);
  const result: MibanD21Detail["benefits"] = [];
  for (const usage of usages) {
    const linked = await rows(db, "SELECT x.order_id,x.total_cents,o.status,o.userId,o.orderNo FROM miban_benefit_usage_orders x LEFT JOIN miban_orders o ON o.id=x.order_id WHERE x.storefront=? AND x.user_id=? AND x.usage_id=? ORDER BY x.order_id FOR SHARE", ["miban-limited", buyerId, stringId(usage.usage_id_text ?? usage.id)]);
    let snapshot: any; try { snapshot = parse(usage.snapshot_json); } catch { snapshot = null; }
    const association = linked.map(order => ({ orderId: Number(order.order_id), totalCents: Number(order.total_cents) }));
    const verified = !!snapshot && Array.isArray(snapshot.orders) && association.every(o => Number.isSafeInteger(o.orderId) && Number.isSafeInteger(o.totalCents)) && hash(association) === hash(snapshot.orders) && [0, 1].includes(Number(usage.restored));
    result.push(mibanD21BenefitProgress({ usageId: stringId(usage.usage_id_text ?? usage.id), name: snapshot?.rule?.name ?? "原核销优惠", restored: Number(usage.restored) === 1,
      originalEnds: typeof snapshot?.rule?.ends === "string" ? snapshot.rule.ends || null : null, buyerId: String(buyerId), verifiedAssociation: verified,
      linkedOrders: linked.map(order => ({ orderId: stringId(order.order_id), orderNo: order.orderNo == null ? null : String(order.orderNo), status: order.status == null ? null : String(order.status), ownerId: order.userId == null ? null : stringId(order.userId) })) }));
  }
  return result;
}
export function createMibanD21Service(deps: { connection?: Factory; now?: () => number } = {}) {
  const factory = deps.connection ?? getDbTransactionConnection, now = deps.now ?? Date.now;
  async function admin(db: Executor, actor: Actor) { const current = await readCurrentMibanActor(db, actor); if (current.role !== "super_admin") denied(); }
  async function authorizeOrder(db: Executor, actor: Actor, input: { orderId: string; supplierId?: number }) {
    const current = await readCurrentMibanActor(db, actor);
    if (input.supplierId && current.role !== "super_admin") {
      const supplier = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [input.supplierId]);
      const member = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [input.supplierId, actor.id]);
      if (Number(supplier[0]?.active) !== 1 || Number(member[0]?.active) !== 1) denied();
    }
    const [order] = await rows(db, "SELECT * FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [input.orderId]); if (!order) denied();
    if (!input.supplierId && current.role !== "super_admin" && Number(order.userId) !== actor.id) denied();
    const scopes = await rows(db, "SELECT supplier_id FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [input.orderId]);
    const sellers = await rows(db, "SELECT supplier_id,seller_json FROM miban_order_sellers WHERE order_id=? FOR SHARE", [input.orderId]);
    if (input.supplierId && current.role !== "super_admin") {
      const seller = sellers[0], snapshot = parse(seller?.seller_json ?? null);
      if (scopes.length !== 1 || sellers.length !== 1 || Number(scopes[0].supplier_id) !== input.supplierId || Number(seller.supplier_id) !== input.supplierId || snapshot?.source !== "order_snapshot" || snapshot?.status !== "verified" || Number(snapshot.supplierId) !== input.supplierId || !snapshot.legalName) denied();
    }
    return { order, supplierId: scopes.length === 1 && scopes[0].supplier_id != null ? Number(scopes[0].supplier_id) : null };
  }
  return {
    async policy(actor: Actor) { return transaction(factory, async db => { await readCurrentMibanActor(db, actor); return readMibanD21PolicyInTransaction(db, now()); }); },
    async policyHistory(actor: Actor) { return transaction(factory, async db => { await admin(db, actor); try { return (await rows(db, "SELECT * FROM miban_d21_cancellation_policies ORDER BY version DESC FOR SHARE")).map(mappedPolicy); } catch (error) { if (missing(error)) return []; throw error; } }); },
    async policyResult(actor: Actor, raw: unknown): Promise<{ state: "recorded" | "unknown"; policy: MibanD21Policy | null }> {
      const input = mibanD21PolicyResultSchema.parse(raw);
      return transaction(factory, async db => {
        await admin(db, actor);
        let found: any[];
        try { found = await rows(db, "SELECT * FROM miban_d21_cancellation_policies WHERE approved_by=? AND request_id=? FOR SHARE", [actor.id, input.requestId]); } catch (error) { if (missing(error)) return { state: "unknown", policy: null }; throw error; }
        if (!found.length) return { state: "unknown", policy: null };
        const original = parse(found[0].response_json);
        if (hash(original) !== hash(mappedPolicy(found[0]))) fail("PRECONDITION_FAILED", "原政策回执证据异常");
        return { state: "recorded", policy: original };
      });
    },
    async savePolicy(actor: Actor, raw: unknown): Promise<MibanD21Policy> {
      const input = mibanD21SavePolicySchema.parse(raw);
      // Preflight's rollback/commit and release must complete before mutation-only DDL.
      await transaction(factory, db => admin(db, actor)); await ensureMibanD21Infrastructure(factory);
      return transaction(factory, async db => {
        await admin(db, actor); // current role, also before UUID replay
        const [replay] = await rows(db, "SELECT * FROM miban_d21_cancellation_policies WHERE approved_by=? AND request_id=? FOR UPDATE", [actor.id, input.requestId]);
        if (replay) { if (replay.input_hash !== hash(input)) fail("CONFLICT", "UUID已用于其他政策内容"); const original = parse(replay.response_json);
          if (hash(original) !== hash(mappedPolicy(replay))) fail("PRECONDITION_FAILED", "原政策回执证据异常");
          return original; }
        const [latest] = await rows(db, "SELECT version FROM miban_d21_cancellation_policies ORDER BY version DESC LIMIT 1 FOR UPDATE");
        if (Number(latest?.version ?? 0) !== input.expectedVersion) fail("CONFLICT", "政策版本已变化，请核对后提交");
        const time = now(); if (input.effectiveFromMs < time) fail("BAD_REQUEST", "后续政策不能追溯生效或覆盖旧申请");
        const { expectedVersion, requestId, ...body } = input;
        const version = expectedVersion + 1, policy = mibanD21PolicySchema.parse(body);
        const response: MibanD21Policy = { ...policy, version, source: "approved_record", approvedBy: String(actor.id), recordedAtMs: time };
        await db.execute("INSERT INTO miban_d21_cancellation_policies (version,policy_json,approved_by,request_id,input_hash,response_json,recorded_at_ms) VALUES (?,?,?,?,?,?,?)", [version, JSON.stringify(policy), actor.id, input.requestId, hash(input), JSON.stringify(response), time]); return response;
      });
    },
    async detail(actor: Actor, raw: unknown): Promise<MibanD21Detail> {
      const input = mibanD21DetailSchema.parse(raw);
      return transaction(factory, async db => {
        const authorization = await authorizeOrder(db, actor, input), order = authorization.order;
        const policy = await readMibanD21PolicyInTransaction(db, now());
        const records = await rows(db, "SELECT * FROM miban_aftersale_cases WHERE order_id=? AND user_id=? AND type='refund' ORDER BY id FOR SHARE", [input.orderId, order.userId]);
        const cases: MibanD21CaseProgress[] = [];
        for (const row of records) {
          if (String(row.order_no) !== String(order.orderNo) || (input.supplierId && Number(row.supplier_id) !== authorization.supplierId)) denied();
          let frozen: any[] = []; try { frozen = await rows(db, "SELECT * FROM miban_d21_case_policy_snapshots WHERE case_id=? FOR SHARE", [row.id]); } catch (error) { if (!missing(error)) throw error; }
          const snapshot = frozen[0];
          if (snapshot && (String(snapshot.order_id) !== input.orderId || String(snapshot.user_id) !== String(order.userId))) denied();
          let casePolicy: MibanD21Policy | null = null;
          if (snapshot) {
            const saved = parse(snapshot.policy_json);
            const { version, source, approvedBy, recordedAtMs, ...body } = saved;
            if (source === "review_default") {
              if (version !== 0 || hash(saved) !== hash(MIBAN_D21_DEFAULT_POLICY)) fail("PRECONDITION_FAILED", "默认取消规则快照异常");
            } else {
              mibanD21PolicySchema.parse(body);
              if (source !== "approved_record" || !Number.isSafeInteger(version) || version < 1 || !ms(recordedAtMs)) fail("PRECONDITION_FAILED", "批准取消规则快照异常");
              stringId(approvedBy);
            }
            casePolicy = saved;
          }
          const requestedAtMs = snapshot ? ms(snapshot.requested_at_ms) : null;
          if (snapshot && requestedAtMs === null) fail("PRECONDITION_FAILED", "取消申请epoch时间证据异常");
          const events = await rows(db, "SELECT id,action FROM miban_aftersale_events WHERE case_id=? ORDER BY id FOR SHARE", [row.id]);
          cases.push({ id: stringId(row.id), version: Number(row.version), status: String(row.status), refundStatus: String(row.refund_status), reply: row.admin_reply ?? null,
            requestedAtMs, policy: casePolicy, ...mibanD21AssistanceProgress(String(row.status), requestedAtMs, casePolicy, now()),
            timeReason: requestedAtMs === null ? "历史DATETIME时区未核验，不猜超时；可直接申请米伴介入" : null,
            events: events.map(event => ({ id: stringId(event.id), action: String(event.action), atMs: null })) });
        }
        let benefits: MibanD21Detail["benefits"] = [], benefitEvidence: MibanD21Detail["benefitEvidence"] = "available";
        try { benefits = await readMibanD21BenefitProgressInTransaction(db, Number(order.userId), input.orderId); } catch (error) { if (!missing(error)) throw error; benefitEvidence = "unknown"; }
        if (input.supplierId) benefits = benefits.map(benefit => ({ ...benefit, linkedOrders: benefit.linkedOrders.filter(linked => linked.orderId === input.orderId) }));
        return { orderId: input.orderId, orderNo: String(order.orderNo), orderStatus: String(order.status), policy, cases, benefits, benefitEvidence, notice: MIBAN_D21_CANCELLATION_NOTICE, benefitNotice: MIBAN_D21_BENEFIT_NOTICE };
      });
    },
  };
}
export function createMibanD21Router(deps: Parameters<typeof createMibanD21Service>[0] = {}) {
  const service = createMibanD21Service(deps);
  return router({ policy: mibanProtectedProcedure.query(({ ctx }) => service.policy(ctx.user)), policyHistory: mibanProtectedProcedure.query(({ ctx }) => service.policyHistory(ctx.user)),
    policyResult: mibanProtectedProcedure.input(mibanD21PolicyResultSchema).query(({ ctx, input }) => service.policyResult(ctx.user, input)),
    savePolicy: mibanProtectedProcedure.input(mibanD21SavePolicySchema).mutation(({ ctx, input }) => service.savePolicy(ctx.user, input)),
    detail: mibanProtectedProcedure.input(mibanD21DetailSchema).query(({ ctx, input }) => service.detail(ctx.user, input)) });
}
export const mibanD21Router = createMibanD21Router();
