import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { authorizeSupplier, withSupplierTransaction, type SupplierActor, type SupplierConnectionFactory, type SupplierSqlExecutor } from "./miban-supplier";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { merchantProfileSchema, merchantQualificationState, type MibanMerchantProfile } from "../shared/miban-merchant";
import { MIBAN_D06_DDL } from "./miban-architecture-d06-schema";
import * as C from "../shared/miban-architecture-d06";

const defaultConnection: SupplierConnectionFactory = async () => (await import("./db")).getDbTransactionConnection();
const error = (code: "FORBIDDEN" | "CONFLICT" | "PRECONDITION_FAILED" | "BAD_REQUEST", message: string): never => { throw new TRPCError({ code, message }); };
const json = (v: unknown): any => typeof v === "string" ? JSON.parse(v) : v;
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
async function rows<T>(db: SupplierSqlExecutor, sql: string, values: unknown[] = []): Promise<T[]> { return (await db.execute(sql, values) as [T[], unknown])[0]; }
async function admin(db: SupplierSqlExecutor, actor: SupplierActor) { if ((await readCurrentMibanActor(db, actor)).role !== "super_admin") error("FORBIDDEN", "仅米伴当前平台负责人可核验、发布或登记线下签约"); }
async function scope(db: SupplierSqlExecutor, actor: SupplierActor, supplierId: string, adminOnly = false) {
  if (adminOnly) await admin(db, actor);
  await authorizeSupplier(db, actor, Number(C.d06SupplierId.parse(supplierId)));
}
type Profile = { version: number; profile: MibanMerchantProfile | null; reviewedAt: number | null };
/** Reuses the one existing merchant profile fact source; never writes or fabricates verification. */
async function profile(db: SupplierSqlExecutor, supplierId: string): Promise<Profile> {
  const [p] = await rows<{ version: number; profileJson: unknown; reviewedAt: number | null; reviewedBy: number | null }>(db, "SELECT version,profile_json AS profileJson,reviewed_at AS reviewedAt,reviewed_by AS reviewedBy FROM miban_merchant_profiles WHERE supplier_id=? FOR UPDATE", [supplierId]);
  return p ? { version: p.version, profile: merchantProfileSchema.parse(json(p.profileJson)), reviewedAt: p.reviewedBy == null || p.reviewedAt == null ? null : Number(p.reviewedAt) } : { version: 0, profile: null, reviewedAt: null };
}
function eligible(p: Profile, now: number) {
  if (!p.profile || p.profile.reviewStatus !== "approved" || p.reviewedAt === null || p.reviewedAt > now || C.d06ReviewDueAt(p.reviewedAt) <= now || !["company", "sole_proprietor"].includes(p.profile.entityType) || merchantQualificationState(p.profile, now) !== "valid") error("PRECONDITION_FAILED", "邀请制首批仅企业和个体工商户，既有经营档案须经真人有效核验并在半年复核期内；缺资料待完善");
}
async function invited(db: SupplierSqlExecutor, supplierId: string) {
  const [i] = await rows(db, "SELECT supplier_id FROM miban_d06_invitations WHERE supplier_id=? FOR UPDATE", [supplierId]);
  if (!i) error("PRECONDITION_FAILED", "尚未登记真实邀请资料，待完善");
}
type Change = { id: string; supplierId: string; profileVersion: number; disclosureJson: unknown; changeNote: string; status: string; submittedBy: number; createdAt: number; reviewedAt: number | null; reviewedBy: number | null; reviewReference: string | null; reason: string | null };
const changeSelect = "SELECT id,CAST(supplier_id AS CHAR) AS supplierId,profile_version AS profileVersion,disclosure_json AS disclosureJson,change_note AS changeNote,status,submitted_by AS submittedBy,created_at AS createdAt,reviewed_at AS reviewedAt,reviewed_by AS reviewedBy,review_reference AS reviewReference,reason FROM miban_d06_changes";
const ruleSelect = "SELECT id,rule_key AS ruleKey,version,title,body,content_hash AS contentHash,status,created_at AS createdAt,consultation_at AS consultationAt,published_at AS publishedAt,effective_at AS effectiveAt FROM miban_d06_rules";
async function rule(db: SupplierSqlExecutor, id: string): Promise<C.D06Rule> {
  const [r] = await rows<C.D06Rule>(db, `${ruleSelect} WHERE id=? FOR UPDATE`, [id]); if (!r) error("BAD_REQUEST", "规则版本不存在"); return r!;
}
function publicRule(r: C.D06Rule): C.D06Rule { return { id: r.id, ruleKey: r.ruleKey, version: r.version, title: r.title, body: r.body, contentHash: r.contentHash, status: r.status, createdAt: Number(r.createdAt), consultationAt: r.consultationAt == null ? null : Number(r.consultationAt), publishedAt: r.publishedAt == null ? null : Number(r.publishedAt), effectiveAt: r.effectiveAt == null ? null : Number(r.effectiveAt) }; }
async function disclosure(db: SupplierSqlExecutor, supplierId: string, now: number): Promise<C.D06PublicDisclosure> {
  const [s] = await rows<{ active: number }>(db, "SELECT active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  const p = await profile(db, supplierId);
  const [c] = await rows<Change>(db, `${changeSelect} WHERE supplier_id=? AND status='approved' ORDER BY reviewed_at DESC,id DESC LIMIT 1 FOR UPDATE`, [supplierId]);
  const pValid = !!s?.active && p.profile?.reviewStatus === "approved" && p.reviewedAt !== null && c?.profileVersion === p.version && c.reviewedAt !== null && c.reviewedBy !== null;
  return C.d06PublicDisclosure(supplierId, pValid ? { legalName: p.profile!.legalName, disclosure: C.d06Disclosure.parse(json(c.disclosureJson)), reviewedAt: Math.min(Number(c.reviewedAt), p.reviewedAt!) } : null, now);
}
/** Checkout must call this using its SAME executor after supplier ownership is locked. No DDL/connection. */
export async function assertD06AdmissionInTransaction(db: SupplierSqlExecutor, supplierId: string, now = Date.now()): Promise<void> {
  C.d06SupplierId.parse(supplierId);
  const [s] = await rows<{ active: number }>(db, "SELECT active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  if (!s?.active) error("PRECONDITION_FAILED", "商家尚未开放新交易");
  await invited(db, supplierId); const p = await profile(db, supplierId); eligible(p, now);
  if ((await disclosure(db, supplierId, now)).status !== "approved") error("PRECONDITION_FAILED", "经营公示尚未批准或复核到期，待完善");
  const [offline] = await rows(db, "SELECT id FROM miban_d06_offline_agreements WHERE supplier_id=? AND profile_version=? LIMIT 1 FOR UPDATE", [supplierId, p.version]);
  if (!offline) error("PRECONDITION_FAILED", "本经营档案版本尚未登记核对线下签约，待完善");
  const effective = await rows<{ id: string; contentHash: string }>(db, `SELECT r.id,r.content_hash AS contentHash FROM miban_d06_rules r WHERE r.status='published' AND r.effective_at<=? AND NOT EXISTS (SELECT 1 FROM miban_d06_rules newer WHERE newer.rule_key=r.rule_key AND newer.status='published' AND newer.effective_at<=? AND newer.version>r.version) FOR UPDATE`, [now, now]);
  if (!effective.length) error("PRECONDITION_FAILED", "公开平台规则尚未发布生效，待完善");
  for (const r of effective) {
    const [a] = await rows(db, "SELECT id FROM miban_d06_acceptances WHERE supplier_id=? AND rule_id=? AND content_hash=? AND profile_version=? LIMIT 1 FOR UPDATE", [supplierId, r.id, r.contentHash, p.version]);
    if (!a) error("PRECONDITION_FAILED", "商家尚未主动接受当前生效规则并留代表授权证据");
  }
}
/** Operator-only migration: authorization transaction is rolled back and released BEFORE DDL. */
export async function prepareD06Infrastructure(actor: SupplierActor, factory: SupplierConnectionFactory = defaultConnection) {
  const preflight = await factory(); if (!preflight) error("PRECONDITION_FAILED", "数据库不可用");
  try { await preflight!.beginTransaction(); await admin(preflight!, actor); } finally { try { await preflight!.rollback(); } finally { preflight!.release?.(); } }
  const ddl = await factory(); if (!ddl) error("PRECONDITION_FAILED", "数据库不可用");
  try { for (const statement of MIBAN_D06_DDL) await ddl!.execute(statement); } finally { ddl!.release?.(); }
}
export function createD06Service(deps: { connection?: SupplierConnectionFactory; now?: () => number } = {}) {
  const connection = deps.connection ?? defaultConnection; const now = deps.now ?? Date.now;
  async function tx<T>(work: (db: SupplierSqlExecutor) => Promise<T>) {
    try { return await withSupplierTransaction(connection, work); } catch (e) { if ((e as { code?: string })?.code === "ER_NO_SUCH_TABLE") error("PRECONDITION_FAILED", "D06资料基础设施尚未迁移，请平台处理；不会在读取接口建表"); throw e; }
  }
  /** Reauthorizes under current locks BEFORE reading any replay. Event + response + state are atomic. */
  async function write<T>(action: string, actor: SupplierActor, input: { requestId: string; supplierId?: string }, auth: (db: SupplierSqlExecutor) => Promise<unknown>, work: (db: SupplierSqlExecutor, timestamp: number) => Promise<T>): Promise<T> {
    return tx(async db => {
      await auth(db); const key = `${actor.id}:${input.requestId}`; const inputHash = hash(JSON.stringify({ action, input }));
      const [saved] = await rows<{ inputHash: string; responseJson: unknown }>(db, "SELECT input_hash AS inputHash,response_json AS responseJson FROM miban_d06_requests WHERE request_key=? FOR UPDATE", [key]);
      if (saved) { if (saved.inputHash !== inputHash) error("CONFLICT", "请求编号已用于其他输入，请核对原请求"); return json(saved.responseJson) as T; }
      const timestamp = now(); const response = await work(db, timestamp);
      await db.execute("INSERT INTO miban_d06_events (id,action,supplier_id,actor_id,request_id,evidence_json,created_at) VALUES (?,?,?,?,?,?,?)", [randomUUID(), action, input.supplierId ?? null, actor.id, input.requestId, JSON.stringify({ input, response }), timestamp]);
      await db.execute("INSERT INTO miban_d06_requests (request_key,input_hash,response_json,created_at) VALUES (?,?,?,?)", [key, inputHash, JSON.stringify(response), timestamp]);
      return response;
    });
  }
  return {
    async workspace(actor: SupplierActor, raw: unknown) {
      const i = C.d06SupplierInput.parse(raw); return tx(async db => {
        await scope(db, actor, i.supplierId);
        const p = await profile(db, i.supplierId);
        const invitations = await rows(db, "SELECT invitation_reference AS invitationReference,invited_at AS invitedAt FROM miban_d06_invitations WHERE supplier_id=?", [i.supplierId]);
        const changes = await rows<Change>(db, `${changeSelect} WHERE supplier_id=? ORDER BY created_at DESC,id DESC LIMIT 100`, [i.supplierId]);
        const agreements = await rows<{ id: string; profileVersion: number; evidenceJson: unknown; createdAt: number }>(db, "SELECT id,profile_version AS profileVersion,evidence_json AS evidenceJson,created_at AS createdAt FROM miban_d06_offline_agreements WHERE supplier_id=? ORDER BY created_at DESC LIMIT 100", [i.supplierId]);
        const acceptances = await rows<{ id: string; profileVersion: number; legalName: string; ruleId: string; contentHash: string; representativeName: string; authorityReference: string; acceptedAt: number }>(db, "SELECT id,profile_version AS profileVersion,legal_name AS legalName,rule_id AS ruleId,content_hash AS contentHash,representative_name AS representativeName,authority_reference AS authorityReference,accepted_at AS acceptedAt FROM miban_d06_acceptances WHERE supplier_id=? ORDER BY accepted_at DESC LIMIT 100", [i.supplierId]);
        return { supplierId: i.supplierId, profileVersion: p.version, profileReviewAt: p.reviewedAt, profileReviewDueAt: p.reviewedAt === null ? null : C.d06ReviewDueAt(p.reviewedAt), invitations, changes: changes.map(c => ({ ...c, disclosureJson: C.d06Disclosure.parse(json(c.disclosureJson)) })), agreements: agreements.map(a => ({ ...a, evidenceJson: json(a.evidenceJson) })), acceptances, disclosure: await disclosure(db, i.supplierId, now()) };
      });
    },
    async invite(actor: SupplierActor, raw: unknown) {
      const i = C.d06InvitationInput.parse(raw); return write("invite", actor, i, db => scope(db, actor, i.supplierId, true), async (db, t) => {
        if (i.invitedAt > t) error("BAD_REQUEST", "邀请时间不能在未来");
        const p = await profile(db, i.supplierId);
        if (!p.profile || !["company", "sole_proprietor"].includes(p.profile.entityType)) error("PRECONDITION_FAILED", "请先补齐既有企业或个体工商户经营档案");
        await db.execute("INSERT INTO miban_d06_invitations (supplier_id,invitation_reference,invited_at,actor_id,created_at) VALUES (?,?,?,?,?)", [i.supplierId, i.invitationReference, i.invitedAt, actor.id, t]);
        return { supplierId: i.supplierId, invitationReference: i.invitationReference, invitedAt: i.invitedAt };
      });
    },
    async requestChange(actor: SupplierActor, raw: unknown) {
      const i = C.d06ChangeInput.parse(raw); return write("request_change", actor, i, db => scope(db, actor, i.supplierId), async (db, t) => {
        await invited(db, i.supplierId); const p = await profile(db, i.supplierId);
        if (p.version !== i.expectedProfileVersion) error("CONFLICT", "经营档案版本已变化，请重新核对");
        const id = randomUUID(); await db.execute("INSERT INTO miban_d06_changes (id,supplier_id,profile_version,disclosure_json,change_note,status,submitted_by,created_at) VALUES (?,?,?,?,?,'pending',?,?)", [id, i.supplierId, p.version, JSON.stringify(i.disclosure), i.changeNote, actor.id, t]);
        return { id, supplierId: i.supplierId, status: "pending" as const, profileVersion: p.version, createdAt: t };
      });
    },
    async reviewChange(actor: SupplierActor, raw: unknown) {
      const i = C.d06ReviewInput.parse(raw); return write("review_change", actor, i, db => scope(db, actor, i.supplierId, true), async (db, t) => {
        const [c] = await rows<Change>(db, `${changeSelect} WHERE id=? AND supplier_id=? FOR UPDATE`, [i.changeId, i.supplierId]);
        if (!c || c.status !== "pending") error("CONFLICT", "变更申请不存在或已复核");
        if (c!.submittedBy === actor.id) error("FORBIDDEN", "提交人与复核人必须分离，商家不能自批");
        const p = await profile(db, i.supplierId);
        if (p.version !== c!.profileVersion) error("CONFLICT", "经营档案版本已变化，须重新申请");
        if (i.decision === "approved") { await invited(db, i.supplierId); eligible(p, t); C.d06Disclosure.parse(json(c!.disclosureJson)); }
        if (i.decision === "approved") await db.execute("UPDATE miban_d06_changes SET status='superseded' WHERE supplier_id=? AND status='approved'", [i.supplierId]);
        await db.execute("UPDATE miban_d06_changes SET status=?,reviewed_by=?,reviewed_at=?,review_reference=?,reason=? WHERE id=? AND status='pending'", [i.decision, actor.id, t, i.reviewReference, i.reason, i.changeId]);
        return { id: i.changeId, status: i.decision, reviewedAt: t };
      });
    },
    async publicDisclosure(raw: unknown) { const i = C.d06SupplierInput.parse(raw); return tx(db => disclosure(db, i.supplierId, now())); },
    async createRuleDraft(actor: SupplierActor, raw: unknown) {
      const i = C.d06RuleDraftInput.parse(raw); return write("rule_draft", actor, i, db => admin(db, actor), async (db, t) => {
        await db.execute("INSERT IGNORE INTO miban_d06_rule_heads (rule_key,version) VALUES (?,0)", [i.ruleKey]);
        const [head] = await rows<{ version: number }>(db, "SELECT version FROM miban_d06_rule_heads WHERE rule_key=? FOR UPDATE", [i.ruleKey]);
        if (!head || !Number.isSafeInteger(head.version)) error("PRECONDITION_FAILED", "规则序列不可用");
        const r: C.D06Rule = { id: randomUUID(), ruleKey: i.ruleKey, version: head!.version + 1, title: i.title, body: i.body, contentHash: hash(i.body), status: "draft", createdAt: t, consultationAt: null, publishedAt: null, effectiveAt: null };
        await db.execute("UPDATE miban_d06_rule_heads SET version=? WHERE rule_key=?", [r.version, i.ruleKey]);
        await db.execute("INSERT INTO miban_d06_rules (id,rule_key,version,title,body,content_hash,status,created_by,created_at) VALUES (?,?,?,?,?,?,'draft',?,?)", [r.id, r.ruleKey, r.version, r.title, r.body, r.contentHash, actor.id, t]); return r;
      });
    },
    async ruleAction(actor: SupplierActor, raw: unknown) {
      const i = C.d06RuleActionInput.parse(raw); return write("rule_action", actor, i, db => admin(db, actor), async (db, t) => {
        const r = await rule(db, i.ruleId);
        const [creator] = await rows<{ createdBy: number }>(db, "SELECT created_by AS createdBy FROM miban_d06_rules WHERE id=? FOR UPDATE", [r.id]);
        if (creator?.createdBy === actor.id) error("FORBIDDEN", "规则作者与专业发布复核人必须分离");
        if (hash(r.body) !== r.contentHash || r.body.trim().length < 20 || /^(空模板|待完善|待填写|template|todo|placeholder|示例模板)\s*$/i.test(r.body.trim())) error("PRECONDITION_FAILED", "空模板或正文不完整不得公示发布；需真实专业核验");
        if (i.action === "consultation") {
          if (r.status !== "draft") error("CONFLICT", "仅草稿可以发起公开征求意见");
          await db.execute("UPDATE miban_d06_rules SET status='consultation',consultation_at=? WHERE id=? AND status='draft'", [t, r.id]); return publicRule({ ...r, status: "consultation", consultationAt: t });
        }
        if (r.status !== "consultation" || r.consultationAt == null) error("PRECONDITION_FAILED", "规则必须先公开征求意见，不能将草稿直接发布");
        const [unanswered] = await rows<{ count: number }>(db, "SELECT COUNT(*) AS count FROM miban_d06_opinions WHERE rule_id=? AND reply IS NULL", [r.id]);
        if (Number(unanswered?.count ?? 0) > 0) error("PRECONDITION_FAILED", "尚有规则意见未处理");
        const notice = 7 * 86400000;
        const effectiveAt = i.effectiveAt;
        if (t < Number(r.consultationAt) + notice || !effectiveAt || effectiveAt < t + notice) return error("PRECONDITION_FAILED", "至少公开征求意见7日，发布后至少7日生效；专业负责人还须核对适用期限");
        await db.execute("UPDATE miban_d06_rules SET status='published',published_at=?,effective_at=? WHERE id=? AND status='consultation'", [t, effectiveAt, r.id]);
        return publicRule({ ...r, status: "published", publishedAt: t, effectiveAt });
      });
    },
    async rules(actor: SupplierActor | null, raw: unknown, internal = false) {
      const i = C.d06RuleSearchInput.parse(raw); return tx(async db => {
        if (internal) { if (!actor) error("FORBIDDEN", "请登录本人平台账户"); await admin(db, actor!); }
        // Escape LIKE wildcards; query is literal fulltext substring, never dynamic SQL.
        const q = `%${i.query.replace(/[!%_]/g, c => `!${c}`)}%`;
        const rules = await rows<C.D06Rule>(db, `${ruleSelect} WHERE ${internal ? "1=1" : "status IN ('consultation','published')"} AND (title LIKE ? ESCAPE '!' OR body LIKE ? ESCAPE '!') ORDER BY rule_key,version DESC LIMIT 100`, [q, q]);
        const visible = i.includeHistory || internal ? rules : rules.filter((r, n) => rules.findIndex(other => other.ruleKey === r.ruleKey && other.status === r.status) === n);
        return visible.map(publicRule);
      });
    },
    async download(raw: unknown) { const i = C.d06RuleIdInput.parse(raw); return tx(async db => { const r = await rule(db, i.ruleId); if (r.status === "draft") error("FORBIDDEN", "草稿不能公开下载"); return C.d06RuleDownload(publicRule(r)); }); },
    async accept(actor: SupplierActor, raw: unknown) {
      const i = C.d06AcceptanceInput.parse(raw); return write("accept_rule", actor, i, async db => {
        await scope(db, actor, i.supplierId);
        const [supplier] = await rows<{ active: number }>(db, "SELECT active FROM miban_suppliers WHERE id=? FOR UPDATE", [i.supplierId]);
        if (!supplier?.active) error("FORBIDDEN", "停用商家不能由代表主动接受新规则");
        // Platform admins cannot use their bypass to impersonate the merchant representative.
        const [m] = await rows<{ active: number }>(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [i.supplierId, actor.id]);
        if (!m?.active) error("FORBIDDEN", "必须由当前有效商家代表主动接受，平台不能代为接受");
      }, async (db, t) => {
        await invited(db, i.supplierId); const p = await profile(db, i.supplierId);
        if (!p.profile) error("PRECONDITION_FAILED", "经营主体档案待完善，不能留存主体接受证据");
        const r = await rule(db, i.ruleId);
        if (r.status !== "published" || r.contentHash !== i.contentHash || hash(r.body) !== r.contentHash) error("CONFLICT", "仅可主动接受已发布且摘要一致的真实规则版本");
        const id = randomUUID(); await db.execute("INSERT INTO miban_d06_acceptances (id,supplier_id,rule_id,content_hash,actor_id,representative_name,authority_reference,accepted_at,profile_version,legal_name) VALUES (?,?,?,?,?,?,?,?,?,?)", [id, i.supplierId, r.id, r.contentHash, actor.id, i.representativeName, i.authorityReference, t, p.version, p.profile!.legalName]);
        return { id, supplierId: i.supplierId, profileVersion: p.version, legalName: p.profile!.legalName, ruleId: r.id, contentHash: r.contentHash, acceptedAt: t };
      });
    },
    async recordOffline(actor: SupplierActor, raw: unknown) {
      const i = C.d06OfflineInput.parse(raw); return write("offline_agreement", actor, i, db => scope(db, actor, i.supplierId, true), async (db, t) => {
        await invited(db, i.supplierId); const p = await profile(db, i.supplierId); eligible(p, t);
        if (i.signedAt > t) error("BAD_REQUEST", "签署时间不能在未来");
        const { requestId: _requestId, supplierId: _supplierId, ...evidence } = i; const id = randomUUID();
        await db.execute("INSERT INTO miban_d06_offline_agreements (id,supplier_id,profile_version,evidence_json,actor_id,created_at) VALUES (?,?,?,?,?,?)", [id, i.supplierId, p.version, JSON.stringify({ ...evidence, legalName: p.profile!.legalName, creditCode: p.profile!.unifiedCreditCode, recordOnly: true, legalValidityNotCertified: true }), actor.id, t]);
        return { id, supplierId: i.supplierId, profileVersion: p.version, createdAt: t, legalValidityNotCertified: true };
      });
    },
    async addOpinion(actor: SupplierActor, raw: unknown) {
      const i = C.d06OpinionInput.parse(raw); return write("rule_opinion", actor, i, db => readCurrentMibanActor(db, actor), async (db, t) => { const r = await rule(db, i.ruleId); if (r.status === "draft") error("FORBIDDEN", "草稿尚未公开"); const id = randomUUID(); await db.execute("INSERT INTO miban_d06_opinions (id,rule_id,actor_id,opinion,created_at) VALUES (?,?,?,?,?)", [id, r.id, actor.id, i.opinion, t]); return { id, ruleId: r.id, createdAt: t }; });
    },
    async opinions(actor: SupplierActor) { return tx(async db => { await admin(db, actor); return rows<{ id: string; ruleId: string; opinion: string; reply: string | null; createdAt: number }>(db, "SELECT id,rule_id AS ruleId,opinion,reply,created_at AS createdAt FROM miban_d06_opinions ORDER BY created_at DESC LIMIT 100"); }); },
    async replyOpinion(actor: SupplierActor, raw: unknown) {
      const i = C.d06ReplyInput.parse(raw); return write("reply_opinion", actor, i, db => admin(db, actor), async (db, t) => { const [o] = await rows<{ reply: string | null }>(db, "SELECT reply FROM miban_d06_opinions WHERE id=? FOR UPDATE", [i.opinionId]); if (!o || o.reply !== null) error("CONFLICT", "意见不存在或已回复，历史回复不可覆盖"); await db.execute("UPDATE miban_d06_opinions SET reply=?,replied_by=?,replied_at=? WHERE id=? AND reply IS NULL", [i.reply, actor.id, t, i.opinionId]); return { id: i.opinionId, reply: i.reply, repliedAt: t }; });
    },
  };
}
