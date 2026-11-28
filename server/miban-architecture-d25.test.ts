import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import net from "node:net";
import tls from "node:tls";
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "D25_ISOLATED", databaseUrl: "", devBypassAuth: false } }));
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("DEFAULT_DB_FORBIDDEN"); }, getDbConnection: () => { throw new Error("DEFAULT_DB_FORBIDDEN"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
import { d25Fixture, NOW, ADMIN, MEMBER, uuid } from "./miban-architecture-d25.fixture";
import { commandD25InTransaction, readD25WorklistInTransaction } from "./miban-architecture-d25";
import { d25CommandSchema, D25_POLICY, type D25Command } from "../shared/miban-architecture-d25";
import type { StatementDTO } from "../shared/miban-settlement-statements";
import { assertMibanExecutionIdentity } from "./miban-execution-identity";
import { MIBAN_D25_DDL } from "./miban-architecture-d25-schema";
let f: ReturnType<typeof d25Fixture>;
let d: StatementDTO;
beforeEach(async () => {
  const block = () => { throw new Error("D25_NETWORK_FORBIDDEN"); };
  vi.spyOn(net, "connect").mockImplementation(block); vi.spyOn(net, "createConnection").mockImplementation(block); vi.spyOn(tls, "connect").mockImplementation(block); vi.stubGlobal("fetch", block); vi.spyOn(Date, "now").mockReturnValue(NOW);
  f = d25Fixture();
  f.sql.exec(`CREATE TABLE miban_d25_tasks(task_key TEXT PRIMARY KEY,statement_id TEXT,order_id TEXT,kind TEXT,version INTEGER,data_json TEXT,updated_at INTEGER); CREATE TABLE miban_d25_events(request_key TEXT PRIMARY KEY,task_key TEXT,statement_id TEXT,input_hash TEXT,event_json TEXT,response_json TEXT,created_at INTEGER);`);
  await f.prepare(); d = await f.generate(); f.trace.length = 0;
});
afterEach(() => { f?.sql.close(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const list = (actor = ADMIN, admin = true, at = NOW, s = d) => f.physical(db => readD25WorklistInTransaction(db, actor, s, admin, at));
async function input(operation: D25Command["operation"] = { action: "assign", platformOwnerId: "99", supplierOwnerId: "10", reviewAt: NOW + 86400000, reviewCondition: "到期后在原期重新预览，双方重确认并核实真实售后来源" }, n = 10, s = d): Promise<D25Command> {
  const w = await list(ADMIN, true, NOW, s), i = w.items[0];
  return { supplierId: 1, id: s.id, orderId: i.orderId, kind: i.kind, expectedRevision: s.revision, expectedVersion: s.version, expectedContentHash: s.contentHash, expectedSourceDigest: i.sourceDigest, expectedTaskVersion: i.task?.version ?? 0, requestId: uuid(n), note: "D25虚构隔离处理记录", evidenceReference: "D25_SYNTHETIC_ONLY", operation };
}
const command = (i: D25Command, actor = ADMIN, admin = true, s = d, at = NOW) => f.physical(db => commandD25InTransaction(db, actor, s, i, admin, at));
describe("D25 原期人工责任清单真实SQL", () => {
  it("复用真实来源投影且读取不建表不改资金与原期快照", async () => {
    const before = JSON.stringify(f.all("SELECT * FROM miban_settlement_statement_revisions"));
    const w = await list(); expect(w.items).toHaveLength(1); expect(w.items[0].kind).toBe("not_due"); expect(w.items[0].orderId).toBe("100"); expect(w.items[0].eligibleAt).toBe(NOW - 3600000 + 86400000); expect(w.policy).toBe(D25_POLICY);
    expect(f.trace.some(s => s.includes("miban_aftersale_item_refund_executions"))).toBe(true);
    expect(f.trace.some(s => /^(INSERT|UPDATE|DELETE|CREATE|ALTER)/.test(s))).toBe(false);
    expect(JSON.stringify(f.all("SELECT * FROM miban_settlement_statement_revisions"))).toBe(before);
  });
  it("持久指定双方责任人、epoch到期和复核条件，重新读取恢复", async () => {
    const c = await input(); const r = await command(c); expect(r.task.version).toBe(1); expect(r.task.platformOwnerId).toBe("99"); expect(r.task.supplierOwnerId).toBe("10"); expect(r.task.reviewAt).toBe(NOW + 86400000);
    const w = await list(); expect(w.items[0].task).toEqual(r.task); expect(w.items[0].events).toHaveLength(1);
    expect(f.all("SELECT * FROM miban_d25_tasks")).toHaveLength(1); expect(f.all("SELECT * FROM miban_d25_events")).toHaveLength(1);
  });
  it("同UUID返回原始完整回执且不追加第二条处理记录", async () => {
    const c = await input(); const one = await command(c); const two = await command(c); expect(two).toEqual(one); expect(f.all("SELECT * FROM miban_d25_events")).toHaveLength(1); expect(f.all("SELECT version FROM miban_d25_tasks")[0].version).toBe(1);
  });
  it("相同UUID更改内容明确冲突，不自动换号", async () => { const c = await input(); await command(c); await expect(command({ ...c, note: "不同内容" })).rejects.toMatchObject({ code: "CONFLICT" }); });
  it("幂等重放前重新读取当前角色，旧ctx超级管理员不绕过撤权", async () => { const c = await input(); await command(c); f.run("UPDATE users SET role='parent' WHERE id=99"); await expect(command(c)).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("幂等重放前重新检查当前成员、商家及订单归属", async () => {
    await command(await input()); const c = await input({ action: "record" }, 11); await command(c, MEMBER, false);
    f.run("UPDATE miban_supplier_members SET active=0 WHERE user_id=10"); await expect(command(c, MEMBER, false)).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.run("UPDATE miban_supplier_members SET active=1 WHERE user_id=10"); f.run("UPDATE miban_suppliers SET active=0 WHERE id=1"); await expect(command(c, MEMBER, false)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("订单真实来源换商家后不展示或重放历史清单", async () => { const c = await input(); await command(c); f.run("UPDATE miban_supplier_order_scope SET supplier_id=2"); await expect(command(c)).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("仅被指定商家责任人可追加记录，不能指定或登记完成", async () => {
    await command(await input()); f.run("INSERT INTO miban_supplier_members VALUES(1,20,1)");
    const c = await input({ action: "record" }, 11); await expect(command(c, { id: 20 }, false)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await command(c, MEMBER, false); expect(f.all("SELECT * FROM miban_d25_events")).toHaveLength(2);
    await expect(command(await input({ action: "review_complete" }, 12), MEMBER, false)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("双方责任人须当前真实角色及活动成员，不接受同本人或伪造ID", async () => {
    const c = await input(); await expect(command({ ...c, operation: { ...c.operation as any, platformOwnerId: "50" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(command({ ...c, operation: { ...c.operation as any, supplierOwnerId: "99" } })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(command({ ...c, operation: { ...c.operation as any, supplierOwnerId: "20" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.all("SELECT * FROM miban_d25_tasks")).toHaveLength(0);
  });
  it("CAS冲突与真实来源变化阻断，不静默覆盖任务", async () => {
    const first = await input(); await command(first); await expect(command({ ...first, requestId: uuid(12) })).rejects.toMatchObject({ code: "CONFLICT" });
    const next = await input({ action: "record" }, 13); f.run("UPDATE miban_settlement_ledgers SET version=version+1"); await expect(command(next)).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("时间推进只标记需人工复核，保持原期冻结和零资金写", async () => {
    await command(await input()); const before = JSON.stringify(f.all("SELECT * FROM miban_settlement_statement_revisions")); f.trace.length = 0;
    const w = await list(ADMIN, true, NOW + 2 * 86400000); expect(w.items[0].dueForReview).toBe(true); expect(w.items[0].classification).toBe("reconcilable");
    expect(JSON.stringify(f.all("SELECT * FROM miban_settlement_statement_revisions"))).toBe(before); expect(w.items[0].task?.status).toBe("open"); expect(f.trace.some(s => /^(INSERT|UPDATE|DELETE|CREATE)/.test(s))).toBe(false);
  });
  it("登记完成不能越过原期新修订和不同本人双方重新确认", async () => { await command(await input()); await expect(command(await input({ action: "review_complete" }, 11))).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); });
  it("既有原期修订重置双方确认，真实双方重确认后仅完成人工复核", async () => {
    await command(await input()); vi.spyOn(Date, "now").mockReturnValue(NOW + 2 * 86400000);
    const lateSvc = (await import("./miban-settlement-statements")).createMibanSettlementStatementsService({ ...f.deps, now: () => NOW + 2 * 86400000 });
    const { action, ...revisionInput } = f.cmd(d, "confirm", 21);
    d = await lateSvc.adminRevise(ADMIN, revisionInput);
    expect(d.revision).toBe(2); expect(d.platformConfirmedBy).toBe(null); expect(d.supplierConfirmedBy).toBe(null);
    d = await lateSvc.adminCommand(ADMIN, f.cmd(d, "confirm", 22)); d = await lateSvc.myCommand(MEMBER, f.cmd(d, "confirm", 23));
    const c = await input({ action: "review_complete" }, 24, d); const r = await command(c, ADMIN, true, d, NOW + 2 * 86400000); expect(r.task.status).toBe("reviewed");
    expect(f.all("SELECT * FROM miban_settlement_statement_revisions")).toHaveLength(2); expect(f.all("SELECT * FROM miban_settlement_statement_orders")).toHaveLength(1);
  });
  it("逐币跨期仅追加未批准引用，保留原期修订订单及18位差额文本", async () => {
    await command(await input()); f.run("INSERT INTO miban_settlement_statements VALUES('200',1,0,1,1,1,?,NULL,NULL,0,?)", ["b".repeat(64), NOW]);
    const before = JSON.stringify(f.all("SELECT * FROM miban_settlement_statement_revisions"));
    const c = await input({ action: "reference_adjustment", targetStatementId: "200", targetRevision: 1, assetCode: "CNY", delta: "-0.000000000000000001" }, 31); const r = await command(c);
    expect(r.event.adjustment).toEqual({ targetStatementId: "200", targetRevision: 1, assetCode: "CNY", delta: "-0.000000000000000001", status: "proposed_not_enabled" });
    expect(r.event.statementId).toBe(d.id); expect(r.event.revision).toBe(1); expect(r.event.orderId).toBe("100"); expect(JSON.stringify(f.all("SELECT * FROM miban_settlement_statement_revisions"))).toBe(before); expect(f.all("SELECT * FROM miban_settlement_statement_orders")).toHaveLength(1);
  });
  it("跨商家目标、目标旧修订、未知币种及零调整都拒绝", async () => {
    await command(await input()); f.run("INSERT INTO miban_settlement_statements VALUES('200',2,0,1,1,1,?,NULL,NULL,0,?)", ["b".repeat(64), NOW]);
    const c = await input({ action: "reference_adjustment", targetStatementId: "200", targetRevision: 1, assetCode: "CNY", delta: "-1" }, 31); await expect(command(c)).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.run("UPDATE miban_settlement_statements SET supplier_id=1,revision=2 WHERE id='200'"); await expect(command(c)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(command({ ...c, operation: { ...c.operation as any, targetRevision: 2, assetCode: "FAKE" } })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(command({ ...c, operation: { ...c.operation as any, targetRevision: 2, delta: "0" } })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("事件写晚失败整事务回滚任务，不留半条人工记录", async () => { const c = await input(); f.fail("INSERT INTO miban_d25_events"); await expect(command(c)).rejects.toThrow("injected SQL failure"); expect(f.all("SELECT * FROM miban_d25_tasks")).toHaveLength(0); expect(f.all("SELECT * FROM miban_d25_events")).toHaveLength(0); });
  it("缺表或缺真实金融证据必须失败关闭，不伪造空清单", async () => { f.sql.exec("DROP TABLE miban_d25_tasks"); await expect(list()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); });
  it("新输入严格拒绝数字ID、超精度和未知自动动作，身份代入被真实guard拒绝", async () => {
    const c = await input(); expect(d25CommandSchema.safeParse({ ...c, orderId: 100 }).success).toBe(false); expect(d25CommandSchema.safeParse({ ...c, operation: { action: "auto_release" } }).success).toBe(false);
    expect(d25CommandSchema.safeParse({ ...c, operation: { action: "reference_adjustment", targetStatementId: "200", targetRevision: 1, assetCode: "CNY", delta: "0.0000000000000000001" } }).success).toBe(false);
    expect(() => assertMibanExecutionIdentity({ user: ADMIN, realUser: MEMBER, isViewingAs: true })).toThrow(); expect(MIBAN_D25_DDL).toHaveLength(2);
  });
  it("真实逐行售后打开产生暂缓任务，拒绝标签不会直接释放原期", async () => {
    f.run("INSERT INTO miban_aftersale_item_cases(id,order_id,user_id,supplier_id,status,active_order_id,data_json) VALUES(1,100,50,1,'approved',100,NULL)");
    let current = await f.svc.adminDetail(ADMIN, { supplierId: 1, id: d.id });
    const w = await list(ADMIN, true, NOW, current); const hold = w.items.find(i => i.kind === "aftersale_hold")!;
    expect(hold.classification).toBe("aftersale_hold"); expect(current.sourceCurrent).toBe(false);
    const base = await input(); await command({ ...base, kind: "aftersale_hold", expectedSourceDigest: hold.sourceDigest }, ADMIN, true, current);
    f.run("UPDATE miban_aftersale_item_cases SET status='rejected',active_order_id=NULL");
    current = await f.svc.adminDetail(ADMIN, { supplierId: 1, id: d.id });
    const released = (await list(ADMIN, true, NOW, current)).items.find(i => i.kind === "aftersale_hold")!;
    expect(released.task?.status).toBe("open"); expect(released.task?.reviewCondition).toMatch(/原期/);
    expect(f.all("SELECT * FROM miban_settlement_statement_revisions")).toHaveLength(1);
  });
  it("真实外付后部分退款投影保留逐币待扣回，人工记录不追钱包", async () => {
    f.run("UPDATE miban_settlement_ledgers SET external_payment_json=?", [JSON.stringify({ assets: [{ assetCode: "CNY", amount: "98" }], evidenceReference: "D25_EXT_TEST", note: "隔离未核验", label: "非系统打款" })]);
    f.refund(); const current = await f.svc.adminDetail(ADMIN, { supplierId: 1, id: d.id });
    const w = await list(ADMIN, true, NOW, current), recovery = w.items.find(i => i.kind === "recovery")!;
    expect(recovery.recoveryAssets).toEqual([{ assetCode: "CNY", amount: "49" }]); expect(w.sourceCurrent).toBe(false);
    const c = { ...await input(), kind: "recovery" as const, expectedSourceDigest: recovery.sourceDigest };
    const count = f.all("SELECT * FROM af_manual_balances").length; f.trace.length = 0;
    const r = await command(c, ADMIN, true, current); expect(r.task.kind).toBe("recovery");
    expect(f.all("SELECT * FROM af_manual_balances")).toHaveLength(count);
    expect(f.trace.some(s => /^(INSERT|UPDATE|DELETE).*?(af_manual_balances|ai_wallet_asset_entries|miban_settlement_ledgers)/.test(s))).toBe(false);
  });
  it("商家责任人被重新指派后旧记录重放仍先拒绝当前责任权限", async () => {
    await command(await input()); const record = await input({ action: "record" }, 41); await command(record, MEMBER, false);
    f.run("INSERT INTO miban_supplier_members VALUES(1,20,1)");
    const reassignment = await input(undefined, 42); await command({ ...reassignment, operation: { ...reassignment.operation as any, supplierOwnerId: "20" } });
    await expect(command(record, MEMBER, false)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
