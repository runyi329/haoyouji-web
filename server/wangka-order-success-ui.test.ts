import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WangkaOrderSuccessNotice } from "../client/src/pages/wangka/WangkaOrderSuccessNotice";

const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("Wangka order submission feedback", () => {
  it("renders a persistent success notice with wallet payment and order number", () => {
    const html = renderToStaticMarkup(
      React.createElement(WangkaOrderSuccessNotice, {
        orderNo: "WK202612081344215203",
        totalCny: 45,
        paid: true,
        walletSummary: "6.74 U",
      })
    );
    expect(html).toContain('data-testid="wangka-order-success"');
    expect(html).toContain("订单提交成功");
    expect(html).toContain("支付成功，已从旺咔钱包扣款 6.74 U");
    expect(html).toContain("WK202612081344215203");
    expect(html).toContain("¥45.00");
  });

  it("uses pending-payment copy when the order is not paid yet", () => {
    const html = renderToStaticMarkup(
      React.createElement(WangkaOrderSuccessNotice, {
        orderNo: "WK-PENDING",
        totalCny: 45,
        paid: false,
        walletSummary: null,
      })
    );
    expect(html).toContain("订单已提交，请按页面说明完成付款。");
    expect(html).not.toContain("已从旺咔钱包扣款");
  });

  it("wires the submitted marker from checkout to the top of order detail", () => {
    const checkout = source("../client/src/pages/wangka/WangkaCartPage.tsx");
    expect(checkout).toContain("?submitted=1");
    expect(checkout).not.toContain("toast.success");

    const app = source("../client/src/pages/wangka/WangkaApp.tsx");
    expect(app).toContain('import { useLocation, useSearch } from "wouter"');
    expect(app).toContain('.split("?")[0]');
    expect(app).toContain('new URLSearchParams(search).get("submitted") === "1"');
    expect(app).toContain("justSubmitted={justSubmitted}");

    const detail = source("../client/src/pages/wangka/WangkaOrders.tsx");
    expect(detail).toContain("WangkaOrderSuccessNotice");
    const noticeIndex = detail.indexOf("<WangkaOrderSuccessNotice");
    const orderCardIndex = detail.indexOf("style={{ background: WK.ink }}");
    expect(noticeIndex).toBeGreaterThan(-1);
    expect(orderCardIndex).toBeGreaterThan(noticeIndex);
  });
});
