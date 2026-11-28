// D26 isolated fixture copied unchanged from the existing B suite; guards/projection NOT mocked.
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import net from "node:net";
import tls from "node:tls";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
vi.mock("./_core/env", () => ({
  ENV: { cookieSecret: "B_ISOLATED", databaseUrl: "", devBypassAuth: false },
}));
vi.mock("./db", () => ({
  getDbTransactionConnection: () => {
    throw new Error("DEFAULT_DB_FORBIDDEN");
  },
  getDbConnection: () => {
    throw new Error("DEFAULT_DB_FORBIDDEN");
  },
  getActiveZidingLoginBlock: async () => null,
  setCurrentIsGuest: () => {},
}));
import {
  createMibanSettlementStatementsService,
  createMibanSettlementStatementsRouter,
  assertMibanStatementOrderDeletableInTransaction,
} from "./miban-settlement-statements";
import {
  snapshotMibanSettlementInTransaction,
  readMibanSettlementProjectionInTransaction,
  type SettlementConnection,
} from "./miban-settlement";
import { captureMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";
import {
  statementBeijingDayBoundary,
  statementCsvCell,
  statementTotals,
  statementPeriodSchema,
} from "../shared/miban-settlement-statements";
const NOW = Date.parse("2026-11-28T10:00:00Z"),
  CREATED = Date.parse("2026-11-28T09:00:00Z"),
  ADMIN = { id: 99, role: "super_admin" },
  MEMBER = { id: 10, role: "parent" };
const PERIOD = { supplierId: 1, startAt: CREATED, endAt: CREATED + 1 };
const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const rule = {
  feeRate: "0.02",
  feeBase: "net_native_received",
  discountBearer: "supplier",
  discountTreatment: "included_in_sale_price_no_extra_payable",
  settlementTrigger: "payment_saved",
  delayDays: 0,
  contractReference: "B_SYNTHETIC_CONTRACT",
  note: "虚构合同",
};
function fixture() {
  const sql = new DatabaseSync(":memory:");
  sql.function("UNIX_TIMESTAMP", (value: string | null) =>
    value == null
      ? null
      : Date.parse(
          value.includes("T") ? value : value.replace(" ", "T") + "Z"
        ) / 1000
  );
  sql.exec(`
 CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);CREATE TABLE miban_suppliers(id INTEGER PRIMARY KEY,active INTEGER);CREATE TABLE miban_supplier_members(supplier_id INTEGER,user_id INTEGER,active INTEGER);
 CREATE TABLE miban_orders(id INTEGER PRIMARY KEY,orderNo TEXT,userId INTEGER,ingredients TEXT,totalPrice TEXT,status TEXT,createdAt TEXT,confirmedAt TEXT);
 CREATE TABLE miban_order_sellers(order_id INTEGER,supplier_id INTEGER,seller_json TEXT);CREATE TABLE miban_supplier_order_scope(order_id INTEGER,supplier_id INTEGER,source TEXT);
 CREATE TABLE miban_order_wallet_payments(id INTEGER PRIMARY KEY,order_id INTEGER,user_id INTEGER,asset_code TEXT,amount TEXT,price_cny TEXT,price_usdt TEXT,cny_value TEXT,quoted_at TEXT,created_at TEXT,payment_entry_id TEXT,refunded INTEGER,refund_entry_id TEXT,refunded_at TEXT);
 CREATE TABLE af_manual_balances(id TEXT PRIMARY KEY,user_id INTEGER,amount TEXT,note TEXT,created_at TEXT);
 CREATE TABLE ai_wallet_asset_entries(id TEXT PRIMARY KEY,user_id INTEGER,asset_code TEXT,amount TEXT,event_type TEXT,request_id TEXT,created_at TEXT);
 CREATE TABLE miban_aftersale_cases(id INTEGER,order_id INTEGER,status TEXT,refund_status TEXT,user_id INTEGER,order_no TEXT,wallet_payments_json TEXT);CREATE TABLE miban_aftersale_requests(id INTEGER,order_id INTEGER,status TEXT);
 CREATE TABLE miban_aftersale_item_cases(id INTEGER,order_id INTEGER,user_id INTEGER,supplier_id INTEGER,status TEXT,active_order_id INTEGER,data_json TEXT,kind TEXT,version INTEGER);
 CREATE TABLE miban_benefit_usages(id INTEGER,storefront TEXT,user_id INTEGER,rule_id TEXT,snapshot_json TEXT);CREATE TABLE miban_benefit_usage_orders(storefront TEXT,usage_id INTEGER,user_id INTEGER,order_id INTEGER,total_cents TEXT);
 CREATE TABLE miban_settlement_rules(supplier_id INTEGER,version INTEGER,rule_json TEXT,saved_at INTEGER,order_cutoff INTEGER,actor_id INTEGER);
 CREATE TABLE miban_settlement_ledgers(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id INTEGER UNIQUE,supplier_id INTEGER,version INTEGER,snapshot_json TEXT,state_json TEXT,external_payment_json TEXT,review_flag_json TEXT,created_at INTEGER,updated_at INTEGER);
 CREATE TABLE miban_settlement_events(id INTEGER PRIMARY KEY AUTOINCREMENT,event_key TEXT UNIQUE,ledger_id INTEGER,supplier_id INTEGER,actor_id INTEGER,action TEXT,input_hash TEXT,before_json TEXT,after_json TEXT,response_json TEXT,evidence_reference TEXT,note TEXT,created_at INTEGER);
 CREATE TABLE miban_order_financial_evidence(order_id INTEGER PRIMARY KEY,source_hash TEXT,snapshot_json TEXT,actor_id INTEGER,created_at_ms INTEGER);
 CREATE TABLE miban_aftersale_item_refund_executions(execution_id TEXT,asset_code TEXT,case_id INTEGER,order_id INTEGER,user_id INTEGER,amount TEXT,payment_entry_id TEXT,refund_entry_id TEXT,items_json TEXT,actor_id INTEGER,created_at_ms INTEGER,PRIMARY KEY(execution_id,asset_code),UNIQUE(asset_code,refund_entry_id));
 CREATE TABLE miban_settlement_statements(id TEXT PRIMARY KEY,supplier_id INTEGER,start_at INTEGER,end_at INTEGER,revision INTEGER,version INTEGER,content_hash TEXT,platform_actor INTEGER,supplier_actor INTEGER,open_dispute INTEGER,created_at INTEGER,UNIQUE(supplier_id,start_at,end_at));
 CREATE TABLE miban_settlement_statement_revisions(statement_id TEXT,revision INTEGER,as_of INTEGER,content_hash TEXT,snapshot_json TEXT,PRIMARY KEY(statement_id,revision));
 CREATE TABLE miban_settlement_statement_orders(order_id TEXT PRIMARY KEY,supplier_id INTEGER,statement_id TEXT);
 CREATE TABLE miban_settlement_statement_events(event_key TEXT PRIMARY KEY,statement_id TEXT,revision INTEGER,statement_version INTEGER,actor_id INTEGER,action TEXT,input_hash TEXT,event_json TEXT,response_json TEXT,created_at INTEGER);
 INSERT INTO users VALUES(99,'super_admin'),(10,'parent'),(50,'parent'),(20,'parent');INSERT INTO miban_suppliers VALUES(1,1),(2,1);INSERT INTO miban_supplier_members VALUES(1,10,1),(2,20,1);
 `);
  const run = (s: string, p: any[] = []) => sql.prepare(s).run(...p),
    all = (s: string, p: any[] = []): any[] => sql.prepare(s).all(...p);
  const ingredients = [
    {
      kind: "limited_product",
      productKey: "B_FACTORY_ONLY",
      skuId: "9007199254741007",
      quantity: 2,
      lineTotalCny: "100",
      commissionEligible: false,
      benefitSnapshot: {
        storefront: "miban-limited",
        originalCny: 120,
        paidCny: 100,
        savedCny: 20,
        ruleId: null,
      },
    },
  ];
  run("INSERT INTO miban_orders VALUES(?,?,?,?,?,?,?,?)", [
    100,
    "B-SYNTHETIC-100",
    50,
    JSON.stringify(ingredients),
    "100",
    "packing",
    "2026-11-28 09:00:00",
    null,
  ]);
  run("INSERT INTO miban_order_sellers VALUES(?,?,?)", [
    100,
    1,
    JSON.stringify({
      supplierId: 1,
      legalName: "B虚构法定商家",
      entityType: "company",
      profileVersion: 1,
      source: "order_snapshot",
      status: "verified",
    }),
  ]);
  run("INSERT INTO miban_supplier_order_scope VALUES(?,?,?)", [
    100,
    1,
    "new_order",
  ]);
  run(
    "INSERT INTO miban_order_wallet_payments VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [
      1,
      100,
      50,
      "CNY",
      "100",
      "1",
      "0.14",
      "100",
      "2026-11-28T08:59:00Z",
      "2026-11-28 09:00:00",
      "9007199254740993",
      0,
      null,
      null,
    ]
  );
  run("INSERT INTO af_manual_balances VALUES(?,?,?,?,?)", [
    "9007199254740993",
    50,
    "-100",
    "[CNY]米伴订单原币扣款 #100",
    "2026-11-28T09:00:00Z",
  ]);
  run("INSERT INTO miban_settlement_rules VALUES(?,?,?,?,?,?)", [
    1,
    1,
    JSON.stringify(rule),
    CREATED - 1000,
    99,
    99,
  ]);
  const trace: string[] = [];
  let failSql = "",
    commitFail = false,
    rollbackFail = false,
    casFail = false,
    ensureCount = 0;
  const factory = async (): Promise<SettlementConnection> => ({
    beginTransaction: async () => {
      trace.push("BEGIN");
      sql.exec("BEGIN");
    },
    commit: async () => {
      trace.push("COMMIT");
      if (commitFail) throw new Error("commit uncertain");
      sql.exec("COMMIT");
    },
    rollback: async () => {
      trace.push("ROLLBACK");
      sql.exec("ROLLBACK");
      if (rollbackFail) throw new Error("rollback uncertain");
    },
    release: () => {
      trace.push("RELEASE");
    },
    execute: async (original, p = []) => {
      trace.push(original);
      if (original.startsWith("CREATE")) throw new Error("DDL_FORBIDDEN");
      if (failSql && original.includes(failSql))
        throw new Error("injected SQL failure");
      if (casFail && original.startsWith("UPDATE miban_settlement_statements"))
        return [{ affectedRows: 0 }, []];
      const translated = original.replace(/\s+FOR (?:UPDATE|SHARE)\b/g, "");
      try {
        if (translated.startsWith("SELECT")) return [all(translated, p), []];
        const r = run(translated, p);
        return [
          {
            affectedRows: Number(r.changes),
            insertId: String(r.lastInsertRowid),
          },
          [],
        ];
      } catch (e: any) {
        if (e.message.includes("no such table")) e.code = "ER_NO_SUCH_TABLE";
        throw e;
      }
    },
  });
  const deps = {
    connection: factory,
    ensureInfrastructure: async () => {
      ensureCount++;
    },
    now: () => NOW,
  };
  const svc = createMibanSettlementStatementsService(deps);
  async function physical<T>(work: (db: SettlementConnection) => Promise<T>) {
    const db = await factory();
    await db.beginTransaction();
    try {
      const r = await work(db);
      await db.commit();
      return r;
    } catch (e) {
      await db.rollback();
      throw e;
    } finally {
      db.release?.();
    }
  }
  const prepare = () =>
    physical(async db => {
      await snapshotMibanSettlementInTransaction(db, 100, 50);
      await captureMibanOrderFinancialEvidenceInTransaction(db, "100", 50);
    });
  const generate = (n = 1) =>
    svc.adminGenerate(ADMIN, { ...PERIOD, requestId: uuid(n) });
  const command = (d: any, action: any, n = 2) => ({
    ...PERIOD,
    id: d.id,
    expectedRevision: d.revision,
    expectedVersion: d.version,
    expectedContentHash: d.contentHash,
    requestId: uuid(n),
    action,
    note: "B虚构核对说明",
    evidenceReference: "B内部证据",
  });
  // Exclude period fields from strict command input.
  const cmd = (d: any, action: any, n = 2) => {
    const x = command(d, action, n);
    const { startAt, endAt, ...rest } = x;
    return rest;
  };
  const refund = (
    execution = uuid(91),
    amount = "50",
    start = 0,
    quantity = 1,
    entry = "9007199254741009"
  ) => {
    const lineKey = "0000:B_FACTORY_ONLY:9007199254741007";
    run("INSERT INTO af_manual_balances VALUES(?,?,?,?,?)", [
      entry,
      50,
      amount,
      `[CNY]米伴订单部分原币退款 #100 execution:${execution}`,
      "2026-11-28T09:10:00Z",
    ]);
    const caseId = String(start + 1);
    run("INSERT INTO miban_aftersale_item_cases VALUES(?,?,?,?,?,?,?,?,?)", [caseId,100,50,1,"refunded",null,JSON.stringify({kind:"partial_refund",items:[{lineKey,quantity}],executionId:execution}),"partial_refund",3]);
    run(
      "INSERT INTO miban_aftersale_item_refund_executions VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      [
        execution,
        "CNY",
        caseId,
        100,
        50,
        amount,
        "9007199254740993",
        entry,
        JSON.stringify([{ lineKey, start, quantity }]),
        99,
        CREATED + 1000,
      ]
    );
  };
  return {
    sql,
    run,
    all,
    trace,
    deps,
    svc,
    factory,
    physical,
    prepare,
    generate,
    cmd,
    refund,
    ensureCount: () => ensureCount,
    fail: (v: string) => {
      failSql = v;
    },
    commitFail: () => {
      commitFail = true;
    },
    rollbackFail: () => {
      rollbackFail = true;
    },
    casFail: () => {
      casFail = true;
    },
  };
}
let f: ReturnType<typeof fixture>;
beforeEach(() => {
  vi.stubEnv("NETWORK_FAIL_CLOSED", "1");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("DEV_BYPASS_AUTH", "false");
  vi.stubEnv("KUAIDI100_SUBSCRIPTION_ENABLED", "false");
  const block = () => {
    throw new Error("B_NETWORK_FORBIDDEN");
  };
  vi.spyOn(net, "connect").mockImplementation(block);
  vi.spyOn(net, "createConnection").mockImplementation(block);
  vi.spyOn(tls, "connect").mockImplementation(block);
  vi.stubGlobal("fetch", block);
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  f = fixture();
});
afterEach(() => {
  f.sql.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
import { createMibanSettlementService } from "./miban-settlement";
describe("D26接线候选同executor真实service导出", () => {
  it("真实资金projection导出只读，包含合同确认和长流水且无PII", async () => {
    await f.prepare(); const d = await f.generate();
    const p = await f.svc.adminCommand(ADMIN, f.cmd(d, "confirm", 2));
    await f.svc.myCommand(MEMBER, f.cmd(p, "confirm", 3));
    f.trace.length = 0;
    const ensuredBeforeExport = f.ensureCount();
    const out = await f.svc.myExport(MEMBER, { supplierId: 1, id: d.id });
    expect(out.csv).toContain('"100"');
    expect(out.csv).toContain("B_SYNTHETIC_CONTRACT");
    expect(out.csv).toContain("9007199254740993");
    expect(out.csv).toContain("平台当前确认人");
    expect(out.csv).toContain("商家当前确认人");
    expect(out.csv).toContain("confirm");
    expect(out.csv).not.toMatch(/userId|buyerId|ingredients|phone|address|wallet|B虚构法定商家/);
    expect(out.importInstructions).toMatch(/18位/);
    expect(out.sourceCurrent).toBe(true);
    expect(f.trace.filter(s => /^(CREATE|INSERT|UPDATE|DELETE)/.test(s))).toEqual([]);
    expect(f.trace.filter(s => s === "BEGIN")).toHaveLength(1);
    expect(f.trace.filter(s => s === "COMMIT")).toHaveLength(1);
    expect(f.trace.some(s => /FROM users.*FOR SHARE/.test(s))).toBe(true);
    expect(f.trace.some(s => /supplier_members.*FOR UPDATE/.test(s))).toBe(true);
    expect(f.trace.some(s => /supplier_order_scope.*FOR SHARE/.test(s))).toBe(true);
    expect(f.ensureCount()).toBe(ensuredBeforeExport);
  });
  it("撤权后即使ctx旧角色和旧导出编号重用仍拒绝，不建表", async () => {
    await f.prepare(); const d = await f.generate();
    await f.svc.myExport(MEMBER, { supplierId: 1, id: d.id });
    f.run("UPDATE miban_supplier_members SET active=0 WHERE user_id=10"); f.trace.length = 0;
    await expect(f.svc.myExport(MEMBER, { supplierId: 1, id: d.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace.some(s => s.includes("statement_revisions"))).toBe(false);
    f.run("UPDATE users SET role='parent' WHERE id=99");
    await expect(f.svc.adminExport(ADMIN, { supplierId: 1, id: d.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace.some(s => s.startsWith("CREATE"))).toBe(false);
  });
  it("跨商家当前成员、伪造supplierId、冻结后订单scope变更全部拒绝", async () => {
    await f.prepare(); const d = await f.generate();
    await expect(f.svc.myExport({ id: 20, role: "super_admin" }, { supplierId: 1, id: d.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(f.svc.myExport({ id: 20 }, { supplierId: 2, id: d.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.run("UPDATE miban_supplier_order_scope SET supplier_id=2 WHERE order_id=100");
    await expect(f.svc.myExport(MEMBER, { supplierId: 1, id: d.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("真实外付后退款用现有投影显示待扣回，旧冻结失效而原金额不覆盖", async () => {
    await f.prepare(); const d = await f.generate();
    const settlement = createMibanSettlementService(f.deps);
    await settlement.adminRegisterExternalPayment(ADMIN, { id: 1, expectedVersion: 1, requestId: uuid(77), evidenceReference: "D26_TEST_PAID_REFERENCE", note: "虚构线下支付证据", paidAt: "2026-11-28T09:30:00Z", assets: [{ assetCode: "CNY", amount: "98" }] });
    f.refund(); f.trace.length = 0;
    const out = await f.svc.myExport(MEMBER, { supplierId: 1, id: d.id });
    expect(out.sourceCurrent).toBe(false);
    expect(out.csv).toContain("D26_TEST_PAID_REFERENCE");
    expect(out.csv).toContain("2026-11-28T09:30:00.000Z");
    expect(out.csv).toContain("当前锁内核对（非旧冻结）");
    expect(out.csv).toContain('"待扣回","CNY","49"');
    expect(out.csv).toContain("来源已变化，旧确认失效");
    expect(out.csv).toContain('"CNY","100","0","2","98"');
    expect(f.trace.filter(s => /^(INSERT|UPDATE|DELETE|CREATE)/.test(s))).toEqual([]);
    expect(f.all("SELECT amount FROM af_manual_balances ORDER BY id").map(a => a.amount)).toEqual(["-100", "50"]);
  });
  it("现存读取失败或缺证表不返回空CSV和零", async () => {
    await f.prepare(); const d = await f.generate();
    f.fail("FROM miban_order_financial_evidence");
    await expect(f.svc.myExport(MEMBER, { supplierId: 1, id: d.id })).rejects.toThrow(/SQL failure/);
    f.fail(""); f.run("DROP TABLE miban_aftersale_item_refund_executions");
    await expect(f.svc.adminExport(ADMIN, { supplierId: 1, id: d.id })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("显式文本XLSX复用相同作用域，不扩大只读接口", async () => {
    await f.prepare(); const d = await f.generate(); f.trace.length = 0;
    const out = await f.svc.myExport(MEMBER, { supplierId: 1, id: d.id, format: "xlsx" });
    expect(out.filename).toMatch(/\.xlsx$/); expect(out.xlsxBase64).toBeTruthy(); expect(out.csv).toBe("");
    expect(f.trace.filter(s => /^(CREATE|INSERT|UPDATE|DELETE)/.test(s))).toEqual([]);
    f.run("UPDATE miban_supplier_members SET active=0 WHERE user_id=10");
    await expect(f.svc.myExport(MEMBER, { supplierId: 1, id: d.id, format: "xlsx" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
