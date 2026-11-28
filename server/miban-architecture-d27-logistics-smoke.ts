import { createHash } from "node:crypto";
import { queryKuaidi100, subscribeKuaidi100, verifyKuaidi100Callback } from "./miban-logistics-provider";
import { D27_LOGISTICS_CARRIERS, getD27ShipmentCapability } from "../shared/miban-architecture-d27-logistics";

// This smoke never imports db/service runtime or reads credentials/cache/configuration.
// Production smoke requires a separate, explicit authorization; --live fails closed.
export async function runD27OfflineSmoke() {
  let calls = 0;
  const dependencies = { env: {}, fetch: (async () => { calls++; throw new Error("External network forbidden"); }) as typeof fetch };
  const shipment = { carrierCode: "zhongtong", trackingNo: "D27-OFFLINE-ONLY" };
  const query = await queryKuaidi100(shipment, dependencies);
  const subscription = await subscribeKuaidi100({ ...shipment, callbackUrl: "https://offline.invalid/callback", salt: "d27-isolated-fixture-not-a-secret" }, dependencies);
  const httpRejected = await subscribeKuaidi100({ ...shipment, callbackUrl: "http://offline.invalid/callback", salt: "d27-isolated-fixture-not-a-secret" }, dependencies);
  const param = '{"d27":"offline-signature-fixture"}', salt = "d27-isolated-fixture-not-a-secret";
  const sign = createHash("md5").update(param + salt).digest("hex");
  const signature = verifyKuaidi100Callback(param, sign, salt) && !verifyKuaidi100Callback(param + " ", sign, salt);
  if (calls !== 0 || query.code !== "NOT_CONFIGURED" || subscription.code !== "NOT_CONFIGURED" || httpRejected.code !== "INVALID_INPUT" || !signature || D27_LOGISTICS_CARRIERS.length !== 11) throw new Error("D27 offline invariant failed");
  return { mode: "offline", externalRequests: calls, credentialsRead: false, existingCacheTouched: false,
    carrierCount: D27_LOGISTICS_CARRIERS.length, supportedRange: "6-32", query: query.code, subscription: subscription.code, httpCallback: httpRejected.code,
    signatureFixtureVerified: signature, oversizedCapability: getD27ShipmentCapability("中通", "A".repeat(33)).mode,
    productionEvidence: "unknown", productionQuery: "not_run", productionCallback: "not_run", productionRestart: "not_run", quota: "unknown" };
}
if (process.argv[1]?.endsWith("miban-architecture-d27-logistics-smoke.ts")) {
  if (process.argv.slice(2).some(arg => arg !== "--offline")) {
    console.error("D27默认仅离线；生产查询/订阅/回调/重启/额度核验需另获明确授权，本脚本不支持外网启用。");
    process.exitCode = 2;
  } else { runD27OfflineSmoke().then(result => console.log(JSON.stringify(result, null, 2))).catch(() => { console.error("D27离线smoke失败"); process.exitCode = 1; }); }
}
