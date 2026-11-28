/** Application-owned lifecycle only. Importing this module never registers a timer or runs work. */
export interface D43RootTasks {
  refreshDeribitExpiries(currency: 'BTC' | 'ETH'): Promise<void>;
  refreshDeribitStrikes(currency: 'BTC' | 'ETH'): Promise<void>;
  refreshCryptoPrices(): Promise<void>;
  settleExistingAfFundingRate(): Promise<void>;
  restoreExistingAiTimers(): Promise<void>;
  stopExistingAiTimers(): void;
}

export interface D43TaskLifecycle {
  start(): boolean;
  stop(): void;
  isStarted(): boolean;
}

type D43Environment = Readonly<Record<string, string | undefined>>;

/** Fail closed in previews, auth-bypass and isolated tests, even if a caller invokes start directly. */
export function d43MayStartBackgroundTasks(env: D43Environment): boolean {
  return env.FAST_PREVIEW !== 'true'
    && env.PREVIEW_READONLY !== 'true'
    && env.DEV_BYPASS_AUTH !== 'true'
    && env.NETWORK_FAIL_CLOSED !== '1'
    && env.NODE_ENV !== 'test';
}

export function createD43RootTaskLifecycle(
  tasks: D43RootTasks,
  environment: () => D43Environment = () => process.env,
  onError: (task: string, error: unknown) => void = (task, error) => console.error(`[D43:${task}]`, error),
): D43TaskLifecycle {
  let started = false;
  let generation = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const running = new Set<string>();

  function schedule(name: string, delayMs: number, work: () => Promise<void>, repeatMs?: number) {
    const ownGeneration = generation;
    const timer = setTimeout(async () => {
      timers.delete(timer);
      if (!started || ownGeneration !== generation) return;
      // Warm-up and the daily refresh share a key; never run them concurrently.
      if (!running.has(name)) {
        running.add(name);
        try { await work(); }
        catch (error) { onError(name, error); }
        finally { running.delete(name); }
      }
      // Restoration may be awaiting SQL while the app closes. Remove timers installed by that late result.
      if (name === 'ai-restore' && (!started || ownGeneration !== generation)) tasks.stopExistingAiTimers();
      if (repeatMs !== undefined && started && ownGeneration === generation) {
        schedule(name, repeatMs, work, repeatMs);
      }
    }, delayMs);
    timers.add(timer);
    timer.unref?.();
  }

  const refreshDeribit = async () => {
    await tasks.refreshDeribitExpiries('BTC');
    await tasks.refreshDeribitExpiries('ETH');
    await tasks.refreshDeribitStrikes('BTC');
    await tasks.refreshDeribitStrikes('ETH');
  };

  return {
    start() {
      if (started || !d43MayStartBackgroundTasks(environment())) return false;
      started = true;
      generation += 1;
      const now = new Date();
      const next = new Date(now.getTime());
      next.setUTCHours(16, 0, 0, 0); // Existing daily BJT 00:00 boundary, not a new business policy.
      if (next.getTime() <= now.getTime()) next.setUTCDate(next.getUTCDate() + 1);
      schedule('deribit', 3_000, refreshDeribit);
      schedule('deribit', next.getTime() - now.getTime(), refreshDeribit, 86_400_000);
      schedule('ai-restore', 5_000, tasks.restoreExistingAiTimers);
      schedule('crypto-cache', 15_000, tasks.refreshCryptoPrices, 300_000);
      schedule('af-existing', 60_000, tasks.settleExistingAfFundingRate, 60_000);
      return true;
    },
    stop() {
      if (!started) return;
      started = false;
      generation += 1;
      for (const timer of Array.from(timers)) clearTimeout(timer);
      timers.clear();
      tasks.stopExistingAiTimers();
    },
    isStarted: () => started,
  };
}
