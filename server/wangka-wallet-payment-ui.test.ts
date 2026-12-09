import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("Wangka wallet-only checkout", () => {
  it("disables the currency switch in gray when only one asset is usable", () => {
    const payment = source("../client/src/pages/miban/MibanMixedPayment.tsx");
    expect(payment).toContain("data-payment-compact");
    expect(payment).toContain('disabled={locked || rows.length < 2}');
    expect(payment).toContain('locked || rows.length < 2 ? "#C7CBD1" : accent');
    expect(payment).toContain("当前仅有一个可用币种");
  });

  it("keeps wallet payment inside the payable-total card and removes offline payment", () => {
    const checkout = source("../client/src/pages/wangka/WangkaCartPage.tsx");
    expect(checkout).toContain("钱包付款");
    expect(checkout).toContain("需支付");
    expect(checkout).toContain("钱包支付");
    expect(checkout).not.toContain("客服转账");
    expect(checkout).not.toContain("paymentMethod");
  });
});

// deploy retry 2026-12-09
