import { describe,it,expect,vi } from "vitest";
vi.mock("./_core/env",()=>({ENV:{cookieSecret:"F-real-source-fiction-only"}}));
vi.mock("./db",()=>({getDbTransactionConnection:()=>{throw new Error("NETWORK_FAIL_CLOSED");},getActiveZidingLoginBlock:async()=>null,setCurrentIsGuest:()=>{}}));
import { captureMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";
import { snapshotMibanSettlementInTransaction } from "./miban-settlement";
import { createMibanSupplierAnalyticsRouter, type AnalyticsConnection } from "./miban-supplier-analytics";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
const NOW=Date.parse("2026-11-28T09:00:00Z"),EXEC="00000000-0000-4000-8000-000000000001";
function sourcesFixture(productKey="fiction",skuId="9007199254740993"){
  const order={id:"100",orderNo:"F100",userId:50,status:"pending",totalPrice:"9",createdAt:"2026-11-28T00:00:00Z",confirmedAt:null,order_created_at_ms:Date.parse("2026-11-28T00:00:00Z"),confirmed_at_ms:null,scheduledShipDate:null,ingredients:JSON.stringify([{kind:"limited_product",productKey,skuId,quantity:3,lineTotalCny:"9",commissionEligible:false,benefitSnapshot:{storefront:"miban-limited",originalCny:9,paidCny:9,savedCny:0,ruleId:null}}])};
  const seller={order_id:"100",supplier_id:1,seller_json:JSON.stringify({supplierId:1,legalName:"虚构法定商家",entityType:"company",profileVersion:1,source:"order_snapshot",status:"verified"})},scope={order_id:"100",supplier_id:1,source:"new_order"};
  const payment={id:"1",order_id:"100",user_id:50,asset_code:"ETH",amount:"0.000000000000000010",price_cny:"900000000000000000",price_usdt:"1",cny_value:"9",quoted_at:"2026-11-27T23:59:00Z",created_at:"2026-11-28T00:00:00Z",payment_entry_id:"9007199254741993",refunded:0,refund_entry_id:null,refunded_at:null};
  const rule={supplier_id:1,version:1,saved_at:Date.parse("2026-11-27T22:00:00Z"),order_cutoff:99,rule_json:JSON.stringify({feeRate:"0",feeBase:"net_native_received",discountBearer:"supplier",discountTreatment:"included_in_sale_price_no_extra_payable",settlementTrigger:"payment_saved",delayDays:0,contractReference:"fiction-contract",note:"仅虚构fixture无真实资金"})};
  const state={snapshots:[] as any[],ledgers:[] as any[],executions:[] as any[],itemCases:[] as any[],entries:[{id:payment.payment_entry_id,user_id:50,asset_code:"ETH",amount:"-0.000000000000000010",event_type:"miban_payment",request_id:"miban_payment_100_ETH",created_at:"2026-11-28T00:00:00Z"}] as any[],missing:"",fail:""};
  const trace:string[]=[];let connections=0;
  const rows=(r:any)=>[JSON.parse(JSON.stringify(r)),[]];
  const factory=async():Promise<AnalyticsConnection>=>{const tx=++connections;return {
    async beginTransaction(){trace.push(tx+":BEGIN");},async commit(){trace.push(tx+":COMMIT");},async rollback(){trace.push(tx+":ROLLBACK");},release(){trace.push(tx+":RELEASE");},
    async execute(sql,p=[]){trace.push(tx+":"+sql);if(state.missing&&sql.includes(state.missing))throw Object.assign(new Error("missing"),{code:"ER_NO_SUCH_TABLE"});if(state.fail&&sql.includes(state.fail))throw new Error("source SQL outage");
      if(sql.includes("FROM users"))return rows([{id:p[0],role:"parent"}]);
      if(sql.includes("FROM miban_suppliers"))return rows([{id:1,active:1}]);
      if(sql.includes("FROM miban_supplier_members"))return rows(p[1]===10?[{active:1}]:[]);
      if(sql.includes("JOIN miban_orders"))return rows([{order_id:"100"}]);
      if(sql.includes("FROM miban_orders"))return rows([order]);
      if(sql.includes("FROM miban_order_sellers"))return rows([seller]);
      if(sql.includes("FROM miban_supplier_order_scope"))return rows([scope]);
      if(sql.includes("FROM miban_order_wallet_payments"))return rows([payment]);
      if(sql.includes("FROM ai_wallet_asset_entries"))return rows(state.entries.filter(e=>e.id===p[0]));
      if(sql.includes("FROM miban_order_financial_evidence"))return rows(state.snapshots);
      if(sql.includes("FROM miban_aftersale_item_refund_executions"))return rows(state.executions);
      if(sql.includes("FROM miban_aftersale_item_cases"))return rows(state.itemCases);
      if(sql.includes("FROM miban_aftersale_cases")||sql.includes("FROM miban_aftersale_requests")||sql.includes("FROM miban_operation_refund_failures")||sql.includes("FROM miban_benefit_usages")||sql.includes("FROM miban_settlement_events"))return rows([]);
      if(sql.includes("FROM miban_settlement_rules"))return rows([rule]);
      if(sql.includes("FROM miban_settlement_ledgers"))return rows(state.ledgers);
      if(sql.startsWith("INSERT INTO miban_order_financial_evidence")){state.snapshots.push({order_id:p[0],source_hash:p[1],snapshot_json:p[2]});return rows({affectedRows:1});}
      if(sql.startsWith("INSERT INTO miban_settlement_ledgers")){state.ledgers.push({id:"1",order_id:p[0],supplier_id:p[1],version:1,snapshot_json:p[2],state_json:p[3],created_at:p[4],updated_at:p[5],external_payment_json:null,review_flag_json:null});return rows({insertId:"1",affectedRows:1});}
      if(sql.startsWith("UPDATE miban_settlement_ledgers")){state.ledgers[0].state_json=p[0];return rows({affectedRows:1});}
      if(sql.startsWith("INSERT INTO miban_settlement_events"))return rows({affectedRows:1});
      throw new Error("Unsupported F source fixture SQL "+sql);
    }
  };};
  async function setup(){const db=await factory();await db.beginTransaction();try{await captureMibanOrderFinancialEvidenceInTransaction(db,"100",50);await snapshotMibanSettlementInTransaction(db,100,50);await db.commit();}finally{db.release?.();}trace.length=0;}
  function refund(){const lineKey=`0000:${productKey}:${skuId}`;state.executions.push({execution_id:EXEC,case_id:"9007199254742993",order_id:"100",user_id:50,asset_code:"ETH",amount:"0.000000000000000004",payment_entry_id:payment.payment_entry_id,refund_entry_id:"9007199254743993",items_json:JSON.stringify([{lineKey,quantity:1,start:0}]),created_at_ms:NOW-1000});state.entries.push({id:"9007199254743993",user_id:50,asset_code:"ETH",amount:"0.000000000000000004",event_type:"miban_refund",request_id:`miban_item_refund_${EXEC}_ETH`,created_at:"2026-11-28T08:59:59Z"});state.itemCases.push({id:"9007199254742993",order_id:"100",user_id:50,supplier_id:1,kind:"partial_refund",version:3,status:"refunded",active_order_id:null,data_json:JSON.stringify({kind:"partial_refund",items:[{lineKey,quantity:1}],executionId:EXEC})});}
  const caller=createMibanSupplierAnalyticsRouter({connection:factory,now:()=>NOW}).createCaller({user:{id:10,role:"parent"},realUser:{id:10},isViewingAs:false} as any);
  return {order,payment,state,trace,setup,refund,caller,get connections(){return connections;}};
}
describe("F actual default A+B sources only fiction SQL",()=>{
  it("real A frozen proof and real B projection share one transaction and do no read writes",async()=>{const f=sourcesFixture();await f.setup();const d=await f.caller.summary({supplierId:"1",startDate:"2026-11-28",endDate:"2026-11-29"});expect(d.verifiedOrders).toBe(1);expect(d.nativeAssets).toEqual([{assetCode:"ETH",gross:"0.00000000000000001",refunded:"0",net:"0.00000000000000001"}]);expect(d.settlement.find(b=>b.category==="due")?.assets).toEqual([{assetCode:"ETH",amount:"0.00000000000000001"}]);expect(d.referenceCny.amount).toBe("9");expect(f.connections).toBe(2);expect(new Set(f.trace.map(s=>s.split(":")[0])).size).toBe(1);expect(f.trace.some(s=>/:INSERT|:UPDATE|:CREATE/.test(s))).toBe(false);expect(f.trace.some(s=>s.includes("ai_wallet_asset_entries"))).toBe(true);});
  it("real partial refund entry alters gross/refund/net/payable consistently, leaves other amounts intact",async()=>{const f=sourcesFixture();await f.setup();f.refund();const d=await f.caller.summary({supplierId:"1"});expect(d.nativeAssets[0]).toEqual({assetCode:"ETH",gross:"0.00000000000000001",refunded:"0.000000000000000004",net:"0.000000000000000006"});expect(d.settlement.find(b=>b.category==="due")?.assets[0].amount).toBe("0.000000000000000006");expect(d.shipping.dueOrders).toBe(1);expect(d.shipping.aftersaleHoldOrders).toBe(0);expect(d.sourceDigest).toMatch(/^[a-f0-9]{64}$/);});
  it("real proof driver errors and missing tables reject, not false verified empty",async()=>{const f=sourcesFixture();await f.setup();f.state.fail="ai_wallet_asset_entries";await expect(f.caller.summary({supplierId:"1"})).rejects.toThrow("source SQL outage");expect(f.trace.some(s=>s.endsWith("ROLLBACK"))).toBe(true);f.state.fail="";f.state.missing="miban_order_financial_evidence";await expect(f.caller.summary({supplierId:"1"})).rejects.toThrow("必需表");});
  it("real proof unchanged no-source price drift/reused entry never invents money",async()=>{const f=sourcesFixture();await f.setup();f.payment.price_cny="999";const d=await f.caller.summary({supplierId:"1"});expect(d.unknownOrders).toBe(1);expect(d.nativeAssets).toEqual([]);expect(d.referenceCny.amount).toBeNull();expect(d.settlement.find(b=>b.category==="needs_review")?.unknownOrderCount).toBe(1);});
});

describe("F实际静态字母SKU契约",()=>{
  it("static product SKU survives real capture/proof/projection and exact selection",async()=>{
    const product=mibanLimitedProducts.find(p=>p.key==="herbalife-red-ginseng")!;
    const sku=product.skus.find(s=>s.id==="red-ginseng-10g-30")!;
    expect(product).toBeDefined();expect(sku).toBeDefined();expect(sku.id).toMatch(/[a-z]/);
    const f=sourcesFixture(product.key,sku.id);await f.setup();f.refund();
    const d=await f.caller.summary({supplierId:"1",productKey:product.key,skuId:sku.id});
    expect(d.options).toEqual([{productKey:product.key,skuId:sku.id}]);
    expect(d.matchedQuantity).toBe(3);expect(d.verifiedOrders).toBe(1);
    expect(d.nativeAssets[0].net).toBe("0.000000000000000006");
    expect(d.settlement.find(b=>b.category==="due")?.assets[0].amount).toBe("0.000000000000000006");
    await expect(f.caller.summary({supplierId:"1",productKey:product.key,skuId:sku.id+"-other"})).rejects.toThrow("不在当前授权");
  });
});
