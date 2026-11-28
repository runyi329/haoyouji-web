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
  fundingPolicy: {
    contractType: "net_received_no_topup",
    contractCheckedAtMs: CREATED - 1000,
    signedEvidenceReference: "B_SYNTHETIC_SIGNED_CONTRACT",
    supplierAcceptanceEvidenceReference: "B_SYNTHETIC_SUPPLIER_ACCEPTANCE",
    supplierResponsibleId: "10",
    platformSupervisorId: "99",
    responsibilityEvidenceReference: "B_SYNTHETIC_RESPONSIBILITY_RECORD",
    freightResponsibility: "supplier",
    commissionDifferenceResponsibility: "supplier",
    recoveryResponsibility: "supplier",
    buyerFeedbackHours: 24,
  },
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
 CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);CREATE TABLE miban_suppliers(id INTEGER PRIMARY KEY,active INTEGER,name TEXT GENERATED ALWAYS AS ('B_SYNTHETIC_SUPPLIER_' || id) VIRTUAL);CREATE TABLE miban_supplier_members(supplier_id INTEGER,user_id INTEGER,active INTEGER);
 CREATE TABLE miban_d10_exit_plans(supplier_id INTEGER PRIMARY KEY,version INTEGER,plan_json TEXT,stopped_at_ms INTEGER,updated_at_ms INTEGER);
 CREATE TABLE miban_d11_member_capabilities(supplier_id INTEGER,user_id INTEGER,member_id INTEGER,version INTEGER,responsibility TEXT,job_title TEXT,capabilities_json TEXT,operator_id INTEGER,updated_at_ms INTEGER,PRIMARY KEY(supplier_id,user_id));
 CREATE TABLE miban_orders(id INTEGER PRIMARY KEY,orderNo TEXT,userId INTEGER,ingredients TEXT,totalPrice TEXT,status TEXT,createdAt TEXT,confirmedAt TEXT);
 CREATE TABLE miban_order_sellers(order_id INTEGER,supplier_id INTEGER,seller_json TEXT);CREATE TABLE miban_supplier_order_scope(order_id INTEGER,supplier_id INTEGER,source TEXT);
 CREATE TABLE miban_order_wallet_payments(id INTEGER PRIMARY KEY,order_id INTEGER,user_id INTEGER,asset_code TEXT,amount TEXT,price_cny TEXT,price_usdt TEXT,cny_value TEXT,quoted_at TEXT,created_at TEXT,payment_entry_id TEXT,refunded INTEGER,refund_entry_id TEXT,refunded_at TEXT);
 CREATE TABLE af_manual_balances(id TEXT PRIMARY KEY,user_id INTEGER,amount TEXT,note TEXT,created_at TEXT);
 CREATE TABLE ai_wallet_asset_entries(id TEXT PRIMARY KEY,user_id INTEGER,asset_code TEXT,amount TEXT,event_type TEXT,request_id TEXT,created_at TEXT);
 CREATE TABLE miban_aftersale_cases(id INTEGER,order_id INTEGER,status TEXT,refund_status TEXT,user_id INTEGER,order_no TEXT,wallet_payments_json TEXT,type TEXT,supplier_id INTEGER,version INTEGER,active_order_id INTEGER);CREATE TABLE miban_aftersale_requests(id INTEGER,order_id INTEGER,status TEXT);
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
  // Explicit synthetic financial roles only: not sales/inventory/address grants.
  // SQLite rowid is the durable membership identity for this three-column fixture.
  // Real D11 reads still recheck current users, active supplier and active member.
  const financialCapabilities = {
    fulfillment: false, aftersale: false, editBasics: false, inventory: false,
    export: true, financeConfirm: true, fullAddress: false,
  };
  for (const member of all("SELECT rowid AS member_id,supplier_id,user_id FROM miban_supplier_members")) {
    run("INSERT INTO miban_d11_member_capabilities VALUES(?,?,?,?,?,?,?,?,?)", [
      member.supplier_id, member.user_id, member.member_id, 1, "employee",
      "B虚构财务对账岗位", JSON.stringify(financialCapabilities), ADMIN.id, CREATED - 1000,
    ]);
  }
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
      let translated = original.replace(/\s+FOR (?:UPDATE|SHARE)\b/g, "");
      if (original.includes("FROM miban_supplier_members")) {
        translated = translated.replace("CAST(id AS CHAR) AS memberId", "CAST(rowid AS TEXT) AS memberId");
      }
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
describe("B 周期真实service与双方冻结", () => {
  it("同executor A真实资金proof + B投影生成，没有资金/DDL写", async () => {
    await f.prepare();
    f.trace.length = 0;
    const d = await f.generate();
    expect(d.lines[0].assets[0]).toMatchObject({
      received: "100",
      refunded: "0",
      fee: "2",
      payable: "98",
      paymentEntryId: "9007199254740993",
    });
    expect(d.status).toBe("awaiting_confirmation");
    expect(d.id).toMatch(/^[1-9]\d{0,19}$/);
    expect(
      f.trace
        .filter(s => /^(INSERT|UPDATE|DELETE)/.test(s))
        .every(s => s.includes("miban_settlement_statement"))
    ).toBe(true);
  });
  it("边界包含开始不含结束与空周期拒绝", async () => {
    await f.prepare();
    expect((await f.svc.adminPreview(ADMIN, PERIOD)).lines).toHaveLength(1);
    await expect(
      f.svc.adminPreview(ADMIN, {
        ...PERIOD,
        startAt: CREATED - 1,
        endAt: CREATED,
      })
    ).rejects.toThrow(/没有/);
    await expect(
      f.svc.adminPreview(ADMIN, { ...PERIOD, endAt: NOW + 1 })
    ).rejects.toThrow(/未来/);
  });
  it("双方不同本人同revision确认才对齐", async () => {
    await f.prepare();
    const d = await f.generate();
    const p = await f.svc.adminCommand(ADMIN, f.cmd(d, "confirm"));
    expect(p.status).toBe("awaiting_confirmation");
    const aligned = await f.svc.myCommand(MEMBER, f.cmd(p, "confirm", 3));
    expect(aligned.status).toBe("aligned");
    expect(aligned.platformConfirmedBy).toBe(99);
    expect(aligned.supplierConfirmedBy).toBe(10);
  });
  it("平台不能同本人签商家侧", async () => {
    await f.prepare();
    f.run("INSERT INTO miban_supplier_members VALUES(1,99,1)");
    const d = await f.generate();
    const p = await f.svc.adminCommand(ADMIN, f.cmd(d, "confirm"));
    await expect(
      f.svc.myCommand(ADMIN, f.cmd(p, "confirm", 3))
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("异议答复不自动确认，双方必须重签", async () => {
    await f.prepare();
    const d = await f.generate();
    const dispute = await f.svc.myCommand(MEMBER, f.cmd(d, "dispute"));
    expect(dispute.status).toBe("disputed");
    await expect(
      f.svc.adminCommand(ADMIN, f.cmd(dispute, "confirm", 3))
    ).rejects.toThrow(/异议/);
    const reply = await f.svc.adminCommand(ADMIN, f.cmd(dispute, "respond", 4));
    expect(reply.status).toBe("awaiting_confirmation");
    expect(reply.platformConfirmedBy).toBeNull();
    expect(reply.supplierConfirmedBy).toBeNull();
    expect(reply.events.map(e => e.action)).toEqual([
      "generate",
      "dispute",
      "respond",
    ]);
  });
  it("实际部分退款来源变化失效，修订不可覆盖旧冻结", async () => {
    await f.prepare();
    const d = await f.generate();
    f.refund();
    const current = await f.svc.myDetail(MEMBER, { supplierId: 1, id: d.id });
    expect(current.status).toBe("source_changed");
    expect(current.lines[0].assets[0].refunded).toBe("0");
    await expect(
      f.svc.myCommand(MEMBER, f.cmd(current, "confirm"))
    ).rejects.toThrow(/来源/);
    const { action, ...input } = f.cmd(current, "confirm", 3);
    const revised = await f.svc.adminRevise(ADMIN, input);
    expect(revised.revision).toBe(2);
    expect(revised.lines[0].assets[0]).toMatchObject({
      refunded: "50",
      fee: "1",
      payable: "49",
    });
    expect(
      f.all("SELECT * FROM miban_settlement_statement_revisions")
    ).toHaveLength(2);
    expect(revised.supplierConfirmedBy).toBeNull();
  });
  it("多次真实退款累计不重复且全额零费用", async () => {
    await f.prepare();
    f.refund();
    f.refund(uuid(92), "50", 1, 1, "9007199254741010");
    const d = await f.generate();
    expect(d.lines[0].assets[0]).toMatchObject({
      refunded: "100",
      fee: "0",
      payable: "0",
    });
    expect(d.lines[0].classification).toBe("refunded");
  });
  it("已登记外付遇部分退款保留证据待扣回，不扣商家钱包", async () => {
    await f.prepare();
    f.run("UPDATE miban_settlement_ledgers SET external_payment_json=?", [
      JSON.stringify({
        assets: [{ assetCode: "CNY", amount: "98" }],
        evidenceReference: "B_EXT",
        note: "未核验",
        label: "非系统打款",
      }),
    ]);
    f.refund();
    const d = await f.generate();
    expect(d.lines[0].classification).toBe("external_payment_recorded");
    expect(d.lines[0].recoveryAssets).toEqual([
      { assetCode: "CNY", amount: "49" },
    ]);
    expect(f.all("SELECT * FROM af_manual_balances")).toHaveLength(2);
  });
  it("售后暂缓、合同未到期、缺证不混成可付", async () => {
    await f.prepare();
    f.run(
      "INSERT INTO miban_aftersale_item_cases(id,order_id,user_id,supplier_id,status,active_order_id,data_json) VALUES(1,100,50,1,'approved',100,NULL)"
    );
    expect((await f.generate()).lines[0].classification).toBe("aftersale_hold");
  });
  it("未冻结历史分配待核对，不能确认豁免", async () => {
    await f.prepare();
    f.run("DELETE FROM miban_order_financial_evidence");
    const d = await f.generate();
    expect(d.lines[0].classification).toBe("needs_review");
    expect(d.totals[0].payable).toBeNull();
    await expect(f.svc.myCommand(MEMBER, f.cmd(d, "confirm"))).rejects.toThrow(
      /缺证/
    );
  });
  it.each(["amount", "owner", "entry"])(
    "真实退款%s破坏不能产生假应结",
    async field => {
      await f.prepare();
      f.refund();
      if (field === "amount")
        f.run("UPDATE af_manual_balances SET amount='49' WHERE amount='50'");
      if (field === "owner")
        f.run("UPDATE af_manual_balances SET user_id=20 WHERE amount='50'");
      if (field === "entry")
        f.run("DELETE FROM af_manual_balances WHERE amount='50'");
      const d = await f.generate();
      expect(d.lines[0].classification).toBe("needs_review");
      expect(d.lines[0].assets[0].payable).toBeNull();
    }
  );
  it("原币18位与大流水ID精确，不混人民币参考", async () => {
    f.run(
      "UPDATE miban_order_wallet_payments SET asset_code='ETH',amount='9007199254740993.123456789012345678',price_cny='1',cny_value='9007199254740993.123456789012345678'"
    );
    f.run("DELETE FROM af_manual_balances");
    f.run("INSERT INTO ai_wallet_asset_entries VALUES(?,?,?,?,?,?,?)", [
      "9007199254740993",
      50,
      "ETH",
      "-9007199254740993.123456789012345678",
      "miban_payment",
      "miban_payment_100_ETH",
      "2026-11-28T09:00:00Z",
    ]);
    await f.prepare();
    const d = await f.generate();
    expect(d.lines[0].assets[0].received).toBe(
      "9007199254740993.123456789012345678"
    );
    expect(d.lines[0].assets[0].fee).toBe("180143985094819.862469135780246913");
    expect(d.lines[0].assets[0].paymentEntryId).toBe("9007199254740993");
  });
  it("一atto守恒", async () => {
    f.run(
      "UPDATE miban_order_wallet_payments SET asset_code='ETH',amount='0.000000000000000001',price_cny='1',cny_value='0.000000000000000001'"
    );
    f.run("DELETE FROM af_manual_balances");
    f.run("INSERT INTO ai_wallet_asset_entries VALUES(?,?,?,?,?,?,?)", [
      "9007199254740993",
      50,
      "ETH",
      "-0.000000000000000001",
      "miban_payment",
      "miban_payment_100_ETH",
      "2026-11-28T09:00:00Z",
    ]);
    await f.prepare();
    const d = await f.generate();
    expect(d.totals[0].fee).toBe("0");
    expect(d.totals[0].payable).toBe("0.000000000000000001");
  });
  it("CNY低于分的付款证据安全阻断不舍入", async () => {
    f.run(
      "UPDATE miban_order_wallet_payments SET amount='0.000000000000000001',price_cny='1',cny_value='0.000000000000000001'"
    );
    f.run("UPDATE af_manual_balances SET amount='-0.000000000000000001'");
    await expect(f.prepare()).rejects.toThrow(/最小记账单位/);
    expect(f.all("SELECT * FROM miban_settlement_statements")).toHaveLength(0);
  });
  it("UUID重放不多写，异内容冲突，重叠拒绝", async () => {
    await f.prepare();
    const d = await f.generate();
    expect((await f.generate()).id).toBe(d.id);
    expect(f.all("SELECT * FROM miban_settlement_statements")).toHaveLength(1);
    await expect(
      f.svc.adminGenerate(ADMIN, {
        ...PERIOD,
        endAt: CREATED + 2,
        requestId: uuid(1),
      })
    ).rejects.toThrow(/UUID/);
    await expect(f.generate(2)).rejects.toThrow(/重叠/);
  });
  it("同版本不同UUID只允许一个CAS变更", async () => {
    await f.prepare();
    const d = await f.generate();
    await f.svc.myCommand(MEMBER, f.cmd(d, "dispute"));
    await expect(
      f.svc.adminCommand(ADMIN, f.cmd(d, "register_evidence", 3))
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("旧ctx管理员撤权及商家UUID重放撤权均拒绝", async () => {
    await f.prepare();
    const d = await f.generate();
    await f.svc.myCommand(MEMBER, f.cmd(d, "dispute"));
    f.run("UPDATE miban_supplier_members SET active=0 WHERE user_id=10");
    await expect(
      f.svc.myCommand(MEMBER, f.cmd(d, "dispute"))
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.run("UPDATE users SET role='parent' WHERE id=99");
    await expect(f.generate(3)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("跨商家单/行不可访问", async () => {
    await f.prepare();
    const d = await f.generate();
    await expect(
      f.svc.myDetail({ id: 20 }, { supplierId: 2, id: d.id })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      f.svc.myCommand(MEMBER, { ...f.cmd(d, "dispute"), lineOrderId: "101" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("授权前不ensure，preflight后撤权业务重验", async () => {
    f.run("UPDATE users SET role='parent' WHERE id=99");
    await expect(f.generate()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.ensureCount()).toBe(0);
    f.run("UPDATE users SET role='super_admin' WHERE id=99");
    const svc = createMibanSettlementStatementsService({
      ...f.deps,
      ensureInfrastructure: async () => {
        f.run("UPDATE users SET role='parent' WHERE id=99");
      },
    });
    await expect(
      svc.adminGenerate(ADMIN, { ...PERIOD, requestId: uuid(1) })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each([
    "miban_settlement_statement_revisions",
    "miban_aftersale_item_cases",
    "miban_settlement_ledgers",
  ])("缺表%s安全阻断，读取不DDL", async table => {
    await f.prepare();
    f.run("DROP TABLE " + table);
    await expect(f.generate()).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    expect(f.all("SELECT * FROM miban_settlement_statements")).toHaveLength(0);
    expect(f.trace.some(s => s.startsWith("CREATE"))).toBe(false);
  });
  it.each([
    "INSERT INTO miban_settlement_statement_orders",
    "INSERT INTO miban_settlement_statement_events",
  ])("%s中途失败整笔回滚", async query => {
    await f.prepare();
    f.fail(query);
    await expect(f.generate()).rejects.toThrow(/SQL/);
    expect(f.all("SELECT * FROM miban_settlement_statements")).toHaveLength(0);
    expect(
      f.all("SELECT * FROM miban_settlement_statement_revisions")
    ).toHaveLength(0);
  });
  it("CAS affectedRows0回滚无假成功", async () => {
    await f.prepare();
    const d = await f.generate();
    f.casFail();
    await expect(
      f.svc.myCommand(MEMBER, f.cmd(d, "dispute"))
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(
      f.all("SELECT * FROM miban_settlement_statements")[0].open_dispute
    ).toBe(0);
  });
  it("commit不确定不是成功，rollback不确定不重投", async () => {
    await f.prepare();
    f.commitFail();
    await expect(f.generate()).rejects.toThrow(/提交结果不确定/);
    expect(f.all("SELECT * FROM miban_settlement_statements")).toHaveLength(0);
  });
  it("rollback不确定返回核对而非失败存证", async () => {
    await f.prepare();
    f.fail("INSERT INTO miban_settlement_statement_events");
    f.rollbackFail();
    await expect(f.generate()).rejects.toThrow(/回滚结果不确定/);
    expect(f.all("SELECT * FROM miban_settlement_statements")).toHaveLength(0);
  });
  it("导出服务端冻结完整数据白名单，无PII/钱包", async () => {
    await f.prepare();
    const d = await f.generate();
    const csv = await f.svc.myExport(MEMBER, { supplierId: 1, id: d.id });
    expect(csv.csv).toContain('"100"');
    expect(csv.csv).toContain(d.contentHash);
    expect(csv.csv).not.toMatch(
      /userId|buyerId|ingredients|phone|address|wallet|B虚构法定商家/
    );
    expect(csv.label).toMatch(/非付款/);
  });
  it("证据登记只是单据事件，不登记逐单外付", async () => {
    await f.prepare();
    const d = await f.generate();
    await f.svc.adminCommand(ADMIN, f.cmd(d, "register_evidence"));
    expect(
      f.all("SELECT external_payment_json FROM miban_settlement_ledgers")[0]
        .external_payment_json
    ).toBeNull();
    expect(f.all("SELECT * FROM af_manual_balances")).toHaveLength(1);
  });
  it("projection借同executor，无另连无写且锁序", async () => {
    await f.prepare();
    f.trace.length = 0;
    await f.physical(db =>
      readMibanSettlementProjectionInTransaction(db, {
        actor: MEMBER,
        supplierId: 1,
        orderId: "100",
        now: NOW,
      })
    );
    expect(f.trace.filter(s => /^(INSERT|UPDATE|CREATE)/.test(s))).toEqual([]);
    expect(f.trace.filter(s => s === "BEGIN")).toHaveLength(1);
    const order = f.trace.findIndex(s => s.includes("FROM miban_orders"));
    const ledger = f.trace.findIndex(s =>
      s.includes("FROM miban_settlement_ledgers")
    );
    expect(order).toBeLessThan(ledger);
  });
  it("候选超过500拒绝不截断", async () => {
    await f.prepare();
    for (let id = 101; id <= 600; id++) {
      f.run(
        "INSERT INTO miban_orders SELECT ?,orderNo,userId,ingredients,totalPrice,status,createdAt,confirmedAt FROM miban_orders WHERE id=100",
        [id]
      );
      f.run("INSERT INTO miban_supplier_order_scope VALUES(?,1,'new_order')", [
        id,
      ]);
    }
    await expect(f.svc.adminPreview(ADMIN, PERIOD)).rejects.toThrow(/超过500/);
    expect(f.all("SELECT * FROM miban_settlement_statements")).toHaveLength(0);
  });
  it("真实router授权成功生成/商家详情", async () => {
    await f.prepare();
    const admin = createMibanSettlementStatementsRouter(f.deps).createCaller({
      user: ADMIN,
    } as any);
    const d = await admin.adminGenerate({ ...PERIOD, requestId: uuid(1) });
    const member = createMibanSettlementStatementsRouter(f.deps).createCaller({
      user: MEMBER,
    } as any);
    expect(
      (await member.myDetail({ supplierId: 1, id: d.id })).contentHash
    ).toBe(d.contentHash);
  });
  it("not_due合同时间单列不混可结", async () => {
    await f.prepare();
    const row = f.all("SELECT snapshot_json FROM miban_settlement_ledgers")[0];
    const snap = JSON.parse(row.snapshot_json);
    snap.rule.rule.delayDays = 1;
    f.run("UPDATE miban_settlement_ledgers SET snapshot_json=?", [
      JSON.stringify(snap),
    ]);
    expect((await f.generate()).lines[0].classification).toBe("not_due");
  });
  it("原订单付款源变化失效且缺真实资金不假应结", async () => {
    await f.prepare();
    const d = await f.generate();
    f.run("UPDATE af_manual_balances SET amount='-99'");
    expect(
      (await f.svc.myDetail(MEMBER, { supplierId: 1, id: d.id })).status
    ).toBe("source_changed");
  });
  it("合法外付登记旧账本在新实际部分退款sync消费累计", async () => {
    await f.prepare();
    f.refund();
    const { syncMibanSettlementInTransaction } = await import(
      "./miban-settlement"
    );
    const current = await f.physical(db =>
      syncMibanSettlementInTransaction(db, 100, 99, "B_REAL_PARTIAL_SYNC")
    );
    expect(current.assets[0]).toMatchObject({
      refunded: "50",
      fee: "1",
      payable: "49",
    });
  });
  it("真实A证据SQL错误不能降级unknown出单", async () => {
    await f.prepare();
    f.fail("FROM miban_order_financial_evidence");
    await expect(f.generate()).rejects.toThrow(/SQL failure/);
    expect(f.all("SELECT * FROM miban_settlement_statements")).toHaveLength(0);
  });
  it("A退款证据表缺失安全拒绝而非零退款", async () => {
    await f.prepare();
    f.run("DROP TABLE miban_aftersale_item_refund_executions");
    await expect(f.generate()).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    expect(f.all("SELECT * FROM miban_settlement_statements")).toHaveLength(0);
  });
  it("删除guard冻结单阻断与缺表failclosed，同executor无写", async () => {
    await f.prepare();
    await f.generate();
    await expect(
      f.physical(db =>
        assertMibanStatementOrderDeletableInTransaction(db, "100")
      )
    ).rejects.toThrow(/禁止硬删除/);
    f.run("DROP TABLE miban_settlement_statement_orders");
    await expect(
      f.physical(db =>
        assertMibanStatementOrderDeletableInTransaction(db, "101")
      )
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("JSON递归键序差异不导致摘要变化", async () => {
    await f.prepare();
    const d = await f.generate();
    const row = f.all(
      "SELECT snapshot_json FROM miban_settlement_statement_revisions"
    )[0];
    const value = JSON.parse(row.snapshot_json);
    const reordered = Object.fromEntries(
      Object.keys(value)
        .reverse()
        .map(k => [k, value[k]])
    );
    f.run("UPDATE miban_settlement_statement_revisions SET snapshot_json=?", [
      JSON.stringify(reordered),
    ]);
    expect(
      (await f.svc.myDetail(MEMBER, { supplierId: 1, id: d.id })).sourceCurrent
    ).toBe(true);
  });
  it("真实router strict输入/身份代入先阻断", async () => {
    const caller = createMibanSettlementStatementsRouter(f.deps).createCaller({
      user: ADMIN,
      realUser: { id: 50 },
      isViewingAs: true,
    } as any);
    await expect(
      caller.adminGenerate({ ...PERIOD, requestId: uuid(1) })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const honest = createMibanSettlementStatementsRouter(f.deps).createCaller({
      user: ADMIN,
    } as any);
    await expect(
      honest.adminPreview({ ...PERIOD, actorId: 99 } as any)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(f.trace).toEqual([]);
  });
});
describe("B 日期/导出/精度边界", () => {
  it("北京闰日明确UTC且非法自然日拒绝", () => {
    expect(statementBeijingDayBoundary("2024-02-29")).toBe(
      Date.parse("2024-02-28T16:00:00Z")
    );
    expect(() => statementBeijingDayBoundary("2026-02-29")).toThrow();
    expect(
      statementPeriodSchema.safeParse({ ...PERIOD, endAt: CREATED }).success
    ).toBe(false);
  });
  it.each(["=SUM(A1)", " +123", "\t@cmd", "\r-2"])(
    "CSV公式安全转义%s",
    value => {
      expect(statementCsvCell(value)).toBe("\"'" + value + '"');
    }
  );
  it("CSV引号换行不破列", () => {
    expect(statementCsvCell('a,"b\nc')).toBe('"a,""b\nc"');
  });
  it("逐单费用相加不按周期新费率重算且未知留null", () => {
    const lines: any[] = [
      {
        classification: "reconcilable",
        assets: [
          {
            assetCode: "CNY",
            received: "0.000000000000000001",
            refunded: "0",
            fee: "0",
            payable: "0.000000000000000001",
          },
        ],
      },
      {
        classification: "reconcilable",
        assets: [
          {
            assetCode: "CNY",
            received: "0.000000000000000001",
            refunded: "0",
            fee: "0",
            payable: "0.000000000000000001",
          },
        ],
      },
      {
        classification: "needs_review",
        assets: [
          {
            assetCode: "USDT",
            received: "1",
            refunded: "0",
            fee: null,
            payable: null,
          },
        ],
      },
    ];
    const totals = statementTotals(lines);
    expect(totals.find(x => x.assetCode === "CNY")).toMatchObject({
      fee: "0",
      payable: "0.000000000000000002",
    });
    expect(totals.find(x => x.assetCode === "USDT")).toMatchObject({
      payable: null,
      unknownPayableCount: 1,
    });
  });
});
