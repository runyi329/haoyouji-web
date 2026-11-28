import { createRequire } from "node:module";
import type { OperationsConnection } from "./miban-operations";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
export function createD34Fixture(empty = false) {
 const sql = new DatabaseSync(":memory:");
 sql.function("UNIX_TIMESTAMP", (v: string | null) => v == null ? null : Date.parse(v.replace(" ","T") + "Z")/1000);
 sql.function("JSON_UNQUOTE", (v: string | null) => v);
 sql.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);
    CREATE TABLE miban_suppliers(id INTEGER PRIMARY KEY,active INTEGER);
    CREATE TABLE miban_supplier_members(supplier_id INTEGER,user_id INTEGER,active INTEGER);
    CREATE TABLE miban_orders(id INTEGER PRIMARY KEY,orderNo TEXT,userId INTEGER,status TEXT,createdAt TEXT,updatedAt TEXT,scheduledShipDate TEXT);
    CREATE TABLE miban_supplier_order_scope(order_id INTEGER PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_order_sellers(order_id INTEGER PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_aftersale_cases(id INTEGER PRIMARY KEY,order_id INTEGER,type TEXT,status TEXT,refund_status TEXT,supplier_id INTEGER,version INTEGER,created_at TEXT,updated_at TEXT);
    CREATE TABLE miban_aftersale_item_cases(id TEXT PRIMARY KEY,order_id INTEGER,order_no TEXT,user_id INTEGER,supplier_id INTEGER,kind TEXT,status TEXT,version INTEGER,escalated INTEGER,data_json TEXT,created_at_ms INTEGER,updated_at_ms INTEGER);
    CREATE TABLE miban_order_financial_evidence(order_id INTEGER PRIMARY KEY,source_hash TEXT,snapshot_json TEXT,actor_id INTEGER,created_at_ms INTEGER);
    CREATE TABLE miban_aftersale_item_refund_executions(execution_id TEXT,asset_code TEXT,case_id TEXT,order_id INTEGER,user_id INTEGER,amount TEXT,payment_entry_id TEXT,refund_entry_id TEXT,items_json TEXT,actor_id INTEGER,created_at_ms INTEGER,PRIMARY KEY(execution_id,asset_code));
    CREATE TABLE miban_inventory_aftersale_movements(order_id INTEGER,case_id TEXT,execution_id TEXT,direction TEXT,product_key TEXT,sku_id TEXT,quantity INTEGER,supplier_id INTEGER,response_json TEXT);
    CREATE TABLE miban_aftersale_requests(id INTEGER PRIMARY KEY,order_id INTEGER,status TEXT,created_at TEXT);
    CREATE TABLE miban_order_wallet_payments(order_id INTEGER,user_id INTEGER,asset_code TEXT,amount TEXT,refunded INTEGER,refund_entry_id TEXT,UNIQUE(order_id,asset_code));
    CREATE TABLE miban_operation_tasks(task_key TEXT PRIMARY KEY,order_id INTEGER,supplier_id INTEGER,case_id INTEGER,category TEXT,audience TEXT,title TEXT,status TEXT,version INTEGER,assignee_id INTEGER,source_hash TEXT,source_at INTEGER,created_at INTEGER,updated_at INTEGER);
    CREATE TABLE miban_operation_outbox(event_key TEXT PRIMARY KEY,order_id INTEGER,event_type TEXT,actor_id INTEGER,input_hash TEXT,payload_json TEXT,status TEXT,attempts INTEGER,last_error TEXT,next_attempt_at INTEGER,created_at INTEGER,delivered_at INTEGER);
    CREATE TABLE miban_operation_inbox(notification_id TEXT PRIMARY KEY,event_key TEXT,order_id INTEGER,recipient_id INTEGER,audience TEXT,supplier_id INTEGER,created_at INTEGER,read_at INTEGER,UNIQUE(event_key,recipient_id,audience));
    CREATE TABLE miban_operation_state(order_id INTEGER PRIMARY KEY,source_hash TEXT,revision INTEGER);
    CREATE TABLE miban_operation_refund_failures(failure_key TEXT PRIMARY KEY,order_id INTEGER,case_id INTEGER,actor_id INTEGER,input_hash TEXT,failure_code TEXT,created_at INTEGER);
    CREATE TABLE miban_operation_cursor(cursor_key TEXT PRIMARY KEY,last_order_id INTEGER);
    INSERT INTO users VALUES(99,'super_admin'),(98,'super_admin'),(10,'parent'),(50,'parent');
    INSERT INTO miban_suppliers VALUES(1,1);
    INSERT INTO miban_supplier_members VALUES(1,10,1);
    INSERT INTO miban_orders VALUES(100,'B-PROTOCOL-100',50,'packing','2026-11-27 09:00:00','2026-11-27 09:00:00',NULL);
    INSERT INTO miban_supplier_order_scope VALUES(100,1);
    INSERT INTO miban_order_sellers VALUES(100,1);
    INSERT INTO miban_order_wallet_payments VALUES(100,50,'ETH','0.000000000000000001',0,NULL);

 CREATE TABLE miban_d28_logistics_work(work_key TEXT PRIMARY KEY,order_id INTEGER,shipment_version TEXT,observation TEXT,status TEXT,attempts INTEGER,next_attempt_at INTEGER,last_code TEXT,callback_received_at INTEGER,created_at INTEGER,updated_at INTEGER);
 CREATE TABLE miban_d38_subscriptions(user_id INTEGER,supplier_id TEXT,storefront TEXT,subscribed INTEGER,updated_at_ms INTEGER);
 CREATE TABLE miban_d34_lease(lease_key TEXT PRIMARY KEY,token TEXT,lease_until_ms INTEGER,run_id TEXT);
 CREATE TABLE miban_d34_cycles(run_id TEXT PRIMARY KEY,token TEXT,status TEXT,started_at_ms INTEGER,ended_at_ms INTEGER,duration_ms INTEGER,error_code TEXT,result_json TEXT);
 CREATE TABLE miban_d34_duty(duty_key TEXT PRIMARY KEY,version INTEGER,primary_id INTEGER,backup_id INTEGER,assignee_id INTEGER,max_delay_minutes INTEGER,review_minutes INTEGER,last_reviewed_at_ms INTEGER);
 CREATE TABLE miban_d34_resources(event_key TEXT PRIMARY KEY,resource_json TEXT);
 CREATE TABLE miban_operation_requests(request_key TEXT PRIMARY KEY,input_hash TEXT,response_json TEXT);
 CREATE TABLE miban_operation_audits(id INTEGER PRIMARY KEY,task_key TEXT,actor_id INTEGER,request_id TEXT,note TEXT,created_at INTEGER);
 CREATE TABLE miban_d18_events(event_key TEXT PRIMARY KEY,supplier_id INTEGER,product_key TEXT,sku_id TEXT,source_hash TEXT,kind TEXT,status TEXT,evidence_json TEXT,created_at_ms INTEGER);
 CREATE TABLE miban_d18_watch(supplier_id INTEGER,product_key TEXT,sku_id TEXT,source_hash TEXT);
 CREATE TABLE miban_supplier_series(series_key TEXT PRIMARY KEY,supplier_id INTEGER);
 CREATE TABLE miban_limited_sku_state(product_key TEXT,sku_id TEXT,stock_qty INTEGER,is_active INTEGER);
 CREATE TABLE miban_inventory_versions(product_key TEXT,sku_id TEXT,version INTEGER);
 CREATE TABLE miban_inventory_rules(supplier_id INTEGER,product_key TEXT,sku_id TEXT,version INTEGER,threshold_qty INTEGER);
 CREATE TABLE miban_merchant_profiles(supplier_id INTEGER PRIMARY KEY,version INTEGER,profile_json TEXT,reviewed_by INTEGER,reviewed_at INTEGER,updated_at INTEGER);
 `);
 const all = (s: string, args: any[] = []): any[] => sql.prepare(s).all(...args);
 const run = (s: string, args: any[] = []) => sql.prepare(s).run(...args);
 if (empty) { run("DELETE FROM miban_orders"); run("DELETE FROM miban_suppliers"); }
 const trace: {id:number; sql:string; args:any[]}[] = [];
 let id = 0, queue = Promise.resolve(), fault: ((s:string)=>any) | null = null;
 const factory = async (): Promise<OperationsConnection> => {
  const cid = ++id; let active = false, unlock: (()=>void)|undefined;
  const finish = () => { unlock?.(); unlock=undefined; };
  const log=(s:string,args:any[]=[])=>trace.push({id:cid,sql:s,args});
  return {
   async beginTransaction(){ const before=queue; queue=new Promise<void>(r=>unlock=r); await before; log("BEGIN"); sql.exec("BEGIN"); active=true; },
   async commit(){ log("COMMIT"); sql.exec("COMMIT"); active=false; finish(); },
   async rollback(){ log("ROLLBACK"); if(active){sql.exec("ROLLBACK");active=false;} finish(); },
   async end(){ log("END"); finish(); },
   async execute(original,args=[]){
    log(original,args); if(fault){const e=fault(original);if(e)throw e;}
    if(/^CREATE|^ALTER/.test(original))throw new Error("D34_QUERY_DDL_FORBIDDEN");
    let s=original.replace(/\s+FOR (?:UPDATE|SHARE)\b/g,"");
    s=s.replace(/JSON_EXTRACT\(/g,"json_extract(");
    if(s.includes("ON DUPLICATE KEY UPDATE")){
     s=s.replace(/ON DUPLICATE KEY UPDATE (.*)$/,(part,update)=>"ON CONFLICT DO UPDATE SET "+update.replace(/VALUES\((\w+)\)/g,"excluded.$1"));
    }
    try { if(/^SELECT/.test(s))return [all(s,args),[]];
     if(/^(SAVEPOINT|RELEASE SAVEPOINT|ROLLBACK TO SAVEPOINT)/.test(s)){sql.exec(s);return [{affectedRows:0},[]];}
     const r=run(s,args);return [{affectedRows:Number(r.changes)},[]];
    } catch(e:any){if(e.message.includes("no such table"))e.code="ER_NO_SUCH_TABLE";throw e;}
   },
  };
 };
 return {all,run,trace,factory,close:()=>sql.close(),setFault:(f: typeof fault)=>{fault=f;}};
}
