import { describe, it, expect } from "vitest";
import { d26CsvCell, d26LegacyOrdersCsv, d26ExactNative, d26StatementCsv, d26StatementTables, D26_TEXT_IMPORT_GUIDANCE } from "../shared/miban-architecture-d26-export";
import { d26StatementXlsx, d26StatementExportSchema } from "./miban-architecture-d26-export";
import type { StatementDTO, StatementProjection } from "../shared/miban-settlement-statements";
const amount = "123456789012345678.123456789012345678", entry = "9007199254740993123";
function statement(): StatementDTO {
  return {
    id: "18446744073709551615", supplierId: 1, startAt: 1795849140000, endAt: 1795849200000, asOf: 1795849200000,
    revision: 2, version: 4, contentHash: "a".repeat(64), sourceCurrent: true, status: "aligned", platformConfirmedBy: 99, supplierConfirmedBy: 10, openDispute: false,
    lines: [{ orderId: "100", orderNo: "001234567890123456789", ledgerId: "101", sourceDigest: "b".repeat(64), classification: "reconcilable", assets: [{ assetCode: "BTC", received: amount, refunded: "0.000000000000000001", fee: null, payable: null, referenceCny: null, paymentEntryId: entry, refundEntryId: null }], recoveryAssets: [{ assetCode: "BTC", amount: "0.000000000000000001" }], paymentEvidence: { verified: true, entry }, reviewReasons: [], rule: { supplierId: 1, version: 3, savedAt: "2026-11-28T01:00:00Z", rule: { feeRate: "0.02", feeBase: "net_native_received", discountBearer: "supplier", discountTreatment: "included_in_sale_price_no_extra_payable", settlementTrigger: "payment_saved", delayDays: 0, contractReference: "D26_TEST_CONTRACT", note: "仅虚构测试合同" } } }],
    totals: [], events: [{ action: "confirm", actorId: 99, createdAt: 1795849150000, evidenceReference: "D26_TEST_CONFIRM", lineOrderId: null, note: "虚构确认" }], readOnly: true, label: "周期对账单／非付款凭证"
  };
}
describe("D26统一安全导出精度边界", () => {
  it.each(["=cmd()", " +123", "\t@cmd", "\r-2", "\0=cmd", "\u007f@cmd", "\u0085+cmd", "\u200b=cmd", "\u2066-2", "　＝SUM(A1)", "　＋123", "\uFEFF＠cmd", "\u202e－2", "\u200b﹦1"])("人工导出保护前导空白控制和全角危险单元格：%s", value => {
    expect(d26CsvCell(value)).toBe('"\'' + value + '"');
    expect(() => d26CsvCell(value, { mode: "machine_logistics" })).toThrow(/危险/);
  });
  it("统一引用引号和换行，不改变原标识符", () => {
    expect(d26CsvCell('a,"b\nc')).toBe('"a,""b\nc"');
    expect(d26CsvCell("001234567890123456789", { mode: "machine_logistics", forceText: true })).toBe('"001234567890123456789"');
    expect(d26CsvCell(entry, { forceText: true })).toBe('"\'' + entry + '"');
    expect(d26ExactNative(amount)).toBe(amount);
    expect(() => d26ExactNative(Number(amount))).toThrow();
    expect(d26ExactNative(null)).toBeNull();
  });
  it("旧root全部用户字段防公式；机器物流独立固定三列且不含私密收货字段", () => {
    const order = { id: "9007199254740993123", orderNo: "0001234567890123456789", status: "packing", userName: " =cmd()", receiverName: "　＠cmd", receiverPhone: "000123456789", receiverAddress: 'a,"b\nc', recipeName: "\0=cmd", totalWeightJin: "1", totalPrice: amount, trackingCompany: "sf", trackingNo: "001234567890123456789", adminNote: "　－2", created_at_ms: 1795849150000 };
    const human = d26LegacyOrdersCsv([order]);
    expect(human).toContain('"\' =cmd()"');
    expect(human).toContain('"\'　＠cmd"');
    expect(human).toContain(amount);
    expect(human).not.toContain("123456789012345680");
    const machine = d26LegacyOrdersCsv([order], "machine_logistics");
    expect(machine).toBe('\uFEFF"订单号","快递公司（请填写）","快递单号（请填写）"\r\n"0001234567890123456789","sf","001234567890123456789"\r\n');
    expect(machine).not.toContain("receiverAddress");
    expect(() => d26LegacyOrdersCsv([{ ...order, orderNo: "　＝1" }], "machine_logistics")).toThrow(/危险/);
  });
  it("结算附合同、双方确认、流水、待扣回和未知；不派生原币金额", () => {
    const dto = statement();
    const csv = d26StatementCsv(dto);
    expect(csv).toContain(amount);
    expect(csv).toContain(entry);
    expect(csv).toContain("D26_TEST_CONTRACT");
    expect(csv).toContain("D26_TEST_CONFIRM");
    expect(csv).toContain("平台当前确认人");
    expect(csv).toContain("0.000000000000000001");
    expect(csv).toContain("旧冻结未含外付字段／待核对");
    const row = d26StatementTables(dto).find(t => t.name === "冻结原币")!.rows[1];
    expect(row[6]).toBe("待核对");
    expect(row[7]).toBe("待核对");
    expect(row[10]).toBe("待核对");
    dto.lines[0].classification = "needs_review";
    const unknown = d26StatementTables(dto);
    expect(unknown[1].rows[1][5]).toBe("待核对");
    expect(unknown.find(t => t.name === "待扣回证据")!.rows[1][5]).toBe("待核对");
    expect(D26_TEXT_IMPORT_GUIDANCE).toMatch(/全部列设为文本/);
  });
  it("当前外付是独立附录，不覆盖旧冻结合同金额或冒充到账", () => {
    const dto = statement();
    const projected = { orderId: "100", sourceDigest: "c".repeat(64), classification: "reconcilable", detail: { externalPayment: { label: "已登记线下付款（非系统打款、未经渠道到账核验）", evidenceReference: "D26_TEST_EXTERNAL", note: "虚构外付", paidAt: "2026-11-28T01:00:00Z", recordedAt: "2026-11-28T02:00:00Z", recordedBy: 99, assets: [{ assetCode: "BTC", amount }] }, recoveryAssets: dto.lines[0].recoveryAssets } } as StatementProjection;
    const csv = d26StatementCsv(dto, [projected]);
    expect(csv).toContain("当前锁内核对（非旧冻结）");
    expect(csv).toContain("D26_TEST_EXTERNAL");
    expect(csv).toContain("未经渠道到账核验");
    expect(csv).toContain("2026-11-28T01:00:00Z");
    expect(dto.lines[0].rule!.rule!.contractReference).toBe("D26_TEST_CONTRACT");
    expect(() => d26StatementTables(dto, [{ ...projected, orderId: "999" }])).toThrow(/范围/);
  });
  it("显式文本XLSX往返保留18位原币、20位ID和公式字面值，无数值和公式单元格", async () => {
    const dto = statement();
    dto.lines[0].orderNo = "　＝HYPERLINK(\"x\")";
    const bytes = await d26StatementXlsx(dto);
    const { default: ExcelJS } = await import("exceljs");
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Buffer.from(bytes) as any);
    const seen: string[] = [];
    book.eachSheet(sheet => sheet.eachRow(row => row.eachCell({ includeEmpty: true }, cell => {
      expect(typeof cell.value).toBe("string");
      expect(cell.numFmt).toBe("@");
      expect(cell.type).toBe(ExcelJS.ValueType.String);
      seen.push(String(cell.value));
    })));
    expect(seen).toContain(amount);
    expect(seen).toContain(entry);
    expect(seen).toContain(dto.id);
    expect(seen).toContain(dto.lines[0].orderNo);
  });
  it("XLSX超过单元格长度限制拒绝，不悄悄截断证据", async () => {
    const dto = statement();
    dto.events[0].note = "x".repeat(32768);
    await expect(d26StatementXlsx(dto)).rejects.toThrow(/不会截断证据/);
    expect(d26StatementCsv(dto)).toContain(dto.events[0].note);
  });
  it("导出schema默认CSV，显式XLSX，拒绝任意作用域或字段", () => {
    expect(d26StatementExportSchema.parse({ supplierId: 1, id: entry }).format).toBe("csv");
    expect(d26StatementExportSchema.parse({ supplierId: 1, id: entry, format: "xlsx" }).format).toBe("xlsx");
    expect(d26StatementExportSchema.safeParse({ supplierId: 1, id: entry, tenantId: 2 }).success).toBe(false);
  });
});
