import { afterEach, describe, expect, it } from "vitest";
import { D11Fixture } from "./miban-architecture-d11-fixture";
import { assertD11CapabilityInTransaction, createD11CapabilitiesService, readD11CapabilitiesInTransaction, revokeD11RemovedMembersInTransaction } from "./miban-architecture-d11-capabilities";
import { assertMibanExecutionIdentity } from "./miban-execution-identity";
import { D11_CAPABILITIES, d11SaveSchema, emptyD11Capabilities, filterD11Receiver, filterD11AftersaleReceiver } from "../shared/miban-architecture-d11-capabilities";
const fixtures: D11Fixture[] = [];
afterEach(() => fixtures.splice(0).forEach(f => f.close()));
const fixture = () => { const f = new D11Fixture(); fixtures.push(f); return f; };
const input = (n = 1) => ({ supplierId: "3", userId: "2", expectedVersion: "0", requestId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, responsibility: "employee" as const, jobTitle: "发货岗", capabilities: { ...emptyD11Capabilities(), fulfillment: true }, note: "虚构隔离验证", confirmExistingMember: true });
const setup = () => { const f = fixture(); const prepare = async () => { expect(f.inTransaction).toBe(false); expect(f.lifecycle.at(-1)).toBe("RELEASE"); }; return { f, service: createD11CapabilitiesService({ connection: async () => f, prepare, now: () => 1795858200000 }) }; };
async function locked<T>(f: D11Fixture, fn: () => Promise<T>): Promise<T> { await f.beginTransaction(); try { return await fn(); } finally { await f.rollback(); f.release(); } }

describe("D11 employee capabilities", () => {
  it("new member defaults to every personal capability denied", async () => {
    const { f, service } = setup(); const result = await service.my({ id: 2 }, { supplierId: "3" });
    expect(result.configured).toBe(false); expect(result.capabilities).toEqual(emptyD11Capabilities());
    expect(f.trace.every(q => q.sql.startsWith("SELECT"))).toBe(true);
    expect(f.trace.every(q => q.inTransaction)).toBe(true);
  });
  it.each(D11_CAPABILITIES)("unconfigured employee cannot %s", async capability => {
    const f = fixture(); await expect(locked(f, () => assertD11CapabilityInTransaction(f, { id: 2 }, "3", capability))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("persists exact capabilities with epoch audit, request hash and same SQL transaction", async () => {
    const { f, service } = setup(); const result = await service.save({ id: 9, role: "parent" }, input());
    expect(result.version).toBe("1"); expect(result.updatedAtMs).toBe(1795858200000);
    expect(result.capabilities).toEqual(input().capabilities);
    expect(f.all("SELECT * FROM miban_d11_member_capabilities")).toHaveLength(1);
    expect(f.all("SELECT * FROM miban_d11_capability_audits")).toHaveLength(1);
    expect(f.all("SELECT * FROM miban_d11_capability_requests")).toHaveLength(1);
    expect(f.trace.filter(q => /^(INSERT|UPDATE)/.test(q.sql)).every(q => q.inTransaction)).toBe(true);
    const read = await service.my({ id: 2 }, { supplierId: "3" }); expect(read.capabilities.fulfillment).toBe(true); expect(read.capabilities.financeConfirm).toBe(false);
  });
  it("owner label does not grant full power", async () => {
    const { service } = setup(); const grant = await service.save({ id: 9 }, { ...input(), responsibility: "owner", capabilities: emptyD11Capabilities() });
    expect(grant.responsibility).toBe("owner"); expect(grant.capabilities).toEqual(emptyD11Capabilities());
  });
  it("existing trusted migration requires explicit human confirmation", async () => {
    const { f, service } = setup(); await expect(service.save({ id: 9 }, { ...input(), confirmExistingMember: false })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(f.all("SELECT * FROM miban_d11_member_capabilities")).toHaveLength(0);
  });
  it("demoted administrator cannot use stale ctx role before DDL", async () => {
    const f = fixture(); let prepared = false; f.run("UPDATE users SET role='parent' WHERE id=9");
    const service = createD11CapabilitiesService({ connection: async () => f, prepare: async () => { prepared = true; } });
    await expect(service.save({ id: 9, role: "super_admin" }, input())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(prepared).toBe(false);
  });
  it("same UUID same input returns original receipt without reapplying revoked capabilities", async () => {
    const { f, service } = setup(); const first = await service.save({ id: 9 }, input());
    await service.save({ id: 9 }, { ...input(2), expectedVersion: "1", capabilities: emptyD11Capabilities() });
    const original = await service.save({ id: 9 }, input()); expect(original).toEqual(first);
    expect((await service.my({ id: 2 }, { supplierId: "3" })).capabilities.fulfillment).toBe(false);
    expect(f.all("SELECT * FROM miban_d11_capability_audits")).toHaveLength(2);
  });
  it("same UUID altered input cannot overwrite grant", async () => {
    const { service } = setup(); await service.save({ id: 9 }, input());
    await expect(service.save({ id: 9 }, { ...input(), note: "altered" })).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("UUID replay rechecks current administrator before request lookup", async () => {
    const { f, service } = setup(); await service.save({ id: 9 }, input()); f.run("UPDATE users SET role='parent' WHERE id=9"); f.trace = [];
    await expect(service.save({ id: 9, role: "super_admin" }, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace.some(q => q.sql.includes("FROM miban_d11_capability_requests"))).toBe(false);
  });
  it("UUID replay rechecks active target member before request lookup", async () => {
    const { f, service } = setup(); await service.save({ id: 9 }, input()); f.run("UPDATE miban_supplier_members SET active=0"); f.trace = [];
    await expect(service.save({ id: 9 }, input())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(f.trace.some(q => q.sql.includes("FROM miban_d11_capability_requests"))).toBe(false);
  });
  it("capability revoke becomes effective on next locked request", async () => {
    const { f, service } = setup(); await service.save({ id: 9 }, input());
    await locked(f, () => assertD11CapabilityInTransaction(f, { id: 2 }, "3", "fulfillment"));
    await service.save({ id: 9 }, { ...input(2), expectedVersion: "1", capabilities: emptyD11Capabilities() });
    await expect(locked(f, () => assertD11CapabilityInTransaction(f, { id: 2 }, "3", "fulfillment"))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each(["supplier", "member"])("inactive %s revocation denies previously granted member", async kind => {
    const { f, service } = setup(); await service.save({ id: 9 }, input()); f.run(kind === "supplier" ? "UPDATE miban_suppliers SET active=0 WHERE id='3'" : "UPDATE miban_supplier_members SET active=0");
    await expect(service.my({ id: 2 }, { supplierId: "3" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("cross supplier cannot inherit grant", async () => {
    const { service } = setup(); await service.save({ id: 9 }, input());
    await expect(service.my({ id: 2 }, { supplierId: "4" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("removed then reactivated member does not inherit old personal privileges", async () => {
    const { f, service } = setup(); await service.save({ id: 9 }, input());
    await f.beginTransaction(); await revokeD11RemovedMembersInTransaction(f, { id: 9 }, "3", []); await f.commit();
    f.run("UPDATE miban_supplier_members SET active=0; UPDATE miban_supplier_members SET active=1");
    expect((await service.my({ id: 2 }, { supplierId: "3" })).capabilities).toEqual(emptyD11Capabilities());
    expect(f.all("SELECT * FROM miban_d11_capability_audits")).toHaveLength(2);
  });
  it("deleted and recreated relationship cannot inherit an old member ID grant", async () => {
    const { f, service } = setup(); await service.save({ id: 9 }, input()); f.run("DELETE FROM miban_supplier_members; INSERT INTO miban_supplier_members VALUES('22','3','2',1)");
    const current = await service.my({ id: 2 }, { supplierId: "3" }); expect(current.configured).toBe(false); expect(current.capabilities).toEqual(emptyD11Capabilities()); expect(current.version).toBe("1");
  });
  it("stale expected version cannot modify privileges", async () => {
    const { service } = setup(); await service.save({ id: 9 }, input());
    await expect(service.save({ id: 9 }, input(2))).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it.each(["miban_d11_capability_audits", "miban_d11_capability_requests"])("late %s failure rolls back grant, audit and request together", async table => {
    const { f, service } = setup(); f.failOn = `INSERT INTO ${table}`;
    await expect(service.save({ id: 9 }, input())).rejects.toThrow("fictional SQL injected late failure");
    expect(f.all("SELECT * FROM miban_d11_member_capabilities")).toHaveLength(0); expect(f.all("SELECT * FROM miban_d11_capability_audits")).toHaveLength(0); expect(f.all("SELECT * FROM miban_d11_capability_requests")).toHaveLength(0);
  });
  it("commit ambiguity reports unknown instead of safe retry", async () => {
    const { f, service } = setup(); f.failCommit = true;
    await expect(service.save({ id: 9 }, input())).rejects.toThrow("权限修改结果待核对");
  });
  it("missing personal table fails closed and never runs read DDL", async () => {
    const { f, service } = setup(); f.run("DROP TABLE miban_d11_member_capabilities");
    // SQLite absent-table error is deliberately not disguised as a MySQL error.
    await expect(service.my({ id: 2 }, { supplierId: "3" })).rejects.toThrow();
    expect(f.trace.every(q => q.sql.startsWith("SELECT"))).toBe(true);
  });
  it("malformed persisted capabilities cannot become privileges", async () => {
    const { f, service } = setup(); await service.save({ id: 9 }, input()); f.run("UPDATE miban_d11_member_capabilities SET capabilities_json='{}'");
    await expect(service.my({ id: 2 }, { supplierId: "3" })).rejects.toThrow();
  });
  it("identity impersonation remains rejected by real existing guard", () => {
    expect(() => assertMibanExecutionIdentity({ user: { id: 9 }, realUser: { id: 2 } })).toThrow("不支持身份代入");
    expect(() => assertMibanExecutionIdentity({ user: { id: 2 }, isViewingAs: true })).toThrow("不支持身份代入");
  });
  it("strict IDs, no truthy privileges or rank/team fields accepted", () => {
    expect(d11SaveSchema.safeParse({ ...input(), supplierId: 3 }).success).toBe(false);
    expect(d11SaveSchema.safeParse({ ...input(), capabilities: { ...input().capabilities, export: "true" } }).success).toBe(false);
    expect(d11SaveSchema.safeParse({ ...input(), role: "super_admin", rank: 8 }).success).toBe(false);
  });
  it("structured receiver filtering removes full values without changing source or money", () => {
    const raw = { receiverName: "秘密姓名", receiverPhone: "13800000000", receiverAddress: "秘密门牌", amount: "0.000000000000000001", entryId: "9007199254741993" };
    expect(JSON.stringify(filterD11Receiver(raw, false))).not.toContain("秘密"); expect(JSON.stringify(filterD11Receiver(raw, false))).not.toContain("13800000000");
    expect(filterD11Receiver(raw, false).amount).toBe(raw.amount); expect(raw.receiverAddress).toBe("秘密门牌"); expect(filterD11Receiver(raw, true)).toEqual(raw);
    const aftersale = { originalReceiver: { name: "秘密", phone: "13800000000", address: "秘密" }, returnAddress: { phone: "13800000000" }, version: 1 };
    expect(JSON.stringify(filterD11AftersaleReceiver(aftersale, false))).not.toContain("秘密"); expect(filterD11AftersaleReceiver(aftersale, false).returnAddress).toBeNull();
  });
  it("locks current actor, supplier, member and personal grant in exact order on supplied executor", async () => {
    const f = fixture(); await locked(f, () => readD11CapabilitiesInTransaction(f, { id: 2, role: "super_admin" }, "3"));
    expect(f.trace.map(q => q.sql.match(/FROM (\w+)/)?.[1])).toEqual(["users", "miban_suppliers", "miban_supplier_members", "miban_d11_member_capabilities"]);
    expect(f.trace[0].sql).toContain("FOR SHARE"); expect(f.trace.slice(1).every(q => q.sql.endsWith("FOR UPDATE"))).toBe(true);
  });
  it("admin list reads real labels without locking other users after supplier", async () => {
    const { f, service } = setup(); const list = await service.list({ id: 9 }, { supplierId: "3" });
    expect(list.members).toHaveLength(1); expect(list.members[0].userId).toBe("2"); expect(list.members[0].username).toBe("fixture-employee");
    expect(list.members[0].configured).toBe(false);
    expect(f.trace.filter(q => q.sql.includes("FROM users") && q.sql.includes("username")).every(q => !q.sql.includes("FOR UPDATE") && !q.sql.includes("FOR SHARE"))).toBe(true);
  });
  it("regranting a revoked capability requires renewed explicit confirmation", async () => {
    const { service } = setup(); await service.save({ id: 9 }, input());
    await service.save({ id: 9 }, { ...input(2), expectedVersion: "1", capabilities: emptyD11Capabilities(), confirmExistingMember: false });
    await expect(service.save({ id: 9 }, { ...input(3), expectedVersion: "2", confirmExistingMember: false })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect((await service.my({ id: 2 }, { supplierId: "3" })).capabilities.fulfillment).toBe(false);
  });
});
