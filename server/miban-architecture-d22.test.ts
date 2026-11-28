import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createMibanD22Service, createMibanD22Router, d22ReadOnlyExecutor } from "./miban-architecture-d22";
import { d22Units, d22Csv } from "../shared/miban-architecture-d22";
import { d22Fixture, d22Payment, d22Funding, D22_ACCOUNT, D22_OPEN, D22_CLOSE, D22_REQUEST, D22_CASE } from "./miban-architecture-d22.fixture";
const actor = { id: 7, role: "user" };
const account = { accountId: D22_ACCOUNT };
async function pair(fixture: ReturnType<typeof d22Fixture>, mutate: () => void = () => {}) {
  const service = createMibanD22Service(fixture.deps);
  await service.observe(actor, { ...account, requestId: D22_OPEN }); mutate();
  await service.observe(actor, { ...account, requestId: D22_CLOSE });
  const input = { ...account, openingId: D22_OPEN, closingId: D22_CLOSE };
  const result = await service.summary(actor, input);
  return { service, input, result, cny: result.currencies.find(c => c.assetCode === "CNY")! };
}
describe("D22 native account reconciliation", () => {
  it("preserves 18 decimal tail and rejects Number/exponent/truncation or missing values", () => {
    expect(d22Units("999999999999999999.000000000000000001")).toBe(BigInt("999999999999999999000000000000000001"));
    for (const v of [1, null, undefined, "1e2", "1.0000000000000000001", "", "NaN"]) expect(() => d22Units(v)).toThrow();
  });
  it("no reliable opening stays unknown without deriving a zero or reverse-balancing", async () => {
    const x = d22Fixture(), service = createMibanD22Service(x.deps); await service.observe(actor, { ...account, requestId: D22_CLOSE });
    const s = await service.summary(actor, { ...account, closingId: D22_CLOSE });
    expect(s.currencies.every(c => c.status === "unknown" && c.difference === null && c.expectedClosing === null)).toBe(true);
    expect(s.currencies[0].gaps).toContain("missing_reliable_opening"); expect(s.currencies.every(c => c.mibanPayments === null && c.mibanRefunds === null && c.otherObservedNet === null)).toBe(true);
  });
  it("shared actual debit is counted once by exact source and string entry ID, not equal amount/time", async () => {
    const x = d22Fixture(); const { cny } = await pair(x, () => { x.f.funding = [d22Funding("-10.000000000000000001")]; x.f.payments = [d22Payment("10", "6"), d22Payment("11", "4.000000000000000001")]; });
    expect(cny.mibanPayments).toBe("10.000000000000000001"); expect(cny.closingTotal).toBe("89.999999999999999999"); expect(cny.difference).toBe("0"); expect(cny.status).toBe("matched_in_scope"); expect(cny.entryIds).toEqual(["funding:9007199254740993"]);
    expect(x.f.trace.every(t => t.db === x.db)).toBe(true);
  });
  it("adjacent unsafe-number-size IDs and equal amounts remain distinct debits", async () => {
    const x = d22Fixture(); const { cny } = await pair(x, () => { x.f.funding = [d22Funding("-10", "9007199254740992"), d22Funding("-10", "9007199254740993", "[CNY]米伴订单原币扣款 #11")]; x.f.payments = [d22Payment("10", "10", "9007199254740992"), d22Payment("11", "10", "9007199254740993")]; });
    expect(cny.mibanPayments).toBe("20"); expect(cny.entryIds).toHaveLength(2); expect(cny.status).toBe("matched_in_scope");
  });
  it("whole native refunds use actual linked positive entry and never a status flag alone", async () => {
    const x = d22Fixture(); x.f.funding = [d22Funding()]; x.f.payments = [d22Payment()];
    const { cny } = await pair(x, () => { x.f.funding.push(d22Funding("10", "9007199254740994", "[CNY]米伴订单原币退款 #10")); x.f.payments[0].refund_entry_id = "9007199254740994"; x.f.payments[0].refunded = "1"; });
    expect(cny.mibanRefunds).toBe("10"); expect(cny.status).toBe("matched_in_scope");
  });
  it("partial refund binds execution, original payment and account and retains native tail", async () => {
    const x = d22Fixture(), execution = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"; x.f.funding = [d22Funding()]; x.f.payments = [d22Payment()];
    const { cny } = await pair(x, () => { x.f.funding.push(d22Funding("0.000000000000000001", "9007199254740994", `[CNY]米伴订单部分原币退款 #10 execution:${execution}`)); x.f.refunds.push({ execution_id: execution, order_id: "10", user_id: D22_ACCOUNT, asset_code: "CNY", amount: "0.000000000000000001", payment_entry_id: "9007199254740993", refund_entry_id: "9007199254740994" }); });
    expect(cny.mibanRefunds).toBe("0.000000000000000001"); expect(cny.difference).toBe("0");
  });
  it.each(["[CNY]任意备注 米伴订单原币扣款 #10", "[CNY]米伴订单原币扣款 #100", "[CNY]米伴订单原币扣款 #10 trailing"])("untrusted funding note %s remains unknown", async note => {
    const x = d22Fixture(); const { cny } = await pair(x, () => { x.f.funding = [d22Funding("-10", "9007199254740993", note)]; x.f.payments = [d22Payment()]; });
    expect(cny.status).toBe("unknown"); expect(cny.difference).toBeNull(); expect(cny.mibanPayments).toBe("0");
  });
  it("unrelated wallet sources are shown as gaps, never silently included to balance the account", async () => {
    const x = d22Fixture(); const { cny } = await pair(x, () => { x.f.funding = [d22Funding("5", "2", "[CNY]人工存款")]; });
    expect(cny.otherObservedNet).toBe("5"); expect(cny.gaps).toContain("other_or_unverified_source_outside_miban_scope"); expect(cny.expectedClosing).toBeNull(); expect(cny.difference).toBeNull();
  });
  it("funding freeze changes occupancy not total spending or net income", async () => {
    const x = d22Fixture(); const { cny } = await pair(x, () => { x.f.holds = [{ id: "99", asset_code: "CNY", amount: "7.000000000000000001", released_amount: "0", status: "active" }]; });
    expect(cny.closingFrozen).toBe("7.000000000000000001"); expect(cny.closingAvailable).toBe("92.999999999999999999"); expect(cny.mibanPayments).toBe("0"); expect(cny.difference).toBe("0");
  });
  it("invalid freeze and mutable base changes stay unknown, not a fabricated balanced ledger", async () => {
    const x = d22Fixture(); const { cny } = await pair(x, () => { x.f.base.cny_base = "101"; x.f.holds = [{ asset_code: "CNY", amount: "1", released_amount: "2", status: "active" }]; });
    expect(cny.status).toBe("unknown"); expect(cny.closingFrozen).toBeNull(); expect(cny.gaps).toContain("mutable_base_changed_without_canonical_event");
  });
  it("crypto actual balance difference keeps 18 places and is not netted against another currency", async () => {
    const x = d22Fixture(); x.f.balances = [{ asset_code: "BTC", available_balance: "1", frozen_balance: "0.1" }, { asset_code: "ETH", available_balance: "2", frozen_balance: "0" }];
    const { result } = await pair(x, () => { x.f.balances[0].available_balance = "1.000000000000000001"; x.f.balances[1].available_balance = "1.999999999999999999"; });
    expect(result.currencies.find(r => r.assetCode === "BTC")?.difference).toBe("0.000000000000000001"); expect(result.currencies.find(r => r.assetCode === "ETH")?.difference).toBe("-0.000000000000000001"); expect(result.currencies.filter(r => r.status === "difference")).toHaveLength(2);
  });
  it("real crypto payment/refund provenance is checked rather than mixed with funding IDs", async () => {
    const x = d22Fixture(); x.f.balances = [{ asset_code: "BTC", available_balance: "2", frozen_balance: "0.1" }];
    const { result } = await pair(x, () => { x.f.crypto = [{ id: "9007199254740993", user_id: D22_ACCOUNT, asset_code: "BTC", amount: "-0.2", note: "irrelevant", event_type: "miban_payment", request_id: "miban_payment_10_BTC" }]; x.f.payments = [d22Payment("10", "0.2", "9007199254740993", "BTC")]; x.f.balances[0].available_balance = "1.8"; });
    const btc = result.currencies.find(r => r.assetCode === "BTC")!; expect(btc.mibanPayments).toBe("0.2"); expect(btc.difference).toBe("0"); expect(btc.entryIds).toEqual(["crypto:9007199254740993"]);
  });
  it("snapshot-only fake payment and dangling refund do not make empty rows matched", async () => {
    const x = d22Fixture(); const { cny } = await pair(x, () => { x.f.payments = [{ ...d22Payment(), refunded: "1", refund_entry_id: "15" }]; });
    expect(cny.status).toBe("unknown"); expect(cny.gaps).toContain("payment_snapshot_without_verified_original_entry"); expect(cny.gaps).toContain("refund_snapshot_without_verified_original_entry");
  });
  it("mutation of historical source is detected rather than ignoring already-seen entry", async () => {
    const x = d22Fixture(); x.f.funding = [d22Funding()]; x.f.payments = [d22Payment()]; const { cny } = await pair(x, () => { x.f.funding[0].amount = "-11"; });
    expect(cny.gaps).toContain("historical_source_changed_or_deleted"); expect(cny.status).toBe("unknown");
  });
  it("late lower entry ID is a boundary gap even though no Number conversion exists", async () => {
    const x = d22Fixture(); x.f.funding = [d22Funding("-10", "20")]; x.f.payments = [d22Payment("10", "10", "20")]; const { cny } = await pair(x, () => { x.f.funding.push(d22Funding("-5", "19", "[CNY]米伴订单原币扣款 #11")); x.f.payments.push(d22Payment("11", "5", "19")); });
    expect(cny.gaps).toContain("non_monotonic_or_late_source"); expect(cny.difference).toBeNull();
  });
  it("missing original tables become explicit unknown, read paths never lazily create them", async () => {
    const x = d22Fixture(); x.f.absent = "FROM af_manual_balances"; const { cny } = await pair(x);
    expect(cny.status).toBe("unknown"); expect(cny.closingTotal).toBeNull(); expect(cny.gaps).toContain("missing_source:af_manual_balances"); expect(x.f.trace.some(t => /CREATE|ALTER/i.test(t.sql))).toBe(false);
  });
  it("corrupt refund self-reference is unknown without recursive proof or fabricated zero", async () => {
    const x = d22Fixture(); const { cny } = await pair(x, () => { x.f.funding = [d22Funding("10", "9007199254740993", "[CNY]米伴订单原币退款 #10")]; x.f.payments = [{ ...d22Payment(), refund_entry_id: "9007199254740993", refunded: "1" }]; });
    expect(cny.status).toBe("unknown"); expect(cny.difference).toBeNull(); expect(cny.mibanRefunds).toBe("0");
  });
  it("cross-account shared allocation and historical binding changes are not omitted from proof", async () => {
    const x = d22Fixture(); const first = await pair(x, () => { x.f.funding = [d22Funding()]; x.f.payments = [d22Payment(), { ...d22Payment("11", "1"), user_id: "99", buyer_id: "99" }]; });
    expect(first.cny.status).toBe("unknown"); expect(first.cny.mibanPayments).toBe("0");
    const y = d22Fixture(); y.f.funding = [d22Funding()]; y.f.payments = [d22Payment()]; const second = await pair(y, () => { y.f.payments[0].buyer_id = "99"; });
    expect(second.cny.gaps).toContain("historical_payment_binding_changed_or_deleted"); expect(second.cny.difference).toBeNull();
    expect(y.f.isolationSetup.length).toBe(y.f.begin);
  });
  it("source outage and over-limit rows fail closed rather than partial amounts", async () => {
    const x = d22Fixture(), service = createMibanD22Service(x.deps); x.f.fail = "FROM af_manual_balances";
    await expect(service.observe(actor, { ...account, requestId: D22_OPEN })).rejects.toThrow("outage"); expect(x.f.observations.size).toBe(0);
    x.f.fail = ""; x.f.funding = Array.from({ length: 2001 }, (_, i) => d22Funding("1", String(i + 1), "[CNY]other"));
    await expect(service.observe(actor, { ...account, requestId: D22_OPEN })).rejects.toThrow("2000"); expect(x.f.observations.size).toBe(0);
  });
});

describe("D22 authorization, persistent cases and read-only SQL", () => {
  it("uses real current actor read and account lock before any source/replay; stale ctx admin cannot authorize", async () => {
    const x = d22Fixture(), service = createMibanD22Service(x.deps); x.f.role = "user";
    await expect(service.observe({ id: 7, role: "super_admin" }, { ...account, requestId: D22_OPEN })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(x.f.trace).toHaveLength(1); expect(x.f.trace[0].sql).toBe("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE");
  });
  it("revocation forbids observation UUID replay and CSV before private I/O", async () => {
    const x = d22Fixture(), { service, input } = await pair(x); x.f.role = "user"; x.f.trace.length = 0;
    await expect(service.observe(actor, { ...account, requestId: D22_CLOSE })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(service.csv(actor, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(x.f.trace.every(t => t.sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE")).toBe(true);
  });
  it("original identity middleware rejects viewing-as before protected DB login read", async () => {
    const x = d22Fixture(), caller = createMibanD22Router(x.deps).createCaller({ user: { id: 7, role: "super_admin" }, realUser: { id: 8 }, isViewingAs: true } as any);
    await expect(caller.observations(account)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(x.f.begin).toBe(0);
  });
  it("account absence and cross-account snapshot IDs fail before private snapshot return", async () => {
    const x = d22Fixture(), { service } = await pair(x);
    await expect(service.summary(actor, { accountId: "9", closingId: D22_CLOSE })).rejects.toThrow("观察不存在");
    x.f.accountExists = false; await expect(service.observations(actor, account)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("observations are immutable with digest verification and original idempotent receipt", async () => {
    const x = d22Fixture(), service = createMibanD22Service(x.deps); const original = await service.observe(actor, { ...account, requestId: D22_OPEN }); x.f.base.cny_base = "1";
    const replay = await service.observe(actor, { ...account, requestId: D22_OPEN }); expect(replay).toEqual(original); expect(x.f.observations.size).toBe(1);
    x.f.observations.get(D22_OPEN).observation_json.balances[0].total = "999";
    await expect(service.summary(actor, { ...account, closingId: D22_OPEN })).rejects.toThrow("摘要不一致");
  });
  it("observation UUID input/actor conflicts and reversed opening/closing fail closed", async () => {
    const x = d22Fixture(), { service } = await pair(x);
    await expect(service.observe({ id: 6 }, { ...account, requestId: D22_OPEN })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(service.summary(actor, { ...account, openingId: D22_CLOSE, closingId: D22_OPEN })).rejects.toThrow("按顺序");
  });
  it("unknown case creation, exact UUID replay, manual closure preserve difference and do not adjust funds", async () => {
    const x = d22Fixture(), { service } = await pair(x); const input = { ...account, closingId: D22_CLOSE, requestId: D22_REQUEST, assetCode: "CNY", note: "核实缺期初" };
    const original = await service.openCase(actor, input); expect(original.result.difference).toBeNull(); expect(original.financialEffect).toBe("none"); expect(x.f.cases.size).toBe(1);
    expect(await service.openCase(actor, input)).toEqual(original); expect(x.f.events.size).toBe(1);
    const closed = await service.reviewCase(actor, { ...account, caseId: D22_CASE, expectedVersion: 1, requestId: "55555555-5555-4555-8555-555555555555", status: "closed", note: "确认缺口交接", evidenceReference: "内部凭证/001" });
    expect(closed.status).toBe("closed"); expect(closed.result).toEqual(original.result); expect(closed.version).toBe(2); expect(closed.financialEffect).toBe("none");
    expect(x.f.trace.filter(t => /^(INSERT|UPDATE|DELETE)/i.test(t.sql)).every(t => /^(?:INSERT INTO|UPDATE) miban_d22_/i.test(t.sql))).toBe(true);
    expect(x.f.trace.some(t => /\b(?:CREATE|ALTER|DROP|TRUNCATE)\b/i.test(t.sql))).toBe(false);
  });
  it("case UUID collision and current-role revocation cannot replay a private result", async () => {
    const x = d22Fixture(), { service } = await pair(x); const input = { ...account, closingId: D22_CLOSE, requestId: D22_REQUEST, assetCode: "CNY", note: "缺口" };
    await service.openCase(actor, input); await expect(service.openCase(actor, { ...input, note: "改内容" })).rejects.toMatchObject({ code: "CONFLICT" });
    x.f.role = "user"; await expect(service.openCase(actor, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("audit late failure rolls back newly created case and releases executor", async () => {
    const x = d22Fixture(), { service } = await pair(x); x.f.fail = "INSERT INTO miban_d22_events";
    await expect(service.openCase(actor, { ...account, closingId: D22_CLOSE, requestId: D22_REQUEST, assetCode: "CNY", note: "缺口" })).rejects.toThrow("outage");
    expect(x.f.cases.size).toBe(0); expect(x.f.events.size).toBe(0); expect(x.f.releases).toBe(x.f.begin);
  });
  it("matched-in-scope result cannot create a misleading difference case", async () => {
    const x = d22Fixture(), { service, input } = await pair(x); await expect(service.openCase(actor, { ...input, requestId: D22_REQUEST, assetCode: "CNY", note: "假差额" })).rejects.toThrow("仅为未知或真实差额"); expect(x.f.cases.size).toBe(0);
  });
  it("read APIs execute only SELECT and rollback; no DDL or source write even with missing own tables", async () => {
    const x = d22Fixture(), { service, input } = await pair(x); x.f.trace.length = 0; const commits = x.f.commits;
    await service.observations(actor, account); await service.summary(actor, input); await service.csv(actor, input); await service.cases(actor, account);
    expect(x.f.trace.every(t => /^SELECT /i.test(t.sql))).toBe(true); expect(x.f.commits).toBe(commits);
    x.f.absent = "FROM miban_d22_cases"; await expect(service.cases(actor, account)).rejects.toThrow("不会建表"); expect(x.f.trace.some(t => /CREATE/i.test(t.sql))).toBe(false);
  });
  it.each(["UPDATE users SET balance=0", "SELECT 1; DELETE FROM users", "SELECT SLEEP(1)", "SELECT GET_LOCK('x',1)", "SELECT 1 INTO OUTFILE '/tmp/x'", "SELECT 1 /* hint */", "SELECT @x:=1", "SELECT LOAD_FILE('/etc/passwd')", "SELECT * FROM users FOR UPDATE"])("SQL facade rejects %s before database execution", async sql => {
    const x = d22Fixture(); await expect(d22ReadOnlyExecutor(x.db).execute(sql)).rejects.toThrow("副作用SQL"); expect(x.f.trace).toHaveLength(0);
  });
  it("CSV preserves exact strings and single-currency rows with spreadsheet-safe quoted text", async () => {
    const x = d22Fixture(), { result, service, input } = await pair(x); const exported = await service.csv(actor, input);
    expect(exported.content).toContain("\uFEFF"); expect(exported.content).toContain(`\"'${D22_ACCOUNT}\"`); expect(exported.content).toContain("verified_miban_only"); expect(exported.content).not.toContain("total_cny");
    const injected = structuredClone(result); injected.currencies[0].gaps = ["=HYPERLINK(\"evil\")\nnext"]; expect(d22Csv(injected)).toContain(`\"'=HYPERLINK(\"\"evil\"\")\nnext\"`);
  });
  it("mobile internal panel has no adjustment entry and root/schema/UI need explicit integration patch", () => {
    const ui = readFileSync(new URL("../client/src/pages/miban/miban-architecture-d22-panel.tsx", import.meta.url), "utf8");
    expect(ui).toContain("trpc.mibanD22.summary.useQuery"); expect(ui).toContain("trpc.mibanD22.csv.useQuery"); expect(ui).toContain("trpc.mibanD22.openCase.useMutation"); expect(ui).toContain("sm:grid-cols-2"); expect(ui).not.toMatch(/\bfetch\(|\baxios\b|adjustBalance|window\.prompt/);
  });
});
