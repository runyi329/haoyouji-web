import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "FICTION-C-only" } }));
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("NETWORK_FAIL_CLOSED"); }, getDbConnection: () => { throw new Error("NETWORK_FAIL_CLOSED"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
import { createMibanLegacyReconciliationRouter, createMibanLegacyReconciliationService, verifyMibanLegacyPaymentSourceInTransaction, assertMibanLegacyEvidenceDeletableInTransaction, mibanLegacySourceHash } from "./miban-legacy-reconciliation";
import { legacyFixture as createLegacyFixture, LEGACY_TEST_NOW, LEGACY_TEST_PAID, LEGACY_TEST_ENTRY } from "./miban-legacy-reconciliation.fixture";
import { MIBAN_LEGACY_RECONCILIATION_DDL } from "./miban-legacy-reconciliation-schema";
import { d08ParseDdl } from "./miban-architecture-d08-inspector";
import { legacyRegisterSchema, legacyReviewSchema, legacyMoneySchema, legacyUnits } from "../shared/miban-legacy-reconciliation";
// SQL I/O only: model the four already-deployed C sidecars from their real DDL.
// The production D08 inspector, fresh-actor locks and original failure controls
// all still execute; no business guard or deployment-ready result is replaced.
function legacyFixture() {
  const fixture = createLegacyFixture();
  const tables = MIBAN_LEGACY_RECONCILIATION_DDL.map(ddl => d08ParseDdl(ddl, "server/miban-legacy-reconciliation-schema.ts"));
  let missingTable = "", sessionTimezone = "+00:00";
  return {
    ...fixture,
    get state() { return fixture.state; },
    missing(table: string) { missingTable = table; fixture.missing(table); },
    time(type: string, zone: string) { sessionTimezone = zone; fixture.time(type, zone); },
    async factory() {
      const db = await fixture.factory();
      const originalExecute = db.execute.bind(db);
      db.execute = async (sql, values = []) => {
        const deployed = tables.filter(table => table.name !== missingTable);
        let metadata: any[] | undefined;
        if (sql === "SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()") {
          metadata = deployed.flatMap(table => table.columns.map(column => ({
            TABLE_NAME: table.name, COLUMN_NAME: column.name, COLUMN_TYPE: column.type,
            IS_NULLABLE: column.nullable ? "YES" : "NO", COLUMN_DEFAULT: column.defaultValue,
            EXTRA: [column.auto ? "auto_increment" : "", column.update ? `on update ${column.update}` : ""].filter(Boolean).join(" "),
            COLLATION_NAME: column.collation,
          })));
        } else if (sql === "SELECT TABLE_NAME,INDEX_NAME,COLUMN_NAME,SEQ_IN_INDEX,NON_UNIQUE,SUB_PART,INDEX_TYPE,IS_VISIBLE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()") {
          metadata = deployed.flatMap(table => table.indexes.flatMap(index => index.columns.map((column, position) => ({
            TABLE_NAME: table.name, INDEX_NAME: index.name, COLUMN_NAME: column, SEQ_IN_INDEX: position + 1,
            NON_UNIQUE: index.unique ? 0 : 1, SUB_PART: null, INDEX_TYPE: "BTREE", IS_VISIBLE: "YES",
          }))));
        } else if (sql === "SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'") {
          metadata = deployed.map(table => ({ TABLE_NAME: table.name, ENGINE: table.engine }));
        } else if (sql === "SELECT CURRENT_USER() AS identity,@@session.time_zone AS session_timezone,@@global.time_zone AS global_timezone,@@system_time_zone AS system_timezone") {
          metadata = [{ identity: "FICTION-C-readonly@localhost", session_timezone: sessionTimezone, global_timezone: "+00:00", system_timezone: "UTC" }];
        }
        if (metadata !== undefined) { fixture.trace.push(sql); return [metadata, []]; }
        return originalExecute(sql, values);
      };
      return db;
    },
  };
}
const A = { id: 99, role: "super_admin" }, M = { id: 10, role: "parent" };
const U1 = "11111111-1111-4111-8111-111111111111", U2 = "22222222-2222-4222-8222-222222222222", U3 = "33333333-3333-4333-8333-333333333333", U4 = "44444444-4444-4444-8444-444444444444";
const seller = { kind: "seller" as const, supplierId: "1", legalName: "虚构历史主体", occurredAt: LEGACY_TEST_PAID, internalReference: "FICTION-C-LEGAL-1", note: "虚构历史合同，仅用于隔离测试" };
const payment = { kind: "payment" as const, assetCode: "CNY", amount: "5.000000000000000001", paidAt: LEGACY_TEST_PAID, sourceKind: "af_manual_balances" as const, sourceEntryId: LEGACY_TEST_ENTRY, internalReference: "FICTION-C-PAY-1", note: "虚构资金来源，仅隔离测试" };
const external = { kind: "payment" as const, assetCode: "CNY", amount: "5", paidAt: LEGACY_TEST_PAID, sourceKind: "external_document" as const, internalReference: "FICTION-C-EXT", note: "人工资料不代表付款事实" };
const context = (user: any = A, extras: any = {}) => ({ user, realUser: user, isGuest:false, isViewingAs:false, req:{headers:{}}, res:{}, ...extras }) as any;
const command = (d: any, evidence: any = seller, requestId = U1) => ({ orderId:d.orderId, expectedVersion:d.version, sourceHash:d.sourceHash, requestId, evidence });
const review = (d: any, requestId=U2, decision: "approved"|"rejected"="approved") => ({ orderId:d.orderId, evidenceId:d.evidence[d.evidence.length-1].id, expectedVersion:d.version, sourceHash:d.sourceHash, requestId, decision, note:"虚构审核理由" });
async function opened(f: ReturnType<typeof legacyFixture>) { const db = await f.factory(); await db.beginTransaction(); return db; }
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(LEGACY_TEST_NOW); });
afterEach(() => { vi.useRealTimers(); });
describe("C 全历史清单与真实权限", () => {
  it("router lists static, cancelled, delivered orders with no ledger; query performs no DDL", async () => {
    const f=legacyFixture(); const caller=createMibanLegacyReconciliationRouter(f.factory).createCaller(context());
    const page=await caller.adminList({limit:2}); expect(page.items.map(x=>x.orderId)).toEqual(["100","101"]); expect(page.nextCursor).toBe("101"); expect(page.items[0].status).toBe("cancelled"); expect(page.items[1].status).toBe("delivered"); expect(page.items[0].originalSeller).toBeNull(); expect(page.items[0].paymentSnapshots[0].verified).toBe(true); expect(page.items[0].createdAt).toBe(LEGACY_TEST_PAID);
    const next=await caller.adminList({afterId:page.nextCursor!,limit:2}); expect(next.items.map(x=>x.orderId)).toEqual(["102"]); expect(next.items[0].paymentSnapshots).toEqual([]); expect(next.items[0].reasons.join()).toContain("缺少原币"); expect(next.nextCursor).toBeNull(); expect(f.state.ledgers).toEqual([]); expect(f.trace.some(s=>s.startsWith("CREATE"))).toBe(false); expect(f.trace.join()).toContain("UNIX_TIMESTAMP(createdAt)*1000 AS order_created_at_ms");
  });
  it("exact order and supplier filters do not infer ownership", async () => {
    const f=legacyFixture(), service=createMibanLegacyReconciliationService(f.factory);
    expect((await service.adminList(A,{supplierId:"1"})).items.map(i=>i.orderId)).toEqual(["100"]);
    expect((await service.adminList(A,{supplierId:"2"})).items).toEqual([]);
    expect((await service.adminList(A,{orderNo:"FICTION-101"})).items.map(i=>i.orderId)).toEqual(["101"]);
    expect((await service.adminList(A,{issue:"payment_missing"})).items.map(i=>i.orderId)).toEqual(["102"]);
  });
  it.each([null, M, {id:0,role:"super_admin"}])("rejects unauthenticated/nonadmin/zero actor %j", async user => {
    const f=legacyFixture(); const caller=createMibanLegacyReconciliationRouter(f.factory).createCaller(context(user));
    await expect(caller.adminList({})).rejects.toThrow(); expect(f.trace.some(s=>s.startsWith("CREATE") || s.includes("FROM miban_orders"))).toBe(false);
  });
  it.each([{isGuest:true},{isViewingAs:true},{realUser:{id:10,role:"parent"}}])("rejects guest/viewAs before private source or DDL %j", async extras => {
    const f=legacyFixture(); await expect(createMibanLegacyReconciliationRouter(f.factory).createCaller(context(A,extras)).adminDetail({orderId:"100"})).rejects.toThrow(); expect(f.trace).toEqual([]);
  });
  it("ignores stale ctx role and rejects revoked admin before mutation preflight DDL", async () => {
    const f=legacyFixture(); f.state.users[0].role="parent";
    await expect(createMibanLegacyReconciliationService(f.factory).adminRegisterEvidence(A,{orderId:"100",expectedVersion:0,sourceHash:"a".repeat(64),requestId:U1,evidence:seller})).rejects.toMatchObject({code:"FORBIDDEN"}); expect(f.trace.some(s=>s.startsWith("CREATE"))).toBe(false);
  });
  it("rechecks admin after preflight and never writes business sidecars on revoke", async () => {
    const f=legacyFixture(); f.revokeAfterPreflight();
    await expect(createMibanLegacyReconciliationService(f.factory).adminRegisterEvidence(A,{orderId:"100",expectedVersion:0,sourceHash:"a".repeat(64),requestId:U1,evidence:seller})).rejects.toMatchObject({code:"FORBIDDEN"}); expect(f.state.evidence).toEqual([]); expect(f.trace.some(s=>s.includes("FROM miban_orders WHERE"))).toBe(false);
  });
  it("lock order is current actor then order then sidecar, never stale role shortcut", async () => {
    const f=legacyFixture(); await createMibanLegacyReconciliationService(f.factory).adminDetail(A,{orderId:"100"});
    expect(f.trace.findIndex(s=>s.includes("FROM users"))).toBeLessThan(f.trace.findIndex(s=>s.includes("FROM miban_orders WHERE")));
    expect(f.trace.findIndex(s=>s.includes("FROM miban_orders WHERE"))).toBeLessThan(f.trace.findIndex(s=>s.includes("FROM miban_legacy_reconciliation_cases")));
  });
  it("default source fails closed instead of fake empty", async () => { await expect(createMibanLegacyReconciliationService().adminList(A,{})).rejects.toMatchObject({code:"PRECONDITION_FAILED"}); });
});
describe("C strict evidence schemas and exact money", () => {
  it("one atto and huge ID/amount retain precision", () => { expect(legacyMoneySchema.parse("0.000000000000000001")).toBe("0.000000000000000001"); expect(legacyUnits("999999999999999999.000000000000000001")).toBe(BigInt("999999999999999999000000000000000001")); expect(legacyRegisterSchema.parse({orderId:"18446744073709551615",expectedVersion:0,sourceHash:"a".repeat(64),requestId:U1,evidence:payment}).evidence).toMatchObject({sourceEntryId:LEGACY_TEST_ENTRY}); });
  it.each(["0","-1","1e-8","1.0000000000000000001","00.1","1.","1000000000000000000"])('rejects invalid amount %s', amount => { expect(legacyMoneySchema.safeParse(amount).success).toBe(false); });
  it.each([{reviewer:"99"},{userId:"50"},{status:"approved"},{sellerSnapshot:{}},{priceCny:"2"}])("strict command rejects injected field %j", extras=>{ expect(legacyRegisterSchema.safeParse({orderId:"100",expectedVersion:0,sourceHash:"a".repeat(64),requestId:U1,evidence:seller,...extras}).success).toBe(false); });
  it.each(["https://example.invalid/file","file:/secret","data:text","a\nsecret","<html>"])('rejects URL/control/HTML internal reference %s', internalReference=>{ expect(legacyRegisterSchema.safeParse({orderId:"100",expectedVersion:0,sourceHash:"a".repeat(64),requestId:U1,evidence:{...seller,internalReference}}).success).toBe(false); });
  it("rejects no timezone text epoch, unknown/duplicate fields and external forged entry",()=>{ const c={orderId:"100",expectedVersion:0,sourceHash:"a".repeat(64),requestId:U1}; expect(legacyRegisterSchema.safeParse({...c,evidence:{...payment,paidAt:"2026-11-28 10:00:00"}}).success).toBe(false); expect(legacyRegisterSchema.safeParse({...c,evidence:{...payment,assetCode:"UNKNOWN"}}).success).toBe(false); expect(legacyRegisterSchema.safeParse({...c,evidence:{...external,sourceEntryId:"1"}}).success).toBe(false); expect(legacyReviewSchema.safeParse({...c,evidenceId:U2,decision:"approved",note:"valid",reviewer:99}).success).toBe(false); });
  it("source hash canonicalizes JSON keys but retains arrays and exact decimal strings",()=>{ expect(mibanLegacySourceHash({a:1,b:{c:2,d:3}})).toBe(mibanLegacySourceHash({b:{d:3,c:2},a:1})); expect(mibanLegacySourceHash([1,2])).not.toBe(mibanLegacySourceHash([2,1])); expect(mibanLegacySourceHash("1.000000000000000001")).not.toBe(mibanLegacySourceHash("1")); });
});
describe("C actual source only and shared allocation", () => {
  it("two legitimate orders share the same actual debit and approve exact allocations",async()=>{
    const f=legacyFixture(), service=createMibanLegacyReconciliationService(f.factory); const originals=JSON.stringify({orders:f.state.orders,payments:f.state.payments,sources:f.state.sources,scopes:f.state.scopes,sellers:f.state.sellers,ledgers:f.state.ledgers});
    const d0=await service.adminDetail(A,{orderId:"100"}); const d1=await service.adminRegisterEvidence(A,command(d0,payment)); const approved=await service.adminReviewEvidence(A,review(d1)); expect(approved.evidence[0].verifiedInternalSource).toBe(true); expect(approved.financialUseAllowed).toBe(false);
    const d2=await service.adminDetail(A,{orderId:"101"}); const d3=await service.adminRegisterEvidence(A,command(d2,{...payment,amount:"4.999999999999999999"},U3)); await service.adminReviewEvidence(A,review(d3,U4));
    expect(f.state.claims).toHaveLength(2); expect(f.state.claims.reduce((s,c)=>s+legacyUnits(c.amount),BigInt(0))).toBe(legacyUnits("10")); expect(f.state.claims.every(c=>c.source_entry_id===LEGACY_TEST_ENTRY)).toBe(true);
    expect(JSON.stringify({orders:f.state.orders,payments:f.state.payments,sources:f.state.sources,scopes:f.state.scopes,sellers:f.state.sellers,ledgers:f.state.ledgers})).toBe(originals); expect(f.trace.filter(s=>/^(INSERT|UPDATE|DELETE)/.test(s)).every(s=>s.includes("miban_legacy_reconciliation_"))).toBe(true);
  });
  it.each(["missing","owner","asset","positive","refund","anchor","time","allocation","groupOwner","sum","direction","precision"])('rejects bad internal source %s',async failure=>{
    const f=legacyFixture(); const db=await opened(f); const order=f.state.orders[0]; let body:any={...payment};
    if(failure==="missing") f.state.sources.length=0;
    if(failure==="owner") f.state.sources[0].user_id="51";
    if(failure==="asset") f.state.sources[0].note="[扣款] 米伴订单原币扣款 #100";
    if(failure==="positive") f.state.sources[0].amount="10";
    if(failure==="refund") f.state.sources[0].note="[CNY]米伴订单原币退款 #100";
    if(failure==="anchor") f.state.sources[0].note="[CNY]米伴订单原币扣款 #102";
    if(failure==="time") body.paidAt--;
    if(failure==="allocation") body.amount="5";
    if(failure==="groupOwner") f.state.orders[1].userId="51";
    if(failure==="sum") f.state.payments[1].amount="5";
    if(failure==="direction") f.state.sources[0].note="[CNY]ordinary unrelated negative record #100";
    if(failure==="precision") f.state.sources[0].amount="-1.0000000000000000001";
    await expect(verifyMibanLegacyPaymentSourceInTransaction(db,order,body,true)).rejects.toThrow(); await db.rollback(); db.release?.(); expect(f.state.claims).toHaveLength(0);
  });
  it("crypto requires real owner, asset, miban_payment event and exact request anchor",async()=>{
    const f=legacyFixture(); f.state.payments=[]; f.state.orders[0].subscriptionGroupId=null; f.state.crypto=[{id:LEGACY_TEST_ENTRY,user_id:"50",asset_code:"BTC",amount:"-0.000000000000000001",event_type:"miban_payment",request_id:"miban_payment_100_BTC",note:"FICTION",source_created_at_ms:LEGACY_TEST_PAID}];
    const db=await opened(f); const body={...payment,sourceKind:"ai_wallet_asset_entries" as const,assetCode:"BTC",amount:"0.000000000000000001"};
    expect((await verifyMibanLegacyPaymentSourceInTransaction(db,f.state.orders[0],body,true))?.allocation).toBe(body.amount);
    for(const changes of [{asset_code:"ETH"},{event_type:"miban_refund"},{request_id:"miban_payment_101_BTC"},{user_id:"51"}]) { const original={...f.state.crypto[0]}; Object.assign(f.state.crypto[0],changes); await expect(verifyMibanLegacyPaymentSourceInTransaction(db,f.state.orders[0],body,true)).rejects.toThrow(); f.state.crypto[0]=original; }
    await db.rollback();
  });
  it("unknown DATETIME session fails closed; explicit UTC and TIMESTAMP accepted",async()=>{ const f=legacyFixture(); f.time("datetime","SYSTEM"); const db=await opened(f); await expect(verifyMibanLegacyPaymentSourceInTransaction(db,f.state.orders[0],payment)).rejects.toThrow("instant"); f.time("datetime","+00:00"); expect(await verifyMibanLegacyPaymentSourceInTransaction(db,f.state.orders[0],payment)).not.toBeNull(); await db.rollback(); });
  it("external document approval never creates actual internal payment claim",async()=>{ const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"102"}); const saved=await service.adminRegisterEvidence(A,command(d,external)); const approved=await service.adminReviewEvidence(A,review(saved)); expect(approved.evidence[0].status).toBe("approved"); expect(approved.evidence[0].verifiedInternalSource).toBe(false); expect(approved.financialUseAllowed).toBe(false); expect(approved.reasons.join()).toContain("缺少原币"); expect(f.state.claims).toHaveLength(0); });
  it("cannot transfer existing scope through seller evidence or overwrite original seller",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); await expect(service.adminRegisterEvidence(A,command(d,{...seller,supplierId:"2"}))).rejects.toThrow("其他商家"); expect(f.state.scopes[0].supplier_id).toBe("1"); expect(f.state.evidence).toHaveLength(0);});
  it("future evidence rejected even with schema-valid epoch",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); await expect(service.adminRegisterEvidence(A,command(d,{...seller,occurredAt:LEGACY_TEST_NOW+1}))).rejects.toThrow("未来");});
});
describe("C CAS, UUID, staleness, conservation and uncertainty",()=>{
  it("same UUID same body gives immutable same response and one audit; altered body conflicts",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); const body=command(d); const saved=await service.adminRegisterEvidence(A,body); expect(await service.adminRegisterEvidence(A,body)).toEqual(saved); expect(f.state.audits).toHaveLength(1); await expect(service.adminRegisterEvidence(A,{...body,evidence:{...seller,note:"changed"}})).rejects.toMatchObject({code:"CONFLICT"}); expect(f.state.evidence).toHaveLength(1); f.state.users[0].role="parent"; await expect(service.adminRegisterEvidence(A,body)).rejects.toMatchObject({code:"FORBIDDEN"});});
  it("distinct UUIDs compete on version: one winner and one conflict",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); const result=await Promise.allSettled([service.adminRegisterEvidence(A,command(d,seller,U1)),service.adminRegisterEvidence(A,command(d,seller,U2))]); expect(result.filter(x=>x.status==="fulfilled")).toHaveLength(1); expect(result.filter(x=>x.status==="rejected")).toHaveLength(1); expect(f.state.cases[0].version).toBe(1); expect(f.state.audits).toHaveLength(1);});
  it("sourceHash CAS rejects old source; existing evidence becomes stale and cannot approve",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); f.state.orders[0].status="delivered"; await expect(service.adminRegisterEvidence(A,command(d))).rejects.toMatchObject({code:"CONFLICT"}); const fresh=await service.adminDetail(A,{orderId:"100"}); const saved=await service.adminRegisterEvidence(A,command(fresh,payment)); f.state.sources[0].note="[CNY]changed note"; const stale=await service.adminDetail(A,{orderId:"100"}); expect(stale.evidence[0].stale).toBe(true); expect(stale.evidence[0].status).toBe("pending"); await expect(service.adminReviewEvidence(A,review(stale))).rejects.toMatchObject({code:"CONFLICT"}); expect(f.state.claims).toHaveLength(0); expect(f.state.audits).toHaveLength(1);});
  it("duplicate approved allocation cannot be reused in another evidence",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); const saved=await service.adminRegisterEvidence(A,command(d,payment)); const approved=await service.adminReviewEvidence(A,review(saved)); const again=await service.adminRegisterEvidence(A,command(approved,payment,U3)); await expect(service.adminReviewEvidence(A,review(again,U4))).rejects.toMatchObject({code:"CONFLICT"}); expect(f.state.claims).toHaveLength(1);});
  it("concurrent shared-entry approval preserves both legitimate allocations",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const a=await service.adminRegisterEvidence(A,command(await service.adminDetail(A,{orderId:"100"}),payment,U1)); const b=await service.adminRegisterEvidence(A,command(await service.adminDetail(A,{orderId:"101"}),{...payment,amount:"4.999999999999999999"},U2)); await Promise.all([service.adminReviewEvidence(A,review(a,U3)),service.adminReviewEvidence(A,review(b,U4))]); expect(f.state.claims).toHaveLength(2); expect(f.state.claims.reduce((v,c)=>v+legacyUnits(c.amount),BigInt(0))).toBe(legacyUnits("10"));});
  it("pre-existing claims beyond source capacity block new approval",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); const saved=await service.adminRegisterEvidence(A,command(d,payment)); f.state.claims.push({source_kind:"af_manual_balances",source_entry_id:LEGACY_TEST_ENTRY,asset_code:"CNY",order_id:"101",evidence_id:U4,amount:"9"}); await expect(service.adminReviewEvidence(A,review(saved))).rejects.toThrow("累计原币"); expect(f.state.claims).toHaveLength(1);});
  it.each(["miban_order_sellers","miban_supplier_order_scope","miban_order_wallet_payments","miban_settlement_ledgers","miban_legacy_reconciliation_cases","miban_legacy_reconciliation_evidence","miban_legacy_reconciliation_audits","miban_legacy_reconciliation_claims","af_manual_balances"])("missing %s is fail closed, no [] success",async table=>{const f=legacyFixture(); f.missing(table); await expect(createMibanLegacyReconciliationService(f.factory).adminDetail(A,{orderId:"100"})).rejects.toMatchObject({code:"PRECONDITION_FAILED"}); expect(f.trace.some(s=>s.startsWith("CREATE"))).toBe(false);});
  it("real SQL error is propagated, not fake zero or empty",async()=>{const f=legacyFixture(); f.fail("FROM af_manual_balances"); await expect(createMibanLegacyReconciliationService(f.factory).adminList(A,{})).rejects.toThrow("FICTION SQL failure");});
  it.each(["INSERT INTO miban_legacy_reconciliation_evidence","INSERT INTO miban_legacy_reconciliation_cases","INSERT INTO miban_legacy_reconciliation_audits"])('late SQL %s rolls back entire registration',async fail=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); f.fail(fail); await expect(service.adminRegisterEvidence(A,command(d))).rejects.toThrow("FICTION SQL failure"); expect(f.state.evidence).toHaveLength(0); expect(f.state.cases).toHaveLength(0); expect(f.state.audits).toHaveLength(0); expect(f.trace[f.trace.length-1]).toBe("RELEASE");});
  it("late audit failure rolls back claim and evidence approval",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminRegisterEvidence(A,command(await service.adminDetail(A,{orderId:"100"}),payment)); f.fail("INSERT INTO miban_legacy_reconciliation_audits"); await expect(service.adminReviewEvidence(A,review(d))).rejects.toThrow(); expect(f.state.claims).toHaveLength(0); expect(JSON.parse(f.state.evidence[0].evidence_json).status).toBe("pending"); expect(f.state.cases[0].version).toBe(1);});
  it("commit uncertainty never returns success",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); f.commitFail(); await expect(service.adminRegisterEvidence(A,command(d))).rejects.toMatchObject({code:"PRECONDITION_FAILED"}); expect(f.trace).toContain("ROLLBACK"); expect(f.trace[f.trace.length-1]).toBe("RELEASE");});
  it("rollback uncertainty never marked failed/success or automatically re-executed",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); const d=await service.adminDetail(A,{orderId:"100"}); f.fail("INSERT INTO miban_legacy_reconciliation_audits"); f.rollbackFail(); await expect(service.adminRegisterEvidence(A,command(d))).rejects.toMatchObject({code:"PRECONDITION_FAILED"}); expect(f.trace.filter(s=>s.startsWith("INSERT INTO miban_legacy_reconciliation_evidence"))).toHaveLength(1); expect(f.trace[f.trace.length-1]).toBe("RELEASE");});
  it("delete protection covers sidecar evidence without original ledger; untouched remains deletable",async()=>{const f=legacyFixture(),service=createMibanLegacyReconciliationService(f.factory); let db=await opened(f); await expect(assertMibanLegacyEvidenceDeletableInTransaction(db,"102")).resolves.toBeUndefined(); await db.rollback(); const d=await service.adminRegisterEvidence(A,command(await service.adminDetail(A,{orderId:"100"}))); expect(f.state.ledgers).toHaveLength(0); db=await opened(f); await expect(assertMibanLegacyEvidenceDeletableInTransaction(db,"100")).rejects.toThrow("禁止硬删除"); await db.rollback(); expect(d.evidence).toHaveLength(1);});
  it("schema migration only creates C sidecars, no original mutations",()=>{const sql=readFileSync("drizzle/migrations/20261128_miban_legacy_reconciliation.sql","utf8"); expect(sql.match(/CREATE TABLE/g)).toHaveLength(4); expect(sql).not.toMatch(/\b(?:UPDATE|INSERT INTO|DELETE FROM|ALTER TABLE|DROP TABLE)\b/i);});
});

describe("C supplementary fail-closed regression", () => {
  it("empty order store still probes missing sidecar and never returns fake []", async () => {
    const f=legacyFixture(); f.state.orders=[]; f.missing("miban_legacy_reconciliation_audits");
    await expect(createMibanLegacyReconciliationService(f.factory).adminList(A,{})).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
    expect(f.trace.some(s=>s.startsWith("CREATE"))).toBe(false);
  });
  it("duplicate existing allocation rejects rather than double-counting", async () => {
    const f=legacyFixture(); f.state.payments.push({...f.state.payments[0]}); const db=await opened(f);
    await expect(verifyMibanLegacyPaymentSourceInTransaction(db,f.state.orders[0],payment,true)).rejects.toThrow("分摊"); await db.rollback();
  });
  it("no original allocation cannot guess a shared group payment", async () => {
    const f=legacyFixture(); f.state.payments=[]; const db=await opened(f);
    await expect(verifyMibanLegacyPaymentSourceInTransaction(db,f.state.orders[1],{...payment,amount:"10"},true)).rejects.toThrow("不猜订单组"); await db.rollback();
  });
  it("rejection keeps append-only audit and claims no actual payment", async () => {
    const f=legacyFixture(),s=createMibanLegacyReconciliationService(f.factory);
    const d=await s.adminRegisterEvidence(A,command(await s.adminDetail(A,{orderId:"100"}),payment));
    const rejected=await s.adminReviewEvidence(A,review(d,U2,"rejected"));
    expect(rejected.evidence[0].status).toBe("rejected"); expect(rejected.evidence[0].verifiedInternalSource).toBe(false); expect(f.state.claims).toHaveLength(0);
    expect(f.state.audits).toHaveLength(2); expect(JSON.parse(f.state.audits[0].after_json).evidence[0].status).toBe("pending");
    expect(JSON.parse(f.state.audits[1].after_json).evidence[0].status).toBe("rejected");
  });
  it("missing time and future actual source remain blocked", async () => {
    const f=legacyFixture(); const db=await opened(f); f.state.sources[0].source_created_at_ms=null;
    await expect(verifyMibanLegacyPaymentSourceInTransaction(db,f.state.orders[0],payment,true)).rejects.toThrow("付款时间");
    f.state.sources[0].source_created_at_ms=LEGACY_TEST_NOW+1;
    await expect(verifyMibanLegacyPaymentSourceInTransaction(db,f.state.orders[0],{...payment,paidAt:LEGACY_TEST_NOW+1},true)).rejects.toThrow("付款时间"); await db.rollback();
  });
  it("source amount after registration changes proof without silently approving", async () => {
    const f=legacyFixture(),s=createMibanLegacyReconciliationService(f.factory);
    const d=await s.adminRegisterEvidence(A,command(await s.adminDetail(A,{orderId:"100"}),payment));
    f.state.sources[0].amount="-11"; const changed=await s.adminDetail(A,{orderId:"100"});
    expect(changed.evidence[0].stale).toBe(true); expect(changed.evidence[0].sourceError).toContain("不守恒");
    expect(changed.sourceHash).not.toBe(d.sourceHash);
    await expect(s.adminReviewEvidence(A,review(changed))).rejects.toMatchObject({code:"CONFLICT"}); expect(f.state.claims).toHaveLength(0);
  });
  it("business commit failure after all sidecar writes is uncertain, rollback observed, never success", async () => {
    const f=legacyFixture(),s=createMibanLegacyReconciliationService(f.factory); const d=await s.adminDetail(A,{orderId:"100"});
    f.commitFail(1); // authorized preflight commit succeeds; business commit fails.
    await expect(s.adminRegisterEvidence(A,command(d,payment))).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
    expect(f.trace.some(x=>x.startsWith("INSERT INTO miban_legacy_reconciliation_audits"))).toBe(true);
    expect(f.state.evidence).toHaveLength(0); expect(f.state.cases).toHaveLength(0); expect(f.state.audits).toHaveLength(0);
    expect(f.trace.slice(-3)).toEqual(["COMMIT","ROLLBACK","RELEASE"]);
  });
});
