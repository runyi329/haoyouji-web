import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLogisticsService, LOGISTICS_MIN_INTERVAL_MS } from "./miban-logistics";
const NOW = Date.parse("2026-11-28T07:00:00.000Z"), input = { trackingCompany: "顺丰速运", trackingNo: "SF1234567890" };
const id = createHash("sha256").update("shunfeng" + input.trackingNo).digest("hex");
let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "health-cache-fabricated-")); vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("NETWORK_FAIL_CLOSED"); })); });
afterEach(async () => { vi.unstubAllGlobals(); await rm(dir, { recursive: true, force: true }); });
function fixture(storageDir = dir, state = "2", age = 1, error: string | null = null) {
  const query = vi.fn(async () => { throw new Error("QUERY_FORBIDDEN"); });
  const subscribe = vi.fn(async () => { throw new Error("SUBSCRIBE_FORBIDDEN"); });
  const resolver = vi.fn(() => { throw new Error("INJECTED_PROVIDER_RESOLVER_FORBIDDEN"); });
  const service = createLogisticsService({ storageDir, clock: () => NOW, config: { queryConfigured: true, subscriptionEnabled: false }, provider: { queryKuaidi100: query, subscribeKuaidi100: subscribe, resolveCarrierCode: resolver } });
  const cache = { version: 1, carrierCode: "shunfeng", trackingNo: input.trackingNo, state,
    records: [{ time: "2026-11-28 06:59:59", context: "PRIVATE_ADDRESS_13800138000" }], updatedAt: new Date(NOW - age).toISOString(), source: "push", lastQueryAttemptAt: null, queryPhoneHash: null, queryError: error, queryCode: "200",
    subscription: { status: "disabled", salt: null, lastAttemptAt: null, phoneHash: null, message: null, code: null }, lastCallbackDigest: null, callbackDigests: [], PRIVATE_KEY: "SECRET" };
  return { service, query, subscribe, resolver, cache };
}
describe("E cache-only可信物流事实读取", () => {
  it("missing directories/cache are unknown without mkdir/lock creation/provider/config calls", async () => {
    const missing = join(dir, "never-created"), f = fixture(missing);
    expect(await f.service.getShipmentLogisticsCacheOnly(input)).toMatchObject({ state: "unknown", exception: false, sourceAt: null });
    await expect(stat(missing)).rejects.toMatchObject({ code: "ENOENT" }); expect(await readdir(dir)).toEqual([]);
    expect(f.query).not.toHaveBeenCalled(); expect(f.subscribe).not.toHaveBeenCalled(); expect(f.resolver).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["2", "13", "14"])("fresh official state %s is exception and masks identity/private fields, file bytes unchanged", async state => {
    const f = fixture(dir, state), path = join(dir, `${id}.json`), bytes = JSON.stringify(f.cache); await writeFile(path, bytes);
    const before = (await stat(path)).mtimeMs, result = await f.service.getShipmentLogisticsCacheOnly(input);
    expect(result).toMatchObject({ state: "known", carrierState: state, source: "push", stale: false, exception: true, trackingNoMasked: "****7890" });
    expect(JSON.stringify(result)).not.toMatch(/SECRET|PRIVATE|13800138000|SF1234567890|salt|records|queryError/);
    expect(await readFile(path, "utf8")).toBe(bytes); expect((await stat(path)).mtimeMs).toBe(before); expect(await readdir(dir)).toEqual([`${id}.json`]);
    expect(f.query).not.toHaveBeenCalled(); expect(f.subscribe).not.toHaveBeenCalled(); expect(f.resolver).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["0", "1", "3", "4", "6", "301", "999"])("nonexception carrier state %s is never invented as anomaly", async state => {
    const f = fixture(dir, state); await writeFile(join(dir, `${id}.json`), JSON.stringify(f.cache)); expect((await f.service.getShipmentLogisticsCacheOnly(input)).exception).toBe(false);
  });
  it.each([LOGISTICS_MIN_INTERVAL_MS, LOGISTICS_MIN_INTERVAL_MS + 1])("stale boundary age %s is historical known, not current anomaly", async age => {
    const f = fixture(dir, "2", age); await writeFile(join(dir, `${id}.json`), JSON.stringify(f.cache)); expect(await f.service.getShipmentLogisticsCacheOnly(input)).toMatchObject({ state: "known", stale: true, exception: false });
  });
  it("service quota/error does not manufacture parcel exception; no records/source/state/future timestamp is unknown", async () => {
    const f = fixture(dir, "2", 1, "PRIVATE_QUOTA"); const path = join(dir, `${id}.json`); await writeFile(path, JSON.stringify(f.cache));
    expect(await f.service.getShipmentLogisticsCacheOnly(input)).toMatchObject({ state: "known", stale: true, exception: false });
    for (const extra of [{ records: [] }, { source: null }, { state: null }, { updatedAt: new Date(NOW + 1).toISOString() }]) {
      await writeFile(path, JSON.stringify({ ...f.cache, ...extra })); expect(await f.service.getShipmentLogisticsCacheOnly(input)).toMatchObject({ state: "unknown", exception: false, sourceAt: null });
    }
  });
  it("corrected waybill reads different file, never leaks old exception; signed-off state remains nonexception", async () => {
    const f = fixture(); await writeFile(join(dir, `${id}.json`), JSON.stringify(f.cache));
    expect(await f.service.getShipmentLogisticsCacheOnly({ ...input, trackingNo: "SFNEW" })).toMatchObject({ state: "unknown", exception: false });
    await writeFile(join(dir, `${id}.json`), JSON.stringify({ ...f.cache, state: "3" })); expect(await f.service.getShipmentLogisticsCacheOnly(input)).toMatchObject({ state: "known", exception: false, carrierState: "3" });
  });
  it("corrupt/mismatched/oversized/symlink/directory cache errors are closed and not rewritten", async () => {
    const f = fixture(), path = join(dir, `${id}.json`);
    for (const bytes of ["{bad", JSON.stringify({ ...f.cache, trackingNo: "DIFFERENT" }), JSON.stringify({ ...f.cache, records: [{ time: "2026-02-30 00:00:00", context: "bad" }] }), "x".repeat(1024 * 1024 + 1)]) {
      await writeFile(path, bytes); expect(await f.service.getShipmentLogisticsCacheOnly(input)).toMatchObject({ state: "error", exception: false }); expect(await readFile(path, "utf8")).toBe(bytes);
    }
    await rm(path); const target = join(dir, "fixture-secret"); await writeFile(target, JSON.stringify(f.cache)); await symlink(target, path);
    expect(await f.service.getShipmentLogisticsCacheOnly(input)).toMatchObject({ state: "error", exception: false }); await rm(path); await mkdir(path);
    expect(await f.service.getShipmentLogisticsCacheOnly(input)).toMatchObject({ state: "error", exception: false }); expect(f.query).not.toHaveBeenCalled(); expect(f.subscribe).not.toHaveBeenCalled();
  });
  it("invalid tracking input unsupported carrier is unknown and no files changed", async () => {
    const f = fixture(); for (const trackingNo of ["../secret", "<bad>", "", "a".repeat(65)]) expect(await f.service.getShipmentLogisticsCacheOnly({ ...input, trackingNo })).toMatchObject({ state: "unknown", exception: false });
    expect(await f.service.getShipmentLogisticsCacheOnly({ ...input, trackingCompany: "not-a-carrier" })).toMatchObject({ state: "unknown", exception: false }); expect(await readdir(dir)).toEqual([]);
  });
});
