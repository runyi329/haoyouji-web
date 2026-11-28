import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLogisticsService } from "./miban-logistics";
import { createD27LogisticsEvidenceService, type D27Connection } from "./miban-architecture-d27-logistics-evidence";
import { assertMibanExecutionIdentity } from "./miban-execution-identity";
import { runD27OfflineSmoke } from "./miban-architecture-d27-logistics-smoke";
import { D27_CHECKS, D27_LOGISTICS_CARRIERS, d27EvidenceSchema, evaluateD27LaunchEvidence, getD27ShipmentCapability, getD27SubscriptionEvidence, resolveD27CarrierCode, type D27Check, type D27Evidence, type D27Event } from "../shared/miban-architecture-d27-logistics";
const NOW = 1795859000000, DIGEST = "a".repeat(64);
const scope = { deploymentRef: "release-d27", accountRef: "account-evidence-ref", carrierCode: "zhongtong" as const };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function evidence(n = 1, check: D27Check = "query", overrides: Partial<D27Evidence> = {}): D27Evidence {
  const proofs = {
    query: { kind: "query", resultCode: "200", recordCount: 1, parcelDigest: DIGEST },
    subscription: { kind: "subscription", resultCode: "501", parcelDigest: DIGEST },
    https_callback: { kind: "https_callback", origin: "https://owned.example/", signatureVerified: true, durablyPersisted: true, parcelDigest: DIGEST, payloadDigest: DIGEST },
    restart_persistence: { kind: "restart_persistence", beforeProcessRef: "process-1", afterProcessRef: "process-2", persistedDigest: DIGEST, rereadDigest: DIGEST, parcelDigest: DIGEST },
    quota: { kind: "quota", planRef: "approved-plan-ref", remainingUnits: "12345678901234567890" },
  };
  return d27EvidenceSchema.parse({ ...scope, requestId: id(n), check, outcome: "passed", authorizationRef: "authorization-real-ref", evidenceRef: "real-evidence-ref", evidenceSha256: DIGEST,
    observedAt: NOW - 1000, validUntil: NOW + 10000, proof: proofs[check], ...overrides });
}
function event(v: D27Evidence, actorId = "1", createdAt = NOW): D27Event {
  return { requestId: v.requestId, subjectId: v.requestId, actorId, action: "register", inputHash: createHash("sha256").update(JSON.stringify(v)).digest("hex"), input: v, createdAt };
}
function reviewed(v: D27Evidence, reviewer = "2", decision = "approved"): D27Event[] {
  const r = { requestId: id(Number(v.requestId.slice(-12)) + 100), subjectId: v.requestId, decision, reviewRef: "independent-review-ref" };
  return [event(v), { requestId: r.requestId, subjectId: v.requestId, actorId: reviewer, action: "review", inputHash: "", input: r as any, createdAt: NOW }];
}
// SQL fixture models transactional state only; it does not prove MySQL, physical restart or third-party service.
function fixture() {
  const persisted = new Map<string, Record<string, unknown>>(); const roles = new Map([[1, "super_admin"], [2, "super_admin"]]);
  const log: string[] = []; let failInsert = false, failCommit = false, failRollback = false, failRelease = false, missingTable = false;
  const connection = async (): Promise<D27Connection> => {
    let working = new Map(persisted), active = false;
    return {
      async beginTransaction() { log.push("BEGIN"); active = true; working = new Map(persisted); },
      async commit() { log.push("COMMIT"); if (failCommit) throw new Error("ambiguous commit"); working.forEach((v, k) => persisted.set(k, v)); active = false; },
      async rollback() { log.push("ROLLBACK"); if (failRollback) throw new Error("rollback unknown"); active = false; working = new Map(persisted); },
      async release() { log.push("RELEASE"); if (failRelease) throw new Error("release unknown"); },
      async execute(sql, values = []) {
        log.push(sql);
        if (sql.startsWith("SELECT id,role FROM users")) { if (!active || !sql.endsWith("FOR SHARE")) throw new Error("Actor not locked in transaction"); const role = roles.get(values[0] as number); return [[...(role ? [{ id: values[0], role }] : [])], []]; }
        if (sql.startsWith("CREATE TABLE")) { if (active) throw new Error("DDL in transaction"); return [[], []]; }
        if (missingTable) throw Object.assign(new Error("missing table"), { code: "ER_NO_SUCH_TABLE" });
        if (sql.startsWith("INSERT INTO")) {
          if (failInsert) throw new Error("late audit failure");
          const [request_id, subject_id, scope_key, action, actor_id, input_hash, input_json, response_json, created_at] = values;
          if (working.has(String(request_id))) throw new Error("duplicate key");
          working.set(String(request_id), { request_id, subject_id, scope_key, action, actor_id, input_hash, input_json, response_json, created_at }); return [{ affectedRows: 1 }, []];
        }
        if (sql.includes("WHERE request_id=?")) { const row = working.get(String(values[0])); return [[...(row && (!sql.includes("action='register'") || row.action === "register") ? [row] : [])], []]; }
        if (sql.includes("WHERE subject_id=?")) return [[...working.values()].filter(v => v.subject_id === values[0] && v.action === "review"), []];
        if (sql.includes("WHERE scope_key=?")) return [[...working.values()].filter(v => v.scope_key === values[0]).sort((a, b) => Number(b.created_at) - Number(a.created_at)), []];
        throw new Error(`Unexpected SQL: ${sql}`);
      },
    };
  };
  return { persisted, roles, log, connection, service: createD27LogisticsEvidenceService({ connection, now: () => NOW }),
    fail: (which: "insert" | "commit" | "rollback" | "release" | "missing") => { if (which === "insert") failInsert = true; if (which === "commit") failCommit = true; if (which === "rollback") failRollback = true; if (which === "release") failRelease = true; if (which === "missing") missingTable = true; } };
}
describe("D27 provider capability and offline smoke", () => {
  it("uses eleven existing carrier names and preserves aliases without guessing other companies", () => {
    expect(D27_LOGISTICS_CARRIERS).toHaveLength(11);
    for (const c of D27_LOGISTICS_CARRIERS) { expect(resolveD27CarrierCode(c.name)).toBe(c.code); expect(resolveD27CarrierCode(c.code)).toBe(c.code); }
    expect(resolveD27CarrierCode("ZTO")).toBe("zhongtong"); expect(resolveD27CarrierCode("other")).toBeNull();
  });
  it("legacy active or submitted 200/501 is awaiting callback without durable signature evidence", () => {
    expect(getD27SubscriptionEvidence("active", false)).toBe("awaiting_verified_callback");
    expect(getD27SubscriptionEvidence("pending", false)).toBe("awaiting_verified_callback");
    expect(getD27SubscriptionEvidence("active", true)).toBe("verified_callback_received");
    expect(getD27SubscriptionEvidence("disabled", false)).toBe("unknown");
  });
  it.each([5, 6, 32, 33, 64])("does not conflate saved waybill length %i with API eligibility", n => {
    expect(getD27ShipmentCapability("中通", "A".repeat(n)).eligible).toBe(n >= 6 && n <= 32);
    expect(getD27ShipmentCapability("未知公司", "ABC123").mode).toBe("manual_only");
  });
  it("defaults to no network, no credentials and no current service/cache operations", async () => {
    expect(await runD27OfflineSmoke()).toMatchObject({ externalRequests: 0, credentialsRead: false, existingCacheTouched: false, signatureFixtureVerified: true, productionEvidence: "unknown", quota: "unknown" });
  });
  it("keeps the real identity guard and rejects viewing-as before private access", () => {
    expect(() => assertMibanExecutionIdentity({ user: { id: 1 }, realUser: { id: 2 } })).toThrow(/不支持身份代入/);
    expect(() => assertMibanExecutionIdentity({ user: { id: 1 }, isViewingAs: true })).toThrow(/不支持身份代入/);
  });
});
describe("D27 launch evidence is unknown until bounded independent verification", () => {
  it("does not turn registration, configuration, 200 or 501 into delivered/push verified", () => {
    const v = evidence(1, "subscription");
    expect(evaluateD27LaunchEvidence(scope, [event(v)], NOW).state).toBe("unknown");
    const result = evaluateD27LaunchEvidence(scope, reviewed(v), NOW);
    expect(result.state).toBe("unknown"); expect(result.checks.find(c => c.check === "https_callback")?.state).toBe("unknown");
    expect(result.manualQueryAvailable).toBe(true); expect(JSON.stringify(result)).not.toContain("delivered");
  });
  it("requires query, submission, authenticated HTTPS durable callback, restart and quota together", () => {
    const events = D27_CHECKS.flatMap((check, i) => reviewed(evidence(i + 1, check)));
    expect(evaluateD27LaunchEvidence(scope, events, NOW)).toMatchObject({ state: "verified", interpretation: "manually_reviewed_evidence_not_live_provider_guarantee" });
    expect(evaluateD27LaunchEvidence(scope, events, NOW + 10000).state).toBe("unknown");
  });
  it("rejects unverified HTTPS, HTTP downgrade, empty records, same process, digest mismatch and zero quota", () => {
    const bad = [
      { ...evidence(1, "query"), proof: { ...evidence(1, "query").proof, recordCount: 0 } },
      { ...evidence(1, "https_callback"), proof: { ...evidence(1, "https_callback").proof, signatureVerified: false } },
      { ...evidence(1, "https_callback"), proof: { ...evidence(1, "https_callback").proof, origin: "http://owned.example/" } },
      { ...evidence(1, "restart_persistence"), proof: { ...evidence(1, "restart_persistence").proof, afterProcessRef: "process-1" } },
      { ...evidence(1, "restart_persistence"), proof: { ...evidence(1, "restart_persistence").proof, rereadDigest: "b".repeat(64) } },
      { ...evidence(1, "quota"), proof: { kind: "quota", planRef: "plan", remainingUnits: "0" } },
    ]; for (const v of bad) expect(d27EvidenceSchema.safeParse(v).success).toBe(false);
  });
  it("never joins releases, accounts, carriers, same-actor reviews or different parcels", () => {
    const events = D27_CHECKS.flatMap((check, i) => reviewed(evidence(i + 1, check)));
    for (const altered of [{ ...scope, deploymentRef: "another" }, { ...scope, accountRef: "another" }, { ...scope, carrierCode: "shunfeng" as const }]) expect(evaluateD27LaunchEvidence(altered, events, NOW).state).toBe("unknown");
    expect(evaluateD27LaunchEvidence(scope, reviewed(evidence(), "1"), NOW).state).toBe("unknown");
    const otherParcel = evidence(8, "query", { proof: { kind: "query", resultCode: "200", recordCount: 1, parcelDigest: "b".repeat(64) } });
    expect(evaluateD27LaunchEvidence(scope, [...events.filter(e => (e.input as any).check !== "query" && e.subjectId !== id(1)), ...reviewed(otherParcel)], NOW).state).toBe("unknown");
  });
  it("latest rejected or failed evidence blocks and cannot be hidden by old pass", () => {
    expect(evaluateD27LaunchEvidence(scope, reviewed(evidence(1, "quota", { outcome: "failed" })), NOW).state).toBe("blocked");
    expect(evaluateD27LaunchEvidence(scope, reviewed(evidence(), "2", "rejected"), NOW).state).toBe("blocked");
  });
  it("a later unreviewed registration cannot leave an earlier pass advertised as current", () => {
    const prior = reviewed(evidence(1));
    const pending = event(evidence(3, "query", { outcome: "failed" }), "1", NOW + 1);
    expect(evaluateD27LaunchEvidence(scope, [...prior, pending], NOW + 1).checks[0].state).toBe("unknown");
  });
  it("same-millisecond competing evidence cannot guess newest by random request UUID", () => {
    const candidates = [...reviewed(evidence(1)), ...reviewed(evidence(2))];
    expect(evaluateD27LaunchEvidence(scope, candidates, NOW).checks[0]).toMatchObject({ state: "unknown", reason: "同毫秒证据先后未知，请重新登记核对版本" });
  });
});
describe("D27 existing logistics core isolated durable callback fixture", () => {
  it("real signature rejects tampering, persists to private temporary directory and survives a fresh instance", async () => {
    const dir = await mkdtemp(join(tmpdir(), "d27-offline-callback-")); let salt = "", idValue = "", requests = 0;
    const shipment = { trackingCompany: "中通快递", trackingNo: "D27-FAKE-ONLY" };
    const config = { queryConfigured: false, subscriptionEnabled: true, callbackUrl: "https://offline.invalid/callback" };
    try {
      const original = createLogisticsService({ storageDir: dir, config, clock: () => NOW, provider: {
        async subscribeKuaidi100(input) { requests++; salt = input.salt; idValue = new URL(input.callbackUrl).searchParams.get("id")!; return { ok: true, code: "200", message: "submitted fixture" }; },
        async queryKuaidi100() { throw new Error("External queries forbidden"); },
      } });
      const submitted = await original.subscribeShipmentLogistics(shipment);
      expect(submitted.records).toHaveLength(0);
      expect((await original.getLogisticsServiceHealth()).lastCallback).toBeNull();
      const param = JSON.stringify({ status: "polling", lastResult: { com: "zhongtong", nu: shipment.trackingNo, status: "200", state: "0", data: [{ time: "2026-11-28 09:30:00", context: "隔离测试运输记录，不是真实包裹" }] } });
      const sign = createHash("md5").update(param + salt).digest("hex");
      expect(await original.acceptLogisticsCallback({ id: idValue, param: param + " ", sign })).toBe(false);
      expect(await original.acceptLogisticsCallback({ id: idValue, param, sign })).toBe(true);
      const restarted = createLogisticsService({ storageDir: dir, config, clock: () => NOW });
      expect(await restarted.getShipmentLogisticsCacheOnly(shipment)).toMatchObject({ state: "known", source: "push", carrierState: "0" });
      expect((await restarted.getLogisticsServiceHealth()).lastCallback).toMatchObject({ operation: "callback", code: "200" });
      expect(await restarted.acceptLogisticsCallback({ id: idValue, param, sign })).toBe(true);
      expect((await restarted.getLogisticsServiceHealth()).recent.filter(r => r.operation === "callback")).toHaveLength(1);
      expect((await readdir(dir)).some(name => name.endsWith(".lock"))).toBe(false);
      expect(requests).toBe(1);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
  it("HTTP callback configuration cannot subscribe or write even in a fixture", async () => {
    const dir = await mkdtemp(join(tmpdir(), "d27-offline-http-")); let calls = 0;
    try {
      const instance = createLogisticsService({ storageDir: dir, config: { queryConfigured: false, subscriptionEnabled: true, callbackUrl: "http://offline.invalid/" }, provider: {
        async subscribeKuaidi100() { calls++; throw new Error("not allowed"); },
      } });
      expect((await instance.subscribeShipmentLogistics({ trackingCompany: "中通", trackingNo: "D27-FAKE-ONLY" })).subscriptionStatus).toBe("disabled");
      expect(calls).toBe(0); expect(await readdir(dir)).toEqual([]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
describe("D27 same-executor SQL authorization and immutable receipts", () => {
  it("persists registration across service instances, returns original replay and authorizes before replay", async () => {
    const f = fixture(), v = evidence(); const receipt = await f.service.register({ id: 1 }, v);
    expect(f.persisted.size).toBe(1);
    const restarted = createD27LogisticsEvidenceService({ connection: f.connection, now: () => NOW + 100 });
    expect(await restarted.register({ id: 1 }, v)).toEqual(receipt);
    expect(await restarted.requestResult({ id: 1 }, v.requestId)).toEqual({ state: "recorded", receipt });
    f.roles.set(1, "user"); await expect(restarted.register({ id: 1 }, v)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.log.filter(s => s.startsWith("INSERT"))).toHaveLength(1);
    expect(f.log[1]).toBe("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE");
  });
  it("rejects modified replay, other actor receipt access, future observations and missing actor", async () => {
    const f = fixture(), v = evidence(); await f.service.register({ id: 1 }, v);
    await expect(f.service.register({ id: 1 }, { ...v, evidenceRef: "altered" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(f.service.requestResult({ id: 2 }, v.requestId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(f.service.register({ id: 2 }, evidence(3, "query", { observedAt: NOW + 1 }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(f.service.status({ id: 3 }, scope)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("requires distinct current reviewer, locks original subject and does not overwrite a review", async () => {
    const f = fixture(), v = evidence(); await f.service.register({ id: 1 }, v);
    const r = { requestId: id(20), subjectId: v.requestId, decision: "approved", reviewRef: "real-review" };
    await expect(f.service.review({ id: 1 }, r)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const receipt = await f.service.review({ id: 2 }, r);
    expect(await f.service.review({ id: 2 }, r)).toEqual(receipt);
    await expect(f.service.review({ id: 2 }, { ...r, requestId: id(21) })).rejects.toMatchObject({ code: "CONFLICT" });
    const status = await f.service.status({ id: 1 }, scope); expect(status.checks[0].state).toBe("verified"); expect(status.state).toBe("unknown");
    expect(f.log.some(s => s.includes("action='register'") && s.endsWith("FOR UPDATE"))).toBe(true);
  });
  it("reads are SELECT-only and never create missing tables or invent healthy zero", async () => {
    const f = fixture(); expect((await f.service.status({ id: 1 }, scope)).state).toBe("unknown");
    expect(f.log.filter(s => !["BEGIN", "COMMIT", "RELEASE"].includes(s)).every(s => s.startsWith("SELECT"))).toBe(true);
    f.fail("missing"); await expect(f.service.status({ id: 1 }, scope)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(f.log.some(s => s.startsWith("CREATE"))).toBe(false);
  });
  it("authorized preflight rollback and release finish before DDL outside transaction", async () => {
    const f = fixture(); await f.service.prepareInfrastructure({ id: 1 });
    const ddl = f.log.findIndex(s => s.startsWith("CREATE TABLE"));
    expect(f.log.slice(0, ddl)).toEqual(["BEGIN", "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", "ROLLBACK", "RELEASE"]);
    const denied = fixture(); denied.roles.set(1, "user"); await expect(denied.service.prepareInfrastructure({ id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(denied.log.some(s => s.startsWith("CREATE"))).toBe(false);
  });
  it.each(["insert", "commit", "release"] as const)("%s failure never returns a fabricated receipt or retries", async which => {
    const f = fixture(); f.fail(which); await expect(f.service.register({ id: 1 }, evidence())).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(f.log.filter(s => s.startsWith("INSERT"))).toHaveLength(1);
    expect(f.log.filter(s => s === "BEGIN")).toHaveLength(1);
  });
  it("uncertain preflight rollback prevents DDL", async () => {
    const f = fixture(); f.fail("rollback"); await expect(f.service.prepareInfrastructure({ id: 1 })).rejects.toThrow(/rollback/); expect(f.log.some(s => s.startsWith("CREATE"))).toBe(false);
  });
  it("source corruption and over-limit evidence cannot escape as verified", async () => {
    const f = fixture(); await f.service.register({ id: 1 }, evidence()); const key = id(1); f.persisted.set(key, { ...f.persisted.get(key), input_hash: "b".repeat(64) });
    await expect(f.service.status({ id: 1 }, scope)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    for (let n = 2; n < 503; n++) f.persisted.set(id(n), { ...f.persisted.get(key), request_id: id(n) });
    await expect(f.service.status({ id: 1 }, scope)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
});
