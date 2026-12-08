import { describe, expect, it, vi } from 'vitest';
import { CRYPTO_PORTFOLIO_POLICY_VERSION } from '../shared/crypto-portfolio-policy';
import { createCryptoDerivedSnapshotStore, cryptoDerivedSnapshotRevision,
  type CryptoDerivedSnapshotStore } from './crypto-portfolio-derived-snapshots';
import type { CryptoPortfolioDailyPayload } from './shared/crypto-portfolio-calendar';

const categoryId = 81;
const payload = (date: string): CryptoPortfolioDailyPayload => ({
  ledgerId: 37, categoryId, snapshotDate: date, policyVersion: CRYPTO_PORTFOLIO_POLICY_VERSION,
  activationDate: '2026-11-21', total: {} as any, members: {}, observations: {},
  quotes: [], fx: { usdt: null, usd: null }, publishedAt: `${date}T15:05:03+08:00`,
});

function fixture() {
  const state: { head: any; rows: Map<string, any>; failHead?: boolean } = { head: null, rows: new Map() };
  const execute = vi.fn(async (sql: string, params: any[]) => {
    if (sql.includes('FROM ledger_crypto_portfolio_derived_heads')) return [state.head ? [state.head] : []];
    if (sql.includes('FROM ledger_crypto_portfolio_daily_derived_snapshots')) {
      const [ledgerId, category, policy, revision, from, to] = params;
      return [[...state.rows.values()].filter(row => row.ledger_id === ledgerId && row.category_id === category
        && row.policy_version === policy && row.revision === revision
        && row.snapshot_date >= from && row.snapshot_date <= to)];
    }
    if (sql.includes('INSERT INTO ledger_crypto_portfolio_daily_derived_snapshots')) {
      const [ledgerId, category, date, policy, revision, value] = params;
      state.rows.set(`${date}:${revision}`, { ledger_id: ledgerId, category_id: category,
        snapshot_date: date, policy_version: policy, revision, payload: value });
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('INSERT INTO ledger_crypto_portfolio_derived_heads')) {
      if (state.failHead) throw new Error('head write failed');
      const [ledgerId, category, policy, revision, computedThrough] = params;
      state.head = { ledger_id: ledgerId, category_id: category, policy_version: policy,
        revision, computed_through: computedThrough };
      return [{ affectedRows: 1 }];
    }
    throw new Error(`unexpected SQL ${sql}`);
  });
  const conn = { execute, beginTransaction: vi.fn(), commit: vi.fn(), rollback: vi.fn() };
  return { state, conn, store: createCryptoDerivedSnapshotStore(conn, CRYPTO_PORTFOLIO_POLICY_VERSION) };
}

describe('crypto portfolio durable derived snapshots', () => {
  it('revision is stable for the same publication/rules/history watermark and changes for each input', () => {
    const base = { categoryId, policyVersion: CRYPTO_PORTFOLIO_POLICY_VERSION, activationDate: '2026-11-21',
      rulesFingerprint: 'rules-a', publicationKey: '2026-11-21|a;2026-11-22|b', historyWatermark: 'p:1:...' };
    const revision = cryptoDerivedSnapshotRevision(base);
    expect(revision).toMatch(/^[0-9a-f]{64}$/);
    expect(cryptoDerivedSnapshotRevision({ ...base })).toBe(revision);
    for (const change of [{ rulesFingerprint: 'rules-b' }, { publicationKey: '2026-11-21|a' },
      { historyWatermark: 'p:2:...' }, { activationDate: '2026-11-22' }]) {
      expect(cryptoDerivedSnapshotRevision({ ...base, ...change })).not.toBe(revision);
    }
  });

  it('read requires a matching head and every expected published date, and returns expected order only', async () => {
    const { state, store } = fixture();
    const revision = 'a'.repeat(64);
    await store.write(categoryId, revision, [payload('2026-11-22'), payload('2026-11-21')]);
    expect(await store.read(categoryId, revision, ['2026-11-21', '2026-11-22'])).toEqual([
      expect.objectContaining({ snapshotDate: '2026-11-21' }),
      expect.objectContaining({ snapshotDate: '2026-11-22' }),
    ]);
    expect(await store.read(categoryId, 'b'.repeat(64), ['2026-11-21', '2026-11-22'])).toBeNull();
    expect(await store.read(categoryId, revision, ['2026-11-21', '2026-11-22', '2026-11-23'])).toBeNull();
    // An extra saved row cannot shift the requested dates.
    state.rows.set('2026-11-23:extra', { ledger_id: 37, category_id: categoryId, snapshot_date: '2026-11-23',
      policy_version: CRYPTO_PORTFOLIO_POLICY_VERSION, revision, payload: JSON.stringify(payload('2026-11-23')) });
    expect((await store.read(categoryId, revision, ['2026-11-21', '2026-11-22']))?.map(row => row.snapshotDate))
      .toEqual(['2026-11-21', '2026-11-22']);
  });

  it('missing derived tables are a cache miss, never a read failure', async () => {
    const store = createCryptoDerivedSnapshotStore({ execute: vi.fn(async () => {
      throw Object.assign(new Error('missing'), { code: 'ER_NO_SUCH_TABLE', errno: 1146 });
    }) }, CRYPTO_PORTFOLIO_POLICY_VERSION);
    expect(await store.read(categoryId, 'a'.repeat(64), ['2026-11-21'])).toBeNull();
  });

  it('write is one transaction, stores max computed date, and rolls back on failure', async () => {
    const { state, conn, store } = fixture();
    const revision = 'c'.repeat(64);
    await store.write(categoryId, revision, [payload('2026-11-21'), payload('2026-11-23'), payload('2026-11-22')]);
    expect(conn.beginTransaction).toHaveBeenCalledTimes(1);
    expect(conn.commit).toHaveBeenCalledTimes(1);
    expect(conn.rollback).not.toHaveBeenCalled();
    expect(state.head).toMatchObject({ ledger_id: 37, category_id: categoryId,
      policy_version: CRYPTO_PORTFOLIO_POLICY_VERSION, revision, computed_through: '2026-11-23' });
    expect(JSON.parse(state.rows.get(`2026-11-22:${revision}`)!.payload)).not.toHaveProperty('historyEvidence');

    const failing = fixture();
    failing.state.failHead = true;
    await expect(failing.store.write(categoryId, revision, [payload('2026-11-21')])).rejects.toThrow('head write failed');
    expect(failing.conn.rollback).toHaveBeenCalledTimes(1);
    expect(failing.conn.commit).not.toHaveBeenCalled();
  });

  it('write borrows an exclusive connection from a mysql2 pool and releases it', async () => {
    const pooled = { execute: vi.fn(async () => [{}]), beginTransaction: vi.fn(), commit: vi.fn(),
      rollback: vi.fn(), release: vi.fn() };
    const pool = { getConnection: vi.fn(async () => pooled), execute: vi.fn(async () => {
      throw new Error('pool-level execute must not be used for a transaction');
    }) };
    const store = createCryptoDerivedSnapshotStore(pool, CRYPTO_PORTFOLIO_POLICY_VERSION);
    await store.write(categoryId, 'e'.repeat(64), [payload('2026-11-21')]);
    expect(pool.getConnection).toHaveBeenCalledTimes(1);
    expect(pooled.beginTransaction).toHaveBeenCalledTimes(1);
    expect(pooled.commit).toHaveBeenCalledTimes(1);
    expect(pooled.release).toHaveBeenCalledTimes(1);
    expect(pool.execute).not.toHaveBeenCalled();
  });

  it('an empty write is a no-op and an empty read never queries the database', async () => {
    const { conn, store } = fixture();
    await store.write(categoryId, 'd'.repeat(64), []);
    expect(conn.beginTransaction).not.toHaveBeenCalled();
    expect(await store.read(categoryId, 'd'.repeat(64), [])).toBeNull();
    expect(conn.execute).not.toHaveBeenCalled();
  });
});
