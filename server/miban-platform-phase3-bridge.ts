import { authorizeMibanD10ServiceInTransaction } from "./miban-architecture-d10";
import { assertD11CapabilityInTransaction, readD11CapabilitiesInTransaction } from "./miban-architecture-d11-capabilities";
import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { readMibanOrderFinancialEvidenceInTransaction, type MibanEvidenceExecutor } from "./miban-order-financial-evidence";
import { applyMibanAftersaleInventoryMovementInTransaction, type MibanAftersaleInventoryMovementInput, type MibanAftersaleInventoryProof } from "./miban-inventory-aftersale";
import type { MibanAftersaleInventoryInput } from "./miban-aftersale-items";
import type { MibanAftersaleItemsCase } from "../shared/miban-aftersale-items";

type MovementContext = MibanAftersaleInventoryInput & {
  caseVersion?: number;
  acceptance?: MibanAftersaleItemsCase["acceptance"];
  tracking?: { company: string; number: string };
};
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const parse = (value: unknown): any => typeof value === "string" ? JSON.parse(value) : value;
const deny = (): never => { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "售后案件、实物验收或补发授权证据不完整，库存未执行，请平台核对" }); };
async function rows(db: MibanEvidenceExecutor, sql: string, values: any[]): Promise<any[]> {
  const [found] = await db.execute(sql, values);
  if (!Array.isArray(found)) deny();
  return found;
}
function integer(value: unknown): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) deny();
  return n;
}

/** No connection, DDL, commit, compensation or fabricated verified flag.
 * The A command retains its current identity/order/case locks throughout this bridge.
 * Proposed physical evidence is checked against the still-current locked case before
 * D persists its idempotent movement and audit, then A persists the accepted case.
 */
export async function verifyMibanAftersaleInventoryBridgeInTransaction(
  db: MibanEvidenceExecutor, input: MibanAftersaleInventoryMovementInput, context: MovementContext,
): Promise<MibanAftersaleInventoryProof> {
  const actor = await readCurrentMibanActor(db, { id: input.actorId });
  if (actor.role !== "super_admin") {
    await authorizeMibanD10ServiceInTransaction(db, actor, input.supplierId, "aftersale", input.orderId);
    await assertD11CapabilityInTransaction(db, actor, input.supplierId, "aftersale");
    await assertD11CapabilityInTransaction(db, actor, input.supplierId, "inventory");
    if (input.direction === "replacement_deduct") await assertD11CapabilityInTransaction(db, actor, input.supplierId, "fulfillment");
  }
  const cases = await rows(db, "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE", [input.orderId]);
  const current = cases.find(c => String(c.id) === input.caseId);
  if (!current || String(current.supplier_id) !== input.supplierId ||
    integer(current.version) !== context.caseVersion || input.executionId !== context.requestId ||
    !context.evidence?.trim() || current.kind == null) deny();
  const data = parse(current.data_json);
  if (!data || !Array.isArray(data.items) || data.kind !== current.kind ||
    !["shipped", "delivered"].includes(String((await rows(db, "SELECT status FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [input.orderId]))[0]?.status))) deny();
  if (integer(current.escalated) !== 0 && actor.role !== "super_admin") deny();
  if (actor.role !== "super_admin") {
    const suppliers = await rows(db, "SELECT active FROM miban_suppliers WHERE id=? FOR UPDATE", [input.supplierId]);
    const members = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [input.supplierId, input.actorId]);
    if (suppliers.length !== 1 || members.length !== 1 || integer(suppliers[0].active) !== 1 || integer(members[0].active) !== 1) deny();
  }
  const financial = await readMibanOrderFinancialEvidenceInTransaction(db, input.orderId);
  if (!financial.verified || String(financial.supplierId) !== input.supplierId ||
    financial.buyerId !== integer(current.user_id)) deny();
  const lines = financial.lines.filter(l => l.productKey === input.productKey && l.skuId === input.skuId);
  if (lines.length !== 1) deny();
  const line = lines[0];
  const selected = data.items.filter((i: any) => i.lineKey === line.lineKey);
  if (selected.length !== 1 || integer(selected[0].quantity) < input.quantity) deny();
  const deductions = await rows(db, "SELECT delta_qty FROM miban_limited_stock_movements WHERE event_type='order_deduct' AND order_id=? AND product_key=? AND sku_id=? FOR UPDATE", [input.orderId, input.productKey, input.skuId]);
  if (deductions.length !== 1 || !Number.isSafeInteger(Number(deductions[0].delta_qty)) || -Number(deductions[0].delta_qty) !== line.quantity) deny();
  let maximumQuantity = line.quantity;
  let evidenceHash: string;
  if (input.direction === "replacement_deduct") {
    if (!(current.kind === "replacement" && current.status === "approved" || current.kind === "exchange" && current.status === "accepted") ||
      !context.tracking?.company?.trim() || !context.tracking.number?.trim() || context.tracking.number.trim().length < 4 ||
      input.quantity !== integer(selected[0].quantity) || input.quantity > line.remainingQuantity) deny();
    const [order] = await rows(db, "SELECT trackingNo FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [input.orderId]);
    if (!order || context.tracking!.number === String(order.trackingNo ?? "")) deny();
    evidenceHash = hash({ caseId: input.caseId, version: context.caseVersion, action: "ship", items: data.items, tracking: context.tracking, evidence: context.evidence });
    maximumQuantity = 0;
    for (const c of cases) {
      if (!["exchange", "replacement"].includes(String(c.kind)) || !["approved", "accepted", "shipped", "received"].includes(String(c.status))) continue;
      if (String(c.supplier_id) !== input.supplierId || integer(c.user_id) !== financial.buyerId) deny();
      const items = parse(c.data_json)?.items;
      if (!Array.isArray(items)) deny();
      const matching = items.filter((i: any) => i.lineKey === line.lineKey);
      if (matching.length > 1) deny();
      if (matching.length) maximumQuantity += integer(matching[0].quantity);
      if (!Number.isSafeInteger(maximumQuantity)) deny();
    }
  } else {
    if (!["return_refund", "exchange"].includes(String(current.kind)) || current.status !== "returning" ||
      !data.returnTracking?.company || !data.returnTracking?.number || !data.returnAddress ||
      !Array.isArray(context.acceptance) || context.acceptance.length !== data.items.length) deny();
    const seen = new Set<string>();
    for (const accepted of context.acceptance!) {
      const requested = data.items.find((i: any) => i.lineKey === accepted.lineKey);
      if (!requested || seen.has(accepted.lineKey) ||
        integer(accepted.receivedQuantity) !== integer(requested.quantity) ||
        integer(accepted.acceptedQuantity) !== integer(requested.quantity) ||
        integer(accepted.saleableQuantity) > integer(accepted.acceptedQuantity)) deny();
      seen.add(accepted.lineKey);
    }
    const accepted = context.acceptance!.find(i => i.lineKey === line.lineKey);
    if (!accepted) deny();
    const quantity = input.direction === "return_sellable" ? accepted!.saleableQuantity : accepted!.acceptedQuantity - accepted!.saleableQuantity;
    if (input.quantity !== quantity || quantity <= 0) deny();
    evidenceHash = hash({ caseId: input.caseId, version: context.caseVersion, action: "accept", acceptance: context.acceptance, evidence: context.evidence });
  }
  if (evidenceHash !== input.evidenceHash || maximumQuantity < input.quantity) deny();
  return { verified: true, supplierId: input.supplierId, orderId: input.orderId, productKey: input.productKey,
    skuId: input.skuId, direction: input.direction, maximumQuantity, evidenceHash };
}

export async function applyMibanAftersaleInventoryBridgeInTransaction(db: MibanEvidenceExecutor, context: MovementContext) {
  const rawDirection = String(context.direction);
  const direction = rawDirection === "return" ? "return_sellable" : rawDirection === "return_unsellable" ? "return_unsellable" : rawDirection === "replacement" ? "replacement_deduct" : deny();
  const input: MibanAftersaleInventoryMovementInput = {
    caseId: context.caseId, executionId: context.executionId, orderId: context.orderId,
    supplierId: String(context.supplierId), productKey: context.productKey, skuId: context.skuId,
    quantity: context.quantity, direction, evidenceHash: context.evidenceHash, actorId: context.actorId,
    note: `售后 ${context.caseId} / 执行 ${context.executionId} / 证据 ${context.evidenceHash}`,
  };
  const result = await applyMibanAftersaleInventoryMovementInTransaction(db, input,
    (sameDb, movement) => {
      if (sameDb !== db) deny();
      return verifyMibanAftersaleInventoryBridgeInTransaction(sameDb, movement, context);
    });
  const movement = await rows(db, "SELECT case_id,execution_id,order_id,supplier_id,product_key,sku_id,direction,quantity,evidence_hash FROM miban_inventory_aftersale_movements WHERE execution_id=? AND product_key=? AND sku_id=? AND direction=? FOR UPDATE", [input.executionId, input.productKey, input.skuId, input.direction]);
  if (movement.length !== 1 || String(movement[0].case_id) !== input.caseId || String(movement[0].order_id) !== input.orderId ||
    String(movement[0].supplier_id) !== input.supplierId || integer(movement[0].quantity) !== input.quantity || movement[0].evidence_hash !== input.evidenceHash) deny();
  return { ...result, movementId: `${input.executionId}/${input.productKey}/${input.skuId}/${input.direction}` };
}
