import type { LegacyConnection } from "./miban-legacy-reconciliation";
export const LEGACY_TEST_NOW = Date.parse("2026-11-28T07:00:00Z");
export const LEGACY_TEST_PAID = LEGACY_TEST_NOW - 60000;
export const LEGACY_TEST_ENTRY = "9007199254740993123";
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export function legacyFixture() {
  let state = {
    users: [{ id: 99, role: "super_admin" }, { id: 10, role: "parent" }, { id: 20, role: "parent" }],
    suppliers: [{ id: "1" }, { id: "2" }],
    orders: [
      { id: "100", orderNo: "FICTION-100", userId: "50", status: "cancelled", ingredients: JSON.stringify([]), totalPrice: "10", walletDeductCny: "10", walletDeductUsdt: "0", subscriptionGroupId: "FICTION-G", order_created_at_ms: LEGACY_TEST_PAID },
      { id: "101", orderNo: "FICTION-101", userId: "50", status: "delivered", ingredients: JSON.stringify([]), totalPrice: "10", walletDeductCny: "10", walletDeductUsdt: "0", subscriptionGroupId: "FICTION-G", order_created_at_ms: LEGACY_TEST_PAID },
      { id: "102", orderNo: "FICTION-102", userId: "50", status: "pending", ingredients: JSON.stringify([]), totalPrice: "10", walletDeductCny: "10", walletDeductUsdt: "0", subscriptionGroupId: null, order_created_at_ms: LEGACY_TEST_PAID },
    ] as any[],
    scopes: [{ order_id: "100", supplier_id: "1", source: "admin_history" }] as any[], sellers: [] as any[], ledgers: [] as any[],
    payments: [{ order_id: "100", user_id: "50", asset_code: "CNY", amount: "5.000000000000000001", payment_entry_id: LEGACY_TEST_ENTRY }, { order_id: "101", user_id: "50", asset_code: "CNY", amount: "4.999999999999999999", payment_entry_id: LEGACY_TEST_ENTRY }] as any[],
    sources: [{ id: LEGACY_TEST_ENTRY, user_id: "50", amount: "-10.000000000000000000", note: "[CNY]米伴订单原币扣款 #100", source_created_at_ms: LEGACY_TEST_PAID }] as any[],
    crypto: [] as any[], cases: [] as any[], evidence: [] as any[], audits: [] as any[], claims: [] as any[],
  };
  const trace: string[] = []; let wait = Promise.resolve(); let missing = "", fail = "", commitFailureCountdown: number | null = null, rollbackFail = false, roleAfterPreflight = "", timeType = "timestamp", timezone = "+00:00"; let commits = 0;
  const factory = async (): Promise<LegacyConnection> => {
    let old: typeof state | null = null, unlock: (() => void) | null = null;
    return {
      async beginTransaction() { const prior = wait; wait = new Promise<void>(r => { unlock = r; }); await prior; old = copy(state); trace.push("BEGIN"); },
      async commit() { trace.push("COMMIT"); if (commitFailureCountdown === 0) throw new Error("FICTION commit failure"); if (commitFailureCountdown !== null) commitFailureCountdown--; old = null; unlock?.(); unlock = null; commits++; if (roleAfterPreflight && commits === 1) state.users[0].role = roleAfterPreflight; },
      async rollback() { trace.push("ROLLBACK"); if (old) state = old; old = null; unlock?.(); unlock = null; if (rollbackFail) throw new Error("FICTION rollback failure"); },
      release() { trace.push("RELEASE"); },
      async execute(sql, p: any[] = []) {
        trace.push(sql); if (missing && sql.includes(missing)) throw Object.assign(new Error("FICTION missing"), { code: "ER_NO_SUCH_TABLE" }); if (fail && sql.includes(fail)) throw new Error("FICTION SQL failure");
        const rows = (r: any[]) => [copy(r), []]; const ok = () => [{ affectedRows: 1 }, []];
        if (sql.startsWith("CREATE TABLE")) return ok();
        if (sql.includes("FROM users WHERE id=?")) return rows(state.users.filter(u => u.id === p[0]));
        if (sql.includes("information_schema.COLUMNS")) return rows([{ data_type: timeType }]);
        if (sql.includes("@@session.time_zone")) return rows([{ time_zone: timezone }]);
        if (sql.includes("FROM miban_orders o WHERE")) {
          let list = state.orders.filter(o => BigInt(o.id) > BigInt(p[0]));
          if (sql.includes("o.orderNo=?")) list = list.filter(o => o.orderNo === p[1]);
          if (sql.includes("sc.supplier_id=?")) { const supplier = p[sql.includes("o.orderNo=?") ? 2 : 1]; list = list.filter(o => state.scopes.some(s => s.order_id === o.id && s.supplier_id === supplier) || state.sellers.some(s => s.order_id === o.id && s.supplier_id === supplier)); }
          return rows(list.sort((a,b) => BigInt(a.id) < BigInt(b.id) ? -1 : 1).slice(0,p[p.length-1]).map(o => ({ id: o.id })));
        }
        if (sql.includes("FROM miban_orders WHERE id=?")) return rows(state.orders.filter(o => o.id === p[0]));
        if (sql.includes("FROM miban_order_sellers")) return rows(state.sellers.filter(s => s.order_id === p[0]));
        if (sql.includes("FROM miban_supplier_order_scope")) return rows(state.scopes.filter(s => s.order_id === p[0]));
        if (sql.includes("FROM miban_settlement_ledgers")) return rows(state.ledgers.filter(s => s.order_id === p[0]));
        if (sql.includes("FROM miban_suppliers")) return rows(state.suppliers.filter(s => s.id === p[0]));
        if (sql.includes("FROM miban_order_wallet_payments p JOIN")) return rows(state.payments.filter(a => a.payment_entry_id === p[0] && a.asset_code === p[1]).map(a => ({ order_id: a.order_id, user_id: a.user_id, buyer_id: state.orders.find(o => o.id === a.order_id)?.userId, asset_code: a.asset_code, amount: a.amount })));
        if (sql.includes("FROM miban_order_wallet_payments WHERE")) return rows(state.payments.filter(a => a.order_id === p[0] && (!sql.includes("AND asset_code=?") || a.asset_code === p[1])));
        if (sql.includes("FROM af_manual_balances WHERE")) return rows(state.sources.filter(s => s.id === p[0]));
        if (sql.includes("FROM ai_wallet_asset_entries WHERE")) return rows(state.crypto.filter(s => s.id === p[0]));
        if (sql.includes("FROM miban_legacy_reconciliation_cases")) return rows(state.cases.filter(s => s.order_id === p[0]));
        if (sql.includes("FROM miban_legacy_reconciliation_evidence")) return rows(state.evidence.filter(s => s.order_id === p[0]));
        if (sql.includes("FROM miban_legacy_reconciliation_audits")) return rows(state.audits.filter(s => sql.includes("WHERE request_id=?") ? s.request_id === p[0] : s.order_id === p[0]));
        if (sql.includes("FROM miban_legacy_reconciliation_claims")) return rows(state.claims.filter(s => sql.includes("WHERE source_kind=?") ? s.source_kind === p[0] && s.source_entry_id === p[1] && s.asset_code === p[2] : s.order_id === p[0]));
        if (sql.startsWith("INSERT INTO miban_legacy_reconciliation_evidence")) { state.evidence.push({ id: p[0], order_id: p[1], evidence_json: p[2] }); return ok(); }
        if (sql.startsWith("UPDATE miban_legacy_reconciliation_evidence")) { const row = state.evidence.find(e => e.id === p[1] && e.order_id === p[2]); if (!row) return [{affectedRows:0}, []]; row.evidence_json = p[0]; return ok(); }
        if (sql.startsWith("INSERT INTO miban_legacy_reconciliation_cases")) { if (state.cases.some(c => c.order_id === p[0])) throw new Error("FICTION duplicate case"); state.cases.push({ order_id: p[0], version: 1, updated_at: p[1] }); return ok(); }
        if (sql.startsWith("UPDATE miban_legacy_reconciliation_cases")) { const row = state.cases.find(e => e.order_id === p[1] && e.version === p[2]); if (!row) return [{ affectedRows:0 }, []]; row.version++; row.updated_at = p[0]; return ok(); }
        if (sql.startsWith("INSERT INTO miban_legacy_reconciliation_claims")) { if (state.claims.some(c => c.source_kind === p[0] && c.source_entry_id === p[1] && c.asset_code === p[2] && c.order_id === p[3])) throw new Error("FICTION duplicate claim"); state.claims.push({ source_kind:p[0], source_entry_id:p[1], asset_code:p[2], order_id:p[3], evidence_id:p[4], amount:p[5], source_digest:p[6] }); return ok(); }
        if (sql.startsWith("INSERT INTO miban_legacy_reconciliation_audits")) { if (state.audits.some(a => a.request_id === p[0])) throw Object.assign(new Error("FICTION duplicate UUID"), { code: "ER_DUP_ENTRY", errno: 1062 }); state.audits.push({ request_id:p[0], order_id:p[1], actor_id:p[2], action:p[3], input_hash:p[4], before_json:p[5], after_json:p[6], response_json:p[7], created_at:p[8] }); return ok(); }
        throw new Error("Unimplemented FICTION SQL: " + sql);
      },
    };
  };
  return { factory, trace, get state() { return state; }, missing(v: string) { missing=v; }, fail(v: string) { fail=v; }, commitFail(afterSuccessfulCommits = 0) { commitFailureCountdown=afterSuccessfulCommits; }, rollbackFail() { rollbackFail=true; }, revokeAfterPreflight() { roleAfterPreflight="parent"; }, time(type: string, zone: string) { timeType=type; timezone=zone; } };
}
