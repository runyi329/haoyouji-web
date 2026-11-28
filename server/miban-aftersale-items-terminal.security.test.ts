import { afterEach, describe, expect, it, vi } from "vitest";
import { initTRPC } from "@trpc/server";
const external = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("REAL_DB_FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: external.forbidden, getDbConnection: external.forbidden, getDb: external.forbidden }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { Phase3HelperFixture, helperUuid, helperNow } from "./miban-platform-phase3-helper-fixture";
import { createMibanAftersaleItemsService, hasOpenMibanAftersaleItemsInTransaction } from "./miban-aftersale-items";
import { applyMibanAftersaleInventoryBridgeInTransaction } from "./miban-platform-phase3-bridge";
import { readMibanItemsOperationSourceInTransaction } from "./miban-platform-phase3-operations-source";
import { readMibanSettlementProjectionInTransaction, snapshotMibanSettlementInTransaction } from "./miban-settlement";
import { createMibanSupplierAnalyticsService } from "./miban-supplier-analytics";
import { mibanAftersaleItemsNextVersion } from "./miban-aftersale-items-terminal";

const active: Phase3HelperFixture[] = [];
afterEach(() => { active.splice(0).forEach(f => f.close()); expect(external.forbidden).not.toHaveBeenCalled(); vi.clearAllMocks(); });
async function fixture(unlimited = false, sqlJsonOrder = false) {
  const f = new Phase3HelperFixture(); active.push(f);
  // Necessary actual A/B/F schema columns only; no invented execution success or
  // hash. All execution/movement/audit/evidence below are written by real services.
  f.sql.exec(`
    DROP TABLE miban_aftersale_item_cases;
    CREATE TABLE miban_aftersale_item_cases(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT,user_id INTEGER,supplier_id TEXT,kind TEXT,status TEXT,version INTEGER DEFAULT 1,escalated INTEGER DEFAULT 0,data_json TEXT,created_at_ms INTEGER,updated_at_ms INTEGER,order_no TEXT,active_order_id TEXT);
    ALTER TABLE miban_orders ADD COLUMN confirmedAt TEXT;
    ALTER TABLE miban_orders ADD COLUMN scheduledShipDate TEXT;
    ALTER TABLE miban_order_wallet_payments ADD COLUMN created_at TEXT;
    ALTER TABLE miban_order_wallet_payments ADD COLUMN refunded_at TEXT;
    CREATE TABLE miban_aftersale_item_events(actor_id INTEGER,request_id TEXT,case_id TEXT,order_id TEXT,action TEXT,input_hash TEXT,before_json TEXT,after_json TEXT,response_json TEXT,created_at_ms INTEGER);
    CREATE TABLE miban_aftersale_cases(id INTEGER,order_id TEXT,user_id INTEGER,supplier_id TEXT,order_no TEXT,status TEXT,refund_status TEXT,wallet_payments_json TEXT);
    CREATE TABLE miban_aftersale_requests(id INTEGER,order_id TEXT,status TEXT);
    CREATE TABLE miban_commissions(id INTEGER,order_id TEXT,status TEXT);
    CREATE TABLE miban_operation_refund_failures(failure_key TEXT,order_id TEXT,failure_code TEXT);
    CREATE TABLE miban_benefit_usages(id TEXT,storefront TEXT,user_id INTEGER,rule_id TEXT,snapshot_json TEXT);
    CREATE TABLE miban_benefit_usage_orders(storefront TEXT,usage_id TEXT,user_id INTEGER,order_id TEXT,total_cents TEXT);
    CREATE TABLE miban_settlement_rules(supplier_id TEXT,version INTEGER,rule_json TEXT,saved_at INTEGER,order_cutoff INTEGER,actor_id INTEGER);
    CREATE TABLE miban_settlement_ledgers(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT,supplier_id TEXT,version INTEGER DEFAULT 1,snapshot_json TEXT,state_json TEXT,external_payment_json TEXT,review_flag_json TEXT,created_at INTEGER,updated_at INTEGER);
    CREATE TABLE miban_settlement_events(event_key TEXT,ledger_id TEXT,supplier_id TEXT,actor_id INTEGER,action TEXT,input_hash TEXT,before_json TEXT,after_json TEXT,response_json TEXT,evidence_reference TEXT,note TEXT,created_at INTEGER);
  `);
  const ingredients = JSON.parse(f.all("SELECT ingredients FROM miban_orders")[0].ingredients);
  ingredients[0].benefitSnapshot = {storefront:"miban-limited",originalCny:9,paidCny:9,savedCny:0,ruleId:null};
  f.run("UPDATE miban_orders SET ingredients=?", [JSON.stringify(ingredients)]);
  f.run("UPDATE miban_order_wallet_payments SET price_cny='900000000000000000',cny_value='9',created_at='2026-11-28T00:00:00Z'");
  f.run("UPDATE miban_order_sellers SET seller_json=?", [JSON.stringify({supplierId:3,legalName:"fiction-only supplier",entityType:"company",profileVersion:1,status:"verified",source:"order_snapshot"})]);
  f.run("INSERT INTO miban_settlement_rules VALUES('3',1,?,?,0,9)", [JSON.stringify({feeRate:"0",feeBase:"net_native_received",discountBearer:"supplier",discountTreatment:"included_in_sale_price_no_extra_payable",settlementTrigger:"payment_saved",delayDays:0,contractReference:"fiction-only",note:"fiction-only"}),helperNow-1000]);
  if (unlimited) f.run("UPDATE miban_limited_sku_state SET stock_qty=-1");
  expect((await f.capture()).verified).toBe(true);
  await f.transaction(() => snapshotMibanSettlementInTransaction(f,10,1));
  const a = createMibanAftersaleItemsService({connection:async()=>f,prepare:async()=>{},sync:async()=>{},inventory:applyMibanAftersaleInventoryBridgeInTransaction});
  let c = await a.submit({id:1},{orderId:"10",orderNo:"MB10",kind:"replacement",items:[{lineKey:f.lineKey,quantity:2}],reason:"fiction-only",requestId:helperUuid(11)});
  const command = (record:any, action:any, n:number, extra:any={}) => ({orderId:"10",caseId:record.id,expectedVersion:record.version,action,requestId:helperUuid(n),...extra});
  c = await a.command({id:2},command(c,"approve",12,{supplierId:3,evidence:"fiction-only approval"}));
  expect(c.version).toBe(2);
  if (sqlJsonOrder) {
    const data=JSON.parse(f.all("SELECT data_json FROM miban_aftersale_item_cases")[0].data_json);
    data.items=data.items.map((i:any)=>({quantity:i.quantity,lineKey:i.lineKey}));
    f.run("UPDATE miban_aftersale_item_cases SET data_json=?",[JSON.stringify(data)]);
  }
  c = await a.command({id:2},command(c,"ship",13,{supplierId:3,evidence:"fiction-only shipment",trackingCompany:"fiction-carrier",trackingNo:"NEWTRACK"}));
  expect(c.version).toBe(3);
  c = await a.command({id:1},command(c,"received",14));
  expect(c.version).toBe(4);
  const b = () => f.transaction(() => readMibanSettlementProjectionInTransaction(f,{actor:{id:2},supplierId:3,orderId:"10",now:helperNow+10000}));
  const analytics = createMibanSupplierAnalyticsService({connection:async()=>f,now:()=>helperNow+10000});
  const check = async (hold:boolean) => {
    const start=f.trace.length;
    expect(await f.transaction(()=>hasOpenMibanAftersaleItemsInTransaction(f,"10"))).toBe(hold);
    expect((await f.transaction(()=>readMibanItemsOperationSourceInTransaction(f,{orderId:10,buyerId:1,supplierId:3}))).openCases).toHaveLength(hold?1:0);
    expect((await b()).classification).toBe(hold?"aftersale_hold":"reconcilable");
    const result=await analytics.summary({id:2},{supplierId:"3"});
    expect(result.settlement.find(s=>s.category==="aftersale_hold")?.orderCount).toBe(hold?1:0);
    expect(result.settlement.find(s=>s.category==="due")?.orderCount).toBe(hold?0:1);
    expect(f.trace.slice(start).every(t=>t.sql.startsWith("SELECT")&&t.inTransaction&&t.executor===f)).toBe(true);
  };
  return {f,a,c,command,check};
}

describe("共同真实终局A→父bridge→D→received→B/F",()=>{
  it.each([false,true])("真实有限/不限量=%s库存链四读者一致关闭且全SELECT",async unlimited=>{const {f,check}=await fixture(unlimited);await check(false);expect(f.all("SELECT trackingNo FROM miban_orders")[0].trackingNo).toBe("OLDTRACK");});
  it("真实A从SQL JSON读取重排items再ship仍与真实bridge/D摘要一致",async()=>{const {check}=await fixture(false,true);await check(false);});
  it.each(["missing-movement","response-false","response-version","response-stock","evidence-hash","input-hash","missing-evidence","wrong-version","missing-audit","audit-actor","audit-note","audit-quantity","audit-stock","audit-version","supplier","original-tracking","wrong-kind","duplicate-items"])("真实持久%s损坏四读者一致hold，不伪造hash",async mode=>{
    const {f,check}=await fixture();
    if(mode==="missing-movement")f.run("DELETE FROM miban_inventory_aftersale_movements");
    if(mode.startsWith("response-")){const row=f.all("SELECT response_json FROM miban_inventory_aftersale_movements")[0],response=JSON.parse(row.response_json);if(mode==="response-false")response.success=false;if(mode==="response-version")response.version="bogus";if(mode==="response-stock")response.stockQty=null;f.run("UPDATE miban_inventory_aftersale_movements SET response_json=?",[JSON.stringify(response)]);}
    if(mode==="evidence-hash")f.run("UPDATE miban_inventory_aftersale_movements SET evidence_hash=?",["b".repeat(64)]);
    if(mode==="input-hash")f.run("UPDATE miban_inventory_aftersale_movements SET input_hash=?",["b".repeat(64)]);
    if(mode==="missing-audit")f.run("DELETE FROM miban_inventory_audits");
    if(mode==="audit-actor")f.run("UPDATE miban_inventory_audits SET operator_id=9");
    if(mode==="audit-note")f.run("UPDATE miban_inventory_audits SET note='fiction-tampered'");
    if(["audit-quantity","audit-stock","audit-version"].includes(mode)){const after=JSON.parse(f.all("SELECT after_json FROM miban_inventory_audits")[0].after_json);if(mode==="audit-quantity")after.quantity=1;if(mode==="audit-stock")after.stockQty=99;if(mode==="audit-version")after.version="99";f.run("UPDATE miban_inventory_audits SET after_json=?",[JSON.stringify(after)]);}
    if(mode==="supplier")f.run("UPDATE miban_inventory_aftersale_movements SET supplier_id='4'");
    if(mode==="original-tracking")f.run("UPDATE miban_orders SET trackingNo='NEWTRACK'");
    if(mode==="wrong-version")f.run("UPDATE miban_aftersale_item_cases SET version=5");
    if(["missing-evidence","wrong-kind","duplicate-items"].includes(mode)){const data=JSON.parse(f.all("SELECT data_json FROM miban_aftersale_item_cases")[0].data_json);if(mode==="missing-evidence")delete data.shipmentEvidence;if(mode==="wrong-kind")data.kind="exchange";if(mode==="duplicate-items")data.items.push({...data.items[0]});f.run("UPDATE miban_aftersale_item_cases SET data_json=?",[JSON.stringify(data)]);}
    await check(true);
  });
  it("实际A禁止received后任何新UUID改变终局，且shipped不能插入escalate",async()=>{
    const {a,c,command,f,check}=await fixture();
    for(const action of ["approve","reject","escalate","ship","received","refund"]){await expect(a.command({id:1},command(c,action,50,{evidence:"fiction-only"}))).rejects.toThrow();}
    expect(f.all("SELECT version FROM miban_aftersale_item_cases")[0].version).toBe(4);
    expect(()=>mibanAftersaleItemsNextVersion("shipped","escalate",3)).toThrow();await check(false);
  });
  it("MySQL JSON重排selection/tracking键仍按真实schema复算而非猜JSON顺序",async()=>{
    const {f,check}=await fixture();const data=JSON.parse(f.all("SELECT data_json FROM miban_aftersale_item_cases")[0].data_json);
    data.items=data.items.map((i:any)=>({quantity:i.quantity,lineKey:i.lineKey}));data.replacementTracking={number:data.replacementTracking.number,company:data.replacementTracking.company};
    f.run("UPDATE miban_aftersale_item_cases SET data_json=?",[JSON.stringify(data)]);await check(false);
  });
});
