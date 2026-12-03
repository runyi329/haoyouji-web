import { isMibanD32SettledComplaintInTransaction } from "./miban-architecture-d32-communication";
import { assertD11CapabilityInTransaction, readD11CapabilitiesInTransaction } from "./miban-architecture-d11-capabilities";
import { authorizeMibanD10ServiceInTransaction, filterMibanD10ServiceOrdersInTransaction } from "./miban-architecture-d10";
import { hasOpenMibanAftersaleItemsInTransaction } from "./miban-aftersale-items";
import { readyD08Aftersale, readyD08Phase2 } from "./miban-architecture-d08-runtime";
import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbTransactionConnection } from "./db";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { ensureMibanPlatformPhase2Infrastructure, syncMibanOrderOperationsInTransaction } from "./miban-platform-phase2-hooks";
import { recordMibanRefundExecutionFailure } from "./miban-operations";
import {
  fundingUnits,
  withGlobalWalletTransaction,
  readMibanTransactionFailureProof, rememberMibanTransactionFailureProof,
} from "./wallet-funding-guard";
import {
  cancelMibanOrderWithWalletRefund,
  readMibanOrderWalletPayments,
  mibanWalletPaymentSalesValue,
  verifyMibanOrderRefundEntriesInTransaction,
} from "./miban-wallet-payment-service";
import { restoreMibanBenefitsForCancelledOrder } from "./miban-benefits";
import { bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import { restockMibanLimitedOrderInTransaction } from "./miban-inventory-safety";
import { recordMibanRestockedOrderAuditInTransaction } from "./miban-platform-phase3-stock-audit";
import { voidMibanAfGiftForCancelledOrderInTransaction } from "./miban-af-gift";
import { MIBAN_AFTERSALE_DDL } from "./miban-aftersale-schema";
import { ensureMibanD21Infrastructure, freezeMibanD21CancellationPolicyInTransaction } from "./miban-architecture-d21";
import {
  mibanAftersaleSubmitSchema,
  mibanAftersaleProcessSchema,
  mibanAftersaleEscalateSchema,
  mibanAftersaleSupplierSchema,
  MIBAN_REFUNDABLE_ORDER_STATUSES,
  type MibanAftersaleDTO,
  type MibanAftersaleSubmit,
  type MibanAftersaleProcess,
  type MibanAftersaleEscalate,
} from "../shared/miban-aftersale";
import {
  normalizeMibanPaymentAssetCode,
  type MibanPaymentDeduction,
} from "../shared/miban-wallet-payment";

export interface AftersaleSqlExecutor {
  execute(sql: string, values?: any[]): Promise<any>;
}
export interface AftersaleConnection extends AftersaleSqlExecutor {
  beginTransaction(): Promise<any>;
  commit(): Promise<any>;
  rollback(): Promise<any>;
  release?: () => void;
  end?: () => Promise<any>;
}
export type AftersaleActor = { id: number; role?: string };
export type AftersaleConnectionFactory =
  () => Promise<AftersaleConnection | null>;
const defaultConnection: AftersaleConnectionFactory = async () =>
  await getDbTransactionConnection();
const missingTable = (error: any) =>
  (error?.code ?? error?.cause?.code) === "ER_NO_SUCH_TABLE";
const forbidden = (): never => {
  throw new TRPCError({ code: "FORBIDDEN", message: "无此订单或售后处理权限" });
};
const bad = (message: string): never => {
  throw new TRPCError({ code: "BAD_REQUEST", message });
};
const conflict = (): never => {
  throw new TRPCError({
    code: "CONFLICT",
    message: "售后状态或版本已变化，请刷新后重试",
  });
};
const unavailable = (): never => {
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "售后争议保护尚未就绪，已停止订单操作，请联系平台",
  });
};
async function rows(
  db: AftersaleSqlExecutor,
  sql: string,
  values: any[] = []
): Promise<any[]> {
  const [result] = await db.execute(sql, values);
  if (!Array.isArray(result)) throw new Error("售后读取结果异常");
  return result;
}
async function close(db: AftersaleConnection) {
  if (db.release) db.release();
  else await db.end?.();
}
async function connection<T>(
  factory: AftersaleConnectionFactory,
  work: (db: AftersaleConnection) => Promise<T>
): Promise<T> {
  const db = await factory();
  if (!db)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "数据库不可用，已停止售后操作",
    });
  let failed:unknown;
  try { return await work(db); } catch(e) {failed=e;throw e;}
  finally {let released=false;try{await close(db);released=true;}catch(releaseError){if(!failed)throw releaseError;}finally{if(failed){const proof=readMibanTransactionFailureProof(failed);if(proof)rememberMibanTransactionFailureProof(failed,{...proof,releaseConfirmed:released});}}}

}
async function transaction<T>(
  factory: AftersaleConnectionFactory,
  work: (db: AftersaleSqlExecutor) => Promise<T>
): Promise<T> {
  return connection(factory, async db => {
    let commitAttempted=false; let failed:unknown; let rollbackConfirmed=false;
    try {
      await db.beginTransaction();
      const value = await work(db);
      commitAttempted=true;
      await db.commit();
      return value;
    } catch (error) {
      failed=error;
      try {
        await db.rollback(); rollbackConfirmed=true;
      } catch {
        /* Preserve original error. */
      }
      throw error;
    } finally {if(failed)rememberMibanTransactionFailureProof(failed,{rollbackConfirmed,commitAttempted,releaseConfirmed:false});}
  });
}
let infrastructure: Promise<void> | null = null;
/** Explicit mutation preparation only. Never call from a query or inside a physical wallet transaction. */
export async function ensureMibanAftersaleInfrastructure(
  factory: AftersaleConnectionFactory = defaultConnection
): Promise<void> {
  const prepare = () =>
    connection(factory, async db => {
      for (const ddl of MIBAN_AFTERSALE_DDL) await db.execute(ddl, []);
    });
  if (factory !== defaultConnection) {
    await prepare();
    return;
  }
  if (!infrastructure)
    infrastructure = prepare().catch(error => {
      infrastructure = null;
      throw error;
    });
  await infrastructure;
}

/** Caller MUST hold the current order row lock. No DDL, wallet lock, or merchant lock here. */
export async function hasOpenMibanAftersale(
  db: AftersaleSqlExecutor,
  orderId: number
): Promise<boolean> {
  if (!Number.isSafeInteger(orderId) || orderId <= 0) bad("订单编号无效");
  let current: any[];
  try {
    current = await rows(
      db,
      "SELECT id,type,status,refund_status,user_id,order_id,supplier_id,version,active_order_id,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE",
      [orderId]
    );
  } catch (error) {
    if (missingTable(error)) unavailable();
    throw error;
  }
  // Unknown/corrupt states are disputes too. Only explicitly rejected or proven-refunded cases are closed.
  let open=false;
  for(const row of current){if(row.status==="rejected")continue;if(row.status==="settled"&&await isMibanD32SettledComplaintInTransaction(db,row))continue;if(!hasRefundProof(row)){open=true;continue;}
    try{if(!await verifyMibanOrderRefundEntriesInTransaction(db,orderId,Number(row.user_id),refundSnapshot(row)))open=true;}
    catch(e){if(missingTable(e))open=true;else throw e;}
  }
  let legacy: any[] = [];
  try {
    legacy = await rows(
      db,
      "SELECT id,status FROM miban_aftersale_requests WHERE order_id=? ORDER BY id FOR UPDATE",
      [orderId]
    );
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
  // Old completed/approved is NOT proof of money settlement. Keep protected pending platform review.
  return open || legacy.some(row => row.status !== "rejected");
}
export async function assertMibanOrderNoOpenAftersale(
  db: AftersaleSqlExecutor,
  orderId: number
): Promise<void> {
  if (await hasOpenMibanAftersale(db, orderId) || await hasOpenMibanAftersaleItemsInTransaction(db, orderId))
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "订单存在售后争议，请先由买家或平台处理",
    });
}

const json = <T>(value: any): T =>
  typeof value === "string" ? JSON.parse(value) : value;
const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const isOpen = (row: any) =>
  ["pending", "replied", "escalated"].includes(row.status);
function refundSnapshot(row: any): MibanPaymentDeduction[] {
  const saved =
    row.wallet_payments_json == null
      ? []
      : json<MibanPaymentDeduction[]>(row.wallet_payments_json);
  if (!Array.isArray(saved)) throw new Error("售后退款快照异常");
  const codes = new Set<string>();
  for (const payment of saved) {
    const code = normalizeMibanPaymentAssetCode(payment.assetCode);
    if (
      codes.has(code) ||
      typeof payment.amount !== "string" ||
      fundingUnits(payment.amount) <= BigInt(0) ||
      [payment.priceCny, payment.priceUsdt, payment.cnyValue].some(
        value => typeof value !== "string" || fundingUnits(value) < BigInt(0)
      )
    ) {
      throw new Error("售后原币退款证据异常，已停止操作");
    }
    codes.add(code);
  }
  return saved;
}
function hasRefundProof(row: any): boolean {
  return (
    row.status === "refunded" &&
    row.refund_status === "refunded" &&
    refundSnapshot(row).length > 0
  );
}
function refundable(order: any) {
  if (
    !(MIBAN_REFUNDABLE_ORDER_STATUSES as readonly string[]).includes(
      order.status
    )
  )
    bad(
      "仅待确认、已确认或备货中的未发货订单可申请整单退款；已发货退款/换货不在本批范围"
    );
}
function displayAmount(payments: MibanPaymentDeduction[]): number | null {
  if (!payments.length || payments.some(row => !(Number(row.priceCny) > 0)))
    return null;
  const value = mibanWalletPaymentSalesValue({ walletPayments: payments }).cny;
  return Number.isFinite(value) ? value : null;
}
function dto(
  row: any,
  payments: MibanAftersaleDTO["walletPayments"] = []
): MibanAftersaleDTO {
  const saved = refundSnapshot(row);
  const proven = hasRefundProof(row);
  const walletPayments = proven
    ? saved.map(payment => ({ ...payment, refunded: true }))
    : payments;
  return {
    id: Number(row.id),
    orderId: Number(row.order_id),
    orderNo: String(row.order_no),
    type: String(row.type),
    reason: String(row.reason),
    status: String(row.status),
    adminReply: row.admin_reply ?? null,
    refundStatus:
      row.refund_status === "refunded" && !proven
        ? "needs_review"
        : row.refund_status,
    refundAmount: displayAmount(walletPayments),
    walletPayments,
    version: Number(row.version),
    supplierId: row.supplier_id == null ? null : Number(row.supplier_id),
    createdAt: String(row.created_at),
    source: "case",
    readOnly: false,
    evidenceLevel: row.evidence_level ?? "unverified",
    ...(row.userName === undefined ? {} : { userName: row.userName }),
  };
}
async function currentActor(db: AftersaleSqlExecutor, actor: AftersaleActor) { return readCurrentMibanActor(db,actor); }
async function merchantAuthorization(
  db: AftersaleSqlExecutor,
  actor: { id: number; role: string },
  supplierId: number | undefined
) {
  if (actor.role === "super_admin") return;
  if (!supplierId) forbidden();
  const [supplier] = await rows(
    db,
    "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE",
    [supplierId]
  );
  const [member] = await rows(
    db,
    "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE",
    [supplierId, actor.id]
  );
  if (Number(supplier?.active) !== 1 || Number(member?.active) !== 1)
    forbidden();
  await assertD11CapabilityInTransaction(db, actor, String(supplierId), "aftersale");
}
async function orderLock(
  db: AftersaleSqlExecutor,
  orderId: number
): Promise<any> {
  const [order] = await rows(
    db,
    "SELECT * FROM miban_orders WHERE id = ? LIMIT 1 FOR UPDATE",
    [orderId]
  );
  if (!order) forbidden();
  return order;
}
async function scope(
  db: AftersaleSqlExecutor,
  orderId: number,
  readOnly=false
): Promise<number | null> {
  // Missing snapshot infrastructure is not silently interpreted as platform ownership.
  const result = await rows(
    db,
    readOnly?"SELECT supplier_id AS supplierId FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE":"SELECT supplier_id AS supplierId FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE",
    [orderId]
  );
  if (result.length > 1) forbidden();
  const sellers=await rows(db,"SELECT supplier_id,seller_json FROM miban_order_sellers WHERE order_id=? FOR SHARE",[orderId]);
  if(sellers.length!==1)forbidden();
  const seller=sellers[0]; const snapshot=json<any>(seller.seller_json);
  const supplierId=result[0]?.supplierId==null?null:Number(result[0].supplierId);
  if(String(seller.supplier_id??"")!==String(supplierId??"") || !snapshot || snapshot.source!=="order_snapshot" || (supplierId!==null&&(snapshot.status!=="verified"||Number(snapshot.supplierId)!==supplierId||!snapshot.legalName)))forbidden();
  return supplierId;
}
function matchesCase(order: any, row: any) {
  if (
    Number(order.id) !== Number(row.order_id) ||
    Number(order.userId) !== Number(row.user_id) ||
    String(order.orderNo) !== String(row.order_no)
  )
    forbidden();
}
async function replay(
  db: AftersaleSqlExecutor,
  actorId: number,
  requestId: string,
  input: unknown
): Promise<MibanAftersaleDTO | null> {
  const [event] = await rows(
    db,
    "SELECT * FROM miban_aftersale_events WHERE actor_id=? AND request_id=? FOR UPDATE",
    [actorId, requestId]
  );
  if (!event) return null;
  if (event.input_hash !== digest(input))
    bad("requestId 已用于其他请求，请使用新的 UUID");
  return json<MibanAftersaleDTO>(event.response_json);
}
async function event(
  db: AftersaleSqlExecutor,
  actorId: number,
  requestId: string,
  action: string,
  input: unknown,
  before: any,
  after: any,
  response: MibanAftersaleDTO
) {
  await db.execute(
    "INSERT INTO miban_aftersale_events (case_id,actor_id,request_id,action,input_hash,before_json,after_json,response_json) VALUES (?,?,?,?,?,?,?,?)",
    [
      response.id,
      actorId,
      requestId,
      action,
      digest(input),
      JSON.stringify(before ?? null),
      JSON.stringify(after),
      JSON.stringify(response),
    ]
  );
}

export interface AftersaleDependencies {
  connection?: AftersaleConnectionFactory;
  ensureInfrastructure?: () => Promise<void>;
  /** Must own commit/rollback and lock wallet owner BEFORE invoking work; no nested transactions. */
  walletTransaction?: <T>(
    userId: number,
    work: (db: AftersaleSqlExecutor) => Promise<T>
  ) => Promise<T>;
  cancelOrder?: typeof cancelMibanOrderWithWalletRefund;
  restoreBenefits?: typeof restoreMibanBenefitsForCancelledOrder;
  restockOrder?: typeof restockMibanLimitedOrderInTransaction;
  readPayments?: typeof readMibanOrderWalletPayments;
  ensurePhase2Infrastructure?: () => Promise<void>;
  syncPhase2?: typeof syncMibanOrderOperationsInTransaction;
  recordRefundFailure?: typeof recordMibanRefundExecutionFailure;
}
export function createMibanAftersaleService(deps: AftersaleDependencies = {}) {
  const factory = deps.connection ?? defaultConnection;
  const ensureAftersale =
    deps.ensureInfrastructure ??
    (() => readyD08Aftersale(factory));
  const syncPhase2 = deps.syncPhase2 ?? syncMibanOrderOperationsInTransaction;
  const ensure = async () => {
    await ensureAftersale();
    if (deps.ensurePhase2Infrastructure) await deps.ensurePhase2Infrastructure();
    else await readyD08Phase2(factory);
  };
  // A supplied connection factory is fully isolated; never fall back to the real wallet connector.
  const injectedWallet = <T>(
    userId: number,
    work: (db: AftersaleSqlExecutor) => Promise<T>
  ): Promise<T> =>
    transaction(factory, async db => {
      if (!Number.isSafeInteger(userId) || userId <= 0) forbidden();
      const [owner] = await rows(
        db,
        "SELECT id, COALESCE(balance, 0) AS balance, COALESCE(cny_balance, 0) AS cny_balance FROM users WHERE id = ? LIMIT 1 FOR UPDATE",
        [userId]
      );
      if (!owner) forbidden();
      return work(db);
    });
  const wallet =
    deps.walletTransaction ??
    (deps.connection ? injectedWallet : withGlobalWalletTransaction);
  const cancel = deps.cancelOrder ?? cancelMibanOrderWithWalletRefund;
  const restore = deps.restoreBenefits ?? restoreMibanBenefitsForCancelledOrder;
  const restock: typeof restockMibanLimitedOrderInTransaction = deps.restockOrder ?? (async (...args) => {
    const restored = await restockMibanLimitedOrderInTransaction(...args);
    await recordMibanRestockedOrderAuditInTransaction(args[0], args[1].id, args[2]);
    return restored;
  });
  const readPayments = deps.readPayments ?? readMibanOrderWalletPayments;
  async function hint(id: number) {
    return connection(factory, async db => {
      const [row] = await rows(
        db,
        "SELECT id,order_id,user_id,order_no,supplier_id FROM miban_aftersale_cases WHERE id=? LIMIT 1",
        [id]
      );
      if (!row) forbidden();
      return row;
    });
  }
  async function preflight(actor:AftersaleActor, orderId:number, supplierId?:number, buyerOnly=false, orderNo?:string, financeRequired=false) {
    return transaction(factory,async db=>{const user=await currentActor(db,actor);
      if(!buyerOnly&&user.role!=="super_admin"){
        if(!supplierId)forbidden();
        const [supplier]=await rows(db,"SELECT active,id FROM miban_suppliers WHERE id=?",[supplierId]);
        const [member]=await rows(db,"SELECT active,user_id FROM miban_supplier_members WHERE supplier_id=? AND user_id=?",[supplierId,actor.id]);
        if(Number(supplier?.active)!==1||Number(member?.active)!==1)forbidden();
        await assertD11CapabilityInTransaction(db, user, String(supplierId), "aftersale");
        if (financeRequired) await assertD11CapabilityInTransaction(db, user, String(supplierId), "financeConfirm");
        await authorizeMibanD10ServiceInTransaction(db,actor,String(supplierId),"aftersale",String(orderId));
      }
      const [order]=await rows(db,"SELECT o.* FROM miban_orders o WHERE id=? LIMIT 1",[orderId]);if(!order)forbidden();
      if(buyerOnly && (Number(order.userId)!==actor.id || (orderNo!==undefined&&String(order.orderNo)!==orderNo)))forbidden();
      const supplier=await scope(db,orderId,true);
      if(!buyerOnly&&user.role!=="super_admin"&&supplier!==supplierId)forbidden();return order;
    });
  }
  async function list(
    db: AftersaleSqlExecutor,
    where: string,
    values: any[],
    actor: { id: number; role: string },
    supplierId?: number
  ): Promise<MibanAftersaleDTO[]> {
    let current = await rows(
      db,
      `SELECT a.*,u.name AS userName FROM miban_aftersale_cases a JOIN miban_orders o ON o.id=a.order_id AND o.userId=a.user_id AND o.orderNo=a.order_no LEFT JOIN users u ON u.id=a.user_id ${where} ORDER BY a.created_at DESC,a.id DESC`,
      values
    );
    if (supplierId && actor.role !== "super_admin") current = await filterMibanD10ServiceOrdersInTransaction(db, actor, String(supplierId), "aftersale", current, row => String(row.order_id));
    for(const row of current){const currentScope=await scope(db,Number(row.order_id));if(currentScope!== (row.supplier_id==null?null:Number(row.supplier_id)))forbidden();}
    const payments = await readPayments(
      current.map(row => Number(row.order_id)),
      db
    );
    const result:MibanAftersaleDTO[]=[];
    for(const row of current){let proven=false;if(hasRefundProof(row)){try{proven=await verifyMibanOrderRefundEntriesInTransaction(db,Number(row.order_id),Number(row.user_id),refundSnapshot(row));}catch(e){if(!missingTable(e))throw e;}}
      result.push(dto({...row,evidence_level:proven?"actual_entries":"unverified"},payments.get(Number(row.order_id))??[]));
    }
    let legacy: any[] = [];
    try {
      // Minimal old schema fields only; never select/refund from historical refund_amount.
      const legacyWhere = supplierId
        ? "JOIN miban_supplier_order_scope s ON s.order_id=o.id WHERE s.supplier_id=?"
        : actor.role === "super_admin" && where === ""
          ? ""
          : "WHERE o.userId=?";
      legacy = await rows(
        db,
        `SELECT a.id,a.order_id,a.order_no,a.user_id,a.type,a.reason,a.status,a.admin_reply,a.created_at FROM miban_aftersale_requests a JOIN miban_orders o ON o.id=a.order_id AND o.userId=a.user_id AND o.orderNo=a.order_no ${legacyWhere} ORDER BY a.created_at DESC,a.id DESC`,
        supplierId ? [supplierId] : legacyWhere ? [actor.id] : []
      );
    } catch (error) {
      if (!missingTable(error)) throw error;
    }
    if (supplierId && actor.role !== "super_admin") legacy = await filterMibanD10ServiceOrdersInTransaction(db, actor, String(supplierId), "aftersale", legacy, row => String(row.order_id));
    // Negative IDs avoid collisions with actionable new cases and are rejected by every mutation schema.
    return [
      ...result,
      ...legacy.map(row => ({
        id: -Number(row.id),
        orderId: Number(row.order_id),
        orderNo: String(row.order_no),
        type: String(row.type),
        reason: String(row.reason),
        status: String(row.status),
        adminReply: row.admin_reply ?? null,
        refundStatus: "needs_review" as const,
        refundAmount: null,
        walletPayments: [],
        version: 0,
        supplierId: supplierId ?? null,
        createdAt: String(row.created_at),
        source: "legacy" as const,
        readOnly: true,
      })),
    ];
  }
  return {
    async submit(
      actor: AftersaleActor,
      raw: MibanAftersaleSubmit
    ): Promise<MibanAftersaleDTO> {
      const input = mibanAftersaleSubmitSchema.parse(raw);
      await preflight(actor,input.orderId,undefined,true,input.orderNo);
      await ensure();
      return wallet(actor.id, async db => {
        await currentActor(db, actor);
        const order = await orderLock(db, input.orderId);
        if (
          Number(order.userId) !== actor.id ||
          String(order.orderNo) !== input.orderNo
        )
          forbidden();
        await scope(db,input.orderId);
        const previous = await replay(db, actor.id, input.requestId, {
          action: "submit",
          ...input,
        });
        if (previous) return previous; // Ownership checked even for a replay after refund.
        if (input.type === "refund") refundable(order);
        else if (
          ![
            "pending",
            "confirmed",
            "packing",
            "shipped",
            "delivered",
            "cancelled",
          ].includes(order.status)
        )
          bad("订单状态异常");
        const existing = await rows(
          db,
          "SELECT * FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE",
          [input.orderId]
        );
        const active = existing.find(isOpen);
        if (active) {
          matchesCase(order, active);
          if (active.type !== input.type)
            bad("订单已有活跃售后，请在原申请中请求平台介入");
          const response = dto(active);
          await event(
            db,
            actor.id,
            input.requestId,
            "submit_duplicate",
            { action: "submit", ...input },
            active,
            active,
            response
          );
          return response;
        }
        if (await hasOpenMibanAftersale(db, input.orderId) || await hasOpenMibanAftersaleItemsInTransaction(db,input.orderId))
          bad("订单已有历史争议，请联系平台核对；旧 completed 不代表退款到账");
        const supplierId = await scope(db, input.orderId);
        const [created] = await db.execute(
          "INSERT INTO miban_aftersale_cases (order_id,order_no,user_id,supplier_id,type,reason,status,refund_status,version,active_order_id) VALUES (?,?,?,?,?,?,'pending',?,1,?)",
          [
            input.orderId,
            input.orderNo,
            actor.id,
            supplierId,
            input.type,
            input.reason,
            input.type === "refund" ? "pending" : "not_requested",
            input.orderId,
          ]
        );
        const [row] = await rows(
          db,
          "SELECT * FROM miban_aftersale_cases WHERE id=? FOR UPDATE",
          [Number(created.insertId)]
        );
        if (!row) throw new Error("售后申请创建失败");
        if (input.type === "refund") {
          await freezeMibanD21CancellationPolicyInTransaction(db, { caseId: Number(row.id), orderId: input.orderId, buyerId: actor.id });
        }
        const response = dto(row);
        await event(
          db,
          actor.id,
          input.requestId,
          "submit",
          { action: "submit", ...input },
          null,
          row,
          response
        );
        await syncPhase2(db, Number(order.id), actor.id, `aftersale:${row.id}:${row.version}`, "aftersale_updated");
        return response;
      });
    },
    async process(
      actor: AftersaleActor,
      raw: MibanAftersaleProcess
    ): Promise<MibanAftersaleDTO> {
      const input = mibanAftersaleProcessSchema.parse(raw);
      const initial = await hint(input.id);
      const preparedOrder=await preflight(actor,Number(initial.order_id),input.supplierId,false,undefined,input.action === "approve_refund");
      if(Number(preparedOrder.userId)!==Number(initial.user_id))forbidden();
      await ensure();
      let enteredRefundExecution = false;
      try {
      return await wallet(Number(initial.user_id), async db => {
        const user = await currentActor(db, actor);
        await merchantAuthorization(db, user, input.supplierId); // merchant -> current order, never reverse
        if (user.role !== "super_admin" && input.action === "approve_refund") await assertD11CapabilityInTransaction(db, user, String(input.supplierId), "financeConfirm");
        if (user.role !== "super_admin") await authorizeMibanD10ServiceInTransaction(db, actor, String(input.supplierId), "aftersale", String(initial.order_id));
        if (input.action === "intervene" && user.role !== "super_admin")
          forbidden();
        const order = await orderLock(db, Number(initial.order_id));
        if (Number(order.userId) !== Number(initial.user_id)) forbidden(); // Never acquire a different wallet after the order lock.
        const [row] = await rows(
          db,
          "SELECT * FROM miban_aftersale_cases WHERE id=? FOR UPDATE",
          [input.id]
        );
        if (!row) forbidden();
        matchesCase(order, row);
        const supplierId = await scope(db, Number(order.id));
        if (
          user.role !== "super_admin" &&
          (Number(row.supplier_id) !== input.supplierId ||
            supplierId !== input.supplierId)
        )
          forbidden();
        // Platform intervention revokes merchant decision/reply access even for old idempotent responses.
        if (row.status === "escalated" && user.role !== "super_admin")
          forbidden();
        const previous = await replay(db, actor.id, input.requestId, {
          operation: "process",
          ...input,
        });
        if (previous) return previous;
        if (!isOpen(row) || Number(row.version) !== input.expectedVersion)
          conflict();
        if (
          (row.type === "refund" && row.refund_status !== "pending") ||
          (row.type === "complaint" && row.refund_status !== "not_requested") ||
          !["refund", "complaint"].includes(row.type)
        ) {
          bad("售后类型或退款状态异常，请由平台核对");
        }
        let nextStatus =
          input.action === "reject"
            ? "rejected"
            : input.action === "intervene"
              ? "escalated"
              : "replied";
        let refundStatus =
          input.action === "reject" && row.type === "refund"
            ? "rejected"
            : row.refund_status;
        let paymentSnapshot: MibanPaymentDeduction[] | null = null;
        if (input.action === "approve_refund") {
          if (row.type !== "refund" || row.refund_status !== "pending")
            bad("仅未终结的整单退款申请可执行退款");
          refundable(order);
          // A non-cancelled order with any already-refunded asset is corrupt, not a new success.
          let originalPayments: any[] = [];
          try {
            originalPayments = await rows(
              db,
              "SELECT * FROM miban_order_wallet_payments WHERE order_id = ? ORDER BY asset_code FOR UPDATE",
              [Number(order.id)]
            );
          } catch (error) {
            if (!missingTable(error)) throw error;
          }
          if (originalPayments.some(payment => Number(payment.refunded) !== 0))
            bad("原币支付快照已有退款或状态异常，请由平台核对");
          enteredRefundExecution = true;
          const refunded = await cancel({
            transaction: db,
            userId: Number(order.userId),
            orderId: Number(order.id),
            actorUserId: actor.id,
          });
          if (refunded.alreadyCancelled || !refunded.walletPayments.length)
            bad("未取得本次真实原币退款成功结果，已停止售后终结");
          await restore(db, Number(order.userId), Number(order.id), actor.id);
          await restock(
            db,
            refunded.order,
            actor.id,
            `售后整单原币退款 #${input.id}`,
            bumpMibanStockVersionInTransaction
          );
          // 与整单退款同事务撤销52米单；米单已卖出则本次售后终结整体回滚。
          await voidMibanAfGiftForCancelledOrderInTransaction(db, Number(order.id), actor.id);
          paymentSnapshot = refunded.walletPayments;
          nextStatus = "refunded";
          refundStatus = "refunded";
        }
        const next = {
          ...row,
          status: nextStatus,
          refund_status: refundStatus,
          admin_reply: input.reply ?? row.admin_reply,
          wallet_payments_json:
            paymentSnapshot == null
              ? row.wallet_payments_json
              : paymentSnapshot,
          version: Number(row.version) + 1,
          active_order_id: ["refunded", "rejected"].includes(nextStatus)
            ? null
            : Number(order.id),
        };
        const [updated] = await db.execute(
          "UPDATE miban_aftersale_cases SET status=?,refund_status=?,admin_reply=?,wallet_payments_json=?,version=version+1,active_order_id=?,updated_at=NOW() WHERE id=? AND version=? AND status=?",
          [
            next.status,
            next.refund_status,
            next.admin_reply ?? null,
            next.wallet_payments_json == null
              ? null
              : JSON.stringify(json(next.wallet_payments_json)),
            next.active_order_id,
            input.id,
            input.expectedVersion,
            row.status,
          ]
        );
        if (Number(updated.affectedRows) !== 1) conflict();
        let evidenceLevel:MibanAftersaleDTO["evidenceLevel"]="unverified";
        if(next.status==="refunded"){const actual=await verifyMibanOrderRefundEntriesInTransaction(db,Number(order.id),Number(order.userId),refundSnapshot(next));const persisted=await rows(db,"SELECT * FROM miban_order_wallet_payments WHERE order_id = ? ORDER BY asset_code FOR SHARE",[Number(order.id)]);if(persisted.length&&!actual)bad("缺少本次真实付款/退款entry核验，已停止售后终结");evidenceLevel=actual?"actual_entries":"legacy_transaction";}
        const response = dto({...next,evidence_level:evidenceLevel});
        await event(
          db,
          actor.id,
          input.requestId,
          input.action,
          { operation: "process", ...input },
          row,
          next,
          response
        );
        await syncPhase2(db, Number(order.id), actor.id, `aftersale:${next.id}:${next.version}`, next.status === "refunded" ? "refund_updated" : "aftersale_updated");
        return response; // wallet wrapper commits before exposing this DTO; commit failure rejects.
      });
      } catch (error) {
        const rawCode = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "REFUND_TRANSACTION_FAILED";
        const failureCode = /^[A-Z][A-Z0-9_]{0,63}$/.test(rawCode) ? rawCode : "REFUND_TRANSACTION_FAILED";
        const excluded = ["FORBIDDEN", "UNAUTHORIZED", "BAD_REQUEST", "CONFLICT", "PRECONDITION_FAILED", "NOT_FOUND"].includes(failureCode);
        const proof=readMibanTransactionFailureProof(error);
        if (enteredRefundExecution && !excluded && proof?.rollbackConfirmed && proof.releaseConfirmed && !proof.commitAttempted) {
          try {
            await (deps.recordRefundFailure ?? recordMibanRefundExecutionFailure)({ actor, orderId: Number(initial.order_id), caseId: input.id, requestId: input.requestId, failureCode }, { connection: factory });
          } catch {
            // Preserve the original refund failure, never expose SQL/PII or turn it into success.
            console.error("[Miban aftersale] REFUND_FAILURE_RECORD_UNAVAILABLE; original refund failure preserved");
          }
        }
        throw error;
      }
    },
    async escalate(
      actor: AftersaleActor,
      raw: MibanAftersaleEscalate
    ): Promise<MibanAftersaleDTO> {
      const input = mibanAftersaleEscalateSchema.parse(raw);
      const initial = await hint(input.id);
      await preflight(actor,Number(initial.order_id),undefined,true);
      await ensure();
      return wallet(actor.id, async db => {
        await currentActor(db, actor);
        const order = await orderLock(db, Number(initial.order_id));
        const [row] = await rows(
          db,
          "SELECT * FROM miban_aftersale_cases WHERE id=? FOR UPDATE",
          [input.id]
        );
        if (!row || Number(order.userId) !== actor.id) forbidden();
        matchesCase(order, row);
        const previous = await replay(db, actor.id, input.requestId, {
          action: "escalate",
          ...input,
        });
        if (previous) return previous;
        const reopening = row.status === "rejected";
        if ((!isOpen(row) && !reopening) || Number(row.version) !== input.expectedVersion)
          conflict();
        if (reopening) {
          // Buyer disputes a merchant rejection, not a new refund settlement.
          // Hold the same order lock as submit/shipping; do not steal another
          // case's active_order_id or reopen a proven-refunded/corrupt case.
          if (!['refund', 'complaint'].includes(row.type) || row.refund_status === "refunded" || refundSnapshot(row).length)
            bad("已退款或退款证据异常的售后不能重新开启，请联系平台核对");
          const cases = await rows(
            db,
            "SELECT * FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE",
            [Number(order.id)]
          );
          if (cases.some(other => Number(other.id) !== Number(row.id) &&
            (isOpen(other) || other.active_order_id != null)))
            conflict();
        }
        const next = {
          ...row,
          status: "escalated",
          refund_status: reopening && row.type === "refund" ? "pending" : row.refund_status,
          active_order_id: Number(order.id),
          version: Number(row.version) + 1,
        };
        const [updated] = await db.execute(
          reopening
            ? "UPDATE miban_aftersale_cases SET status='escalated',refund_status=?,active_order_id=?,version=version+1,updated_at=NOW() WHERE id=? AND version=? AND status=?"
            : "UPDATE miban_aftersale_cases SET status='escalated',version=version+1,updated_at=NOW() WHERE id=? AND version=? AND status=?",
          reopening
            ? [next.refund_status, next.active_order_id, input.id, input.expectedVersion, row.status]
            : [input.id, input.expectedVersion, row.status]
        );
        if (Number(updated.affectedRows) !== 1) conflict();
        const response = dto(next);
        await event(
          db,
          actor.id,
          input.requestId,
          "escalate",
          { action: "escalate", ...input },
          row,
          next,
          response
        );
        await syncPhase2(db, Number(order.id), actor.id, `aftersale:${next.id}:${next.version}`, "aftersale_updated");
        return response;
      });
    },
    myRequests: (actor: AftersaleActor) =>
      transaction(factory, async db => {
        const user = await currentActor(db, actor);
        return list(db, "WHERE o.userId=?", [actor.id], user);
      }),
    allRequests: (actor: AftersaleActor) =>
      transaction(factory, async db => {
        const user = await currentActor(db, actor);
        if (user.role !== "super_admin") forbidden();
        return list(db, "", [], user);
      }),
    supplierRequests: (actor: AftersaleActor, raw: { supplierId: number }) => {
      const input = mibanAftersaleSupplierSchema.parse(raw);
      return transaction(factory, async db => {
        const user = await currentActor(db, actor);
        await merchantAuthorization(db, user, input.supplierId);
        return list(
          db,
          "JOIN miban_supplier_order_scope s ON s.order_id=o.id WHERE a.supplier_id=? AND s.supplier_id=?",
          [input.supplierId, input.supplierId],
          user,
          input.supplierId
        );
      });
    },
  };
}
export function createMibanAftersaleRouter(deps: AftersaleDependencies = {}) {
  const service = createMibanAftersaleService(deps);
  return router({
    submit: mibanProtectedProcedure
      .input(mibanAftersaleSubmitSchema)
      .mutation(({ ctx, input }) => service.submit(ctx.user, input)),
    process: mibanProtectedProcedure
      .input(mibanAftersaleProcessSchema)
      .mutation(({ ctx, input }) => service.process(ctx.user, input)),
    escalate: mibanProtectedProcedure
      .input(mibanAftersaleEscalateSchema)
      .mutation(({ ctx, input }) => service.escalate(ctx.user, input)),
    myRequests: mibanProtectedProcedure.query(({ ctx }) =>
      service.myRequests(ctx.user)
    ),
    allRequests: mibanProtectedProcedure.query(({ ctx }) =>
      service.allRequests(ctx.user)
    ),
    supplierRequests: mibanProtectedProcedure
      .input(mibanAftersaleSupplierSchema)
      .query(({ ctx, input }) => service.supplierRequests(ctx.user, input)),
  });
}
export const mibanAftersaleRouter = createMibanAftersaleRouter();
