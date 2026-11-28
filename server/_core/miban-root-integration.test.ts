import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "node:fs";
import ts from "typescript";
import { assertRootWriteEnvironment } from "./miban-root-write-environment";

const namespaces = {
  mibanD02FundingFeedback: "command", mibanD04Receipt: "detail", mibanD05Problems: "myList",
  mibanD06: "publicDisclosure", mibanArchitectureD08: "status", mibanChannelsD09: "registry",
  mibanD10: "myStatus", supplierCapabilities: "read", mibanD13Supervision: "access",
  productBasicsD15: "history", mibanD16: "catalog", mibanD17Archive: "history", mibanD18: "workspace",
  mibanD21: "policy", mibanD22: "observe", mibanArchitectureD24: "adminList",
  mibanD27Logistics: "status", mibanD28: "list", mibanD30Dispatch: "detail",
  mibanD32Communication: "detail", mibanD34: "status", mibanDiscoveryD38: "search",
  mibanReorder: "draft", mibanPrivacy: "view",
};
const read = (file: string) => fs.readFileSync(file, "utf8");
afterEach(() => { vi.unstubAllEnvs(); });
describe("integrated real appRouter and root safety composition", () => {
  it("imports the real graph, registers approved namespaces and all canonical extensions without runtime work", async () => {
    vi.useFakeTimers();
    try {
      const before = vi.getTimerCount();
      const { appRouter } = await import("../routers");
      expect(vi.getTimerCount()).toBe(before);
      for (const name of Object.keys(namespaces)) expect(Object.keys(appRouter._def.procedures).some(path => path.startsWith(name + "."))).toBe(true);
      for (const path of ["limitedProduct.paymentResult", "limitedProduct.cartAllocationQuote", "mibanAftersaleItems.logistics", "mibanAftersaleItems.requestResult", "mibanInventory.requestResult", "mibanSettlementStatements.requestResult", "mibanSettlementStatements.adminWorklist", "mibanSettlementStatements.myWorkCommand", "supplier.fulfillmentLatestCorrection", "review.targets", "auth.listDevices", "auth.revokeDevice", "cart.claimAnonymous"]) {
        expect(appRouter._def.procedures[path], path).toBeDefined();
      }
    } finally { vi.useRealTimers(); }
  }, 30000);
  it("real mounted private namespaces reject missing identity without parsing or accessing SQL", async () => {
    const { appRouter } = await import("../routers");
    const caller: any = appRouter.createCaller({ user: null, realUser: null, isViewingAs: false, isGuest: false } as any);
    for (const path of ["limitedProduct.paymentResult", "mibanD04Receipt.detail", "mibanD05Problems.myList", "mibanArchitectureD08.status", "mibanD10.myStatus", "mibanD16.catalog", "mibanD17Archive.history", "mibanD18.workspace", "mibanD28.list", "mibanD30Dispatch.detail", "mibanD32Communication.detail", "mibanD34.status", "mibanPrivacy.view", "mibanInventory.requestResult", "mibanAftersaleItems.logistics", "mibanSettlementStatements.requestResult"]) {
      const [a,b] = path.split(".");
      await expect(caller[a][b](), path).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });
  it("real mounted result, transaction and statement entries reject identity substitution before SQL", async () => {
    const { appRouter } = await import("../routers");
    const caller: any = appRouter.createCaller({ user: { id: 1, role: "super_admin" }, realUser: { id: 2 }, isViewingAs: true, isGuest: false } as any);
    for (const path of ["limitedProduct.paymentResult", "limitedProduct.createOrder", "limitedProduct.createAnnualOrder", "limitedProduct.createCartOrder", "mibanInventory.requestResult", "mibanAftersaleItems.logistics", "mibanSettlementStatements.adminWorklist", "mibanD32Communication.detail", "mibanPrivacy.export"]) {
      const [a,b] = path.split("."); await expect(caller[a][b](), path).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  });
  it("all mounted mutation families fail closed in read-only preview even with stale privileged ctx", async () => {
    vi.stubEnv("FAST_PREVIEW", "true");
    const { appRouter } = await import("../routers");
    const caller: any = appRouter.createCaller({ user: { id: 1, role: "super_admin" }, realUser: { id: 1 }, isViewingAs: false, isGuest: false } as any);
    for (const path of ["limitedProduct.createOrder", "limitedProduct.createAnnualOrder", "limitedProduct.createCartOrder", "order.create", "address.add", "cart.addBatch", "mibanD32Communication.command", "mibanSettlementStatements.adminWorkCommand", "mibanInventory.updateStock", "auth.loginWithPassword"]) {
      const [a,b] = path.split("."); await expect(caller[a][b](), path).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    }
  });
  it.each(["NETWORK_FAIL_CLOSED", "FAST_PREVIEW", "PREVIEW_READONLY", "DEV_BYPASS_AUTH"])("default write environment denies %s before a connection", key => {
    expect(() => assertRootWriteEnvironment({ [key]: key === "NETWORK_FAIL_CLOSED" ? "1" : "true" })).toThrow("未访问生产存储");
  });
  it("each original paid route actually composes session, same-executor seller-before-SKU, release, evidence and finish", () => {
    const text=read("server/miban.ts");
    const tree=ts.createSourceFile("miban.ts",text,ts.ScriptTarget.Latest,true);
    const router=tree.statements.find(n=>ts.isVariableStatement(n)&&n.declarationList.declarations.some(d=>d.name.getText(tree)==="mibanLimitedProductRouter")) as ts.VariableStatement;
    const call=router.declarationList.declarations[0].initializer as ts.CallExpression;
    const object=call.arguments[0] as ts.ObjectLiteralExpression;
    for(const route of ["createAnnualOrder","createOrder","createCartOrder"]){
      const prop=object.properties.find(p=>p.name?.getText(tree)===route)!; const source=prop.getText(tree);
      expect(source).toContain("runMibanD03Payment(ctx, input");
      expect(source).toContain("rootPaymentConnectionFactory(ctx)");
      expect(source.indexOf("assertRootPaymentSessionInTransaction(transaction, ctx)")).toBeLessThan(source.indexOf("d03Session.begin(transaction)"));
      expect(source.indexOf("if (priorReceipt) return priorReceipt")).toBeLessThan(source.indexOf("assertMibanD01CurrentPaymentQuoteInTransaction(transaction"));
      expect(source.indexOf("assertMibanNewTradeSellerInTransaction(transaction")).toBeLessThan(source.indexOf("reserveMibanLimitedSkuLinesInTransaction(transaction"));
      expect(source).toContain("assertD08RootCheckoutReady(transaction");
      expect(source).toContain("assertD36CheckoutAddressInTransaction(transaction");
      expect(source).toContain("canonicalEvidence: true");
      expect(source.indexOf("debitMibanWalletPayment({ transaction")).toBeLessThan(source.indexOf("completeMibanD12PaidOrdersInTransaction(transaction"));
      expect(source.indexOf("completeMibanD12PaidOrdersInTransaction(transaction")).toBeLessThan(source.indexOf("d03Session.finish(transaction"));
      expect(source).not.toMatch(/await ensureMiban|debitGlobalWallet\(|debitMibanLegacyCartWalletPayment\(/);
      expect(source).not.toContain("input.benefitsQuoteToken ??");
    }
    const cart=object.properties.find(p=>p.name?.getText(tree)==="createCartOrder")!.getText(tree);
    expect(cart.indexOf("assertMibanD20AllocationQuote(")).toBeLessThan(cart.indexOf("await createOrder({"));
    expect(cart).toContain("JSON.stringify(quoted.deductions)");
    expect(text).toContain("await freezeD30OrderIngredientsInTransaction(transaction");
    expect(text).toContain("assertMibanD14LegacyCommissionOnly(input)");
    expect(text).toContain("d26LegacyOrdersCsv(orders.map(maskD40OrderList)");
  });
  it("core mounts one bounded error logger before large parser and authenticated source guard after logistics signature route", () => {
    const index=read("server/_core/index.ts");
    expect(index.match(/createD41ErrorLogRouter\(\)/g)).toHaveLength(1);
    expect(index).not.toContain("app.post('/api/log-client-error'");
    expect(index.indexOf("createD41ErrorLogRouter()")).toBeLessThan(index.indexOf('express.json({ limit: "50mb" })'));
    expect(index.indexOf("registerMibanLogisticsCallback(app)")).toBeLessThan(index.indexOf("d07WriteSourceGuard(d07Config)"));
    expect(index).toContain('app.set("trust proxy", trustedProxy.length ? trustedProxy : false)');
    const env=read("server/_core/env.ts");expect(env).not.toMatch(/mysql:\/\/|sk-|console\.log|haoyouji-dev-fallback/);
  });
});
