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
    expect(list).toContain("申请取消");
    expect(list).toContain("WangkaRefundSheet");
    expect(list).toContain("取消申请处理中");
    expect(page).toContain("取消申请已提交");
  });

  it("wires the customer request and merchant review endpoints", () => {
    const router = source("../server/wangka-router.ts");
    expect(router).toContain('refund_requested: "取消申请中"');
    expect(router).toContain("requestRefund:");
    expect(router).toContain("resolveRefund:");
    expect(router).toContain("refundWangkaPaidOrder");
    expect(router).toContain("请在「我的订单」中申请取消");
    expect(router).toContain("cancel: wangkaAdminProcedure");
    expect(router).toContain("markRefunded: wangkaAdminProcedure");
    expect(router).toContain("revoke: wangkaAdminProcedure");
    expect(router).toContain("delete: wangkaAdminProcedure");
    expect(router).toContain("退款未完成，不能撤销订单");
    expect(router).toContain("offlineRefundConfirmed");

    const commerce = source("../server/commerce-orders.ts");
    expect(commerce).toContain('refund_requested: "confirmed"');
    expect(commerce).toContain("WHEN 'refund_requested' THEN 'confirmed'");
  });

  it("renders a mobile refund reason sheet", () => {
    const sheet = source("../client/src/pages/wangka/WangkaRefundSheet.tsx");
    expect(sheet).toContain("申请取消");
    expect(sheet).toContain("取消原因");
    expect(sheet).toContain("提交申请");
    expect(sheet).toContain("审核期间订单将暂停发货");
  });

  it("exposes admin cancel, mark-refunded, revoke and delete actions in order detail", () => {
    const admin = source("../client/src/pages/wangka/WangkaAdmin.tsx");
    expect(admin).toContain("取消订单并退款");
    expect(admin).toContain("登记退款完成");
    expect(admin).toContain("撤销订单");
    expect(admin).toContain("删除订单");
    expect(admin).toContain("退款未完成，不能撤销订单");
  });

  it("marks unpaid cancellations as no-refund instead of offline refund", () => {
    const router = source("../server/wangka-router.ts");
    expect(router).toContain("const refundMethod = !hasRefund");
    expect(router).toContain('? "none"');
    expect(router).toContain("const hasPaymentEvidence");
  });

  it("allows legacy cancelled orders without payment evidence to be revoked", () => {
    const router = source("../server/wangka-router.ts");
    expect(router).toContain("const hasPaymentEvidence = Boolean(order.paid_at)");
    expect(router).toContain("![\"refunded\", \"not_required\"].includes(String(order.refund_status || \"\")) && hasPaymentEvidence");
  });

  it("keeps ledger expenses reversed for revoked orders and after refund registration", () => {
    const ledger = source("../server/wangka-ledger.ts");
    expect(ledger).toContain("o.status IN ('cancelled','revoked')");
    const router = source("../server/wangka-router.ts");
    expect(router).toContain("登记退款后撤销账本支出失败");
    expect(router).toContain("撤销订单后同步账本失败");
  });

  it("adds a cancelled filter on the customer order list", () => {
    const page = source("../client/src/pages/wangka/WangkaOrders.tsx");
    expect(page).toContain('{ key: "cancelled", label: "已取消" }');
  });
});
