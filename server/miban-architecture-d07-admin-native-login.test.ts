import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const routers = fs.readFileSync(path.join(root, "server/routers.ts"), "utf8");
const accountPage = fs.readFileSync(path.join(root, "client/src/pages/admin/AccountRelationshipManager.tsx"), "utf8");
const superView = fs.readFileSync(path.join(root, "client/src/pages/admin/SuperViewUserList.tsx"), "utf8");
const banner = fs.readFileSync(path.join(root, "client/src/components/SuperViewBanner.tsx"), "utf8");

describe("D07 account relationship true login contract", () => {
  it("admin account-relationship login issues a native target session, not support_readonly", () => {
    const start = routers.indexOf("    adminLoginAsUser:");
    const end = routers.indexOf("    // 超级视角返回", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const route = routers.slice(start, end);
    expect(route).toContain("adminLoginAsUser: adminProcedure");
    expect(route).toContain("actorSession.mode !== \"native\"");
    expect(route).toContain("targetUser.role === \"super_admin\"");
    expect(route).toContain("sdk.createAdminSwitchSessionToken(ctx.req, targetUser.id.toString())");
    expect(route).toContain("d07_native_return");
    expect(route).toContain("D07_ADMIN_SWITCH_TTL_MS");
    expect(route).toContain("maxAge: ONE_YEAR_MS");
    expect(route).not.toContain("createSupportSessionToken");
    expect(route).not.toContain("preserveNativeReturn");
    expect(route).toContain("adminReturnToAdmin: publicProcedure");
    expect(route).toContain("sdk.returnFromAdminSwitch");
    expect(route).toContain("adminSwitchStatus: publicProcedure");
    expect(routers).toContain("getSuperViewUsers: protectedProcedure");
    expect(routers).toContain("db.getSuperViewUsers(ctx.user.id)");
  });

  it("account-relationship page uses the native login route and clears stale view-as state", () => {
    expect(accountPage).toContain("trpc.auth.adminLoginAsUser.useMutation");
    expect(accountPage).not.toContain("trpc.auth.quickLogin.useMutation");
    expect(accountPage).toContain("clearTransientIdentityState()");
    expect(accountPage).not.toContain("localStorage.removeItem('manus-runtime-user-info')");
  });

  it("superview uses the native admin switch route and the server-verified return banner", () => {
    expect(superView).toContain("trpc.auth.adminLoginAsUser.useMutation");
    expect(superView).not.toContain("trpc.auth.quickLogin.useMutation");
    expect(superView).not.toContain("super_admin_original_user");
    expect(superView).toContain("trpc.admin.getSuperViewUsers.useQuery");
    expect(superView).toContain("grid-cols-3");
    expect(banner).toContain("trpc.auth.adminSwitchStatus.useQuery");
    expect(banner).toContain("trpc.auth.adminReturnToAdmin.useMutation");
    expect(banner).toContain("adminSwitchStatus");
    expect(banner).toContain('borderRadius: "50%"');
  });
});
