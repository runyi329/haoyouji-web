import { createHash } from "node:crypto";
import { mibanAftersaleInventoryMovementSchema } from "./miban-inventory-aftersale";
import { inventoryVersionSchema } from "../shared/miban-inventory";
import { mibanEvidenceId, type MibanOrderFinancialEvidence } from "../shared/miban-order-financial-evidence";
import type { MibanEvidenceExecutor } from "./miban-order-financial-evidence";
import { mibanAftersaleItemsSelectionSchema } from "../shared/miban-aftersale-items";

type Context = { orderId: string | number; buyerId: number | null; supplierId: string | number | null };
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const parse = (value: any): any => typeof value === "string" ? JSON.parse(value) : value;
async function rows(db: MibanEvidenceExecutor, sql: string, values: any[]): Promise<any[]> {
  const [found] = await db.execute(sql, values);
  if (!Array.isArray(found)) throw new Error("售后真实终局SQL来源异常");
  return found;
}
const stock = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= -1 && Number(value) <= 2147483647;

/** Used by the actual A command before its CAS: no command may change refunded/received
 * case, and shipped has exactly one successor (received). Together with ship's
 * approved/accepted precondition and the one-increment CAS this proves:
 * ship at n -> shipped at n+1 -> received at n+2. Older inconsistent history
 * cannot pass the reconstructed ship digest; we never trust a JSON version. */
export function mibanAftersaleItemsNextVersion(status: string, action: string, version: number): number {
  if (!Number.isSafeInteger(version) || version < 1 || version >= Number.MAX_SAFE_INTEGER ||
    ["refunded", "received"].includes(status) || status === "shipped" && action !== "received") {
    throw new Error("售后终局或已发货状态不可再次变更");
  }
  return version + 1;
}

/** SELECT only, borrowed physical executor. No connections, DDL, repair, sync or
 * service detail call. SQL failures propagate; malformed/missing facts hold. */
export async function readMibanAftersaleItemsTerminalInTransaction(
  db: MibanEvidenceExecutor, context: Context, candidate: any, proof: MibanOrderFinancialEvidence | null,
): Promise<{ trusted: boolean; terminal: boolean }> {
  const held = { trusted: false, terminal: false };
  let row = candidate;
  // B/F's older projections omit execution context: re-read the authoritative
  // case on the same executor, never infer kind/version from data_json.
  if (row?.order_id == null || row?.kind == null || row?.version == null) {
    const found = await rows(db, "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? AND id=? FOR SHARE", [String(context.orderId), String(candidate?.id)]);
    if (found.length !== 1) return held;
    row = found[0];
  }
  let data: any, caseId: string, orderId: string;
  try {
    caseId = mibanEvidenceId(row.id); orderId = mibanEvidenceId(context.orderId);
    data = parse(row.data_json);
    if (!proof?.verified || proof.orderId !== orderId || context.buyerId == null || context.supplierId == null ||
      proof.buyerId !== context.buyerId || String(proof.supplierId) !== String(context.supplierId) ||
      String(row.order_id) !== orderId || Number(row.user_id) !== context.buyerId || String(row.supplier_id) !== String(context.supplierId) ||
      !data || data.kind !== row.kind || !Array.isArray(data.items) || !data.items.length ||
      new Set(data.items.map((i: any) => i.lineKey)).size !== data.items.length ||
      !data.items.every((i: any) => Number.isSafeInteger(i.quantity) && i.quantity > 0 &&
        proof.lines.filter(l => l.lineKey === i.lineKey && i.quantity <= l.quantity).length === 1)) return held;
  } catch { return held; }
  if (!proof) return held;
  if (row.status === "rejected") return { trusted: true, terminal: row.active_order_id == null };
  if (row.active_order_id != null) return { trusted: true, terminal: false };
  if (row.status === "refunded") {
    const actual = proof.executions.filter(e => e.caseId === caseId && e.executionId === data.executionId);
    return { trusted: true, terminal: ["partial_refund", "return_refund"].includes(row.kind) && actual.length > 0 &&
      actual.every(e => e.items.length === data.items.length && data.items.every((i: any) => e.items.filter(x => x.lineKey === i.lineKey && x.quantity === i.quantity).length === 1)) };
  }
  if (row.status !== "received") return { trusted: true, terminal: false };
  const closed = { trusted: true, terminal: false };
  if (!["replacement", "exchange"].includes(row.kind) || !Number.isSafeInteger(row.version) || row.version < 3 ||
    typeof data.shipmentEvidence !== "string" || !data.shipmentEvidence.trim() || data.shipmentEvidence !== data.shipmentEvidence.trim() ||
    typeof data.executionId !== "string" || !data.replacementTracking ||
    typeof data.replacementTracking.company !== "string" || !data.replacementTracking.company.trim() ||
    typeof data.replacementTracking.number !== "string" || data.replacementTracking.number.trim().length < 4) return closed;
  const [order] = await rows(db, "SELECT trackingNo FROM miban_orders WHERE id=? LIMIT 1 FOR SHARE", [orderId]);
  if (!order || String(order.trackingNo ?? "") === data.replacementTracking.number) return closed;
  const movements = await rows(db, "SELECT * FROM miban_inventory_aftersale_movements WHERE order_id=? AND case_id=? AND execution_id=? AND direction='replacement_deduct' ORDER BY product_key,sku_id FOR SHARE", [orderId, caseId, data.executionId]);
  if (movements.length !== data.items.length) return closed;
  const audits = await rows(db, "SELECT * FROM miban_inventory_audits WHERE request_id=? AND event_type='replacement_deduct' ORDER BY product_key,sku_id FOR SHARE", [`aftersale:${data.executionId}`]);
  if (audits.length !== data.items.length) return closed;
  try {
    // The source version follows the enforced A state machine above, not JSON.
    // MySQL JSON key order is not insertion order. Restore the exact A schema
    // selection keys and A tracking construction, retaining the actual array order.
    const items = mibanAftersaleItemsSelectionSchema.parse(data.items);
    const tracking = { company: data.replacementTracking.company, number: data.replacementTracking.number };
    // A's dto reads persisted items and copies with {...i}; the bridge hashes
    // that same frozen data.items. MySQL preserves its binary-JSON read order,
    // whereas schema-insertion order is used before a SQL JSON normalization.
    // Both supported encodings must rehash the full identical validated values;
    // this is not a format-only hash check or an arbitrary claimed digest.
    const ship = (selected: unknown) => hash({ caseId, version: row.version - 2, action: "ship", items: selected, tracking, evidence: data.shipmentEvidence });
    const evidenceHash = movements[0]?.evidence_hash;
    if (evidenceHash !== ship(items) && evidenceHash !== ship(data.items)) return closed;
    const physical = new Set<string>();
    for (const item of data.items) {
      const line = proof.lines.find(l => l.lineKey === item.lineKey);
      if (!line) return closed;
      const key = JSON.stringify([line.productKey, line.skuId]);
      if (physical.has(key)) return closed;
      physical.add(key);
      const matching = movements.filter(m => m.product_key === line.productKey && m.sku_id === line.skuId);
      const matchingAudit = audits.filter(a => a.product_key === line.productKey && a.sku_id === line.skuId);
      if (matching.length !== 1 || matchingAudit.length !== 1) return closed;
      const m = matching[0], audit = matchingAudit[0];
      if (String(m.order_id) !== orderId || String(m.case_id) !== caseId || m.execution_id !== data.executionId ||
        m.direction !== "replacement_deduct" || String(m.supplier_id) !== String(context.supplierId) ||
        Number(m.quantity) !== item.quantity || m.evidence_hash !== evidenceHash || String(audit.supplier_id) !== String(context.supplierId) ||
        audit.event_type !== m.direction || audit.request_id !== `aftersale:${data.executionId}`) return closed;
      const response = parse(m.response_json), before = parse(audit.before_json), after = parse(audit.after_json);
      if (response?.success !== true || !inventoryVersionSchema.safeParse(response.version).success || !stock(response.stockQty) ||
        !stock(before?.stockQty) || !inventoryVersionSchema.safeParse(before.version).success ||
        after?.success !== true || after.stockQty !== response.stockQty || after.version !== response.version ||
        after.quantity !== item.quantity || after.evidenceHash !== evidenceHash) return closed;
      if (before.stockQty === -1 ? response.stockQty !== -1 || response.version !== before.version :
        before.stockQty < item.quantity || response.stockQty !== before.stockQty - item.quantity || BigInt(response.version) !== BigInt(before.version) + BigInt(1)) return closed;
      // Exact D parse order/transforms, with actorId/note from the actual durable
      // D audit, not a caller's actor, guessed actor or a merely valid hex hash.
      const input = mibanAftersaleInventoryMovementSchema.parse({ caseId, executionId: data.executionId, orderId,
        supplierId: String(context.supplierId), productKey: line.productKey, skuId: line.skuId, quantity: item.quantity,
        direction: "replacement_deduct", evidenceHash, actorId: Number(audit.operator_id), note: audit.note });
      if (input.note !== `售后 ${caseId} / 执行 ${data.executionId} / 证据 ${evidenceHash}` || hash(input) !== m.input_hash) return closed;
    }
    return { trusted: true, terminal: true };
  } catch { return closed; }
}
