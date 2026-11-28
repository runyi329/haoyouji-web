import { performance } from "node:perf_hooks";
import type { D42ReadMetrics } from "../shared/miban-architecture-d42-performance";

/** Request-owned counters only: no global cache, DB, DDL, connection, retry or business facts. */
export function createD42ReadMeter(operation: D42ReadMetrics["operation"], clock: () => number = () => performance.now()) {
  const readClock = (): number | null => { try { const value = clock(); return Number.isFinite(value) && value >= 0 ? value : null; } catch { return null; } };
  const started = readClock();
  let attempts = 0, failures = 0, returnedRows = 0, locking = 0, totalMs = 0, maxMs = 0, clockKnown = started !== null;
  let candidateOrders: number | null = null;
  function elapsed(start: number | null, end: number | null): number | null { return start !== null && end !== null && end >= start ? end - start : null; }
  return {
    async measureSql<T>(sql: string, work: () => Promise<T>): Promise<T> {
      attempts++; if (/\bFOR\s+(?:UPDATE|SHARE)\b/i.test(sql)) locking++;
      const before = readClock();
      try {
        const response = await work();
        if (Array.isArray(response) && Array.isArray(response[0])) returnedRows += response[0].length;
        return response;
      } catch (error) { failures++; throw error; }
      finally {
        const duration = elapsed(before, readClock());
        if (duration === null) clockKnown = false; else { totalMs += duration; maxMs = Math.max(maxMs, duration); }
      }
    },
    candidates(count: number) {
      if (!Number.isSafeInteger(count) || count < 0 || count > 501) throw new Error("D42候选数无效");
      candidateOrders = count;
    },
    snapshot(observedAtMs: number): D42ReadMetrics {
      if (!Number.isSafeInteger(observedAtMs) || observedAtMs < 0) throw new Error("D42观察时间无效");
      const duration = elapsed(started, readClock());
      return {
        source: "request_local_monotonic_clock", operation, observedAtMs,
        durationMs: clockKnown ? duration : null,
        sqlClientDurationMs: clockKnown ? totalMs : null,
        maxSqlClientDurationMs: clockKnown ? maxMs : null,
        sqlAttempts: attempts, sqlFailures: failures, returnedRows, lockingSelectAttempts: locking,
        candidateOrders, candidateLimit: 500, largeReportsEnabled: false, sharedCacheEnabled: false,
        databaseLockWaitMs: null, productionCapacity: "unknown",
      };
    },
  };
}
export type D42ReadMeter = ReturnType<typeof createD42ReadMeter>;
