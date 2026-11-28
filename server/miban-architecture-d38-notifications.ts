import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { assertMibanProductActorPermission } from "./miban-supplier-product-permissions";
import { assertMibanD09RawRequestScope } from "./miban-architecture-d09-boundary";
import { mibanD09ChannelSelectionSchema, resolveMibanD09Channel, mibanD09ChannelProductKeys } from "../shared/miban-architecture-d09-channels";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import {
  readMibanD38TargetInTransaction, runMibanD38Transaction,
  type MibanD38D34Writer, type MibanD38Executor, type MibanD38ConnectionFactory, type MibanD38Actor,
} from "./miban-architecture-d38-discovery";
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const json = (value: any) => typeof value === "string" ? JSON.parse(value) : value;
const epoch = (value: unknown) => { const n = Number(value); if (value == null || !Number.isSafeInteger(n) || n < 0) throw new Error("站内消息业务时间无效"); return n; };
export const MIBAN_D38_EVENT_DIGEST_VERSION = "d38-event-tuple-v1";
const eventId = z.string().regex(/^[1-9]\d{0,19}$/).refine(value => BigInt(value) <= BigInt("18446744073709551615"));
const eventBodySchema = z.object({
  eventKey: z.string().regex(/^d38:[1-9]\d{0,9}:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/),
  storefront: z.literal("miban-limited"), supplierId: eventId,
  actorId: z.string().regex(/^[1-9]\d{0,9}$/).refine(value => BigInt(value) <= BigInt("2147483647")),
  productKey: z.string().min(1), recipientIds: z.array(eventId).max(500),
  title: z.string().min(1), href: z.string().min(1),
  createdAtMs: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  subscriptionGuard: z.object({ table: z.literal("miban_d38_subscriptions"), storefront: z.literal("miban-limited"), supplierId: eventId }).strict(),
}).strict();
const eventEvidenceSchema = eventBodySchema.extend({ digestVersion: z.literal(MIBAN_D38_EVENT_DIGEST_VERSION) }).strict().superRefine((event, ctx) => {
  if (event.eventKey.split(":")[1] !== event.actorId || event.href !== `/p/proj_hzxm2t/limited/${event.productKey}` ||
      event.subscriptionGuard.storefront !== event.storefront || event.subscriptionGuard.supplierId !== event.supplierId ||
      new Set(event.recipientIds).size !== event.recipientIds.length || !supplierProductPermissionIdentities().some(p => p.productKey === event.productKey)) {
    ctx.addIssue({ code: "custom", message: "上新通知完整来源字段不一致" });
  }
});
function readEventEvidence(raw: unknown) {
  const value = json(raw);
  // Legacy raw-JSON.stringify digests have no reliable native-JSON key order. Never
  // bless/re-hash old rows automatically, even if their current bytes happen to match.
  if (!value || value.digestVersion !== MIBAN_D38_EVENT_DIGEST_VERSION) throw new Error("上新通知摘要版本不兼容；旧事件须人工核对，不自动迁移或重发");
  return eventEvidenceSchema.parse(value);
}
/** Complete, schema-checked v1 tuple. Object keys (including nested guard keys) are
 * not serialized; recipient array order and every field's exact type/value ARE. */
export function mibanD38EventDigest(raw: unknown): string {
  const e = readEventEvidence(raw);
  return hash([e.digestVersion, e.eventKey, e.storefront, e.supplierId, e.actorId,
    e.productKey, e.recipientIds, e.title, e.href, e.createdAtMs,
    [e.subscriptionGuard.table, e.subscriptionGuard.storefront, e.subscriptionGuard.supplierId]]);
}
async function rows(db: MibanD38Executor, sql: string, values: any[] = []): Promise<any[]> {
  const [result] = await db.execute(sql, values); if (!Array.isArray(result)) throw new Error("上新消息读取异常"); return result;
}
export const mibanD38MessagesSchema = mibanD09ChannelSelectionSchema;
export const mibanD38MarkReadSchema = mibanD09ChannelSelectionSchema.extend({ notificationId: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
/** Existing application outbox only. D34's explicit nullable-order migration is required;
 * no fake orderId, new delivery queue, external sender or read-side infrastructure. */
export const queueMibanD38InD34Transaction: MibanD38D34Writer = async (db, event) => {
  const evidence = { ...eventBodySchema.parse(event), digestVersion: MIBAN_D38_EVENT_DIGEST_VERSION };
  const inputHash = mibanD38EventDigest(evidence);
  const [old] = await rows(db, "SELECT input_hash FROM miban_operation_outbox WHERE event_key=? FOR UPDATE", [event.eventKey]);
  if (old) { if (old.input_hash !== inputHash) throw new TRPCError({ code: "CONFLICT", message: "上新通知事件摘要冲突" }); return; }
  await db.execute("INSERT INTO miban_operation_outbox (event_key,order_id,event_type,actor_id,input_hash,payload_json,status,attempts,last_error,next_attempt_at,created_at,delivered_at) VALUES (?,NULL,'d38_new_product',?,?,?,'pending',0,NULL,?,?,NULL)", [event.eventKey, event.actorId, inputHash, JSON.stringify(evidence), event.createdAtMs, event.createdAtMs]);
};
/** Called only within D34's application-owned finite cycle, using its lease-guarded
 * connection factory. Full persistent inbox insertion and event completion are atomic.
 * SQL failures fail the D34 run; no success flag, automatic funding or external delivery. */
export async function deliverMibanD38WithD34(factory: MibanD38ConnectionFactory, now: () => number, limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error("上新通知批次上限1—100");
  const candidates = await runMibanD38Transaction(factory, db => rows(db, `SELECT event_key FROM miban_operation_outbox WHERE event_type='d38_new_product' AND (status='pending' OR (status='failed' AND attempts<10)) AND next_attempt_at<=? ORDER BY next_attempt_at,event_key LIMIT ${limit}`, [now()]), true);
  const result = { delivered: 0, skipped: 0, failed: 0 };
  for (const candidate of candidates) {
    const outcome = await runMibanD38Transaction(factory, async db => {
      const [snapshot] = await rows(db, "SELECT payload_json FROM miban_operation_outbox WHERE event_key=? AND event_type='d38_new_product'", [candidate.event_key]);
      if (!snapshot) return "skipped" as const;
      const event = readEventEvidence(snapshot.payload_json);
      if (event.eventKey !== candidate.event_key) throw new Error("上新通知事件归属不一致");
      // Existing users/current-role helper uses INT identities. Refuse corruption rather
      // than round a persisted opaque ID into a different current publisher.
      if (!/^[1-9]\d{0,9}$/.test(event.actorId) || BigInt(event.actorId) > BigInt("2147483647")) throw new Error("上新发布者身份无效");
      if (!Array.isArray(event.recipientIds) || event.recipientIds.length > 500) throw new Error("上新通知收件范围异常");
      for (const id of event.recipientIds) if (!/^[1-9]\d{0,19}$/.test(id)) throw new Error("上新通知本人ID无效");
      // Same user -> basics -> series -> supplier/member -> subscription lock order
      // as self unsubscribe. Lock ALL candidate users before source/supplier locks.
      const existingUsers = new Set<string>();
      for (const id of Array.from(new Set([event.actorId, ...event.recipientIds])).sort((a,b) => BigInt(a) < BigInt(b) ? -1 : 1)) {
        const [user] = await rows(db, "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [id]);
        if (user && String(user.id) === id) existingUsers.add(id);
      }
      const publisher = await readCurrentMibanActor(db, { id: Number(event.actorId) });
      const t = await readMibanD38TargetInTransaction(db, { channelId: event.storefront, productKey: event.productKey });
      // Sender's current member/assignment/capability remains mandatory after enqueue too.
      await assertMibanProductActorPermission(db, publisher, event.productKey, "listing", true);
      const recipients: string[] = [];
      for (const id of Array.from(new Set(event.recipientIds)).sort((a,b) => BigInt(a) < BigInt(b) ? -1 : 1)) {
        const [subscription] = await rows(db, "SELECT subscribed,updated_at_ms FROM miban_d38_subscriptions WHERE storefront=? AND user_id=? AND supplier_id=? FOR UPDATE", [event.storefront, id, event.supplierId]);
        // Unsubscribe AFTER queueing but BEFORE delivery takes effect; no default enrolment.
        if (existingUsers.has(id) && String(subscription?.subscribed) === "1") recipients.push(id);
      }
      const [locked] = await rows(db, "SELECT * FROM miban_operation_outbox WHERE event_key=? AND event_type='d38_new_product' FOR UPDATE", [candidate.event_key]);
      if (!locked || !["pending", "failed"].includes(locked.status) || Number(locked.attempts) >= 10 || Number(locked.next_attempt_at) > now()) return "skipped" as const;
      const inputHash = mibanD38EventDigest(event);
      if (locked.event_key !== event.eventKey || String(locked.actor_id) !== event.actorId || locked.input_hash !== inputHash || mibanD38EventDigest(locked.payload_json) !== inputHash) throw new Error("上新通知来源摘要不一致");
      if (t.supplierId !== event.supplierId || t.channel.storefront !== event.storefront || !t.product || t.product.status !== "on_sale") {
        await db.execute("UPDATE miban_operation_outbox SET status='superseded',last_error=NULL WHERE event_key=?", [candidate.event_key]); return "skipped" as const;
      }
      for (const recipient of recipients) {
        await db.execute("INSERT INTO miban_operation_inbox (notification_id,event_key,order_id,recipient_id,audience,supplier_id,created_at,read_at) VALUES (?,?,NULL,?,'buyer',?,?,NULL)", [hash([candidate.event_key, recipient, "buyer"]), candidate.event_key, recipient, event.supplierId, now()]);
      }
      await db.execute("UPDATE miban_operation_outbox SET status='delivered',attempts=attempts+1,last_error=NULL,delivered_at=? WHERE event_key=?", [now(), candidate.event_key]);
      return recipients.length ? "delivered" as const : "skipped" as const;
    });
    result[outcome]++;
  }
  return result;
}
export function createMibanD38MessagesService(factory: MibanD38ConnectionFactory, now = Date.now) {
  return {
    async messages(actor: MibanD38Actor, raw: unknown) {
      assertMibanD09RawRequestScope(raw); const input = mibanD38MessagesSchema.parse(raw); const channel = resolveMibanD09Channel(input);
      return runMibanD38Transaction(factory, async db => {
        await readCurrentMibanActor(db, actor);
        const allowed = mibanD09ChannelProductKeys(channel);
        const found = await rows(db, "SELECT n.notification_id,n.created_at,n.read_at,e.payload_json FROM miban_operation_inbox n JOIN miban_operation_outbox e ON e.event_key=n.event_key WHERE n.recipient_id=? AND n.audience='buyer' AND e.event_type='d38_new_product' AND e.status='delivered' ORDER BY n.created_at DESC,n.notification_id LIMIT 100", [String(actor.id)]);
        return found.flatMap(n => {
          const event = readEventEvidence(n.payload_json);
          if (event.storefront !== channel.storefront || (allowed && !allowed.includes(event.productKey))) return [];
          if (!supplierProductPermissionIdentities().some(p => p.productKey === event.productKey)) throw new Error("上新通知商品身份异常");
          return [{ id: String(n.notification_id), title: String(event.title), href: `/p/proj_hzxm2t/limited/${String(event.productKey)}`, createdAtMs: epoch(n.created_at), readAtMs: n.read_at == null ? null : epoch(n.read_at), delivery: "inbox_stored" as const, externalDelivery: "not_enabled" as const }];
        });
      }, true);
    },
    async markRead(actor: MibanD38Actor, raw: unknown) {
      assertMibanD09RawRequestScope(raw); const input = mibanD38MarkReadSchema.parse(raw); const channel = resolveMibanD09Channel({ channelId: input.channelId, storefront: input.storefront, operatingSpaceId: input.operatingSpaceId });
      return runMibanD38Transaction(factory, async db => {
        await readCurrentMibanActor(db, actor);
        const [n] = await rows(db, "SELECT n.read_at,e.payload_json FROM miban_operation_inbox n JOIN miban_operation_outbox e ON e.event_key=n.event_key WHERE n.notification_id=? AND n.recipient_id=? AND n.audience='buyer' AND e.event_type='d38_new_product' AND e.status='delivered' FOR UPDATE", [input.notificationId, String(actor.id)]);
        if (!n || readEventEvidence(n.payload_json).storefront !== channel.storefront) throw new TRPCError({ code: "FORBIDDEN", message: "无此本人上新通知" });
        const allowed = mibanD09ChannelProductKeys(channel);
        if (allowed && !allowed.includes(readEventEvidence(n.payload_json).productKey)) throw new TRPCError({ code: "FORBIDDEN", message: "消息商品不属于所选展示频道" });
        const readAtMs = n.read_at == null ? epoch(now()) : epoch(n.read_at);
        await db.execute("UPDATE miban_operation_inbox SET read_at=? WHERE notification_id=? AND recipient_id=?", [readAtMs, input.notificationId, String(actor.id)]);
        return { notificationId: input.notificationId, readAtMs };
      });
    },
  };
}
