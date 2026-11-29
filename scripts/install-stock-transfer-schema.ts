#!/usr/bin/env -S npx tsx
/** Explicit maintenance command, NOT imported by the application or called by any read/save route.
 * Usage: pnpm exec tsx scripts/install-stock-transfer-schema.ts --check
 * Install: pnpm exec tsx scripts/install-stock-transfer-schema.ts --apply --confirm-schema-change
 * Use a reviewed maintenance DATABASE_URL. This changes schema metadata only; no business rows.
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { createHash } from 'node:crypto';
import { installStockTransferSchema, stockTransferSchemaReady } from '../server/stock-participation-transfer';

const flags = process.argv.slice(2);
const applying = flags.includes('--apply');
if (flags.some(flag => !['--check','--apply','--confirm-schema-change'].includes(flag))
  || applying && !flags.includes('--confirm-schema-change')
  || flags.includes('--check') && applying) {
  console.error('Use --check, or explicitly --apply --confirm-schema-change after authorizing maintenance.');
  process.exit(2);
}
const url = process.env.ORIGINAL_DATABASE_URL || process.env.DATABASE_URL;
if (!url) { console.error('A reviewed maintenance DATABASE_URL is required.'); process.exit(2); }
const conn = await mysql.createConnection({ uri: url, charset: 'utf8mb4', connectTimeout: 15000, dateStrings: true });
let locked = false;
try {
  if (!applying) {
    console.log(JSON.stringify({ schemaReady: await stockTransferSchemaReady(conn), businessRowsWritten: 0 }));
  } else {
    const [lockRows] = await conn.execute<any[]>("SELECT GET_LOCK('stock-transfer-schema-v1',0) AS acquired");
    locked = Number(lockRows[0]?.acquired) === 1;
    if (!locked) throw new Error('Another explicit migration is running.');
    const evidence = async () => {
      const [rows] = await conn.execute('SELECT * FROM ledger_stock_lot_participations ORDER BY id');
      return { rows: Array.isArray(rows) ? rows.length : 0,
        sha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex') };
    };
    const before = await evidence();
    await installStockTransferSchema(conn);
    const after = await evidence();
    if (before.sha256 !== after.sha256) throw new Error('Participation evidence changed during maintenance; inspect concurrent business writes. No row restoration is performed by this schema-only command.');
    console.log(JSON.stringify({ schemaReady: true, existingRows: after.rows,
      existingRowsUnchanged: true, businessRowsWritten: 0, evidenceSha256: after.sha256 }));
  }
} catch {
  console.error('Transfer schema check/install did not complete. Review maintenance access and schema compatibility; credentials and database payloads are not printed.');
  process.exitCode = 1;
} finally {
  if (locked) await conn.execute("SELECT RELEASE_LOCK('stock-transfer-schema-v1')");
  await conn.end();
}
