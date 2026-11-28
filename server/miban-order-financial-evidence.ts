import { createHash } from "node:crypto";
import { getDbTransactionConnection } from "./db";
import { allocateMibanNativeAsset, canonicalMibanEvidenceAsset, mibanEvidenceId, mibanEvidenceStableKey, mibanEvidenceMoney, mibanEvidenceUnits, mibanFrozenQuantityAmount, type MibanOrderFinancialEvidence, type MibanEvidencePayment, type MibanEvidenceLine, type MibanRefundExecution } from "../shared/miban-order-financial-evidence";
import { paymentUnitsText } from "../shared/miban-wallet-payment";
import { parseMibanFundingEntryAnchor } from "../shared/miban-funding-entry-anchor";
export type MibanEvidenceExecutor = {execute(sql:string,values?:any[]):Promise<any>};
import { MIBAN_ORDER_FINANCIAL_EVIDENCE_DDL } from "./miban-order-financial-evidence-schema";
export { MIBAN_ORDER_FINANCIAL_EVIDENCE_DDL } from "./miban-order-financial-evidence-schema";
export async function ensureMibanOrderFinancialEvidenceInfrastructure(factory:()=>Promise<any>=getDbTransactionConnection) {const db=await factory();if(!db)throw new Error("原币证据数据库不可用");try{for(const ddl of MIBAN_ORDER_FINANCIAL_EVIDENCE_DDL)await db.execute(ddl,[]);}finally{if(db.release)db.release();else await db.end?.();}}
const sqlFailures=new WeakSet<object>();
export async function mibanEvidenceRows(db:MibanEvidenceExecutor,sql:string,v:any[]=[]):Promise<any[]> {try{const [r]=await db.execute(sql,v);if(!Array.isArray(r))throw new Error("原币证据读取异常");return r;}catch(e){if(typeof e==="object"&&e!==null)sqlFailures.add(e);throw e;}}
const parse=(v:any)=>typeof v==="string"?JSON.parse(v):v;
function canonical(value:unknown):unknown {if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==="object"){const out:Record<string,unknown>={};for(const key of Object.keys(value).sort())out[key]=canonical((value as Record<string,unknown>)[key]);return out;}return value;}
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(canonical(v))).digest("hex");
function snapshotMoney(v:unknown):string {const text=String(v);const units=mibanEvidenceUnits(text);if(typeof v==="number"&&(!Number.isFinite(v)||units%(BigInt("10000000000000000"))!==BigInt(0)||units/(BigInt("10000000000000000"))>BigInt(Number.MAX_SAFE_INTEGER)))throw new Error("旧成交金额不可靠");return mibanEvidenceMoney(text);}
async function actualEntry(db:MibanEvidenceExecutor,code:string,id:string,buyer:number,refund:boolean,amount:string,exact:boolean,executionId?:string,refundOrderId?:string) {
  const funding=code==="CNY"||code==="USDT";
  const rows=await mibanEvidenceRows(db,funding?"SELECT id,user_id,amount,note,created_at FROM af_manual_balances WHERE id=? LIMIT 1 FOR SHARE":"SELECT id,user_id,asset_code,amount,event_type,request_id,created_at FROM ai_wallet_asset_entries WHERE id=? LIMIT 1 FOR SHARE",[mibanEvidenceId(id)]);
  const r=rows[0]; if(rows.length!==1||Number(r.user_id)!==buyer||!r.created_at)throw new Error("缺实际资金流水或归属不一致");
  const text=String(r.amount); const sign=refund?BigInt(1):-BigInt(1);const magnitude=mibanEvidenceUnits(text.startsWith("-")?text.slice(1):text);if((text.startsWith("-")?-BigInt(1):BigInt(1))!==sign||magnitude<=BigInt(0)||(exact?magnitude!==mibanEvidenceUnits(amount):magnitude<mibanEvidenceUnits(amount)))throw new Error("资金流水方向/额度不一致");
  const anchor=funding?parseMibanFundingEntryAnchor(r.note,code):null;
  if(funding&&(!anchor||anchor.kind!==(refund?"partial_refund":"payment")||(refund&&anchor.orderId!==refundOrderId)))throw new Error("资金流水完整商城锚点不一致");
  else if(!funding&&(r.asset_code!==code||r.event_type!==(refund?"miban_refund":"miban_payment")))throw new Error("数字币流水来源不一致");
  if(refund&&executionId&&(funding?anchor?.executionId!==executionId:r.request_id!==`miban_item_refund_${executionId}_${code}`))throw new Error("退款业务执行键不一致");
  return r;
}
async function source(db:MibanEvidenceExecutor,orderId:string,locking=false) {
 const [order]=await mibanEvidenceRows(db,`SELECT *, UNIX_TIMESTAMP(createdAt)*1000 AS order_created_at_ms FROM miban_orders WHERE id=? LIMIT 1 ${locking?"FOR UPDATE":"FOR SHARE"}`,[orderId]);if(!order||mibanEvidenceId(order.id)!==orderId)throw new Error("订单证据缺失");
 const buyer=Number(order.userId);if(!Number.isSafeInteger(buyer)||buyer<1)throw new Error("付款买家不可靠");
 const sellers=await mibanEvidenceRows(db,"SELECT * FROM miban_order_sellers WHERE order_id=? FOR SHARE",[orderId]);const scopes=await mibanEvidenceRows(db,"SELECT * FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE",[orderId]);
 const seller=sellers[0],scope=scopes[0],sj=parse(seller?.seller_json??null);
 if(sellers.length!==1||scopes.length!==1||scope.source!=="new_order"||seller.supplier_id==null||String(scope.supplier_id)!==String(seller.supplier_id)||sj?.source!=="order_snapshot"||sj?.status!=="verified"||!sj.legalName||String(sj.supplierId)!==String(seller.supplier_id))throw new Error("卖家/scope快照待核对");
 const raw=parse(order.ingredients);if(!Array.isArray(raw)||!raw.length)throw new Error("无稳定订单商品行");
 const weights:Array<{lineKey:string;weight:string}>=[];const lines:MibanEvidenceLine[]=raw.map((l:any,i:number)=>{if(l.kind!=="limited_product"||typeof l.productKey!=="string"||!l.productKey||!Number.isSafeInteger(l.quantity)||l.quantity<1||l.quantity>1000000||typeof l.commissionEligible!=="boolean")throw new Error("历史商品无法可靠分配");const skuId=mibanEvidenceStableKey(l.skuId),lineKey=`${String(i).padStart(4,"0")}:${l.productKey}:${skuId}`; weights.push({lineKey,weight:snapshotMoney(l.lineTotalCny)});return {lineKey,productKey:mibanEvidenceStableKey(l.productKey),skuId,quantity:l.quantity,refundedQuantity:0,remainingQuantity:l.quantity,assets:[]};});
 if(new Set(lines.map(l=>`${l.productKey}:${l.skuId}`)).size!==lines.length)throw new Error("同SKU重复冻结行需核对");
 const lineTotal=weights.reduce((a,l)=>a+mibanEvidenceUnits(l.weight),BigInt(0));if(lineTotal!==mibanEvidenceUnits(snapshotMoney(order.totalPrice)))throw new Error("冻结商品实付与原订单金额不守恒");
 const pay=await mibanEvidenceRows(db,"SELECT * FROM miban_order_wallet_payments WHERE order_id=? ORDER BY asset_code FOR SHARE",[orderId]);if(!pay.length)throw new Error("缺原币付款记录");
 const payments:MibanEvidencePayment[]=[];const seen=new Set<string>();
 for(const p of pay){const code=canonicalMibanEvidenceAsset(p.asset_code);if(seen.has(code)||Number(p.user_id)!==buyer||mibanEvidenceId(p.order_id)!==orderId)throw new Error("付款归属不可靠");seen.add(code);const amount=mibanEvidenceMoney(String(p.amount)),entry=mibanEvidenceId(p.payment_entry_id);if(mibanEvidenceUnits(amount)<=BigInt(0))throw new Error("原币付款无效");
 const real=await actualEntry(db,code,entry,buyer,false,amount,false);
 const groups=await mibanEvidenceRows(db,"SELECT order_id,user_id,amount,asset_code FROM miban_order_wallet_payments WHERE payment_entry_id=? AND asset_code=? ORDER BY order_id FOR SHARE",[entry,code]);
 if(!groups.length||groups.some(g=>Number(g.user_id)!==buyer)||groups.reduce((a,g)=>a+mibanEvidenceUnits(String(g.amount)),BigInt(0))!==mibanEvidenceUnits(String(real.amount).slice(1)))throw new Error("共享付款entry订单分摊不守恒");
 const first=mibanEvidenceId(groups[0].order_id); if(code==="CNY"||code==="USDT"){if(parseMibanFundingEntryAnchor(real.note,code)?.orderId!==first)throw new Error("付款业务订单键不一致");}else if(real.request_id!==`miban_payment_${first}_${code}`)throw new Error("付款业务订单键不一致");
 const pp={assetCode:code,amount,paymentEntryId:entry,priceCny:mibanEvidenceMoney(String(p.price_cny)),priceUsdt:mibanEvidenceMoney(String(p.price_usdt)),quotedAt:String(p.quoted_at),cnyValue:mibanEvidenceMoney(String(p.cny_value))};if(!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(pp.quotedAt)||mibanEvidenceUnits(pp.cnyValue)!==mibanEvidenceUnits(pp.amount)*mibanEvidenceUnits(pp.priceCny)/BigInt("1000000000000000000"))throw new Error("原支付估值/带时区报价时间不可靠");payments.push(pp);const shares=allocateMibanNativeAsset(amount,weights,code);for(const line of lines)line.assets.push({assetCode:code,amount:shares.get(line.lineKey)!,refundedAmount:"0",remainingAmount:shares.get(line.lineKey)!});
 }
 if(!Number.isSafeInteger(Number(order.order_created_at_ms))||Number(order.order_created_at_ms)<1)throw new Error("原订单真实创建instant缺失");
 const original={orderId,orderCreatedAtMs:Number(order.order_created_at_ms),orderNo:String(order.orderNo),buyerId:buyer,supplierId:Number(seller.supplier_id),ingredients:raw,seller:sj,scope:{supplierId:String(scope.supplier_id),source:scope.source},payments,lines};return {original,sourceHash:hash(original)};
}
/** ONLY a freshly paid order in its original transaction. Never call as a historical repair. */
export async function captureMibanOrderFinancialEvidenceInTransaction(db:MibanEvidenceExecutor,orderId:string|number,actorId:number):Promise<MibanOrderFinancialEvidence> {
 const id=mibanEvidenceId(orderId);const s=await source(db,id,true);if(s.original.buyerId!==actorId)throw new Error("捕获付款本人不一致");
 const verifiedRead=async()=>{const proof=await readMibanOrderFinancialEvidenceInTransaction(db,id);if(!proof.verified)throw new Error("新付款冻结证据未通过实际冷读校验，事务未完成");return proof;};
 const existing=await mibanEvidenceRows(db,"SELECT * FROM miban_order_financial_evidence WHERE order_id=? FOR UPDATE",[id]);if(existing.length){if(existing[0].source_hash!==s.sourceHash)throw new Error("原币冻结源变化");return verifiedRead();}
 const refunds=await mibanEvidenceRows(db,"SELECT * FROM miban_aftersale_item_refund_executions WHERE order_id=? ORDER BY execution_id,asset_code FOR SHARE",[id]);if(refunds.length)throw new Error("不得重新冻结退款后的付款");
 const p=await mibanEvidenceRows(db,"SELECT refunded FROM miban_order_wallet_payments WHERE order_id=? FOR SHARE",[id]);if(p.some(x=>Number(x.refunded)!==0))throw new Error("已退款不得捕获");
 await db.execute("INSERT INTO miban_order_financial_evidence (order_id,source_hash,snapshot_json,actor_id,created_at_ms) VALUES (?,?,?,?,?)",[id,s.sourceHash,JSON.stringify(s.original),actorId,Date.now()]);return verifiedRead();
}
export async function readMibanOrderFinancialEvidenceInTransaction(db:MibanEvidenceExecutor,orderId:string|number):Promise<MibanOrderFinancialEvidence> {
 const id=mibanEvidenceId(orderId);const empty:MibanOrderFinancialEvidence={orderId:id,verified:false,sourceHash:null,reason:null,buyerId:null,supplierId:null,lines:[],payments:[],executions:[]};
 try{
 const saved=await mibanEvidenceRows(db,"SELECT * FROM miban_order_financial_evidence WHERE order_id=? FOR SHARE",[id]);if(saved.length!==1)return {...empty,reason:"缺历史逐行冻结证据，待平台核对"};const snapshot=parse(saved[0].snapshot_json);const s=await source(db,id);if(hash(snapshot)!==saved[0].source_hash||s.sourceHash!==saved[0].source_hash)throw new Error("原币证据摘要变化");
 const lines:MibanEvidenceLine[]=snapshot.lines;const executions:MibanRefundExecution[]=[];const records=await mibanEvidenceRows(db,"SELECT * FROM miban_aftersale_item_refund_executions WHERE order_id=? ORDER BY created_at_ms,execution_id,asset_code FOR SHARE",[id]);const byExec=new Map<string,Array<{lineKey:string;quantity:number;start:number}>>();
 for(const r of records){const code=canonicalMibanEvidenceAsset(r.asset_code),pay=snapshot.payments.find((p:MibanEvidencePayment)=>p.assetCode===code);if(!pay||String(r.payment_entry_id)!==pay.paymentEntryId||Number(r.user_id)!==snapshot.buyerId||!Number.isSafeInteger(Number(r.created_at_ms)))throw new Error("退款执行归属不一致");const items=parse(r.items_json);if(!Array.isArray(items)||!items.length)throw new Error("退款执行行缺失");const prior=byExec.get(r.execution_id);if(prior&&JSON.stringify(prior)!==JSON.stringify(items))throw new Error("执行逐币数量不一致");byExec.set(r.execution_id,items);
 let sum=BigInt(0);const keys=new Set<string>();for(const item of items){const line=lines.find(l=>l.lineKey===item.lineKey);if(!line||keys.has(item.lineKey))throw new Error("退款行不可靠");keys.add(item.lineKey);const a=line.assets.find(a=>a.assetCode===code);if(!a)throw new Error("退款币种无分配");const value=mibanFrozenQuantityAmount(a.amount,line.quantity,item.start,item.quantity,code);sum+=mibanEvidenceUnits(value);a.refundedAmount=paymentUnitsText(mibanEvidenceUnits(a.refundedAmount)+mibanEvidenceUnits(value));if(mibanEvidenceUnits(a.refundedAmount)>mibanEvidenceUnits(a.amount))throw new Error("累计退款超额");a.remainingAmount=paymentUnitsText(mibanEvidenceUnits(a.amount)-mibanEvidenceUnits(a.refundedAmount));}
 if(sum!==mibanEvidenceUnits(String(r.amount))||sum<=BigInt(0))throw new Error("退款数量与实际金额不守恒");await actualEntry(db,code,String(r.refund_entry_id),snapshot.buyerId,true,String(r.amount),true,String(r.execution_id),id);
 executions.push({executionId:String(r.execution_id),caseId:mibanEvidenceId(r.case_id),assetCode:code,amount:mibanEvidenceMoney(String(r.amount)),refundEntryId:mibanEvidenceId(r.refund_entry_id),paymentEntryId:pay.paymentEntryId,items,createdAtMs:Number(r.created_at_ms)});
 }
 for(const [executionId,items] of Array.from(byExec.entries())){for(const pay of snapshot.payments){const expected=items.reduce((a:bigint,i:any)=>{const l=lines.find(x=>x.lineKey===i.lineKey)!;return a+mibanEvidenceUnits(mibanFrozenQuantityAmount(l.assets.find(x=>x.assetCode===pay.assetCode)!.amount,l.quantity,i.start,i.quantity,pay.assetCode));},BigInt(0));const found=records.filter(r=>r.execution_id===executionId&&r.asset_code===pay.assetCode);if((expected>BigInt(0)&&found.length!==1)||(expected===BigInt(0)&&found.length!==0))throw new Error("退款执行资产集合不完整");}}
 for(const line of lines){const chunks=Array.from(byExec.values()).reduce((a,items)=>a.concat(items.filter(i=>i.lineKey===line.lineKey)),[] as Array<{lineKey:string;quantity:number;start:number}>).sort((a,b)=>a.start-b.start);let used=0;for(const c of chunks){if(c.start!==used)throw new Error("退款数量区间重复或不连续");used+=c.quantity;}if(used>line.quantity)throw new Error("退款数量超限");line.refundedQuantity=used;line.remainingQuantity=line.quantity-used;}
 const flags=await mibanEvidenceRows(db,"SELECT refunded,refund_entry_id FROM miban_order_wallet_payments WHERE order_id=? FOR SHARE",[id]);if(flags.some(x=>Number(x.refunded)!==0||x.refund_entry_id!=null))throw new Error("旧整单退款与行证据冲突，待核对");
 return {orderId:id,verified:true,sourceHash:s.sourceHash,reason:null,buyerId:snapshot.buyerId,supplierId:snapshot.supplierId,lines,payments:snapshot.payments,executions};
 }catch(e:any){if((e?.code&&e.code!=="ER_NO_SUCH_TABLE")||(typeof e==="object"&&e!==null&&sqlFailures.has(e)&&e.code!=="ER_NO_SUCH_TABLE"))throw e;return {...empty,reason:e?.code==="ER_NO_SUCH_TABLE"?"证据表尚未就绪，待平台核对":e instanceof Error?e.message:"证据待核对"};}
}
