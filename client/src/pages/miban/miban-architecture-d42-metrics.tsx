import React from "react";
import type { D42ReadMetrics } from "@shared/miban-architecture-d42-performance";
import { D42_METRICS_DISCLAIMER, D42_SLOW_QUERY_EVIDENCE } from "@shared/miban-architecture-d42-performance";
const ms = (value: number | null | undefined) => value != null && Number.isFinite(value) && value >= 0 ? `${value.toFixed(2)} ms` : "未知";
/** Parent renders this only after its existing current identity/scope/error checks. No separate request/cache. */
export function MibanArchitectureD42Metrics({ metrics }: { metrics?: D42ReadMetrics }) {
  return <article className="min-w-0 space-y-2 rounded-xl border border-gray-200 bg-white p-3 text-xs leading-6" aria-label="有界读取实际指标">
    <h3 className="text-sm font-semibold">有界读取 · 实际请求指标</h3>
    <p>服务器请求耗时 {ms(metrics?.durationMs)} · SQL客户端累计 {ms(metrics?.sqlClientDurationMs)} · 单次最高 {ms(metrics?.maxSqlClientDurationMs)}</p>
    <p>SQL尝试 {metrics?.sqlAttempts ?? "未知"} · 失败 {metrics?.sqlFailures ?? "未知"} · 返回行 {metrics?.returnedRows ?? "未知"} · 锁定SELECT尝试 {metrics?.lockingSelectAttempts ?? "未知"}</p>
    <p>本次候选订单 {metrics?.candidateOrders ?? "未知 / 不适用"} · 统计/周期单上限500 · 数据库锁等待 未知 · 生产容量 未知</p>
    <p>观察时点 {metrics ? new Date(metrics.observedAtMs).toLocaleString("zh-CN") : "未知 / 指标尚未接入"}</p>
    <p className="break-words text-gray-600">{D42_METRICS_DISCLAIMER}</p>
    <details><summary className="min-h-[44px] cursor-pointer py-2">慢查询优化前需取得的证据</summary><ul className="list-disc space-y-1 pl-5">{D42_SLOW_QUERY_EVIDENCE.map(item => <li key={item}>{item}</li>)}</ul></details>
  </article>;
}
