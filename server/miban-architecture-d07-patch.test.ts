import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
const dir = "/home/ubuntu/miban-platform-architecture-implementation-20261128";
const staged = path.join(dir, "d07-staged");
const read = (file: string) => fs.readFileSync(path.join(staged, file), "utf8");
describe("D07 staged patch contract (static, not runtime root acceptance)", () => {
  it("every D07 staged existing-file patch parses independently without whole-repository compilation", () => {
    const files = JSON.parse(fs.readFileSync(path.join(dir, "d07-patch-manifest.json"), "utf8")) as string[];
    for (const file of files) {
      const result = ts.transpileModule(read(file), { fileName: file, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } });
      expect((result.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error).map(d => ({ file, code: d.code, message: ts.flattenDiagnosticMessageText(d.messageText, " ") }))).toEqual([]);
    }
  });
  it("versionless support paths cannot call ordinary target signing", () => {
    const root = read("server/routers.ts");
    const quick = root.slice(root.indexOf("    quickLogin:"), root.indexOf("    // 获取当前用户的功能权限"));
    const legacy = root.slice(root.indexOf("  mibanImpersonate:"), root.indexOf("  // ========== 信用卡管理"));
    const miban = read("server/miban.ts");
    const switching = miban.slice(miban.indexOf("  // 切换到指定用户"), miban.indexOf("// ─── 库存管理路由"));
    expect(quick).not.toContain("createSessionToken(targetUser"); expect(legacy).not.toContain("createSessionToken(u"); expect(switching).not.toContain("createSessionToken(u");
    expect(quick).toContain("createParentLoginToken"); expect(quick).toContain("preserveNativeReturn"); expect(legacy).toContain("createSupportSessionToken"); expect(switching).toContain("createSupportSessionToken");
  });
  it("startup gates run before initialization and signed logistics route precedes browser CSRF gate", () => {
    const root = read("server/_core/index.ts"); expect(root.indexOf("const d07Config = d07SecurityConfig()")).toBeLessThan(root.indexOf("await initFieldCategories()"));
    expect(root.indexOf("registerMibanLogisticsCallback(app)")).toBeLessThan(root.indexOf("const sourceGuard = d07WriteSourceGuard")); expect(root).not.toContain("auth.substring"); expect(root).not.toContain("url,\n      timestamp");
    expect(root).toContain('app.set("trust proxy", trustedProxy.length ? trustedProxy : false)');
  });
  it("both password routes call same-executor revocation service and no old direct hash writer", () => {
    const root = read("server/routers.ts"); expect(root).not.toContain("await db.updateUserPassword"); expect(root).toContain("d07SessionService.changePassword"); expect(root).toContain("d07SessionService.resetPassword"); expect(root).toContain("logoutAllDevices:");
  });
  it("browser no longer mirrors auth tokens or saves credentials in IndexedDB", () => {
    const main = read("client/src/main.tsx"); const home = read("client/src/pages/Home.tsx"); const storage = read("client/src/lib/tokenStorage.ts");
    expect(main).not.toContain("localStorage.getItem('auth-token')"); expect(main).not.toContain("document.cookie"); expect(home).not.toContain("document.cookie = `app_session_id"); expect(storage).not.toContain("localStorage.setItem"); expect(storage).not.toContain("objectStore"); expect(storage).toContain("indexedDB.deleteDatabase");
  });
  it("schema, device UI, signed banner and same-executor Miban recheck have integration patches", () => {
    expect(read("drizzle/schema.ts")).toContain("d07AuthVersions, d07AuthDevices"); expect(read("client/src/pages/Profile.tsx")).toContain("<D07SessionSecurity />"); expect(read("client/src/App.tsx")).toContain("<D07SupportSessionBanner />"); expect(read("server/miban-execution-identity.ts")).toContain("await d07RecheckActorSession(db, actor)");
  });
});
