import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { transpileModule, ModuleKind, ScriptTarget } from "typescript";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { assertMibanOrderNoOpenAftersale } from "./miban-aftersale";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { ensureMibanPlatformPhase2Infrastructure, syncMibanOrderOperationsInTransaction } from "./miban-platform-phase2-hooks";
import * as shared from "../shared/miban-fulfillment";
import * as supplierShared from "../shared/miban-supplier";
// Import the real guards above; only infrastructure network access is isolated.
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "", mainDatabaseUrl: "", devBypassAuth: false, isProduction: false } }));
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("D03 REAL DB FORBIDDEN"); }, getDbConnection: () => { throw new Error("D03 REAL DB FORBIDDEN"); }, getActiveZidingLoginBlock: async () => null }));
const shadow = "/home/ubuntu/miban-platform-architecture-implementation-20261128/d03-shadow/";
function patchedModule(file: string, dependencies: Record<string, unknown>) {
  const installed = readFileSync(new URL(file, import.meta.url), "utf8");
  const original = installed.includes("D03_FULFILLMENT_UNCONFIRMED") || installed.includes("result.outcome === \"unknown\"") ? installed : readFileSync(shadow + (file.startsWith("../client/") ? file.slice(3) : "server/" + file.slice(2)), "utf8");
  const js = transpileModule(original, { compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} as any };
  new Function("require", "module", "exports", js)((name: string) => { if (!(name in dependencies)) throw new Error("Unexpected D03 module dependency: " + name); return dependencies[name]; }, module, module.exports);
  return module.exports;
}
const fulfillment = () => patchedModule("./miban-fulfillment.ts", {
  "node:crypto": require("node:crypto"), "@trpc/server": { TRPCError }, "zod": { z },
  "./miban-product-basics": { getResolvedMibanLimitedProducts }, "./miban-aftersale": { assertMibanOrderNoOpenAftersale },
  "./miban-execution-identity": { readCurrentMibanActor },
  "./miban-platform-phase2-hooks": { ensureMibanPlatformPhase2Infrastructure, syncMibanOrderOperationsInTransaction },
  "../shared/miban-fulfillment": shared, "../shared/miban-supplier": supplierShared,
});
function fixture() {
  let order: any = { id: 100, orderNo: "MB100", userId: 7, status: "pending", ingredients: "[]", receiverName: "A", receiverPhone: "13800000000", receiverAddress: "address", trackingCompany: null, trackingNo: null, updatedAt: "2026-11-28 00:00:00", shippedAt: null, autoConfirmAt: null, auditVersion: 0 };
  let audits = 0;
  let commitFailure = false, auditFailure = false, rollbackFailure = false, revoke = false;
  const calls: string[] = [];
  const factory = async () => {
    let snapshot: any, changed = false;
    return {
      async beginTransaction() { snapshot = structuredClone({ order, audits }); },
      async commit() { snapshot = null; if (changed && commitFailure) throw new Error("COMMIT response lost"); },
      async rollback() { if (changed && rollbackFailure) throw new Error("rollback unavailable"); if (snapshot) { order = snapshot.order; audits = snapshot.audits; } },
      release() {},
      async execute(sql: string, v: any[] = []) {
        calls.push(sql); const rows = (r: any) => [r, []];
        if (sql.includes("FROM users")) return rows(revoke ? [] : [{ id: 99, role: "super_admin" }]);
        if (sql.includes("GET_LOCK")) return rows([{ acquired: 1 }]);
        if (sql.includes("RELEASE_LOCK")) return rows([{ released: 1 }]);
        if (sql.startsWith("SELECT o.id,o.orderNo")) return rows([{ ...order }]);
        if (sql.startsWith("SELECT order_id AS orderId")) return rows([]);
        if (sql.startsWith("SELECT id FROM miban_supplier_audit")) return rows(audits ? [{ id: audits }] : []);
        if (sql.includes("FROM miban_aftersale_cases") || sql.includes("FROM miban_aftersale_item_cases") || sql.includes("FROM miban_aftersale_requests")) return rows([]);
        if (sql.startsWith("SELECT id,trackingCompany,trackingNo")) return rows([]);
        if (sql.startsWith("UPDATE miban_orders")) { changed = true; Object.assign(order, { status: "shipped", trackingCompany: v[0], trackingNo: v[1], shippedAt: v[2], autoConfirmAt: v[3] }); return rows({ affectedRows: 1 }); }
        if (sql.startsWith("INSERT INTO miban_supplier_audit")) { if (auditFailure) throw new Error("audit unavailable"); audits++; return rows({ insertId: audits }); }
        throw new Error("Unexpected SQL: " + sql);
      },
    };
  };
  const service = fulfillment().createFulfillmentService(factory, () => { throw new Error("admin requires no supplier authorizer bypass"); }, { prepare: async () => {}, sync: async () => {} });
  return { service, calls, order: () => order, failCommit: () => { commitFailure = true; }, failAudit: () => { auditFailure = true; }, failRollback: () => { rollbackFailure = true; }, revoke: () => { revoke = true; } };
}
const actor = { id: 99, role: "user" }; // stale role deliberately wrong; actual locked row is super_admin.
const draft = { orderNo: "MB100", trackingCompany: "顺丰速运", trackingNo: "SF00000012345" };
async function plan(f: ReturnType<typeof fixture>) { const result = await f.service.preview(actor, { mode: "ship", rows: [draft] }); expect(result.validCount).toBe(1); return { mode: "ship", rows: [{ ...draft, revision: result.rows[0].revision }] }; }
describe("D03 shipping commit uncertainty is excluded from failed-row retry", () => {
  it("commit ACK lost still leaves shipped row; output is unknown, not retryable failed", async () => {
    const f = fixture(); const input = await plan(f); f.failCommit(); const result = await f.service.apply(actor, input);
    expect(f.order().status).toBe("shipped"); expect(result.results[0]).toMatchObject({ success: false, outcome: "unknown" });
    expect(result.results[0].error).toContain("D03_FULFILLMENT_UNCONFIRMED:");
    expect(f.calls.filter(s => s.startsWith("UPDATE miban_orders"))).toHaveLength(1);
  });
  it("precommit audit failure with actual confirmed rollback remains failed, not invented success", async () => {
    const f = fixture(); const input = await plan(f); f.failAudit(); const result = await f.service.apply(actor, input);
    expect(f.order().status).toBe("pending"); expect(result.results[0]).toMatchObject({ success: false, outcome: "failed" });
  });
  it("precommit rollback failure is unknown and cannot be put into failure retry", async () => {
    const f = fixture(); const input = await plan(f); f.failAudit(); f.failRollback(); const result = await f.service.apply(actor, input);
    expect(result.results[0]).toMatchObject({ success: false, outcome: "unknown" });
  });
  it("current actor revocation is rechecked for each row before any shipping write", async () => {
    const f = fixture(); const input = await plan(f); f.revoke(); await expect(f.service.apply(actor, input)).rejects.toThrow("本人账户权限");
    expect(f.calls.some(s => s.startsWith("UPDATE miban_orders"))).toBe(false);
  });
  it("frontend faithfully maps server unknown and only failed rows are eligible for explicit retry", async () => {
    const model = patchedModule("../client/src/pages/miban/fulfillmentModel.ts", { "@shared/miban-fulfillment": shared });
    const rows = [{ ...draft, revision: "a".repeat(64) }];
    const outcomes = await model.applyFulfillmentBatches(rows, async () => ({ successCount: 0, results: [{ index: 0, orderNo: "MB100", success: false, outcome: "unknown", error: "核对原版本和审计" }] }));
    expect(outcomes[0].state).toBe("unknown"); expect(model.onlyFailedFulfillmentRows(outcomes)).toEqual([]);
  });
});
