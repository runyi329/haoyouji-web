import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import net from "node:net";
import tls from "node:tls";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "A_FIX_ISOLATED_ONLY" } }));
vi.mock("./db", () => ({
  getDbTransactionConnection: () => { throw new Error("A_FIX_DEFAULT_DB_FORBIDDEN"); },
  getDbConnection: () => { throw new Error("A_FIX_DEFAULT_DB_FORBIDDEN"); },
  getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {},
}));
import { createMibanSettlementService, snapshotMibanSettlementInTransaction, syncMibanSettlementInTransaction, type SettlementConnection } from "./miban-settlement";

const NOW = Date.parse("2026-11-28T10:00:00Z");
const ADMIN = { id: 99, role: "super_admin" }, MERCHANT = { id: 10, role: "parent" };
const UUID = "abcdef01-1234-4234-8234-123456789abc";
const RULE = { feeRate: "0.02", feeBase: "net_native_received" as const, discountBearer: "supplier" as const, discountTreatment: "included_in_sale_price_no_extra_payable" as const, settlementTrigger: "payment_saved" as const, delayDays: 0, contractReference: "A_FIX_SYNTHETIC_CONTRACT", note: "显式虚构合同，非业务默认" };
// Simulate a JSON column returning a parsed object with different recursive key order.
// Arrays and scalar values are untouched; no business SQL branch is mocked.
function reorderKeys(value: any): any {
  if (Array.isArray(value)) return value.map(reorderKeys);
  if (value !== null && typeof value === "object") {
    const out = Object.create(null);
    for (const key of Object.keys(value).sort().reverse()) out[key] = reorderKeys(value[key]);
    return out;
  }
  return value;
}
function fixture() {
  const sql = new DatabaseSync(":memory:");
  // Fixture-only support for authoritative TIMESTAMP epoch aliases, preserving old date assertions.
  sql.function("UNIX_TIMESTAMP", (value: string | null) => value == null ? null : Date.parse(value.includes("T") ? value : value.replace(" ", "T") + "Z") / 1000);
  sql.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);
    CREATE TABLE miban_suppliers(id INTEGER PRIMARY KEY,active INTEGER);
    CREATE TABLE miban_supplier_members(supplier_id INTEGER,user_id INTEGER,active INTEGER);
    CREATE TABLE miban_orders(id INTEGER PRIMARY KEY,orderNo TEXT,userId INTEGER,ingredients TEXT,totalPrice TEXT,status TEXT,createdAt TEXT,confirmedAt TEXT);
    CREATE TABLE miban_order_sellers(order_id INTEGER,supplier_id INTEGER,seller_json TEXT);
    CREATE TABLE miban_supplier_order_scope(order_id INTEGER,supplier_id INTEGER,source TEXT);
    CREATE TABLE miban_order_wallet_payments(id INTEGER PRIMARY KEY,order_id INTEGER,user_id INTEGER,asset_code TEXT,amount TEXT,price_cny TEXT,price_usdt TEXT,cny_value TEXT,quoted_at TEXT,created_at TEXT,payment_entry_id TEXT,refunded INTEGER,refund_entry_id TEXT,refunded_at TEXT);
    CREATE TABLE miban_aftersale_cases(id INTEGER,order_id INTEGER,status TEXT,refund_status TEXT,user_id INTEGER,order_no TEXT,wallet_payments_json TEXT);
    CREATE TABLE miban_aftersale_requests(id INTEGER,order_id INTEGER,status TEXT);
    CREATE TABLE miban_benefit_usages(id INTEGER,storefront TEXT,user_id INTEGER,rule_id TEXT,snapshot_json TEXT);
    CREATE TABLE miban_benefit_usage_orders(storefront TEXT,usage_id INTEGER,user_id INTEGER,order_id INTEGER,total_cents TEXT);
    CREATE TABLE miban_settlement_rules(supplier_id INTEGER,version INTEGER,rule_json TEXT,saved_at INTEGER,order_cutoff INTEGER,actor_id INTEGER);
    CREATE TABLE miban_settlement_ledgers(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id INTEGER UNIQUE,supplier_id INTEGER,version INTEGER,snapshot_json TEXT,state_json TEXT,external_payment_json TEXT,review_flag_json TEXT,created_at INTEGER,updated_at INTEGER);
    CREATE TABLE miban_settlement_events(id INTEGER PRIMARY KEY AUTOINCREMENT,event_key TEXT UNIQUE,ledger_id INTEGER,supplier_id INTEGER,actor_id INTEGER,action TEXT,input_hash TEXT,before_json TEXT,after_json TEXT,response_json TEXT,evidence_reference TEXT,note TEXT,created_at INTEGER);
    INSERT INTO users VALUES(99,'super_admin'),(10,'parent'),(50,'parent');
    INSERT INTO miban_suppliers VALUES(1,1);
    INSERT INTO miban_supplier_members VALUES(1,10,1);
  `);
  const run = (s: string, p: any[] = []) => sql.prepare(s).run(...p);
  const all = (s: string, p: any[] = []): any[] => sql.prepare(s).all(...p);
  run("INSERT INTO miban_orders VALUES(?,?,?,?,?,?,?,?)", [100,"A-FIX-100",50,JSON.stringify([{benefitSnapshot:{storefront:"miban-limited",originalCny:120,paidCny:100,savedCny:20,ruleId:"benefit-1"}}]),"100","packing","2026-11-28 09:00:00",null]);
  run("INSERT INTO miban_order_sellers VALUES(?,?,?)", [100,1,JSON.stringify({supplierId:1,legalName:"A_FIX_SYNTHETIC_SELLER",entityType:"company",profileVersion:1,source:"order_snapshot",status:"verified"})]);
  run("INSERT INTO miban_supplier_order_scope VALUES(?,?,?)", [100,1,"new_order"]);
  run("INSERT INTO miban_order_wallet_payments VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [1,100,50,"CNY","100","1","0.14","100","2026-11-28T08:59:00Z","2026-11-28 09:00:00","9007199254740993",0,null,null]);
  run("INSERT INTO miban_settlement_rules VALUES(?,?,?,?,?,?)", [1,1,JSON.stringify(RULE),Date.parse("2026-11-28T08:00:00Z"),99,99]);
  const benefit = { rule: { id: "benefit-1", evidence: { reference: "ORIGINAL", native: "9007199254740993.123456789012345678", sequence: ["first","second"], nullable: null } }, orders: [{orderId:100,totalCents:10000}] };
  run("INSERT INTO miban_benefit_usages VALUES(?,?,?,?,?)", [1,"miban-limited",50,"benefit-1",JSON.stringify(benefit)]);
  run("INSERT INTO miban_benefit_usage_orders VALUES(?,?,?,?,?)", ["miban-limited",1,50,100,"10000"]);
  const trace: string[] = [];
  let reorder = false, wrappedMissing = false;
  const factory = async (): Promise<SettlementConnection> => ({
    async beginTransaction() { trace.push("BEGIN"); sql.exec("BEGIN"); },
    async commit() { trace.push("COMMIT"); sql.exec("COMMIT"); },
    async rollback() { trace.push("ROLLBACK"); sql.exec("ROLLBACK"); },
    release() { trace.push("RELEASE"); },
    async execute(original, p = []) {
      trace.push(original);
      if (/^CREATE /i.test(original)) throw new Error("A_FIX_DDL_FORBIDDEN_IN_HOOK");
      const translated = original.replace(/\s+FOR (?:UPDATE|SHARE)\b/g, "");
      try {
        if (/^SELECT /i.test(translated)) {
          const result = all(translated, p);
          if (reorder) for (const row of result) for (const key of Object.keys(row)) {
            if (key.endsWith("_json") && row[key] !== null) row[key] = reorderKeys(JSON.parse(row[key]));
          }
          return [result, []];
        }
        const result = run(translated, p);
        return [{affectedRows: Number(result.changes), insertId: Number(result.lastInsertRowid)}, []];
      } catch (e: any) {
        if (e.message.includes("no such table")) {
          if (wrappedMissing) throw Object.assign(new Error("A_FIX_WRAPPED_TABLE_ERROR"), {cause:{code:"ER_NO_SUCH_TABLE"}});
          e.code = "ER_NO_SUCH_TABLE";
        }
        throw e;
      }
    },
  });
  async function physical<T>(work: (db: SettlementConnection) => Promise<T>) {
    const db = await factory(); await db.beginTransaction();
    try { const out = await work(db); await db.commit(); return out; }
    catch (e) { await db.rollback(); throw e; } finally { db.release?.(); }
  }
  const svc = createMibanSettlementService({connection:factory,ensureInfrastructure:async()=>{},now:()=>NOW});
  const snap = () => physical(db => snapshotMibanSettlementInTransaction(db,100,50));
  const sync = (key = "A_FIX_SYNC") => physical(db => syncMibanSettlementInTransaction(db,100,99,key));
  const paymentInput = {id:1,expectedVersion:1,requestId:UUID,evidenceReference:"A_FIX_EXTERNAL_ONLY",note:"非系统打款，未经渠道到账核验",paidAt:"2026-11-28T09:30:00Z",assets:[{assetCode:"CNY",amount:"98"}]};
  const register = (patch: Record<string, unknown> = {}) => svc.adminRegisterExternalPayment(ADMIN,{...paymentInput,...patch} as any);
  const refund = () => { run("UPDATE miban_order_wallet_payments SET refunded=1,refund_entry_id='9007199254740995',refunded_at='2026-11-28 09:40:00'"); run("UPDATE miban_orders SET status='cancelled'"); };
  const snapshot = () => JSON.parse(all("SELECT snapshot_json FROM miban_settlement_ledgers")[0].snapshot_json);
  const mutateSnapshot = (change: (s: any) => void) => { const s = snapshot(); change(s); run("UPDATE miban_settlement_ledgers SET snapshot_json=?",[JSON.stringify(s)]); };
  return {sql,run,all,trace,svc,snap,sync,register,paymentInput,refund,snapshot,mutateSnapshot,reorder:()=>{reorder=true;},wrappedMissing:()=>{wrappedMissing=true;}};
}
let f: ReturnType<typeof fixture>;
beforeEach(() => {
  process.env.NETWORK_FAIL_CLOSED = "1"; delete process.env.DATABASE_URL; delete process.env.DEV_BYPASS_AUTH;
  const blocked = () => { throw new Error("A_FIX_NETWORK_FORBIDDEN"); };
  vi.spyOn(net,"connect").mockImplementation(blocked);
  vi.spyOn(net,"createConnection").mockImplementation(blocked);
  vi.spyOn(tls,"connect").mockImplementation(blocked);
  vi.stubGlobal("fetch",blocked); vi.spyOn(Date,"now").mockReturnValue(NOW); f=fixture();
});
afterEach(() => { f.sql.close(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("A-fix 旧争议来源失败关闭", () => {
  it.each([false,true])("首次快照缺旧表必须统一PRECONDITION_FAILED且无账本或审计 wrapped=%s",async wrapped=>{
    f.run("DROP TABLE miban_aftersale_requests"); if(wrapped) f.wrappedMissing();
    await expect(f.snap()).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
    expect(f.all("SELECT * FROM miban_settlement_ledgers")).toEqual([]);
    expect(f.all("SELECT * FROM miban_settlement_events")).toEqual([]);
    expect(f.trace.filter(s=>s==="ROLLBACK")).toHaveLength(1); expect(f.trace).not.toContain("COMMIT");
    expect(f.trace.some(s=>/^CREATE |UPDATE users|balance_history|wallet_transactions/.test(s))).toBe(false);
  });
  it.each(["adminDetail","myDetail","adminList","myList","snapshot","sync","review","register"])("已有账本缺旧表，%s失败且无新版本、外部证据或审计",async operation=>{
    await f.snap(); f.run("DROP TABLE miban_aftersale_requests");
    const before=f.all("SELECT * FROM miban_settlement_ledgers"), events=f.all("SELECT * FROM miban_settlement_events");
    const calls: Record<string,()=>Promise<unknown>> = {
      adminDetail:()=>f.svc.adminDetail(ADMIN,{id:1}), myDetail:()=>f.svc.myDetail(MERCHANT,{id:1,supplierId:1}),
      adminList:()=>f.svc.adminList(ADMIN), myList:()=>f.svc.myList(MERCHANT,{supplierId:1}), snapshot:f.snap, sync:()=>f.sync(),
      review:()=>f.svc.adminReview(ADMIN,{id:1,expectedVersion:1,requestId:UUID,action:"confirm_snapshot",evidenceReference:"A_FIX_REVIEW",note:"不能虚构缺失证据"}), register:()=>f.register(),
    };
    await expect(calls[operation]()).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
    expect(f.all("SELECT * FROM miban_settlement_ledgers")).toEqual(before);
    expect(f.all("SELECT * FROM miban_settlement_events")).toEqual(events);
    expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0].external_payment_json).toBeNull();
  });
});

describe("A-fix JSON语义证据摘要，不弱化金额与退款保护", () => {
  it("JSON重读键序不同，详情仍可付且保留冻结合同，登记成功和旧UUID摘要重放",async()=>{
    await f.snap(); const frozen=f.snapshot(); f.reorder();
    const reordered=reorderKeys(frozen);
    expect(JSON.stringify(reordered.assetsOriginal)).not.toBe(JSON.stringify(frozen.assetsOriginal));
    expect(JSON.stringify(reordered.benefitsOriginal)).not.toBe(JSON.stringify(frozen.benefitsOriginal));
    f.run("UPDATE miban_settlement_rules SET rule_json=?",[JSON.stringify({...RULE,feeRate:"0.9"})]);
    const detail=await f.svc.adminDetail(ADMIN,{id:1});
    expect(detail.status).toBe("pending_settlement"); expect(detail.reviewReasons).toEqual([]);
    expect(detail.rule?.version).toBe(1); expect(detail.rule?.rule?.feeRate).toBe("0.02");
    expect(detail.assets[0]).toMatchObject({received:"100",fee:"2",payable:"98",paymentEntryId:"9007199254740993"});
    const paid=await f.register(); expect(paid.status).toBe("external_payment_recorded");
    expect(paid.externalPayment?.assets).toEqual([{assetCode:"CNY",amount:"98"}]);
    expect(paid.externalPayment?.label).toContain("非系统打款"); expect(paid.externalPayment?.label).toContain("未经渠道到账核验");
    const saved=f.all("SELECT * FROM miban_settlement_events WHERE action='external_payment_recorded'")[0];
    const oldHash=createHash("sha256").update(JSON.stringify({operation:"external_payment_recorded",...f.paymentInput})).digest("hex");
    expect(saved.input_hash).toBe(oldHash); // Existing persisted UUID/event hash format is unchanged.
    expect(await f.register()).toEqual(paid); expect(f.all("SELECT * FROM miban_settlement_events WHERE action='external_payment_recorded'")).toHaveLength(1);
    await expect(f.register({note:"DIFFERENT_CONTENT"})).rejects.toMatchObject({code:"CONFLICT"});
    expect(f.snapshot()).toEqual(frozen);
  });
  it("重排JSON后原币18位超安全整数仍精确，不转换为Number",async()=>{
    f.run("UPDATE miban_order_wallet_payments SET asset_code='BTC',amount='9007199254740993.123456789012345678'");
    await f.snap(); f.reorder(); const detail=await f.svc.adminDetail(ADMIN,{id:1});
    const units=BigInt("9007199254740993123456789012345678"), fee=units*BigInt(2)/BigInt(100);
    const text=(u:bigint)=>{const s=u.toString().padStart(19,"0");return(s.slice(0,-18)+"."+s.slice(-18)).replace(/0+$/,"").replace(/\.$/,"");};
    expect(detail.reviewReasons).toEqual([]); expect(detail.assets[0].received).toBe("9007199254740993.123456789012345678");
    expect(detail.assets[0].fee).toBe(text(fee)); expect(detail.assets[0].payable).toBe(text(units-fee));
    const paid=await f.register({assets:[{assetCode:"BTC",amount:text(units-fee)}]}); expect(paid.externalPayment?.assets).toEqual([{assetCode:"BTC",amount:text(units-fee)}]);
  });
  it("重排JSON后真实退款归零并保留外部证据待扣回，不回写资金",async()=>{
    await f.snap(); f.reorder(); await f.register(); f.refund(); const state=await f.sync("A_FIX_REAL_REFUND");
    expect(state.status).toBe("refunded"); expect(state.reviewReasons).toEqual([]);
    expect(state.assets[0]).toMatchObject({refunded:"100",fee:"0",payable:"0",refundEntryId:"9007199254740995"});
    expect(state.externalPayment?.evidenceReference).toBe("A_FIX_EXTERNAL_ONLY");
    expect(state.recoveryAssets).toEqual([{assetCode:"CNY",amount:"98"}]); expect(state.recoveryRequired).toBe(true);
    expect(state.statusLabel).toContain("未自动扣回");
    expect(f.all("SELECT action FROM miban_settlement_events").map(e=>e.action)).toEqual(["snapshot","external_payment_recorded","sync"]);
    expect(f.trace.some(s=>/^CREATE |UPDATE users|balance_history|wallet_transactions/.test(s))).toBe(false);
    await expect(f.register({expectedVersion:3,requestId:"abcdef02-1234-4234-8234-123456789abc"})).rejects.toMatchObject({code:"BAD_REQUEST"});
  });
  it.each(["amount","payment_entry_id","cny_value","price_cny","price_usdt","quoted_at","created_at"])("重排JSON不能忽略付款字段%s变化，也不能将变更后的退款错误归零",async field=>{
    await f.snap(); f.reorder(); f.refund();
    const values:Record<string,string>={amount:"100.000000000000000001",payment_entry_id:"9007199254740994",cny_value:"101",price_cny:"2",price_usdt:"0.15",quoted_at:"2026-11-28T08:58:00Z",created_at:"2026-11-28 09:00:01"};
    f.run(`UPDATE miban_order_wallet_payments SET ${field}=?`,[values[field]]);
    const state=await f.sync(); expect(state.status).toBe("needs_review"); expect(state.status).not.toBe("refunded");
    expect(state.reviewReasons).toContain("原始付款记录与已冻结快照不一致"); expect(state.assets[0].payable).toBeNull();
    await expect(f.register({expectedVersion:2})).rejects.toMatchObject({code:"BAD_REQUEST"});
    expect(f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0].external_payment_json).toBeNull();
  });
  it.each(["reference","native","sequence","nullable","extra"])("重排JSON不能忽略任意嵌套优惠证据%s变化或新增字段",async field=>{
    await f.snap(); f.reorder(); const row=f.all("SELECT snapshot_json FROM miban_benefit_usages")[0], benefit=JSON.parse(row.snapshot_json);
    const changes:Record<string,unknown>={reference:"CHANGED",native:"9007199254740993.123456789012345677",sequence:["second","first"],nullable:"",extra:{proof:"NEW"}};
    benefit.rule.evidence[field]=changes[field]; f.run("UPDATE miban_benefit_usages SET snapshot_json=?",[JSON.stringify(benefit)]);
    const state=await f.svc.adminDetail(ADMIN,{id:1}); expect(state.status).toBe("needs_review");
    expect(state.reviewReasons).toContain("优惠使用证据与已冻结快照不一致"); expect(state.assets[0].payable).toBeNull();
    await expect(f.register()).rejects.toMatchObject({code:"BAD_REQUEST"});
  });
  it("摘要保留资产数组顺序，不以排序掩盖冻结证据变化",async()=>{
    f.run("INSERT INTO miban_order_wallet_payments SELECT 2,order_id,user_id,'USDT','3.00000001',price_cny,price_usdt,'21',quoted_at,created_at,'2',0,null,null FROM miban_order_wallet_payments WHERE id=1");
    await f.snap(); f.reorder(); f.mutateSnapshot(s=>{s.assetsOriginal.reverse();});
    const state=await f.svc.adminDetail(ADMIN,{id:1}); expect(state.status).toBe("needs_review"); expect(state.reviewReasons).toContain("原始付款记录与已冻结快照不一致");
    expect(state.assets.map(a=>a.payable)).toEqual([null,null]); await expect(f.register()).rejects.toMatchObject({code:"BAD_REQUEST"});
  });
  it.each(["decimalText","extraField","missingField"])("摘要保留原币字符串及全部已冻结付款证据%s",async kind=>{
    await f.snap(); f.reorder(); f.mutateSnapshot(s=>{
      if(kind==="decimalText") s.assetsOriginal[0].amount="100.000000000000000000";
      else if(kind==="extraField") s.assetsOriginal[0].extraProof="UNEXPLAINED";
      else delete s.assetsOriginal[0].priceUsdt;
    });
    const state=await f.svc.adminDetail(ADMIN,{id:1}); expect(state.status).toBe("needs_review"); expect(state.reviewReasons).toContain("原始付款记录与已冻结快照不一致");
    expect(state.assets[0].payable).toBeNull(); await expect(f.register()).rejects.toMatchObject({code:"BAD_REQUEST"});
  });
  it.each(["missingEntry","missingTime","mismatchedState"])("JSON重排不放松真实退款证据%s",async kind=>{
    await f.snap(); f.reorder(); f.run("UPDATE miban_orders SET status='cancelled'");
    const updates:Record<string,string>={missingEntry:"refunded=1,refunded_at='2026-11-28 09:40:00'",missingTime:"refunded=1,refund_entry_id='9007199254740995'",mismatchedState:"refunded=0,refund_entry_id='9007199254740995'"};
    f.run("UPDATE miban_order_wallet_payments SET "+updates[kind]); const state=await f.sync();
    expect(state.status).toBe("needs_review"); expect(state.status).not.toBe("refunded"); expect(state.reviewReasons.length).toBeGreaterThan(0);
    expect(state.assets.some(a=>a.payable==="0")).toBe(false); await expect(f.register({expectedVersion:2})).rejects.toMatchObject({code:"BAD_REQUEST"});
  });
});
