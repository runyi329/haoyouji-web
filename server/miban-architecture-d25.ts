import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { readMibanSettlementProjectionInTransaction, type SettlementActor, type SettlementSqlExecutor } from "./miban-settlement";
import type { StatementDTO } from "../shared/miban-settlement-statements";
import { settlementUnits } from "../shared/miban-settlement";
import { paymentUnitsText } from "../shared/miban-wallet-payment";
import { D25_POLICY, d25CommandSchema, type D25Command, type D25Event, type D25Kind, type D25Task, type D25WorkItem, type D25Worklist } from "../shared/miban-architecture-d25";
const fail = (message: string): never => { throw new TRPCError({ code: "PRECONDITION_FAILED", message }); };
const forbidden = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "无此人工清单当前本人或商家权限" }); };
const conflict = (message = "周期、来源或任务版本已变化，刷新后核对；请保留输入"): never => { throw new TRPCError({ code: "CONFLICT", message }); };
const parse = <T>(v: any): T => typeof v === "string" ? JSON.parse(v) : v;
const hash = (v: unknown): string => createHash("sha256").update(JSON.stringify(v, (_k, value) => {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return value;
  const ordered: Record<string, unknown> = {};
  for (const k of Object.keys(value).sort()) ordered[k] = value[k];
  return ordered;
})).digest("hex");
async function rows(db: SettlementSqlExecutor, sql: string, params: unknown[] = []): Promise<any[]> {
  try { const [r] = await db.execute(sql, params); if (!Array.isArray(r)) fail("清单来源不可用，不是空清单"); return r; }
  catch (e: any) { if ((e?.code ?? e?.cause?.code) === "ER_NO_SUCH_TABLE") fail("人工清单基础设施待准备，不是空清单"); throw e; }
}
const taskKey = (s: string, o: string, kind: D25Kind) => `${s}:${o}:${kind}`;
async function authorize(db: SettlementSqlExecutor, actor: SettlementActor, supplierId: number, admin: boolean) {
  const current = await readCurrentMibanActor(db, actor);
  if (admin && current.role !== "super_admin") forbidden();
  const [supplier] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  if (Number(supplier?.active) !== 1) forbidden();
  if (!admin) {
    const [member] = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, actor.id]);
    if (Number(member?.active) !== 1) forbidden();
  }
}
/** Trusted internal adapter only. Parent has already locked/validated the original frozen
 * statement via its existing locked()/dto() functions. No new transaction, connector,
 * DDL, ledger, snapshot mutation, or funding operation exists here. */
export async function readD25WorklistInTransaction(db: SettlementSqlExecutor, actor: SettlementActor, statement: StatementDTO, administrator: boolean, now: number): Promise<D25Worklist> {
  await authorize(db, actor, statement.supplierId, administrator);
  const tasks = (await rows(db, "SELECT data_json FROM miban_d25_tasks WHERE statement_id=? ORDER BY order_id,kind", [statement.id])).map(r => parse<D25Task>(r.data_json));
  const events = (await rows(db, "SELECT event_json FROM miban_d25_events WHERE statement_id=? ORDER BY created_at,request_key", [statement.id])).map(r => parse<D25Event>(r.event_json));
  const items: D25WorkItem[] = [];
  for (const line of statement.lines) {
    // Same executor and real financial/case/stock/evidence terminal projection, not a second ledger.
    const p = await readMibanSettlementProjectionInTransaction(db, { actor, supplierId: statement.supplierId, orderId: line.orderId, administrator, now });
    const kinds = new Set<D25Kind>();
    if (line.classification === "not_due" || p.classification === "not_due") kinds.add("not_due");
    if (line.classification === "aftersale_hold" || p.classification === "aftersale_hold") kinds.add("aftersale_hold");
    if (line.recoveryAssets.length || p.detail.recoveryAssets.length) kinds.add("recovery");
    for (const t of tasks.filter(t => t.orderId === line.orderId)) kinds.add(t.kind);
    const eligibleAt = p.detail.eligibleAt == null ? null : Date.parse(p.detail.eligibleAt);
    if (eligibleAt !== null && (!Number.isSafeInteger(eligibleAt) || eligibleAt < 0)) fail("到期时刻未知，必须人工核对");
    for (const kind of Array.from(kinds)) {
      const key = taskKey(statement.id, line.orderId, kind), task = tasks.find(t => t.key === key) ?? null;
      items.push({ orderId: line.orderId, orderNo: line.orderNo, kind, sourceDigest: p.sourceDigest,
        classification: p.classification, sourceCurrent: statement.sourceCurrent, eligibleAt,
        dueForReview: task ? now >= task.reviewAt : kind === "not_due" && eligibleAt != null && now >= eligibleAt,
        recoveryAssets: p.detail.recoveryAssets, task, events: events.filter(e => e.taskKey === key) });
    }
  }
  const [h] = await rows(db, "SELECT supplier_id,revision,version,content_hash FROM miban_settlement_statements WHERE id=? FOR UPDATE", [statement.id]);
  if (!h || Number(h.supplier_id) !== statement.supplierId) forbidden();
  if (Number(h.revision) !== statement.revision || Number(h.version) !== statement.version || h.content_hash !== statement.contentHash) conflict();
  return { statementId: statement.id, revision: statement.revision, version: statement.version, contentHash: statement.contentHash, sourceCurrent: statement.sourceCurrent, policy: D25_POLICY, items };
}
async function owners(db: SettlementSqlExecutor, supplierId: number, platformId: string, supplierIdUser: string) {
  if (platformId === supplierIdUser) fail("平台督办与商家责任人必须为不同本人");
  // Stable ascending identity lock order; an inactive/removed assignee cannot be retained.
  for (const id of [platformId, supplierIdUser].sort((a, b) => BigInt(a) < BigInt(b) ? -1 : 1)) {
    const [u] = await rows(db, "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [id]);
    if (!u || (id === platformId && u.role !== "super_admin")) forbidden();
  }
  const [m] = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, supplierIdUser]);
  if (Number(m?.active) !== 1) forbidden();
}
export type D25Receipt = { task: D25Task; event: D25Event; policy: string };
/** Parent owns one physical transaction and must return/rollback the whole result. */
export async function commandD25InTransaction(db: SettlementSqlExecutor, actor: SettlementActor, statement: StatementDTO, raw: D25Command, administrator: boolean, now: number): Promise<D25Receipt> {
  const input = d25CommandSchema.parse(raw);
  if (statement.id !== input.id || statement.supplierId !== input.supplierId) forbidden();
  const list = await readD25WorklistInTransaction(db, actor, statement, administrator, now);
  const item = list.items.find(i => i.orderId === input.orderId && i.kind === input.kind);
  if (!item) return forbidden();
  if (!administrator && input.operation.action !== "record") forbidden();
  if (!administrator && (!item.task || item.task.supplierOwnerId !== String(actor.id))) forbidden();
  const requestKey = `${actor.id}:${input.requestId}`, body = { administrator, actorId: String(actor.id), ...input };
  const [previous] = await rows(db, "SELECT input_hash,response_json FROM miban_d25_events WHERE request_key=? FOR UPDATE", [requestKey]);
  // Authorization, order ownership and source projection always occur BEFORE any replay.
  if (previous) { if (previous.input_hash !== hash(body)) conflict("同一UUID已用于不同输入，请按原编号核对"); return parse<D25Receipt>(previous.response_json); }
  if (input.expectedRevision !== statement.revision || input.expectedVersion !== statement.version || input.expectedContentHash !== statement.contentHash || input.expectedSourceDigest !== item.sourceDigest) conflict();
  const key = taskKey(statement.id, input.orderId, input.kind);
  const [stored] = await rows(db, "SELECT version,data_json FROM miban_d25_tasks WHERE task_key=? FOR UPDATE", [key]);
  const old = stored ? parse<D25Task>(stored.data_json) : null;
  if ((stored ? Number(stored.version) : 0) !== input.expectedTaskVersion) conflict();
  const op = input.operation;
  let task: D25Task;
  if (op.action === "assign") {
    await owners(db, statement.supplierId, op.platformOwnerId, op.supplierOwnerId);
    task = { key, statementId: statement.id, orderId: input.orderId, kind: input.kind, version: (old?.version ?? 0) + 1,
      originRevision: statement.revision, sourceDigest: item.sourceDigest,
      platformOwnerId: op.platformOwnerId, supplierOwnerId: op.supplierOwnerId, reviewAt: op.reviewAt, reviewCondition: op.reviewCondition, status: "open", updatedAt: now };
  } else {
    if (!old) return fail("请平台先指定双方责任人与复核条件");
    await owners(db, statement.supplierId, old.platformOwnerId, old.supplierOwnerId);
    if (!administrator && String(actor.id) !== old.supplierOwnerId) forbidden();
    task = { ...old, version: old.version + 1, updatedAt: now };
    if (op.action === "review_complete") {
      if (now < old.reviewAt) fail("尚未到指定人工复核时间；不能提前完成或自动释放");
      if (!statement.sourceCurrent || statement.openDispute || statement.platformConfirmedBy == null || statement.supplierConfirmedBy == null || statement.platformConfirmedBy === statement.supplierConfirmedBy || statement.revision <= old.originRevision) fail("必须原期新修订、真实来源一致且不同本人双方重新确认；记录不会释放资金");
      if (item.classification === "needs_review" || item.classification === "aftersale_hold" || (input.kind === "not_due" && (item.eligibleAt == null || item.eligibleAt > now)) || (input.kind === "recovery" && item.recoveryAssets.length > 0)) fail("真实来源仍未满足复核条件，不能以人工完成覆盖暂缓或待扣回");
      task.status = "reviewed"; task.sourceDigest = item.sourceDigest;
    }
  }
  let adjustment: D25Event["adjustment"] = null;
  if (op.action === "reference_adjustment") {
    if (op.targetStatementId === statement.id) fail("跨期引用必须指向另一周期");
    const [target] = await rows(db, "SELECT supplier_id,revision FROM miban_settlement_statements WHERE id=? FOR SHARE", [op.targetStatementId]);
    if (!target || Number(target.supplier_id) !== statement.supplierId) forbidden();
    if (Number(target.revision) !== op.targetRevision) conflict("目标周期修订已变化");
    const absolute = settlementUnits(op.delta.startsWith("-") ? op.delta.slice(1) : op.delta);
    if (absolute === BigInt(0)) fail("逐币调整引用不能为零");
    if (!statement.lines.find(l => l.orderId === input.orderId)?.assets.some(a => a.assetCode === op.assetCode)) fail("只能引用本订单真实原币，禁止跨币折算");
    adjustment = { targetStatementId: op.targetStatementId, targetRevision: op.targetRevision, assetCode: op.assetCode, delta: paymentUnitsText(op.delta.startsWith("-") ? -absolute : absolute), status: "proposed_not_enabled" };
  }
  if (old) {
    const [result] = await db.execute("UPDATE miban_d25_tasks SET version=?,data_json=?,updated_at=? WHERE task_key=? AND version=?", [task.version, JSON.stringify(task), now, key, old.version]);
    if (Number(result.affectedRows) !== 1) conflict();
  } else await db.execute("INSERT INTO miban_d25_tasks (task_key,statement_id,order_id,kind,version,data_json,updated_at) VALUES (?,?,?,?,?,?,?)", [key, statement.id, input.orderId, input.kind, task.version, JSON.stringify(task), now]);
  const event: D25Event = { taskKey: key, action: op.action, actorId: String(actor.id), statementId: statement.id, revision: statement.revision, orderId: input.orderId, sourceDigest: item.sourceDigest, createdAt: now, note: input.note, evidenceReference: input.evidenceReference, adjustment };
  const response = { task, event, policy: D25_POLICY };
  await db.execute("INSERT INTO miban_d25_events (request_key,task_key,statement_id,input_hash,event_json,response_json,created_at) VALUES (?,?,?,?,?,?,?)", [requestKey, key, statement.id, hash(body), JSON.stringify(event), JSON.stringify(response), now]);
  return response;
}
