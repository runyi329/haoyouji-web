import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { MIBAN_D11_CAPABILITIES_DDL } from "../drizzle/miban-architecture-d11-schema";
import { D11_CAPABILITIES, d11CapabilitiesSchema, d11IdSchema, d11VersionSchema, d11ScopeSchema, d11SaveSchema, emptyD11Capabilities, type D11Capability, type D11Grant, type D11Member } from "../shared/miban-architecture-d11-capabilities";
export type D11Executor = { execute(sql: string, values?: any[]): Promise<any> };
export type D11Connection = D11Executor & { beginTransaction(): Promise<any>; commit(): Promise<any>; rollback(): Promise<any>; release?: () => void; end?: () => Promise<any> };
export type D11Actor = { id: number; role?: string };
export type D11Factory = () => Promise<D11Connection | null>;
const deny = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "当前本人岗位未获此能力，或成员/商家授权已撤回" }); };
const unavailable = (): never => { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "个人岗位授权基础设施未就绪，未授予任何权限" }); };
const missing = (e: any) => (e?.code ?? e?.cause?.code) === "ER_NO_SUCH_TABLE";
const json = (v: any): any => typeof v === "string" ? JSON.parse(v) : v;
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const enabled = (v: unknown) => v === 1 || v === "1" || v === true;
async function rows(db: D11Executor, sql: string, values: any[] = []): Promise<any[]> {
  const [found] = await db.execute(sql, values);
  if (!Array.isArray(found)) throw new Error("岗位授权SQL结果异常，未返回空授权");
  return found;
}
function blank(supplierId: string, userId: string): D11Grant {
  return { supplierId, userId, version: "0", configured: false, responsibility: "employee", jobTitle: "待配置岗位", capabilities: emptyD11Capabilities(), updatedAtMs: null };
}
async function readGrant(db: D11Executor, supplierId: string, userId: string, memberId: string): Promise<D11Grant> {
  const found = await rows(db, "SELECT CAST(version AS CHAR) AS version,member_id,responsibility,job_title,capabilities_json,updated_at_ms FROM miban_d11_member_capabilities WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, userId]);
  if (!found.length) return blank(supplierId, userId);
  if (found.length !== 1) throw new Error("岗位授权记录重复");
  const r = found[0], version = d11IdSchema.parse(r.version);
  // Deleted/recreated memberships cannot inherit an old row's privileges.
  if (String(r.member_id) !== memberId) return { ...blank(supplierId, userId), version };
  const capabilities = d11CapabilitiesSchema.parse(json(r.capabilities_json));
  if (!["owner", "employee"].includes(r.responsibility) || typeof r.job_title !== "string" || !r.job_title.trim() || r.updated_at_ms == null || !Number.isSafeInteger(Number(r.updated_at_ms)) || Number(r.updated_at_ms) < 0) throw new Error("岗位授权证据损坏");
  return { supplierId, userId, version, configured: true, responsibility: r.responsibility, jobTitle: r.job_title, capabilities, updatedAtMs: Number(r.updated_at_ms) };
}
/** Actor -> supplier -> member -> personal grant. SELECT only, caller owns physical transaction.
 * No cached ctx role, no rank/team inference; every replay caller MUST invoke this first.
 * Existing resource/order/product guards remain mandatory; a grant cannot prove resource ownership. */
export async function readD11CapabilitiesInTransaction(db: D11Executor, actor: D11Actor, supplierId: string): Promise<D11Grant> {
  d11IdSchema.parse(supplierId);
  const current = await readCurrentMibanActor(db, actor);
  const [supplier] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  if (!supplier || String(supplier.id) !== supplierId) deny();
  if (current.role === "super_admin") return { ...blank(supplierId, String(actor.id)), configured: true, jobTitle: "平台管理员", capabilities: Object.fromEntries(D11_CAPABILITIES.map(c => [c, true])) as D11Grant["capabilities"] };
  if (!enabled(supplier.active)) deny();
  const members = await rows(db, "SELECT CAST(id AS CHAR) AS memberId,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, current.id]);
  if (members.length !== 1 || !enabled(members[0].active)) deny();
  const memberId = d11IdSchema.parse(members[0].memberId);
  try { return await readGrant(db, supplierId, String(actor.id), memberId); }
  catch (e) { if (missing(e)) unavailable(); throw e; }
}
export async function assertD11CapabilityInTransaction(db: D11Executor, actor: D11Actor, supplierId: string, capability: D11Capability): Promise<D11Grant> {
  if (!(D11_CAPABILITIES as readonly string[]).includes(capability)) deny();
  const grant = await readD11CapabilitiesInTransaction(db, actor, supplierId);
  if (!grant.capabilities[capability]) deny();
  return grant;
}
async function close(db: D11Connection) { if (db.release) db.release(); else await db.end?.(); }
const defaultFactory: D11Factory = async () => {
  if (process.env.NETWORK_FAIL_CLOSED === "1") unavailable();
  const { getDbTransactionConnection } = await import("./db");
  return getDbTransactionConnection();
};
async function transaction<T>(factory: D11Factory, work: (db: D11Executor) => Promise<T>): Promise<T> {
  const db = await factory(); if (!db) return unavailable();
  let committing = false;
  try { await db.beginTransaction(); const result = await work(db); committing = true; await db.commit(); return result; }
  catch (e) { let unknown = committing; try { await db.rollback(); } catch { unknown = true; }
    if (unknown) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "权限修改结果待核对，请保留原请求编号，不要换号重复提交", cause: e });
    throw e;
  } finally { await close(db); }
}
/** Must follow a completed authorized preflight, outside any business transaction. Reads never call it. */
export async function ensureD11CapabilitiesInfrastructure(factory: D11Factory = defaultFactory): Promise<void> {
  const db = await factory(); if (!db) return unavailable();
  try { for (const ddl of MIBAN_D11_CAPABILITIES_DDL) await db.execute(ddl, []); }
  finally { await close(db); }
}
async function adminSupplier(db: D11Executor, actor: D11Actor, supplierId: string) {
  const current = await readCurrentMibanActor(db, actor);
  if (current.role !== "super_admin") deny();
  const suppliers = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  if (suppliers.length !== 1 || String(suppliers[0].id) !== supplierId) deny();
}
async function targetMember(db: D11Executor, supplierId: string, userId: string) {
  const members = await rows(db, "SELECT CAST(id AS CHAR) AS memberId,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, userId]);
  if (members.length !== 1 || !enabled(members[0].active)) deny();
  return d11IdSchema.parse(members[0].memberId);
}
function increment(version: string) {
  if (version === "18446744073709551615") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "权限版本耗尽，待平台核对" });
  return (BigInt(version) + BigInt(1)).toString();
}
export function createD11CapabilitiesService(deps: { connection?: D11Factory; prepare?: () => Promise<void>; now?: () => number } = {}) {
  const factory = deps.connection ?? defaultFactory, now = deps.now ?? Date.now;
  const time = () => { const v = now(); if (!Number.isSafeInteger(v) || v < 0) throw new Error("岗位审计epoch毫秒无效"); return v; };
  return {
    my: (actor: D11Actor, raw: unknown) => { const input = d11ScopeSchema.parse(raw); return transaction(factory, db => readD11CapabilitiesInTransaction(db, actor, input.supplierId)); },
    list: (actor: D11Actor, raw: unknown): Promise<{ members: D11Member[] }> => {
      const input = d11ScopeSchema.parse(raw);
      return transaction(factory, async db => {
        await adminSupplier(db, actor, input.supplierId);
        // Do not lock other users after a supplier lock: request authorization is
        // user -> supplier, so JOIN users FOR UPDATE here would invert that order.
        const members = await rows(db, "SELECT CAST(id AS CHAR) AS memberId,CAST(user_id AS CHAR) AS userId,active FROM miban_supplier_members WHERE supplier_id=? ORDER BY user_id FOR UPDATE", [input.supplierId]);
        const result: D11Member[] = [];
        for (const m of members) {
          let g: D11Grant;
          try { g = await readGrant(db, input.supplierId, d11IdSchema.parse(m.userId), d11IdSchema.parse(m.memberId)); }
          catch (e) { if (missing(e)) unavailable(); throw e; }
          const [label] = await rows(db, "SELECT name,COALESCE(username,'') AS username FROM users WHERE id=?", [m.userId]);
          result.push({ ...g, name: label?.name ?? null, username: String(label?.username ?? ""), active: enabled(m.active) });
        }
        return { members: result };
      });
    },
    save: async (actor: D11Actor, raw: unknown): Promise<D11Grant> => {
      const input = d11SaveSchema.parse(raw);
      // True preflight finishes rollback/commit + release before any empty-table DDL.
      await transaction(factory, async db => { await adminSupplier(db, actor, input.supplierId); await targetMember(db, input.supplierId, input.userId); });
      await (deps.prepare ?? (() => ensureD11CapabilitiesInfrastructure(factory)))();
      return transaction(factory, async db => {
        await adminSupplier(db, actor, input.supplierId);
        const memberId = await targetMember(db, input.supplierId, input.userId);
        const before = await readGrant(db, input.supplierId, input.userId, memberId);
        // Authorization and exact active target recheck ALWAYS precede idempotent replay.
        const requests = await rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplierId,input_hash,response_json FROM miban_d11_capability_requests WHERE operator_id=? AND request_id=? FOR UPDATE", [actor.id, input.requestId]);
        if (requests.length) {
          if (requests.length !== 1 || requests[0].supplierId !== input.supplierId || requests[0].input_hash !== hash(input)) throw new TRPCError({ code: "CONFLICT", message: "原UUID已用于其他输入，请核对原记录" });
          const original = json(requests[0].response_json) as D11Grant;
          if (original.supplierId !== input.supplierId || original.userId !== input.userId || !d11VersionSchema.safeParse(original.version).success || !d11CapabilitiesSchema.safeParse(original.capabilities).success) throw new Error("原权限回执证据损坏");
          return original;
        }
        if (before.version !== input.expectedVersion) throw new TRPCError({ code: "CONFLICT", message: "岗位授权已变化，请刷新；原输入保留" });
        const granting = D11_CAPABILITIES.some(c => input.capabilities[c] && !before.capabilities[c]);
        if ((!before.configured || granting || (input.responsibility === "owner" && before.responsibility !== "owner")) && !input.confirmExistingMember) throw new TRPCError({ code: "BAD_REQUEST", message: "须显式核对当前成员及负责人，不能猜测创始人或自动迁移全权" });
        const at = time(), after: D11Grant = { supplierId: input.supplierId, userId: input.userId, version: increment(before.version), configured: true, responsibility: input.responsibility, jobTitle: input.jobTitle, capabilities: input.capabilities, updatedAtMs: at };
        await db.execute("INSERT INTO miban_d11_member_capabilities (supplier_id,user_id,member_id,version,responsibility,job_title,capabilities_json,operator_id,updated_at_ms) VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE member_id=VALUES(member_id),version=VALUES(version),responsibility=VALUES(responsibility),job_title=VALUES(job_title),capabilities_json=VALUES(capabilities_json),operator_id=VALUES(operator_id),updated_at_ms=VALUES(updated_at_ms)", [input.supplierId, input.userId, memberId, after.version, after.responsibility, after.jobTitle, JSON.stringify(after.capabilities), actor.id, at]);
        await db.execute("INSERT INTO miban_d11_capability_audits (id,supplier_id,user_id,operator_id,request_id,event_type,before_json,after_json,note,created_at_ms) VALUES (?,?,?,?,?,'configure',?,?,?,?)", [randomUUID(), input.supplierId, input.userId, actor.id, input.requestId, JSON.stringify(before), JSON.stringify(after), input.note, at]);
        await db.execute("INSERT INTO miban_d11_capability_requests (operator_id,request_id,supplier_id,input_hash,response_json,created_at_ms) VALUES (?,?,?,?,?,?)", [actor.id, input.requestId, input.supplierId, hash(input), JSON.stringify(after), at]);
        return after;
      });
    },
  };
}
/** adminSave already holds current admin -> supplier -> sorted member locks.
 * Clear grants for removed OR previously inactive members before any reactivation.
 * Keep monotone versions; never resurrect old privileges on remove -> readd.
 * DDL belongs to that adminSave's released preflight, NOT this helper. */
export async function revokeD11RemovedMembersInTransaction(db: D11Executor, actor: D11Actor, supplierId: string, retainedUserIds: readonly string[]): Promise<void> {
  await adminSupplier(db, actor, d11IdSchema.parse(supplierId));
  const members = await rows(db, "SELECT CAST(id AS CHAR) AS memberId,CAST(user_id AS CHAR) AS userId,active FROM miban_supplier_members WHERE supplier_id=? ORDER BY user_id FOR UPDATE", [supplierId]);
  for (const m of members) {
    if (enabled(m.active) && retainedUserIds.includes(m.userId)) continue;
    const before = await readGrant(db, supplierId, m.userId, m.memberId);
    if (before.version === "0") continue;
    const at = Date.now(), after = { ...before, version: increment(before.version), responsibility: "employee", jobTitle: "已撤回，重新加入须再配置", capabilities: emptyD11Capabilities(), updatedAtMs: at };
    await db.execute("UPDATE miban_d11_member_capabilities SET version=?,responsibility='employee',job_title=?,capabilities_json=?,operator_id=?,updated_at_ms=? WHERE supplier_id=? AND user_id=?", [after.version, after.jobTitle, JSON.stringify(after.capabilities), actor.id, at, supplierId, m.userId]);
    await db.execute("INSERT INTO miban_d11_capability_audits (id,supplier_id,user_id,operator_id,request_id,event_type,before_json,after_json,note,created_at_ms) VALUES (?,?,?,?,NULL,'member_revocation',?,?,?,?)", [randomUUID(), supplierId, m.userId, actor.id, JSON.stringify(before), JSON.stringify(after), "移除/重新加入成员时撤回个人能力", at]);
  }
}
