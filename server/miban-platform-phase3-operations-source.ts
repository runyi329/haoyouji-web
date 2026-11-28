import { readMibanOrderFinancialEvidenceInTransaction, type MibanEvidenceExecutor } from "./miban-order-financial-evidence";
import { paymentDecimalUnits } from "../shared/miban-wallet-payment";
import { readMibanAftersaleItemsTerminalInTransaction } from "./miban-aftersale-items-terminal";

type Input = { orderId: number; buyerId: number; supplierId: number | null };
async function rows(db: MibanEvidenceExecutor, sql: string, values: any[]): Promise<any[]> {
  const [r] = await db.execute(sql, values);
  if (!Array.isArray(r)) throw new Error("新售后运营来源读取异常");
  return r;
}
function safeId(value: unknown): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error("原运营任务ID范围不足，新售后须平台核对");
  return n;
}
/** Same transaction and physical executor; no DDL or source repair. */
export async function readMibanItemsOperationSourceInTransaction(db: MibanEvidenceExecutor, input: Input) {
  const records = await rows(db, "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE", [input.orderId]);
  const cases: Record<string, any>[] = [];
  const openCases: Record<string, any>[] = [];
  let intervention = false, refundReview = false, fullyRefunded = false;
  if (!records.length) return { cases, openCases, intervention, refundReview, fullyRefunded, evidenceDigest: null };
  const evidence = await readMibanOrderFinancialEvidenceInTransaction(db, input.orderId);
  for (const row of records) {
    const id = safeId(row.id);
    const sourceAt = Number(row.created_at_ms);
    if (!Number.isSafeInteger(sourceAt) || sourceAt < 0) throw new Error("新售后运营时间证据异常");
    const c = { id, source_kind: "items", type: row.kind, status: row.status, supplier_id: row.supplier_id,
      version: row.version, escalated: row.escalated, created_at: sourceAt, updated_at: row.updated_at_ms,
      data_json: row.data_json };
    cases.push(c);
    const result = await readMibanAftersaleItemsTerminalInTransaction(db, input, row, evidence);
    const trusted = result.trusted;
    const terminal = row.status === "rejected" && row.active_order_id == null || result.terminal;
    if (!terminal) openCases.push(c);
    if (!terminal && (!trusted || Number(row.escalated) === 1 || !["pending", "approved", "returning", "accepted", "shipped"].includes(String(row.status)))) intervention = true;
    if (row.status !== "rejected" && (!trusted || ["refunded", "received"].includes(String(row.status)) && !terminal)) refundReview = true;
  }
  if (evidence.verified && evidence.orderId === String(input.orderId) && evidence.buyerId === input.buyerId &&
    input.supplierId != null && evidence.supplierId === input.supplierId && evidence.executions.length > 0 && evidence.lines.length > 0 && evidence.lines.every(l => l.remainingQuantity === 0) &&
    evidence.lines.every(l => l.assets.length > 0 && l.assets.every(a => paymentDecimalUnits(a.remainingAmount) === BigInt(0)))) fullyRefunded = true;
  return { cases, openCases, intervention, refundReview, fullyRefunded,
    evidenceDigest: { verified: evidence.verified, sourceHash: evidence.sourceHash, reason: evidence.reason,
      lines: evidence.lines, payments: evidence.payments, executions: evidence.executions } };
}
