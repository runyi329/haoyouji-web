// 重型读工作线程池：37号股票标签总盘/概览等计算在主线程执行时会阻塞登录校验、
// 利息与保证金等轻请求数十秒。这里把这些计算放进 worker 线程；worker 不可用时
// 自动退回主进程执行，保证功能始终可用。
import { Worker } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onHeavyReadCacheInvalidation } from './heavy-read-cache-bus';

const WORKER_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'heavy-read-worker.js');
const WORKER_COUNT = Math.max(1, Math.min(4, Number(process.env.HEAVY_READ_WORKERS || 2) || 2));
const TASK_TIMEOUT_MS = Math.max(60_000, Number(process.env.HEAVY_READ_TIMEOUT_MS || 5 * 60_000) || 5 * 60_000);

type PendingTask = {
  id: number;
  name: string;
  input: unknown;
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout | null;
  slot: WorkerSlot | null;
};

type WorkerSlot = {
  worker: Worker;
  task: PendingTask | null;
  retired: boolean;
};

const queue: PendingTask[] = [];
const slots: WorkerSlot[] = [];
let poolDisabled = false;
let poolStarted = false;
let invalidationHooked = false;
let nextTaskId = 1;

function workerError(raw: any): Error {
  const message = typeof raw?.message === 'string' && raw.message ? raw.message : '重型读计算失败';
  const error: any = new Error(message);
  if (raw?.code) error.code = raw.code;
  return error;
}

function spawnSlot(): WorkerSlot | null {
  if (poolDisabled) return null;
  try {
    const worker = new Worker(WORKER_FILE);
    const slot: WorkerSlot = { worker, task: null, retired: false };
    worker.on('message', (message: any) => {
      const task = slot.task;
      if (!task || !message || message.id !== task.id) return;
      slot.task = null;
      if (task.timer) clearTimeout(task.timer);
      if (message.ok) task.resolve(message.data);
      else task.reject(workerError(message.error));
      pump();
    });
    worker.on('error', (error) => failSlot(slot, error instanceof Error ? error : new Error(String(error))));
    worker.on('exit', (code) => {
      if (!slot.retired) failSlot(slot, new Error(`重型读 worker 意外退出(${code})`));
    });
    // 不让 worker 阻止进程正常退出；运行期间消息照常处理。
    worker.unref();
    return slot;
  } catch (error) {
    console.error('[重型读worker] 启动失败，退回主进程执行:', error instanceof Error ? error.message : error);
    poolDisabled = true;
    return null;
  }
}

function failSlot(slot: WorkerSlot, error: Error) {
  if (slot.retired) return;
  slot.retired = true;
  const index = slots.indexOf(slot);
  if (index >= 0) slots.splice(index, 1);
  try { void slot.worker.terminate(); } catch { /* 已退出 */ }
  const task = slot.task;
  slot.task = null;
  if (task) {
    if (task.timer) clearTimeout(task.timer);
    task.reject(error);
  }
  // 尝试补一个 worker；连续失败时池自然禁用，主进程执行兜底。
  ensureSlots();
  pump();
}

function ensureSlots() {
  while (!poolDisabled && slots.length < WORKER_COUNT) {
    const slot = spawnSlot();
    if (!slot) break;
    slots.push(slot);
  }
}

function ensurePool() {
  if (poolStarted) return;
  poolStarted = true;
  if (!fs.existsSync(WORKER_FILE)) {
    console.warn('[重型读worker] 未找到', WORKER_FILE, '，重型读继续在主进程执行');
    poolDisabled = true;
    return;
  }
  if (!invalidationHooked) {
    invalidationHooked = true;
    onHeavyReadCacheInvalidation(() => {
      for (const slot of slots) {
        try { slot.worker.postMessage({ type: 'invalidate' }); } catch { /* worker 正在退出 */ }
      }
    });
  }
  ensureSlots();
}

function pump() {
  while (queue.length > 0) {
    const slot = slots.find((candidate) => !candidate.retired && candidate.task === null);
    if (!slot) return;
    const task = queue.shift()!;
    task.slot = slot;
    slot.task = task;
    task.timer = setTimeout(() => {
      if (slot.task === task) {
        failSlot(slot, new Error(`重型读超时(${Math.round(TASK_TIMEOUT_MS / 1000)}秒)`));
      }
    }, TASK_TIMEOUT_MS);
    try {
      slot.worker.postMessage({ id: task.id, name: task.name, input: task.input });
    } catch (error) {
      failSlot(slot, error instanceof Error ? error : new Error(String(error)));
    }
  }
}

/**
 * 在 worker 线程执行重型只读计算。worker 不可用时调用 fallback 在主进程执行。
 * 结果经 structured clone 传回，调用方应只依赖可序列化数据。
 */
export async function runHeavyRead<T>(name: string, input: unknown, fallback: () => Promise<T>): Promise<T> {
  ensurePool();
  if (poolDisabled || slots.length === 0) return fallback();
  return new Promise<T>((resolve, reject) => {
    queue.push({
      id: nextTaskId++,
      name,
      input,
      resolve: (value: any) => resolve(value as T),
      reject,
      timer: null,
      slot: null,
    });
    pump();
  });
}

export function heavyReadWorkerStatus() {
  return {
    disabled: poolDisabled,
    workerFile: WORKER_FILE,
    workers: slots.length,
    queued: queue.length,
  };
}
