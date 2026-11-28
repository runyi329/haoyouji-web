import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
// Only outside DB/login-block boundary is isolated. D09, identity, actor/grants,
// resolved catalog, transactions, SQL persistence, message writer and delivery are REAL.
vi.mock("./db", () => ({ getDbConnection: () => { throw new Error("D38_EXTERNAL_DB_FORBIDDEN"); }, getDbTransactionConnection: () => { throw new Error("D38_EXTERNAL_DB_FORBIDDEN"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
import { createMibanD38DiscoveryService, searchMibanD38Products, type MibanD38Connection } from "./miban-architecture-d38-discovery";
import { queueMibanD38InD34Transaction, deliverMibanD38WithD34, createMibanD38MessagesService } from "./miban-architecture-d38-notifications";
import { createMibanD38DiscoveryRouter } from "./miban-architecture-d38-router";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { searchMibanD38Catalog, MIBAN_D38_ATTENTION_EXPLANATION } from "../shared/miban-architecture-d38-discovery";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
const databases: Array<{ close(): void }> = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));
const NOW = 1795857600123, actor = { id: 10, role: "super_admin" }, buyer = { id: 20 };
const UUID = "12345678-1234-4234-8234-123456789abc";
const UUID2 = "22345678-1234-4234-8234-123456789abc";
const UUID3 = "32345678-1234-4234-8234-123456789abc";
const product = mibanLimitedProducts.find(p => p.status === "on_sale" && p.skus.some(s=>s.active) && supplierProductPermissionIdentities().some(i => i.productKey === p.key))!;
const identity = supplierProductPermissionIdentities().find(i => i.productKey === product.key)!;
const target = { channelId: "miban-limited", productKey: product.key };
const subscribe = { ...target, subscribed: true, requestId: UUID };
function fixture() {
  const sql = new DatabaseSync(":memory:"); databases.push(sql);
  sql.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);
    CREATE TABLE miban_product_basics(storefront TEXT,product_key TEXT,version INTEGER,override_json TEXT);
    CREATE TABLE miban_suppliers(id INTEGER PRIMARY KEY,name TEXT,active INTEGER);
    CREATE TABLE miban_supplier_series(series_key TEXT PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_supplier_members(supplier_id INTEGER,user_id INTEGER,active INTEGER);
    CREATE TABLE miban_supplier_product_permissions(supplier_id INTEGER,storefront TEXT,can_edit_basics INTEGER,can_manage_listing INTEGER,scope_mode TEXT,product_keys_json TEXT);
    CREATE TABLE miban_limited_sku_state(product_key TEXT,sku_id TEXT,is_active INTEGER,stock_qty INTEGER);
    CREATE TABLE miban_d38_subscriptions(storefront TEXT,user_id TEXT,supplier_id TEXT,subscribed TEXT,created_at_ms INTEGER,updated_at_ms INTEGER,PRIMARY KEY(storefront,user_id,supplier_id));
    CREATE TABLE miban_d38_requests(storefront TEXT,operator_id TEXT,request_id TEXT,kind TEXT,input_hash TEXT,response_json TEXT,created_at_ms INTEGER,PRIMARY KEY(storefront,operator_id,request_id));
    CREATE TABLE miban_operation_outbox(event_key TEXT PRIMARY KEY,order_id INTEGER,event_type TEXT,actor_id INTEGER,input_hash TEXT,payload_json TEXT,status TEXT,attempts INTEGER,last_error TEXT,next_attempt_at INTEGER,created_at INTEGER,delivered_at INTEGER);
    CREATE TABLE miban_operation_inbox(notification_id TEXT PRIMARY KEY,event_key TEXT,order_id INTEGER,recipient_id INTEGER,audience TEXT,supplier_id INTEGER,created_at INTEGER,read_at INTEGER,UNIQUE(event_key,recipient_id,audience));
    INSERT INTO users VALUES(10,'parent'),(20,'parent'),(30,'parent');
    INSERT INTO miban_suppliers VALUES(3,'隔离验收商家',1);
    INSERT INTO miban_supplier_members VALUES(3,10,1);
  `);
  const run = (s: string, args: any[] = []) => sql.prepare(s).run(...args);
  const all = (s: string, args: any[] = []) => sql.prepare(s).all(...args);
  run("INSERT INTO miban_supplier_series VALUES(?,3)", [identity.seriesKey]);
  run("INSERT INTO miban_supplier_product_permissions VALUES(3,'miban-limited',1,1,'products',?)", [JSON.stringify([product.key])]);
  run("INSERT INTO miban_limited_sku_state VALUES(?,?,1,10)", [product.key, product.skus.find(s=>s.active)!.id]);
  const trace: Array<{ id: number; sql: string; tx: boolean; values: any[] }> = [];
  let ids = 0;
  const flags = { failCommit: false, failRollback: false, failInbox: false, failRelease: false };
  const factory = async (): Promise<MibanD38Connection> => {
    const id = ++ids; let tx = false;
    return {
      async beginTransaction() { sql.exec("BEGIN"); tx = true; trace.push({id,sql:"BEGIN",tx,values:[]}); },
      async commit() { sql.exec("COMMIT"); tx = false; trace.push({id,sql:"COMMIT",tx,values:[]}); if(flags.failCommit) throw new Error("lost commit ack"); },
      async rollback() { if(flags.failRollback) throw new Error("lost rollback ack"); if(tx)sql.exec("ROLLBACK");tx=false;trace.push({id,sql:"ROLLBACK",tx,values:[]}); },
      release() { trace.push({id,sql:"RELEASE",tx,values:[]}); if(flags.failRelease)throw new Error("release failed"); },
      async execute(original, values = []) {
        trace.push({id,sql:original,tx,values:[...values]});
        if(/^CREATE/.test(original)) { if(tx) throw new Error("D38_DDL_INSIDE_TRANSACTION"); return [{affectedRows:0}]; }
        if(/\b(?:LIMIT|OFFSET)\s+\?/.test(original)) throw new Error("D38_NONPORTABLE_LIMIT");
        if(flags.failInbox && original.startsWith("INSERT INTO miban_operation_inbox")) throw new Error("isolated inbox failure");
        let text = original.replace(/\s+FOR (UPDATE|SHARE)\b/g,"");
        if(text.startsWith("INSERT INTO miban_d38_subscriptions")) text = text.replace(/ ON DUPLICATE KEY.*$/," ON CONFLICT(storefront,user_id,supplier_id) DO UPDATE SET subscribed=excluded.subscribed,updated_at_ms=excluded.updated_at_ms");
        try {
          if(/^SELECT/.test(text)) return [all(text,values),[]];
          const result = run(text,values); return [{affectedRows:Number(result.changes)},[]];
        } catch(e:any) { if(e.message.includes("no such table"))e.code="ER_NO_SUCH_TABLE";throw e; }
      },
    };
  };
  const service = createMibanD38DiscoveryService({connection:factory,now:()=>NOW,enqueueD34InTransaction:queueMibanD38InD34Transaction});
  const messages = createMibanD38MessagesService(factory,()=>NOW);
  return {sql,all,run,trace,flags,factory,service,messages};
}
describe("D38 real public discovery / durable own subscription / D34 inbox flow", () => {
  it("cross-brand real public catalog search matches names/category/brand and never invents products", async () => {
    const f = fixture(), db = await f.factory();
    const result = await searchMibanD38Products({channelId:"miban-limited",keyword:product.category},db);
    expect(result.products.length).toBeGreaterThan(0);
    expect(result.products.every(p=>mibanLimitedProducts.some(t=>t.key===p.key))).toBe(true);
    expect(result.products.every(p=>p.status!=="draft" || p.publicPreview)).toBe(true);
    expect(result.personalized).toBe(false); expect(result.revision).toMatch(/^[a-f0-9]{64}$/);
    const empty = await searchMibanD38Products({channelId:"miban-limited",keyword:"D38真正不存在的隔离关键词"},db);
    expect(empty.result).toBe("empty");expect(empty.products).toEqual([]);
    expect(f.trace.every(t=>t.sql.startsWith("SELECT"))).toBe(true);
    const sorted = searchMibanD38Catalog(result.products,{channelId:"miban-limited",sort:"name_asc"});
    expect(sorted.map(p=>p.key)).toEqual([...sorted].sort((a,b)=>new Intl.Collator("zh-CN",{numeric:true,sensitivity:"base"}).compare(a.card.title,b.card.title)||a.key.localeCompare(b.key)).map(p=>p.key));
    expect(MIBAN_D38_ATTENTION_EXPLANATION).toContain("访问次数");expect(MIBAN_D38_ATTENTION_EXPLANATION).toContain("不是关注人数");
  });
  it("directory failure rejects rather than empty; unknown tenant/channel rejected before SQL", async () => {
    const f=fixture(),db=await f.factory(); f.sql.exec("DROP TABLE miban_product_basics");
    await expect(searchMibanD38Products({channelId:"miban-limited"},{execute:async()=>{throw new Error("real SQL unavailable");}})).rejects.toThrow("real SQL unavailable");
    f.trace.length=0;
    await expect(searchMibanD38Products({channelId:"not-registered"},db)).rejects.toMatchObject({code:"BAD_REQUEST"});
    await expect(searchMibanD38Products({channelId:"miban-limited",tenantId:"other"},db)).rejects.toMatchObject({code:"BAD_REQUEST"});
    expect(f.trace).toEqual([]);
  });
  it("real raw D09 guard and original identity/login middleware reject proxy and anonymous subscription", async () => {
    const f=fixture(); const router=createMibanD38DiscoveryRouter({connection:f.factory,now:()=>NOW});
    const ctx={user:buyer,isGuest:false,isViewingAs:false} as any;
    await expect(router.createCaller({...ctx,isViewingAs:true}).setSubscription(subscribe)).rejects.toMatchObject({code:"FORBIDDEN"});
    await expect(router.createCaller({...ctx,user:null}).setSubscription(subscribe)).rejects.toMatchObject({code:"UNAUTHORIZED"});
    await expect(router.createCaller(ctx).setSubscription({...subscribe,tenantId:"other"} as any)).rejects.toMatchObject({code:"BAD_REQUEST"});
    expect(f.trace).toEqual([]);
  });
  it("durable subscribe/own read/idempotent receipt uses same executor after current authorization and no read DDL", async () => {
    const f=fixture();const saved=await f.service.setSubscription(buyer,subscribe);
    expect(saved).toMatchObject({supplierId:"3",subscribed:true,updatedAtMs:NOW});
    expect(await f.service.setSubscription(buyer,subscribe)).toEqual(saved);
    expect(f.all("SELECT * FROM miban_d38_subscriptions")).toHaveLength(1);
    expect(f.all("SELECT * FROM miban_d38_requests")).toHaveLength(1);
    const firstCreate=f.trace.findIndex(t=>t.sql.startsWith("CREATE"));
    expect(f.trace.slice(0,firstCreate).map(t=>t.sql)).toContain("ROLLBACK");expect(f.trace.slice(0,firstCreate).map(t=>t.sql)).toContain("RELEASE");
    expect(f.trace.filter(t=>t.sql.startsWith("CREATE")).every(t=>!t.tx)).toBe(true);
    const writes=f.trace.filter(t=>t.sql.startsWith("INSERT INTO miban_d38"));
    expect(new Set(writes.map(t=>t.id)).size).toBe(1);expect(writes.every(t=>t.tx)).toBe(true);
    f.trace.length=0;expect((await f.service.subscription({id:30},target)).subscribed).toBe(false);
    expect((await f.service.subscription(buyer,target)).subscribed).toBe(true);
    expect(f.trace.every(t=>!t.sql.startsWith("CREATE"))).toBe(true);
    expect(await f.service.requestResult(buyer,subscribe)).toMatchObject({status:"recorded",result:saved});
  });
  it("UUID changed input rejected, deleted identity blocks replay, changed current seller blocks old receipt", async () => {
    const f=fixture();await f.service.setSubscription(buyer,subscribe);
    await expect(f.service.setSubscription(buyer,{...subscribe,subscribed:false})).rejects.toMatchObject({code:"CONFLICT"});
    f.run("DELETE FROM users WHERE id=20");
    await expect(f.service.setSubscription(buyer,subscribe)).rejects.toMatchObject({code:"FORBIDDEN"});
    f.run("INSERT INTO users VALUES(20,'parent')");f.run("INSERT INTO miban_suppliers VALUES(4,'新隔离商家',1)");f.run("UPDATE miban_supplier_series SET supplier_id=4");
    await expect(f.service.setSubscription(buyer,subscribe)).rejects.toMatchObject({code:"CONFLICT"});
  });
  it("inactive merchant cannot enrol but own existing subscription can still be withdrawn", async () => {
    const f=fixture();await f.service.setSubscription(buyer,subscribe);f.run("UPDATE miban_suppliers SET active=0");
    await expect(f.service.setSubscription({id:30},{...subscribe,requestId:UUID2})).rejects.toMatchObject({code:"FORBIDDEN"});
    expect((await f.service.setSubscription(buyer,{...subscribe,subscribed:false,requestId:UUID2})).subscribed).toBe(false);
  });
  it("preflight rollback or release failure prevents any DDL and commit ambiguity preserves original receipt", async () => {
    const f=fixture();f.flags.failRollback=true;await expect(f.service.setSubscription(buyer,subscribe)).rejects.toThrow();expect(f.trace.some(t=>t.sql.startsWith("CREATE"))).toBe(false);
    f.flags.failRollback=false;f.sql.exec("ROLLBACK");f.flags.failRelease=true;
    await expect(f.service.setSubscription(buyer,subscribe)).rejects.toThrow("release failed");expect(f.trace.some(t=>t.sql.startsWith("CREATE"))).toBe(false);
    f.flags.failRelease=false;f.flags.failCommit=true;
    await expect(f.service.setSubscription(buyer,subscribe)).rejects.toThrow("原请求编号");f.flags.failCommit=false;
    expect(await f.service.requestResult(buyer,subscribe)).toMatchObject({status:"recorded"});
    expect(f.all("SELECT * FROM miban_d38_subscriptions")).toHaveLength(1);
  });
  it("merchant主动上新 queues real outbox; D34 lease-factory finite delivery and本人 read/mark complete persistent loop", async () => {
    const f=fixture();await f.service.setSubscription(buyer,subscribe);
    const command={...target,requestId:UUID2};const queued=await f.service.publishNewProduct(actor,command);
    expect(queued).toMatchObject({queued:true,recipients:1});expect(f.all("SELECT order_id,status FROM miban_operation_outbox")).toEqual([{order_id:null,status:"pending"}]);
    expect(await f.service.publishNewProduct(actor,command)).toEqual(queued);expect(f.all("SELECT * FROM miban_operation_outbox")).toHaveLength(1);
    expect(await deliverMibanD38WithD34(f.factory,()=>NOW,10)).toEqual({delivered:1,failed:0,skipped:0});
    const own=await f.messages.messages(buyer,{channelId:"miban-limited"});expect(own).toHaveLength(1);expect(own[0]).toMatchObject({delivery:"inbox_stored",externalDelivery:"not_enabled",readAtMs:null});
    expect(await f.messages.messages({id:30},{channelId:"miban-limited"})).toEqual([]);
    await expect(f.messages.markRead({id:30},{channelId:"miban-limited",notificationId:own[0].id})).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(await f.messages.markRead(buyer,{channelId:"miban-limited",notificationId:own[0].id})).toMatchObject({readAtMs:NOW});
    expect((await f.messages.messages(buyer,{channelId:"miban-limited"}))[0].readAtMs).toBe(NOW);
    expect(await deliverMibanD38WithD34(f.factory,()=>NOW,10)).toEqual({delivered:0,failed:0,skipped:0});
  });
  it("unsubscribe between enqueue/delivery excludes person, sender revoked before replay cannot announce", async () => {
    const f=fixture();await f.service.setSubscription(buyer,subscribe);const command={...target,requestId:UUID2};await f.service.publishNewProduct(actor,command);
    await f.service.setSubscription(buyer,{...subscribe,subscribed:false,requestId:UUID3});
    expect(await deliverMibanD38WithD34(f.factory,()=>NOW,10)).toEqual({delivered:0,failed:0,skipped:1});expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);
    f.run("UPDATE miban_supplier_members SET active=0");
    await expect(f.service.publishNewProduct(actor,command)).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(f.all("SELECT * FROM miban_operation_outbox")).toHaveLength(1);
  });
  it("brand reassigned or merchant deleted still permits only本人 existing original seller unsubscribe", async () => {
    const f=fixture();await f.service.setSubscription(buyer,subscribe);
    f.run("UPDATE miban_supplier_series SET supplier_id=NULL");f.run("DELETE FROM miban_suppliers WHERE id=3");
    expect(await f.service.ownSubscriptions(buyer,{channelId:"miban-limited"})).toMatchObject([{supplierId:"3",supplierName:"原商家资料待核对",subscribed:true}]);
    const cancel={channelId:"miban-limited",supplierId:"3",requestId:UUID2};
    await expect(f.service.cancelOwnSubscription({id:30},cancel)).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(await f.service.cancelOwnSubscription(buyer,cancel)).toMatchObject({supplierId:"3",subscribed:false});
    expect(await f.service.cancelOwnResult(buyer,cancel)).toMatchObject({status:"recorded"});
    expect(await f.service.ownSubscriptions(buyer,{channelId:"miban-limited"})).toEqual([]);
    expect(await f.service.cancelOwnSubscription(buyer,cancel)).toMatchObject({supplierId:"3",subscribed:false});
  });
  it("inbox SQL failure rolls back inserts/event completion and later same event resumes; never fake delivered", async () => {
    const f=fixture();await f.service.setSubscription(buyer,subscribe);await f.service.publishNewProduct(actor,{...target,requestId:UUID2});f.flags.failInbox=true;
    await expect(deliverMibanD38WithD34(f.factory,()=>NOW,10)).rejects.toThrow("isolated inbox failure");
    expect(f.all("SELECT * FROM miban_operation_inbox")).toEqual([]);expect(f.all("SELECT status FROM miban_operation_outbox")).toEqual([{status:"pending"}]);
    f.flags.failInbox=false;expect((await deliverMibanD38WithD34(f.factory,()=>NOW,10)).delivered).toBe(1);
  });
  it("read absent schema fails distinctly without DDL; >500 recipients refuses partial queue", async () => {
    const f=fixture();f.sql.exec("DROP TABLE miban_d38_subscriptions");
    await expect(f.service.subscription(buyer,target)).rejects.toMatchObject({code:"PRECONDITION_FAILED"});expect(f.trace.some(t=>t.sql.startsWith("CREATE"))).toBe(false);
    const g=fixture();for(let i=1000;i<1501;i++)g.run("INSERT INTO miban_d38_subscriptions VALUES('miban-limited',?,'3','1',?,?)",[String(i),NOW,NOW]);
    await expect(g.service.publishNewProduct(actor,{...target,requestId:UUID2})).rejects.toThrow("安全上限");expect(g.all("SELECT * FROM miban_operation_outbox")).toEqual([]);
  });
});
