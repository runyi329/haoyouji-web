import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import ts from "typescript";
import { emptyD11Capabilities, filterD11Receiver, filterD11AftersaleReceiver } from "../shared/miban-architecture-d11-capabilities";
const root = path.resolve(import.meta.dirname, "..");
const privateRoot = "/home/ubuntu/miban-platform-architecture-implementation-20261128";
const patch = readFileSync(path.join(privateRoot, "D11-integration.patch"), "utf8");
const sha256 = (source: string) => createHash("sha256").update(source).digest("hex");
const manifestText = readFileSync(path.join(privateRoot, "baseline-source-manifest.json"), "utf8");
if (sha256(manifestText) !== "cadd64c7ad16cb96f4873c3dde8afa20dc3f5fbcde72fda3a340a01f9256c618") throw new Error("D11 fixed private manifest SHA mismatch");
if (sha256(patch) !== "5389302d46ec1cb28a3b72dc7f45592eeb158306950220f18ab58dcbac113848") throw new Error("D11 reference patch SHA mismatch");
const manifest = JSON.parse(manifestText) as { HEAD: string; files: Record<string, string> };
if (manifest.HEAD !== "8581f0c0ecc64586d5ddfb394115b1088e74ecca") throw new Error("D11 fixed private before HEAD mismatch");
function fixedBeforeSource(name: string): string {
  if (path.isAbsolute(name) || name.split(/[\\/]/).includes("..") || !manifest.files[name]) throw new Error(`Unsafe D11 reference path: ${name}`);
  const source = readFileSync(path.join(privateRoot, "baseline-source", name), "utf8");
  if (sha256(source) !== manifest.files[name]) throw new Error(`D11 fixed private before SHA mismatch: ${name}`);
  return source;
}
let referenceContextAssertions = 0;
/** Reference hunk validation only. All original context expects execute on the pinned,
 * read-only private BEFORE source. These strings are never imported or evaluated. */
function patchedSources() {
  const result = new Map<string, string>();
  const blocks = patch.split(/(?=^--- a\/)/m).filter(s => s.startsWith("--- a/"));
  for (const block of blocks) {
    const lines = block.split("\n"); const name = lines[0].slice(6);
    const original = fixedBeforeSource(name).split("\n");
    const output: string[] = []; let cursor = 0, idx = 2;
    while (idx < lines.length) {
      const match = lines[idx].match(/^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/);
      if (!match) { idx++; continue; }
      const start = Number(match[1]) - 1; output.push(...original.slice(cursor, start)); cursor = start; idx++;
      while (idx < lines.length && !lines[idx].startsWith("@@")) {
        const line = lines[idx++]; if (!line || line.startsWith("\\")) continue;
        if (line.startsWith(" ") || line.startsWith("-")) { expect(original[cursor]).toBe(line.slice(1)); referenceContextAssertions++; cursor++; }
        if (line.startsWith(" ") || line.startsWith("+")) output.push(line.slice(1));
      }
    }
    output.push(...original.slice(cursor)); result.set(name, output.join("\n"));
  }
  return result;
}
const referenceSources = patchedSources();
// Keep the original static integration assertions, titles and timeouts, but make
// them inspect the real integrated files, never patched copies. Structural drift
// remains a real failure; it must not be normalized to the reference patch.
const sources = new Map(Array.from(referenceSources.keys(), name => [name, readFileSync(path.join(root, name), "utf8")]));
describe("D11 patch-only integration contract (not mounted execution)", () => {
  it("19 exact existing contexts apply without modifying source", () => { expect(sources.size).toBe(19); });
  it.each(Array.from(sources.keys()))("%s has no new syntactic TypeScript errors", name => {
    const result = ts.transpileModule(sources.get(name)!, { fileName: name, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX } });
    expect(result.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error) ?? []).toEqual([]);
  });
  it("root, schema and internal mobile editor mount are all included", () => {
    expect(sources.get("server/routers.ts")).toContain("supplierCapabilities: mibanD11CapabilitiesRouter");
    expect(sources.get("drizzle/schema.ts")).toContain("mibanD11CapabilityAudits");
    expect(sources.get("client/src/pages/miban/SupplierAdminPanel.tsx")).toContain("<MibanArchitectureD11PermissionEditor");
  });
  it("fulfillment, aftersale, product, inventory, finance and export hooks are all supplied", () => {
    for (const name of ["miban-supplier.ts", "miban-fulfillment.ts", "miban-aftersale.ts", "miban-aftersale-items.ts", "miban-inventory.ts", "miban-settlement.ts", "miban-settlement-statements.ts", "miban-supplier-analytics.ts", "miban-platform-phase3-bridge.ts", "miban-operations.ts"]) expect(sources.get(`server/${name}`)).toContain("assertD11CapabilityInTransaction");
    expect(sources.get("server/miban-supplier-product-permissions.ts")).toContain("personal.capabilities.editBasics");
    expect(sources.get("server/miban-supplier-product-permissions.ts")).toContain("personal.capabilities.inventory");
  });
  it("address returned by workspace, fulfillment and all item case responses is filtered", () => {
    // Run every original assertion even when a previous exact source anchor fails.
    // Never swallow failures: all original errors are rethrown together below.
    const failures: unknown[] = [];
    try { expect(sources.get("server/miban-supplier.ts")).toContain("filterD11Receiver(toSupplierOrderDTO"); } catch (error) { failures.push(error); }
    try { expect(sources.get("server/miban-fulfillment.ts")).toContain("order: filterD11Receiver(dto(order)"); } catch (error) { failures.push(error); }
    try { expect(sources.get("server/miban-aftersale-items.ts")).toContain("if(prior)return filterD11AftersaleReceiver(prior,a.fullAddress)"); } catch (error) { failures.push(error); }
    try { expect(sources.get("server/miban-aftersale-items.ts")).toContain("return filterD11AftersaleReceiver(next,a.fullAddress)"); } catch (error) { failures.push(error); }
    if (failures.length) throw new AggregateError(failures, `D11 original integrated receiver assertions failed (${failures.length}/4):\n${failures.map(error => String(error)).join("\n")}`);
  });
  it("real legacy refund action is gated rather than a nonexistent refund string", () => {
    expect(sources.get("server/miban-aftersale.ts")).toContain('input.action === "approve_refund") await assertD11CapabilityInTransaction');
  });
  it("default product scope changes do not silently migrate existing persisted grants", () => {
    expect(sources.get("shared/miban-supplier-product-permissions.ts")).toContain('scopeMode: "products"');
    expect(sources.get("server/miban-supplier.ts")).toContain("confirmFutureProducts !== true");
    expect(sources.get("server/miban-inventory.ts")).toContain("confirmFutureProducts !== true");
    expect(sources.get("server/miban-supplier.ts")).toContain("revokeD11RemovedMembersInTransaction(db, ctx.user");
  });
});

describe("D11 official integrated DTO imports (no patched execution)", () => {
  it("executes all 367 original reference context assertions across the 19 fixed before files", () => {
    expect(referenceSources.size).toBe(19);
    expect(referenceContextAssertions).toBe(367);
  });
  it("imports the real capability defaults and keeps every unconfigured capability denied", () => {
    const first = emptyD11Capabilities();
    expect(first).toEqual({ fulfillment: false, aftersale: false, editBasics: false, inventory: false, export: false, financeConfirm: false, fullAddress: false });
    first.fulfillment = true;
    expect(emptyD11Capabilities().fulfillment).toBe(false);
  });
  it("imports the real receiver filters without mutating original receipts", () => {
    const order = { receiverName: "隔离测试收货人", receiverPhone: "TEST_ONLY_PHONE", receiverAddress: "TEST_ONLY_ADDRESS", orderId: "9007199254740993" };
    expect(filterD11Receiver(order, false)).toEqual({ ...order, receiverName: "已隐藏", receiverPhone: "已隐藏", receiverAddress: "已隐藏（未授权完整地址）" });
    expect(filterD11Receiver(order, true)).toEqual(order);
    expect(order.receiverAddress).toBe("TEST_ONLY_ADDRESS");
    const receipt = { originalReceiver: { name: "TEST_ONLY_NAME", phone: "TEST_ONLY_PHONE", address: "TEST_ONLY_ADDRESS" }, returnAddress: "TEST_ONLY_RETURN", caseId: "9007199254740994" };
    expect(filterD11AftersaleReceiver(receipt, false)).toEqual({ ...receipt, originalReceiver: { name: "已隐藏", phone: "已隐藏", address: "已隐藏" }, returnAddress: null });
    expect(filterD11AftersaleReceiver(receipt, true)).toEqual(receipt);
    expect(receipt.returnAddress).toBe("TEST_ONLY_RETURN");
  });
});
