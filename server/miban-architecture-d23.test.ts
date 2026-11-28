import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { calculateBenefits, status, type BenefitPricingLine, type Rule } from "../shared/miban-benefits";
import {
  MIBAN_D23_POLICY, buildMibanD23Explanation, mibanD23CnyCentsText,
  mibanD23PolicyNotes, mibanD23RuleExplanation, mibanD23RuleNote,
  readMibanD23FrozenExplanation,
} from "../shared/miban-architecture-d23";
import { MibanD23BenefitsExplanation, MibanD23RuleExplanation } from "../client/src/pages/miban/miban-architecture-d23-benefits-explanation";
const now = Date.parse("2026-11-28T01:00:00Z");
const rule = (changes: Partial<Rule> = {}): Rule => ({ id: "d23-fixture-rule", userId: "9007199254740993", kind: "threshold", name: "测试用真实算法规则", scope: "series", targets: ["series-a"], value: 30, threshold: 150, starts: "2026-11-01", ends: "2026-12-01", unlimited: false, maxUses: 1, uses: 0, state: "active", note: "PRIVATE-NOTE", created: "2026-11-01", version: 1, ...changes });
const lines: BenefitPricingLine[] = [
  { productKey: "p-a", skuId: "s-a", quantity: 2, priceCny: 100, activityPriceCny: 95, category: "cat-a", series: "series-a" },
  { productKey: "p-b", skuId: "s-b", quantity: 1, priceCny: 80, activityPriceCny: 60, category: "cat-b", series: "series-b" },
];
function explanation(rules: Rule[], cart = lines) { const result = calculateBenefits(rules, cart, now); return { result, value: buildMibanD23Explanation(rules, cart, result) }; }
describe("D23自动择优的真实规则解释", () => {
  it("真实满减范围基数不含运费、不使用活动后金额或范围外金额", () => {
    const { result, value } = explanation([rule()]);
    expect(result.totalCents).toBe(23000);
    expect(result.couponId).toBe("d23-fixture-rule");
    expect(value.rules[0]).toMatchObject({ thresholdCents: "15000", coveredOriginalCents: "20000", originalEnds: "2026-12-01", ruleId: "d23-fixture-rule", selected: true });
    expect(mibanD23RuleNote(value.rules[0])).toContain("不含运费");
    expect(mibanD23RuleNote(value.rules[0])).toContain("本次覆盖范围优惠前商品金额¥200.00");
    expect(JSON.stringify(value)).not.toContain("PRIVATE-NOTE");
  });
  it("范围内券替代活动优惠，范围外保留最优且最多一券", () => {
    const { result, value } = explanation([rule(), rule({ id: "other-coupon", value: 25 })]);
    expect(result.lines.find(item => item.productKey === "p-a")?.totalCents).toBe(17000);
    expect(result.lines.find(item => item.productKey === "p-b")?.totalCents).toBe(6000);
    expect(value.rules).toHaveLength(1);
    expect(value.rules[0].ruleId).toBe(result.couponId);
  });
  it("同价不耗券、无优惠不造福利，过期券不被展示为已选", () => {
    const tie = explanation([rule({ value: 10 })]);
    expect(tie.result.couponId).toBeUndefined();
    expect(tie.value.rules).toEqual([]);
    expect(explanation([]).value.rules).toEqual([]);
    const expired = rule({ ends: "2026-11-27" });
    expect(status(expired, now)).toBe("已过期");
    expect(explanation([expired]).value.rules).toEqual([]);
  });
  it("门槛150不允许范围商品140加范围外80补足", () => {
    const cart = [{ ...lines[0], quantity: 1, priceCny: 140, activityPriceCny: 140 }, lines[1]];
    expect(explanation([rule()], cart).result.couponId).toBeUndefined();
  });
  it("根据当前保存版本和值生成说明、不输出内部note", () => {
    const item = mibanD23RuleExplanation(rule({ version: 9, value: 45, threshold: 220, name: "已保存版本九" }));
    expect(item).toMatchObject({ ruleVersion: 9, value: "满220减45", thresholdCents: "22000", originalEnds: "2026-12-01" });
    expect(JSON.stringify(item)).not.toContain("PRIVATE-NOTE");
    expect(() => mibanD23RuleExplanation(rule({ threshold: NaN }))).toThrow();
  });
  it("拒绝伪核销规则、重复核销和双券，ID始终字符串", () => {
    const { result } = explanation([rule()]);
    expect(() => buildMibanD23Explanation([], lines, result)).toThrow();
    expect(() => buildMibanD23Explanation([rule()], lines, { ...result, consumedRuleIds: [rule().id, rule().id] })).toThrow();
    const second = rule({ id: "9007199254740993" });
    expect(() => buildMibanD23Explanation([rule(), second], lines, { ...result, consumedRuleIds: [rule().id, second.id] })).toThrow();
    expect(mibanD23RuleExplanation(second).ruleId).toBe("9007199254740993");
  });
  it("CNY分文本使用BigInt不通过Number损失精度，不碰原币钱包", () => {
    expect(mibanD23CnyCentsText("900719925474099301")).toBe("9007199254740993.01");
    expect(() => mibanD23CnyCentsText("1e18")).toThrow();
    expect(() => mibanD23CnyCentsText("-1")).toThrow();
  });
  it("说明只读取不回改原规则、报价或旧核销", () => {
    const rules = [rule()]; const { result } = explanation(rules);
    const before = JSON.stringify({ rules, lines, result });
    buildMibanD23Explanation(rules, lines, result);
    expect(JSON.stringify({ rules, lines, result })).toBe(before);
    expect(Object.isFrozen(MIBAN_D23_POLICY)).toBe(true);
    expect(MIBAN_D23_POLICY).toMatchObject({ partialRefundRestores: false, shippedFullRefundRestores: false, extendOriginalValidity: false, collectOtherChildOrderDifference: false });
  });
});
describe("D23手机买家说明与历史版本", () => {
  it("短文真实区分整车取消、部分退款及原有效期，不增加手选", () => {
    const html = renderToStaticMarkup(React.createElement(MibanD23BenefitsExplanation));
    for (const text of ["自动择优", "不含运费", "最多使用1张券", "同价时不消耗券", "全部关联订单", "只取消部分子单不恢复", "部分退款", "全量退货退款不自动返券", "不默默追收", "已过期券恢复后仍不可用"]) expect(html).toContain(text);
    expect(html).not.toMatch(/<input|<select|line-through|平台补贴|免费领/);
    expect(html).toContain("break-words");
    expect(html).toContain("<summary");
  });
  it("真实规则说明渲染名称门槛日期，无伪造福利与内部备注", () => {
    const html = renderToStaticMarkup(React.createElement(MibanD23RuleExplanation, { rule: rule() }));
    for (const text of ["测试用真实算法规则", "150.00", "2026-12-01", "不含运费"]) expect(html).toContain(text);
    expect(html).not.toContain("PRIVATE-NOTE");
  });
  it("旧单无说明或未来未知版本返回待核对，不套当前承诺", () => {
    expect(readMibanD23FrozenExplanation(undefined)).toBeNull();
    const { value } = explanation([rule()]);
    expect(readMibanD23FrozenExplanation(value)).toEqual(value);
    expect(readMibanD23FrozenExplanation({ ...value, policyVersion: "unapproved-v99" })).toBeNull();
    expect(readMibanD23FrozenExplanation({ ...value, notes: ["退款保证返券"] })).toBeNull();
    const html = renderToStaticMarkup(React.createElement(MibanD23BenefitsExplanation, { historical: true }));
    expect(html).toContain("原退券政策待核对");
    expect(html).not.toContain("全部关联订单");
  });
  it("成交冻结说明独立于当前可变规则并保留原有效期", () => {
    const r = rule(), { value } = explanation([r]);
    const frozen = JSON.parse(JSON.stringify(value));
    r.ends = "2028-12-01"; r.value = 40; r.version++;
    const html = renderToStaticMarkup(React.createElement(MibanD23BenefitsExplanation, { historical: true, explanation: frozen }));
    expect(html).toContain("2026-12-01"); expect(html).not.toContain("2028-12-01");
    expect(html).toContain("成交时说明");
    expect(mibanD23PolicyNotes()).toHaveLength(6);
  });
});
