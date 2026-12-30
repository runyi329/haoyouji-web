// 37号股票标签重型只读计算的工作线程入口（构建产物：dist/heavy-read-worker.js）。
// 只执行只读计算；权限校验仍由这些函数内部按 userId/isViewingAs 完成。
import 'dotenv/config';
import { parentPort } from 'node:worker_threads';
import {
  getStockTagPortfolio,
  getStockTagPublicPortfolio,
  getStockTagCalendar,
  getMyStockTagParticipantPortfolio,
  getMyStockTagOverview,
  getStockTagDailySnapshots,
  getStockTagCurrentMarketValue,
  invalidateStockTagReadCachesForWorker,
} from './ledger-stock-portfolio';

const READERS: Record<string, (input: any) => Promise<any>> = {
  getStockTagPortfolio,
  getStockTagPublicPortfolio,
  getStockTagCalendar,
  getMyStockTagParticipantPortfolio,
  getMyStockTagOverview,
  getStockTagDailySnapshots,
  getStockTagCurrentMarketValue,
};

const port = parentPort;
if (!port) throw new Error('heavy-read-worker 必须作为 worker_threads 启动');

port.on('message', async (message: any) => {
  if (!message || typeof message !== 'object') return;
  if (message.type === 'invalidate') {
    try { invalidateStockTagReadCachesForWorker(); } catch { /* 清缓存失败不影响后续读取 */ }
    return;
  }
  const { id, name, input } = message;
  const reader = READERS[String(name)];
  if (!reader) {
    port.postMessage({ id, ok: false, error: { message: `未知的重型读任务: ${String(name)}` } });
    return;
  }
  try {
    const data = await reader(input || {});
    port.postMessage({ id, ok: true, data });
  } catch (error: any) {
    port.postMessage({
      id,
      ok: false,
      error: { message: error instanceof Error ? error.message : String(error), code: error?.code },
    });
  }
});
