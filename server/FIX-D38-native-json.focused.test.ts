import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
// Isolate only the forbidden external connection boundary; identity, D09 catalog,
// D10/D11 current permission checks, digest, queue, transactions and delivery are real.
vi.mock("./db", () => ({ getDbConnection: () => { throw new Error("FIX_D38_EXTERNAL_DB_FORBIDDEN"); }, getDbTransactionConnection: () => { throw new Error("FIX_D38_EXTERNAL_DB_FORBIDDEN"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
import { createD34Fixture } from "./miban-architecture-d34-fixture";
import { createMibanD38DiscoveryService, readMibanD38TargetInTransaction, type MibanD38D34Writer } from "./miban-architecture-d38-discovery";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { assertMibanProductActorPermission } from "./miban-supplier-product-permissions";
import { createD11CapabilitiesService } from "./miban-architecture-d11-capabilities";
import { emptyD11Capabilities } from "../shared/miban-architecture-d11-capabilities";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { createMibanD38MessagesService, deliverMibanD38WithD34, MIBAN_D38_EVENT_DIGEST_VERSION, mibanD38EventDigest, queueMibanD38InD34Transaction } from "./miban-architecture-d38-notifications";

const NOW = 1795857600123;
const UUID = "12345678-1234-4234-8234-123456789abc";
const U2 = "22345678-1234-4234-8234-123456789abc";
const U3 = "32345678-1234-4234-8234-123456789abc";
const ADMIN = { id: 99 }, OWNER = { id: 10, role: "stale" }, BUYER = { id: 50 };
const product = mibanLimitedProducts.find(p => p.status === "on_sale" && p.skus.some(s => s.active) && supplierProductPermissionIdentities().some(i => i.productKey === p.key))!;
const identity = supplierProductPermissionIdentities().find(i => i.productKey === product.key)!;
const otherProduct = supplierProductPermissionIdentities().find(i => i.productKey !== product.key)!.productKey;
const command = { channelId: "miban-limited", productKey: product.key, requestId: U2 };
const fixtures: ReturnType<typeof createD34Fixture>[] = [];
afterEach(() => { fixtures.splice(0).forEach(f => f.close()); });
function body(): Parameters<MibanD38D34Writer>[1] {
  return { eventKey: `d38:10:${U2}`, storefront: "miban-limited", supplierId: "1", actorId: "10", productKey: product.key,
    recipientIds: ["50", "98"], title: "虚构隔离商家上新", href: `/p/proj_hzxm2t/limited/${product.key}`, createdAtMs: NOW,
    subscriptionGuard: { table: "miban_d38_subscriptions", storefront: "miban-limited", supplierId: "1" } };
}
function evidence(): any { return { ...body(), digestVersion: MIBAN_D38_EVENT_DIGEST_VERSION }; }
// An adversarial persisted representation, NOT a JSON normalizer or execute adapter:
// both object levels deliberately arrive in another order; arrays stay untouched.
function reordered(e: any): any {
  return { subscriptionGuard: { supplierId: e.subscriptionGuard.supplierId, storefront: e.subscriptionGuard.storefront, table: e.subscriptionGuard.table },
    createdAtMs: e.createdAtMs, href: e.href, title: e.title, recipientIds: e.recipientIds, productKey: e.productKey,
    actorId: e.actorId, supplierId: e.supplierId, storefront: e.storefront, eventKey: e.eventKey, digestVersion: e.digestVersion };
}
function legacyHash(v: unknown) { return createHash("sha256").update(JSON.stringify(v)).digest("hex"); }
async function fixture() {
  const f = createD34Fixture(); fixtures.push(f);
  f.run("ALTER TABLE miban_suppliers ADD name TEXT"); f.run("UPDATE miban_suppliers SET name='虚构隔离商家'");
  f.run("ALTER TABLE miban_supplier_members ADD id INTEGER"); f.run("UPDATE miban_supplier_members SET id=7");
  f.run("ALTER TABLE miban_d38_subscriptions ADD created_at_ms INTEGER");
  f.run("CREATE TABLE miban_product_basics(storefront TEXT,product_key TEXT,version INTEGER,override_json TEXT)");
  f.run("CREATE TABLE miban_supplier_product_permissions(supplier_id INTEGER,storefront TEXT,can_edit_basics INTEGER,can_manage_listing INTEGER,scope_mode TEXT,product_keys_json TEXT)");
  f.run("CREATE TABLE miban_d38_requests(storefront TEXT,operator_id TEXT,request_id TEXT,kind TEXT,input_hash TEXT,response_json TEXT,created_at_ms INTEGER,PRIMARY KEY(storefront,operator_id,request_id))");
  f.run("CREATE TABLE miban_d10_exit_plans(supplier_id TEXT,version INTEGER,plan_json TEXT,stopped_at_ms INTEGER,updated_at_ms INTEGER)");
  f.run("CREATE TABLE miban_d11_member_capabilities(supplier_id TEXT,user_id TEXT,member_id TEXT,version TEXT,responsibility TEXT,job_title TEXT,capabilities_json TEXT,operator_id INTEGER,updated_at_ms INTEGER,PRIMARY KEY(supplier_id,user_id))");
  f.run("CREATE TABLE miban_d11_capability_requests(operator_id INTEGER,request_id TEXT,supplier_id TEXT,input_hash TEXT,response_json TEXT,created_at_ms INTEGER,PRIMARY KEY(operator_id,request_id))");
  f.run("CREATE TABLE miban_d11_capability_audits(id TEXT,supplier_id TEXT,user_id TEXT,operator_id INTEGER,request_id TEXT,event_type TEXT,before_json TEXT,after_json TEXT,note TEXT,created_at_ms INTEGER)");
  f.run("INSERT INTO miban_supplier_series VALUES(?,1)", [identity.seriesKey]);
  f.run("INSERT INTO miban_supplier_product_permissions VALUES(1,'miban-limited',1,1,'products',?)", [JSON.stringify([product.key])]);
  f.run("INSERT INTO miban_limited_sku_state VALUES(?,?,10,1)", [product.key, product.skus.find(s => s.active)!.id]);
  f.run("INSERT INTO miban_d38_subscriptions VALUES(50,'1','miban-limited',1,?,?)", [NOW, NOW]);
  const grants = createD11CapabilitiesService({ connection: f.factory, prepare: async () => {}, now: () => NOW });
  const grant = await grants.save(ADMIN, { supplierId: "1", userId: "10", requestId: UUID, expectedVersion: "0", responsibility: "owner", jobTitle: "虚构隔离负责人", capabilities: { ...emptyD11Capabilities(), editBasics: true, inventory: true }, note: "测试显式配置", confirmExistingMember: true });
  const service = createMibanD38DiscoveryService({ connection: f.factory, now: () => NOW, enqueueD34InTransaction: queueMibanD38InD34Transaction });
  const messages = createMibanD38MessagesService(f.factory, () => NOW);
  return { ...f, grants, grant, service, messages };
}
async function queued() {
  const f = await fixture(), db = await f.factory(), event = { ...body(), recipientIds: ["50"] };
  // The reused D34 fixture forbids all DDL. Exercise the real SAME-executor
  // authorized writer directly; do not rewrite its execute/SQL or mock prepare.
  await db.beginTransaction();
  const current = await readCurrentMibanActor(db, OWNER);
  await readMibanD38TargetInTransaction(db, command);
  await assertMibanProductActorPermission(db, current, product.key, "listing", true);
  await queueMibanD38InD34Transaction(db, event);
  await db.commit(); await db.end?.();
  const receipt = { queued: true, eventKey: event.eventKey, recipients: 1 };
  const row = f.all("SELECT * FROM miban_operation_outbox WHERE event_key=?", [receipt.eventKey])[0];
  return { ...f, receipt, row, event: JSON.parse(row.payload_json) };
}

describe("FIX D38 native JSON complete versioned business digest", () => {
  it("reproduces old insertion-order digest defect without changing execute and accepts semantic top/nested reordering in v1", () => {
    const e = evidence(), alternate = reordered(e);
    expect(JSON.stringify(alternate)).not.toBe(JSON.stringify(e));
    expect(legacyHash(alternate)).not.toBe(legacyHash(e));
    expect(alternate).toEqual(e);
    expect(mibanD38EventDigest(alternate)).toBe(mibanD38EventDigest(e));
    expect(mibanD38EventDigest(JSON.stringify(alternate))).toBe(mibanD38EventDigest(e));
  });
  it("has an independently specified tuple covering all 11 fields, including complete guard and explicit version", () => {
    const e = evidence();
    const expected = [MIBAN_D38_EVENT_DIGEST_VERSION, e.eventKey, e.storefront, e.supplierId, e.actorId, e.productKey, e.recipientIds, e.title, e.href, e.createdAtMs, [e.subscriptionGuard.table, e.subscriptionGuard.storefront, e.subscriptionGuard.supplierId]];
    expect(mibanD38EventDigest(e)).toBe(legacyHash(expected));
  });
  it.each(["digestVersion", "eventKey", "storefront", "supplierId", "actorId", "productKey", "recipientIds", "title", "href", "createdAtMs", "subscriptionGuard"])("rejects missing field %s rather than hashing a partial event", key => {
    const e = evidence(); delete e[key]; expect(() => mibanD38EventDigest(e)).toThrow();
  });
  it.each(["table", "storefront", "supplierId"])("rejects missing nested guard field %s", key => {
    const e = evidence(); delete e.subscriptionGuard[key]; expect(() => mibanD38EventDigest(e)).toThrow();
  });
  it("every valid changed business value changes digest; coherent owner, actor and product substitutions are not lost", () => {
    const original = evidence(), digest = mibanD38EventDigest(original);
    const changed = [
      { ...original, eventKey: `d38:10:${U3}` },
      { ...original, supplierId: "2", subscriptionGuard: { ...original.subscriptionGuard, supplierId: "2" } },
      { ...original, actorId: "99", eventKey: `d38:99:${U2}` },
      { ...original, productKey: otherProduct, href: `/p/proj_hzxm2t/limited/${otherProduct}` },
      { ...original, recipientIds: ["50"] }, { ...original, recipientIds: ["98", "50"] },
      { ...original, title: original.title + "变更" }, { ...original, createdAtMs: NOW + 1 },
    ];
    changed.forEach(e => expect(mibanD38EventDigest(e)).not.toBe(digest));
  });
  it("rejects guard/table/href/storefront mismatch, duplicate recipients, unknown fields and unsupported versions", () => {
    const e = evidence();
    [ { ...e, storefront: "other" }, { ...e, href: "/attacker" }, { ...e, actorId: "99" },
      { ...e, subscriptionGuard: { ...e.subscriptionGuard, table: "other" } },
      { ...e, subscriptionGuard: { ...e.subscriptionGuard, supplierId: "2" } },
      { ...e, subscriptionGuard: { ...e.subscriptionGuard, storefront: "other" } },
      { ...e, recipientIds: ["50", "50"] }, { ...e, unknown: "not silently stripped" },
      { ...e, subscriptionGuard: { ...e.subscriptionGuard, unknown: true } },
      { ...e, digestVersion: "d38-event-tuple-v2" },
    ].forEach(value => expect(() => mibanD38EventDigest(value)).toThrow());
  });
  it.each(["digestVersion", "eventKey", "storefront", "supplierId", "actorId", "productKey", "recipientIds", "title", "href", "createdAtMs", "subscriptionGuard"])("rejects null and wrong types for %s (no coercion)", key => {
    const e = evidence();
    [null, true, {}, ["50"], 10, "1795857600123"].forEach(value => {
      if (typeof value === typeof e[key] && value !== null && key !== "subscriptionGuard") return;
      expect(() => mibanD38EventDigest({ ...e, [key]: value })).toThrow();
    });
  });
  it("rejects nested value type changes, overflow, unsafe/noninteger/nonfinite epochs and nonstring recipient IDs", () => {
    const e = evidence();
    [ { ...e, supplierId: 1 }, { ...e, actorId: 10 }, { ...e, recipientIds: [50] },
      { ...e, subscriptionGuard: { ...e.subscriptionGuard, supplierId: 1 } },
      { ...e, supplierId: "18446744073709551616" }, { ...e, actorId: "2147483648" },
      { ...e, createdAtMs: String(NOW) }, { ...e, createdAtMs: Number.MAX_SAFE_INTEGER + 1 },
      { ...e, createdAtMs: -1 }, { ...e, createdAtMs: 0.5 }, { ...e, createdAtMs: NaN }, { ...e, createdAtMs: Infinity },
    ].forEach(value => expect(() => mibanD38EventDigest(value)).toThrow());
    expect(mibanD38EventDigest({ ...e, title: "新的完整标题" })).not.toBe(mibanD38EventDigest(e));
  });
  it("legacy unversioned events fail closed regardless of matching old bytes; no unconditional fallback", () => {
    const old = body();
    expect(() => mibanD38EventDigest(old)).toThrow("版本不兼容");
    expect(() => mibanD38EventDigest(JSON.stringify(old))).toThrow("版本不兼容");
  });
  it("writer and reader share helper; reorder persistence itself, deliver once then delivery replay stays idempotent", async () => {
    const f = await queued(), digest = f.row.input_hash;
    expect(f.event.digestVersion).toBe(MIBAN_D38_EVENT_DIGEST_VERSION);
    expect(digest).toBe(mibanD38EventDigest(f.event));
    const persisted = JSON.stringify(reordered(f.event));
    expect(persisted).not.toBe(f.row.payload_json);
    f.run("UPDATE miban_operation_outbox SET payload_json=? WHERE event_key=?", [persisted, f.receipt.eventKey]);
    expect(await deliverMibanD38WithD34(f.factory, () => NOW, 10)).toEqual({ delivered: 1, failed: 0, skipped: 0 });
    expect(f.all("SELECT status,attempts FROM miban_operation_outbox")).toEqual([{ status: "delivered", attempts: 1 }]);
    expect(f.all("SELECT * FROM miban_operation_inbox")).toHaveLength(1);
    expect(await deliverMibanD38WithD34(f.factory, () => NOW, 10)).toEqual({ delivered: 0, failed: 0, skipped: 0 });
    const own = await f.messages.messages(BUYER, { channelId: "miban-limited" });
    expect(own).toHaveLength(1);
    expect(await f.messages.markRead(BUYER, { channelId: "miban-limited", notificationId: own[0].id })).toMatchObject({ readAtMs: NOW });
    await expect(f.messages.markRead({ id: 98 }, { channelId: "miban-limited", notificationId: own[0].id })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("direct queue replay uses tuple rather than insertion order and rejects altered input/unknown fields without another row", async () => {
    const f = await fixture(), db = await f.factory(); await db.beginTransaction();
    const e = body(); await queueMibanD38InD34Transaction(db, e);
    const alternate = { subscriptionGuard: { supplierId: e.supplierId, storefront: e.storefront, table: "miban_d38_subscriptions" as const }, createdAtMs: e.createdAtMs, href: e.href, title: e.title, recipientIds: e.recipientIds, productKey: e.productKey, actorId: e.actorId, supplierId: e.supplierId, storefront: e.storefront, eventKey: e.eventKey };
    await queueMibanD38InD34Transaction(db, alternate);
    await expect(queueMibanD38InD34Transaction(db, { ...e, title: "不同输入" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(queueMibanD38InD34Transaction(db, { ...e, unknown: true } as any)).rejects.toThrow();
    await db.commit(); await db.end?.(); expect(f.all("SELECT * FROM miban_operation_outbox")).toHaveLength(1);
  });
  it.each(["title", "createdAtMs", "recipientIds", "supplierId", "actorId", "productKey", "eventKey", "href", "storefront", "subscriptionGuard", "digestVersion", "unknown", "wrongType", "missing"])("payload tampering %s with original digest cannot deliver or complete event", async key => {
    const f = await queued(), changed = { ...f.event };
    if (key === "supplierId") { changed.supplierId = "2"; changed.subscriptionGuard = { ...changed.subscriptionGuard, supplierId: "2" }; }
    else if (key === "actorId") { changed.actorId = "99"; changed.eventKey = `d38:99:${U2}`; }
    else if (key === "productKey") { changed.productKey = otherProduct; changed.href = `/p/proj_hzxm2t/limited/${otherProduct}`; }
    else if (key === "recipientIds") changed.recipientIds = ["98"];
    else if (key === "createdAtMs") changed.createdAtMs++;
    else if (key === "eventKey") changed.eventKey = `d38:10:${U3}`;
    else if (key === "subscriptionGuard") changed.subscriptionGuard = { ...changed.subscriptionGuard, table: "other" };
    else if (key === "unknown") changed.unknown = true;
    else if (key === "wrongType") changed.createdAtMs = String(NOW);
    else if (key === "missing") delete changed.title;
    else changed[key] = "tampered";
    f.run("UPDATE miban_operation_outbox SET payload_json=? WHERE event_key=?", [JSON.stringify(changed), f.receipt.eventKey]);
    await expect(deliverMibanD38WithD34(f.factory, () => NOW, 10)).rejects.toThrow();
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);
    expect(f.all("SELECT status,attempts FROM miban_operation_outbox")).toEqual([{ status: "pending", attempts: 0 }]);
  });
  it("tampered locked actor column and digest are rejected even with intact versioned payload", async () => {
    const f = await queued(); f.run("UPDATE miban_operation_outbox SET actor_id=99");
    await expect(deliverMibanD38WithD34(f.factory, () => NOW, 10)).rejects.toThrow("来源摘要不一致");
    f.run("UPDATE miban_operation_outbox SET actor_id=10,input_hash=?", ["0".repeat(64)]);
    await expect(deliverMibanD38WithD34(f.factory, () => NOW, 10)).rejects.toThrow("来源摘要不一致");
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);
  });
  it("changed locked payload cannot hide behind an earlier valid snapshot, while locked-only key reorder remains valid", async () => {
    const f = await queued(); let changed = false;
    f.setFault(s => {
      if (!changed && s.startsWith("SELECT * FROM miban_operation_outbox")) {
        changed = true; f.run("UPDATE miban_operation_outbox SET payload_json=?", [JSON.stringify({ ...f.event, title: "锁定前发生不同业务值" })]);
      }
      return null;
    });
    await expect(deliverMibanD38WithD34(f.factory, () => NOW, 10)).rejects.toThrow("来源摘要不一致");
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);
    expect(f.all("SELECT payload_json FROM miban_operation_outbox")[0].payload_json).toBe(f.row.payload_json);
    f.setFault(s => {
      if (s.startsWith("SELECT * FROM miban_operation_outbox")) f.run("UPDATE miban_operation_outbox SET payload_json=?", [JSON.stringify(reordered(f.event))]);
      return null;
    });
    expect((await deliverMibanD38WithD34(f.factory, () => NOW, 10)).delivered).toBe(1);
  });
  it("unversioned matching legacy digest blocks both delivery and queue conflict instead of auto-upgrading", async () => {
    const f = await queued(), old = { ...f.event }; delete old.digestVersion;
    f.run("UPDATE miban_operation_outbox SET payload_json=?,input_hash=?", [JSON.stringify(old), legacyHash(old)]);
    await expect(deliverMibanD38WithD34(f.factory, () => NOW, 10)).rejects.toThrow("版本不兼容");
    const db = await f.factory(); await db.beginTransaction();
    await expect(queueMibanD38InD34Transaction(db, old)).rejects.toMatchObject({ code: "CONFLICT" });
    await db.rollback(); await db.end?.();
    expect(f.all("SELECT status,attempts FROM miban_operation_outbox")).toEqual([{ status: "pending", attempts: 0 }]);
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);
  });
  it("even a stamped v1 payload with the old hash fails closed; delivered legacy payload cannot bypass read/mark schema", async () => {
    const f = await queued(); f.run("UPDATE miban_operation_outbox SET input_hash=?", [legacyHash(f.event)]);
    await expect(deliverMibanD38WithD34(f.factory, () => NOW, 10)).rejects.toThrow("来源摘要不一致");
    f.run("UPDATE miban_operation_outbox SET input_hash=?", [mibanD38EventDigest(f.event)]);
    await deliverMibanD38WithD34(f.factory, () => NOW, 10);
    const id = f.all("SELECT notification_id FROM miban_operation_inbox")[0].notification_id;
    const old = { ...f.event }; delete old.digestVersion;
    f.run("UPDATE miban_operation_outbox SET payload_json=?", [JSON.stringify(old)]);
    await expect(f.messages.messages(BUYER, { channelId: "miban-limited" })).rejects.toThrow("版本不兼容");
    await expect(f.messages.markRead(BUYER, { channelId: "miban-limited", notificationId: id })).rejects.toThrow("版本不兼容");
    expect(f.all("SELECT read_at FROM miban_operation_inbox")).toEqual([{ read_at: null }]);
  });
  it("unchanged event digest never overrides current original-supplier reassignment", async () => {
    const f = await queued();
    f.run("INSERT INTO miban_suppliers(id,active,name) VALUES(2,1,'虚构新归属商家')");
    f.run("UPDATE miban_supplier_series SET supplier_id=2");
    // Keep current actor an actual admin so the current-source mismatch itself is exercised.
    f.run("UPDATE users SET role='super_admin' WHERE id=10");
    expect(await deliverMibanD38WithD34(f.factory, () => NOW, 10)).toEqual({ delivered: 0, failed: 0, skipped: 1 });
    expect(f.all("SELECT status FROM miban_operation_outbox")).toEqual([{ status: "superseded" }]);
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);
  });
  it("reordered valid event still observes unsubscribe between queue and delivery", async () => {
    const f = await queued(); f.run("UPDATE miban_operation_outbox SET payload_json=?", [JSON.stringify(reordered(f.event))]);
    await f.service.cancelOwnSubscription(BUYER, { channelId: "miban-limited", supplierId: "1", requestId: U3 });
    expect(await deliverMibanD38WithD34(f.factory, () => NOW, 10)).toEqual({ delivered: 0, failed: 0, skipped: 1 });
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);
  });
  it("owner capability revoked via actual D11 save blocks publish replay and delivery even while member remains active", async () => {
    const f = await queued();
    await f.grants.save(ADMIN, { supplierId: "1", userId: "10", requestId: U3, expectedVersion: f.grant.version, responsibility: "employee", jobTitle: "虚构已撤回岗位", capabilities: emptyD11Capabilities(), note: "撤权测试", confirmExistingMember: true });
    expect(f.all("SELECT active FROM miban_supplier_members")).toEqual([{ active: 1 }]);
    await expect(f.service.publishNewProduct(OWNER, command)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(f.service.publishResult(OWNER, command)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(deliverMibanD38WithD34(f.factory, () => NOW, 10)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.all("SELECT status,attempts FROM miban_operation_outbox")).toEqual([{ status: "pending", attempts: 0 }]);
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);
  });
  it("inactive current membership still blocks versioned delivery and publish-result replay", async () => {
    const f = await queued(); f.run("UPDATE miban_supplier_members SET active=0");
    await expect(f.service.publishResult(OWNER, command)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(deliverMibanD38WithD34(f.factory, () => NOW, 10)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.all("SELECT status,attempts FROM miban_operation_outbox")).toEqual([{ status: "pending", attempts: 0 }]);
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);
  });
  it("inbox SQL failure rolls back versioned event and same original event later resumes once", async () => {
    const f = await queued(); f.setFault(s => s.startsWith("INSERT INTO miban_operation_inbox") ? { code: "ER_SIGNAL_EXCEPTION", message: "FIX_D38_INBOX_WRITE_FAILURE" } : null);
    await expect(deliverMibanD38WithD34(f.factory, () => NOW, 10)).rejects.toMatchObject({ code: "ER_SIGNAL_EXCEPTION" });
    expect(f.all("SELECT status,attempts FROM miban_operation_outbox")).toEqual([{ status: "pending", attempts: 0 }]);
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]); f.setFault(null);
    expect((await deliverMibanD38WithD34(f.factory, () => NOW, 10)).delivered).toBe(1);
  });
});
