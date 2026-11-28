import { TRPCError } from "@trpc/server";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { createMibanD05ProblemsService, type D05Dependencies, type D05Executor } from "./miban-architecture-d05-problems";
import type { D05Problem, D05Command } from "../shared/miban-architecture-d05-problems";
import { d02FundingFeedbackSchema, d02FeedbackReply, type D02FundingFeedback } from "../shared/miban-architecture-d02-feedback";
const deny = (message: string): never => { throw new TRPCError({ code: "FORBIDDEN", message }); };
export function assertD02CommandIntegration(service: unknown): void {
  if (!service || typeof service !== "object" || !("d02BeforeCommandSupported" in service) || service.d02BeforeCommandSupported !== true) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "D02责任授权尚未接线，未提交反馈" });
}
async function rows(db: D05Executor, sql: string, params: unknown[]): Promise<any[]> {
  const [r] = await db.execute(sql, params);
  if (!Array.isArray(r)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "资金责任读取失败，不视为空或默认归属" });
  return r;
}
/** D05 invokes this on preflight and business transaction BEFORE idempotent replay.
 * No financial guard bypass, alternate executor, DDL or fund operation. */
export async function authorizeD02FundingFeedbackInTransaction(db: D05Executor, actor: { id: number }, problem: D05Problem, input: D02FundingFeedback, nowMs: number): Promise<void> {
  if (problem.scope !== "order" || !problem.orderId) deny("资金受限反馈须关联已有订单问题工单");
  const current = await readCurrentMibanActor(db, actor);
  if (current.role !== "super_admin" || String(current.id) !== input.platformSupervisorId) deny("请由当前指定平台督办人本人反馈");
  if (!Number.isSafeInteger(nowMs)) throw new TRPCError({ code: "BAD_REQUEST", message: "反馈核对时间无效" });
  // A deadline can become overdue; it must not block authorized lookup/replay of the original UUID.
  const [order] = await rows(db, "SELECT CAST(id AS CHAR) AS id,userId,orderNo FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [problem.orderId]);
  if (!order || String(order.id) !== problem.orderId || Number(order.userId) !== problem.buyerId || String(order.orderNo) !== problem.orderNo) deny("问题工单与订单归属不一致");
  const sellers = await rows(db, "SELECT supplier_id,seller_json FROM miban_order_sellers WHERE order_id=? FOR SHARE", [problem.orderId]);
  const scopes = await rows(db, "SELECT supplier_id,source FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [problem.orderId]);
  if (sellers.length > 1 || scopes.length > 1) deny("订单归属证据冲突");
  let trustedSupplier: string | null = null;
  if (sellers[0] && scopes[0]) {
    let snapshot: any; try { snapshot = typeof sellers[0].seller_json === "string" ? JSON.parse(sellers[0].seller_json) : sellers[0].seller_json; } catch { deny("卖家快照不可读，交平台核对"); }
    if (scopes[0].source === "new_order" && snapshot?.source === "order_snapshot" && snapshot?.status === "verified" && snapshot?.legalName && String(snapshot.supplierId) === String(sellers[0].supplier_id) && String(sellers[0].supplier_id) === String(scopes[0].supplier_id)) trustedSupplier = String(sellers[0].supplier_id);
  }
  if (trustedSupplier !== input.supplierId) deny("不可为历史未知订单认领商家或跳过明确商家责任");
  if (input.supplierId !== null) {
    const [supplier] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [input.supplierId]);
    if (String(supplier?.id) !== input.supplierId || Number(supplier?.active) !== 1) deny("商家停用，交平台有限人工协调，不重新开放商家权限");
    await readCurrentMibanActor(db, { id: Number(input.supplierResponsibleId) });
    const [member] = await rows(db, "SELECT supplier_id,user_id,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [input.supplierId, input.supplierResponsibleId]);
    if (String(member?.supplier_id) !== input.supplierId || String(member?.user_id) !== input.supplierResponsibleId || Number(member?.active) !== 1) deny("指定商家资金负责人不是当前活动成员");
  }
}
export function createMibanD02FundingFeedbackService(deps: D05Dependencies = {}) {
  return {
    async record(actor: { id: number }, raw: D02FundingFeedback): Promise<D05Problem> {
      const input = d02FundingFeedbackSchema.parse(raw);
      if (!deps.connection && process.env.NETWORK_FAIL_CLOSED === "1") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "D02资金责任接口在隔离预览中不可连接业务库" });
      const command: D05Command = { problemId: input.problemId, requestId: input.requestId, expectedVersion: input.expectedVersion, action: "reply", reply: d02FeedbackReply(input), policyReference: input.policyReference };
      // Requires the D05 beforeCommand integration patch. There is no fallback path without current authorization.
      const options = { ...deps, beforeCommand: async (db: D05Executor, who: { id: number }, problem: D05Problem, received: D05Command) => {
        if (JSON.stringify(received) !== JSON.stringify(command)) deny("反馈命令内容不一致");
        await authorizeD02FundingFeedbackInTransaction(db, who, problem, input, (deps.now ?? Date.now)());
      } };
      const service = createMibanD05ProblemsService(options);
      assertD02CommandIntegration(service);
      return service.command(actor, command);
    },
  };
}
export function createMibanD02FundingFeedbackRouter(deps: D05Dependencies = {}) {
  const service = createMibanD02FundingFeedbackService(deps);
  return router({ record: mibanProtectedProcedure.input(d02FundingFeedbackSchema).mutation(({ ctx, input }) => service.record(ctx.user, input)) });
}
export const mibanD02FundingFeedbackRouter = createMibanD02FundingFeedbackRouter();
