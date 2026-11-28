import { assertD11CapabilityInTransaction } from "./miban-architecture-d11-capabilities";
import { authorizeMibanD10ServiceInTransaction, assertMibanD10FullSupplierAccessInTransaction } from "./miban-architecture-d10";
import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbTransactionConnection } from "./db";
import { readCurrentMibanActor, mibanProtectedProcedure } from "./miban-execution-identity";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { router } from "./_core/trpc";
import { MIBAN_D30_DDL } from "../drizzle/miban-architecture-d30-schema";
import { d30ScopeSchema, d30CommandSchema, d30FrozenPromiseSchema, d30StateSchema, freezeD30DispatchPromise, assessD30Dispatch, emptyD30State,
  type D30State, type D30Command, type D30Detail, type D30FrozenPromise } from "../shared/miban-architecture-d30";

export type D30Executor = { execute(sql: string, values?: any[]): Promise<any> };
export type D30Connection = D30Executor & { beginTransaction(): Promise<any>; commit(): Promise<any>; rollback(): Promise<any>; release?: () => Promise<any> | void; end?: () => Promise<any> };
export type D30Dependencies = { connection?: () => Promise<D30Connection | null>; prepare?: () => Promise<void>; now?: () => number };
const parse = (v: any): any => typeof v === "string" ? JSON.parse(v) : v;
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const fail = (code: "FORBIDDEN" | "CONFLICT" | "BAD_REQUEST" | "PRECONDITION_FAILED", message: string): never => { throw new TRPCError({ code, message }); };
const denied = (): never => fail("FORBIDDEN", "无当前本人订单、商家成员或平台监督权限");
const missing = (e: any) => (e?.code ?? e?.cause?.code) === "ER_NO_SUCH_TABLE";
async function defaultD30Connection(): Promise<D30Connection | null> {
  if (process.env.NETWORK_FAIL_CLOSED === "1") fail("PRECONDITION_FAILED", "当前隔离环境禁止连接真实数据库，未读取或处理发货协商");
  return getDbTransactionConnection();
}
async function rows(db: D30Executor, sql: string, params: any[] = []): Promise<any[]> {
  const [r] = await db.execute(sql, params);
  if (!Array.isArray(r)) fail("PRECONDITION_FAILED", "发货协商读取结果未知，待核对");
  return r;
}
async function close(db: D30Connection) { if (db.release) await db.release(); else if (db.end) await db.end(); else throw new Error("事务连接不可确认释放"); }
/** Only run after successful authorization preflight rollback AND release. Never from detail/checkout. */
export async function ensureD30DispatchInfrastructure(factory: () => Promise<D30Connection | null> = defaultD30Connection) {
  const db = await factory(); if (!db) return fail("PRECONDITION_FAILED", "数据库不可用，未初始化发货协商");
  try { for (const ddl of MIBAN_D30_DDL) await db.execute(ddl, []); } finally { await close(db); }
}
/** Uses server catalog on the SAME checkout executor. Caller has already locked basics before SKU locks.
 * Existing ingredients remain the one frozen fact source; no side-table copy of product promises. */
export async function freezeD30OrderIngredientsInTransaction(db: D30Executor, order: { ingredients: unknown; subscriptionIndex?: number | null; scheduledShipDate?: string | null }, atMs = Date.now()): Promise<string> {
  const ingredients = parse(order.ingredients);
  if (!Array.isArray(ingredients)) fail("BAD_REQUEST", "订单商品快照无效");
  const catalog = await getResolvedMibanLimitedProducts(db);
  return JSON.stringify(ingredients.map((line: any) => {
    if (!line || line.kind !== "limited_product") return line;
    const product = catalog.find(p => p.key === line.productKey && p.skus.some(s => s.id === line.skuId));
    if (!product || (line.productBasicsVersion ?? 0) !== (product.productBasics?.version ?? 0)) return fail("CONFLICT", "发货承诺或商品版本变化，请重新确认");
    return { ...line, dispatchPromiseSnapshot: freezeD30DispatchPromise({ productKey: product.key, productBasicsVersion: product.productBasics?.version ?? 0,
      terms: product.productBasics?.shipping.dispatchPromise, frozenAtMs: atMs, periodIndex: order.subscriptionIndex, scheduledDate: order.scheduledShipDate }) };
  }));
}
function frozen(order: any): D30FrozenPromise[] {
  const list = parse(order.ingredients);
  if (!Array.isArray(list)) fail("PRECONDITION_FAILED", "历史商品记录损坏，不能判定迟发");
  return list.flatMap((line: any) => {
    if (!line?.dispatchPromiseSnapshot) return [];
    const snap = d30FrozenPromiseSchema.parse(line.dispatchPromiseSnapshot);
    if (snap.productKey !== line.productKey || snap.productBasicsVersion !== (line.productBasicsVersion ?? 0)) fail("PRECONDITION_FAILED", "承诺快照与成交资料不一致，待核对");
    return [snap];
  });
}
const NOTICE = "发货承诺不是到货期限。填单仅证明录入，揽收按本运单证据记录；无承诺为未知。迟发先商家协商、米伴监督，不自动罚款退款。补偿审批仅证据与责任登记，不代表打款。规则公示依已审批D06版本，不生成经营政策。";
export function createD30DispatchService(deps: D30Dependencies = {}) {
  const factory = deps.connection ?? defaultD30Connection;
  const now = deps.now ?? Date.now;
  const prepare = deps.prepare ?? (() => ensureD30DispatchInfrastructure(factory));
  async function tx<T>(work: (db: D30Executor) => Promise<T>, readonly = false): Promise<T> {
    const db = await factory(); if (!db) return fail("PRECONDITION_FAILED", "发货协商数据库不可用");
    let started = false, commitAttempted = false, cleaned = false;
    try {
      await db.beginTransaction(); started = true;
      const result = await work(db);
      if (readonly) { await db.rollback(); cleaned = true; }
      else { commitAttempted = true; await db.commit(); cleaned = true; }
      await close(db); return result;
    } catch (e) {
      let rollbackError: unknown, releaseError: unknown;
      if (started && !cleaned) { try { await db.rollback(); } catch (x) { rollbackError = x; } }
      try { await close(db); } catch (x) { releaseError = x; }
      if (commitAttempted || rollbackError || releaseError) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: commitAttempted ? "提交结果未确认；保留原UUID只读核对，勿换号重做" : "权限核验回滚或释放未确认，未初始化协商", cause: new AggregateError([e, rollbackError, releaseError]) });
      throw e;
    }
  }
  async function authorize(db: D30Executor, actor: { id: number }, scope: { orderId: string; supplierId?: number }) {
    const current = await readCurrentMibanActor(db, actor);
    if (scope.supplierId && current.role !== "super_admin") {
      const s = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [scope.supplierId]);
      const m = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [scope.supplierId, actor.id]);
      if (s.length !== 1 || Number(s[0].active) !== 1 || m.length !== 1 || Number(m[0].active) !== 1) denied();
      await assertD11CapabilityInTransaction(db, actor, String(scope.supplierId), "fulfillment");
      await authorizeMibanD10ServiceInTransaction(db, actor, String(scope.supplierId), "fulfillment", scope.orderId);
    }
    const o = await rows(db, "SELECT *, UNIX_TIMESTAMP(shippedAt)*1000 AS entered_at_ms FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [scope.orderId]);
    if (o.length !== 1) denied();
    const order = o[0];
    const sc = await rows(db, "SELECT order_id,supplier_id,source FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [scope.orderId]);
    const supplierId = sc.length === 1 && sc[0].supplier_id != null ? Number(sc[0].supplier_id) : null;
    let viewer: D30Detail["viewer"];
    if (current.role === "super_admin") viewer = "platform";
    else if (scope.supplierId) {
      if (sc.length !== 1 || sc[0].source !== "new_order" || supplierId !== scope.supplierId || Number(order.userId) === actor.id) denied();
      viewer = "supplier";
    } else { if (Number(order.userId) !== actor.id) denied(); viewer = "buyer"; }
    return { order, current, viewer, supplierId };
  }
  async function state(db: D30Executor, id: string): Promise<{ storage: D30Detail["storage"]; state: D30State }> {
    let found: any[];
    try { found = await rows(db, "SELECT * FROM miban_d30_dispatch_negotiations WHERE order_id=? FOR UPDATE", [id]); }
    catch (e) { if (missing(e)) return { storage: "not_initialized", state: emptyD30State(id) }; throw e; }
    if (!found.length) return { storage: "ready", state: emptyD30State(id) };
    if (found.length !== 1) fail("PRECONDITION_FAILED", "协商记录重复，待核对");
    const s = d30StateSchema.parse(parse(found[0].data_json));
    if (s.orderId !== id || s.version !== Number(found[0].version) || s.updatedAtMs !== Number(found[0].updated_at_ms)) fail("PRECONDITION_FAILED", "协商证据版本不一致，待核对");
    return { storage: "ready", state: s };
  }
  function assertAction(viewer: D30Detail["viewer"], action: D30Command["action"]) {
    const allowed: Record<D30Detail["viewer"], D30Command["action"][]> = {
      buyer: ["note", "accept_extension", "reject_extension"],
      supplier: ["note", "propose_extension", "record_collection"],
      platform: ["note", "review", "approve_compensation", "resolve"],
    };
    if (!allowed[viewer].includes(action)) denied();
  }
  async function apply(db: D30Executor, actor: { id: number }, input: D30Command): Promise<D30State> {
    const a = await authorize(db, actor, input);
    assertAction(a.viewer, input.action);
    const got = await state(db, input.orderId);
    if (got.storage !== "ready") fail("PRECONDITION_FAILED", "协商结构未准备，未执行操作");
    // Current identity, active membership, locked order ownership and action authorization precede replay.
    const prior = await rows(db, "SELECT * FROM miban_d30_dispatch_events WHERE actor_id=? AND request_id=? FOR UPDATE", [actor.id, input.requestId]);
    if (prior.length) {
      if (prior.length !== 1 || prior[0].order_id !== input.orderId || prior[0].input_hash !== hash(input)) fail("CONFLICT", "同UUID内容不一致，保留原输入核对");
      const response = d30StateSchema.parse(parse(prior[0].response_json));
      if (response.orderId !== input.orderId || response.version !== input.expectedVersion + 1 || hash(d30CommandSchema.parse(parse(prior[0].input_json))) !== hash(input))
        fail("PRECONDITION_FAILED", "原请求回执与输入、订单版本不一致，待平台核对");
      return response;
    }
    const before = got.state;
    if (before.version !== input.expectedVersion) fail("CONFLICT", "协商版本变化，保留输入并读取最新记录");
    const next: D30State = structuredClone(before);
    const at = now();
    next.version++; next.updatedAtMs = at;
    const promises = frozen(a.order);
    const known = promises.filter(p => p.deadlineAtMs != null);
    if (["propose_extension", "accept_extension", "reject_extension"].includes(input.action) && (!known.length || a.order.status === "cancelled")) fail("PRECONDITION_FAILED", "无可验证原承诺或订单已取消，不新增推定期限");
    if (input.action === "note") next.status = "negotiating";
    if (input.action === "propose_extension") {
      const effective = Math.max(...known.map(p => p.deadlineAtMs!), ...next.proposals.filter(p => p.status === "accepted").map(p => p.deadlineAtMs));
      if (input.deadlineAtMs! <= effective || input.deadlineAtMs! <= at) fail("BAD_REQUEST", "延期应晚于现行承诺及当前时间；不删除原迟发事实");
      next.proposals = next.proposals.map(p => p.status === "pending" ? { ...p, status: "superseded" } : p);
      next.proposals.push({ id: input.requestId, deadlineAtMs: input.deadlineAtMs!, actorId: actor.id, evidence: input.evidence, status: "pending" });
      next.status = "negotiating";
    }
    if (["accept_extension", "reject_extension"].includes(input.action)) {
      const proposal = next.proposals.find(p => p.id === input.proposalId && p.status === "pending");
      if (!proposal || proposal.actorId === actor.id) return fail("CONFLICT", "提议不存在、已失效或不是不同买家本人确认");
      proposal.status = input.action === "accept_extension" ? "accepted" : "rejected";
      proposal.acceptedBy = actor.id; proposal.acceptedAtMs = at; proposal.acceptanceEvidence = input.evidence;
    }
    if (input.action === "record_collection") {
      if (String(a.order.trackingNo ?? "") !== input.trackingNo || String(a.order.trackingCompany ?? "") !== input.trackingCompany || input.collectedAtMs! > at || a.order.status === "cancelled") fail("CONFLICT", "揽收须对应当前运单且不能为未来；填单不视为交付");
      next.collection = { trackingCompany: input.trackingCompany!, trackingNo: input.trackingNo!, collectedAtMs: input.collectedAtMs!, evidence: input.evidence, actorId: actor.id };
    }
    if (input.action === "approve_compensation") {
      if (next.compensation) fail("CONFLICT", "补偿已登记，不覆盖原审批证据");
      next.compensation = { ...input.compensation!, approvedBy: actor.id, approvedAtMs: at, paymentStatus: "not_executed" };
    }
    if (input.action === "resolve") {
      if (next.proposals.some(p => p.status === "pending")) fail("CONFLICT", "仍有未回复延期提议，不代买家确认");
      next.status = "resolved";
    }
    const validated = d30StateSchema.parse(next);
    if (!before.version) await db.execute("INSERT INTO miban_d30_dispatch_negotiations (order_id,version,data_json,updated_at_ms) VALUES (?,?,?,?)", [input.orderId, validated.version, JSON.stringify(validated), at]);
    else {
      const [r] = await db.execute("UPDATE miban_d30_dispatch_negotiations SET version=?,data_json=?,updated_at_ms=? WHERE order_id=? AND version=?", [validated.version, JSON.stringify(validated), at, input.orderId, before.version]);
      if (Number(r.affectedRows) !== 1) fail("CONFLICT", "协商版本变化，未覆盖他人修改");
    }
    await db.execute("INSERT INTO miban_d30_dispatch_events (id,actor_id,request_id,order_id,action,input_hash,input_json,before_json,after_json,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?)", [randomUUID(), actor.id, input.requestId, input.orderId, input.action, hash(input), JSON.stringify(input), JSON.stringify(before), JSON.stringify(validated), JSON.stringify(validated), at]);
    return validated;
  }
  return {
    /** Hook for callers already owning the physical transaction. Infrastructure prepared outside it. */
    async commandInTransaction(db: D30Executor, actor: { id: number }, raw: D30Command) { return apply(db, actor, d30CommandSchema.parse(raw)); },
    async detail(actor: { id: number }, raw: { orderId: string; supplierId?: number }): Promise<D30Detail> {
      const scope = d30ScopeSchema.parse(raw);
      return tx(async db => {
        const a = await authorize(db, actor, scope), got = await state(db, scope.orderId), promises = frozen(a.order);
        let history: any[] = [];
        if (got.storage === "ready") { try { history = await rows(db, "SELECT id,request_id,actor_id,action,input_json,created_at_ms FROM miban_d30_dispatch_events WHERE order_id=? ORDER BY created_at_ms,id LIMIT 501", [scope.orderId]); } catch (e) { if (!missing(e)) throw e; fail("PRECONDITION_FAILED", "协商事件结构不完整，待核对"); } }
        if (history.length > 500) fail("PRECONDITION_FAILED", "协商记录超过500，须平台核对，不静默截断");
        const enteredAtMs = a.order.entered_at_ms == null ? null : Number(a.order.entered_at_ms);
        if (enteredAtMs != null && !Number.isSafeInteger(enteredAtMs)) fail("PRECONDITION_FAILED", "原填单时间未知，待核对");
        return { orderId: scope.orderId, orderNo: String(a.order.orderNo), supplierId: a.supplierId, viewer: a.viewer, ...got, promises,
          assessments: promises.map(p => assessD30Dispatch(p, got.state, { nowMs: now(), enteredAtMs, trackingCompany: a.order.trackingCompany ?? null, trackingNo: a.order.trackingNo ?? null })),
          events: history.map(e => ({ id: String(e.id), requestId: String(e.request_id), action: String(e.action), actorId: Number(e.actor_id), evidence: String(parse(e.input_json).evidence), createdAtMs: Number(e.created_at_ms) })), notice: NOTICE };
      }, true);
    },
    async command(actor: { id: number }, raw: D30Command): Promise<D30State> {
      const input = d30CommandSchema.parse(raw);
      await tx(async db => { const a = await authorize(db, actor, input); assertAction(a.viewer, input.action); }, true); // release/rollback failures prevent DDL
      await prepare();
      return tx(db => apply(db, actor, input));
    },
  };
}
export function createD30DispatchRouter(deps: D30Dependencies = {}) {
  const service = createD30DispatchService(deps);
  return router({ detail: mibanProtectedProcedure.input(d30ScopeSchema).query(({ ctx, input }) => service.detail(ctx.user, input)),
    command: mibanProtectedProcedure.input(d30CommandSchema).mutation(({ ctx, input }) => service.command(ctx.user, input)) });
}
export const mibanD30DispatchRouter = createD30DispatchRouter();
