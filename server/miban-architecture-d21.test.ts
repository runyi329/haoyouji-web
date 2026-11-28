import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createMibanD21Service, freezeMibanD21CancellationPolicyInTransaction, readMibanD21BenefitProgressInTransaction, readMibanD21PolicyInTransaction } from "./miban-architecture-d21";
import { MIBAN_D21_DEFAULT_POLICY, mibanD21AllLinkedOrdersCancelled, mibanD21AssistanceProgress, mibanD21BenefitProgress, mibanD21SavePolicySchema } from "../shared/miban-architecture-d21";

const now = 1795840000000;
const uuid = "5d638291-1ca7-4cbd-845f-32983c59f3f8";
const policyInput = { mode: "merchant_review", assistanceAfterHours: 72, effectiveFromMs: now + 1000, approvalReference: "fixture:paper-approval", buyerExplanation: "审核后按原币退款，超时请求米伴协助", expectedVersion: 0, requestId: uuid };
class SqlHarness {
  role = "super_admin"; member = 1; orderOwner = 1; policies: any[] = []; frozen: any[] = [];
  statements: string[] = []; connections: string[] = []; failDdl = false; missingPolicy = false; failSelect = false;
  orderStatus = "pending"; cases: any[] = [];
  async execute(sql: string, values: any[] = []): Promise<any> {
    this.statements.push(sql);
    if (sql.startsWith("CREATE TABLE")) { if (this.failDdl) throw new Error("ddl unavailable"); return [{ affectedRows: 0 }]; }
    if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE") return [[{ id: values[0], role: this.role }]];
    if (sql.includes("SELECT id,active FROM miban_suppliers")) return [[{ id: values[0], active: 1 }]];
    if (sql.includes("SELECT active FROM miban_supplier_members")) return [[{ active: this.member }]];
    if (sql.includes("FROM miban_orders WHERE id=")) return [[{ id: values[0], userId: this.orderOwner, orderNo: "fixture-order", status: this.orderStatus }]];
    if (sql.includes("FROM miban_supplier_order_scope")) return [[{ supplier_id: 7 }]];
    if (sql.includes("FROM miban_order_sellers")) return [[{ supplier_id: 7, seller_json: { supplierId: 7, source: "order_snapshot", status: "verified", legalName: "fixture seller" } }]];
    if (sql.includes("SELECT version FROM miban_d21_cancellation_policies")) return [[...this.policies].sort((a,b) => b.version-a.version).slice(0,1)];
    if (sql.includes("FROM miban_d21_cancellation_policies")) {
      if (this.missingPolicy) throw Object.assign(new Error("missing"), { code: "ER_NO_SUCH_TABLE" });
      if (this.failSelect) throw new Error("read outage");
      if (sql.includes("approved_by=?")) return [this.policies.filter(row => row.approved_by === values[0] && row.request_id === values[1])];
      return [[...this.policies].sort((a,b) => b.version-a.version)];
    }
    if (sql.startsWith("INSERT INTO miban_d21_cancellation_policies")) { const [version, policy_json, approved_by, request_id, input_hash, response_json, recorded_at_ms] = values; this.policies.push({ version, policy_json, approved_by, request_id, input_hash, response_json, recorded_at_ms }); return [{ affectedRows: 1 }]; }
    if (sql.startsWith("INSERT INTO miban_d21_case_policy_snapshots")) { this.frozen.push(values); return [{ affectedRows: 1 }]; }
    if (sql.includes("FROM miban_aftersale_cases")) return [this.cases];
    if (sql.includes("FROM miban_d21_case_policy_snapshots")) return [[]];
    if (sql.includes("FROM miban_aftersale_events")) return [[{ id: 2, action: "submit" }]];
    if (sql.includes("FROM miban_benefit_usages")) return [[]];
    throw new Error("Unexpected SQL " + sql);
  }
  factory = async () => { this.connections.push("open"); return { execute: this.execute.bind(this), beginTransaction: async () => { this.connections.push("begin"); }, commit: async () => { this.connections.push("commit"); }, rollback: async () => { this.connections.push("rollback"); }, end: async () => { this.connections.push("closed"); } }; };
  service() { return createMibanD21Service({ connection: this.factory, now: () => now }); }
}
describe("D21取消审核安全默认与真实退券关联", () => {
  it("pending不代表待支付，默认只审核，不接受客户端即时取消policy", () => {
    expect(MIBAN_D21_DEFAULT_POLICY.mode).toBe("merchant_review");
    expect(mibanD21SavePolicySchema.safeParse({ ...policyInput, mode: "instant_cancel" }).success).toBe(false);
  });
  it("部分全年月份/整车子单取消不返券，全部取消才满足一次恢复predicate", () => {
    expect(mibanD21AllLinkedOrdersCancelled([{status:"cancelled"},{status:"pending"}])).toBe(false);
    expect(mibanD21AllLinkedOrdersCancelled(Array.from({length:12},()=>({status:"cancelled"})))).toBe(true);
    expect(mibanD21AllLinkedOrdersCancelled([])).toBe(false);
    expect(mibanD21AllLinkedOrdersCancelled([{status:"refunded"}])).toBe(false);
  });
  it("超出协助阈值仅提示，平台已介入/终局不再次标超时", () => {
    expect(mibanD21AssistanceProgress("pending", now - 49*3600000, MIBAN_D21_DEFAULT_POLICY, now).overdue).toBe(true);
    expect(mibanD21AssistanceProgress("escalated", now - 49*3600000, MIBAN_D21_DEFAULT_POLICY, now).overdue).toBe(false);
    expect(mibanD21AssistanceProgress("pending", null, MIBAN_D21_DEFAULT_POLICY, now).assistanceAtMs).toBeNull();
  });
  it("已返券不延长原日期，关联不明或伪已恢复返回unknown不泄露关联订单", () => {
    const input = { usageId:"9007199254740993",name:"fixture券",restored:true,originalEnds:"2025-01-01",buyerId:"1",verifiedAssociation:true,linkedOrders:[{orderId:"9",orderNo:"fixture",status:"cancelled",ownerId:"1"}] };
    expect(mibanD21BenefitProgress(input)).toMatchObject({state:"restored",originalEnds:"2025-01-01"});
    expect(mibanD21BenefitProgress({...input,linkedOrders:[{...input.linkedOrders[0],status:"pending"}]}).state).toBe("unknown");
    expect(mibanD21BenefitProgress({...input,verifiedAssociation:false}).linkedOrders).toEqual([]);
  });
  it("读policy遇缺表显式审核默认，不做DDL，SQL故障不能冒充default", async () => {
    const h = new SqlHarness(); h.missingPolicy = true;
    expect(await readMibanD21PolicyInTransaction(h)).toEqual(MIBAN_D21_DEFAULT_POLICY);
    expect(h.statements.some(s => s.startsWith("CREATE"))).toBe(false);
    h.missingPolicy=false; h.failSelect=true;
    await expect(readMibanD21PolicyInTransaction(h)).rejects.toThrow("read outage");
  });
  it("非当前超级管理员不得policy准备DDL，ctx旧role无效", async () => {
    const h = new SqlHarness(); h.role = "user";
    await expect(h.service().savePolicy({id:9,role:"super_admin"} as any, policyInput)).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(h.statements.some(s=>s.startsWith("CREATE"))).toBe(false);
  });
  it("真实policy保存版本与epoch时间、原UUID同摘要幂等及当前撤权重放拒绝", async () => {
    const h = new SqlHarness(), service=h.service();
    const saved=await service.savePolicy({id:9},policyInput);
    expect(saved).toMatchObject({version:1,source:"approved_record",recordedAtMs:now,approvedBy:"9"});
    expect(h.connections.slice(0,4)).toEqual(["open","begin","commit","closed"]);
    const ddlPosition=h.statements.findIndex(s=>s.startsWith("CREATE"));
    expect(ddlPosition).toBeGreaterThan(0);
    expect(await service.savePolicy({id:9},policyInput)).toEqual(saved);
    const beforeRead=h.statements.length;
    expect(await service.policyResult({id:9},{requestId:uuid})).toEqual({state:"recorded",policy:saved});
    expect(h.statements.slice(beforeRead).every(s=>s.startsWith("SELECT"))).toBe(true);
    expect(h.policies).toHaveLength(1);
    await expect(service.savePolicy({id:9},{...policyInput,assistanceAfterHours:50})).rejects.toMatchObject({code:"CONFLICT"});
    h.role="user"; await expect(service.savePolicy({id:9},policyInput)).rejects.toMatchObject({code:"FORBIDDEN"});
    await expect(service.policyResult({id:9},{requestId:uuid})).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(h.policies).toHaveLength(1);
  });
  it("政策不能追溯覆盖旧申请，未来版本在生效前使用审核默认", async () => {
    const h=new SqlHarness();
    await expect(h.service().savePolicy({id:9},{...policyInput,effectiveFromMs:now-1})).rejects.toMatchObject({code:"BAD_REQUEST"});
    await h.service().savePolicy({id:9},policyInput);
    expect((await readMibanD21PolicyInTransaction(h,now)).source).toBe("review_default");
    expect((await readMibanD21PolicyInTransaction(h,now+1000)).version).toBe(1);
  });
  it("现案件同executor冻结规则，未开第二事务也未执行退款/回库", async () => {
    const h=new SqlHarness(); await freezeMibanD21CancellationPolicyInTransaction(h,{caseId:2,orderId:3,buyerId:1},now);
    expect(h.frozen[0]).toEqual([2,3,1,JSON.stringify(MIBAN_D21_DEFAULT_POLICY),now]);
    expect(h.connections).toEqual([]);
    expect(h.statements.some(s=>/miban_orders SET|af_manual_balances|miban_limited_sku_state/.test(s))).toBe(false);
  });
  it("detail读取当前本人归属，拒绝跨买家、停用成员和跨商家", async () => {
    const h=new SqlHarness(); h.role="user";
    await expect(h.service().detail({id:2},{orderId:"3"})).rejects.toMatchObject({code:"FORBIDDEN"});
    h.member=0; await expect(h.service().detail({id:2},{orderId:"3",supplierId:7})).rejects.toMatchObject({code:"FORBIDDEN"});
    h.member=1; await expect(h.service().detail({id:2},{orderId:"3",supplierId:8})).rejects.toMatchObject({code:"FORBIDDEN"});
  });
  it("历史DATETIME不猜epoch，不产生假超时，读取无建表/资金副作用", async () => {
    const h=new SqlHarness(); h.role="user"; h.cases=[{id:2,order_no:"fixture-order",order_id:3,user_id:1,type:"refund",status:"pending",refund_status:"pending",version:1}];
    const detail=await h.service().detail({id:1},{orderId:"3"});
    expect(detail.orderStatus).toBe("pending");
    expect(detail.cases[0]).toMatchObject({requestedAtMs:null,assistanceAtMs:null,overdue:false});
    expect(h.statements.every(s=>s.startsWith("SELECT"))).toBe(true);
  });
  it("原核销关联digest不匹配不宣称返券并保留大ID字符串", async () => {
    const usages = [{id:"9007199254740993",usage_id_text:"9007199254740993",restored:0,snapshot_json:{rule:{name:"fixture券",ends:"2027-01-01"},orders:[{orderId:4,totalCents:100}]}}];
    const execute=async (sql:string) => sql.includes("FROM miban_benefit_usages")?[usages]:[[{order_id:4,total_cents:101,status:"cancelled",userId:1,orderNo:"fixture"}]];
    const progress=await readMibanD21BenefitProgressInTransaction({execute},1,"4");
    expect(progress[0]).toMatchObject({usageId:"9007199254740993",state:"unknown",linkedOrders:[]});
    expect(createHash("sha256").update(JSON.stringify(usages[0].snapshot_json.orders)).digest("hex")).toHaveLength(64);
  });
  it("D21源代码不调用钱包退款或自动后台服务，接线改复用原服务", () => {
    const source=readFileSync(new URL("./miban-architecture-d21.ts",import.meta.url),"utf8");
    expect(source).not.toMatch(/cancelMibanOrderWithWalletRefund\(|creditMibanAftersaleNativeAssetInTransaction\(|setInterval\(/);
    expect(source).toContain("readCurrentMibanActor(db, actor)");
  });
});
