import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";

const patch = readFileSync("/home/ubuntu/miban-platform-architecture-implementation-20261128/D36-integration.patch", "utf8");
function proposedFiles(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const section of patch.split(/^--- a\//m).slice(1)) {
    const lines = section.split("\n");
    const file = lines[0];
    const original = readFileSync(new URL(`../${file}`, import.meta.url), "utf8").split("\n");
    const output: string[] = [];
    let consumed = 0;
    let inHunk = false;
    for (const line of lines.slice(2)) {
      const hunk = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(line);
      if (hunk) { const position = Number(hunk[1]) - 1; output.push(...original.slice(consumed, position)); consumed = position; inHunk = true; continue; }
      if (!inHunk || line === "") continue;
      if (line[0] === " " || line[0] === "-") {
        expect(original[consumed], `${file}: exact patch context at ${consumed + 1}`).toBe(line.slice(1));
        consumed++;
      }
      if (line[0] === " " || line[0] === "+") output.push(line.slice(1));
    }
    output.push(...original.slice(consumed));
    result[file] = output.join("\n");
  }
  return result;
}
describe("D36 未接线补丁定向检查（不写既有文件，不声称根路由已运行）", () => {
  it("七个既有文件准确上下文并保留可解析 TypeScript/TSX", () => {
    const files = proposedFiles();
    expect(Object.keys(files)).toHaveLength(7);
    for (const [file, source] of Object.entries(files)) {
      const result = ts.transpileModule(source, { fileName: file, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } });
      expect(result.diagnostics?.filter(item => item.category === ts.DiagnosticCategory.Error), file).toEqual([]);
    }
  });
  it("四个付款 callback 在同 transaction 先确认，再订单或优惠；订单状态锁与后台历史不变", () => {
    const source = proposedFiles()["server/miban.ts"];
    expect(source.match(/await assertD36CheckoutAddressInTransaction\(transaction, \{ userId, openId: ctx.user!\.openId \}, input\);/g)).toHaveLength(4);
    expect(source).toContain("assertMibanExecutionIdentity(ctx);\n  assertD36DefaultConnectionAllowed();");
    expect(source).toContain("}).concat(protectedProcedure)");
    expect(source).toContain('if (order.status !== "pending")');
    expect(source).toContain("assertD36BuyerOrderAddress(order, input);\n        await updateMibanOrderAddressInTransaction(transaction, order, input);");
    const original = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
    const admin = (text: string) => text.slice(text.indexOf("  adminUpdateAddress:"), text.indexOf("  adminUpdateAddress:") + text.slice(text.indexOf("  adminUpdateAddress:")).indexOf("\n  admin" ,10));
    expect(admin(source)).toBe(admin(original));
  });
  it("五个手机入口都确认、真实RPC核验、异步后复核撤销且不改原付款保护", () => {
    const files = proposedFiles();
    for (const name of ["CartDrawer", "DiyWorkshop", "TianguiPearDetail", "HerbalifeRedGinsengDetail", "LimitedProductCart"]) {
      const source = files[`client/src/pages/miban/${name}.tsx`];
      expect(source).toContain("<MibanArchitectureD36AddressConfirmation");
      expect(source).toContain("mibanUtils.address.confirmCheckout.fetch");
      expect(source).toContain("staleTime: 0, retry: false");
      expect(source).toContain("if (!d36ConfirmedRef.current || !preparedPayment ||");
      expect(source).toContain("addressConfirmed: d36AddressConfirmed");
      expect(source).toContain("if (!showWalletPayment) setD36AddressConfirmed(false)");
    }
  });
});
