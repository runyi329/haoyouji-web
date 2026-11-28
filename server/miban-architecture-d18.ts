import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { readMibanInventoryAccessInTransaction, type MibanInventoryActor, type MibanInventoryConnection, type MibanInventoryDependencies } from "./miban-inventory";
import { readMibanStockVersionInTransaction, type MibanStockExecutor } from "./miban-inventory-version";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { inventoryIdSchema, inventoryVersionSchema, mibanInventoryLowState } from "../shared/miban-inventory";
import { d18ScopeSchema, d18RefreshSchema, d18ResponsibilitySchema, d18ActionSchema, d18PlatformSchema, type D18Workspace, type D18Item, type D18Result, type D18Event, type D18NotificationCandidate } from "../shared/miban-architecture-d18";
import { MIBAN_D18_DDL } from "./miban-architecture-d18-schema";
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const json = (v: any) => typeof v === "string" ? JSON.parse(v) : v;
const fail = (message: string): never => { throw new TRPCError({ code: "CONFLICT", message }); };
const deny = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "当前本人无此库存责任、事件或商家权限" }); };
const epoch = (v: unknown): number => { const n = Number(v); if (v == null || !Number.isSafeInteger(n) || n < 0 || n > 8640000000000000) throw new Error("D18时间证据异常"); return n; };
const increment = (v: string) => { inventoryVersionSchema.parse(v); if (v === "18446744073709551615") throw new Error("D18版本耗尽"); return (BigInt(v) + BigInt(1)).toString(); };
async function rows(db: MibanStockExecutor, sql: string, values: any[] = []): Promise<any[]> { const [r] = await db.execute(sql, values); if (!Array.isArray(r)) throw new Error("D18读取异常"); return r; }
async function close(db: any) { if (db.release) await db.release(); else if (db.end) await db.end(); }
type Access = Awaited<ReturnType<typeof readMibanInventoryAccessInTransaction>>;
type ObservationAccess = Pick<Access, "products" | "assigned"> & { current: { id: number } };
type Source = { supplierId: string; seriesKey: string; productKey: string; skuId: string; stockQty: number | null; stockVersion: string; ruleVersion: string; threshold: number | null; state: D18Item["state"]; sourceHash: string; isActive: boolean | null };
function qty(v: unknown): number | null { if (v == null || !/^-?\d+$/.test(String(v))) return null; const n = Number(v); return Number.isSafeInteger(n) && n >= -1 && n <= 2147483647 ? n : null; }
async function source(db: MibanStockExecutor, access: ObservationAccess, supplierId: string, productKey: string, skuId: string): Promise<Source> {
  const product = access.products.find(p => p.key === productKey && p.skus.some(s => s.id === skuId));
  const identity = supplierProductPermissionIdentities().find(i => i.productKey === productKey && access.assigned.includes(i.seriesKey));
  if (!product || !identity) deny();
  const states = await rows(db, "SELECT stock_qty,is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR UPDATE", [productKey, skuId]);
  if (states.length > 1) throw new Error("D18库存重复");
  const stockQty = qty(states[0]?.stock_qty);
  const isActive = [0, 1, "0", "1", true, false].includes(states[0]?.is_active) ? [1, "1", true].includes(states[0].is_active) : null;
  const stockVersion = await readMibanStockVersionInTransaction(db, { productKey, skuId });
  const rules = await rows(db, "SELECT threshold_qty,CAST(version AS CHAR) AS version FROM miban_inventory_rules WHERE supplier_id=? AND product_key=? AND sku_id=? FOR UPDATE", [supplierId, productKey, skuId]);
  if (rules.length > 1) throw new Error("D18阈值重复");
  const ruleVersion = inventoryVersionSchema.parse(rules[0]?.version ?? "0");
  const threshold = rules[0]?.threshold_qty == null ? null : qty(rules[0].threshold_qty);
  const invalidThreshold = rules.length > 0 && rules[0].threshold_qty != null && (threshold === null || threshold < 0 || threshold > 1000000);
  const state = invalidThreshold || isActive === null ? "unknown" : mibanInventoryLowState(stockQty, threshold);
  const evidence = { supplierId, seriesKey: identity!.seriesKey, productKey, skuId, stockQty, stockVersion, ruleVersion, threshold, state, isActive, baseActive: product!.status === "on_sale" && product!.skus.find(s => s.id === skuId)?.active === true };
  return { ...evidence, sourceHash: hash(evidence) };
}
async function responsibility(db: MibanStockExecutor, supplierId: string) {
  const found = await rows(db, "SELECT CAST(owner_id AS CHAR) AS owner_id,review_hours,CAST(version AS CHAR) AS version,last_reviewed_at_ms FROM miban_d18_responsibility WHERE supplier_id=? FOR UPDATE", [supplierId]);
  if (found.length > 1) throw new Error("D18负责人重复");
  const r = found[0];
  if (!r) return { ownerId: null, ownerActive: false, reviewHours: null, version: "0", lastReviewedAt: null };
  const reviewHours = Number(r.review_hours); if (!Number.isSafeInteger(reviewHours) || reviewHours < 1 || reviewHours > 720) throw new Error("D18查看频率异常");
  const ownerId = r.owner_id == null ? null : inventoryIdSchema.parse(r.owner_id);
  return { ownerId, ownerActive: ownerId !== null && await activeMember(db, supplierId, ownerId), reviewHours, version: inventoryVersionSchema.parse(r.version), lastReviewedAt: r.last_reviewed_at_ms == null ? null : epoch(r.last_reviewed_at_ms) };
}
async function activeMember(db: MibanStockExecutor, supplierId: string, ownerId: string): Promise<boolean> {
  const member = await rows(db, "SELECT CAST(user_id AS CHAR) AS user_id,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR SHARE", [supplierId, ownerId]);
  return member.length === 1 && member[0].user_id === ownerId && [true, 1, "1"].includes(member[0].active);
}
function eventDTO(e: any): D18Event { if (!["low", "sold_out", "recovered"].includes(e.kind) || !["open", "recovered", "superseded"].includes(e.status)) throw new Error("D18事件异常"); return { eventKey: String(e.event_key), kind: e.kind, status: e.status, version: inventoryVersionSchema.parse(e.version), assigneeId: e.assignee_id == null ? null : inventoryIdSchema.parse(e.assignee_id), lastViewedAt: e.last_viewed_at_ms == null ? null : epoch(e.last_viewed_at_ms), lastHandledAt: e.last_handled_at_ms == null ? null : epoch(e.last_handled_at_ms), createdAt: epoch(e.created_at_ms) }; }
const eventSelect = "SELECT event_key,kind,status,CAST(version AS CHAR) AS version,CAST(assignee_id AS CHAR) AS assignee_id,last_viewed_at_ms,last_handled_at_ms,created_at_ms,source_hash FROM miban_d18_events";
async function audit(db: MibanStockExecutor, actorId: number, input: { supplierId: string; requestId: string; note?: string; productKey?: string; skuId?: string }, event: string, before: unknown, after: unknown, now: number) {
  await db.execute("INSERT INTO miban_inventory_audits (supplier_id,product_key,sku_id,event_type,operator_id,request_id,before_json,after_json,note,observed_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?)", [input.supplierId, input.productKey ?? null, input.skuId ?? null, event, actorId, input.requestId, JSON.stringify(before), JSON.stringify(after), input.note ?? "按当前库存与阈值版本核对低库存事件", now]);
}
/** Already-authorized physical executor only. No DDL, transaction, stock write or external delivery. */
async function reconcile(db: MibanStockExecutor, access: ObservationAccess, input: { supplierId: string; requestId: string }, now: number): Promise<void> {
  const owner = await responsibility(db, input.supplierId);
  let size = 0;
  for (const p of access.products) for (const sku of p.skus) {
    if (++size > 500) throw new Error("D18核对超过500规格，请缩小授权范围");
    const s = await source(db, access, input.supplierId, p.key, sku.id);
    const [watch] = await rows(db, "SELECT source_hash,state,state_since_ms FROM miban_d18_watch WHERE supplier_id=? AND product_key=? AND sku_id=? FOR UPDATE", [input.supplierId, p.key, sku.id]);
    const sourceChanged = watch?.source_hash !== s.sourceHash;
    // An unobserved version change may include recovery then depletion (ABA).
    // Never claim continuous sold-out duration across that unverified interval.
    const since = !sourceChanged && watch?.state === s.state ? epoch(watch.state_since_ms) : now;
    if (sourceChanged) {
      const prior = await rows(db, `${eventSelect} WHERE supplier_id=? AND product_key=? AND sku_id=? AND status='open' ORDER BY event_key FOR UPDATE`, [input.supplierId, p.key, sku.id]);
      const recovered = s.state === "normal" && prior.some(e => ["low", "sold_out"].includes(e.kind));
      for (const e of prior) await db.execute("UPDATE miban_d18_events SET status=?,version=version+1,updated_at_ms=? WHERE event_key=?", [recovered ? "recovered" : "superseded", now, e.event_key]);
      const kind = s.state === "low" || s.state === "sold_out" ? s.state : recovered ? "recovered" : null;
      if (kind) {
        const eventKey = hash({ namespace: "d18", sourceHash: s.sourceHash, kind });
        const existed = await rows(db, `${eventSelect} WHERE event_key=? FOR UPDATE`, [eventKey]);
        if (!existed.length) {
          await db.execute("INSERT INTO miban_d18_events (event_key,supplier_id,product_key,sku_id,source_hash,kind,status,version,assignee_id,last_viewed_at_ms,last_handled_at_ms,created_at_ms,updated_at_ms,evidence_json) VALUES (?,?,?,?,?,?,?,1,?,NULL,NULL,?,?,?)", [eventKey, input.supplierId, p.key, sku.id, s.sourceHash, kind, kind === "recovered" ? "recovered" : "open", owner.ownerActive ? owner.ownerId : null, now, now, JSON.stringify(s)]);
          await audit(db, access.current.id, { ...input, productKey: p.key, skuId: sku.id }, `d18_${kind}`, watch ?? null, { ...s, eventKey }, now);
        }
      }
    }
    await db.execute("INSERT INTO miban_d18_watch (supplier_id,product_key,sku_id,source_hash,state,state_since_ms,observed_at_ms,evidence_json) VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE source_hash=VALUES(source_hash),state=VALUES(state),state_since_ms=VALUES(state_since_ms),observed_at_ms=VALUES(observed_at_ms),evidence_json=VALUES(evidence_json)", [input.supplierId, p.key, sku.id, s.sourceHash, s.state, since, now, JSON.stringify(s)]);
  }
}
/** Internal system observation only: the live D34 lease is re-read on this SAME
 * executor. No human role is fabricated, no stock/permissions/lastReviewedAt write,
 * no DDL, connection, timer or direct notification. actor 0 is an explicit system audit. */
export async function observeMibanD18InD34Transaction(db: MibanStockExecutor, supplierId: string, leaseToken: string, atMs: number) {
  inventoryIdSchema.parse(supplierId); const at = epoch(atMs);
  if (!/^[a-f0-9-]{36}$/.test(leaseToken)) deny();
  const [lease] = await rows(db, "SELECT token,lease_until_ms FROM miban_d34_lease WHERE lease_key='operations' FOR UPDATE");
  if (!lease || lease.token !== leaseToken || epoch(lease.lease_until_ms) <= at) deny();
  const catalog = await getResolvedMibanLimitedProducts(db, true);
  const series = await rows(db, "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE");
  const suppliers = await rows(db, "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE");
  if (!suppliers.some(s => s.id === supplierId && [1,'1',true].includes(s.active))) return { observed: false };
  const assigned = series.filter(s => s.supplierId === supplierId).map(s => String(s.seriesKey));
  const identities = supplierProductPermissionIdentities();
  const products = catalog.filter(p => identities.some(i => i.productKey === p.key && assigned.includes(i.seriesKey)));
  await reconcile(db, { products, assigned, current: { id: 0 } }, { supplierId, requestId: `d18-system:${supplierId}:${at}` }, at);
  return { observed: true };
}
export type D18Dependencies = MibanInventoryDependencies;
export function createMibanD18Service(deps: D18Dependencies = {}) {
  function assertLiveConnectionAllowed() {
    if (process.env.NETWORK_FAIL_CLOSED || process.env.PREVIEW_READONLY === "true" || process.env.FAST_PREVIEW === "true" || process.env.DEV_BYPASS_AUTH === "true") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "预览或隔离模式禁止D18生产业务连接，须注入独立验证连接" });
  }
  const factory = deps.transactionFactory ?? (async () => { assertLiveConnectionAllowed(); return getDbTransactionConnection() as unknown as Promise<MibanInventoryConnection | null>; });
  const now = () => epoch((deps.now ?? Date.now)());
  async function tx<T>(work: (db: MibanInventoryConnection) => Promise<T>, preflight = false): Promise<T> {
    const db = await factory(); if (!db) throw new Error("D18数据库未就绪"); let begun = false, committing = false, rollbackAttempted = false, rolledBack = false;
    try { await db.beginTransaction(); begun = true; const r = await work(db); if (preflight) { rollbackAttempted = true; await db.rollback(); rolledBack = true; } else { committing = true; await db.commit(); } return r; }
    catch (error) { if (begun && !rollbackAttempted) { try { await db.rollback(); rolledBack = true; } catch {} } if (committing || begun && !rolledBack) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "库存责任操作结果待核对，请保留原请求编号，不要改号重做", cause: error }); throw error; }
    finally { await close(db); }
  }
  async function prepare(actor: MibanInventoryActor, supplierId: string) {
    await tx(db => readMibanInventoryAccessInTransaction(db, actor, supplierId), true);
    const db = await (deps.infrastructureFactory ?? (async () => { assertLiveConnectionAllowed(); return getDbConnection(); }))();
    if (!db) throw new Error("D18迁移连接未就绪");
    try { for (const ddl of MIBAN_D18_DDL) await db.execute(ddl, []); } finally { await close(db); }
  }
  async function replay(db: MibanStockExecutor, actorId: number, kind: string, input: any): Promise<D18Result | null> {
    const found = await rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplier_id,input_hash,response_json FROM miban_inventory_requests WHERE storefront=? AND operator_id=? AND request_id=? FOR UPDATE", ["miban-limited", actorId, input.requestId]);
    if (!found.length) return null;
    if (found.length !== 1 || found[0].supplier_id !== input.supplierId || found[0].input_hash !== hash({ kind: `d18_${kind}`, input })) fail("请求编号已用于不同参数，请核对原请求");
    const result = json(found[0].response_json); if (result?.success !== true) throw new Error("D18回执异常"); inventoryVersionSchema.parse(result.version); epoch(result.observedAt); return result;
  }
  async function save(db: MibanStockExecutor, actorId: number, kind: string, input: any, result: D18Result) {
    await db.execute("INSERT INTO miban_inventory_requests (storefront,operator_id,request_id,supplier_id,input_hash,response_json) VALUES (?,?,?,?,?,?)", ["miban-limited", actorId, input.requestId, input.supplierId, hash({ kind: `d18_${kind}`, input }), JSON.stringify(result)]);
  }
  async function workspace(db: MibanStockExecutor, actor: MibanInventoryActor, supplierId: string, platformOnly = false): Promise<D18Workspace> {
    const access = await readMibanInventoryAccessInTransaction(db, actor, supplierId, platformOnly ? { adminOnly: true, allowDenied: true } : {});
    const r = await responsibility(db, supplierId), observedAt = now(); const items: D18Item[] = [];
    for (const p of access.products) for (const sku of p.skus) {
      if (items.length >= 500) throw new Error("D18读取超过500规格");
      const s = await source(db, access, supplierId, p.key, sku.id);
      const [watch] = await rows(db, "SELECT source_hash,state,state_since_ms FROM miban_d18_watch WHERE supplier_id=? AND product_key=? AND sku_id=? FOR UPDATE", [supplierId, p.key, sku.id]);
      const persistenceCurrent = watch?.source_hash === s.sourceHash;
      const since = persistenceCurrent && watch?.state === s.state ? epoch(watch.state_since_ms) : null;
      const events = await rows(db, `${eventSelect} WHERE supplier_id=? AND product_key=? AND sku_id=? AND source_hash=? ORDER BY created_at_ms DESC,event_key LIMIT 1 FOR UPDATE`, [supplierId, p.key, sku.id, s.sourceHash]);
      const attention: D18Item["attention"] = [];
      if (!r.ownerActive || r.reviewHours === null) attention.push("responsibility_unconfigured");
      if (r.reviewHours !== null && (r.lastReviewedAt === null || observedAt - r.lastReviewedAt >= r.reviewHours * 3600000)) attention.push("review_overdue");
      if (s.threshold === null) attention.push("threshold_unconfigured");
      if (s.threshold === null && since !== null && r.reviewHours !== null && observedAt - since >= r.reviewHours * 3600000) attention.push("persistent_unconfigured");
      if (s.state === "sold_out" && since !== null && r.reviewHours !== null && observedAt - since >= r.reviewHours * 3600000) attention.push("persistent_sold_out");
      if (s.state === "unknown") attention.push("inventory_unknown");
      items.push({ seriesKey: s.seriesKey, productKey: p.key, skuId: sku.id, stockQty: s.stockQty, stockVersion: s.stockVersion, ruleVersion: s.ruleVersion, threshold: s.threshold, state: s.state, stateSince: since, persistenceCurrent, event: events[0] ? eventDTO(events[0]) : null, attention });
    }
    const keys = access.products.map(p => p.key);
    const audits = await rows(db, `SELECT CAST(id AS CHAR) AS id,CAST(operator_id AS CHAR) AS operator_id,event_type,note,observed_at_ms FROM miban_inventory_audits WHERE supplier_id=? AND LEFT(event_type,4)='d18_' AND (product_key IS NULL${keys.length ? ` OR product_key IN (${keys.map(() => "?").join(",")})` : ""}) ORDER BY id DESC LIMIT 30`, [supplierId, ...keys]);
    return { actorId: String(access.current.id), supplierId, observedAt, responsibility: r, items, audits: audits.map(a => ({ id: inventoryIdSchema.parse(a.id), actorId: inventoryIdSchema.parse(String(a.operator_id)), eventType: String(a.event_type), note: String(a.note), observedAt: epoch(a.observed_at_ms) })) };
  }
  return {
    async workspace(actor: MibanInventoryActor, raw: unknown) { const input = d18ScopeSchema.parse(raw); return tx(db => workspace(db, actor, input.supplierId)); },
    /** D34 bounded execution only: no DDL and never pretends a human viewed it. */
    async observeForExecutor(actor: MibanInventoryActor, raw: unknown) {
      const input = d18ScopeSchema.parse(raw);
      return tx(async db => {
        if ((await readCurrentMibanActor(db, actor)).role !== "super_admin") deny();
        const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId, { adminOnly: true, allowDenied: true });
        const at = now();
        await reconcile(db, access, { ...input, requestId: `d18-observe:${input.supplierId}:${at}` }, at);
        return { observedAt: at };
      });
    },
    async refresh(actor: MibanInventoryActor, raw: unknown): Promise<D18Result> {
      const input = d18RefreshSchema.parse(raw); await prepare(actor, input.supplierId);
      return tx(async db => { const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId); const old = await replay(db, access.current.id, "refresh", input); if (old) return old;
        const at = now(); await reconcile(db, access, input, at);
        await db.execute("UPDATE miban_d18_responsibility SET last_reviewed_at_ms=? WHERE supplier_id=?", [at, input.supplierId]);
        const r = await responsibility(db, input.supplierId), result: D18Result = { success: true, version: r.version, observedAt: at };
        await audit(db, access.current.id, input, "d18_view", null, result, at); await save(db, access.current.id, "refresh", input, result); return result; });
    },
    async saveResponsibility(actor: MibanInventoryActor, raw: unknown): Promise<D18Result> {
      const input = d18ResponsibilitySchema.parse(raw); await prepare(actor, input.supplierId);
      return tx(async db => { const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId); const before = await responsibility(db, input.supplierId);
        if (input.ownerId !== null && !await activeMember(db, input.supplierId, input.ownerId)) deny();
        const old = await replay(db, access.current.id, "responsibility", input); if (old) return old;
        if (before.version !== input.expectedVersion) fail("负责人配置已变化，请刷新核对"); const at = now(), version = increment(before.version);
        await db.execute("INSERT INTO miban_d18_responsibility (supplier_id,owner_id,review_hours,version,last_reviewed_at_ms,updated_at_ms) VALUES (?,?,?,?,NULL,?) ON DUPLICATE KEY UPDATE owner_id=VALUES(owner_id),review_hours=VALUES(review_hours),version=VALUES(version),updated_at_ms=VALUES(updated_at_ms)", [input.supplierId, input.ownerId, input.reviewHours, version, at]);
        const result: D18Result = { success: true, version, observedAt: at }; await audit(db, access.current.id, input, "d18_responsibility", before, { ...result, ownerId: input.ownerId, reviewHours: input.reviewHours }, at); await save(db, access.current.id, "responsibility", input, result); return result; });
    },
    async act(actor: MibanInventoryActor, raw: unknown): Promise<D18Result> {
      const input = d18ActionSchema.parse(raw); await prepare(actor, input.supplierId);
      return tx(async db => { const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId); const s = await source(db, access, input.supplierId, input.productKey, input.skuId);
        const found = await rows(db, `${eventSelect} WHERE event_key=? AND supplier_id=? AND product_key=? AND sku_id=? FOR UPDATE`, [input.eventKey, input.supplierId, input.productKey, input.skuId]);
        const e = found[0]; if (found.length !== 1 || e.source_hash !== s.sourceHash) fail("库存、阈值或归属已变化，先核对当前事件");
        const old = await replay(db, access.current.id, "action", input); if (old) return old;
        const before = eventDTO(e); if (before.version !== input.expectedVersion || input.action !== "view" && before.status !== "open") fail("事件版本或状态已变化，请刷新核对");
        if (input.action === "claim" && access.current.role === "super_admin" && !await activeMember(db, input.supplierId, String(access.current.id))) deny();
        if (input.action === "claim" && before.assigneeId !== null && before.assigneeId !== String(access.current.id) && await activeMember(db, input.supplierId, before.assigneeId)) fail("此事件已有活动商家负责人，请由原负责人处置");
        if (input.action === "record" && before.assigneeId !== String(access.current.id) && access.current.role !== "super_admin") deny();
        const at = now(), version = increment(before.version);
        await db.execute("UPDATE miban_d18_events SET version=?,assignee_id=?,last_viewed_at_ms=?,last_handled_at_ms=?,updated_at_ms=? WHERE event_key=?", [version, input.action === "claim" ? String(access.current.id) : before.assigneeId, input.action === "view" ? at : before.lastViewedAt, input.action === "record" ? at : before.lastHandledAt, at, input.eventKey]);
        const result: D18Result = { success: true, version, eventKey: input.eventKey, observedAt: at }; await audit(db, access.current.id, input, `d18_${input.action}`, before, result, at); await save(db, access.current.id, "action", input, result); return result; });
    },
    async platform(actor: MibanInventoryActor, raw: unknown) {
      const input = d18PlatformSchema.parse(raw); return tx(async db => { if ((await readCurrentMibanActor(db, actor)).role !== "super_admin") deny();
        const candidates = await rows(db, `SELECT CAST(id AS CHAR) AS id FROM miban_suppliers WHERE active=1${input.afterSupplierId ? " AND id>?" : ""} ORDER BY id LIMIT ${input.limit + 1}`, input.afterSupplierId ? [input.afterSupplierId] : []);
        const selected = candidates.slice(0, input.limit), items: D18Workspace[] = [];
        for (const c of selected) items.push(await workspace(db, actor, inventoryIdSchema.parse(c.id), true));
        return { actorId: String(actor.id), items, nextAfterSupplierId: candidates.length > input.limit ? selected[selected.length - 1].id : null, interpretation: "since_first_reliable_observation_not_historical_duration" as const }; });
    },
    /** D34 calls this finite read, and owns lease/delivery/dedup/ack. No timer or external sending here.
     * Current sources and audience are revalidated; cached events never grant access. */
    async notificationCandidates(actor: MibanInventoryActor, raw: unknown): Promise<D18NotificationCandidate[]> {
      const input = d18ScopeSchema.parse(raw); return tx(async db => { if ((await readCurrentMibanActor(db, actor)).role !== "super_admin") deny(); const data = await workspace(db, actor, input.supplierId, true);
        return data.items.filter(i => i.persistenceCurrent && i.event && i.event.status !== "superseded").map(i => ({ eventKey: `d18:${i.event!.eventKey}`, supplierId: input.supplierId, recipientId: data.responsibility.ownerActive ? data.responsibility.ownerId : null, audience: data.responsibility.ownerActive ? "supplier" as const : "platform" as const, title: i.event!.kind === "recovered" ? "库存已恢复，请核对" : i.state === "sold_out" ? "库存售罄待处置" : "低库存待处置", target: "inventory" as const, productKey: i.productKey, skuId: i.skuId, sourceVersion: i.stockVersion, createdAt: i.event!.createdAt })); });
    },
  };
}
export const mibanD18Service = createMibanD18Service();
