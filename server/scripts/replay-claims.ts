import "dotenv/config";
import { runEthClaimSettlement, utcDate, utcDayStartMs, utcDaysBetween } from "../eth-claim";
import { getDbConnection } from "../db";
const DAY = 86_400_000;
(async () => {
  const pool: any = await getDbConnection();
  const ids = (process.argv[2] ?? "").split(",").map(Number).filter(Boolean);
  for (const id of ids) {
    const [rows] = await pool.execute("SELECT id, created_at_ms, sold_at_ms, full_paid_at_ms FROM eth_claims WHERE id = ?", [id]) as any[];
    const r = (rows as any[])[0];
    const first = utcDate(Number(r.created_at_ms));
    const status = r.sold_at_ms != null ? "sold" : r.full_paid_at_ms != null ? "full_paid" : "active";
    await pool.execute("UPDATE eth_claims SET company_time = 0, client_time = 0, last_settle_date = ?, status = ?, ct_frozen = 0 WHERE id = ?", [first, status, id]);
    await pool.execute("DELETE FROM eth_claim_day_factors WHERE claim_id = ?", [id]);
    await pool.execute("DELETE FROM eth_claim_daily_snapshots WHERE claim_id = ?", [id]);
    const today = utcDate(Date.now());
    const n = utcDaysBetween(first, today);
    for (let i = 1; i <= n; i += 1) {
      const date = utcDate(utcDayStartMs(first) + i * DAY);
      await pool.execute("DELETE FROM eth_claim_settlement_runs WHERE settle_date = ?", [date]);
      const res = await runEthClaimSettlement({ now: utcDayStartMs(date) + DAY / 2, force: true, skipTermination: true });
      console.log(id, date, res.ran, res.reason);
    }
  }
  const [after] = await pool.execute("SELECT id,status,company_time,client_time FROM eth_claims ORDER BY id") as any[];
  console.table(after);
  try { await pool?.end?.(); } catch { /* ignore */ }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
