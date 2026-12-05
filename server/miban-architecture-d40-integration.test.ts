import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { createHash } from "node:crypto";
import { maskD40OrderList, maskD40AftersaleReceiver } from "../shared/miban-architecture-d40-privacy";
const root = path.resolve(import.meta.dirname, "..");
const patch = readFileSync("/home/ubuntu/miban-platform-architecture-implementation-20261128/D40-integration.patch", "utf8");
const privateBefore = "/home/ubuntu/miban-platform-architecture-implementation-20261128/baseline-source";
const beforeManifest = JSON.parse(readFileSync(path.join(privateBefore, "../baseline-source-manifest.json"), "utf8"));
expect(beforeManifest.HEAD).toBe("8581f0c0ecc64586d5ddfb394115b1088e74ecca");
expect(createHash("sha256").update(patch).digest("hex")).toBe("fedd3d96181a11364b03ef80597555f3d5a5174839572d6dc67c80a934e8444d");
let referenceContextAssertions = 0;
/** Reference hunk validation only: fixed read-only private before; never imported or executed. */
function sources() {
  const output = new Map<string, string>();
  for (const block of patch.split(/(?=^--- a\/)/m).filter(s => s.startsWith("--- a/"))) {
    const lines = block.split("\n"), name = lines[0].slice(6), before = readFileSync(path.join(privateBefore, name), "utf8"), original = before.split("\n"), result: string[] = []; let cursor = 0, i = 2;
    expect(createHash("sha256").update(before).digest("hex")).toBe(beforeManifest.files[name]);
    while (i < lines.length) {
      const match = lines[i++].match(/^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/); if (!match) continue;
      const start = Number(match[1]) - 1; result.push(...original.slice(cursor, start)); cursor = start;
      while (i < lines.length && !lines[i].startsWith("@@")) {
        const line = lines[i++]; if (!line || line.startsWith("\\")) continue;
        if (line.startsWith(" ") || line.startsWith("-")) { expect(original[cursor]).toBe(line.slice(1)); cursor++; }
        if (line.startsWith(" ") || line.startsWith("-")) referenceContextAssertions++;
        if (line.startsWith(" ") || line.startsWith("+")) result.push(line.slice(1));
      }
    }
    result.push(...original.slice(cursor)); output.set(name, result.join("\n"));
  }
  return output;
}
// Execute every original hunk assertion, but do not use reconstructed source as the integration subject.
const referencePatch = sources();
expect(referencePatch.size).toBe(10);
expect(referenceContextAssertions).toBe(169);
const changed = new Map([...referencePatch.keys()].map(name => [name, readFileSync(path.join(root, name), "utf8")]));
const newFiles = ["shared/miban-architecture-d40-privacy.ts", "drizzle/miban-architecture-d40-schema.ts", "server/miban-architecture-d40-privacy.ts", "server/miban-architecture-d40-router.ts", "client/src/pages/miban/MibanArchitectureD40RightsPanel.tsx", "client/src/pages/miban/MibanArchitectureD40Disclosure.tsx"];
describe("D40 exact patch-only integration contract (not mounted execution)", () => {
  it("all ten existing contexts apply in memory without writing existing source", () => { expect(changed.size).toBe(10); });
  it.each([...changed.keys(), ...newFiles])("%s has no syntactic TypeScript errors", file => { const source = changed.get(file) ?? readFileSync(path.join(root, file), "utf8"); const r = ts.transpileModule(source, { fileName: file, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX } }); expect(r.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error) ?? []).toEqual([]); });
  it("mount includes root/schema, privacy policy and logged in rights route", () => { expect(changed.get("server/routers.ts")).toContain("mibanPrivacy: mibanD40PrivacyRouter"); expect(changed.get("drizzle/schema.ts")).toContain("mibanD40AccessLogs"); expect(changed.get("client/src/App.tsx")).toContain('path="/miban/privacy-rights"'); expect(changed.get("client/src/pages/PrivacyPolicy.tsx")).toContain("{D40_PRIVACY_NOTICE}"); expect(changed.get("client/src/pages/PrivacyPolicy.tsx")).toContain('href="/miban/privacy-rights"'); });
  it("default supplier list and fulfillment do not return raw receivers; root admin management list keeps receivers", () => { expect(changed.get("server/miban-supplier.ts")).toContain("maskD40OrderList(toSupplierOrderDTO"); expect(changed.get("server/miban-fulfillment.ts")).toContain("order: maskD40OrderList(dto(order))"); expect(changed.get("server/miban.ts")).toContain("...serializeOrder(o)"); expect(changed.get("server/miban.ts")).not.toContain("...maskD40OrderList(serializeOrder(o))"); });
  it("nonbuyer case detail, replay and command projections mask snapshots without overwriting evidence", () => { const s = changed.get("server/miban-aftersale-items.ts")!; expect(s).toContain("a.buyer===actor.id?c:maskD40AftersaleReceiver(c)"); expect(s).toContain("a.buyer===actor.id?prior:maskD40AftersaleReceiver(prior)"); expect(s).toContain("a.buyer===actor.id?next:maskD40AftersaleReceiver(next)"); expect(s).toContain("JSON.stringify(next)"); });
  it("actual disclosure and receipt/policy workspaces mount in internal supplier surfaces", () => { const s = changed.get("client/src/pages/miban/SupplierCenter.tsx")!; expect(s).toContain("allowExport />"); expect(s).toContain('mode="supplier" supplierId={String(supplier.id)}'); expect(changed.get("client/src/pages/miban/SupplierAdminPanel.tsx")).toContain('mode="platform"'); expect(changed.get("client/src/pages/miban/SupplierAdminPanel.tsx")).toContain("<MibanArchitectureD40Policy"); });
  it("only own scoped declarations are added and no destructive financial operation exists", () => { const s = readFileSync(path.join(root, "server/miban-architecture-d40-privacy.ts"), "utf8"); expect(s).not.toMatch(/DELETE FROM|UPDATE miban_orders|UPDATE miban_order_financial|UPDATE miban_wallet/i); expect(s).toContain("assertD11CapabilityInTransaction(db, actor, input.supplierId, \"fullAddress\")"); expect(s).toContain('if (accessKind === "export") await assertD11CapabilityInTransaction'); });
});

describe("D40 official integrated modules, without patched execution or guard/service mocks", () => {
  it("real response projections hide private receivers without changing stored evidence", () => {
    const order = { id: "9007199254740993", receiverName: "测试收货人", receiverPhone: "13800000000", receiverAddress: "测试街道", userName: "测试买家", userUsername: "private-buyer", userNote: "private-note", adminNote: "private-admin-note" };
    const storedOrder = structuredClone(order);
    expect(maskD40OrderList(order)).toEqual({ ...order, receiverName: "已隐藏", receiverPhone: "已隐藏", receiverAddress: "仅限必要履约，经授权留痕查看", userName: null, userUsername: null, userNote: null, adminNote: null });
    expect(order).toEqual(storedOrder);
    const evidence = { id: "9007199254740993", originalReceiver: { name: "测试收货人", phone: "13800000000", address: "测试街道" }, returnAddress: "退货地址" };
    const storedEvidence = structuredClone(evidence);
    expect(maskD40AftersaleReceiver(evidence)).toEqual({ ...evidence, originalReceiver: { name: "已隐藏", phone: "已隐藏", address: "请使用留痕资料接口" }, returnAddress: null });
    expect(evidence).toEqual(storedEvidence);
  });

  it("real default privacy service fails closed before opening a database", async () => {
    expect(process.env.NETWORK_FAIL_CLOSED).toBe("1");
    const { createD40PrivacyService } = await import("./miban-architecture-d40-privacy");
    await expect(createD40PrivacyService().view({ id: 1 }, { supplierId: "1", orderIds: ["1"], purpose: "fulfillment", reason: "隔离测试核对" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: "隔离环境禁用真实数据库" });
  });

  it("real privacy router retains the unauthenticated identity guard", async () => {
    const { mibanD40PrivacyRouter } = await import("./miban-architecture-d40-router");
    const caller = mibanD40PrivacyRouter.createCaller({ user: null, realUser: null, isViewingAs: false, isGuest: false } as Parameters<typeof mibanD40PrivacyRouter.createCaller>[0]);
    await expect(caller.view({ supplierId: "1", orderIds: ["1"], purpose: "fulfillment", reason: "隔离测试核对" })).rejects.toMatchObject({ code: "UNAUTHORIZED", message: "请先登录本人账户" });
  });
});
