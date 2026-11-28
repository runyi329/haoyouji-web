import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import net from "node:net";
import tls from "node:tls";
import { d24Fixture, NOW, CREATED, ADMIN, MEMBER, uuid } from "./miban-architecture-d24-fixture";
import { createMibanArchitectureD24Service, createMibanArchitectureD24Router } from "./miban-architecture-d24";
import { createMibanSettlementService, snapshotMibanSettlementInTransaction } from "./miban-settlement";
import { captureMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";
import { d24RegisterSchema, d24AssertConservation } from "../shared/miban-architecture-d24";
const REVIEWER = { id: 98, role: "parent" }; // stale ctx role deliberately differs from current DB super_admin
let f: ReturnType<typeof d24Fixture>, svc: ReturnType<typeof createMibanArchitectureD24Service>;
beforeEach(() => {
  vi.stubEnv("NETWORK_FAIL_CLOSED", "1"); vi.stubEnv("DATABASE_URL", ""); vi.stubEnv("DEV_BYPASS_AUTH", "false");
  const block = () => { throw new Error("D24_NETWORK_FORBIDDEN"); };
  vi.spyOn(net, "connect").mockImplementation(block); vi.spyOn(net, "createConnection").mockImplementation(block); vi.spyOn(tls, "connect").mockImplementation(block); vi.stubGlobal("fetch", block); vi.spyOn(Date, "now").mockReturnValue(NOW);
  f = d24Fixture(); f.run("INSERT INTO users VALUES(98,'super_admin')"); svc = createMibanArchitectureD24Service({ connection: f.factory, now: () => NOW });
});
afterEach(() => { f.sql.close(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
async function aligned(second = false) {
  await f.prepare();
  if (second) {
    f.run("INSERT INTO miban_orders SELECT 101,'D24-SYNTHETIC-101',userId,ingredients,totalPrice,status,createdAt,confirmedAt FROM miban_orders WHERE id=100");
    f.run("INSERT INTO miban_order_sellers SELECT 101,supplier_id,seller_json FROM miban_order_sellers WHERE order_id=100");
    f.run("INSERT INTO miban_supplier_order_scope VALUES(101,1,'new_order')");
    f.run("INSERT INTO miban_order_wallet_payments SELECT 2,101,user_id,asset_code,amount,price_cny,price_usdt,cny_value,quoted_at,created_at,'9007199254740995',0,NULL,NULL FROM miban_order_wallet_payments WHERE order_id=100");
    f.run("INSERT INTO af_manual_balances VALUES('9007199254740995',50,'-100','[CNY]米伴订单原币扣款 #101','2026-11-28T09:00:00Z')");
    await f.physical(async db => { await snapshotMibanSettlementInTransaction(db, 101, 50); await captureMibanOrderFinancialEvidenceInTransaction(db, "101", 50); });
  }
  let d = await f.generate(); d = await f.svc.adminCommand(ADMIN, f.cmd(d, "confirm", 2)); d = await f.svc.myCommand(MEMBER, f.cmd(d, "confirm", 3)); return d;
}
function registration(d: Awaited<ReturnType<typeof aligned>>, overrides: Record<string, unknown> = {}) {
  return { supplierId: 1, statementId: d.id, requestId: uuid(10), expectedRevision: d.revision, expectedVersion: d.version, expectedContentHash: d.contentHash,
    channel: "D24_SYNTHETIC_BANK", channelReference: "D24_TX_1", evidenceReference: "D24_SYNTHETIC_ARCHIVE", evidenceDigest: "d".repeat(64), payer: "D24虚构付款方", payee: "D24虚构收款方", note: "D24显式虚构外付资料；不证明到账", paidAtMs: CREATED + 1,
    totals: [{ assetCode: "CNY", amount: d.lines.length === 2 ? "196" : "98" }], allocations: d.lines.map(l => ({ orderId: l.orderId, assets: [{ assetCode: "CNY", amount: "98" }] })), ...overrides };
}
function cmd(p: any, n: number) { return { supplierId: 1, statementId: p.statementId, proofId: p.id, expectedVersion: p.version, requestId: uuid(n), note: "D24虚构复核或收资料依据", evidenceReference: "D24_SYNTHETIC_COMMAND_EVIDENCE" }; }
async function reviewed(second = false) { const d = await aligned(second); const input = registration(d); let p = await svc.adminRegister(ADMIN, input); p = await svc.adminReview(REVIEWER, cmd(p, 11)); return { d, p, input }; }
async function confirmed(second = false) { const r = await reviewed(second); return { ...r, p: await svc.myConfirmMaterials(MEMBER, cmd(r.p, 12)) }; }
const dataWrites = () => f.trace.filter(s => /^(UPDATE|INSERT|DELETE) /.test(s));

describe("D24 真实SQL外付凭证闭环（仅内存应用待接线patch）", () => {
  it("登记、不同本人复核、商家收到资料均只存证，最终同executor复用原外付门禁", async () => {
    const d = await aligned(); f.trace.length = 0; const p = await svc.adminRegister(ADMIN, registration(d));
    expect(p.reviewedBy).toBeNull(); expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0].external_payment_json).toBeNull();
    const r = await svc.adminReview(REVIEWER, cmd(p, 11)); const m = await svc.myConfirmMaterials(MEMBER, cmd(r, 12));
    expect(m.recordedBy).toBe(99); expect(m.reviewedBy).toBe(98); expect(m.merchantBy).toBe(10);
    expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0].external_payment_json).toBeNull();
    const out = await svc.adminApply(ADMIN, cmd(m, 13)); expect(out.appliedAtMs).toBe(NOW);
    const external = JSON.parse(f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0].external_payment_json);
    expect(external.assets).toEqual([{ assetCode: "CNY", amount: "98" }]); expect(external.d24Verification).toMatchObject({ proofId: p.id, statementId: d.id, revision: d.revision, statementVersion: d.version, recordedBy: 99, reviewedBy: 98, merchantBy: 10 });
    expect(external.label).toContain("未经渠道到账核验"); expect(external.label).toContain("非系统打款");
    expect(dataWrites().every(s => /miban_(d24_external|settlement_)/.test(s))).toBe(true);
    expect(f.all("SELECT amount FROM af_manual_balances")[0].amount).toBe("-100");
    expect(f.all("SELECT action FROM miban_d24_external_events").map(x => x.action)).toEqual(["register", "review", "merchant", "apply"]);
  });
  it("一个凭证合法覆盖两单，逐币总额守恒后一次事务登记两单且同UUID原回执", async () => {
    const { p } = await confirmed(true); const input = cmd(p, 13); const a = await svc.adminApply(ADMIN, input), b = await svc.adminApply(ADMIN, input);
    expect(a).toEqual(b); expect(a.input.totals).toEqual([{ assetCode: "CNY", amount: "196" }]);
    expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers").every(x => JSON.parse(x.external_payment_json).d24Verification.proofId === p.id)).toBe(true);
    expect(f.all("SELECT * FROM miban_settlement_events WHERE action='external_payment_recorded'")).toHaveLength(2);
    expect(f.all("SELECT * FROM miban_d24_external_events WHERE action='apply'")).toHaveLength(1);
  });
  it("登记本人不能自己独立复核，数据库当前角色而非ctx决定权限", async () => {
    const d = await aligned(), p = await svc.adminRegister(ADMIN, registration(d));
    await expect(svc.adminReview(ADMIN, cmd(p, 11))).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.run("UPDATE users SET role='parent' WHERE id=98"); await expect(svc.adminReview({id:98,role:"super_admin"}, cmd(p, 11))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.all("SELECT version FROM miban_d24_external_proofs")[0].version).toBe(1);
  });
  it("商家不能兼任登记或复核本人，也不能未复核即确认收到资料", async () => {
    const d = await aligned(), p = await svc.adminRegister(ADMIN, registration(d));
    await expect(svc.myConfirmMaterials(MEMBER, cmd(p, 12))).rejects.toMatchObject({ code: "FORBIDDEN" });
    const r = await svc.adminReview(REVIEWER, cmd(p, 11)); f.run("INSERT INTO miban_supplier_members VALUES(1,98,1)");
    await expect(svc.myConfirmMaterials(REVIEWER, cmd(r, 12))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each(["register", "review", "merchant", "apply"])("%s UUID重放先复核当前角色或成员与资源归属", async action => {
    const { d, p, input } = await confirmed();
    if (action === "register") { f.run("UPDATE users SET role='parent' WHERE id=99"); await expect(svc.adminRegister(ADMIN,input)).rejects.toMatchObject({ code: "FORBIDDEN" }); }
    if (action === "review") { f.run("UPDATE users SET role='parent' WHERE id=98"); await expect(svc.adminReview(REVIEWER,{...cmd(p,11),expectedVersion:1})).rejects.toMatchObject({ code: "FORBIDDEN" }); }
    if (action === "merchant") { f.run("UPDATE miban_supplier_members SET active=0 WHERE user_id=10"); await expect(svc.myConfirmMaterials(MEMBER,{...cmd(p,12),expectedVersion:2})).rejects.toMatchObject({ code: "FORBIDDEN" }); }
    if (action === "apply") { const c=cmd(p,13); await svc.adminApply(ADMIN,c); f.run("UPDATE miban_supplier_order_scope SET supplier_id=2 WHERE order_id=100"); await expect(svc.adminApply(ADMIN,c)).rejects.toMatchObject({ code: "FORBIDDEN" }); }
    expect(d.supplierId).toBe(1);
  });
  it("同UUID改内容冲突，成功登记重放原回执而不重复写", async () => {
    const d = await aligned(), input=registration(d), p=await svc.adminRegister(ADMIN,input); expect(await svc.adminRegister(ADMIN,input)).toEqual(p);
    await expect(svc.adminRegister(ADMIN,{...input,note:"已改变"})).rejects.toMatchObject({ code: "CONFLICT" }); expect(f.all("SELECT * FROM miban_d24_external_proofs")).toHaveLength(1);
  });
  it.each(["review", "merchant", "apply"])("来源变化后%s拒绝沿旧确认执行", async action => {
    const { p } = action === "review" ? await (async()=>{ const d=await aligned();return {p:await svc.adminRegister(ADMIN,registration(d))}; })() : action === "merchant" ? await reviewed() : await confirmed();
    f.run("UPDATE miban_orders SET totalPrice='101' WHERE id=100");
    const operation = action === "review" ? svc.adminReview(REVIEWER,cmd(p,20)) : action === "merchant" ? svc.myConfirmMaterials(MEMBER,cmd(p,20)) : svc.adminApply(ADMIN,cmd(p,20));
    await expect(operation).rejects.toMatchObject({ code: "CONFLICT" }); expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0].external_payment_json).toBeNull();
  });
  it("周期修订/版本变化和异议阻断旧凭证", async () => {
    const { p, d } = await confirmed(); await f.svc.myCommand(MEMBER, f.cmd(d,"dispute",40));
    await expect(svc.adminApply(ADMIN,cmd(p,13))).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("未双方确认不能登记，错误订单范围不能串商家", async () => {
    await f.prepare(); const d=await f.generate(); await expect(svc.adminRegister(ADMIN,registration(d))).rejects.toMatchObject({ code: "CONFLICT" });
    const a=await f.svc.adminCommand(ADMIN,f.cmd(d,"confirm",2)), b=await f.svc.myCommand(MEMBER,f.cmd(a,"confirm",3));
    await expect(svc.adminRegister(ADMIN,registration(b,{allocations:[{orderId:"999",assets:[{assetCode:"CNY",amount:"98"}]}]}))).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("末笔审计插入失败全事务回滚逐单外付、版本和凭证状态", async () => {
    const { p }=await confirmed(true); f.fail("INSERT INTO miban_d24_external_events");
    await expect(svc.adminApply(ADMIN,cmd(p,13))).rejects.toThrow("injected SQL failure");
    expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers").every(x=>x.external_payment_json===null)).toBe(true);
    expect(f.all("SELECT * FROM miban_settlement_events WHERE action='external_payment_recorded'")).toHaveLength(0);
    expect(JSON.parse(f.all("SELECT proof_json FROM miban_d24_external_proofs")[0].proof_json).appliedAtMs).toBeNull();
  });
  it("读接口无DDL，缺凭证表不是空清单，未经授权者不得触发DDL", async () => {
    const d=await aligned(); f.trace.length=0; await expect(svc.adminList(ADMIN,{supplierId:1,statementId:d.id})).rejects.toMatchObject({ code:"PRECONDITION_FAILED" });
    expect(f.trace.some(s=>s.startsWith("CREATE"))).toBe(false); f.trace.length=0;
    await expect(svc.adminRegister({id:10,role:"super_admin"},registration(d))).rejects.toMatchObject({code:"FORBIDDEN"}); expect(f.trace.some(s=>s.startsWith("CREATE"))).toBe(false);
  });
  it("DDL在授权preflight提交和释放之后、业务事务之前", async () => {
    const d=await aligned(); f.trace.length=0; await svc.adminRegister(ADMIN,registration(d));
    const firstCreate=f.trace.findIndex(s=>s.startsWith("CREATE")); expect(f.trace.slice(0,firstCreate).slice(-2)).toEqual(["COMMIT","RELEASE"]);
    const nextBegin=f.trace.indexOf("BEGIN",firstCreate); expect(nextBegin).toBeGreaterThan(firstCreate); expect(f.trace.slice(nextBegin).some(s=>s.startsWith("CREATE"))).toBe(false);
  });
  it("旧外付接口经过当前本人/归属锁后失败关闭，不可绕过D24", async () => {
    await aligned(); const legacy=createMibanSettlementService(f.deps); f.trace.length=0;
    await expect(legacy.adminRegisterExternalPayment(ADMIN,{id:1,expectedVersion:1,requestId:uuid(99),paidAt:new Date(CREATED).toISOString(),assets:[{assetCode:"CNY",amount:"98"}],evidenceReference:"OLD",note:"旧直登禁止"})).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
    expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0].external_payment_json).toBeNull(); expect(f.trace.some(s=>s.includes("SELECT id,role FROM users"))).toBe(true);
  });
  it("空库首次显式授权准备后可只读列表，无假付款记录", async () => {
    const d=await aligned(); await svc.adminPrepare(ADMIN,{supplierId:1,statementId:d.id});
    f.trace.length=0; const result=await svc.adminList(ADMIN,{supplierId:1,statementId:d.id});
    expect(result.items).toEqual([]); expect(f.trace.some(s=>s.startsWith("CREATE"))).toBe(false);
    expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0].external_payment_json).toBeNull();
  });
  it("原UUID只读查询返回原回执，未找到不冒称确定失败，撤权不得读回执",async()=>{
    const d=await aligned(), input=registration(d), p=await svc.adminRegister(ADMIN,input); f.trace.length=0;
    const found=await svc.adminRequestStatus(ADMIN,{supplierId:1,statementId:d.id,requestId:input.requestId});
    expect(found.status).toBe("recorded");expect(found.receipt).toEqual(p);expect(dataWrites()).toEqual([]);expect(f.trace.some(s=>s.startsWith("CREATE"))).toBe(false);
    const missing=await svc.adminRequestStatus(ADMIN,{supplierId:1,statementId:d.id,requestId:uuid(999)});expect(missing.status).toBe("not_found");expect(missing.label).toContain("不代表确定失败");
    f.run("UPDATE users SET role='parent' WHERE id=99");await expect(svc.adminRequestStatus(ADMIN,{supplierId:1,statementId:d.id,requestId:input.requestId})).rejects.toMatchObject({code:"FORBIDDEN"});
  });
  it("不同凭证可引用同一档案，不简单去重引用；部分完整性仍拒绝",async()=>{
    const d=await aligned(), input=registration(d);await svc.adminRegister(ADMIN,input);
    await svc.adminRegister(ADMIN,{...input,requestId:uuid(31)});expect(f.all("SELECT * FROM miban_d24_external_proofs")).toHaveLength(2);
    await expect(svc.adminRegister(ADMIN,{...input,requestId:uuid(32),totals:[{assetCode:"CNY",amount:"97"}],allocations:[{orderId:"100",assets:[{assetCode:"CNY",amount:"97"}]}]})).rejects.toMatchObject({code:"CONFLICT"});
    expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0].external_payment_json).toBeNull();
  });
  it("身份代入在任何业务SQL或DDL之前拒绝", async () => {
    const caller=createMibanArchitectureD24Router({connection:f.factory}).createCaller({user:ADMIN,realUser:{id:10},isViewingAs:true} as any); f.trace.length=0;
    await expect(caller.adminList({supplierId:1,statementId:"1"})).rejects.toMatchObject({code:"FORBIDDEN"}); expect(f.trace).toEqual([]);
  });
});
describe("D24 原币18位和分配校验", () => {
  it("18位小数及长ID无Number转换，逐币可精确守恒", () => {
    const allocations=[{orderId:"9007199254740993",assets:[{assetCode:"BTC",amount:"0.000000000000000001"}]},{orderId:"9007199254740995",assets:[{assetCode:"BTC",amount:"0.000000000000000002"}]}];
    expect(()=>d24AssertConservation([{assetCode:"BTC",amount:"0.000000000000000003"}],allocations)).not.toThrow();
    expect(()=>d24AssertConservation([{assetCode:"BTC",amount:"0.000000000000000004"}],allocations)).toThrow("不守恒");
  });
  it.each(["98.000000000000000001","97.999999999999999999"])("总额%s超额或短少最小单位均拒绝",async amount=>{const d=await aligned();expect(d24RegisterSchema.safeParse(registration(d,{totals:[{assetCode:"CNY",amount}]})).success).toBe(false);});
  it("跨币抵销、重复币种、重复订单均拒绝",()=>{
    expect(()=>d24AssertConservation([{assetCode:"CNY",amount:"1"}],[{orderId:"1",assets:[{assetCode:"USDT",amount:"1"}]}])).toThrow("不守恒");
    expect(()=>d24AssertConservation([{assetCode:"CNY",amount:"1"},{assetCode:"CNY",amount:"1"}],[{orderId:"1",assets:[{assetCode:"CNY",amount:"2"}]}])).toThrow("币种重复");
    expect(()=>d24AssertConservation([{assetCode:"CNY",amount:"2"}],[{orderId:"1",assets:[{assetCode:"CNY",amount:"1"}]},{orderId:"1",assets:[{assetCode:"CNY",amount:"1"}]}])).toThrow("订单范围重复");
  });
});
