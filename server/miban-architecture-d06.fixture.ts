import type { SupplierTransactionConnection } from "./miban-supplier";
import type { D06Rule } from "../shared/miban-architecture-d06";
import { createHash } from "node:crypto";
export const d06Now = Date.parse("2026-11-28T01:00:00Z");
export const d06Body = "商家负责真实销售履约及售后；平台负责入驻核验、信息留存、投诉协助和必要监督。测试夹具非法律文件。";
export const d06Hash = createHash("sha256").update(d06Body).digest("hex");
export const d06RuleId = "f50bebc0-0ca0-4dfd-a05e-241b2dc15b67";
export function d06Profile() { return { legalName: "隔离测试企业非真实核验", entityType: "company", unifiedCreditCode: "91350100M000100Y43", businessAddress: "测试地址", qualifications: [{ name: "测试经营资质", reference: "TEST-ONLY", validFrom: "2020-01-01", validUntil: "2099-12-31", productKeys: [] }], qualificationsNotApplicableReason: null, reviewStatus: "approved", reviewNote: null, aftersalesContact: { name: "测试", phone: "400-12345", email: null, serviceHours: "工作日" } }; }
export function d06RuleFixture(): D06Rule { return { id: d06RuleId, ruleKey: "platform", version: 1, title: "测试平台规则", body: d06Body, contentHash: d06Hash, status: "published", createdAt: d06Now - 30 * 86400000, consultationAt: d06Now - 20 * 86400000, publishedAt: d06Now - 10 * 86400000, effectiveAt: d06Now - 2 * 86400000 }; }
export class D06Store {
  roles: Record<number, string> = { 1: "super_admin", 2: "user", 3: "super_admin", 4: "user" };
  active = 1; member = 1; profileVersion = 1; profileJson = d06Profile(); reviewedAt: number | null = d06Now - 1000;
  invitation: any = { invitationReference: "INV-TEST", invitedAt: d06Now - 2000 };
  changes: any[] = []; rules: D06Rule[] = [d06RuleFixture()]; creator = 1; head = 1;
  requests: Record<string, any> = {}; acceptances: any[] = []; offline: any[] = []; events: any[] = []; opinions: any[] = [];
  trace: { sql: string; values: unknown[]; transaction: boolean }[] = []; commits = 0; rollbacks = 0; releases = 0; failOn = ""; missingOn = ""; inTx = false;
  before: any; afterBegin?: () => void;
  snapshot() { return structuredClone({ invitation: this.invitation, changes: this.changes, rules: this.rules, requests: this.requests, acceptances: this.acceptances, offline: this.offline, events: this.events, opinions: this.opinions, head: this.head }); }
  approvedChange() { this.changes = [{ id: "b6589794-30ce-4d30-84c0-a970d8970e8d", supplierId: "10", profileVersion: 1, disclosureJson: { kind: "licence_link", url: "https://registry.example.test/public" }, changeNote: "TEST-ONLY", status: "approved", submittedBy: 2, reviewedBy: 1, reviewedAt: d06Now - 1000, createdAt: d06Now - 1000, reviewReference: "PRIVATE-TEST", reason: "PRIVATE-TEST" }]; }
  connection = async (): Promise<SupplierTransactionConnection> => ({
    beginTransaction: async () => { this.inTx = true; this.before = this.snapshot(); this.afterBegin?.(); },
    commit: async () => { this.commits++; this.inTx = false; },
    rollback: async () => { this.rollbacks++; if (this.before) Object.assign(this, this.before); this.inTx = false; },
    release: () => { this.releases++; }, execute: (sql, values) => this.execute(sql, values),
  });
  async execute(sql: string, v: unknown[] = []): Promise<unknown> {
    this.trace.push({ sql, values: v, transaction: this.inTx });
    if (this.failOn && sql.includes(this.failOn)) throw new Error("injected SQL failure");
    if (this.missingOn && sql.includes(this.missingOn)) throw Object.assign(new Error("missing table"), { code: "ER_NO_SUCH_TABLE" });
    const result = (r: unknown[]) => [r, []]; const ok = [{ affectedRows: 1 }, []];
    if (sql.startsWith("CREATE TABLE")) return ok;
    if (sql.startsWith("SELECT id,role FROM users")) return result(this.roles[Number(v[0])] ? [{ id: Number(v[0]), role: this.roles[Number(v[0])] }] : []);
    if (sql.includes("FROM miban_suppliers")) return result(v[0] === "10" || v[0] === 10 ? [{ id: 10, name: "TEST", active: this.active }] : []);
    if (sql.includes("FROM miban_supplier_members")) return result([{ active: Number(v[1]) === 2 ? this.member : 0 }]);
    if (sql.includes("FROM miban_merchant_profiles")) return result([{ version: this.profileVersion, profileJson: this.profileJson, reviewedAt: this.reviewedAt, reviewedBy: this.reviewedAt === null ? null : 1 }]);
    if (sql.includes("FROM miban_d06_invitations")) return result(this.invitation ? [this.invitation] : []);
    if (sql.startsWith("INSERT INTO miban_d06_invitations")) { this.invitation = { invitationReference: v[1], invitedAt: v[2] }; return ok; }
    if (sql.includes("FROM miban_d06_requests")) return result(this.requests[String(v[0])] ? [this.requests[String(v[0])]] : []);
    if (sql.startsWith("INSERT INTO miban_d06_requests")) { this.requests[String(v[0])] = { inputHash: v[1], responseJson: v[2] }; return ok; }
    if (sql.startsWith("INSERT INTO miban_d06_events")) { this.events.push(v); return ok; }
    if (sql.includes("FROM miban_d06_changes")) {
      if (sql.includes("WHERE id=?")) return result(this.changes.filter(c => c.id === v[0] && c.supplierId === v[1]));
      if (sql.includes("status='approved'")) return result(this.changes.filter(c => c.status === "approved").slice(-1));
      return result(this.changes);
    }
    if (sql.startsWith("INSERT INTO miban_d06_changes")) { this.changes.push({ id: v[0], supplierId: v[1], profileVersion: v[2], disclosureJson: JSON.parse(String(v[3])), changeNote: v[4], status: "pending", submittedBy: v[5], createdAt: v[6], reviewedBy: null, reviewedAt: null, reason: null, reviewReference: null }); return ok; }
    if (sql.startsWith("UPDATE miban_d06_changes SET status='superseded'")) { this.changes.filter(c => c.supplierId === v[0] && c.status === "approved").forEach(c => c.status = "superseded"); return ok; }
    if (sql.startsWith("UPDATE miban_d06_changes")) { Object.assign(this.changes.find(c => c.id === v[5]), { status: v[0], reviewedBy: v[1], reviewedAt: v[2], reviewReference: v[3], reason: v[4] }); return ok; }
    if (sql.includes("FROM miban_d06_offline_agreements")) return result(this.offline.filter(a => v.length < 2 || a.profileVersion === v[1]));
    if (sql.startsWith("INSERT INTO miban_d06_offline_agreements")) { this.offline.push({ id: v[0], supplierId: v[1], profileVersion: v[2], evidenceJson: v[3], createdAt: v[5] }); return ok; }
    if (sql.includes("FROM miban_d06_acceptances")) return result(this.acceptances.filter(a => v.length < 2 || a.ruleId === v[1] && a.contentHash === v[2] && (v.length < 4 || a.profileVersion === v[3])));
    if (sql.startsWith("INSERT INTO miban_d06_acceptances")) { this.acceptances.push({ id: v[0], supplierId: v[1], ruleId: v[2], contentHash: v[3], actorId: v[4], representativeName: v[5], authorityReference: v[6], acceptedAt: v[7], profileVersion: v[8], legalName: v[9] }); return ok; }
    if (sql.startsWith("INSERT IGNORE INTO miban_d06_rule_heads")) return ok;
    if (sql.includes("FROM miban_d06_rule_heads")) return result([{ version: this.head }]);
    if (sql.startsWith("UPDATE miban_d06_rule_heads")) { this.head = Number(v[0]); return ok; }
    if (sql.startsWith("INSERT INTO miban_d06_rules")) { this.rules.push({ id: String(v[0]), ruleKey: String(v[1]), version: Number(v[2]), title: String(v[3]), body: String(v[4]), contentHash: String(v[5]), status: "draft", createdAt: Number(v[7]), consultationAt: null, publishedAt: null, effectiveAt: null }); return ok; }
    if (sql.startsWith("SELECT created_by")) return result([{ createdBy: this.creator }]);
    if (sql.startsWith("UPDATE miban_d06_rules")) { const r = this.rules.find(r => r.id === v[v.length - 1])!; if (sql.includes("status='consultation'" ) && sql.includes("SET status='published'")) Object.assign(r, { status: "published", publishedAt: v[0], effectiveAt: v[1] }); else Object.assign(r, { status: "consultation", consultationAt: v[0] }); return ok; }
    if (sql.includes("FROM miban_d06_rules")) {
      if (sql.includes("WHERE r.status")) return result(this.rules.filter(r => r.status === "published" && r.effectiveAt! <= Number(v[0])).map(r => ({ id: r.id, contentHash: r.contentHash })));
      if (sql.includes("WHERE id=?")) return result(this.rules.filter(r => r.id === v[0]));
      return result(this.rules.filter(r => !sql.includes("status IN") || r.status !== "draft"));
    }
    if (sql.startsWith("SELECT COUNT(*)")) return result([{ count: this.opinions.filter(o => o.ruleId === v[0] && o.reply == null).length }]);
    if (sql.startsWith("INSERT INTO miban_d06_opinions")) { this.opinions.push({ id: v[0], ruleId: v[1], actorId: v[2], opinion: v[3], createdAt: v[4], reply: null }); return ok; }
    if (sql.startsWith("UPDATE miban_d06_opinions")) { Object.assign(this.opinions.find(o => o.id === v[3]), { reply: v[0], repliedAt: v[2] }); return ok; }
    if (sql.includes("FROM miban_d06_opinions")) return result(sql.includes("WHERE id=?") ? this.opinions.filter(o => o.id === v[0]) : this.opinions);
    throw new Error(`Unhandled D06 SQL: ${sql}`);
  }
}
