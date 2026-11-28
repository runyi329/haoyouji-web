import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { createD43RootTaskLifecycle, d43MayStartBackgroundTasks } from './miban-architecture-d43-startup';

function tasks() {
  return {
    refreshDeribitExpiries: vi.fn(async () => {}),
    refreshDeribitStrikes: vi.fn(async () => {}),
    refreshCryptoPrices: vi.fn(async () => {}),
    settleExistingAfFundingRate: vi.fn(async () => {}),
    restoreExistingAiTimers: vi.fn(async () => {}),
    stopExistingAiTimers: vi.fn(),
  };
}
afterEach(() => { vi.useRealTimers(); });

describe('D43 explicit app startup owns existing root jobs', () => {
  it('constructs without timers or work and starts only once after explicit application startup', async () => {
    vi.useFakeTimers();
    const work = tasks();
    const lifecycle = createD43RootTaskLifecycle(work, () => ({}));
    expect(vi.getTimerCount()).toBe(0);
    expect(lifecycle.isStarted()).toBe(false);
    expect(lifecycle.start()).toBe(true);
    expect(lifecycle.start()).toBe(false);
    expect(vi.getTimerCount()).toBe(5);
    expect(work.refreshDeribitExpiries).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(work.refreshDeribitExpiries.mock.calls).toEqual([['BTC'], ['ETH']]);
    expect(work.refreshDeribitStrikes.mock.calls).toEqual([['BTC'], ['ETH']]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(work.restoreExistingAiTimers).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10000);
    expect(work.refreshCryptoPrices).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(45000);
    expect(work.settleExistingAfFundingRate).toHaveBeenCalledTimes(1);
    lifecycle.stop();
    expect(vi.getTimerCount()).toBe(0);
    expect(work.stopExistingAiTimers).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(900000);
    expect(work.settleExistingAfFundingRate).toHaveBeenCalledTimes(1);
  });
  it.each([
    { FAST_PREVIEW: 'true' }, { PREVIEW_READONLY: 'true' }, { DEV_BYPASS_AUTH: 'true' },
    { NETWORK_FAIL_CLOSED: '1' }, { NODE_ENV: 'test' },
  ])('fails closed without registering timers in restricted mode %j', env => {
    vi.useFakeTimers();
    expect(d43MayStartBackgroundTasks(env)).toBe(false);
    const work = tasks();
    const lifecycle = createD43RootTaskLifecycle(work, () => env);
    expect(lifecycle.start()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(work.restoreExistingAiTimers).not.toHaveBeenCalled();
  });
  it('keeps the existing daily refresh at BJT midnight / UTC16 and catches task failures', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T15:59:59.000Z'));
    const work = tasks();
    const errors = vi.fn();
    work.refreshCryptoPrices.mockRejectedValue(new Error('existing transport failure'));
    const lifecycle = createD43RootTaskLifecycle(work, () => ({}), errors);
    lifecycle.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(work.refreshDeribitExpiries).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(14000);
    expect(errors).toHaveBeenCalledWith('crypto-cache', expect.any(Error));
    lifecycle.stop();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('does not overlap a long-running operation or reschedule it after stop', async () => {
    vi.useFakeTimers();
    const work = tasks();
    let release: (() => void) | undefined;
    work.settleExistingAfFundingRate.mockImplementation(() => new Promise<void>(resolve => { release = resolve; }));
    const lifecycle = createD43RootTaskLifecycle(work, () => ({}));
    lifecycle.start();
    await vi.advanceTimersByTimeAsync(60000);
    expect(work.settleExistingAfFundingRate).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(180000);
    expect(work.settleExistingAfFundingRate).toHaveBeenCalledTimes(1);
    lifecycle.stop();
    release?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('ships exact existing-file changes only in the private integration patch', () => {
    const privateDir = '/home/ubuntu/miban-platform-architecture-implementation-20261128';
    const manifest = JSON.parse(fs.readFileSync(path.join(privateDir, 'baseline-source-manifest.json'), 'utf8'));
    const patch = fs.readFileSync(path.join(privateDir, 'D43-integration.patch'), 'utf8');
    for (const file of ['server/routers.ts', 'server/db-ai-employee.ts', 'server/_core/index.ts']) {
      expect(patch).toContain(`--- a/${file}`);
      expect(patch).toContain(`+++ b/${file}`);
      expect(manifest.files[file]).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(patch).toContain('startD43RootBackgroundTasks();');
    expect(patch).toContain('-setTimeout(() => {');
  });
});

/** Real import test, no business guard mocks. Automatically enabled once the owned patch is integrated. */
const d43RootIntegrated = fs.readFileSync(path.resolve(import.meta.dirname, 'routers.ts'), 'utf8')
  .includes('export function startD43RootBackgroundTasks()');
describe.skipIf(!d43RootIntegrated && process.env.D43_IMPORT_INTEGRATED !== '1')('D43 integrated root import regression (not run before wiring)', () => {
  it('imports the real appRouter graph without registering a background timer', async () => {
    vi.useFakeTimers();
    const before = vi.getTimerCount();
    await import('./routers');
    expect(vi.getTimerCount()).toBe(before);
  }, 30000);
  it('has no root import-time timer registration in root and AI restoration module', () => {
    for (const file of ['server/routers.ts', 'server/db-ai-employee.ts']) {
      const text = fs.readFileSync(file, 'utf8');
      const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
      const unsafe = tree.statements.filter(node => ts.isExpressionStatement(node)
        && /setTimeout|setInterval|scheduleDeribitDailyRefresh/.test(node.getText(tree)));
      expect(unsafe).toEqual([]);
    }
  });
});
