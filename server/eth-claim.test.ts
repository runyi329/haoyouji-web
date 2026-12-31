import { describe, expect, it } from "vitest";
import {
  DEFAULT_ETH_CLAIM_CONFIG,
  calcClaim,
  normalizeEthClaimConfig,
  resolveEntryBps,
  statusMessage,
  validateEthClaimConfig,
} from "../shared/eth-claim";
import { fromUnits, settleClaimMath, toUnits, utcDaysBetween } from "./eth-claim";

describe("ETH 时间认领：单位换算", () => {
  it("金额在 1e-8 单位与文本之间精确互转", () => {
    expect(toUnits("150")).toBe(15_000_000_000n);
    expect(toUnits("0.00000001")).toBe(1n);
    expect(toUnits("1523.33")).toBe(152_333_000_000n);
    expect(fromUnits(15_000_000_000n)).toBe("150.00000000");
    expect(fromUnits(toUnits("101775.12345678"))).toBe("101775.12345678");
    expect(fromUnits(-toUnits("9"))).toBe("-9.00000000");
  });
});

describe("ETH 时间认领：入场比例档位", () => {
  const config = normalizeEthClaimConfig(DEFAULT_ETH_CLAIM_CONFIG);
  it("标准档比例不随数量提高，始终取最低比例", () => {
    expect(resolveEntryBps(config, "standard", 1)).toBe(1000);
    expect(resolveEntryBps(config, "standard", 5)).toBe(1000);
    expect(resolveEntryBps(config, "standard", 6)).toBe(1000);
    expect(resolveEntryBps(config, "standard", 20)).toBe(1000);
    expect(resolveEntryBps(config, "standard", 21)).toBe(1000);
    expect(resolveEntryBps(config, "standard", 50)).toBe(1000);
    expect(resolveEntryBps(config, "standard", 51)).toBe(1000);
    expect(resolveEntryBps(config, "standard", 100)).toBe(1000);
  });
  it("体验档固定 1%", () => {
    expect(resolveEntryBps(config, "experience", 1)).toBe(100);
    expect(resolveEntryBps(config, "experience", 2)).toBe(100);
  });
});

describe("ETH 时间认领：参数校验", () => {
  it("默认配置无错误", () => {
    const { errors } = validateEthClaimConfig(DEFAULT_ETH_CLAIM_CONFIG);
    expect(errors).toEqual([]);
  });
  it("非法比例与负数被拒绝", () => {
    const { errors } = validateEthClaimConfig({
      tiers: { standard: { entryPct: "1.5", maxQty: 100 }, experience: { entryPct: "0.01", maxQty: 2 } },
      qtyTiers: [{ min: 5, max: 1, entryPct: "0.10" }],
      product: { minPay: "-1", withdrawMin: "1" },
    });
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });
  it("未知行情源被过滤，全部非法时拒绝", () => {
    const { errors } = validateEthClaimConfig({ price: { sources: ["foo"] } });
    expect(errors).toContain("行情源至少选择 1 家");
  });
});

describe("ETH 时间认领：calcClaim 展示计算", () => {
  it("安全线：M=150 时 S=1350（−10%）；M=420 时 S=1080（−28%）", () => {
    const a = calcClaim({ p0: 1500, qty: 1, status: "active", totalPaid: 150, balance: 150, companyTime: 0, clientTime: 0, ctFrozen: 0, price: 1500 });
    expect(a.safetyPrice).toBeCloseTo(1350, 6);
    expect(a.safetyDropPct).toBeCloseTo(0.1, 8);
    expect(a.equity).toBeCloseTo(150, 6);
    const b = calcClaim({ p0: 1500, qty: 1, status: "active", totalPaid: 420, balance: 420, companyTime: 0, clientTime: 0, ctFrozen: 0, price: 1500 });
    expect(b.safetyPrice).toBeCloseTo(1080, 6);
    expect(b.safetyDropPct).toBeCloseTo(0.28, 8);
    const c = calcClaim({ p0: 1500, qty: 1, status: "active", totalPaid: 1500, balance: 1500, companyTime: 0, clientTime: 0, ctFrozen: 0, price: 1500 });
    expect(c.safetyPrice).toBeCloseTo(0, 6);
  });

  it("第 30 天卖出后：M=3690，权益=2190，可提现 0（时间未还清）", () => {
    const sold = calcClaim({
      p0: 1500, qty: 1, status: "sold", totalPaid: 690, balance: 3690,
      companyTime: 45000, clientTime: 16665, ctFrozen: 1, price: 3000,
    });
    expect(sold.equity).toBeCloseTo(2190, 6);
    expect(sold.settleDays).toBeCloseTo(28335 / 3690, 6);
    expect(sold.canWithdraw).toBe(false);
    expect(sold.withdrawable).toBe(0);
    expect(sold.progress).toBeCloseTo(690 / 1500, 8);
    const settled = calcClaim({
      p0: 1500, qty: 1, status: "settled", totalPaid: 690, balance: 3690,
      companyTime: 45000, clientTime: 45000, ctFrozen: 1, price: 3000,
    });
    expect(settled.canWithdraw).toBe(true);
    expect(settled.withdrawable).toBeCloseTo(2190, 6);
    expect(settled.equity).toBeCloseTo(2190, 6);
  });

  it("持有期权益含 ETH 涨跌；跌到 0 以下按 0", () => {
    const up = calcClaim({ p0: 1500, qty: 2, status: "active", totalPaid: 300, balance: 300, companyTime: 0, clientTime: 0, ctFrozen: 0, price: 1600 });
    expect(up.equity).toBeCloseTo(500, 6);
    const crash = calcClaim({ p0: 1500, qty: 2, status: "active", totalPaid: 300, balance: 300, companyTime: 0, clientTime: 0, ctFrozen: 0, price: 1000 });
    expect(crash.equity).toBe(0);
  });

  it("终止后可提现 = M + 终止价×q − P0×q（通常为 0）", () => {
    const t = calcClaim({ p0: 1500, qty: 1, status: "terminated", totalPaid: 150, balance: 150, companyTime: 1500, clientTime: 150, ctFrozen: 1, price: 1200, terminatedPrice: 1200 });
    expect(t.withdrawable).toBe(0);
    expect(t.canWithdraw).toBe(true);
  });

  it("状态文案符合规格", () => {
    expect(statusMessage("active", null, 0)).toBe("可随时追加资金，扩大拥有比例");
    expect(statusMessage("full_paid", 67.8, 101775)).toBe("本金已还清，还差约 67.8 天时间费");
    expect(statusMessage("settled", null, 0)).toBe("时间已还清，可提现");
    expect(statusMessage("sold", 7.68, 28335)).toBe("卖出款留在公司抵扣时间，还差约 7.7 天");
    expect(statusMessage("terminated", null, 0)).toBe("已结束");
  });
});

describe("ETH 时间认领：每日结算计算", () => {
  it("认领当天从次日结算开始：第 1 天 CT=P0×q，UT=M", () => {
    const r = settleClaimMath({
      status: "active", p0: toUnits("1500"), qty: 1, balance: toUnits("150"),
      companyTime: 0n, clientTime: 0n, lastSettleDate: "2026-12-21", settleDate: "2026-12-22",
      fullPaidDay: null, safetyEnabled: true, price: toUnits("1500"),
    });
    expect(r.status).toBe("active");
    expect(r.companyTime).toBe(toUnits("1500"));
    expect(r.clientTime).toBe(toUnits("150"));
    expect(r.gap).toBe(toUnits("1350"));
  });

  it("结算价触及安全线 → 终止", () => {
    const r = settleClaimMath({
      status: "active", p0: toUnits("1500"), qty: 1, balance: toUnits("150"),
      companyTime: 0n, clientTime: 0n, lastSettleDate: "2026-12-21", settleDate: "2026-12-22",
      fullPaidDay: null, safetyEnabled: true, price: toUnits("1350"),
    });
    expect(r.terminated).toBe(true);
    expect(r.status).toBe("terminated");
  });

  it("付满后 CT 只计到付满日，结算后转单向期并冻结", () => {
    // 第 0 天认领，已结算到第 149 天（CT=149×1500），第 150 天付款付满，第 151 天结算
    const r = settleClaimMath({
      status: "active", p0: toUnits("1500"), qty: 1, balance: toUnits("1500"),
      companyTime: toUnits("223500"), clientTime: toUnits("109575"),
      lastSettleDate: "2027-05-19", settleDate: "2027-05-21",
      fullPaidDay: "2027-05-20", safetyEnabled: true, price: toUnits("1500"),
    });
    expect(r.status).toBe("full_paid");
    expect(r.companyTime).toBe(toUnits("225000"));
    expect(r.clientTime).toBe(toUnits("112575"));
    expect(r.gap).toBe(toUnits("112425"));
  });

  it("卖出后 CT 冻结，UT 继续累加，差额归零转时间还清", () => {
    const near = settleClaimMath({
      status: "sold", p0: toUnits("1500"), qty: 1, balance: toUnits("3690"),
      companyTime: toUnits("45000"), clientTime: toUnits("43000"),
      lastSettleDate: "2027-01-20", settleDate: "2027-01-21",
      fullPaidDay: null, safetyEnabled: true, price: toUnits("3000"),
    });
    expect(near.status).toBe("settled");
    expect(near.gap).toBe(0n);
    expect(near.companyTime).toBe(toUnits("45000"));
  });

  it("单向期与卖出后不再触发安全线", () => {
    const r = settleClaimMath({
      status: "full_paid", p0: toUnits("1500"), qty: 1, balance: toUnits("1500"),
      companyTime: toUnits("225000"), clientTime: toUnits("100000"),
      lastSettleDate: "2027-05-20", settleDate: "2027-05-21",
      fullPaidDay: null, safetyEnabled: true, price: toUnits("500"),
    });
    expect(r.terminated).toBe(false);
    expect(r.status).toBe("full_paid");
  });

  it("示例：每日 9U 按时付款，第 150 天付满（CT=225000，UT=124575，G=100425，约 67 天还清）", () => {
    // 从认领日开始逐日结算，付款发生在每日结算之后
    let ct = 0n;
    let ut = 0n;
    let balance = toUnits("150");
    let totalPaid = toUnits("150");
    let lastDate = "2026-01-01";
    let status: "active" | "full_paid" = "active";
    let fullPaidDay: string | null = null;
    for (let day = 1; day <= 150; day++) {
      const settleDate = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
      const r = settleClaimMath({
        status, p0: toUnits("1500"), qty: 1, balance,
        companyTime: ct, clientTime: ut, lastSettleDate: lastDate, settleDate,
        fullPaidDay, safetyEnabled: true, price: toUnits("1500"),
      });
      ct = r.companyTime; ut = r.clientTime;
      status = r.status === "full_paid" ? "full_paid" : "active";
      lastDate = settleDate;
      // 当天结算之后付款 9U
      balance += toUnits("9");
      totalPaid += toUnits("9");
      if (totalPaid >= toUnits("1500") && fullPaidDay == null) fullPaidDay = settleDate;
    }
    // 第 151 天结算：付满日只计到付满当天 00:00
    const finalDate = new Date(Date.UTC(2026, 0, 152)).toISOString().slice(0, 10);
    const r = settleClaimMath({
      status, p0: toUnits("1500"), qty: 1, balance,
      companyTime: ct, clientTime: ut, lastSettleDate: lastDate, settleDate: finalDate,
      fullPaidDay, safetyEnabled: true, price: toUnits("1500"),
    });
    expect(r.status).toBe("full_paid");
    expect(r.companyTime).toBe(toUnits("225000"));
    // UT = Σ 每日 00:00 UTC 结算时的 M：D1..D149 为 150..1491，D150 结算时 M=1491，D151 结算时 M=1500
    expect(r.clientTime).toBe(toUnits("124575"));
    expect(r.gap).toBe(toUnits("100425"));
    const days = Number(r.gap) / Number(balance);
    expect(days).toBeGreaterThan(66.5);
    expect(days).toBeLessThan(67.5);
  });

  it("UTC 日期差计算", () => {
    expect(utcDaysBetween("2026-01-01", "2026-01-02")).toBe(1);
    expect(utcDaysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });
});
