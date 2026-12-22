import "dotenv/config";
import { runEthClaimSettlement } from "../eth-claim";
import { getDbConnection } from "../db";
(async () => {
  const res = await runEthClaimSettlement({ force: true, skipTermination: true });
  console.log("[补跑]", res);
  try { await (await getDbConnection() as any)?.end?.(); } catch { /* ignore */ }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
