import { d26StatementExportSchema, d26StatementExport } from "./miban-architecture-d26-export";
import { assertD11CapabilityInTransaction, readD11CapabilitiesInTransaction } from "./miban-architecture-d11-capabilities";
import { authorizeMibanD10ServiceInTransaction } from "./miban-architecture-d10";
import { d03StatementResultSchema, d03Unconfirmed, d03Confirmed } from "../shared/miban-architecture-d03-command";
import { createHash, randomUUID } from "node:crypto";
import { readyD08Statements } from "./miban-architecture-d08-runtime";
import { TRPCError } from "@trpc/server";
import { router } from "./_core/trpc";
import {
  mibanProtectedProcedure,
  readCurrentMibanActor,
} from "./miban-execution-identity";
import {
  readMibanSettlementProjectionInTransaction,
  type SettlementSqlExecutor,
  type SettlementConnection,
  type SettlementConnectionFactory,
  type SettlementActor,
} from "./miban-settlement";
import { MIBAN_SETTLEMENT_STATEMENTS_DDL } from "./miban-settlement-statements-schema";
import { MIBAN_D25_DDL } from "./miban-architecture-d25-schema";
import { readD25WorklistInTransaction, commandD25InTransaction } from "./miban-architecture-d25";
import { createD25Procedures } from "./miban-architecture-d25-router";
import { d25WorklistSchema, d25CommandSchema, type D25Command } from "../shared/miban-architecture-d25";
import {
  statementPeriodSchema,
  statementGenerateSchema,
  statementListSchema,
  statementDetailSchema,
  statementAdminCommandSchema,
  statementMyCommandSchema,
  statementReviseSchema,
  statementTotals,
  type StatementDTO,
  type StatementLine,
  type StatementProjection,
  type StatementPreviewDTO,
  type StatementPeriodInput,
  type StatementGenerateInput,
  type StatementCommandInput,
  type StatementReviseInput,
  type StatementEvent,
} from "../shared/miban-settlement-statements";
const fail = (
  message = "周期单基础设施或证据不可用，已安全停止；不是空账本"
): never => {
  throw new TRPCError({ code: "PRECONDITION_FAILED", message });
};
const forbidden = (): never => {
  throw new TRPCError({
    code: "FORBIDDEN",
    message: "当前本人或商家作用域无此周期单权限",
  });
};
const conflict = (
  message = "周期单版本或来源已变化，请刷新核对；输入应保留"
): never => {
  throw new TRPCError({ code: "CONFLICT", message });
};
const bad = (message: string): never => {
  throw new TRPCError({ code: "BAD_REQUEST", message });
};
const parse = <T>(v: any): T => (typeof v === "string" ? JSON.parse(v) : v);
const digest = (v: unknown) =>
  createHash("sha256")
    .update(
      JSON.stringify(v, (_k, value) => {
        if (value === null || typeof value !== "object" || Array.isArray(value))
          return value;
        const sorted: Record<string, unknown> = Object.create(null);
        for (const k of Object.keys(value).sort()) sorted[k] = value[k];
        return sorted;
      })
    )
    .digest("hex");
const defaultFactory: SettlementConnectionFactory = async () => {
  if (process.env.NETWORK_FAIL_CLOSED === "1") fail();
  const db = await import("./db");
  return db.getDbTransactionConnection();
};
async function rows(
  db: SettlementSqlExecutor,
  sql: string,
  p: any[] = []
): Promise<any[]> {
  try {
    const [r] = await db.execute(sql, p);
    if (!Array.isArray(r)) fail();
    return r;
  } catch (e: any) {
    if ((e?.code ?? e?.cause?.code) === "ER_NO_SUCH_TABLE") fail();
    throw e;
  }
}
async function useConnection<T>(
  factory: SettlementConnectionFactory,
  work: (db: SettlementConnection) => Promise<T>
): Promise<T> {
  const db = await factory();
  if (!db) return fail();
  try {
    return await work(db);
  } finally {
    if (db.release) db.release();
    else await db.end?.();
  }
}
async function tx<T>(
  factory: SettlementConnectionFactory,
  work: (db: SettlementSqlExecutor) => Promise<T>
): Promise<T> {
  return useConnection(factory, async db => {
    await db.beginTransaction();
    let committing = false;
    try {
      const out = await work(db);
      committing = true;
      await db.commit();
      return out;
    } catch (e) {
      try {
        await db.rollback();
      } catch {
        fail("事务回滚结果不确定，请平台核对；未返回成功且不得自动重投");
      }
      if (committing)
        fail("事务提交结果不确定，请平台核对；未返回成功且不得自动重投");
      if (((e as any)?.code ?? (e as any)?.cause?.code) === "ER_NO_SUCH_TABLE")
        fail();
      throw e;
    }
  });
}
export async function ensureMibanSettlementStatementsInfrastructure(
  factory: SettlementConnectionFactory = defaultFactory
): Promise<void> {
  await useConnection(factory, async db => {
    for (const ddl of [...MIBAN_SETTLEMENT_STATEMENTS_DDL, ...MIBAN_D25_DDL])
      await db.execute(ddl, []);
  });
}
/** Parent owns authorization and original order lock. No DDL/connection/write. */
export async function assertMibanStatementOrderDeletableInTransaction(
  db: SettlementSqlExecutor,
  orderId: string | number
): Promise<void> {
  if (!/^[1-9]\d{0,19}$/.test(String(orderId))) bad("订单编号无效");
  const evidence = await rows(
    db,
    "SELECT order_id,statement_id FROM miban_settlement_statement_orders WHERE order_id=? FOR SHARE",
    [String(orderId)]
  );
  if (evidence.length) fail("订单已纳入冻结周期对账单，禁止硬删除证据");
}
export type StatementProjectionReader = (
  db: SettlementSqlExecutor,
  input: {
    actor: SettlementActor;
    supplierId: number;
    orderId: string;
    administrator: boolean;
    now: number;
  }
) => Promise<StatementProjection>;
export interface StatementDependencies {
  connection?: SettlementConnectionFactory;
  ensureInfrastructure?: () => Promise<void>;
  now?: () => number;
  projection?: StatementProjectionReader;
}
const lineOf = (p: StatementProjection): StatementLine => ({
  orderId: p.orderId,
  ledgerId: p.ledgerId,
  orderNo: p.detail.orderNo,
  sourceDigest: p.sourceDigest,
  classification: p.classification,
  assets: p.detail.assets,
  reviewReasons: p.detail.reviewReasons,
  recoveryAssets: p.detail.recoveryAssets,
  paymentEvidence: p.financialEvidence,
  rule: p.detail.rule,
  externalPayment: p.detail.externalPayment,
});
async function authorize(
  db: SettlementSqlExecutor,
  actor: SettlementActor,
  supplierId: number,
  administrator: boolean
) {
  const current = await readCurrentMibanActor(db, actor);
  if (administrator && current.role !== "super_admin") forbidden();
  const [supplier] = await rows(
    db,
    "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE",
    [supplierId]
  );
  if (Number(supplier?.active) !== 1) forbidden();
  if (!administrator) {
    const [member] = await rows(
      db,
      "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE",
      [supplierId, actor.id]
    );
    if (Number(member?.active) !== 1) forbidden();
    await authorizeMibanD10ServiceInTransaction(db, actor, String(supplierId), "settlement");
    await assertD11CapabilityInTransaction(db, actor, String(supplierId), "financeConfirm");
  }
}
export function createMibanSettlementStatementsService(
  deps: StatementDependencies = {}
) {
  const factory = deps.connection ?? defaultFactory,
    now = deps.now ?? Date.now,
    project = deps.projection ?? readMibanSettlementProjectionInTransaction;
  const ensure =
    deps.ensureInfrastructure ??
    (() => readyD08Statements(factory));
  async function preflight(
    actor: SettlementActor,
    supplierId: number,
    administrator: boolean
  ) {
    await tx(factory, db => authorize(db, actor, supplierId, administrator));
    await ensure();
  }
  async function candidates(
    db: SettlementSqlExecutor,
    input: StatementPeriodInput
  ): Promise<any[]> {
    const result = await rows(
      db,
      "SELECT o.id,UNIX_TIMESTAMP(o.createdAt)*1000 AS order_created_at_ms FROM miban_orders o JOIN miban_supplier_order_scope s ON s.order_id=o.id WHERE s.supplier_id=? AND s.source='new_order' AND UNIX_TIMESTAMP(o.createdAt)*1000>=? AND UNIX_TIMESTAMP(o.createdAt)*1000<? ORDER BY o.id ASC LIMIT 501",
      [input.supplierId, input.startAt, input.endAt]
    );
    if (result.length > 500) bad("周期候选超过500单，请缩短周期；不会截断出单");
    return result;
  }
  async function previewIn(
    db: SettlementSqlExecutor,
    actor: SettlementActor,
    input: StatementPeriodInput
  ): Promise<StatementPreviewDTO> {
    if (input.endAt > now()) bad("周期结束不得在未来，请明确已结束范围");
    const asOf = now(),
      lines: StatementLine[] = [];
    for (const c of await candidates(db, input)) {
      if (!Number.isSafeInteger(Number(c.order_created_at_ms)))
        fail("原订单时刻不可可靠解释");
      const p = await project(db, {
        actor,
        supplierId: input.supplierId,
        orderId: String(c.id),
        administrator: true,
        now: asOf,
      });
      if (p.orderCreatedAt < input.startAt || p.orderCreatedAt >= input.endAt)
        conflict();
      lines.push(lineOf(p));
    }
    if (!lines.length) bad("所选周期没有可归属订单；不会生成假零余额单");
    const period = {
      supplierId: input.supplierId,
      startAt: input.startAt,
      endAt: input.endAt,
    };
    const totals = statementTotals(lines);
    return {
      ...period,
      asOf,
      lines,
      totals,
      contentHash: digest({ ...period, asOf, lines, totals }),
    };
  }
  async function hint(
    db: SettlementSqlExecutor,
    supplierId: number,
    id: string
  ) {
    const [h] = await rows(
      db,
      "SELECT * FROM miban_settlement_statements WHERE supplier_id=? AND id=?",
      [supplierId, id]
    );
    if (!h) forbidden();
    return h;
  }
  async function frozen(
    db: SettlementSqlExecutor,
    h: any
  ): Promise<StatementPreviewDTO> {
    const [r] = await rows(
      db,
      "SELECT * FROM miban_settlement_statement_revisions WHERE statement_id=? AND revision=?",
      [h.id, h.revision]
    );
    if (!r || r.content_hash !== h.content_hash) fail("周期冻结修订证据不一致");
    const s = parse<StatementPreviewDTO>(r.snapshot_json);
    if (
      digest({
        supplierId: s.supplierId,
        startAt: s.startAt,
        endAt: s.endAt,
        asOf: s.asOf,
        lines: s.lines,
        totals: s.totals,
      }) !== h.content_hash
    )
      fail("周期冻结内容摘要不一致");
    return s;
  }
  async function sourceCheck(
    db: SettlementSqlExecutor,
    actor: SettlementActor,
    s: any,
    administrator: boolean
  ): Promise<{ current: boolean; projections: StatementProjection[] }> {
    let current = true;
    const projections: StatementProjection[] = [];
    // Locks remain actor/member -> ascending orders/aftersale/evidence/ledger -> statement/event.
    for (const line of s.lines) {
      const p = await project(db, {
        actor,
        supplierId: s.supplierId,
        orderId: line.orderId,
        administrator,
        now: s.asOf,
      });
      projections.push(p);
      if (p.sourceDigest !== line.sourceDigest) current = false;
    }
    const cs = await candidates(db, s);
    if (
      digest(cs.map(c => String(c.id))) !==
      digest(s.lines.map((l: StatementLine) => l.orderId))
    )
      current = false;
    return { current, projections };
  }
  async function locked(
    db: SettlementSqlExecutor,
    actor: SettlementActor,
    input: { supplierId: number; id: string },
    administrator: boolean
  ) {
    await authorize(db, actor, input.supplierId, administrator);
    const initial = await hint(db, input.supplierId, input.id),
      snapshot = await frozen(db, initial);
    if (!administrator) for (const line of snapshot.lines) await authorizeMibanD10ServiceInTransaction(db, actor, String(input.supplierId), "settlement", line.orderId);
    const checked = await sourceCheck(db, actor, snapshot, administrator);
    const sourceCurrent = checked.current;
    const [header] = await rows(
      db,
      "SELECT * FROM miban_settlement_statements WHERE supplier_id=? AND id=? FOR UPDATE",
      [input.supplierId, input.id]
    );
    if (
      !header ||
      Number(header.revision) !== Number(initial.revision) ||
      header.content_hash !== initial.content_hash
    )
      conflict();
    return { header, snapshot, sourceCurrent, projections: checked.projections };
  }
  async function dto(
    db: SettlementSqlExecutor,
    h: any,
    s: StatementPreviewDTO,
    sourceCurrent: boolean,
    readOnly = false
  ): Promise<StatementDTO> {
    const es = await rows(
      db,
      "SELECT event_json,revision,statement_version FROM miban_settlement_statement_events WHERE statement_id=? ORDER BY statement_version,event_key",
      [h.id]
    );
    const platformConfirmedBy =
        h.platform_actor == null ? null : Number(h.platform_actor),
      supplierConfirmedBy =
        h.supplier_actor == null ? null : Number(h.supplier_actor),
      openDispute = Number(h.open_dispute) === 1;
    return {
      ...s,
      id: String(h.id),
      revision: Number(h.revision),
      version: Number(h.version),
      contentHash: h.content_hash,
      sourceCurrent,
      platformConfirmedBy,
      supplierConfirmedBy,
      openDispute,
      status: !sourceCurrent
        ? "source_changed"
        : openDispute
          ? "disputed"
          : platformConfirmedBy != null && supplierConfirmedBy != null
            ? "aligned"
            : "awaiting_confirmation",
      events: es.map(e => ({ ...parse<StatementEvent>(e.event_json), revision: Number(e.revision), version: Number(e.statement_version) })),
      readOnly,
      label: "周期对账单／非付款凭证；无自动打款、提现或扣回",
    };
  }
  async function event(
    db: SettlementSqlExecutor,
    key: string,
    input: unknown,
    h: any,
    action: string,
    actor: SettlementActor,
    note: string,
    evidenceReference: string,
    lineOrderId: string | undefined,
    response: StatementDTO
  ) {
    const e: StatementEvent = {
      action,
      actorId: actor.id,
      note,
      evidenceReference,
      lineOrderId: lineOrderId ?? null,
      createdAt: now(),
    };
    await db.execute(
      "INSERT INTO miban_settlement_statement_events (event_key,statement_id,revision,statement_version,actor_id,action,input_hash,event_json,response_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
      [
        key,
        h.id,
        h.revision,
        h.version,
        actor.id,
        action,
        digest(input),
        JSON.stringify(e),
        JSON.stringify(response),
        e.createdAt,
      ]
    );
    response.events.push(e);
  }
  async function replay(
    db: SettlementSqlExecutor,
    key: string,
    input: unknown
  ): Promise<any | null> {
    const [e] = await rows(
      db,
      "SELECT * FROM miban_settlement_statement_events WHERE event_key=? FOR UPDATE",
      [key]
    );
    if (e && e.input_hash !== digest(input))
      conflict("同一UUID已用于不同内容，核对后使用新请求");
    return e ?? null;
  }
  const requestKey = (actor: SettlementActor, uuid: string) =>
    `request:${actor.id}:${uuid}`;
  async function detail(
    actor: SettlementActor,
    raw: any,
    administrator: boolean
  ) {
    const input = statementDetailSchema.parse(raw);
    return tx(factory, async db => {
      const a = await locked(db, actor, input, administrator);
      return dto(db, a.header, a.snapshot, a.sourceCurrent);
    });
  }
  async function list(
    actor: SettlementActor,
    raw: any,
    administrator: boolean
  ) {
    const input = statementListSchema.parse(raw);
    return tx(factory, async db => {
      await authorize(db, actor, input.supplierId, administrator);
      let hs = await rows(
        db,
        `SELECT * FROM miban_settlement_statements WHERE supplier_id=?${input.cursor ? " AND id>?" : ""} ORDER BY id ASC LIMIT ?`,
        input.cursor
          ? [input.supplierId, input.cursor, input.limit + 1]
          : [input.supplierId, input.limit + 1]
      );
      if (!administrator) {
        const scoped = [];
        for (const header of hs) {
          const snapshot = await frozen(db, header);
          try {
            for (const line of snapshot.lines) await authorizeMibanD10ServiceInTransaction(db, actor, String(input.supplierId), "settlement", line.orderId);
            scoped.push(header);
          } catch (error) { if (!(error instanceof TRPCError) || error.code !== "FORBIDDEN") throw error; }
        }
        // Do not paginate through unowned statement metadata.
        if (scoped.length !== hs.length) forbidden();
        hs = scoped;
      }
      return {
        items: hs
          .slice(0, input.limit)
          .map(h => ({
            id: String(h.id),
            supplierId: Number(h.supplier_id),
            startAt: Number(h.start_at),
            endAt: Number(h.end_at),
            revision: Number(h.revision),
            version: Number(h.version),
            contentHash: h.content_hash,
            label: "冻结周期单；状态须详情核对来源",
          })),
        nextCursor:
          hs.length > input.limit ? String(hs[input.limit - 1].id) : null,
      };
    });
  }
  async function generate(actor: SettlementActor, raw: StatementGenerateInput) {
    const input = statementGenerateSchema.parse(raw);
    await preflight(actor, input.supplierId, true);
    return tx(factory, async db => {
      await authorize(db, actor, input.supplierId, true);
      const key = requestKey(actor, input.requestId),
        body = { operation: "generate", ...input };
      const [initialEvent] = await rows(
        db,
        "SELECT statement_id FROM miban_settlement_statement_events WHERE event_key=?",
        [key]
      );
      if (initialEvent) {
        const a = await locked(
          db,
          actor,
          { supplierId: input.supplierId, id: initialEvent.statement_id },
          true
        );
        await replay(db, key, body);
        return dto(db, a.header, a.snapshot, a.sourceCurrent);
      }
      const snapshot = await previewIn(db, actor, input);
      const overlaps = await rows(
        db,
        "SELECT id FROM miban_settlement_statements WHERE supplier_id=? AND start_at<? AND end_at>? FOR UPDATE",
        [input.supplierId, input.endAt, input.startAt]
      );
      if (overlaps.length)
        conflict("周期与已发布单重叠，请修订原单，不能重复应结");
      await replay(db, key, body);
      const id = (
        BigInt("0x" + randomUUID().replace(/-/g, "").slice(0, 16)) + BigInt(1)
      ).toString();
      const h = {
        id,
        supplier_id: input.supplierId,
        start_at: input.startAt,
        end_at: input.endAt,
        revision: 1,
        version: 1,
        content_hash: snapshot.contentHash,
        platform_actor: null,
        supplier_actor: null,
        open_dispute: 0,
      };
      await db.execute(
        "INSERT INTO miban_settlement_statements (id,supplier_id,start_at,end_at,revision,version,content_hash,platform_actor,supplier_actor,open_dispute,created_at) VALUES (?,?,?,?,1,1,?,NULL,NULL,0,?)",
        [
          id,
          input.supplierId,
          input.startAt,
          input.endAt,
          snapshot.contentHash,
          now(),
        ]
      );
      for (const l of snapshot.lines)
        await db.execute(
          "INSERT INTO miban_settlement_statement_orders (order_id,supplier_id,statement_id) VALUES (?,?,?)",
          [l.orderId, input.supplierId, id]
        );
      await db.execute(
        "INSERT INTO miban_settlement_statement_revisions (statement_id,revision,as_of,content_hash,snapshot_json) VALUES (?,1,?,?,?)",
        [id, snapshot.asOf, snapshot.contentHash, JSON.stringify(snapshot)]
      );
      const response = await dto(db, h, snapshot, true);
      await event(
        db,
        key,
        body,
        h,
        "generate",
        actor,
        "平台发布冻结周期单，尚未双方确认",
        "单据冻结摘要",
        undefined,
        response
      );
      return response;
    });
  }
  async function command(
    actor: SettlementActor,
    raw: StatementCommandInput,
    administrator: boolean
  ) {
    const input = administrator
      ? statementAdminCommandSchema.parse(raw)
      : statementMyCommandSchema.parse(raw);
    await preflight(actor, input.supplierId, administrator);
    return tx(factory, async db => {
      const a = await locked(db, actor, input, administrator),
        h = a.header,
        key = requestKey(actor, input.requestId),
        body = {
          operation: administrator ? "admin_command" : "my_command",
          ...input,
        };
      const previous = await replay(db, key, body);
      if (previous) return dto(db, h, a.snapshot, a.sourceCurrent);
      if (
        Number(h.revision) !== input.expectedRevision ||
        Number(h.version) !== input.expectedVersion ||
        h.content_hash !== input.expectedContentHash
      )
        conflict();
      if (!a.sourceCurrent && input.action !== "register_evidence")
        conflict("付款/退款/售后/归属来源已变化，必须新修订，不可沿用确认");
      if (
        input.lineOrderId &&
        !a.snapshot.lines.some(l => l.orderId === input.lineOrderId)
      )
        forbidden();
      if (input.action === "confirm") {
        if (Number(h.open_dispute) === 1) conflict("仍有异议，不能确认对齐");
        if (a.snapshot.lines.some(l => l.classification === "needs_review"))
          fail("单内缺证待核对，不能以双方确认豁免原币证据");
        const other = administrator ? h.supplier_actor : h.platform_actor;
        if (other != null && Number(other) === actor.id) forbidden();
        if (administrator) h.platform_actor = actor.id;
        else h.supplier_actor = actor.id;
      } else if (input.action === "dispute") {
        h.open_dispute = 1;
        h.platform_actor = null;
        h.supplier_actor = null;
      } else if (input.action === "respond") {
        if (Number(h.open_dispute) !== 1) bad("没有待处理异议");
        h.open_dispute = 0;
        h.platform_actor = null;
        h.supplier_actor = null;
      }
      const [r] = await db.execute(
        "UPDATE miban_settlement_statements SET version=version+1,platform_actor=?,supplier_actor=?,open_dispute=? WHERE id=? AND revision=? AND version=? AND content_hash=?",
        [
          h.platform_actor,
          h.supplier_actor,
          h.open_dispute,
          h.id,
          input.expectedRevision,
          input.expectedVersion,
          input.expectedContentHash,
        ]
      );
      if (Number(r.affectedRows) !== 1) conflict();
      h.version = Number(h.version) + 1;
      const response = await dto(db, h, a.snapshot, a.sourceCurrent);
      await event(
        db,
        key,
        body,
        h,
        input.action,
        actor,
        input.note,
        input.evidenceReference,
        input.lineOrderId,
        response
      );
      return response;
    });
  }
  async function revise(actor: SettlementActor, raw: StatementReviseInput) {
    const input = statementReviseSchema.parse(raw);
    await preflight(actor, input.supplierId, true);
    return tx(factory, async db => {
      const a = await locked(db, actor, input, true),
        h = a.header,
        key = requestKey(actor, input.requestId),
        body = { operation: "revise", ...input };
      const previous = await replay(db, key, body);
      if (previous) return dto(db, h, a.snapshot, a.sourceCurrent);
      if (
        Number(h.revision) !== input.expectedRevision ||
        Number(h.version) !== input.expectedVersion ||
        h.content_hash !== input.expectedContentHash
      )
        conflict();
      const snapshot = await previewIn(db, actor, {
          supplierId: input.supplierId,
          startAt: Number(h.start_at),
          endAt: Number(h.end_at),
        }),
        revision = Number(h.revision) + 1;
      const oldOrderIds = a.snapshot.lines.map(l => l.orderId);
      for (const id of oldOrderIds)
        if (!snapshot.lines.some(l => l.orderId === id))
          fail("原冻结订单归属已变化，禁止删除证据；请平台核对");
      for (const l of snapshot.lines)
        if (!oldOrderIds.includes(l.orderId))
          await db.execute(
            "INSERT INTO miban_settlement_statement_orders (order_id,supplier_id,statement_id) VALUES (?,?,?)",
            [l.orderId, input.supplierId, h.id]
          );
      await db.execute(
        "INSERT INTO miban_settlement_statement_revisions (statement_id,revision,as_of,content_hash,snapshot_json) VALUES (?,?,?,?,?)",
        [
          h.id,
          revision,
          snapshot.asOf,
          snapshot.contentHash,
          JSON.stringify(snapshot),
        ]
      );
      const [r] = await db.execute(
        "UPDATE miban_settlement_statements SET revision=?,version=version+1,content_hash=?,platform_actor=NULL,supplier_actor=NULL,open_dispute=0 WHERE id=? AND revision=? AND version=? AND content_hash=?",
        [
          revision,
          snapshot.contentHash,
          h.id,
          input.expectedRevision,
          input.expectedVersion,
          input.expectedContentHash,
        ]
      );
      if (Number(r.affectedRows) !== 1) conflict();
      Object.assign(h, {
        revision,
        version: Number(h.version) + 1,
        content_hash: snapshot.contentHash,
        platform_actor: null,
        supplier_actor: null,
        open_dispute: 0,
      });
      const response = await dto(db, h, snapshot, true);
      await event(
        db,
        key,
        body,
        h,
        "revise",
        actor,
        input.note,
        input.evidenceReference,
        input.lineOrderId,
        response
      );
      return response;
    });
  }
  async function d25List(actor: SettlementActor, raw: unknown, administrator: boolean) {
    const input = d25WorklistSchema.parse(raw);
    return tx(factory, async db => {
      const a = await locked(db, actor, input, administrator);
      const statement = await dto(db, a.header, a.snapshot, a.sourceCurrent);
      return readD25WorklistInTransaction(db, actor, statement, administrator, now());
    });
  }
  async function d25Command(actor: SettlementActor, raw: D25Command, administrator: boolean) {
    const input = d25CommandSchema.parse(raw);
    await preflight(actor, input.supplierId, administrator);
    return tx(factory, async db => {
      const a = await locked(db, actor, input, administrator);
      const statement = await dto(db, a.header, a.snapshot, a.sourceCurrent);
      return commandD25InTransaction(db, actor, statement, input, administrator, now());
    });
  }
  async function exportCsv(
    actor: SettlementActor,
    raw: any,
    administrator: boolean
  ) {
    const input = d26StatementExportSchema.parse(raw);
    const evidence = await tx(factory, async db => {
      await authorize(db, actor, input.supplierId, administrator);
      if (!administrator) await assertD11CapabilityInTransaction(db, actor, String(input.supplierId), "export");
      const a = await locked(db, actor, input, administrator);
      return { dto: await dto(db, a.header, a.snapshot, a.sourceCurrent), current: a.projections };
    });
    return d26StatementExport(evidence.dto, evidence.current, input.format);
  }
  return {
    d24ReadInTransaction: (db: SettlementSqlExecutor, actor: SettlementActor, input: { supplierId: number; id: string }, administrator: boolean) => locked(db, actor, input, administrator).then(a => dto(db, a.header, a.snapshot, a.sourceCurrent)),
    requestResult: (actor: SettlementActor, raw: unknown) => {
      const q = d03StatementResultSchema.parse(raw);
      const administrator = q.operation !== "command" || statementAdminCommandSchema.safeParse(q.originalInput).success;
      const input = q.operation === "generate" ? statementGenerateSchema.parse(q.originalInput)
        : q.operation === "revise" ? statementReviseSchema.parse(q.originalInput)
        : administrator ? statementAdminCommandSchema.parse(q.originalInput) : statementMyCommandSchema.parse(q.originalInput);
      if (input.requestId !== q.requestId || input.supplierId !== q.supplierId) bad("原UUID与输入作用域不符");
      return tx(factory, async db => {
        await authorize(db, actor, q.supplierId, administrator);
        const [record] = await rows(db, "SELECT * FROM miban_settlement_statement_events WHERE event_key=? FOR UPDATE", [requestKey(actor, q.requestId)]);
        if (!record) return d03Unconfirmed(q.requestId);
        const a = await locked(db, actor, { supplierId: q.supplierId, id: String(record.statement_id) }, administrator);
        const body = q.operation === "generate" ? { operation: "generate", ...input } : q.operation === "revise" ? { operation: "revise", ...input } : { operation: administrator ? "admin_command" : "my_command", ...input };
        await replay(db, requestKey(actor, q.requestId), body);
        return { ...d03Confirmed(q.requestId, parse(record.response_json)), current: await dto(db, a.header, a.snapshot, a.sourceCurrent) };
      });
    },
    adminPreview: async (actor: SettlementActor, raw: StatementPeriodInput) => {
      const input = statementPeriodSchema.parse(raw);
      return tx(factory, async db => {
        await authorize(db, actor, input.supplierId, true);
        return previewIn(db, actor, input);
      });
    },
    adminGenerate: generate,
    d25List,
    d25Command,
    adminList: (actor: SettlementActor, raw: any) => list(actor, raw, true),
    myList: (actor: SettlementActor, raw: any) => list(actor, raw, false),
    adminDetail: (actor: SettlementActor, raw: any) => detail(actor, raw, true),
    myDetail: (actor: SettlementActor, raw: any) => detail(actor, raw, false),
    adminCommand: (actor: SettlementActor, raw: StatementCommandInput) =>
      command(actor, raw, true),
    myCommand: (actor: SettlementActor, raw: StatementCommandInput) =>
      command(actor, raw, false),
    adminRevise: revise,
    adminExport: (actor: SettlementActor, raw: any) =>
      exportCsv(actor, raw, true),
    myExport: (actor: SettlementActor, raw: any) =>
      exportCsv(actor, raw, false),
  };
}
export function createMibanSettlementStatementsRouter(
  deps: StatementDependencies = {}
) {
  const s = createMibanSettlementStatementsService(deps);
  return router({
    ...createD25Procedures(s),
    requestResult: mibanProtectedProcedure.input(d03StatementResultSchema).query(({ ctx, input }) => s.requestResult(ctx.user, input)),
    adminPreview: mibanProtectedProcedure
      .input(statementPeriodSchema)
      .query(({ ctx, input }) => s.adminPreview(ctx.user, input)),
    adminGenerate: mibanProtectedProcedure
      .input(statementGenerateSchema)
      .mutation(({ ctx, input }) => s.adminGenerate(ctx.user, input)),
    adminList: mibanProtectedProcedure
      .input(statementListSchema)
      .query(({ ctx, input }) => s.adminList(ctx.user, input)),
    myList: mibanProtectedProcedure
      .input(statementListSchema)
      .query(({ ctx, input }) => s.myList(ctx.user, input)),
    adminDetail: mibanProtectedProcedure
      .input(statementDetailSchema)
      .query(({ ctx, input }) => s.adminDetail(ctx.user, input)),
    myDetail: mibanProtectedProcedure
      .input(statementDetailSchema)
      .query(({ ctx, input }) => s.myDetail(ctx.user, input)),
    adminCommand: mibanProtectedProcedure
      .input(statementAdminCommandSchema)
      .mutation(({ ctx, input }) => s.adminCommand(ctx.user, input)),
    myCommand: mibanProtectedProcedure
      .input(statementMyCommandSchema)
      .mutation(({ ctx, input }) => s.myCommand(ctx.user, input)),
    adminRevise: mibanProtectedProcedure
      .input(statementReviseSchema)
      .mutation(({ ctx, input }) => s.adminRevise(ctx.user, input)),
    adminExport: mibanProtectedProcedure
      .input(d26StatementExportSchema)
      .query(({ ctx, input }) => s.adminExport(ctx.user, input)),
    myExport: mibanProtectedProcedure
      .input(d26StatementExportSchema)
      .query(({ ctx, input }) => s.myExport(ctx.user, input)),
  });
}
export const mibanSettlementStatementsRouter =
  createMibanSettlementStatementsRouter();
/** Type-only frontend scope while parent owns AppRouter registration. Same runtime namespace. */
export function createMibanSettlementStatementsFeatureRoot(
  deps: StatementDependencies = {}
) {
  return router({
    mibanSettlementStatements: createMibanSettlementStatementsRouter(deps),
  });
}
export type MibanSettlementStatementsFeatureRoot = ReturnType<
  typeof createMibanSettlementStatementsFeatureRoot
>;

/** D24 same-executor reader: reuses current actor/member, every original source lock, frozen digest and statement lock. No DDL, transaction or writes. */
export async function readMibanD24StatementInTransaction(db: SettlementSqlExecutor, actor: SettlementActor, input: { supplierId: number; id: string }, administrator: boolean): Promise<StatementDTO> {
  return createMibanSettlementStatementsService().d24ReadInTransaction(db, actor, input, administrator);
}
