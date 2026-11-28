import { afterEach, describe, expect, it, vi } from "vitest";
const external = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("D33_REAL_DB_FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: external.forbidden, getDbConnection: external.forbidden, getDb: external.forbidden, setCurrentIsGuest: () => {} }));
import { Phase3HelperFixture, helperNow, helperUuid } from "./miban-platform-phase3-helper-fixture";
import { createD33ReviewService } from "./miban-architecture-d33-review";
import { createD33ReviewRouter } from "./miban-architecture-d33-router";
import { d33ReviewMigrationPlan } from "./miban-architecture-d33-schema";
import { d33SubmitInput } from "../shared/miban-architecture-d33-review";
class D33Fixture extends Phase3HelperFixture {
  constructor() {
    super();
    this.sql.exec(`
      ALTER TABLE miban_suppliers ADD COLUMN name TEXT DEFAULT 'fiction-only supplier';
      ALTER TABLE miban_supplier_members ADD COLUMN id TEXT;
      UPDATE miban_supplier_members SET id='3301';
      CREATE TABLE miban_d10_exit_plans(supplier_id TEXT,version INTEGER,plan_json TEXT,stopped_at_ms INTEGER,updated_at_ms INTEGER);
      CREATE TABLE miban_d11_member_capabilities(supplier_id TEXT,user_id TEXT,member_id TEXT,version TEXT,responsibility TEXT,job_title TEXT,capabilities_json TEXT,updated_at_ms INTEGER);
      INSERT INTO miban_d11_member_capabilities VALUES('3','2','3301','1','employee','虚构售后责任岗','{"fulfillment":false,"aftersale":true,"editBasics":false,"inventory":false,"export":false,"financeConfirm":false,"fullAddress":false}',1795824000000);
      CREATE TABLE miban_reviews(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT,order_no TEXT,user_id INTEGER,product_key TEXT,sku_id TEXT,supplier_id TEXT,line_key TEXT,source_hash TEXT,target_json TEXT,rating INTEGER,content TEXT,images TEXT,is_anonymous INTEGER,created_at_ms INTEGER,createdAt TEXT DEFAULT '2026-11-28T00:00:00Z',UNIQUE(order_id,line_key));
      CREATE TABLE miban_d33_review_entries(id TEXT PRIMARY KEY,review_id TEXT,actor_id INTEGER,kind TEXT,content TEXT,request_id TEXT,created_at_ms INTEGER,UNIQUE(actor_id,request_id));
      CREATE TABLE miban_d33_review_requests(actor_id INTEGER,request_id TEXT,action TEXT,order_id TEXT,review_id TEXT,input_hash TEXT,response_json TEXT,created_at_ms INTEGER,UNIQUE(actor_id,request_id));
      UPDATE miban_orders SET status='delivered';
    `);
    const raw = JSON.parse(this.all("SELECT ingredients FROM miban_orders")[0].ingredients);
    raw[0].name = "虚构测试非梨商品"; raw[0].skuName = "原成交规格";
    this.run("UPDATE miban_orders SET ingredients=?", [JSON.stringify(raw)]);
  }
}
const active: D33Fixture[] = [];
afterEach(() => { active.splice(0).forEach(f=>f.close()); expect(external.forbidden).not.toHaveBeenCalled(); vi.clearAllMocks(); });
async function fixture(two = false) {
  const f = new D33Fixture(); active.push(f);
  if (two) {
    const raw = JSON.parse(f.all("SELECT ingredients FROM miban_orders")[0].ingredients);
    raw[0].lineTotalCny = "3";
    raw.push({ ...raw[0], productKey: "d33-fiction-second", skuId: "d33-sku-second", name: "虚构第二商品", skuName: "第二规格", lineTotalCny: "6", quantity: 1 });
    f.run("UPDATE miban_orders SET ingredients=?", [JSON.stringify(raw)]);
  }
  expect((await f.capture()).verified).toBe(true);
  const service = createD33ReviewService({ connection: async()=>f, now:()=>helperNow+123 });
  const input = (n=1, extra:any={}) => ({ orderId:"10", lineKey:f.lineKey, requestId:helperUuid(n), rating:1, content:"虚构低星反馈不能删除", isAnonymous:true, ...extra });
  return { f, service, input };
}
describe("D33真实冻结行评价与只追加持久化",()=>{
  it("真实非梨商品/SKU从同executor证据写入，匿名最小字段，18位原币与长entry完全不改",async()=>{
    const { f,service,input }=await fixture();
    const fundingBefore=f.all("SELECT * FROM ai_wallet_asset_entries"), ordersBefore=f.all("SELECT * FROM miban_orders");
    const start=f.trace.length, receipt=await service.submit({id:1,role:"super_admin"},input());
    expect(receipt.target.productKey).toBe(f.productKey); expect(receipt.target.productKey).not.toBe("tiangui-pear"); expect(receipt.reviewId).toEqual(expect.any(String));
    const list=await service.list({productKey:f.productKey});
    expect(list.total).toBe(1); expect(list.avgRating).toBe(1); expect(list.reviews[0].userName).toBe("匿名用户");
    expect(Object.keys(list.reviews[0]).sort()).toEqual(["attribution","content","createdAtMs","entries","id","isAnonymous","rating","target","userName"].sort());
    expect(JSON.stringify(list)).not.toMatch(/userId|orderNo|supplierId|sourceHash|actorId|paymentEntryId|receiver/);
    expect(f.all("SELECT * FROM ai_wallet_asset_entries")).toEqual(fundingBefore); expect(f.all("SELECT * FROM miban_orders")).toEqual(ordersBefore);
    expect(f.trace.slice(start).every(t=>t.inTransaction&&t.executor===f)).toBe(true);
    expect(f.trace.slice(start).some(t=>/CREATE|ALTER|DELETE/.test(t.sql))).toBe(false);
    expect(f.all("SELECT created_at_ms FROM miban_reviews")[0].created_at_ms).toBe(helperNow+123);
  });
  it("多冻结商品行分别评价，同一行不能用新UUID覆盖",async()=>{
    const {service,input}=await fixture(true); const targets=await service.targets({id:1},{orderId:"10"}); expect(targets.targets).toHaveLength(2);
    await service.submit({id:1},input()); await service.submit({id:1},input(2,{lineKey:targets.targets[1].lineKey,rating:5}));
    expect((await service.targets({id:1},{orderId:"10"})).reviews).toHaveLength(2);
    await expect(service.submit({id:1},input(3,{rating:5}))).rejects.toMatchObject({code:"CONFLICT"});
  });
  it("同UUID返原回执不新增，输入变更拒绝",async()=>{
    const {f,service,input}=await fixture(); const i=input(), one=await service.submit({id:1},i); expect(await service.submit({id:1},i)).toEqual(one);
    expect(f.all("SELECT * FROM miban_reviews")).toHaveLength(1); expect(f.all("SELECT * FROM miban_d33_review_requests")).toHaveLength(1);
    await expect(service.submit({id:1},{...i,rating:5})).rejects.toMatchObject({code:"CONFLICT"});
    expect((await service.result({id:1},{requestId:i.requestId})).status).toBe("confirmed");
  });
  it("重放前仍核当前本人及订单归属，不能信ctx超级管理员",async()=>{
    const {f,service,input}=await fixture(); const i=input(); await service.submit({id:1},i);
    f.run("UPDATE miban_orders SET userId=9"); await expect(service.submit({id:1,role:"super_admin"},i)).rejects.toMatchObject({code:"NOT_FOUND"});
    await expect(service.result({id:1},{requestId:i.requestId})).rejects.toMatchObject({code:"NOT_FOUND"});
  });
  it("已撤销账号即使ctx旧角色仍不能读取或重放",async()=>{
    const {f,service,input}=await fixture(); const i=input(); await service.submit({id:1},i); f.run("DELETE FROM users WHERE id=1");
    await expect(service.submit({id:1,role:"super_admin"},i)).rejects.toMatchObject({code:"FORBIDDEN"});
    await expect(service.targets({id:1},{orderId:"10"})).rejects.toMatchObject({code:"FORBIDDEN"});
  });
  it.each(["shipped","pending","cancelled"])("非已收货%s拒绝写入",async status=>{
    const {f,service,input}=await fixture(); f.run("UPDATE miban_orders SET status=?",[status]);
    await expect(service.submit({id:1},input())).rejects.toMatchObject({code:"PRECONDITION_FAILED"}); expect(f.all("SELECT * FROM miban_reviews")).toHaveLength(0);
  });
  it("不能评价他人订单或伪造商品行",async()=>{
    const {service,input}=await fixture(); await expect(service.submit({id:2,role:"super_admin"},input())).rejects.toMatchObject({code:"NOT_FOUND"});
    await expect(service.submit({id:1},input(2,{lineKey:"0000:tiangui-pear:fake"}))).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(()=>d33SubmitInput.parse({...input(),productKey:"tiangui-pear"})).toThrow(); expect(()=>d33SubmitInput.parse({...input(),images:["old-img"]})).toThrow();
  });
  it("缺冻结证据只标历史不可评，不造归属，SQL读取失败不冒充历史或0",async()=>{
    const {f,service,input}=await fixture(); f.run("DELETE FROM miban_order_financial_evidence");
    const t=await service.targets({id:1},{orderId:"10"}); expect(t.eligibility).toBe("historical_unverified"); expect(t.targets).toHaveLength(0);
    await expect(service.submit({id:1},input())).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
    f.failSource="miban_order_sellers"; await expect(service.list({productKey:f.productKey})).resolves.toMatchObject({total:0,avgRating:null});
    // Missing proof short-circuits before sellers: now a genuine review table read failure.
    f.failSource="miban_reviews"; await expect(service.list({productKey:f.productKey})).rejects.toThrow("fiction-only SQL failure");
  });
  it.each(["miban_order_wallet_payments","miban_order_sellers","ai_wallet_asset_entries"])("真实来源%s失败阻断写入且无副作用",async source=>{
    const {f,service,input}=await fixture(); f.failSource=source;
    await expect(service.submit({id:1},input())).rejects.toThrow("fiction-only SQL failure"); expect(f.all("SELECT * FROM miban_reviews")).toHaveLength(0);
  });
  it("历史默认梨标记不归属商品评分，只读保留无图片和身份泄露",async()=>{
    const {f,service}=await fixture(); f.run("INSERT INTO miban_reviews(order_id,order_no,user_id,product_key,rating,content,images,is_anonymous) VALUES('10','private-order',1,'tiangui-pear',1,'旧低星原文','[\"old-private-image\"]',1)");
    const history=await service.historical({}); expect(history.reviews).toHaveLength(1); expect(history.reviews[0].target).toBeNull(); expect(history.reviews[0].attribution).toBe("historical_unverified");
    expect(JSON.stringify(history)).not.toMatch(/private-order|old-private-image|productKey/); expect((await service.list({productKey:"tiangui-pear"})).total).toBe(0);
    await expect(service.append({id:2},{reviewId:"1",requestId:helperUuid(5),content:"回复"},"merchant_reply")).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
  });
  it("商家回复和本人追加真实入库不改原评，冷读公开时间线",async()=>{
    const {f,service,input}=await fixture(); const r=await service.submit({id:1},input()), original=f.all("SELECT * FROM miban_reviews");
    const reply={reviewId:r.reviewId,requestId:helperUuid(2),content:"商家处理说明"}; const a=await service.append({id:2},reply,"merchant_reply");
    expect(await service.append({id:2},reply,"merchant_reply")).toEqual(a);
    await service.append({id:1},{reviewId:r.reviewId,requestId:helperUuid(3),content:"买家后续体验"},"buyer_followup");
    expect(f.all("SELECT * FROM miban_reviews")).toEqual(original);
    const cold=createD33ReviewService({connection:async()=>f}); const list=await cold.list({productKey:f.productKey});
    expect(list.reviews[0].entries.map(e=>e.kind)).toEqual(expect.arrayContaining(["merchant_reply","buyer_followup"])); expect(list.reviews[0].rating).toBe(1);
    expect(JSON.stringify(list.reviews[0].entries)).not.toMatch(/actorId|requestId/);
  });
  it("不是活动商家成员的平台超级管理员不能冒充商家回复",async()=>{
    const {service,input}=await fixture(); const r=await service.submit({id:1},input());
    await expect(service.append({id:9,role:"super_admin"},{reviewId:r.reviewId,requestId:helperUuid(2),content:"冒充回复"},"merchant_reply")).rejects.toMatchObject({code:"FORBIDDEN"});
  });
  it("撤成员或停商家后原回复UUID重放与回执核对均重新拒绝",async()=>{
    const {f,service,input}=await fixture(); const r=await service.submit({id:1},input()); const i={reviewId:r.reviewId,requestId:helperUuid(2),content:"回复"}; await service.append({id:2},i,"merchant_reply");
    f.run("UPDATE miban_supplier_members SET active=0"); await expect(service.append({id:2,role:"super_admin"},i,"merchant_reply")).rejects.toMatchObject({code:"FORBIDDEN"}); await expect(service.result({id:2},{requestId:i.requestId})).rejects.toMatchObject({code:"FORBIDDEN"});
    f.run("UPDATE miban_supplier_members SET active=1"); f.run("UPDATE miban_suppliers SET active=0"); await expect(service.append({id:2},i,"merchant_reply")).rejects.toMatchObject({code:"FORBIDDEN"});
  });
  it("跨商家和非本人追加拒绝，source摘要改变不能重放",async()=>{
    const {f,service,input}=await fixture(); const r=await service.submit({id:1},input());
    await expect(service.append({id:9},{reviewId:r.reviewId,requestId:helperUuid(2),content:"追加"},"buyer_followup")).rejects.toMatchObject({code:"FORBIDDEN"});
    f.run("UPDATE miban_supplier_members SET supplier_id='4'"); await expect(service.supplierInbox({id:2},{supplierId:"3"})).rejects.toMatchObject({code:"FORBIDDEN"});
    f.run("UPDATE miban_order_sellers SET supplier_id='4'"); await expect(service.submit({id:1},input())).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
  });
  it("请求回执晚失败使原评/追加整事务回滚",async()=>{
    const {f,service,input}=await fixture(); f.failSource="INSERT INTO miban_d33_review_requests";
    await expect(service.submit({id:1},input())).rejects.toThrow(); expect(f.all("SELECT * FROM miban_reviews")).toHaveLength(0);
    f.failSource=""; const r=await service.submit({id:1},input()); f.failSource="INSERT INTO miban_d33_review_requests";
    await expect(service.append({id:2},{reviewId:r.reviewId,requestId:helperUuid(2),content:"回复"},"merchant_reply")).rejects.toThrow(); expect(f.all("SELECT * FROM miban_d33_review_entries")).toHaveLength(0);
  });
  it("读接口全SELECT/无DDL且rollback/release，缺表与统计失败明确不可用",async()=>{
    const {f,service}=await fixture(); const start=f.trace.length;
    await service.targets({id:1},{orderId:"10"}); await service.list({productKey:f.productKey}); await service.historical({}); await service.supplierInbox({id:2},{supplierId:"3"});
    expect(f.trace.slice(start).every(t=>t.sql.startsWith("SELECT")&&t.inTransaction)).toBe(true); expect(f.lifecycle.slice(-2)).toEqual(["ROLLBACK","RELEASE"]);
    f.failSource="AVG(rating)"; await expect(service.list({productKey:f.productKey})).rejects.toThrow();
    f.failSource=""; f.sql.exec("DROP TABLE miban_reviews"); await expect(service.list({productKey:f.productKey})).rejects.toMatchObject({code:"ER_NO_SUCH_TABLE"});
  });
  it("真实身份代入guard先于私有DB，公众读故障明确错误无假0",async()=>{
    const {f}=await fixture(); const router=createD33ReviewRouter({connection:async()=>f});
    await expect(router.createCaller({user:{id:1},realUser:{id:9},isViewingAs:true} as any).targets({orderId:"10"})).rejects.toMatchObject({code:"FORBIDDEN"});
    f.failSource="miban_reviews"; await expect(router.createCaller({user:null} as any).list({productKey:f.productKey})).rejects.toMatchObject({code:"INTERNAL_SERVER_ERROR"});
    expect(Object.keys(router._def.procedures)).not.toContain("delete"); expect(Object.keys(router._def.procedures)).not.toContain("update");
  });
  it("数据库不可用明确失败，未知原请求不能标可靠回滚",async()=>{
    const unavailable=createD33ReviewService({connection:async()=>null}); await expect(unavailable.list({productKey:"d33"})).rejects.toMatchObject({code:"INTERNAL_SERVER_ERROR"});
    const {service}=await fixture(); expect(await service.result({id:1},{requestId:helperUuid(99)})).toMatchObject({status:"not_found"});
  });
  it("提交已持久但响应丢失不换编号，只读原UUID可核对冷回执",async()=>{
    const {f,service,input}=await fixture(); const commit=f.commit.bind(f);
    f.commit=async()=>{await commit();throw new Error("fiction-only lost commit response");};
    const i=input(); await expect(service.submit({id:1},i)).rejects.toThrow("事务状态不可确认");
    expect(f.all("SELECT * FROM miban_reviews")).toHaveLength(1);
    f.commit=commit; expect(await service.result({id:1},{requestId:i.requestId})).toMatchObject({status:"confirmed",receipt:{requestId:i.requestId}});
    expect(await service.submit({id:1},i)).toMatchObject({requestId:i.requestId}); expect(f.all("SELECT * FROM miban_reviews")).toHaveLength(1);
  });
  it("回执核对先锁本人授权订单，再锁请求；不会逆转原写命令锁序",async()=>{
    const {f,service,input}=await fixture(); const i=input();await service.submit({id:1},i);const start=f.trace.length;
    await service.result({id:1},{requestId:i.requestId}); const trace=f.trace.slice(start);
    const order=trace.findIndex(t=>t.sql.includes("FROM miban_orders")&&t.sql.includes("FOR UPDATE"));
    const request=trace.findIndex(t=>t.sql.includes("FROM miban_d33_review_requests")&&t.sql.includes("FOR UPDATE"));
    expect(order).toBeGreaterThanOrEqual(0); expect(request).toBeGreaterThan(order);
  });
});
describe("D33唯一约束离线兼容计划，不运行DDL",()=>{
  it("初始化的整单唯一转换为逐行唯一，无旧行回填或删除",()=>{
    const plan=d33ReviewMigrationPlan(["id","order_id"],[{Key_name:"uq_order_review",Non_unique:0,Seq_in_index:1,Column_name:"order_id"}],0,64);
    expect(plan.sql).toContain("ALTER TABLE miban_reviews DROP INDEX `uq_order_review`"); expect(plan.sql).toContain("ALTER TABLE miban_reviews ADD UNIQUE KEY uq_d33_order_line (order_id,line_key)");
    expect(plan.sql.join(" ")).not.toMatch(/UPDATE |DELETE |DROP TABLE/); expect(plan.historicalPolicy).toContain("no auto-attribution");
  });
  it("schema无唯一也补约束，已规范结构不重复ALTER，重复未知拒绝",()=>{
    const columns=["line_key","sku_id","supplier_id","source_hash","target_json","created_at_ms"];
    expect(d33ReviewMigrationPlan(columns,[],0,64).sql).toContain("ALTER TABLE miban_reviews ADD UNIQUE KEY uq_d33_order_line (order_id,line_key)");
    const indexes=[{Key_name:"uq_d33_order_line",Non_unique:0,Seq_in_index:1,Column_name:"order_id"},{Key_name:"uq_d33_order_line",Non_unique:0,Seq_in_index:2,Column_name:"line_key"}];
    expect(d33ReviewMigrationPlan(columns,indexes,0,80).sql.every(s=>!s.startsWith("ALTER"))).toBe(true); expect(()=>d33ReviewMigrationPlan(columns,indexes,1,80)).toThrow();
    expect(d33ReviewMigrationPlan(columns,indexes,0,64).sql).toContain("ALTER TABLE miban_reviews MODIFY COLUMN product_key VARCHAR(80) NOT NULL");
    expect(()=>d33ReviewMigrationPlan(columns,indexes,0,NaN)).toThrow();
  });
});
