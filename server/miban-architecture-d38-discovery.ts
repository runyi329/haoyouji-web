import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getDbTransactionConnection } from "./db";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { getMibanD09ChannelCatalog } from "./miban-architecture-d09-router";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { assertMibanD09RawRequestScope } from "./miban-architecture-d09-boundary";
import { resolveMibanD09Channel } from "../shared/miban-architecture-d09-channels";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { assertMibanProductActorPermission } from "./miban-supplier-product-permissions";
import { MIBAN_D38_DDL } from "./miban-architecture-d38-schema";
import {
  mibanD38SearchSchema, searchMibanD38Catalog, MIBAN_D38_SORTS,
  mibanD38SubscriptionTargetSchema, mibanD38SubscriptionSchema,
  type MibanD38SearchResult, type MibanD38SubscriptionState,
} from "../shared/miban-architecture-d38-discovery";

export interface MibanD38Executor { execute(sql: string, values?: any[]): Promise<any> }
export interface MibanD38Connection extends MibanD38Executor {
  beginTransaction(): Promise<any>; rollback(): Promise<any>; commit(): Promise<any>;
  release?: () => any; end?: () => Promise<any>;
}
export type MibanD38Actor = { id: number; role?: string };
export type MibanD38ConnectionFactory = () => Promise<MibanD38Connection | null>;
/** Adapter must be D34's persistent station-message writer, not an external sender.
 * All enqueue writes use this SAME executor; adapter failure rolls back the command.
 * D34 must recheck recipient's subscribed flag at delivery and drop after unsubscribe. */
export type MibanD38D34Writer = (db: MibanD38Executor, event: {
  eventKey: string; storefront: string; supplierId: string; actorId: string;
  productKey: string; recipientIds: string[]; title: string; href: string; createdAtMs: number;
  subscriptionGuard: { table: "miban_d38_subscriptions"; storefront: string; supplierId: string };
}) => Promise<void>;
export const mibanD38PublishSchema = mibanD38SubscriptionTargetSchema.extend({
  requestId: z.string().uuid().transform(value => value.toLowerCase()),
}).strict();
export const mibanD38OwnCancelSchema = mibanD38SearchSchema.pick({ channelId: true, storefront: true, operatingSpaceId: true }).extend({
  supplierId: z.string().regex(/^[1-9]\d{0,19}$/),
  requestId: z.string().uuid().transform(value => value.toLowerCase()),
}).strict();
function unavailable(message = "选品订阅服务尚未就绪，请完成批准的迁移或稍后重试"): never { throw new TRPCError({ code: "PRECONDITION_FAILED", message }); }
function deny(): never { throw new TRPCError({ code: "FORBIDDEN", message: "当前商品商家归属或本人权限不可用" }); }
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const parseJson = <T>(value: any): T => typeof value === "string" ? JSON.parse(value) : value;
async function rows(db: MibanD38Executor, sql: string, values: any[] = []): Promise<any[]> {
  const [result] = await db.execute(sql, values);
  if (!Array.isArray(result)) throw new Error("选品订阅读取结果异常");
  return result;
}
export const mibanD38DefaultConnection: MibanD38ConnectionFactory = async () => {
  if (process.env.NETWORK_FAIL_CLOSED || process.env.PREVIEW_READONLY === "true" || process.env.FAST_PREVIEW === "true" || process.env.DEV_BYPASS_AUTH === "true") unavailable("预览或隔离环境禁止真实数据库连接");
  return getDbTransactionConnection();
};
async function close(db: MibanD38Connection) { if (db.release) await db.release(); else await db.end?.(); }
export async function runMibanD38Transaction<T>(factory: MibanD38ConnectionFactory, work: (db: MibanD38Executor) => Promise<T>, readonly = false): Promise<T> {
  const db = await factory(); if (!db) unavailable();
  let started = false, commitAttempted = false, rollbackAttempted = false;
  try {
    await db.beginTransaction(); started = true;
    const result = await work(db);
    if (readonly) { rollbackAttempted = true; await db.rollback(); }
    else { commitAttempted = true; await db.commit(); }
    return result;
  } catch (cause) {
    if (started && !rollbackAttempted) {
      rollbackAttempted = true;
      try { await db.rollback(); }
      catch (rollbackCause) { throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "订阅事务回滚未确认，请只读核对原请求，勿换号重试", cause: new AggregateError([cause, rollbackCause]) }); }
    }
    if (commitAttempted) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "订阅提交结果未确认，请使用原请求编号查询，勿换号重试", cause });
    if ((cause as any)?.code === "ER_NO_SUCH_TABLE") unavailable();
    throw cause;
  } finally { await close(db); }
}
const transaction = runMibanD38Transaction;
function scope(raw: unknown): void { assertMibanD09RawRequestScope(raw); }
export async function readMibanD38TargetInTransaction(db: MibanD38Executor, raw: z.output<typeof mibanD38SubscriptionTargetSchema>, allowInactive = false) {
  const channel = resolveMibanD09Channel({ channelId: raw.channelId, storefront: raw.storefront, operatingSpaceId: raw.operatingSpaceId });
  await getResolvedMibanLimitedProducts(db, true);
  const catalog = await getMibanD09ChannelCatalog({ channelId: channel.id }, db);
  const product = catalog.products.find(p => p.key === raw.productKey);
  const identity = supplierProductPermissionIdentities().find(p => p.productKey === raw.productKey);
  if (!product || !identity) deny();
  const assignments = (await rows(db, "SELECT series_key,supplier_id FROM miban_supplier_series ORDER BY series_key FOR UPDATE")).filter(s => s.series_key === identity.seriesKey);
  if (assignments.length !== 1 || assignments[0].supplier_id == null) unavailable("该商品商家待核对，暂不能订阅；不会按品牌名称猜测商家");
  const supplierId = String(assignments[0].supplier_id);
  if (!/^[1-9]\d{0,19}$/.test(supplierId)) deny();
  const supplier = (await rows(db, "SELECT id,name,active FROM miban_suppliers ORDER BY id FOR UPDATE")).find(s => String(s.id) === supplierId);
  if (!supplier || String(supplier.id) !== supplierId || (!allowInactive && Number(supplier.active) !== 1)) deny();
  return { channel, product, supplierId, supplierName: String(supplier.name) };
}
const target = readMibanD38TargetInTransaction;
function state(row: any, t: Awaited<ReturnType<typeof target>>): MibanD38SubscriptionState {
  if (row && !["0", "1"].includes(String(row.subscribed))) throw new Error("订阅状态异常");
  const updatedAtMs = row ? Number(row.updated_at_ms) : null;
  if (updatedAtMs !== null && (!Number.isSafeInteger(updatedAtMs) || updatedAtMs < 0)) throw new Error("订阅时间异常");
  return { storefront: t.channel.storefront, supplierId: t.supplierId, supplierName: t.supplierName,
    subscribed: String(row?.subscribed) === "1", updatedAtMs };
}
export async function searchMibanD38Products(raw: unknown, executor?: MibanD38Executor): Promise<MibanD38SearchResult> {
  scope(raw); const input = mibanD38SearchSchema.parse(raw);
  if (!executor && (process.env.NETWORK_FAIL_CLOSED || process.env.PREVIEW_READONLY === "true" || process.env.FAST_PREVIEW === "true" || process.env.DEV_BYPASS_AUTH === "true")) unavailable("预览或隔离环境禁止真实数据库连接");
  const catalog = await getMibanD09ChannelCatalog({ channelId: input.channelId }, executor);
  const products = searchMibanD38Catalog(catalog.products, input);
  return { products, total: products.length, result: products.length ? "results" : "empty",
    revision: catalog.revision, channelId: catalog.channel.id, sort: input.sort,
    sortExplanation: `${MIBAN_D38_SORTS[input.sort]}；仅检索公开目录，不依据个人浏览或订单排序。`, personalized: false };
}
export function createMibanD38DiscoveryService(dependencies: {
  connection?: MibanD38ConnectionFactory; now?: () => number; enqueueD34InTransaction?: MibanD38D34Writer;
} = {}) {
  const factory = dependencies.connection ?? mibanD38DefaultConnection;
  const now = () => { const value = (dependencies.now ?? Date.now)(); if (!Number.isSafeInteger(value) || value < 0) throw new Error("业务时间无效"); return value; };
  async function prepare(actor: MibanD38Actor, input: z.output<typeof mibanD38SubscriptionTargetSchema>, publishing = false, allowInactive = false) {
    // Full read-only authorization rollback AND release must succeed before opening DDL connection.
    await transaction(factory, async db => {
      const current = await readCurrentMibanActor(db, actor);
      await target(db, input, allowInactive);
      if (publishing) await assertMibanProductActorPermission(db, current, input.productKey, "listing", true);
    }, true);
    const db = await factory(); if (!db) unavailable();
    try { for (const ddl of MIBAN_D38_DDL) await db.execute(ddl); } finally { await close(db); }
  }
  async function replay<T>(db: MibanD38Executor, actor: MibanD38Actor, storefront: string, requestId: string, kind: string, inputHash: string): Promise<T | undefined> {
    const [request] = await rows(db, "SELECT kind,input_hash,response_json FROM miban_d38_requests WHERE storefront=? AND operator_id=? AND request_id=? FOR UPDATE", [storefront, String(actor.id), requestId]);
    if (!request) return undefined;
    if (request.kind !== kind || request.input_hash !== inputHash) throw new TRPCError({ code: "CONFLICT", message: "原请求编号已用于不同输入，请先核对原结果" });
    return parseJson<T>(request.response_json);
  }
  async function receipt(db: MibanD38Executor, actor: MibanD38Actor, input: { requestId: string }, storefront: string, kind: string, inputHash: string, result: unknown) {
    await db.execute("INSERT INTO miban_d38_requests (storefront,operator_id,request_id,kind,input_hash,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?)", [storefront, String(actor.id), input.requestId, kind, inputHash, JSON.stringify(result), now()]);
  }
  return {
    search: searchMibanD38Products,
    async ownSubscriptions(actor: MibanD38Actor, raw: unknown) {
      scope(raw); const input = mibanD38SearchSchema.pick({ channelId: true, storefront: true, operatingSpaceId: true }).parse(raw);
      const channel = resolveMibanD09Channel(input);
      return transaction(factory, async db => {
        await readCurrentMibanActor(db, actor);
        // Existing personal source row remains the scope even if brand reassigned or seller deleted.
        const saved = await rows(db, "SELECT x.supplier_id,x.subscribed,x.updated_at_ms,s.name FROM miban_d38_subscriptions x LEFT JOIN miban_suppliers s ON s.id=x.supplier_id WHERE x.storefront=? AND x.user_id=? AND x.subscribed='1' ORDER BY x.updated_at_ms DESC,x.supplier_id LIMIT 501", [channel.storefront, String(actor.id)]);
        if (saved.length > 500) unavailable("本人订阅超过安全读取上限，请联系平台核对退订，不显示残缺列表");
        return saved.map(s => ({ storefront: channel.storefront, supplierId: String(s.supplier_id), supplierName: s.name == null ? "原商家资料待核对" : String(s.name), subscribed: true, updatedAtMs: Number(s.updated_at_ms) }));
      }, true);
    },
    async cancelOwnResult(actor: MibanD38Actor, raw: unknown) {
      scope(raw); const input = mibanD38OwnCancelSchema.parse(raw);
      const channel = resolveMibanD09Channel({ channelId: input.channelId });
      return transaction(factory, async db => {
        await readCurrentMibanActor(db, actor);
        const [saved] = await rows(db, "SELECT subscribed,updated_at_ms FROM miban_d38_subscriptions WHERE storefront=? AND user_id=? AND supplier_id=? FOR UPDATE", [channel.storefront, String(actor.id), input.supplierId]);
        if (!saved) deny();
        const result = await replay(db, actor, channel.storefront, input.requestId, "own_cancel", hash({ ...input, requestId: undefined }));
        return { status: result ? "recorded" : "not_found", result: result ?? null };
      }, true);
    },
    async cancelOwnSubscription(actor: MibanD38Actor, raw: unknown) {
      scope(raw); const input = mibanD38OwnCancelSchema.parse(raw);
      const channel = resolveMibanD09Channel({ channelId: input.channelId });
      return transaction(factory, async db => {
        await readCurrentMibanActor(db, actor);
        const [saved] = await rows(db, "SELECT subscribed,updated_at_ms FROM miban_d38_subscriptions WHERE storefront=? AND user_id=? AND supplier_id=? FOR UPDATE", [channel.storefront, String(actor.id), input.supplierId]);
        if (!saved) deny(); // Client supplierId only selects this person's EXISTING source, never enrols.
        const inputHash = hash({ ...input, requestId: undefined });
        const previous = await replay<{ supplierId: string; subscribed: false; updatedAtMs: number }>(db, actor, channel.storefront, input.requestId, "own_cancel", inputHash);
        if (previous) return previous;
        const result = { supplierId: input.supplierId, subscribed: false as const, updatedAtMs: now() };
        await db.execute("UPDATE miban_d38_subscriptions SET subscribed='0',updated_at_ms=? WHERE storefront=? AND user_id=? AND supplier_id=?", [result.updatedAtMs, channel.storefront, String(actor.id), input.supplierId]);
        await receipt(db, actor, input, channel.storefront, "own_cancel", inputHash, result);
        return result;
      });
    },
    async subscription(actor: MibanD38Actor, raw: unknown): Promise<MibanD38SubscriptionState> {
      scope(raw); const input = mibanD38SubscriptionTargetSchema.parse(raw);
      return transaction(factory, async db => {
        await readCurrentMibanActor(db, actor); const t = await target(db, input, true);
        const [saved] = await rows(db, "SELECT subscribed,updated_at_ms FROM miban_d38_subscriptions WHERE storefront=? AND user_id=? AND supplier_id=? FOR SHARE", [t.channel.storefront, String(actor.id), t.supplierId]);
        return state(saved, t);
      }, true);
    },
    async setSubscription(actor: MibanD38Actor, raw: unknown): Promise<MibanD38SubscriptionState> {
      scope(raw); const input = mibanD38SubscriptionSchema.parse(raw); await prepare(actor, input, false, !input.subscribed);
      return transaction(factory, async db => {
        await readCurrentMibanActor(db, actor); const t = await target(db, input, !input.subscribed);
        const [saved] = await rows(db, "SELECT subscribed,updated_at_ms FROM miban_d38_subscriptions WHERE storefront=? AND user_id=? AND supplier_id=? FOR UPDATE", [t.channel.storefront, String(actor.id), t.supplierId]);
        const inputHash = hash({ ...input, requestId: undefined, resolvedSupplierId: t.supplierId });
        // Current identity, source ownership, supplier activity, and row lock precede replay.
        const previous = await replay<MibanD38SubscriptionState>(db, actor, t.channel.storefront, input.requestId, "subscription", inputHash);
        if (previous) return previous;
        const updatedAtMs = now();
        await db.execute("INSERT INTO miban_d38_subscriptions (storefront,user_id,supplier_id,subscribed,created_at_ms,updated_at_ms) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE subscribed=VALUES(subscribed),updated_at_ms=VALUES(updated_at_ms)", [t.channel.storefront, String(actor.id), t.supplierId, input.subscribed ? "1" : "0", updatedAtMs, updatedAtMs]);
        const result = state({ ...saved, subscribed: input.subscribed ? "1" : "0", updated_at_ms: updatedAtMs }, t);
        await receipt(db, actor, input, t.channel.storefront, "subscription", inputHash, result);
        return result;
      });
    },
    async requestResult(actor: MibanD38Actor, raw: unknown): Promise<{ status: "recorded" | "not_found"; result: unknown }> {
      scope(raw); const input = mibanD38SubscriptionSchema.parse(raw);
      return transaction(factory, async db => {
        await readCurrentMibanActor(db, actor); const t = await target(db, input, !input.subscribed);
        const result = await replay<MibanD38SubscriptionState>(db, actor, t.channel.storefront, input.requestId, "subscription", hash({ ...input, requestId: undefined, resolvedSupplierId: t.supplierId }));
        return { status: result ? "recorded" : "not_found", result: result ?? null };
      }, true);
    },
    async publishResult(actor: MibanD38Actor, raw: unknown) {
      scope(raw); const input = mibanD38PublishSchema.parse(raw);
      return transaction(factory, async db => {
        const current = await readCurrentMibanActor(db, actor); const t = await target(db, input);
        await assertMibanProductActorPermission(db, current, input.productKey, "listing", true);
        const result = await replay<{ queued: true; eventKey: string; recipients: number }>(db, actor, t.channel.storefront, input.requestId, "publish", hash({ ...input, requestId: undefined, resolvedSupplierId: t.supplierId }));
        return { status: result ? "recorded" : "not_found", result: result ?? null };
      }, true);
    },
    async publishNewProduct(actor: MibanD38Actor, raw: unknown): Promise<{ queued: true; eventKey: string; recipients: number }> {
      scope(raw); const input = mibanD38PublishSchema.parse(raw);
      if (!dependencies.enqueueD34InTransaction) unavailable("D34站内通知尚未接线，未发送上新消息");
      await prepare(actor, input, true);
      return transaction(factory, async db => {
        const current = await readCurrentMibanActor(db, actor); const t = await target(db, input);
        await assertMibanProductActorPermission(db, current, input.productKey, "listing", true);
        const inputHash = hash({ ...input, requestId: undefined, resolvedSupplierId: t.supplierId });
        const previous = await replay<{ queued: true; eventKey: string; recipients: number }>(db, actor, t.channel.storefront, input.requestId, "publish", inputHash);
        if (previous) return previous;
        if (t.product.status !== "on_sale") unavailable("商品尚未正式上新，不能发送在售通知");
        const available = await rows(db, "SELECT sku_id,is_active,stock_qty FROM miban_limited_sku_state WHERE product_key=? ORDER BY sku_id FOR SHARE", [input.productKey]);
        if (!available.some(s => Number(s.is_active) === 1 && Number.isSafeInteger(Number(s.stock_qty)) && Number(s.stock_qty) !== 0 && Number(s.stock_qty) >= -1 && t.product.skus.some(sku => sku.id === s.sku_id && sku.active))) unavailable("商品尚无可卖规格，未发送上新消息");
        // Locks serialize unsubscribe before handoff. Delivery must recheck subscription too.
        const subscribers = await rows(db, "SELECT user_id FROM miban_d38_subscriptions WHERE storefront=? AND supplier_id=? AND subscribed='1' ORDER BY user_id LIMIT 501 FOR UPDATE", [t.channel.storefront, t.supplierId]);
        if (subscribers.length > 500) unavailable("订阅通知超过本轮安全上限，需由D34启用有界分批后再发送");
        const eventKey = `d38:${actor.id}:${input.requestId}`;
        const result = { queued: true as const, eventKey, recipients: subscribers.length };
        await dependencies.enqueueD34InTransaction!(db, { eventKey, storefront: t.channel.storefront,
          supplierId: t.supplierId, actorId: String(actor.id), productKey: input.productKey,
          recipientIds: subscribers.map(s => String(s.user_id)), title: `${t.supplierName}上新：${t.product.card.title}`,
          href: `/p/proj_hzxm2t/limited/${input.productKey}`, createdAtMs: now(),
          subscriptionGuard: { table: "miban_d38_subscriptions", storefront: t.channel.storefront, supplierId: t.supplierId } });
        await receipt(db, actor, input, t.channel.storefront, "publish", inputHash, result);
        return result; // queued != delivered != read; never promises external arrival.
      });
    },
  };
}
