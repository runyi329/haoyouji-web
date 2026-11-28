import { describe, expect, it } from "vitest";
import { parseFulfillmentCsv, fulfillmentFailuresCsv } from "../client/src/pages/miban/fulfillmentFiles";
import { validateFulfillmentDrafts, previewFulfillmentBatches, applyFulfillmentBatches, onlyFailedFulfillmentRows } from "../client/src/pages/miban/fulfillmentModel";
import { normalizeFulfillmentRow } from "../shared/miban-fulfillment";
const reason = "原始面单核对后发现单号最后一位录错";
const row = { orderNo: "D29-100", trackingCompany: "顺丰速运", trackingNo: "000012345678901234567890", correctionReason: reason, correctionKind: "entry_error" as const };
const order = { id: 100, orderNo: row.orderNo, status: "shipped", receiverName: "虚构买家", receiverPhone: "13800000000", receiverAddress: "虚构地址", trackingCompany: "顺丰速运", trackingNo: "OLD", shippedAt: "2026-10-01 10:00:00" };
describe("D29 client correction contract", () => {
  it("old three-column CSV still imports with no invented default reason", () => {
    const imported = parseFulfillmentCsv("订单号,快递公司,快递单号\nD29-100,SF,000012345678901234567890\n");
    expect(imported[0].correctionReason).toBeUndefined(); expect(imported[0].trackingNo).toBe(row.trackingNo);
    expect(validateFulfillmentDrafts(imported, undefined, "ship")[0].error).toBeUndefined();
    expect(validateFulfillmentDrafts(imported, undefined, "correct")[0].error).toContain("原因");
  });
  it("optional reason/review CSV columns preserve exact evidence including quoted commas", () => {
    const imported = parseFulfillmentCsv(`订单号,快递公司,快递单号,更正原因,更正类型,平台复核说明\nD29-100,SF,${row.trackingNo},"面单第3位录成2,已逐字核对原始面单",high_risk,平台核对原面单证明只是录入错误\n`);
    expect(imported[0]).toMatchObject({ correctionReason: "面单第3位录成2,已逐字核对原始面单", correctionKind: "high_risk", platformReviewNote: "平台核对原面单证明只是录入错误" });
    expect(validateFulfillmentDrafts(imported, undefined, "correct")[0].error).toBeUndefined();
  });
  it("rejects duplicate optional reason columns and invalid correction type", () => {
    expect(() => parseFulfillmentCsv("订单号,快递公司,快递单号,更正原因,correctionReason\nA,SF,123,说明一,说明二\n")).toThrow("不能重复");
    const imported = parseFulfillmentCsv(`订单号,快递公司,快递单号,更正原因,更正类型\nD29-100,SF,123,${reason},fake\n`);
    expect(validateFulfillmentDrafts(imported, undefined, "correct")[0].error).toContain("类型无效");
  });
  it("normalization trims supplied evidence but never manufactures a reason", () => {
    expect(normalizeFulfillmentRow({ ...row, correctionReason: ` ${reason} ` })).toMatchObject({ correctionReason: reason, correctionKind: "entry_error" });
    expect(normalizeFulfillmentRow({ orderNo: "A", trackingCompany: "SF", trackingNo: "123" }).correctionReason).toBeUndefined();
  });
  it.each(["reason", "kind", "review"])("preview refuses server response with altered %s", async variant => {
    const response = { ...row, ...(variant === "reason" ? { correctionReason: "服务器返回另一个未经用户输入的原因" } : variant === "kind" ? { correctionKind: "high_risk" as const } : { platformReviewNote: "未经确认的复核说明" }) };
    const preview = await previewFulfillmentBatches([row], async () => ({ validCount: 1, rows: [{ ...response, index: 0, ok: true, revision: "a".repeat(64), order }] }));
    expect(preview[0].ok).toBe(false); expect(preview[0].error).toContain("匹配");
  });
  it("apply failures and explicit retry preserve reason, kind and review note", async () => {
    const input = { ...row, platformReviewNote: "平台核对原面单确认非实际重寄", revision: "a".repeat(64) };
    const result = await applyFulfillmentBatches([input], async received => {
      expect(received[0]).toEqual(input);
      return { successCount: 0, results: [{ orderNo: row.orderNo, index: 0, success: false, error: "版本变化" }] };
    });
    expect(result[0]).toMatchObject({ correctionReason: reason, correctionKind: "entry_error", platformReviewNote: input.platformReviewNote });
    expect(onlyFailedFulfillmentRows(result)[0]).toMatchObject(row);
    expect(onlyFailedFulfillmentRows(result)[0].platformReviewNote).toBe(input.platformReviewNote);
  });
  it("unknown result is not replayed and failure CSV retains evidence", async () => {
    const result = await applyFulfillmentBatches([{ ...row, revision: "b".repeat(64) }], async () => { throw new Error("connection lost"); });
    expect(result[0].state).toBe("unknown"); expect(onlyFailedFulfillmentRows(result)).toEqual([]);
    const csv = fulfillmentFailuresCsv(result, []);
    expect(csv).toContain("更正原因"); expect(csv).toContain(reason); expect(csv).toContain("人工核验");
  });
});
