import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("Wangka free shipping and merged checkout", () => {
  it("removes the non-commitment shipping notice and forces free shipping", () => {
    const detail = source("../client/src/pages/wangka/WangkaProductDetail.tsx");
    expect(detail).not.toContain("不新增包邮承诺");
    expect(detail).not.toContain("shippingText");
    const products = source("../server/wangka-products.ts");
    expect(products).toContain('return "free";');
    const admin = source("../client/src/pages/wangka/WangkaAdmin.tsx");
    expect(admin).not.toContain("不包邮，运费到付");
    expect(admin).not.toContain("包邮设置");
  });

  it("goes straight from buy now to checkout with goods above payment", () => {
    const detail = source("../client/src/pages/wangka/WangkaProductDetail.tsx");
    expect(detail).toContain('navigate(wkPath("/checkout"))');

    const checkout = source("../client/src/pages/wangka/WangkaCartPage.tsx");
    const checkoutBody = checkout.slice(checkout.indexOf('TopBar title="确认订单"'));
    const goodsIndex = checkoutBody.indexOf("商品清单");
    const addressIndex = checkoutBody.indexOf("收货地址");
    const paymentIndex = checkoutBody.indexOf("支付方式");
    expect(goodsIndex).toBeGreaterThan(-1);
    expect(goodsIndex).toBeLessThan(addressIndex);
    expect(addressIndex).toBeLessThan(paymentIndex);
    expect(checkout).toContain("activeLines.reduce((sum, line) => sum + line.qty, 0)");
    expect(checkout).not.toContain("返回购物车");
  });
});
