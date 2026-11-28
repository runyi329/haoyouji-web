import { describe, it, expect, vi, afterEach } from "vitest";
const io = vi.hoisted(() => ({ calls: 0, conn: null as any }));
vi.mock("../db", () => ({ getDbTransactionConnection: async () => { io.calls++; return io.conn; } }));
import { rootPaymentConnectionFactory, assertRootPaymentSessionInTransaction } from "./miban-root-execution";
import { d07RequestSessions, type D07Session } from "../miban-architecture-d07-sessions";
const makeSession = (): D07Session => ({ userId: "1", sessionVersion: "9007199254741003", sessionId: "00000000-0000-4000-8000-000000000001", mode: "native", issuedAtMs: Date.now()-1000, expiresAtMs: Date.now()+60000 });
function fixture(){
  const session=makeSession(),req={},trace:string[]=[];
  let revoked=false;
  d07RequestSessions.set(req,session);
  io.conn={
    beginTransaction:async()=>trace.push("begin"),commit:async()=>trace.push("commit"),rollback:async()=>trace.push("rollback"),release:()=>trace.push("release"),
    execute:async(q:string)=>{trace.push(q);
      if(q.includes("passwordHash,name,username,isLocked FROM users"))return [[{id:"1",role:"user",passwordHash:null,name:"fiction",username:"fiction",isLocked:0}],[]];
      if(q.includes("FROM d07_auth_versions"))return [[{version:session.sessionVersion}],[]];
      if(q.includes("FROM d07_auth_devices"))return [[{session_id:session.sessionId,user_id:"1",version:session.sessionVersion,mode:"native",target_user_id:null,parent_session_id:null,issued_at_ms:session.issuedAtMs,expires_at_ms:session.expiresAtMs,revoked_at_ms:revoked?Date.now():null}],[]];
      if(q.startsWith("SELECT")&&q.includes("information_schema"))return [[],[]];
      if(q.startsWith("SELECT test_business"))return [[{ok:true}],[]];
      if(/^(CREATE|ALTER|DROP)/.test(q))throw new Error("DDL actually delivered - test violation");
      throw new Error("unexpected SQL: "+q);
    },
  };
  return {ctx:{req,user:{id:1},realUser:{id:1},isViewingAs:false},trace,revoke(){revoked=true;},session};
}
function allow(){for(const key of ["NETWORK_FAIL_CLOSED","FAST_PREVIEW","PREVIEW_READONLY","DEV_BYPASS_AUTH"])vi.stubEnv(key,"");}
afterEach(()=>vi.unstubAllEnvs());
describe("root same physical executor session and D03 readonly preparation",()=>{
  it("default restricted write fails before connecting even with a genuine request session",()=>{
    const f=fixture(),before=io.calls;
    expect(()=>rootPaymentConnectionFactory(f.ctx)).toThrow("未访问生产存储");expect(io.calls).toBe(before);
  });
  it("an identity substitution cannot create a physical connection",()=>{
    allow();const f=fixture(),before=io.calls;
    expect(()=>rootPaymentConnectionFactory({...f.ctx,realUser:{id:2},isViewingAs:true})).toThrow("身份代入");expect(io.calls).toBe(before);
  });
  it("locks actual user, version and device using the SAME connection before business SQL and rechecks after a new begin",async()=>{
    allow();const f=fixture();const conn=await rootPaymentConnectionFactory(f.ctx)();
    await conn.beginTransaction();await conn.execute("SELECT test_business");
    expect(f.trace.slice(0,5).map(q=>q.split(" FROM ")[1]?.split(" WHERE")[0]??q)).toEqual(["begin","users","d07_auth_versions","d07_auth_devices","SELECT test_business"]);
    await conn.rollback();f.revoke();await conn.beginTransaction();
    await expect(conn.execute("SELECT test_business")).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(f.trace.filter(q=>q==="SELECT test_business")).toHaveLength(1);
    await conn.rollback();await conn.release();expect(f.trace.at(-1)).toBe("release");
  });
  it("actual wallet transaction session revalidation rejects device revocation before replay",async()=>{
    allow();const f=fixture();await assertRootPaymentSessionInTransaction(io.conn,f.ctx);
    f.revoke();await expect(assertRootPaymentSessionInTransaction(io.conn,f.ctx)).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(f.trace.every(q=>q.startsWith("SELECT"))).toBe(true);
  });
  it("versioned D03 default CREATE goes through real structure inspector and fails closed without sending DDL",async()=>{
    allow();const f=fixture();const conn=await rootPaymentConnectionFactory(f.ctx)();
    await expect(conn.execute("CREATE TABLE IF NOT EXISTS miban_d03_payment_requests (id INT)" )).rejects.toMatchObject({code:"PRECONDITION_FAILED"});
    expect(f.trace.some(q=>/^(CREATE|ALTER|DROP)/.test(q))).toBe(false);
    expect(f.trace.some(q=>q.includes("information_schema"))).toBe(true);
    await expect(conn.execute("ALTER TABLE miban_d03_payment_requests ADD unsafe INT")).rejects.toThrow("禁止DDL");await conn.release();
  });
  it("genuine device of another owner cannot authorize the ctx owner or open SQL",()=>{
    allow(); const f=fixture(), before=io.calls; f.session.userId="2";
    expect(()=>rootPaymentConnectionFactory(f.ctx)).toThrow("当前本人设备会话"); expect(io.calls).toBe(before);
  });
  it("ctx identity cannot substitute for absent request proof even when environment is writable",()=>{
    allow();const before=io.calls;expect(()=>rootPaymentConnectionFactory({req:{},user:{id:1}})).toThrow("本人重新登录");expect(io.calls).toBe(before);
  });
});
