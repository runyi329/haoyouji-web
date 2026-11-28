import type { D22Connection } from "./miban-architecture-d22";
export const D22_ACCOUNT = "8";
export const D22_OPEN = "11111111-1111-4111-8111-111111111111";
export const D22_CLOSE = "22222222-2222-4222-8222-222222222222";
export const D22_REQUEST = "33333333-3333-4333-8333-333333333333";
export const D22_CASE = "44444444-4444-4444-8444-444444444444";
export function d22Fixture() {
  const f = {
    role: "super_admin", accountExists: true, base: { cny_base: "100", usdt_base: "20" }, time: 1800000000000,
    funding: [] as any[], crypto: [] as any[], balances: [] as any[], holds: [] as any[], payments: [] as any[], refunds: [] as any[],
    observations: new Map<string, any>(), cases: new Map<string, any>(), events: new Map<string, any>(),
    trace: [] as { sql: string; args: unknown[]; db: D22Connection }[], begin: 0, commits: 0, rollbacks: 0, releases: 0,
    isolationSetup: [] as string[],
    fail: "", absent: "", saved: null as null | { observations: Map<string, any>; cases: Map<string, any>; events: Map<string, any> },
  };
  const ok = [{ affectedRows: 1 }, []];
  const db: D22Connection = {
    async beginTransaction() { f.begin++; f.saved = structuredClone({ observations: f.observations, cases: f.cases, events: f.events }); },
    async commit() { f.commits++; f.saved = null; },
    async rollback() { f.rollbacks++; if (f.saved) { f.observations = f.saved.observations; f.cases = f.saved.cases; f.events = f.saved.events; f.saved = null; } },
    release() { f.releases++; },
    async execute(sql, args = []) {
      if (sql === "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ") { f.isolationSetup.push(sql); return ok; }
      f.trace.push({ sql, args: structuredClone(args), db });
      if (f.fail && sql.includes(f.fail)) throw Object.assign(new Error("D22 injected SQL outage"), { code: "ECONNRESET" });
      if (f.absent && sql.includes(f.absent)) throw Object.assign(new Error("D22 table absent"), { code: "ER_NO_SUCH_TABLE" });
      if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE") return [[{ id: args[0], role: f.role }], []];
      if (sql.startsWith("SELECT CAST(id AS CHAR) AS id,CAST(balance AS CHAR)")) return [f.accountExists ? [{ id: args[0], ...f.base }] : [], []];
      if (sql.includes("FROM af_manual_balances WHERE user_id")) return [structuredClone(f.funding), []];
      if (sql.includes("FROM ai_wallet_asset_entries WHERE user_id")) return [structuredClone(f.crypto), []];
      if (sql.includes("FROM ai_wallet_asset_balances WHERE user_id")) return [structuredClone(f.balances), []];
      if (sql.includes("FROM ai_wallet_project_holds WHERE user_id")) return [structuredClone(f.holds), []];
      if (sql.includes("FROM miban_order_wallet_payments p")) return [structuredClone(f.payments), []];
      if (sql.includes("FROM miban_aftersale_item_refund_executions WHERE user_id")) return [structuredClone(f.refunds), []];
      if (sql.startsWith("INSERT INTO miban_d22_observations")) { const [id, account_id, actor_id, input_hash, source_digest, observation_json, observed_at_ms] = args as any[]; if (f.observations.has(id)) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" }); f.observations.set(id, { id, account_id, actor_id, input_hash, source_digest, observation_json: JSON.parse(observation_json), observed_at_ms }); return ok; }
      if (sql.includes("FROM miban_d22_observations WHERE id")) { const row = f.observations.get(String(args[0])); return [row && (args.length === 1 || row.account_id === args[1]) ? [structuredClone(row)] : [], []]; }
      if (sql.includes("FROM miban_d22_observations WHERE account_id")) return [[...f.observations.values()].filter(r => r.account_id === args[0]).map(r => structuredClone(r)), []];
      if (sql.startsWith("INSERT INTO miban_d22_cases")) { const [id, account_id, case_json, version, updated_at_ms] = args as any[]; f.cases.set(id, { id, account_id, case_json: JSON.parse(case_json), version, updated_at_ms }); return ok; }
      if (sql.startsWith("UPDATE miban_d22_cases")) { const [case_json, version, updated_at_ms, id, accountId, oldVersion] = args as any[]; const row = f.cases.get(id); if (!row || row.account_id !== accountId || row.version !== oldVersion) return [{ affectedRows: 0 }, []]; f.cases.set(id, { ...row, case_json: JSON.parse(case_json), version, updated_at_ms }); return ok; }
      if (sql.includes("FROM miban_d22_cases WHERE id")) { const row = f.cases.get(String(args[0])); return [row && row.account_id === args[1] ? [structuredClone(row)] : [], []]; }
      if (sql.includes("FROM miban_d22_cases WHERE account_id")) return [[...f.cases.values()].filter(r => r.account_id === args[0]).map(r => structuredClone(r)), []];
      if (sql.startsWith("INSERT INTO miban_d22_events")) { const [request_id, account_id, actor_id, action, input_hash, case_id, before_json, response_json, created_at_ms] = args as any[]; if (f.events.has(request_id)) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" }); f.events.set(request_id, { request_id, account_id, actor_id, action, input_hash, case_id, before_json: before_json ? JSON.parse(before_json) : null, response_json: JSON.parse(response_json), created_at_ms }); return ok; }
      if (sql.includes("FROM miban_d22_events WHERE request_id")) { const row = f.events.get(String(args[0])); return [row ? [structuredClone(row)] : [], []]; }
      throw new Error(`D22 unexpected SQL: ${sql}`);
    },
  };
  return { f, db, deps: { connection: async () => db, now: () => f.time++, uuid: () => D22_CASE } };
}
export function d22Payment(orderId = "10", amount = "10", entryId = "9007199254740993", assetCode = "CNY") {
  return { id: orderId, order_id: orderId, user_id: D22_ACCOUNT, buyer_id: D22_ACCOUNT, asset_code: assetCode, amount, payment_entry_id: entryId, refund_entry_id: null, refunded: "0" };
}
export function d22Funding(amount = "-10", id = "9007199254740993", note = "[CNY]米伴订单原币扣款 #10") { return { id, user_id: D22_ACCOUNT, amount, note }; }
