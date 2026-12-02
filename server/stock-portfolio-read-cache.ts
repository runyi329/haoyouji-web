/** Process-local SELECT/derived singleflight. Never share transaction snapshots across executors. */
export class StockPortfolioReadCache<T> {
  private executors = new WeakMap<object, Map<string, { revision: string; generation: number; until: number; pending: boolean; promise: Promise<T> }>>();
  private generations = new Map<string, number>();
  constructor(private readonly ttlMs = 15_000) {}
  clear(scope?: string): void {
    if (scope !== undefined) { this.generations.set(scope, (this.generations.get(scope) ?? 0) + 1); return; }
    this.executors = new WeakMap();
    this.generations.clear();
  }
  read(executor: object, scope: string, revision: string, load: () => Promise<T>): Promise<T> {
    let entries = this.executors.get(executor);
    if (!entries) { entries = new Map(); this.executors.set(executor, entries); }
    const saved = entries.get(scope);
    const generation = this.generations.get(scope) ?? 0;
    if (saved?.revision === revision && saved.generation === generation && (saved.pending || saved.until > Date.now())) return saved.promise;
    const entry = { revision, generation, until: 0, pending: true, promise: Promise.resolve().then(load) };
    entries.set(scope, entry);
    void entry.promise.then(() => {
      entry.pending = false;
      entry.until = Date.now() + this.ttlMs;
    }, () => { if (entries!.get(scope) === entry) entries!.delete(scope); });
    return entry.promise;
  }
}
