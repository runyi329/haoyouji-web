import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { MibanArchitectureD42Metrics } from "../client/src/pages/miban/miban-architecture-d42-metrics";
import { createD42ReadMeter } from "./miban-architecture-d42-performance";
import { D42_SLOW_QUERY_EVIDENCE } from "../shared/miban-architecture-d42-performance";

describe("D42后台只展示真实请求指标或未知", () => {
  it("未接入显示未知，不伪造压测通过/耗时零/生产正常", () => {
    const html = renderToStaticMarkup(React.createElement(MibanArchitectureD42Metrics, {}));
    expect(html).toContain("指标尚未接入"); expect(html).toContain("生产容量 未知");
    expect(html).not.toContain("0.00 ms"); expect(html).not.toContain("压测通过");
    expect(html).toContain("大报表和共享缓存未启用"); expect(html).toContain("不能作为资金或库存最终事实");
  });
  it("实际计数耗时显示，不把客户端耗时宣称数据库锁等待", async () => {
    let clock = 0; const meter = createD42ReadMeter("supplier_analytics", () => clock++);
    await meter.measureSql("SELECT something FOR UPDATE", async () => [[{ value: 1 }], []]); meter.candidates(1);
    const html = renderToStaticMarkup(React.createElement(MibanArchitectureD42Metrics, { metrics: meter.snapshot(1795859400000) }));
    expect(html).toContain("1.00 ms"); expect(html).toContain("SQL尝试 1"); expect(html).toContain("数据库锁等待 未知");
    expect(html).toContain("生产容量 未知"); expect(html).toContain("不等于数据库锁等待");
  });
  it("既有500候选拒绝不截断、履约100批/500导入限额均原样保留", () => {
    const analytics = readFileSync(new URL("./miban-supplier-analytics.ts", import.meta.url), "utf8");
    const statement = readFileSync(new URL("./miban-settlement-statements.ts", import.meta.url), "utf8");
    const fulfillment = readFileSync(new URL("../shared/miban-fulfillment.ts", import.meta.url), "utf8");
    expect(analytics).toContain("LIMIT 501"); expect(analytics).toContain("candidates.length > 500");
    expect(analytics).toContain("未返回部分合计"); expect(statement).toContain("result.length > 500");
    expect(statement).toContain("不会截断出单"); expect(fulfillment).toMatch(/FULFILLMENT_BATCH_LIMIT\s*=\s*100/);
    const files = readFileSync(new URL("../client/src/pages/miban/fulfillmentFiles.ts", import.meta.url), "utf8");
    expect(files).toContain("if (orders.length > 500)");
    expect(files).toContain("发货表最多 500 笔");
  });
  it("索引只针对已观察的查询结构提供注释DDL，不自动执行", () => {
    const ddl = readFileSync(new URL("../scripts/miban-architecture-d42-index-review.sql", import.meta.url), "utf8");
    expect(ddl).toContain("category='refund_review'"); expect(ddl).toContain("updated_at DESC,task_key");
    expect(ddl.split("\n").filter(line => line.trim() && !line.trim().startsWith("--"))).toEqual([]);
    expect(ddl).toContain("performance benefit is NOT proven"); expect(ddl).not.toContain("CREATE TABLE");
    expect(D42_SLOW_QUERY_EVIDENCE).toHaveLength(6);
  });
});
