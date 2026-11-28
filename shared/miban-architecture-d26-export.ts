import type { StatementDTO, StatementProjection } from "./miban-settlement-statements";
import { STATEMENT_CLASS_LABELS } from "./miban-settlement-statements";
import { settlementDecimalSchema } from "./miban-settlement";

export type D26CsvMode = "human" | "machine_logistics";
export const D26_TEXT_IMPORT_GUIDANCE = "CSV双引号只负责分列，不保证Excel/WPS文本类型。请通过数据→从文本/CSV导入，将全部列设为文本；长ID、流水号、手机号及18位小数原币不得转数字、科学计数或双击再另存作为权威证据。人工CSV的前置单引号为文本保护标记；机器物流CSV不加标记，保持订单号和运单号原值，仅用于程序交换，不可当表格软件往返文件。优先使用显式文本XLSX；下载后需妥善保管个人资料。";
const hiddenPrefix = /^[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]*[=+\-@]/;
export function d26DangerousCell(text: string): boolean {
  const inspected = text.normalize("NFKC");
  return hiddenPrefix.test(inspected) || /^[\t\r\n\u0000-\u001f\u007f-\u009f]/.test(inspected);
}
/** Detect on normalized text, but NEVER normalize/trim an exported identifier. */
export function d26CsvCell(value: unknown, options: { mode?: D26CsvMode; nullText?: string; forceText?: boolean } = {}): string {
  let text = value == null ? (options.nullText ?? "待核对") : String(value);
  if (options.mode === "machine_logistics") {
    if (d26DangerousCell(text)) throw new Error("机器物流CSV含危险单元格，请核对原资料；不会改变标识符后输出");
  } else if (d26DangerousCell(text) || (options.forceText && /^\d+(?:\.\d+)?$/.test(text) && (text.replace(".", "").length > 15 || /^0\d/.test(text)))) {
    text = "'" + text;
  }
  return '"' + text.replace(/"/g, '""') + '"';
}
export function d26TableCsv(rows: readonly (readonly unknown[])[], mode: D26CsvMode = "human", nullText = "待核对"): string {
  return "\uFEFF" + rows.map(row => row.map(value => d26CsvCell(value, { mode, nullText, forceText: true })).join(",")).join("\r\n") + "\r\n";
}
export function d26ExactNative(value: unknown): string | null {
  if (value == null) return null;
  // Never stringify a Number that may have already lost native precision.
  return settlementDecimalSchema.parse(value);
}
export type D26EvidenceTable = { name: string; rows: string[][] };
const text = (value: unknown) => value == null ? "待核对" : String(value);
const native = (value: unknown) => text(d26ExactNative(value));
const json = (value: unknown) => value == null ? "待核对" : JSON.stringify(value);
/** No totals, currency conversion or monetary derivation here: use existing projections only. */
export function d26StatementTables(dto: StatementDTO, current: readonly StatementProjection[] = []): D26EvidenceTable[] {
  const meta: string[][] = [
    ["周期对账单／非付款凭证", dto.id, text(dto.supplierId)],
    ["revision", text(dto.revision), "version", text(dto.version), "hash", dto.contentHash],
    ["startAt_ms", text(dto.startAt), "endAt_ms", text(dto.endAt), "asOf_ms", text(dto.asOf)],
    ["sourceStatus", dto.sourceCurrent ? "冻结来源当前一致" : "来源已变化，旧确认失效", "status", dto.status],
    ["平台当前确认人", text(dto.platformConfirmedBy), "商家当前确认人", text(dto.supplierConfirmedBy), "确认有效性", dto.sourceCurrent && !dto.openDispute ? "以当前修订状态为准，非到账" : "来源变化或异议，旧确认不得作为有效确认"],
    ["导入说明", D26_TEXT_IMPORT_GUIDANCE],
    ["限制", "未登记不等于未支付；未知不填0；未自动打款、追回；冻结证据和当前核对证据分别标识；外付仅登记未经渠道到账核验"],
  ];
  const money = [["订单ID", "订单号", "分类", "原币", "实收", "实际退款", "费用", "理论净应结", "来源摘要", "付款entry ID", "退款entry ID", "账本ID"]];
  const contracts = [["订单ID", "合同引用", "规则版本", "费用基数", "费率", "优惠承担", "优惠处理", "结算触发", "延迟天数", "规则保存时间", "说明"]];
  const payments = [["证据层", "订单ID", "来源摘要", "外付状态", "外付凭证引用", "原币", "登记金额", "付款时间", "登记时间", "登记人", "说明"]];
  const recovery = [["证据层", "订单ID", "来源摘要", "待扣回状态", "原币", "待扣回金额", "说明"]];
  const externalRows = (layer: string, orderId: string, sourceDigest: string, external: StatementProjection["detail"]["externalPayment"] | undefined) => {
    if (!external) payments.push([layer, orderId, sourceDigest, external === undefined ? "旧冻结未含外付字段／待核对" : "未登记／不能推定未支付", "待核对", "待核对", "待核对", "待核对", "待核对", "待核对", "非渠道到账证明"]);
    else for (const a of external.assets) payments.push([layer, orderId, sourceDigest, external.label, external.evidenceReference, a.assetCode, native(a.amount), external.paidAt, external.recordedAt, text(external.recordedBy), external.note]);
  };
  const recoveryRows = (layer: string, orderId: string, sourceDigest: string, assets: StatementProjection["detail"]["recoveryAssets"], unknown: boolean) => {
    if (unknown) recovery.push([layer, orderId, sourceDigest, "证据待核对／不能推定为0", "待核对", "待核对", "未自动追回"]);
    else if (!assets.length) recovery.push([layer, orderId, sourceDigest, "现有投影无待扣回项／非到账或余额证明", "待核对", "待核对", "未自动追回"]);
    else for (const a of assets) recovery.push([layer, orderId, sourceDigest, "待扣回", a.assetCode, native(a.amount), "未自动追回"]);
  };
  for (const line of dto.lines) {
    for (const a of line.assets) money.push([line.orderId, line.orderNo, STATEMENT_CLASS_LABELS[line.classification], a.assetCode, native(a.received), line.classification === "needs_review" ? "待核对" : native(a.refunded), native(a.fee), native(a.payable), line.sourceDigest, text(a.paymentEntryId), text(a.refundEntryId), line.ledgerId]);
    const r = line.rule?.rule;
    contracts.push([line.orderId, text(r?.contractReference), text(line.rule?.version), text(r?.feeBase), r ? native(r.feeRate) : "待核对", text(r?.discountBearer), text(r?.discountTreatment), text(r?.settlementTrigger), text(r?.delayDays), text(line.rule?.savedAt), text(r?.note)]);
    externalRows("冻结修订", line.orderId, line.sourceDigest, (line as typeof line & { externalPayment?: StatementProjection["detail"]["externalPayment"] }).externalPayment);
    recoveryRows("冻结修订", line.orderId, line.sourceDigest, line.recoveryAssets, line.classification === "needs_review");
  }
  // Current projection is an explicitly separate appendix, never a replacement for the frozen snapshot.
  for (const p of current) {
    if (!dto.lines.some(line => line.orderId === p.orderId)) throw new Error("当前证据越出冻结订单范围");
    externalRows("当前锁内核对（非旧冻结）", p.orderId, p.sourceDigest, p.detail.externalPayment);
    recoveryRows("当前锁内核对（非旧冻结）", p.orderId, p.sourceDigest, p.detail.recoveryAssets, p.classification === "needs_review");
  }
  const events = [["动作", "本人ID", "时间_ms", "凭证引用", "说明", "订单ID", "修订", "版本"]];
  for (const event of dto.events) {
    const e = event as typeof event & { revision?: number; version?: number };
    events.push([e.action, text(e.actorId), text(e.createdAt), e.evidenceReference, e.note, text(e.lineOrderId), text(e.revision), text(e.version)]);
  }
  const proofs = [["订单ID", "证据层", "来源摘要", "原付款及逐行退款证据JSON", "待核对原因"]];
  for (const line of dto.lines) {
    const raw = line.paymentEvidence as { verified?: boolean; payments?: Record<string, unknown>[]; executions?: Record<string, unknown>[] } | null;
    const allow = (records: Record<string, unknown>[] | undefined, keys: string[]) => records?.map(record => Object.fromEntries(keys.filter(key => record[key] !== undefined).map(key => [key, record[key]]))) ?? null;
    // Never serialize the whole proof: it contains buyer identity and internal order payloads.
    const proof = raw == null ? null : {
      verified: raw.verified === true,
      payments: allow(raw.payments, ["assetCode", "amount", "paymentEntryId", "createdAtMs"]),
      executions: allow(raw.executions, ["executionId", "assetCode", "amount", "paymentEntryId", "refundEntryId", "caseId", "createdAtMs"]),
    };
    proofs.push([line.orderId, "冻结修订", line.sourceDigest, json(proof), json(line.reviewReasons)]);
  }
  return [{ name: "导入说明及修订", rows: meta }, { name: "冻结原币", rows: money }, { name: "冻结合同", rows: contracts }, { name: "双方确认及事件", rows: events }, { name: "外付登记证据", rows: payments }, { name: "待扣回证据", rows: recovery }, { name: "冻结付款退款证据", rows: proofs }];
}
export function d26StatementCsv(dto: StatementDTO, current: readonly StatementProjection[] = []): string {
  return d26TableCsv(d26StatementTables(dto, current).flatMap(table => [[table.name], ...table.rows]));
}
/** Legacy platform human view retains the original column order; logistics is a separate fixed protocol. */
export function d26LegacyOrdersCsv(orders: readonly Record<string, unknown>[], mode: D26CsvMode = "human"): string {
  if (mode === "machine_logistics") return d26TableCsv([
    ["订单号", "快递公司（请填写）", "快递单号（请填写）"],
    ...orders.map(o => [o.orderNo, o.trackingCompany ?? "", o.trackingNo ?? ""]),
  ], mode, "");
  return d26TableCsv([
    ["订单ID", "订单号", "状态", "下单人", "收货人", "手机号", "收货地址", "配方名", "总重量(斤)", "总金额", "快递公司（请填写）", "快递单号（请填写）", "管理员备注", "下单时间_ms"],
    ...orders.map(o => [o.export_id ?? o.id, o.orderNo, o.status, o.userName, o.receiverName, o.receiverPhone, o.receiverAddress, o.recipeName, o.totalWeightJin, d26ExactNative(o.totalPrice), o.trackingCompany ?? "", o.trackingNo ?? "", o.adminNote, o.created_at_ms]),
  ]);
}
