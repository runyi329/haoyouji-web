export type D42ReadMetrics = {
  source: "request_local_monotonic_clock";
  operation: "supplier_analytics" | "operations_health";
  observedAtMs: number;
  durationMs: number | null;
  sqlClientDurationMs: number | null;
  maxSqlClientDurationMs: number | null;
  sqlAttempts: number;
  sqlFailures: number;
  returnedRows: number;
  lockingSelectAttempts: number;
  candidateOrders: number | null;
  candidateLimit: 500;
  largeReportsEnabled: false;
  sharedCacheEnabled: false;
  databaseLockWaitMs: null;
  productionCapacity: "unknown";
};

/** Evidence required before claiming a production bottleneck or executing review DDL. */
export const D42_SLOW_QUERY_EVIDENCE = [
  "授权来源、环境、MySQL版本、数据观察时点与预计商家/日单/工作人员规模",
  "脱敏SQL指纹、参数类型/范围、候选行数与实际返回行数（不含地址/凭证/原SQL值）",
  "原查询EXPLAIN FORMAT=JSON、实际索引结构/基数及选用索引；EXPLAIN ANALYZE仅隔离只读授权执行",
  "慢日志实际Query_time/Lock_time/Rows_examined/Rows_sent、采样次数和时间窗口",
  "事务隔离级别、锁序与持锁时长、受控死锁/锁等待证据、提交/回滚结果",
  "相同脱敏数据的变更前后重复测量、写入开销、回退方案与DDL事务外批准",
] as const;
export const D42_METRICS_DISCLAIMER = "本次服务器请求内实测；SQL耗时包含客户端往返，不等于数据库锁等待。生产容量、慢查询与压测达标未知。统计/周期单仍限500候选，超限缩日期；大报表和共享缓存未启用，缓存不能作为资金或库存最终事实。";
