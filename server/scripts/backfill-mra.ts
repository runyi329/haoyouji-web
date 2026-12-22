import "dotenv/config";
/**
 * 一次性脚本：按 MRA 实时保证金重估规则重算所有订单的时间元账本。
 * 用法：npx tsx server/scripts/backfill-mra.ts [--dry]
 */
import { backfillEthClaimMra } from "../eth-claim";
import { getDbConnection } from "../db";

async function main() {
  const dry = process.argv.includes("--dry");
  const result = await backfillEthClaimMra({ dryRun: dry });
  console.log(JSON.stringify(result, null, 2));
  const pool: any = await getDbConnection();
  try { await pool?.end?.(); } catch { /* ignore */ }
  process.exit(0);
}

main().catch((error) => {
  console.error("[回填] 失败", error);
  process.exit(1);
});
