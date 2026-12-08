import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("Wangka refund request flow", () => {
  it("removes cancel actions from the order detail page", () => {
    const page = source("../client/src/pages/wangka/WangkaOrders.tsx");
    const detail = page.slice(page.indexOf("export function WangkaOrderDetailPage"));
    expect(detail).not.toContain("orders.cancel");
    expect(detail).not.toContain("取消订单");
    expect(detail).not.toContain("取消订单并退款");
  });

  it("offers refund requests from the order list and explains the review state", () => {
    const page = source("../client/src/pages/wangka/WangkaOrders.tsx");
    const list = page.slice(0, page.indexOf("export function WangkaOrderDetailPage"));
    expect(list).toContain("申请退款");
    expect(list).toContain("WangkaRefundSheet");
    expect(list).toContain("退款申请处理中");
    expect(page).toContain("退款申请已提交");
  });

  it("wires the customer request and merchant review endpoints", () => {
    const router = source("../server/wangka-router.ts");
    expect(router).toContain('refund_requested: "退款申请中"');
    expect(router).toContain("requestRefund:");
    expect(router).toContain("resolveRefund:");
    expect(router).toContain("refundWangkaPaidOrder");
    expect(router).toContain("请在「我的订单」中申请退款");

    const commerce = source("../server/commerce-orders.ts");
    expect(commerce).toContain('refund_requested: "confirmed"');
    expect(commerce).toContain("WHEN 'refund_requested' THEN 'confirmed'");
  });

  it("renders a mobile refund reason sheet", () => {
    const sheet = source("../client/src/pages/wangka/WangkaRefundSheet.tsx");
    expect(sheet).toContain("申请退款");
    expect(sheet).toContain("退款原因");
    expect(sheet).toContain("提交申请");
    expect(sheet).toContain("审核期间订单将暂停发货");
  });
});
