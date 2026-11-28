import { createHash } from "node:crypto";
/** Shipping/correction audit ID is immutable and distinguishes A->B->A waybill reuse. No guessed timestamps. */
export function d28ShipmentVersion(orderId: string, trackingCompany: string, trackingNo: string, auditId: string | null): string {
  return createHash("sha256").update(JSON.stringify({ orderId, trackingCompany: trackingCompany.trim(), trackingNo: trackingNo.trim(), auditId })).digest("hex");
}
