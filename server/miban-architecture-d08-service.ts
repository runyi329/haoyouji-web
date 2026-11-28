import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { d08CommandSchema, d08ScopeSchema, D08_MANUAL_KEYS, type D08Command, type D08Status, type D08Check } from "../shared/miban-architecture-d08";
import { d08Hash, d08Rows, inspectD08Schema, type D08Executor, type D08Manifest } from "./miban-architecture-d08-inspector";
export type D08Connection = D08Executor & { beginTransaction(): Promise<any>; commit(): Promise<any>; rollback(): Promise<any>; release?: () => void; end?: () => Promise<any> };
function fail(code: "FORBIDDEN" | "CONFLICT" | "PRECONDITION_FAILED", message: string): never { throw new TRPCError({ code, message }); }
const json = (v: any): any => typeof v === "string" ? JSON.parse(v) : v;
const integer = (v: unknown): string => { if (typeof v !== "string" || !/^\d+$/.test(v)) fail("PRECONDITION_FAILED", "发布版本读取不可靠"); return v as string; };
async function admin(db: D08Executor, actor: { id: number }) { if ((await readCurrentMibanActor(db, actor)).role !== "super_admin") fail("FORBIDDEN", "仅当前本人系统管理员可核对发布"); }
export async function readD08StatusInTransaction(db: D08Executor, actorId: number, manifestHash: string, now = Date.now(), locked = false): Promise<D08Status> {
  const [head] = await d08Rows(db, `SELECT release_id,CAST(version AS CHAR) AS version,write_state FROM miban_d08_release_head WHERE head_key='miban' ${locked ? "FOR UPDATE" : "FOR SHARE"}`);
  const empty: D08Status = { state: "unknown", releaseId: null, version: "0", writeState: "closed", scope: null, checks: [], checkedAtMs: null, checkHash: null, manifestHash: null, actorId };
  if (!head?.release_id) return empty;
  const [release] = await d08Rows(db, "SELECT * FROM miban_d08_releases WHERE release_id=? FOR SHARE", [head.release_id]); if (!release) fail("PRECONDITION_FAILED", "发布头与证据不一致");
  const evidence = await d08Rows(db, "SELECT * FROM miban_d08_evidence WHERE release_id=? ORDER BY evidence_key FOR SHARE", [head.release_id]);
  const persisted = json(release.checks_json); const checks: D08Check[] = Array.isArray(persisted) ? persisted : [{ key: "schema_check", state: "unknown", expected: "current full schema check", actual: null, source: "release_storage", observedAtMs: now }];
  for (const key of D08_MANUAL_KEYS) { const e = evidence.find(e => e.evidence_key === key); checks.push({ key, state: e && ["passed", "unknown", "blocked"].includes(e.state) ? e.state : "unknown", expected: "responsible operator verified artifact and signature", actual: e ? JSON.stringify({ reference: e.reference, artifactHash: e.artifact_hash, note: e.note, actorId: String(e.actor_id) }) : null, observedAtMs: e ? Number(e.observed_at_ms) : now, source: "manual_operator_evidence_not_automated_proof" }); }
  if (release.manifest_hash !== manifestHash) checks.push({ key: "manifest_hash", state: "blocked", expected: manifestHash, actual: release.manifest_hash, observedAtMs: now, source: "deployed_manifest" });
  if (!release.checked_at_ms || now - Number(release.checked_at_ms) > 15 * 60 * 1000 || Number(release.checked_at_ms) > now) checks.push({ key: "check_freshness", state: "blocked", expected: "checked within 15 minutes", actual: release.checked_at_ms == null ? null : String(release.checked_at_ms), observedAtMs: now, source: "release_storage" });
  return { state: checks.some(c => c.state === "blocked") ? "blocked" : checks.some(c => c.state !== "passed") ? "unknown" : "passed", releaseId: String(head.release_id), version: integer(head.version), writeState: head.write_state === "open" ? "open" : "closed", scope: d08ScopeSchema.parse(json(release.scope_json)), checks, checkedAtMs: release.checked_at_ms == null ? null : Number(release.checked_at_ms), checkHash: release.check_hash ?? null, manifestHash: release.manifest_hash, actorId };
}
/** Borrowed SAME business executor. Call after current actor lock and before first order/wallet write. No owned transaction, no DDL. */
export async function assertD08WriteReadyInTransaction(db: D08Executor, input: { manifestHash: string; actorId: number; entry: "annual" | "single" | "cart"; supplierIds: string[]; assetCodes: string[]; now?: number }): Promise<void> {
  const status = await readD08StatusInTransaction(db, input.actorId, input.manifestHash, input.now ?? Date.now());
  if (status.state !== "passed" || status.writeState !== "open" || !status.scope || !input.supplierIds.length || !input.assetCodes.length || !status.scope.entries.includes(input.entry) || input.supplierIds.some(id => !status.scope!.supplierIds.includes(id)) || input.assetCodes.some(code => !status.scope!.assetCodes.includes(code))) fail("PRECONDITION_FAILED", "商城写入口尚未获完整放行或不在批准商家、资产范围；保留输入并联系平台核对");
}
export function createD08ReleaseService(deps: { connection: () => Promise<D08Connection | null>; manifest: D08Manifest; now?: () => number }) {
  const now = deps.now ?? Date.now;
  async function transaction<T>(work: (db: D08Connection) => Promise<T>, mutation = false): Promise<T> {
    const db = await deps.connection(); if (!db) fail("PRECONDITION_FAILED", "发布证据存储不可用"); let acquired = false, begun = false;
    try {
      if (mutation) { const [lock] = await d08Rows(db, "SELECT GET_LOCK('miban.d08.schema-backup.v1',0) AS acquired"); if (Number(lock?.acquired) !== 1) fail("PRECONDITION_FAILED", "迁移、备份或发布核验正在执行，不能并发放行"); acquired = true; }
      await db.beginTransaction(); begun = true; const r = await work(db); await db.commit(); begun = false; return r;
    } catch (e) { if (begun) try { await db.rollback(); } catch {} throw e; }
    finally { try { if (acquired) { const [lock] = await d08Rows(db, "SELECT RELEASE_LOCK('miban.d08.schema-backup.v1') AS released"); if (Number(lock?.released) !== 1) fail("PRECONDITION_FAILED", "发布互斥释放结果未知，请按原请求编号核对"); } } finally { if (db.release) db.release(); else await db.end?.(); } }
  }
  return {
    status(actor: { id: number }) { return transaction(async db => { await admin(db, actor); try { return await readD08StatusInTransaction(db, actor.id, deps.manifest.hash, now()); } catch (e: any) { if (e?.code !== "ER_NO_SUCH_TABLE") throw e; return { state: "unknown", releaseId: null, version: "0", writeState: "closed", scope: null, checkedAtMs: null, checkHash: null, manifestHash: null, actorId: actor.id, checks: [{ key: "release_storage", state: "unknown", expected: "authorized migration completed", actual: null, observedAtMs: now(), source: "missing_table" }] } as D08Status; } }); },
    inspect(actor: { id: number }) { return transaction(async db => { await admin(db, actor); return { manifestHash: deps.manifest.hash, tables: deps.manifest.tables.length, checks: await inspectD08Schema(db, deps.manifest, now()) }; }); },
    command(actor: { id: number }, raw: D08Command) { const input = d08CommandSchema.parse(raw); return transaction(async db => {
      await admin(db, actor); // Reauthorize BEFORE even idempotent replay; role lock retained until COMMIT.
      await db.execute("INSERT IGNORE INTO miban_d08_release_head(head_key,release_id,version,write_state,updated_at_ms) VALUES('miban',NULL,0,'closed',?)", [now()]);
      const [head] = await d08Rows(db, "SELECT release_id,CAST(version AS CHAR) AS version,write_state FROM miban_d08_release_head WHERE head_key='miban' FOR UPDATE");
      const [replay] = await d08Rows(db, "SELECT input_hash,response_json FROM miban_d08_events WHERE actor_id=? AND request_id=? FOR UPDATE", [actor.id, input.requestId]); const hash = d08Hash(input);
      if (replay) { if (replay.input_hash !== hash) fail("CONFLICT", "UUID已用于其他发布输入"); return json(replay.response_json) as D08Status; }
      if (integer(head.version) !== input.expectedVersion) fail("CONFLICT", "发布版本变化，请重新核对");
      if (input.action === "plan") { if (head.write_state === "open") fail("PRECONDITION_FAILED", "先关闭写入口再制定迁移计划"); await db.execute("INSERT INTO miban_d08_releases(release_id,scope_json,manifest_hash,created_by,created_at_ms) VALUES(?,?,?,?,?)", [input.releaseId, JSON.stringify(input.scope), deps.manifest.hash, actor.id, now()]); await db.execute("UPDATE miban_d08_release_head SET release_id=? WHERE head_key='miban'", [input.releaseId]); }
      else { if (head.release_id !== input.releaseId) fail("CONFLICT", "非当前发布，不能修改");
        if (input.action === "check") { const checks = await inspectD08Schema(db, deps.manifest, now()); await db.execute("UPDATE miban_d08_releases SET checks_json=?,check_hash=?,checked_at_ms=?,manifest_hash=? WHERE release_id=?", [JSON.stringify(checks), d08Hash(checks), now(), deps.manifest.hash, input.releaseId]); }
        if (input.action === "evidence") { await db.execute("INSERT INTO miban_d08_evidence(release_id,evidence_key,state,reference,artifact_hash,note,actor_id,observed_at_ms) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE state=VALUES(state),reference=VALUES(reference),artifact_hash=VALUES(artifact_hash),note=VALUES(note),actor_id=VALUES(actor_id),observed_at_ms=VALUES(observed_at_ms)", [input.releaseId, input.key, input.state, input.reference, input.artifactHash, input.note, actor.id, now()]); }
        if (input.action === "open") { const status = await readD08StatusInTransaction(db, actor.id, deps.manifest.hash, now()); if (status.state !== "passed") fail("PRECONDITION_FAILED", "未知、阻断或过期检查不能开放写入"); const fresh = await inspectD08Schema(db, deps.manifest, now()); if (fresh.some(c => c.state !== "passed")) fail("PRECONDITION_FAILED", "当前结构复核未通过"); await db.execute("UPDATE miban_d08_releases SET checks_json=?,check_hash=?,checked_at_ms=? WHERE release_id=?", [JSON.stringify(fresh), d08Hash(fresh), now(), input.releaseId]); await db.execute("UPDATE miban_d08_release_head SET write_state='open' WHERE head_key='miban'"); }
        if (input.action === "close") await db.execute("UPDATE miban_d08_release_head SET write_state='closed' WHERE head_key='miban'");
        if (["evidence", "check"].includes(input.action)) await db.execute("UPDATE miban_d08_release_head SET write_state='closed' WHERE head_key='miban'");
      }
      const nextVersion = (BigInt(integer(head.version)) + BigInt(1)).toString(); await db.execute("UPDATE miban_d08_release_head SET version=?,updated_at_ms=? WHERE head_key='miban'", [nextVersion, now()]);
      const response = await readD08StatusInTransaction(db, actor.id, deps.manifest.hash, now());
      await db.execute("INSERT INTO miban_d08_events(actor_id,request_id,release_id,action,input_hash,input_json,response_json,created_at_ms) VALUES(?,?,?,?,?,?,?,?)", [actor.id, input.requestId, input.releaseId, input.action, hash, JSON.stringify(input), JSON.stringify(response), now()]); return response;
    }, true); },
  };
}
