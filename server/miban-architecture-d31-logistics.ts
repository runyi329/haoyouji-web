import { TRPCError } from "@trpc/server";
import { getShipmentLogistics, type ShipmentLogisticsInput } from "./miban-logistics";
import type { MibanAftersaleItemsCase } from "../shared/miban-aftersale-items";
import { mibanD31AftersaleLogisticsSchema, type MibanD31AftersaleLogisticsInput, type MibanD31AftersaleLogistics } from "../shared/miban-architecture-d31";

export type MibanD31AuthorizedCase = { record: MibanAftersaleItemsCase };
/** The caller MUST supply the existing service's lock-owning authorize + cases closure.
 * No alternate role/member/tenant policy is introduced here. No DDL or DB factory. */
export function createMibanD31AftersaleLogisticsReader(dependencies: {
  authorizedCase(actor: { id: number }, input: MibanD31AftersaleLogisticsInput): Promise<MibanD31AuthorizedCase>;
  queryShipment?: typeof getShipmentLogistics;
}) {
  const query = dependencies.queryShipment ?? getShipmentLogistics;
  function shipment(record: MibanAftersaleItemsCase, direction: MibanD31AftersaleLogisticsInput["direction"]): ShipmentLogisticsInput {
    const tracking = direction === "return" ? record.returnTracking : record.replacementTracking;
    const allowed = direction === "return" ? ["return_refund", "exchange"] : ["exchange", "replacement"];
    if (!allowed.includes(record.kind) || !tracking?.company?.trim() || !tracking.number?.trim()) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "本案件尚无此方向的独立运单，请先核对案件记录" });
    }
    // Return destination is free text, NOT a verified receiver phone. Never parse or guess it.
    // Replacement uses the frozen original receiver, never browser input or another order's phone.
    const phone = direction === "replacement" ? record.originalReceiver?.phone?.trim() : undefined;
    return { trackingCompany: tracking.company, trackingNo: tracking.number, ...(phone ? { phone } : {}) };
  }
  function identity(record: MibanAftersaleItemsCase, input: MibanD31AftersaleLogisticsInput) {
    if (record.id !== input.caseId || record.orderId !== input.orderId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "无当前订单/售后权限" });
    }
    return JSON.stringify([record.id, record.orderId, record.orderNo, record.buyerId, record.supplierId, record.version, record.status, shipment(record, input.direction)]);
  }
  return async (actor: { id: number }, raw: MibanD31AftersaleLogisticsInput): Promise<MibanD31AftersaleLogistics> => {
    const input = mibanD31AftersaleLogisticsSchema.parse(raw);
    // Every query, including a hot cache hit, authorizes first. No provider IO under DB locks.
    const { record } = await dependencies.authorizedCase(actor, input);
    const version = identity(record, input);
    const logistics = await query(shipment(record, input.direction));
    // Do not expose a late private timeline after revocation, reassignment or case/waybill change.
    const current = (await dependencies.authorizedCase(actor, input)).record;
    if (identity(current, input) !== version) {
      throw new TRPCError({ code: "CONFLICT", message: "案件或运单已变化，请重新打开案件查件" });
    }
    const message = input.direction === "return"
      ? [logistics.message, "返件未保存结构化收件校验电话；若承运商要求电话，请联系商家人工核对。"].filter(Boolean).join(" ")
      : logistics.message;
    return { orderId: input.orderId, caseId: input.caseId, caseVersion: record.version, direction: input.direction, observedAtMs: Date.now(), logistics: { ...logistics, message } };
  };
}
