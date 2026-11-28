import { beforeEach, describe, expect, it, vi } from "vitest";
// Only the existing DB I/O bridge is isolated. Real current-identity/member/ownership guards execute below.
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("REAL DB FORBIDDEN"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
import { createMibanD28Service, captureMibanD28ShipmentInTransaction, classifyD28Evidence, d28RetryDelay, D28_CALLBACK_WAIT_MS, D28_MAX_ATTEMPTS, D28_LEASE_MS } from "./miban-architecture-d28";
import { assertMibanExecutionIdentity } from "./miban-execution-identity";
import { d28ShipmentVersion } from "./miban-architecture-d28-version";
import { d28ActionSchema, type D28CacheEvidence } from "../shared/miban-architecture-d28";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import * as realProvider from "./miban-logistics-provider";
import { getLogisticsStateLabel } from "../shared/miban-logistics";

const START = 1806120000000;
function evidence(state: string | null = "2"): D28CacheEvidence {
  return { cache: { state: state === null ? "unknown" : "known", observedAt: START, sourceAt: state === null ? null : START, source: state === null ? null : "push", stale: state === null, carrierCode: "shunfeng", trackingNoMasked: "****1234", carrierState: state, carrierStateLabel: "test", exception: state === "2" }, queryCode: null, subscriptionCode: null, subscriptionStatus: "disabled", callbackReceivedAt: null };
}
function fixture() {
  const state = {
    time: START, role: "parent", member: 1, active: 1, supplier: "5" as string | null, seller: "5" as string | null,
    auditId: "9007199254740993", tracking: "SF1234", status: "shipped", works: new Map<string, any>(), tasks: new Map<string, any>(), requests: new Map<string, any>(), history: [] as any[],
    logs: [] as string[], enabled: false, e: evidence(), calls: 0, committingError: false, refreshes: 0,
  };
  let inTx = false;
  const connection = {
    beginTransaction: async () => { expect(inTx).toBe(false); inTx = true; state.logs.push("BEGIN"); },
    commit: async () => { inTx = false; state.logs.push("COMMIT"); if (state.committingError) throw new Error("ACK_LOST"); },
    rollback: async () => { inTx = false; state.logs.push("ROLLBACK"); },
    release: () => { expect(inTx).toBe(false); state.logs.push("RELEASE"); },
    execute: async (sql: string, v: any[] = []): Promise<unknown> => {
      state.logs.push(sql);
      const result = (x: any[]) => [x, []];
      if (sql.startsWith("CREATE TABLE")) { expect(inTx).toBe(false); return result([]); }
      expect(inTx).toBe(true);
      if (sql.startsWith("SELECT id,role FROM users")) return result([{ id: v[0], role: state.role }]);
      if (sql.includes("FROM miban_d10_exit_plans")) return result([]);
      if (sql.includes("FROM miban_d11_member_capabilities")) return result([{version:"1",member_id:"2801",responsibility:"employee",job_title:"虚构物流责任岗",capabilities_json:JSON.stringify({fulfillment:true,aftersale:false,editBasics:false,inventory:false,export:false,financeConfirm:false,fullAddress:false}),updated_at_ms:START}]);
      if (sql.startsWith("SELECT id,active FROM miban_suppliers") || sql.startsWith("SELECT CAST(id AS CHAR) AS id,name,active FROM miban_suppliers")) return result([{id:"5",active:state.active,name:"虚构物流商家"}]);
      if (sql.startsWith("SELECT CAST(id AS CHAR) AS memberId")) return result([{memberId:"2801",active:state.member}]);
      if (sql.startsWith("SELECT active FROM miban_suppliers")) return result([{ active: state.active }]);
      if (sql.startsWith("SELECT active FROM miban_supplier_members")) return result([{ active: state.member }]);
      if (sql.startsWith("SELECT CAST(userId AS CHAR)")) return result([{ userId: '2' }]);
      if (sql.startsWith("SELECT CAST(o.id AS CHAR)")) return result(BigInt(v[0]) < BigInt(10) && state.status === "shipped" && (!sql.includes("s.supplier_id=?") || state.supplier === v[1] && state.seller === v[1]) ? [{ id: "10" }] : []);
      if (sql.startsWith("SELECT CAST(id AS CHAR) AS id,orderNo")) return result(v[0] === "10" ? [{ id: "10", orderNo: "D28-10", status: state.status, trackingCompany: "顺丰速运", trackingNo: state.tracking, receiverPhone: "13800138000" }] : []);
      if (sql.includes("FROM miban_supplier_order_scope WHERE")) return result([{ supplier_id: state.supplier, series_key: "stable-series" }]);
      if (sql.includes("FROM miban_order_sellers WHERE")) return result([{ supplier_id: state.seller }]);
      if (sql.includes("FROM miban_supplier_audit WHERE")) return result(state.auditId ? [{ id: state.auditId }] : []);
      if (sql.startsWith("SELECT * FROM miban_d28")) return result(state.works.has(v[0]) ? [state.works.get(v[0])] : []);
      if (sql.startsWith("SELECT order_id FROM miban_d28")) return result(Array.from(state.works.values()).filter(w => ['awaiting_enable','pending','retry','inflight','awaiting_callback'].includes(w.status) && w.next_attempt_at <= v[0]).map(w => ({ order_id: w.order_id })));
      if (sql.startsWith("SELECT task_key,status")) return result(state.tasks.has(v[0]) ? [state.tasks.get(v[0])] : []);
      if (sql.startsWith("SELECT CAST(id AS CHAR) AS id,CAST(actor_id")) return result(state.history.filter(a => a.key === v[0]).slice().reverse().slice(0, 100).map(({ key, ...a }) => a));
      if (sql.startsWith("SELECT input_hash,response_json")) return result(state.requests.has(v[0]) ? [state.requests.get(v[0])] : []);
      if (sql.startsWith("INSERT IGNORE INTO miban_d28")) {
        if (!state.works.has(v[0])) state.works.set(v[0], { work_key: v[0], order_id: v[1], shipment_version: v[2], observation: 'unknown', status: 'awaiting_enable', attempts: 0, next_attempt_at: v[3], last_code: null, callback_received_at: null, created_at: v[4], updated_at: v[5] }); return result([]);
      }
      if (sql.startsWith("INSERT INTO miban_operation_tasks")) { state.tasks.set(v[0], { task_key: v[0], order_id: v[1], supplier_id: v[2], audience: v[3], status: 'open', version: 1, assignee_id: null, source_hash: v[4], source_at: v[5], created_at: v[6], updated_at: v[7] }); return result([]); }
      if (sql.startsWith("INSERT INTO miban_operation_audits")) { state.history.push({ key: v[0], id: String(state.history.length + 1), actorId: String(v[1]), note: v[3], createdAt: v[4] }); return result([]); }
      if (sql.startsWith("INSERT INTO miban_operation_requests")) { state.requests.set(v[0], { input_hash: v[1], response_json: v[2] }); return result([]); }
      if (sql.startsWith("UPDATE miban_d28_logistics_work")) {
        if (sql.includes("SET status='stopped'")) { for (const w of state.works.values()) if (w.order_id === v[1] && w.status !== 'superseded') w.status = 'stopped'; return result([]); }
        if (sql.includes("status='superseded'")) { for (const w of state.works.values()) if (w.order_id === v[1] && w.shipment_version !== v[2]) w.status = 'superseded'; return result([]); }
        const w = state.works.get(v[v.length - 1]); if (!w) throw new Error("Missing fixture work");
        if (sql.includes("SET observation=?")) Object.assign(w, { observation: v[0], callback_received_at: v[1], updated_at: v[2] });
        else if (sql.includes("SET status='inflight'")) Object.assign(w, { status: 'inflight', attempts: v[0], next_attempt_at: v[1], updated_at: v[2] });
        else if (sql.includes("SET status=?,next_attempt_at=?,last_code=?")) Object.assign(w, { status: v[0], next_attempt_at: v[1], last_code: v[2], callback_received_at: v[3], updated_at: v[4] });
        else if (sql.includes("SET status=?,next_attempt_at=?")) Object.assign(w, { status: v[0], next_attempt_at: v[1], updated_at: v[2] });
        else if (sql.includes("SET status='awaiting_enable'")) Object.assign(w, { status: 'awaiting_enable', next_attempt_at: v[0], updated_at: v[1] });
        else if (sql.includes("SET status='subscribed'")) w.status = 'subscribed';
        else if (sql.includes("SET status='needs_check'")) Object.assign(w, { status: 'needs_check', last_code: 'OUTCOME_UNKNOWN' });
        else throw new Error("Unsupported D28 work update: " + sql);
        return result([]);
      }
      if (sql.startsWith("UPDATE miban_operation_tasks")) {
        if (sql.includes("task_key LIKE 'd28:%'")) { for (const t of state.tasks.values()) if (t.order_id === v[1] && t.task_key !== v[2] && t.status !== 'resolved') { t.status = 'resolved'; t.version++; } return result([]); }
        const t = state.tasks.get(v[v.length - 1]); if (!t) throw new Error("Missing fixture task");
        if (sql.includes("SET source_hash=?")) Object.assign(t, { source_hash: v[0], source_at: v[1] });
        else if (sql.includes("SET status='open',assignee_id=NULL")) Object.assign(t, { status: 'open', assignee_id: null, source_hash: v[0], source_at: v[1] });
        else if (sql.includes("SET assignee_id=?")) t.assignee_id = String(v[0]);
        else if (sql.includes("SET audience='platform'")) Object.assign(t, { audience: 'platform', assignee_id: null });
        else if (sql.includes("SET status=?")) t.status = v[0];
        else throw new Error("Unsupported D28 task update: " + sql);
        t.version++; return result([]);
      }
      throw new Error("Unsupported SQL: " + sql);
    },
  };
  const deps = { connection: async () => connection, now: () => state.time, subscriptionEnabled: () => state.enabled,
    evidence: async () => structuredClone(state.e),
    subscribe: async () => { state.calls++; },
  };
  const service = createMibanD28Service(deps);
  return { state, connection, service, deps, work: () => Array.from(state.works.values()).find(w => w.status !== 'superseded'), item: async () => (await service.list({ id: 2 }, { supplierId: '5' })).items[0] };
}
let seq = 0;
function command(item: any, action: string, extra: any = {}) { seq++; return { supplierId: '5', orderId: '10', taskId: item.task.id, expectedVersion: item.task.version, requestId: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`, action, note: '人工核查承运商并记录处理', ...extra }; }

beforeEach(() => { vi.stubGlobal('fetch', () => { throw new Error('EXTERNAL NETWORK FORBIDDEN'); }); });
describe('D28 trusted classification and version identity', () => {
  it.each(['2','4','6','13','14'])('only trusted fresh carrier state %s becomes a transport exception', state => expect(classifyD28Evidence(evidence(state), START, START)).toBe('transport_exception'));
  it.each(['0','1','3','5','301'])('normal carrier state %s never implies exception or receipt', state => expect(classifyD28Evidence(evidence(state), START, START)).toBe('normal'));
  it('zero callbacks/records remain unknown or needs-check, never transport exception', () => {
    expect(classifyD28Evidence(evidence(null), START, START)).toBe('unknown');
    expect(classifyD28Evidence(evidence(null), START + D28_CALLBACK_WAIT_MS, START)).toBe('needs_check');
  });
  it('service quota, auth, stale and future source evidence remain separate', () => {
    const e = evidence(); e.subscriptionCode = '601'; expect(classifyD28Evidence(e, START, START)).toBe('quota');
    e.subscriptionCode = '600'; expect(classifyD28Evidence(e, START, START)).toBe('authorization');
    e.subscriptionCode = null; e.cache.state = 'error'; expect(classifyD28Evidence(e, START, START)).toBe('service_error');
    e.cache.state = 'known'; e.cache.stale = true; expect(classifyD28Evidence(e, START, START)).toBe('unknown');
    e.cache.stale = false; e.cache.sourceAt = START + 1; expect(classifyD28Evidence(e, START, START)).toBe('unknown');
  });
  it('A->B->A reuse and long audit IDs never share a current version', () => {
    expect(d28ShipmentVersion('10','顺丰','A','9007199254740992')).not.toBe(d28ShipmentVersion('10','顺丰','A','9007199254740993'));
    expect(d28ShipmentVersion('10','顺丰','A','1')).not.toBe(d28ShipmentVersion('10','顺丰','B','1'));
  });
  it('no viewAs or forged role can pass the real execution guard', () => {
    expect(() => assertMibanExecutionIdentity({ user: { id: 2 }, realUser: { id: 9 }, isViewingAs: true })).toThrow();
    expect(() => assertMibanExecutionIdentity({ user: null })).toThrow();
  });
});
describe('D28 persistent tasks on existing same executor', () => {
  it('read-only list does not create work/tasks/schema; refresh persists only real fresh exception', async () => {
    const f = fixture(); expect((await f.item()).task).toBeNull(); expect(f.work()).toBeUndefined();
    expect(f.state.logs.some(sql => /^(INSERT|UPDATE|CREATE)/.test(sql))).toBe(false);
    await f.service.refresh({ id: 2, role: 'super_admin' }, { supplierId: '5' });
    expect((await f.item()).task?.status).toBe('open'); expect(f.work().status).toBe('awaiting_enable'); expect(f.state.calls).toBe(0);
  });
  it('claim -> check -> close persists real task/history and no financial/receipt SQL', async () => {
    const f = fixture(); await f.service.refresh({ id: 2 }, { supplierId: '5' });
    let item = await f.item(); item = await f.service.act({ id: 2 }, command(item, 'claim'));
    await expect(f.service.act({ id: 2 }, command(item, 'close'))).rejects.toThrow('必须先记录');
    item = await f.service.act({ id: 2 }, command(item, 'check')); expect(item.task?.checked).toBe(true);
    item = await f.service.act({ id: 2 }, command(item, 'close')); expect(item.task?.status).toBe('resolved');
    expect(item.history).toHaveLength(3); expect(item.orderId).toBe('10'); expect(item.history[0].id).toBe('3');
    expect(f.state.logs.join('\n')).not.toMatch(/UPDATE miban_orders|wallet|refund_entry|balance_history/);
  });
  it('same UUID returns original receipt, but revoked active member is rejected before replay', async () => {
    const f = fixture(); await f.service.refresh({ id: 2 }, { supplierId: '5' }); const cmd = command(await f.item(), 'claim');
    const receipt = await f.service.act({ id: 2 }, cmd); expect(await f.service.act({ id: 2 }, cmd)).toEqual(receipt);
    expect(f.state.history).toHaveLength(1); f.state.member = 0;
    await expect(f.service.act({ id: 2, role: 'super_admin' }, cmd)).rejects.toThrow('当前本人无此');
  });
  it('UUID content change fails and stale version cannot overwrite current task', async () => {
    const f = fixture(); await f.service.refresh({ id: 2 }, { supplierId: '5' }); const cmd = command(await f.item(), 'claim'); await f.service.act({ id: 2 }, cmd);
    await expect(f.service.act({ id: 2 }, { ...cmd, note: '另一个说明' })).rejects.toThrow('原请求编号');
    await expect(f.service.act({ id: 2 }, { ...cmd, requestId: '00000000-0000-4000-8000-000000009999' })).rejects.toThrow('待办或证据已变化');
  });
  it('escalation clears merchant owner and requires current platform role to check/close', async () => {
    const f = fixture(); await f.service.refresh({ id: 2 }, { supplierId: '5' });
    let item = await f.service.act({ id: 2 }, command(await f.item(), 'escalate')); expect(item.task?.audience).toBe('platform');
    await expect(f.service.act({ id: 2, role: 'super_admin' }, command(item, 'claim'))).rejects.toThrow('当前本人无此');
    f.state.role = 'super_admin'; item = await f.service.act({ id: 9 }, command(item, 'claim', { supplierId: undefined })); expect(item.task?.assigneeId).toBe('9');
  });
  it('immutable seller mismatch denies merchant and unknown attribution goes only to platform', async () => {
    const f = fixture(); f.state.seller = '6';
    expect((await f.service.list({ id: 2 }, { supplierId: '5' })).items).toEqual([]);
    f.state.role = 'super_admin'; await f.service.refresh({ id: 9 }, {});
    const item = (await f.service.list({ id: 9 }, {})).items[0]; expect(item.supplierId).toBeNull(); expect(item.task?.audience).toBe('platform');
  });
  it('old shipping version cannot replay or mutate current order task after A->B correction', async () => {
    const f = fixture(); await f.service.refresh({ id: 2 }, { supplierId: '5' }); const old = await f.item(); const cmd = command(old, 'claim'); await f.service.act({ id: 2 }, cmd);
    f.state.auditId = '9007199254740994'; f.state.tracking = 'SF5678'; f.state.e = evidence(null);
    await f.service.refresh({ id: 2 }, { supplierId: '5' }); expect((await f.item()).task).toBeNull();
    expect(f.state.tasks.get(old.task!.id).status).toBe('resolved'); await expect(f.service.act({ id: 2 }, cmd)).rejects.toThrow('当前运单版本');
  });
  it('missing shipping audit fails closed, does not infer trust from tracking text', async () => {
    const f = fixture(); f.state.auditId = ''; await f.service.refresh({ id: 2 }, { supplierId: '5' });
    expect((await f.item()).task).toBeNull(); expect(f.work()).toBeUndefined();
  });
  it('DDL runs only explicit current admin preflight after prior connection released', async () => {
    const f = fixture(); await expect(f.service.prepare({ id: 2, role: 'super_admin' })).rejects.toThrow();
    expect(f.state.logs.some(x => x.startsWith('CREATE'))).toBe(false);
    f.state.role = 'super_admin'; f.state.logs = []; await f.service.prepare({ id: 9 });
    const ddl = f.state.logs.findIndex(x => x.startsWith('CREATE')); expect(ddl).toBeGreaterThan(f.state.logs.indexOf('RELEASE')); expect(f.state.logs[ddl - 1]).toBe('RELEASE');
  });
});
describe('D28 durable bounded subscription worker', () => {
  it('disabled production subscription never calls provider, retains pending enablement', async () => {
    const f = fixture(); await f.service.cycle(); expect(f.state.calls).toBe(0); expect(f.work().status).toBe('awaiting_enable');
    expect(f.work().next_attempt_at).toBe(START + D28_CALLBACK_WAIT_MS);
  });
  it('restart retains attempts and bounded exponential delay, six failures exhaust without timers', async () => {
    const f = fixture(); f.state.enabled = true; f.state.e = evidence(null); f.state.e.subscriptionStatus = 'error'; f.state.e.subscriptionCode = '500';
    for (let attempt = 1; attempt <= D28_MAX_ATTEMPTS; attempt++) {
      await createMibanD28Service(f.deps).cycle(); expect(f.work().attempts).toBe(attempt); f.state.time = f.work().next_attempt_at;
    }
    expect(f.work().status).toBe('exhausted'); await f.service.cycle(); expect(f.state.calls).toBe(6);
    expect(d28RetryDelay(1)).toBe(1800000); expect(d28RetryDelay(6)).toBeLessThanOrEqual(D28_CALLBACK_WAIT_MS); expect(() => d28RetryDelay(7)).toThrow();
  });
  it('attempt is persisted before provider and an ambiguous exception becomes manual check, not retry', async () => {
    const f = fixture(); f.state.enabled = true; f.state.e = evidence(null);
    const service = createMibanD28Service({ ...f.deps, subscribe: async () => { expect(f.work().status).toBe('inflight'); expect(f.work().attempts).toBe(1); expect(f.state.logs).toContain('COMMIT'); throw new Error('network response unknown'); } });
    await service.cycle(); expect(f.work().status).toBe('needs_check'); expect(f.work().last_code).toBe('OUTCOME_UNKNOWN');
    f.state.time += D28_CALLBACK_WAIT_MS; await service.cycle(); expect(f.work().attempts).toBe(1);
  });
  it('crash-persisted inflight is not silently resubmitted after lease', async () => {
    const f = fixture(); f.state.enabled = true; f.state.e = evidence(null); await f.service.refresh({ id: 2 }, { supplierId: '5' });
    Object.assign(f.work(), { status: 'inflight', attempts: 1, next_attempt_at: START + D28_LEASE_MS }); f.state.time += D28_LEASE_MS;
    await f.service.cycle(); expect(f.work().status).toBe('needs_check'); expect(f.state.calls).toBe(0);
  });
  it.each(['600','601','702'])('provider block %s halts retries with a persistent work record', async code => {
    const f = fixture(); f.state.enabled = true; f.state.e = evidence(null); f.state.e.subscriptionStatus = 'error'; f.state.e.subscriptionCode = code;
    await f.service.cycle(); expect(f.work().status).toBe('blocked'); f.state.time += D28_CALLBACK_WAIT_MS; await f.service.cycle(); expect(f.state.calls).toBe(1); expect((await f.item()).task).toBeNull();
  });
  it('active subscription without callback remains awaiting proof then needs-check, never a transport task', async () => {
    const f = fixture(); f.state.enabled = true; f.state.e = evidence(null); f.state.e.subscriptionStatus = 'active'; f.state.e.subscriptionCode = '501';
    await f.service.cycle(); expect(f.work().status).toBe('awaiting_callback'); expect(f.state.calls).toBe(0);
    f.state.time += D28_CALLBACK_WAIT_MS; await f.service.cycle(); expect(f.work().status).toBe('needs_check'); expect((await f.item()).observation).toBe('needs_check'); expect((await f.item()).task).toBeNull();
  });
  it('current verified callback resolves subscription proof without marking order received', async () => {
    const f = fixture(); f.state.e = evidence('0'); f.state.e.callbackReceivedAt = START; f.state.e.subscriptionStatus = 'active';
    await f.service.cycle(); expect(f.work().status).toBe('subscribed'); expect(f.state.calls).toBe(0); expect(f.state.status).toBe('shipped');
  });
  it('commit uncertainty reports unknown and does not automatically replace request or call provider', async () => {
    const f = fixture(); f.state.enabled = true; f.state.committingError = true;
    await expect(f.service.cycle()).rejects.toThrow('提交结果待核对'); expect(f.state.calls).toBe(0);
  });
  it('same-executor fulfillment hook captures queue version without DDL or network', async () => {
    const f = fixture(); await f.connection.beginTransaction(); await captureMibanD28ShipmentInTransaction(f.connection, '10', START); await f.connection.commit();
    expect(f.work().shipment_version).toBe(d28ShipmentVersion('10','顺丰速运','SF1234','9007199254740993')); expect(f.state.calls).toBe(0); expect(f.state.logs.some(x => x.startsWith('CREATE'))).toBe(false);
  });
  it('read-only original request recovery returns only same actor scoped receipt and no writes', async () => {
    const f = fixture(); await f.service.refresh({ id: 2 }, { supplierId: '5' }); const c = command(await f.item(), 'claim');
    const input = { supplierId: c.supplierId, orderId: c.orderId, taskId: c.taskId, requestId: c.requestId };
    expect((await f.service.result({ id: 2 }, input)).state).toBe('unknown');
    const receipt = await f.service.act({ id: 2 }, c); f.state.logs = [];
    expect(await f.service.result({ id: 2 }, input)).toEqual({ state: 'recorded', receipt });
    expect(f.state.logs.some(x => /^(INSERT|UPDATE|CREATE)/.test(x))).toBe(false);
    f.state.member = 0; await expect(f.service.result({ id: 2 }, input)).rejects.toThrow('当前本人无此');
  });
  it('an authenticated abort callback is service failure, not transport exception or subscription success', async () => {
    const f = fixture(); f.state.enabled = true; f.state.e = evidence(null); f.state.e.callbackReceivedAt = START; f.state.e.subscriptionStatus = 'abort';
    await f.service.cycle(); expect(f.work().status).toBe('retry'); expect(f.state.calls).toBe(1); expect((await f.item()).task).toBeNull();
  });
  it('fresh normal or missing zero-callback cache does not create fake exception tasks', async () => {
    const f = fixture(); f.state.e = evidence(null); await f.service.refresh({ id: 2 }, { supplierId: '5' });
    expect(f.state.tasks.size).toBe(0); f.state.e = evidence('0'); await f.service.refresh({ id: 2 }, { supplierId: '5' }); expect(f.state.tasks.size).toBe(0);
  });
  it('exception recovery to normal invalidates old evidence, then allows new check and manual close', async () => {
    const f = fixture(); await f.service.refresh({ id: 2 }, { supplierId: '5' }); await f.service.act({ id: 2 }, command(await f.item(), 'claim'));
    f.state.e = evidence('0'); await f.service.refresh({ id: 2 }, { supplierId: '5' });
    let item = await f.service.act({ id: 2 }, command(await f.item(), 'check')); expect(item.task?.checked).toBe(true);
    item = await f.service.act({ id: 2 }, command(item, 'close')); expect(item.task?.status).toBe('resolved');
  });
  it('buyer enqueue rechecks real current actor and order owner, never uses provider or DDL', async () => {
    const f = fixture(); await f.service.enqueueOwned({ id: 2 }, '10'); expect(f.work()).toBeDefined();
    await expect(f.service.enqueueOwned({ id: 3 }, '10')).rejects.toThrow('当前本人无此');
    expect(f.state.calls).toBe(0); expect(f.state.logs.some(x => x.startsWith('CREATE'))).toBe(false);
  });
  it('max-length ordinary note and version evidence fit existing audit VARCHAR(1000)', async () => {
    const f = fixture(); await f.service.refresh({ id: 2 }, { supplierId: '5' }); const c = command(await f.item(), 'claim', { note: '"'.repeat(300) });
    await f.service.act({ id: 2 }, c); expect(f.state.history[0].note.length).toBeLessThanOrEqual(1000);
    expect(() => d28ActionSchema.parse({ ...c, note: '\u0000'.repeat(10) })).toThrow();
  });
  it('received order retains its real open exception for manual check and close without wallet writes', async () => {
    const f = fixture(); await f.service.refresh({ id: 2 }, { supplierId: '5' }); let item = await f.service.act({ id: 2 }, command(await f.item(), 'claim'));
    f.state.status = 'delivered'; item = await f.service.act({ id: 2 }, command(item, 'check')); item = await f.service.act({ id: 2 }, command(item, 'close')); expect(item.task?.status).toBe('resolved');
  });
  it('new abort after subscription success permits bounded recovery, not a false subscribed terminal', async () => {
    const f = fixture(); f.state.enabled = true; f.state.e = evidence('0'); f.state.e.callbackReceivedAt = START; f.state.e.subscriptionStatus = 'active'; await f.service.cycle();
    f.state.time += D28_CALLBACK_WAIT_MS; f.state.e.subscriptionStatus = 'abort'; f.state.e.cache.stale = true; await f.service.cycle(); expect(f.state.calls).toBe(1); expect(f.work().status).toBe('retry');
  });
});

/** Apply only D28's exact proposed logistics hunks in memory: no existing repository writes. */
async function patchedLogisticsModule() {
  const source = await readFile(join(process.cwd(), 'server/miban-logistics.ts'), 'utf8');
  // Integrated mode executes the actual installed module. Unmounted mode retains exact patch assertions below.
  if (source.includes("shipmentVersion?: string") && source.includes("getShipmentD28Evidence")) return import("./miban-logistics");
  const patch = await readFile('/home/ubuntu/miban-platform-architecture-implementation-20261128/D28-integration.patch', 'utf8');
  const part = patch.split('--- a/server/miban-logistics.ts\n')[1]?.split('--- a/')[0];
  if (!part) throw new Error('D28 logistics patch missing');
  const original = source.split('\n'), output: string[] = []; let pos = 0;
  const lines = part.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(lines[i]); if (!m) continue;
    const start = Number(m[1]) - 1; output.push(...original.slice(pos, start)); pos = start;
    for (i++; i < lines.length && !lines[i].startsWith('@@ '); i++) {
      const line = lines[i];
      if (line.startsWith(' ')) { expect(original[pos]).toBe(line.slice(1)); output.push(original[pos++]); }
      else if (line.startsWith('-')) { expect(original[pos]).toBe(line.slice(1)); pos++; }
      else if (line.startsWith('+')) output.push(line.slice(1));
    }
    i--;
  }
  output.push(...original.slice(pos));
  const js = ts.transpileModule(output.join('\n'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const builtinRequire = createRequire(import.meta.url), exports: Record<string, any> = {};
  const offlineRequire = (id: string) => id === './miban-logistics-provider' ? realProvider : id === '../shared/miban-logistics' ? { getLogisticsStateLabel } : builtinRequire(id);
  new Function('require', 'exports', 'module', js)(offlineRequire, exports, { exports });
  return exports as { createLogisticsService: (options: any) => any };
}
describe('D28 exact integration patch runtime with signed local callbacks', () => {
  it('current version cannot consume legacy or old-version callback; cache survives service recreation', async () => {
    const { createLogisticsService } = await patchedLogisticsModule();
    const directory = await mkdtemp(join(tmpdir(), 'miban-d28-offline-'));
    try {
      let time = START;
      const provider = { subscribeKuaidi100: vi.fn(async () => ({ ok: true, code: '200', message: 'offline' })) };
      const options = { storageDir: directory, clock: () => time, config: { queryConfigured: true, subscriptionEnabled: true, callbackUrl: 'https://offline.invalid/d28' }, provider };
      let service = createLogisticsService(options);
      const old = { trackingCompany: '顺丰速运', trackingNo: 'SF1234567890', shipmentVersion: 'a'.repeat(64) };
      const current = { ...old, shipmentVersion: 'b'.repeat(64) };
      await service.subscribeShipmentLogistics(old);
      const oldId = createHash('sha256').update('shunfeng' + old.trackingNo + ':d28:' + old.shipmentVersion).digest('hex');
      const entry = JSON.parse(await readFile(join(directory, oldId + '.json'), 'utf8'));
      const param = JSON.stringify({ status: 'polling', lastResult: { com: 'shunfeng', nu: old.trackingNo, status: '200', state: '2', data: [{ time: '2027-03-26 01:02:03', context: '离线签名异常' }] } });
      const sign = createHash('md5').update(param + entry.subscription.salt).digest('hex');
      expect(await service.acceptLogisticsCallback({ id: oldId, param, sign })).toBe(true);
      expect((await service.getShipmentD28Evidence(old)).cache.carrierState).toBe('2');
      expect((await service.getShipmentD28Evidence(current)).cache.state).toBe('unknown');
      await service.subscribeShipmentLogistics(current);
      // Even after current version subscribes, a replay of the old signed callback cannot populate its cache.
      time += 1000; expect(await service.acceptLogisticsCallback({ id: oldId, param, sign })).toBe(true);
      expect((await service.getShipmentD28Evidence(current)).cache.state).toBe('unknown');
      expect((await service.getShipmentD28Evidence(current)).callbackReceivedAt).toBeNull();
      service = createLogisticsService(options);
      expect((await service.getShipmentD28Evidence(old)).callbackReceivedAt).toBe(START);
      expect((await service.getShipmentD28Evidence(current)).subscriptionStatus).toBe('active');
      expect(provider.subscribeKuaidi100).toHaveBeenCalledTimes(2);
      expect((await service.getShipmentLogisticsCacheOnly(current)).state).toBe('unknown');
      const currentId = createHash('sha256').update('shunfeng' + current.trackingNo + ':d28:' + current.shipmentVersion).digest('hex');
      const currentEntry = JSON.parse(await readFile(join(directory, currentId + '.json'), 'utf8'));
      const currentParam = param.replace('"state":"2"', '"state":"0"');
      const currentSign = createHash('md5').update(currentParam + currentEntry.subscription.salt).digest('hex');
      expect(await service.acceptLogisticsCallback({ id: currentId, param: currentParam, sign: currentSign })).toBe(true);
      expect((await service.getShipmentD28Evidence(current)).cache.carrierState).toBe('0');
      expect((await service.getShipmentD28Evidence(old)).cache.carrierState).toBe('2');
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
