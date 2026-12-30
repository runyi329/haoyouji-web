// 重型读工作线程与主进程之间的缓存失效广播。
// 37号股票标签总盘/概览计算单次可达 30-100 秒，放在 worker 线程执行，
// 主进程事件循环不再被占满；主进程写入后需同步清空 worker 内缓存。
// 本模块不导入任何其他模块，避免循环依赖。
type HeavyReadCacheInvalidationListener = () => void;

const listeners = new Set<HeavyReadCacheInvalidationListener>();

export function onHeavyReadCacheInvalidation(listener: HeavyReadCacheInvalidationListener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function notifyHeavyReadCacheInvalidation(): void {
  for (const listener of Array.from(listeners)) {
    try { listener(); } catch { /* 广播失败不影响主流程 */ }
  }
}
