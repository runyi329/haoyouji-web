import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getDbTransactionConnection } from "./db";
import { router, publicProcedure } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { MIBAN_D13_DDL } from "./miban-architecture-d13-schema";
import { merchantProfileSchema, merchantQualificationState } from "../shared/miban-merchant";
import { d13CaseSchema, d13CreateSchema, d13CommandSchema, d13ScopeSchema, d13DetailSchema, d13ListSchema, d13SupplierId, d13MerchantProjection, d13PublicProjection, type D13Case, type D13Command, type D13Event } from "../shared/miban-architecture-d13";

export interface D13Executor { execute(sql: string, values?: unknown[]): Promise<unknown> }
export interface D13Connection extends D13Executor { beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>; release?: () => void; end?: () => Promise<unknown> }
export type D13Factory = () => Promise<D13Connection | null>;
export type D13Actor = { id: number };
const fail = (code: "FORBIDDEN" | "CONFLICT" | "BAD_REQUEST" | "PRECONDITION_FAILED", message: string): never => { throw new TRPCError({ code, message }); };
const denied = (): never => fail("FORBIDDEN", "无当前监督案件权限，请使用本人账户");
const json = (v: unknown): unknown => typeof v === "string" ? JSON.parse(v) : v;
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const rows = async <T>(db: D13Executor, sql: string, values: unknown[] = []): Promise<T[]> => ((await db.execute(sql, values)) as [T[], unknown])[0];
const eventSchema = z.object({ action: z.string().max(32), actorLabel: z.enum(["平台监督", "独立复核", "当事商家"]), atMs: z.number().int().positive(), version: z.number().int().positive(), text: z.string().max(3000) }).strict();
const close = async (db: D13Connection) => { if (db.release) db.release(); else await db.end?.(); };
const missing = (e: unknown) => !!e && typeof e === "object" && "code" in e && e.code === "ER_NO_SUCH_TABLE";
async function transaction<T>(factory: D13Factory, work: (db: D13Executor) => Promise<T>): Promise<T> {
  const db = await factory(); if (!db) return fail("PRECONDITION_FAILED", "监督数据库不可用");
  let committing = false;
  try { await db.beginTransaction(); const result = await work(db); committing = true; await db.commit(); return result; }
  catch (e) { try { await db.rollback(); } catch { /* Never claim rollback or a known failure after commit uncertainty. */ }
    if (committing) fail("PRECONDITION_FAILED", "提交结果待核对，请保留原UUID并查询结果，勿换编号重做");
    if (missing(e)) fail("PRECONDITION_FAILED", "监督或真实来源表未就绪，待平台迁移核对；不会当作空案件"); throw e;
  } finally { await close(db); }
}
async function authorize(db: D13Executor, actor: D13Actor, supplierId: string, mode: "platform" | "merchant") {
  const current = await readCurrentMibanActor(db, actor);
  const [supplier] = await rows<{ id: unknown; name: string; active: number }>(db, "SELECT id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  if (!supplier || String(supplier.id) !== supplierId) denied();
  const [member] = await rows<{ active: number }>(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, actor.id]);
  if (mode === "platform") { if (current.role !== "super_admin" || Number(member?.active) === 1) denied(); }
  // Intentionally permit appeal for an inactive supplier. This is NOT normal sales/workspace authorization.
  else if (Number(member?.active) !== 1) denied();
  return supplier;
}
async function reviewer(db: D13Executor, id: string, ownerId: string, supplierId: string) {
  if (id === ownerId) fail("BAD_REQUEST", "监督与独立复核负责人必须分人");
  const [user] = await rows<{ id: unknown; role: string }>(db, "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [id]);
  const [member] = await rows<{ active: number }>(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, id]);
  if (!user || String(user.id) !== id || user.role !== "super_admin" || Number(member?.active) === 1) fail("BAD_REQUEST", "独立复核须指定当前平台本人且非当事商家成员");
}
async function loadCase(db: D13Executor, caseId: string, supplierId: string, lock = true): Promise<D13Case> {
  const [row] = await rows<{ id: string; supplier_id: unknown; version: number; status: string; block_new_orders: number; data_json: unknown }>(db, `SELECT * FROM miban_d13_supervision_cases WHERE id=? AND supplier_id=?${lock ? " FOR UPDATE" : ""}`, [caseId, supplierId]);
  if (!row) denied();
  const c = d13CaseSchema.parse(json(row.data_json));
  if (c.id !== row.id || c.supplierId !== String(row.supplier_id) || c.version !== Number(row.version) || c.status !== row.status || c.blockNewOrders !== (Number(row.block_new_orders) === 1)) fail("PRECONDITION_FAILED", "案件数据与版本不一致，待核对");
  return c;
}
async function sources(db: D13Executor, supplierId: string, input: z.infer<typeof d13CreateSchema>["sources"]): Promise<D13Case["sourceSnapshots"]> {
  const result: D13Case["sourceSnapshots"] = [];
  for (const source of input) {
    if (source.kind === "merchant_profile") {
      const [p] = await rows<{ version: number; profile_json: unknown }>(db, "SELECT version,profile_json FROM miban_merchant_profiles WHERE supplier_id=? FOR SHARE", [supplierId]);
      if (!p || Number(p.version) !== source.version) fail("CONFLICT", "经营资质来源版本已变化或不存在");
      const profile = merchantProfileSchema.parse(json(p.profile_json));
      result.push({ kind: source.kind, id: supplierId, version: source.version, status: profile.reviewStatus });
    } else {
      // Fixed table allowlist; no client-provided SQL or inferred seller ownership.
      const table = source.kind === "aftersale" ? "miban_aftersale_cases" : "miban_aftersale_item_cases";
      const [c] = await rows<{ id: unknown; order_id: unknown; supplier_id: unknown; status: string; version: number }>(db, `SELECT CAST(id AS CHAR) AS id,CAST(order_id AS CHAR) AS order_id,supplier_id,status,version FROM ${table} WHERE id=? FOR SHARE`, [source.id]);
      const [scope] = await rows<{ supplier_id: unknown }>(db, "SELECT supplier_id FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [source.orderId]);
      if (!c || String(c.id) !== source.id || String(c.order_id) !== source.orderId || String(c.supplier_id) !== supplierId || String(scope?.supplier_id) !== supplierId) denied();
      result.push({ kind: source.kind, id: source.id, version: Number(c.version), status: c.status });
    }
  }
  return result;
}
function validateDisclosed(c: Pick<D13Case, "internalEvidenceRefs" | "disclosedEvidenceRefs">) {
  if (c.disclosedEvidenceRefs.some(ref => !c.internalEvidenceRefs.includes(ref))) fail("BAD_REQUEST", "告知证据须从已登记材料中显式选取");
}
function checkConditions(c: D13Case, items: { conditionId: string; evidenceRef: string }[]) {
  if (items.length !== c.conditions.length || new Set(items.map(x => x.conditionId)).size !== items.length || c.conditions.some(x => !items.some(y => y.conditionId === x.id))) fail("BAD_REQUEST", "必须逐一登记全部恢复条件证据，不可仅勾选已完成");
}
function validatePublicText(c: D13Case, text: string) {
  const privateRefs = c.internalEvidenceRefs.concat(c.appeal?.evidenceRefs ?? [], c.review?.evidenceRefs ?? [], c.restoration?.fulfillment.map(x => x.evidenceRef) ?? [], c.restorationDecision?.verifiedConditions.map(x => x.evidenceRef) ?? [], c.notice ? [c.notice.deliveryReference] : []);
  if (privateRefs.some(ref => text.includes(ref)) || /(?:https?:\/\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?86[- ]?)?1[3-9]\d{9}|\d{15,18}[\dXx])/i.test(text)) fail("BAD_REQUEST", "公示正文不得引用内部材料、私有链接、电话邮箱或证件号，请另行脱敏核对");
}
function independent(actor: D13Actor, c: D13Case) {
  if (String(actor.id) !== c.reviewerId || c.decisionActorIds.includes(String(actor.id)) || String(actor.id) === c.ownerId) denied();
}
async function replay(db: D13Executor, actor: D13Actor, input: { supplierId: string; requestId: string; caseId?: string }): Promise<D13Case | null> {
  const [event] = await rows<{ input_hash: string; supplier_id: unknown; case_id: string; response_json: unknown }>(db, "SELECT * FROM miban_d13_supervision_events WHERE actor_id=? AND request_id=? FOR UPDATE", [actor.id, input.requestId]);
  if (!event) return null;
  if (event.input_hash !== hash(input) || String(event.supplier_id) !== input.supplierId || input.caseId && event.case_id !== input.caseId) fail("CONFLICT", "原UUID已用于不同内容，请先核对原结果");
  return d13CaseSchema.parse(json(event.response_json));
}
async function save(db: D13Executor, actor: D13Actor, input: { requestId: string }, before: D13Case | null, c: D13Case, action: string, event: D13Event) {
  d13CaseSchema.parse(c);
  if (!before) await db.execute("INSERT INTO miban_d13_supervision_cases (id,supplier_id,status,version,block_new_orders,data_json,created_at_ms,updated_at_ms) VALUES (?,?,?,?,?,?,?,?)", [c.id, c.supplierId, c.status, c.version, c.blockNewOrders ? 1 : 0, JSON.stringify(c), c.createdAtMs, c.updatedAtMs]);
  else {
    const [r] = await db.execute("UPDATE miban_d13_supervision_cases SET status=?,version=?,block_new_orders=?,data_json=?,updated_at_ms=? WHERE id=? AND supplier_id=? AND version=?", [c.status, c.version, c.blockNewOrders ? 1 : 0, JSON.stringify(c), c.updatedAtMs, c.id, c.supplierId, before.version]) as [{ affectedRows: number }, unknown];
    if (Number(r.affectedRows) !== 1) fail("CONFLICT", "案件版本变化，请刷新核对");
  }
  await db.execute("INSERT INTO miban_d13_supervision_events (actor_id,request_id,case_id,supplier_id,action,input_hash,event_json,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?,?,?)", [actor.id, input.requestId, c.id, c.supplierId, action, hash(input), JSON.stringify(event), JSON.stringify(c), c.updatedAtMs]);
}
export async function prepareMibanD13Infrastructure(factory: D13Factory = getDbTransactionConnection): Promise<void> {
  const db = await factory(); if (!db) return fail("PRECONDITION_FAILED", "监督迁移数据库不可用");
  try { for (const ddl of MIBAN_D13_DDL) await db.execute(ddl); } finally { await close(db); }
}
/** Caller holds existing supplier lock and SAME createOrder executor. Missing D13 table fails closed; no DDL/read side effects. */
export async function assertMibanD13NewOrdersAllowedInTransaction(db: D13Executor, supplierId: string | number): Promise<void> {
  d13SupplierId.parse(String(supplierId));
  const active = await rows(db, "SELECT id FROM miban_d13_supervision_cases WHERE supplier_id=? AND block_new_orders=1 LIMIT 1 FOR SHARE", [String(supplierId)]);
  if (active.length) fail("PRECONDITION_FAILED", "该商家正在平台监督处置中，暂停新订单；旧单服务与申诉不受本门禁替代");
}
export function createMibanD13Service(deps: { connection?: D13Factory; prepare?: () => Promise<void>; now?: () => number; uuid?: () => string } = {}) {
  const factory = deps.connection ?? getDbTransactionConnection, now = deps.now ?? Date.now;
  const prepare = deps.prepare ?? (() => prepareMibanD13Infrastructure(factory));
  const tx = <T>(work: (db: D13Executor) => Promise<T>) => transaction(factory, work);
  return {
    async access(actor: D13Actor) {
      return tx(async db => {
        const current = await readCurrentMibanActor(db, actor);
        const data = await rows<{ id: unknown; name: string; active: number }>(db, current.role === "super_admin" ? "SELECT id,name,active FROM miban_suppliers ORDER BY id" : "SELECT s.id,s.name,s.active FROM miban_suppliers s JOIN miban_supplier_members m ON s.id=m.supplier_id WHERE m.user_id=? AND m.active=1 ORDER BY s.id", current.role === "super_admin" ? [] : [actor.id]);
        return { actorId: String(actor.id), isPlatform: current.role === "super_admin", suppliers: data.map(s => ({ id: String(s.id), name: s.name, active: Number(s.active) === 1 })) };
      });
    },
    async list(actor: D13Actor, raw: z.input<typeof d13ListSchema>) {
      const input = d13ListSchema.parse(raw);
      return tx(async db => { await authorize(db, actor, input.supplierId, input.mode);
        const data = await rows<{ id: string }>(db, "SELECT id FROM miban_d13_supervision_cases WHERE supplier_id=? ORDER BY updated_at_ms DESC,id LIMIT ? OFFSET ?", [input.supplierId, input.pageSize + 1, (input.page - 1) * input.pageSize]);
        const items = []; for (const r of data.slice(0, input.pageSize)) { const c = await loadCase(db, r.id, input.supplierId, false); if (input.mode === "platform" || !["draft", "archived"].includes(c.status)) items.push(input.mode === "platform" ? c : d13MerchantProjection(c)); }
        return { items, hasMore: data.length > input.pageSize, page: input.page };
      });
    },
    async detail(actor: D13Actor, raw: z.infer<typeof d13DetailSchema>) {
      const input = d13DetailSchema.parse(raw);
      return tx(async db => { await authorize(db, actor, input.supplierId, input.mode); const c = await loadCase(db, input.caseId, input.supplierId);
        if (input.mode === "merchant" && ["draft", "archived"].includes(c.status)) denied();
        const events = await rows<{ event_json: unknown }>(db, "SELECT event_json FROM miban_d13_supervision_events WHERE case_id=? AND supplier_id=? ORDER BY created_at_ms,request_id", [c.id, c.supplierId]);
        const timeline = events.map(e => eventSchema.parse(json(e.event_json))).filter(e => input.mode === "platform" || !["create", "edit", "archive"].includes(e.action));
        return { case: input.mode === "platform" ? c : d13MerchantProjection(c), timeline };
      });
    },
    async create(actor: D13Actor, raw: z.infer<typeof d13CreateSchema>) {
      const input = d13CreateSchema.parse(raw); validateDisclosed(input);
      // Complete rollback/release before DDL, then current locks again before replay.
      await tx(db => authorize(db, actor, input.supplierId, "platform")); await prepare();
      return tx(async db => { await authorize(db, actor, input.supplierId, "platform"); await reviewer(db, input.reviewerId, String(actor.id), input.supplierId);
        const previous = await replay(db, actor, input); if (previous) return previous;
        const snapshots = await sources(db, input.supplierId, input.sources), at = now();
        const { requestId: _requestId, ...fields } = input;
        const c: D13Case = { ...fields, id: (deps.uuid ?? randomUUID)(), ownerId: String(actor.id), decisionActorIds: [], status: "draft", version: 1,
          sourceSnapshots: snapshots, measure: "none", emergency: false, decisionReason: "", blockNewOrders: false, notice: null, appeal: null, review: null, restoration: null, restorationDecision: null, publication: null, createdAtMs: at, updatedAtMs: at };
        await save(db, actor, input, null, c, "create", { action: "create", actorLabel: "平台监督", atMs: at, version: 1, text: "登记监督案件草稿，未推定违规结论" }); return c;
      });
    },
    async command(actor: D13Actor, raw: D13Command) {
      const input = d13CommandSchema.parse(raw), merchantAction = ["appeal", "request_restoration"].includes(input.action), mode = merchantAction ? "merchant" : "platform";
      await tx(async db => { await authorize(db, actor, input.supplierId, mode); await loadCase(db, input.caseId, input.supplierId); }); await prepare();
      return tx(async db => { const supplier = await authorize(db, actor, input.supplierId, mode); const before = await loadCase(db, input.caseId, input.supplierId);
        // Recheck independent reviewer BEFORE replay, even after role/personnel changes.
        if (["review", "restore"].includes(input.action)) independent(actor, before);
        const previous = await replay(db, actor, input); if (previous) return merchantAction ? d13MerchantProjection(previous) : previous;
        if (before.version !== input.expectedVersion) fail("CONFLICT", "案件版本变化；草稿保留，请刷新核对");
        if (["resolved", "archived"].includes(before.status) && input.action !== "publish") fail("CONFLICT", "终局案件不可继续处置，请另行登记真实新案件");
        const c = structuredClone(before), at = now(); c.version++; c.updatedAtMs = at;
        let eventText = "", actorLabel: D13Event["actorLabel"] = merchantAction ? "当事商家" : "平台监督";
        switch (input.action) {
          case "edit":
            if (c.status !== "draft" || String(actor.id) !== c.ownerId) denied(); validateDisclosed(input.fields);
            Object.assign(c, input.fields); c.sourceSnapshots = await sources(db, c.supplierId, c.sources); eventText = "修改未处置草稿"; break;
          case "archive":
            if (c.status !== "draft" || String(actor.id) !== c.ownerId) denied(); c.status = "archived"; eventText = `撤销草稿，保留历史：${input.reason}`; break;
          case "decide":
            if (c.status !== "draft" || String(actor.id) !== c.ownerId) denied();
            if (input.emergency && input.measure !== "stop_new_orders") fail("BAD_REQUEST", "紧急处置仅限明确暂停新订单，不等于正常退出");
            c.sourceSnapshots = await sources(db, c.supplierId, c.sources); c.status = "decided"; c.measure = input.measure; c.emergency = input.emergency; c.decisionReason = input.reason;
            c.blockNewOrders = input.measure === "stop_new_orders"; c.decisionActorIds.push(String(actor.id)); eventText = input.emergency ? "紧急暂停新订单，须继续告知与独立复核；不自动罚扣" : "登记人工措施，不自动罚扣"; break;
          case "notify":
            if (c.status !== "decided" || String(actor.id) !== c.ownerId) denied();
            if (input.deliveredAtMs > at) fail("BAD_REQUEST", "真实送达时间不能在未来");
            c.notice = { text: input.noticeText, deliveryChannel: input.deliveryChannel, deliveryReference: input.deliveryReference, deliveredAtMs: input.deliveredAtMs, recordedAtMs: at }; c.status = "notified"; eventText = "登记告知正文与真实送达凭证（不冒称系统已外发）"; break;
          case "appeal":
            if (!c.notice || !["notified", "reviewed"].includes(c.status)) fail("CONFLICT", "请先核对已告知措施，不能覆盖待复核申诉");
            c.appeal = { statement: input.statement, evidenceRefs: input.evidenceRefs, submittedAtMs: at }; c.review = null; c.status = "appealed"; eventText = "当事商家提交申诉材料"; break;
          case "review":
            if (c.status !== "appealed" || !c.appeal || !c.notice) fail("CONFLICT", "仅可复核已告知且待复核的商家申诉");
            c.review = { outcome: input.outcome, reason: input.reason, evidenceRefs: input.evidenceRefs, reviewedAtMs: at }; c.status = "reviewed";
            // Overturning leaves order block until independent restoration checks pass; no auto re-enable.
            actorLabel = "独立复核"; eventText = "独立复核已留证；撤销结论不自动开放新单，仍需核验恢复条件"; break;
          case "request_restoration":
            if (!c.notice || !["notified", "reviewed"].includes(c.status)) fail("CONFLICT", "案件需先告知并完成待处理申诉复核");
            checkConditions(c, input.fulfillment); c.restoration = { statement: input.statement, fulfillment: input.fulfillment, submittedAtMs: at }; c.status = "restoration_pending"; eventText = "商家逐项提交恢复条件材料"; break;
          case "restore": {
            if (c.status !== "restoration_pending" || !c.restoration || c.appeal && !c.review) fail("CONFLICT", "仅可独立核验当前恢复申请");
            checkConditions(c, input.verifiedConditions);
            const [p] = await rows<{ version: number; profile_json: unknown; reviewed_by: unknown; reviewed_at: unknown }>(db, "SELECT version,profile_json,reviewed_by,reviewed_at FROM miban_merchant_profiles WHERE supplier_id=? FOR SHARE", [c.supplierId]);
            if (!p) fail("PRECONDITION_FAILED", "当前经营资质来源缺失，不能解除监督门禁");
            const profile = merchantProfileSchema.parse(json(p.profile_json));
            if (profile.reviewStatus !== "approved" || !p.reviewed_by || !p.reviewed_at || merchantQualificationState(profile, at) !== "valid") fail("PRECONDITION_FAILED", "当前经营资质尚未核验有效，不能解除监督门禁");
            c.restorationDecision = { reason: input.reason, verifiedConditions: input.verifiedConditions, reviewedAtMs: at, profileVersion: Number(p.version) };
            c.blockNewOrders = false; c.status = "resolved"; actorLabel = "独立复核";
            eventText = `独立复核解除本案监督措施；${Number(supplier.active) === 1 ? "仍须满足其他案件与新单门禁" : "商家原停用状态保留，正常退出D10不由本案重启"}`; break;
          }
          case "publish":
            if (!c.notice || ["draft", "archived"].includes(c.status)) fail("CONFLICT", "仅可公示已告知案件的另行脱敏正文");
            validatePublicText(c, input.publicText);
            c.publication = { text: input.publicText, publishedAtMs: at }; eventText = "记录独立脱敏公示正文；公开接口不输出内部材料"; break;
        }
        await save(db, actor, input, before, c, input.action, { action: input.action, actorLabel, atMs: at, version: c.version, text: eventText });
        return merchantAction ? d13MerchantProjection(c) : c;
      });
    },
    async result(actor: D13Actor, raw: z.infer<typeof d13ScopeSchema> & { requestId: string }) {
      const input = d13ScopeSchema.extend({ requestId: z.string().uuid() }).strict().parse(raw);
      return tx(async db => { await authorize(db, actor, input.supplierId, input.mode);
        const [e] = await rows<{ case_id: string; response_json: unknown }>(db, "SELECT case_id,response_json FROM miban_d13_supervision_events WHERE actor_id=? AND request_id=? AND supplier_id=?", [actor.id, input.requestId, input.supplierId]);
        if (!e) return { status: "unknown" as const, case: null };
        const current = await loadCase(db, e.case_id, input.supplierId); if (input.mode === "merchant" && ["draft", "archived"].includes(current.status)) denied();
        const response = d13CaseSchema.parse(json(e.response_json)); return { status: "recorded" as const, case: input.mode === "platform" ? response : d13MerchantProjection(response) };
      });
    },
    async publicNotices(raw: { supplierId: string; page?: number }) {
      const input = z.object({ supplierId: d13SupplierId, page: z.number().int().min(1).max(10000).default(1) }).strict().parse(raw);
      return tx(async db => { const data = await rows<{ data_json: unknown }>(db, "SELECT data_json FROM miban_d13_supervision_cases WHERE supplier_id=? AND JSON_EXTRACT(data_json,'$.publication') IS NOT NULL AND JSON_TYPE(JSON_EXTRACT(data_json,'$.publication')) <> 'NULL' ORDER BY updated_at_ms DESC,id LIMIT 20 OFFSET ?", [input.supplierId, (input.page - 1) * 20]); return { items: data.map(r => d13PublicProjection(d13CaseSchema.parse(json(r.data_json)))).filter(x => x !== null) }; });
    },
  };
}
export function createMibanD13Router(deps: Parameters<typeof createMibanD13Service>[0] = {}) {
  const s = createMibanD13Service(deps);
  return router({
    access: mibanProtectedProcedure.query(({ ctx }) => s.access(ctx.user)),
    list: mibanProtectedProcedure.input(d13ListSchema).query(({ ctx, input }) => s.list(ctx.user, input)),
    detail: mibanProtectedProcedure.input(d13DetailSchema).query(({ ctx, input }) => s.detail(ctx.user, input)),
    create: mibanProtectedProcedure.input(d13CreateSchema).mutation(({ ctx, input }) => s.create(ctx.user, input)),
    command: mibanProtectedProcedure.input(d13CommandSchema).mutation(({ ctx, input }) => s.command(ctx.user, input)),
    result: mibanProtectedProcedure.input(d13ScopeSchema.extend({ requestId: z.string().uuid() }).strict()).query(({ ctx, input }) => s.result(ctx.user, input)),
    publicNotices: publicProcedure.input(z.object({ supplierId: d13SupplierId, page: z.number().int().positive().max(10000).optional() }).strict()).query(({ input }) => s.publicNotices(input)),
  });
}
export const mibanD13SupervisionRouter = createMibanD13Router();
