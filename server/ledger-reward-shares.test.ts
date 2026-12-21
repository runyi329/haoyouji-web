import { describe, expect, it } from "vitest";
import { splitRewardUnits } from "./ledger-reward-campaigns";

describe("splitRewardUnits 指定成员分成", () => {
  it("两人 50/50 平均分", () => {
    expect(splitRewardUnits(100000000, [50, 50])).toEqual([50000000, 50000000]);
  });

  it("多人按比例分，合计等于应发金额", () => {
    const units = splitRewardUnits(100000000, [33, 33, 34]);
    expect(units).toEqual([33000000, 33000000, 34000000]);
    expect(units.reduce((a, b) => a + b, 0)).toBe(100000000);
  });

  it("除不尽时向下取整，最后一人收尾，不多发", () => {
    const units = splitRewardUnits(100000001, [33, 33, 34]);
    expect(units.reduce((a, b) => a + b, 0)).toBe(100000001);
    expect(units).toEqual([33000000, 33000000, 34000001]);
  });

  it("极小金额时前面的份额可以为0，由最后一人承接", () => {
    const units = splitRewardUnits(2, [1, 99]);
    expect(units).toEqual([0, 2]);
  });

  it("单人时全额给该成员", () => {
    expect(splitRewardUnits(123456789, [100])).toEqual([123456789]);
  });
});
