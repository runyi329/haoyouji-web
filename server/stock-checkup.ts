import { randomUUID } from 'node:crypto';
import type { StockCheckupJob, StockCheckupReport } from '../shared/stock-checkup';
import { fetchStockCheckupData } from './stock-checkup-data';
import { buildStockCheckupReport } from './stock-checkup-analysis';
import { prioritizeStockCheckup } from './stock-checkup-llm';

export interface StockCheckupDatabase { execute: (sql: string, params?: any[]) => Promise<any> }
interface ServiceOptions {
  getDatabase: () => Promise<StockCheckupDatabase | null>;
  prioritize?: (report: StockCheckupReport, userId: number) => Promise<StockCheckupReport>;
  readData?: typeof fetchStockCheckupData;
  buildReport?: typeof buildStockCheckupReport;
}
interface InternalJob { userId: number; tsCode: string; createdAt: number; value: StockCheckupJob }
export class StockCheckupError extends Error {
  constructor(public code: 'BAD_REQUEST' | 'TOO_MANY_REQUESTS' | 'NOT_FOUND', message: string) { super(message); }
}
const JOB_TTL = 60 * 60_000;
const REPORT_TTL = 5 * 60_000;
const MAX_JOBS = 200;
const MAX_ACTIVE = 2;

/** In-memory research tasks only. No account, order, ledger or database writes. */
export function createStockCheckupService(options: ServiceOptions) {
  const jobs = new Map<string, InternalJob>();
  const pending = new Map<string, string>();
  const latest = new Map<string, { at: number; report: StockCheckupReport }>();
  const calls = new Map<number, number[]>();
  const queue: string[] = [];
  let active = 0;
  const keyOf = (userId: number, tsCode: string) => `${userId}:${tsCode}`;
  const validCode = (code: string) => /^\d{6}\.(SH|SZ|BJ)$/.test(code);
  const copyJob = (job: InternalJob): StockCheckupJob => ({ ...job.value });

  function prune() {
    const now = Date.now();
    for (const [id, job] of jobs) {
      if (now - job.createdAt > JOB_TTL && ['completed', 'failed'].includes(job.value.status)) jobs.delete(id);
    }
    for (const [key, entry] of latest) if (now - entry.at > JOB_TTL) latest.delete(key);
    for (const [id, times] of calls) {
      const kept = times.filter(time => now - time < 10 * 60_000);
      if (kept.length) calls.set(id, kept); else calls.delete(id);
    }
    while (jobs.size >= MAX_JOBS) {
      const old = [...jobs.entries()].find(([, job]) => ['completed', 'failed'].includes(job.value.status));
      if (!old) break;
      jobs.delete(old[0]);
    }
  }
  async function run(job: InternalJob) {
    const id = keyOf(job.userId, job.tsCode);
    let report: StockCheckupReport | null = null;
    try {
      job.value.status = 'reading'; job.value.message = '正在读取行情、财务和资讯';
      let database: StockCheckupDatabase | null = null;
      try { database = await options.getDatabase(); } catch { /* provider fallback remains read-only */ }
      const now = new Date();
      const data = await (options.readData || fetchStockCheckupData)(job.tsCode, database, now);
      job.value.status = 'calculating'; job.value.message = '正在计算指标并核对数据日期';
      report = (options.buildReport || buildStockCheckupReport)(data, now);
      report = { ...report, id: randomUUID(), generatedAt: new Date().toISOString() };
      job.value.report = report;
      job.value.status = 'analysing'; job.value.message = '正在整理体检关注点，数字不会由AI补写';
      try { report = await (options.prioritize || prioritizeStockCheckup)(report, job.userId); }
      catch { report = { ...report, analysis: { state: 'unavailable', model: null, message: 'AI整理暂不可用，真实数据摘要已保留。' } }; }
      job.value.report = report;
      job.value.status = 'completed'; job.value.message = '体检已完成，可展开查看数据证据';
      latest.set(id, { at: Date.now(), report });
    } catch {
      job.value.status = 'failed'; job.value.message = '本次体检未完成，请稍后重试';
      job.value.error = '数据服务暂不可用，原有个股图表不受影响';
      job.value.report = report;
    } finally {
      pending.delete(id);
      active--;
      drain();
    }
  }
  function drain() {
    while (active < MAX_ACTIVE && queue.length) {
      const id = queue.shift()!;
      const job = jobs.get(id);
      if (!job) continue;
      active++;
      void run(job);
    }
  }
  return {
    start(userId: number, tsCode: string, force = false): StockCheckupJob {
      if (!Number.isSafeInteger(userId) || userId <= 0 || !validCode(tsCode)) throw new StockCheckupError('BAD_REQUEST', '股票代码或登录身份不正确');
      prune();
      const key = keyOf(userId, tsCode);
      const running = pending.get(key);
      if (running && jobs.has(running)) return copyJob(jobs.get(running)!);
      const previous = latest.get(key);
      if (!force && previous && Date.now() - previous.at < REPORT_TTL) return { jobId: previous.report.id, status: 'completed', message: '已复用最近体检，未重复调用AI', report: previous.report, error: null };
      const times = calls.get(userId) || [];
      if (times.length >= 6) throw new StockCheckupError('TOO_MANY_REQUESTS', '体检请求较多，请稍等几分钟再试');
      if (queue.length >= 12 || jobs.size >= MAX_JOBS) throw new StockCheckupError('TOO_MANY_REQUESTS', '体检正在排队，请稍后重试');
      calls.set(userId, [...times, Date.now()]);
      const jobId = randomUUID();
      const job: InternalJob = { userId, tsCode, createdAt: Date.now(), value: { jobId, status: 'queued', message: '已加入体检队列', report: null, error: null } };
      jobs.set(jobId, job); pending.set(key, jobId); queue.push(jobId);
      // Start after returning the handle, so the request never awaits provider calls.
      queueMicrotask(drain);
      return copyJob(job);
    },
    status(userId: number, jobId: string): StockCheckupJob {
      prune();
      const job = jobs.get(jobId);
      if (!job || job.userId !== userId) throw new StockCheckupError('NOT_FOUND', '体检任务已过期或无权查看，请重新体检');
      return copyJob(job);
    },
    latest(userId: number, tsCode: string): StockCheckupReport | null {
      if (!validCode(tsCode)) throw new StockCheckupError('BAD_REQUEST', '股票代码不正确');
      prune();
      return latest.get(keyOf(userId, tsCode))?.report || null;
    },
    metrics() { return { active, queued: queue.length, jobs: jobs.size }; },
  };
}
