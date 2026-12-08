import { createHash } from 'node:crypto';
import type { CryptoPortfolioDailyPayload } from './shared/crypto-portfolio-calendar';

/**
 * Derived snapshots are a durable read cache, never a replacement for the immutable
 * publication table. A revision is identified by the policy label, activation day,
 * downside-rule fingerprint and the exact set of published snapshot rows.
 */
export const CRYPTO_PORTFOLIO_DERIVED_HEAD_TABLE_DDL = `CREATE TABLE IF NOT EXISTS ledger_crypto_portfolio_derived_heads (
  ledger_id INT NOT NULL, category_id INT NOT NULL, policy_version VARCHAR(80) NOT NULL,
  revision CHAR(64) NOT NULL, computed_through DATE NOT NULL,
  computed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (ledger_id,category_id,policy_version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

export const CRYPTO_PORTFOLIO_DERIVED_SNAPSHOT_TABLE_DDL = `CREATE TABLE IF NOT EXISTS ledger_crypto_portfolio_daily_derived_snapshots (
  ledger_id INT NOT NULL, category_id INT NOT NULL, snapshot_date DATE NOT NULL,
  policy_version VARCHAR(80) NOT NULL, revision CHAR(64) NOT NULL,
  payload JSON NOT NULL, computed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (ledger_id,category_id,snapshot_date,policy_version,revision),
  KEY idx_crypto_derived_lookup (ledger_id,category_id,policy_version,revision,snapshot_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

export type CryptoDerivedSnapshotStore = {
  /** Returns a complete derived revision for the expected published dates, or null on miss. */
  read(categoryId: number, revision: string, expectedDates: readonly string[]): Promise<CryptoPortfolioDailyPayload[] | null>;
  /** Persists a newly computed revision. Callers treat failures as a non-fatal cache miss. */
  write(categoryId: number, revision: string, payloads: readonly CryptoPortfolioDailyPayload[]): Promise<void>;
};

const rowsOf = (result: any): any[] => Array.isArray(result?.[0]) ? result[0] : Array.isArray(result) ? result : [];
const missingTable = (error: any) => error?.code === 'ER_NO_SUCH_TABLE' || error?.errno === 1146;

async function withTransaction<T>(conn: any, work: (executor: any) => Promise<T>): Promise<T> {
  // Drizzle 的数据库对象暴露 transaction()，没有 mysql2 的 beginTransaction()。
  if (typeof conn?.transaction === 'function') return conn.transaction(work);
  // getDbConnection() 可能返回连接池代理：池本身不能开启事务，必须取独占连接。
  const executor = typeof conn?.beginTransaction === 'function'
    ? conn
    : typeof conn?.getConnection === 'function' ? await conn.getConnection() : null;
  if (!executor || typeof executor.beginTransaction !== 'function') throw new Error('crypto_derived_transaction_unavailable');
  try {
    await executor.beginTransaction();
    const result = await work(executor);
    await executor.commit();
    return result;
  } catch (error) {
    try { await executor.rollback(); } catch { /* preserve the original cache-write failure */ }
    throw error;
  } finally {
    if (executor !== conn) executor.release?.();
  }
}

export function cryptoDerivedSnapshotRevision(input: {
  categoryId: number;
  policyVersion: string;
  activationDate: string;
  rulesFingerprint: string;
  publicationKey: string;
  historyWatermark: string;
}): string {
  return createHash('sha256').update(JSON.stringify([
    input.categoryId, input.policyVersion, input.activationDate,
    input.rulesFingerprint, input.publicationKey, input.historyWatermark,
  ])).digest('hex');
}

export function createCryptoDerivedSnapshotStore(
  conn: any,
  policyVersion: string,
  ledgerId = 37,
): CryptoDerivedSnapshotStore {
  const decode = (value: any, categoryId: number): CryptoPortfolioDailyPayload => {
    const payload = typeof value === 'string' ? JSON.parse(value) : value;
    if (!payload || payload.ledgerId !== ledgerId || payload.categoryId !== categoryId
      || payload.policyVersion !== policyVersion || typeof payload.snapshotDate !== 'string') {
      throw new Error('invalid_saved_crypto_derived_payload');
    }
    return payload as CryptoPortfolioDailyPayload;
  };

  return {
    async read(categoryId, revision, expectedDates) {
      if (!expectedDates.length) return null;
      try {
        const [headRows] = await conn.execute(
          `SELECT revision, DATE_FORMAT(computed_through,'%Y-%m-%d') AS computed_through
           FROM ledger_crypto_portfolio_derived_heads
           WHERE ledger_id=? AND category_id=? AND policy_version=? LIMIT 1`,
          [ledgerId, categoryId, policyVersion],
        );
        const head = rowsOf(headRows)[0];
        if (!head || head.revision !== revision || head.computed_through < expectedDates[expectedDates.length - 1]) return null;
        const [derivedRows] = await conn.execute(
          `SELECT payload FROM ledger_crypto_portfolio_daily_derived_snapshots
           WHERE ledger_id=? AND category_id=? AND policy_version=? AND revision=?
             AND snapshot_date>=? AND snapshot_date<=? ORDER BY snapshot_date ASC`,
          [ledgerId, categoryId, policyVersion, revision, expectedDates[0], expectedDates[expectedDates.length - 1]],
        );
        const byDate = new Map(rowsOf(derivedRows).map(row => {
          const payload = decode(row.payload, categoryId);
          return [payload.snapshotDate, payload] as const;
        }));
        const payloads = expectedDates.map(date => byDate.get(date));
        return payloads.every((payload): payload is CryptoPortfolioDailyPayload => !!payload) ? payloads : null;
      } catch (error) {
        if (missingTable(error)) return null;
        throw error;
      }
    },

    async write(categoryId, revision, payloads) {
      if (!payloads.length) return;
      const computedThrough = payloads.map(payload => payload.snapshotDate).sort().at(-1)!;
      await withTransaction(conn, async executor => {
        for (const payload of payloads) {
          // History evidence is immutable publication input, not display output.
          const stored = JSON.stringify({ ...payload, historyEvidence: undefined });
          await executor.execute(
            `INSERT INTO ledger_crypto_portfolio_daily_derived_snapshots
             (ledger_id,category_id,snapshot_date,policy_version,revision,payload)
             VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE
             payload=VALUES(payload), computed_at=CURRENT_TIMESTAMP(3)`,
            [ledgerId, categoryId, payload.snapshotDate, policyVersion, revision, stored],
          );
        }
        await executor.execute(
          `INSERT INTO ledger_crypto_portfolio_derived_heads
           (ledger_id,category_id,policy_version,revision,computed_through)
           VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE
           revision=VALUES(revision), computed_through=VALUES(computed_through), computed_at=CURRENT_TIMESTAMP(3)`,
          [ledgerId, categoryId, policyVersion, revision, computedThrough],
        );
      });
    },
  };
}
