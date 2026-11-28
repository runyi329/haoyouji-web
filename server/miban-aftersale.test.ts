import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
const bridge = vi.hoisted(() => ({ factory: null as any }));
vi.mock("./_core/env", () => ({
  ENV: { cookieSecret: "fake-executor-test-only-signing-key" },
}));
vi.mock("./db", () => ({
  getDbTransactionConnection: () => bridge.factory(),
  getDbConnection: () => {
    throw new Error("禁止生产连接");
  },
  getActiveZidingLoginBlock: async () => null,
  setCurrentIsGuest: () => {},
}));
import {
  createMibanAftersaleService,
  createMibanAftersaleRouter,
  hasOpenMibanAftersale,
  assertMibanOrderNoOpenAftersale,
  ensureMibanAftersaleInfrastructure,
  type AftersaleConnection,
} from "./miban-aftersale";
import {
  mibanAftersaleProcessSchema,
  mibanAftersaleSubmitSchema,
} from "../shared/miban-aftersale";
import { withGlobalWalletTransaction } from "./wallet-funding-guard";

type State = {
  users: any[];
  orders: any[];
  cases: any[];
  events: any[];
  legacy: any[];
  funds: any[];
  histories: any[];
  payments: any[];
  commissions: any[];
  sku: any;
  movements: any[];
  inventoryAudits: any[];
  benefitsRestored: number;
  inventoryVersion: string;
  exitPlans: any[];
  memberCapabilities: any[];
  cancellationPolicies: any[];
  casePolicySnapshots: any[];
};
const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const buyer = { id: 1, role: "parent" };
const merchant = { id: 2, role: "parent" };
const admin = { id: 9, role: "super_admin" };
const submit = (n = 1) => ({
  orderId: 10,
  orderNo: "MB10",
  type: "refund" as const,
  reason: "未发货申请退款",
  requestId: uuid(n),
});
const process = (n = 2, extra: any = {}) => ({
  id: 1,
  action: "approve_refund" as const,
  supplierId: 3,
  expectedVersion: 1,
  requestId: uuid(n),
  ...extra,
});
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

class FakeDatabase {
  state: State = {
    users: [
      { id: 1, role: "parent" },
      { id: 2, role: "parent" },
      { id: 9, role: "super_admin" },
    ],
    orders: [
      {
        id: 10,
        userId: 1,
        orderNo: "MB10",
        status: "packing",
        walletDeductCny: "0",
        walletDeductUsdt: "0",
      },
    ],
    cases: [],
    events: [],
    legacy: [],
    funds: [],
    histories: [],
    commissions: [{ id: 8, order_id: 10, status: "pending" }],
    payments: [
      {
        id: 1,
        order_id: 10,
        user_id: 1,
        asset_code: "CNY",
        amount: "3.25",
        price_cny: "1",
        price_usdt: "0.125",
        cny_value: "3.25",
        quoted_at: "2026-11-28T00:00:00Z",
        payment_entry_id: "9007199254740993",
        refunded: 0,
      },
      {
        id: 2,
        order_id: 10,
        user_id: 1,
        asset_code: "USDT",
        amount: "2",
        price_cny: "8",
        price_usdt: "1",
        cny_value: "16",
        quoted_at: "2026-11-28T00:00:00Z",
        payment_entry_id: "9007199254740994",
        refunded: 0,
      },
    ],
    sku: { stock_qty: 4 },
    movements: [
      {
        id: 1,
        product_key: "real",
        sku_id: "real-sku",
        event_type: "order_deduct",
        delta_qty: -2,
        order_id: 10,
      },
    ],
    inventoryAudits: [],
    benefitsRestored: 0,
    inventoryVersion:"0",
    exitPlans: [],
    // Only this fixture's original active merchant has the two capabilities
    // required by its existing aftersale/refund calls. Membership and current
    // supplier activity remain separate live SQL checks in the real guards.
    memberCapabilities: [{
      supplier_id: "3", user_id: "2", member_id: "32", version: "1",
      responsibility: "employee", job_title: "虚构测试售后及退款核对岗位",
      capabilities_json: JSON.stringify({
        fulfillment: false, aftersale: true, editBasics: false,
        inventory: false, export: false, financeConfirm: true, fullAddress: false,
      }),
      updated_at_ms: Date.UTC(2026, 10, 28),
    }],
    cancellationPolicies: [],
    casePolicySnapshots: [],
  };
  active = 1;
  member = 1;
  supplierId: number | null = 3;
  missingNew = false;
  missingLegacy = true;
  missingScope = false;
  fail = "";
  logs: string[] = [];
  tail: Promise<void> = Promise.resolve();
  factory = async (): Promise<AftersaleConnection> => {
    let local: State | null = null;
    let unlock: (() => void) | null = null;
    const db: AftersaleConnection = {
      beginTransaction: async () => {
        const previous = this.tail;
        this.tail = new Promise<void>(resolve => {
          unlock = resolve;
        });
        await previous;
        local = clone(this.state);
        this.logs.push("BEGIN");
      },
      commit: async () => {
        this.logs.push("COMMIT");
        if (this.fail === "commit") throw new Error("commit failed");
        if (local) this.state = local;
        local = null;
        unlock?.();
        unlock = null;
      },
      rollback: async () => {
        this.logs.push("ROLLBACK");
        local = null;
        unlock?.();
        unlock = null;
      },
      release: () => {
        this.logs.push("RELEASE");
      },
      execute: async (raw: string, v: any[] = []) => {
        const sql = raw.replace(/\s+/g, " ").trim();
        this.logs.push(sql);
        const s = local ?? this.state;
        const result = (value: any) => [clone(value), []];
        const absent = () => {
          throw Object.assign(new Error("table absent"), {
            code: "ER_NO_SUCH_TABLE",
          });
        };
        if (this.fail && sql.includes(this.fail))
          throw new Error(`injected ${this.fail}`);
        if (sql.startsWith("CREATE TABLE")) {
          if (local) throw new Error("DDL inside transaction forbidden");
          this.missingNew = false;
          return result({ affectedRows: 0 });
        }
        if (sql.includes("miban_aftersale_cases") && this.missingNew) absent();
        if (sql.includes("miban_aftersale_requests") && this.missingLegacy)
          absent();
        if (sql.includes("miban_supplier_order_scope") && this.missingScope)
          absent();
        if (sql.startsWith("SELECT id,role FROM users"))
          return result(s.users.filter(u => u.id === v[0]));
        if (
          sql.startsWith("SELECT id, COALESCE(balance") ||
          sql.startsWith("SELECT id FROM users")
        )
          return result(s.users.filter(u => u.id === v[0]));
        if (sql === "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE")
          return result(s.exitPlans.filter(p => String(p.supplier_id) === String(v[0])));
        if (sql === "SELECT CAST(id AS CHAR) AS id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE")
          return result(String(v[0]) === "3" ? [{ id: "3", name: "虚构测试商家", active: this.active }] : []);
        if (sql === "SELECT CAST(id AS CHAR) AS memberId,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE")
          return result(String(v[0]) === "3" && String(v[1]) === "2" ? [{ memberId: "32", active: this.member }] : []);
        if (sql === "SELECT CAST(version AS CHAR) AS version,member_id,responsibility,job_title,capabilities_json,updated_at_ms FROM miban_d11_member_capabilities WHERE supplier_id=? AND user_id=? FOR UPDATE")
          return result(s.memberCapabilities.filter(g => g.supplier_id === String(v[0]) && g.user_id === String(v[1])));
        if (sql === "SELECT * FROM miban_d21_cancellation_policies ORDER BY version DESC FOR SHARE")
          return result([...s.cancellationPolicies].sort((a, b) => b.version - a.version));
        if (sql === "INSERT INTO miban_d21_case_policy_snapshots (case_id,order_id,user_id,policy_json,requested_at_ms) VALUES (?,?,?,?,?)") {
          if (s.casePolicySnapshots.some(p => p.case_id === v[0])) throw new Error("duplicate case policy snapshot");
          s.casePolicySnapshots.push({ case_id: v[0], order_id: v[1], user_id: v[2], policy_json: v[3], requested_at_ms: v[4] });
          return result({ affectedRows: 1 });
        }
        if ((sql.startsWith("SELECT id,active FROM miban_suppliers")||sql.startsWith("SELECT active,id FROM miban_suppliers")))
          return result(String(v[0]) === "3" ? [{ id: 3, active: this.active }] : []);
        if ((sql.startsWith("SELECT active FROM miban_supplier_members")||sql.startsWith("SELECT active,user_id FROM miban_supplier_members")))
          return result(
            String(v[0]) === "3" && String(v[1]) === "2" ? [{ active: this.member }] : []
          );
        if (sql.startsWith("SELECT supplier_id,seller_json FROM miban_order_sellers"))
          return result([{supplier_id:this.supplierId,seller_json:JSON.stringify({source:"order_snapshot",status:this.supplierId==null?"needs_review":"verified",supplierId:this.supplierId,legalName:"虚构测试卖家"})}]);
        if (sql.startsWith("SELECT supplier_id AS supplierId"))
          return result(
            this.supplierId == null ? [] : [{ supplierId: this.supplierId }]
          );
        if (
          sql.startsWith("SELECT * FROM miban_orders") || sql.startsWith("SELECT o.* FROM miban_orders") ||
          sql.startsWith("SELECT id, userId, status FROM miban_orders")
        )
          return result(s.orders.filter(o => o.id === v[0]));
        if (sql.startsWith("SELECT id,order_id,user_id,order_no,supplier_id"))
          return result(s.cases.filter(c => c.id === v[0]));
        if (sql.startsWith("SELECT * FROM miban_aftersale_cases WHERE id"))
          return result(s.cases.filter(c => c.id === v[0]));
        if (sql.includes("FROM miban_aftersale_cases WHERE order_id"))
          return result(s.cases.filter(c => c.order_id === v[0]));
        if (sql.startsWith("SELECT * FROM miban_aftersale_events"))
          return result(
            s.events.filter(e => e.actor_id === v[0] && e.request_id === v[1])
          );
        if (sql.startsWith("SELECT id,status FROM miban_aftersale_requests"))
          return result(s.legacy.filter(c => c.order_id === v[0]));
        if (sql.startsWith("INSERT INTO miban_aftersale_cases")) {
          if (s.cases.some(c => c.active_order_id === v[0]))
            throw new Error("duplicate active order");
          const id = s.cases.length + 1;
          s.cases.push({
            id,
            order_id: v[0],
            order_no: v[1],
            user_id: v[2],
            supplier_id: v[3],
            type: v[4],
            reason: v[5],
            status: "pending",
            refund_status: v[6],
            active_order_id: v[7],
            version: 1,
            created_at: "2026-11-28 00:00:00",
            admin_reply: null,
            wallet_payments_json: null,
          });
          return result({ insertId: id });
        }
        if (sql.startsWith("INSERT INTO miban_aftersale_events")) {
          if (s.events.some(e => e.actor_id === v[1] && e.request_id === v[2]))
            throw new Error("duplicate request");
          s.events.push({
            case_id: v[0],
            actor_id: v[1],
            request_id: v[2],
            action: v[3],
            input_hash: v[4],
            before_json: v[5],
            after_json: v[6],
            response_json: v[7],
          });
          return result({ insertId: s.events.length });
        }
        if (sql.startsWith("UPDATE miban_aftersale_cases SET status=?")) {
          const row = s.cases.find(
            c => c.id === v[5] && c.version === v[6] && c.status === v[7]
          );
          if (!row) return result({ affectedRows: 0 });
          Object.assign(row, {
            status: v[0],
            refund_status: v[1],
            admin_reply: v[2],
            wallet_payments_json: v[3],
            active_order_id: v[4],
            version: row.version + 1,
          });
          return result({ affectedRows: 1 });
        }
        if (
          sql.startsWith("UPDATE miban_aftersale_cases SET status='escalated'")
        ) {
          const row = s.cases.find(
            c => c.id === v[0] && c.version === v[1] && c.status === v[2]
          );
          if (!row) return result({ affectedRows: 0 });
          row.status = "escalated";
          row.version++;
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("SELECT a.*,u.name AS userName")) {
          return result(
            s.cases
              .filter(c =>
                s.orders.some(
                  o =>
                    o.id === c.order_id &&
                    o.userId === c.user_id &&
                    o.orderNo === c.order_no
                )
              )
              .filter(c =>
                sql.includes("WHERE o.userId")
                  ? c.user_id === v[0]
                  : sql.includes("WHERE a.supplier_id")
                    ? c.supplier_id === v[0] && this.supplierId === v[1]
                    : true
              )
          );
        }
        if (sql.startsWith("SELECT a.id,a.order_id,a.order_no"))
          return result(
            s.legacy
              .filter(c =>
                s.orders.some(
                  o =>
                    o.id === c.order_id &&
                    o.userId === c.user_id &&
                    o.orderNo === c.order_no
                )
              )
              .filter(c =>
                sql.includes("WHERE o.userId")
                  ? c.user_id === v[0]
                  : sql.includes("WHERE s.supplier_id")
                    ? this.supplierId === v[0]
                    : true
              )
          );
        if(sql.startsWith("SELECT execution_id FROM miban_aftersale_item_refund_executions"))return [[]];
        if(sql.startsWith("SELECT order_id,user_id,amount,asset_code FROM miban_order_wallet_payments WHERE payment_entry_id"))return result(s.payments.filter(p=>String(p.payment_entry_id)===String(v[0])&&p.asset_code===v[1]));
        if (sql.startsWith("SELECT * FROM miban_order_wallet_payments"))
          return result(
            s.payments.filter(p =>
              sql.includes(" IN (")
                ? v.includes(p.order_id)
                : p.order_id === v[0]
            )
          );
        if (sql.startsWith("SELECT id, status FROM miban_commissions"))
          return result(s.commissions.filter(c => c.order_id === v[0]));
        if (sql.startsWith("SELECT ledger_id FROM af_manual_balances"))
          return result([]);
        if (sql.startsWith("INSERT INTO af_manual_balances")) {
          const id = s.funds.length + 1;
          s.funds.push({
            id,
            ledger_id: v[0],
            user_id: v[1],
            amount: v[2],
            note: v[3],
          });
          return result({ insertId: id });
        }
        if (sql.startsWith("SELECT id,user_id,amount,note,created_at FROM af_manual_balances")) {
          const original = String(v[0])==="9007199254740993"?{id:v[0],user_id:1,amount:"-3.25",note:"[CNY]米伴订单原币扣款 #10",created_at:"2026-11-28T00:00:00Z"}:String(v[0])==="9007199254740994"?{id:v[0],user_id:1,amount:"-2",note:"[扣款] 米伴订单原币扣款 #10",created_at:"2026-11-28T00:00:00Z"}:null;
          return result(original?[original]:s.funds.filter(f=>String(f.id)===String(v[0])).map(f=>({...f,created_at:"2026-11-28T00:00:00Z"})));
        }
        if(sql.startsWith("INSERT IGNORE INTO miban_inventory_versions"))return result({});
        if(sql.startsWith("SELECT CAST(version AS CHAR)"))return result([{version:s.inventoryVersion}]);
        if(sql.startsWith("UPDATE miban_inventory_versions")){if(s.inventoryVersion!==v[3])return result({affectedRows:0});s.inventoryVersion=v[0];return result({affectedRows:1});}
        if (sql.startsWith("SELECT * FROM miban_aftersale_item_cases"))return result([]);
        if (sql.startsWith("SELECT amount FROM af_manual_balances WHERE id"))
          return result(s.funds.filter(f => String(f.id) === String(v[0])));
        if (sql.startsWith("INSERT INTO balance_history")) {
          s.histories.push(v);
          return result({ insertId: s.histories.length });
        }
        if (sql.startsWith("UPDATE miban_order_wallet_payments")) {
          const p = s.payments.find(p => p.id === v[2] && p.refunded === 0);
          if (!p) return result({ affectedRows: 0 });
          p.refunded = 1;
          p.refund_entry_id = v[0];
          p.refunded_at = "2026-11-28T00:00:00Z";
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_commissions")) {
          s.commissions.forEach(c => {
            if (c.order_id === v[0] && c.status === "pending")
              c.status = "cancelled";
          });
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_orders SET status = 'cancelled'")) {
          const o = s.orders.find(o => o.id === v[0] && o.status === v[1]);
          if (!o) return result({ affectedRows: 0 });
          o.status = "cancelled";
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_orders SET status='shipped'")) {
          const o = s.orders.find(o => o.id === v[0] && o.status === "packing");
          if (!o) return result({ affectedRows: 0 });
          o.status = "shipped";
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("SELECT u.* FROM miban_benefit_usages"))
          return result([]);
        if (sql === "TEST restore benefits") {
          s.benefitsRestored++;
          return result({ affectedRows: 1 });
        }
        if (sql === "SELECT product_key,sku_id FROM miban_limited_stock_movements WHERE event_type='cancel_restock' AND order_id=? ORDER BY product_key,sku_id FOR UPDATE")
          return result(s.movements.filter(m => m.event_type === "cancel_restock" && String(m.order_id) === String(v[0])).sort((a, b) => `${a.product_key}:${a.sku_id}`.localeCompare(`${b.product_key}:${b.sku_id}`)).map(m => ({ product_key: m.product_key, sku_id: m.sku_id })));
        if (sql === "SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s LEFT JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=? FOR SHARE" || sql === "SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=? FOR SHARE")
          return result(s.orders.some(o => String(o.id) === String(v[0])) ? [{ scopeSupplierId: this.supplierId == null ? null : String(this.supplierId), sellerSupplierId: this.supplierId == null ? null : String(this.supplierId) }] : []);
        if (sql === "SELECT CAST(id AS CHAR) AS id,delta_qty,stock_before,stock_after FROM miban_limited_stock_movements WHERE order_id=? AND product_key=? AND sku_id=? AND event_type=? FOR UPDATE")
          return result(s.movements.filter(m => String(m.order_id) === String(v[0]) && m.product_key === v[1] && m.sku_id === v[2] && m.event_type === v[3]).map(m => ({ ...m, id: String(m.id) })));
        if (sql === "SELECT CAST(id AS CHAR) AS id FROM miban_inventory_audits WHERE supplier_id=? AND request_id=? AND product_key=? AND sku_id=? AND event_type=? FOR UPDATE")
          return result(s.inventoryAudits.filter(a => a.supplier_id === v[0] && a.request_id === v[1] && a.product_key === v[2] && a.sku_id === v[3] && a.event_type === v[4]).map(a => ({ id: String(a.id) })));
        if (sql === "INSERT INTO miban_inventory_audits (supplier_id,product_key,sku_id,event_type,operator_id,request_id,before_json,after_json,note,observed_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?)") {
          const id = s.inventoryAudits.length + 1;
          s.inventoryAudits.push({ id, supplier_id: v[0], product_key: v[1], sku_id: v[2], event_type: v[3], operator_id: v[4], request_id: v[5], before_json: v[6], after_json: v[7], note: v[8], observed_at_ms: v[9] });
          return result({ insertId: id, affectedRows: 1 });
        }
        if (sql.startsWith("SELECT product_key, sku_id, delta_qty"))
          return result(
            s.movements.filter(
              m => m.event_type === "order_deduct" && m.order_id === v[0]
            )
          );
        if (sql.startsWith("SELECT stock_qty FROM miban_limited_sku_state"))
          return result([s.sku]);
        if (sql.startsWith("SELECT id FROM miban_limited_stock_movements"))
          return result(
            s.movements.filter(
              m =>
                m.event_type === "cancel_restock" &&
                m.order_id === v[0] &&
                m.product_key === v[1] &&
                m.sku_id === v[2]
            )
          );
        if (sql.startsWith("UPDATE miban_limited_sku_state")) {
          if (s.sku.stock_qty !== v[3]) return result({ affectedRows: 0 });
          s.sku.stock_qty = v[0];
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_limited_stock_movements")) {
          s.movements.push({
            id: s.movements.length + 1,
            product_key: v[0],
            sku_id: v[1],
            event_type: "cancel_restock",
            delta_qty: v[2],
            stock_before: v[3],
            stock_after: v[4],
            order_id: v[5],
          });
          return result({ insertId: s.movements.length });
        }
        throw new Error(`Unhandled fake SQL: ${sql}`);
      },
    };
    return db;
  };
}
let fake: FakeDatabase;
// Phase1 SQL fixtures do not implement phase2 tables. Actual business/hook
// composition and rollback are independently exercised by the phase2 bridge.
const phase2Fixture = {
  ensurePhase2Infrastructure: vi.fn(async () => {}),
  syncPhase2: vi.fn(async () => {}),
  recordRefundFailure: vi.fn(async () => ({ recorded: false })),
};
const service = (extra: any = {}) =>
  createMibanAftersaleService({
    ...phase2Fixture,
    connection: fake.factory,
    ensureInfrastructure: async () => {
      fake.logs.push("ENSURE");
    },
    ...extra,
  });
beforeEach(() => {
  fake = new FakeDatabase();
  bridge.factory = fake.factory;
});

describe("phase1 D strict aftersale contract", () => {
  it.each(["exchange", "partial", "completed"])(
    "rejects unsupported submit type %s",
    type => {
      expect(() =>
        mibanAftersaleSubmitSchema.parse({ ...submit(), type })
      ).toThrow();
    }
  );
  it.each([
    { refundAmount: 10 },
    { userId: 9 },
    { orderId: -1 },
    { reason: " " },
    { requestId: "not-uuid" },
  ])("strict submit rejects %j", extra => {
    expect(() =>
      mibanAftersaleSubmitSchema.parse({ ...submit(), ...extra })
    ).toThrow();
  });
  it.each([
    { refundAmount: 10 },
    { status: "completed" },
    { expectedVersion: 0 },
    { requestId: "bad" },
    { action: "reply", reply: " " },
  ])("strict process rejects %j", extra => {
    expect(() =>
      mibanAftersaleProcessSchema.parse(process(2, extra))
    ).toThrow();
  });
  it("rejects spoofed orderNo and another buyer before building case", async () => {
    await expect(
      service().submit(buyer, { ...submit(), orderNo: "OTHER" })
    ).rejects.toThrow("权限");
    await expect(service().submit(merchant, submit())).rejects.toThrow("权限");
    expect(fake.state.cases).toHaveLength(0);
  });
  it.each(["shipped", "delivered", "cancelled", "corrupt"])(
    "rejects refund in current %s order state",
    async status => {
      fake.state.orders[0].status = status;
      await expect(service().submit(buyer, submit())).rejects.toThrow("未发货");
      expect(fake.state.cases).toHaveLength(0);
    }
  );
  it("deduplicates same active refund even with new UUID, audits both calls", async () => {
    const one = await service().submit(buyer, submit());
    const two = await service().submit(buyer, submit(2));
    expect(one.id).toBe(two.id);
    expect(fake.state.cases).toHaveLength(1);
    expect(fake.state.events).toHaveLength(2);
  });
  it("same UUID replay reauthorizes current buyer ownership", async () => {
    await service().submit(buyer, submit());
    fake.state.orders[0].userId = 2;
    await expect(service().submit(buyer, submit())).rejects.toThrow("权限");
  });
  it("rejects UUID reuse with changed input and prevents cross-type active case", async () => {
    await service().submit(buyer, submit());
    await expect(
      service().submit(buyer, { ...submit(), reason: "changed" })
    ).rejects.toThrow("UUID");
    await expect(
      service().submit(buyer, { ...submit(3), type: "complaint" })
    ).rejects.toThrow("活跃售后");
  });
  it("real default helpers refund native quantities, benefits hook and durable restock in ONE commit", async () => {
    await service().submit(buyer, submit());
    fake.logs = [];
    const result = await service().process(merchant, process());
    expect(result.refundStatus).toBe("refunded");
    expect(result.status).toBe("refunded");
    expect(result.refundAmount).toBe(19.25);
    expect(result.walletPayments.map(p => [p.assetCode, p.amount])).toEqual([
      ["CNY", "3.25"],
      ["USDT", "2"],
    ]);
    expect(fake.state.funds.map(f => f.amount)).toEqual(["3.25", "2"]);
    expect(fake.state.sku.stock_qty).toBe(6);
    expect(fake.state.orders[0].status).toBe("cancelled");
    expect(fake.state.cases[0].active_order_id).toBe(null);
    expect(fake.state.commissions[0].status).toBe("cancelled");
    expect(fake.state.payments.every(p => p.refunded === 1)).toBe(true);
    expect(fake.logs.filter(l => l === "COMMIT")).toHaveLength(1);
    const idx = (text: string) => fake.logs.findIndex(l => l.includes(text));
    expect(idx("ENSURE")).toBeLessThan(idx("BEGIN"));
    expect(idx("COALESCE(balance")).toBeLessThan(
      idx("SELECT id,active FROM miban_suppliers")
    );
    expect(idx("SELECT active FROM miban_supplier_members")).toBeLessThan(
      idx("SELECT * FROM miban_orders")
    );
    expect(idx("SELECT u.* FROM miban_benefit_usages")).toBeLessThan(
      idx("SELECT product_key, sku_id, delta_qty")
    );
    expect(idx("INSERT INTO miban_aftersale_events")).toBeLessThan(
      idx("COMMIT")
    );
  });
  it.each([
    "INSERT INTO af_manual_balances",
    "SELECT u.* FROM miban_benefit_usages",
    "INSERT INTO miban_limited_stock_movements",
    "UPDATE miban_aftersale_cases SET",
    "INSERT INTO miban_aftersale_events",
    "commit",
  ])("rolls back all money/order/stock/case on %s failure", async fail => {
    await service().submit(buyer, submit());
    const before = clone(fake.state);
    fake.fail = fail;
    await expect(service().process(merchant, process())).rejects.toThrow();
    expect(fake.state).toEqual(before);
    expect(fake.logs).toContain("ROLLBACK");
  });
  it("requires actual helper refund success, never treats alreadyCancelled/no payments as refunded", async () => {
    await service().submit(buyer, submit());
    for (const alreadyCancelled of [true, false]) {
      await expect(
        service({
          cancelOrder: async () => ({
            order: fake.state.orders[0],
            alreadyCancelled,
            walletPayments: [],
          }),
        }).process(merchant, process())
      ).rejects.toThrow("真实原币");
      expect(fake.state.cases[0].refund_status).toBe("pending");
    }
  });
  it("refund action refuses complaint without invoking wallet refund helper", async () => {
    await service().submit(buyer, { ...submit(), type: "complaint" });
    await expect(service().process(merchant, process())).rejects.toThrow(
      "整单退款"
    );
    expect(fake.state.funds).toHaveLength(0);
  });
  it.each(["supplier", "member", "scope", "role"])(
    "reauthorizes current %s even on idempotent process replay",
    async kind => {
      await service().submit(buyer, submit());
      await service().process(merchant, process());
      if (kind === "supplier") fake.active = 0;
      if (kind === "member") fake.member = 0;
      if (kind === "scope") fake.supplierId = 7;
      if (kind === "role")
        fake.state.users.find(u => u.id === 2)!.role = "parent";
      const actor = kind === "role" ? { id: 2, role: "super_admin" } : merchant;
      await expect(
        service().process(
          actor,
          process(2, kind === "role" ? { supplierId: undefined } : {})
        )
      ).rejects.toThrow("权限");
    }
  );
  it("forged client super_admin role cannot intervene, platform current DB role can", async () => {
    await service().submit(buyer, submit());
    await expect(
      service().process(
        { id: 2, role: "super_admin" },
        process(2, { action: "intervene" })
      )
    ).rejects.toThrow("权限");
    const result = await service().process(
      { id: 9, role: "parent" },
      process(3, { action: "intervene", supplierId: undefined })
    );
    expect(result.status).toBe("escalated");
  });
  it("buyer escalation blocks merchant decision, permits platform approval", async () => {
    await service().submit(buyer, submit());
    await expect(
      service().escalate(merchant, {
        id: 1,
        expectedVersion: 1,
        requestId: uuid(2),
      })
    ).rejects.toThrow("权限");
    const escalated = await service().escalate(buyer, {
      id: 1,
      expectedVersion: 1,
      requestId: uuid(3),
    });
    expect(escalated.version).toBe(2);
    await expect(
      service().process(merchant, process(4, { expectedVersion: 2 }))
    ).rejects.toThrow("权限");
    expect(
      (
        await service().process(
          admin,
          process(5, { expectedVersion: 2, supplierId: undefined })
        )
      ).refundStatus
    ).toBe("refunded");
  });
  it("reply keeps dispute open and reject closes without a money write", async () => {
    await service().submit(buyer, submit());
    const reply = await service().process(
      merchant,
      process(2, { action: "reply", reply: "正在核对" })
    );
    expect(reply.status).toBe("replied");
    expect(await hasOpenMibanAftersale(await fake.factory(), 10)).toBe(true);
    const rejected = await service().process(
      merchant,
      process(3, { action: "reject", expectedVersion: 2, reply: "核对后拒绝" })
    );
    expect(rejected.refundStatus).toBe("rejected");
    expect(await hasOpenMibanAftersale(await fake.factory(), 10)).toBe(false);
    expect(fake.state.funds).toHaveLength(0);
  });
  it("stale version and terminal new UUID cannot refund again; same UUID replay is safe", async () => {
    await service().submit(buyer, submit());
    await expect(
      service().process(merchant, process(2, { expectedVersion: 2 }))
    ).rejects.toThrow("版本");
    const result = await service().process(merchant, process());
    const replay = await service().process(merchant, process());
    expect(replay).toEqual(result);
    await expect(
      service().process(merchant, process(3, { expectedVersion: 2 }))
    ).rejects.toThrow("版本");
    expect(fake.state.funds).toHaveLength(2);
  });
  it("simultaneous same UUID approval debits/refunds/restocks only once", async () => {
    await service().submit(buyer, submit());
    const result = await Promise.all([
      service().process(merchant, process()),
      service().process(merchant, process()),
    ]);
    expect(result[0]).toEqual(result[1]);
    expect(fake.state.funds).toHaveLength(2);
    expect(
      fake.state.movements.filter(m => m.event_type === "cancel_restock")
    ).toHaveLength(1);
  });
  it("two concurrent approval UUIDs have one success and one version conflict", async () => {
    await service().submit(buyer, submit());
    const result = await Promise.allSettled([
      service().process(merchant, process(2)),
      service().process(admin, process(3, { supplierId: undefined })),
    ]);
    expect(result.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(result.filter(r => r.status === "rejected")).toHaveLength(1);
    expect(fake.state.funds).toHaveLength(2);
  });
  it("concurrent submissions create one active case", async () => {
    await Promise.all([
      service().submit(buyer, submit(1)),
      service().submit(buyer, submit(2)),
    ]);
    expect(fake.state.cases).toHaveLength(1);
  });
  it.each(["application", "shipping"])(
    "order lock serializes shipment versus %s first",
    async first => {
      const ship = () =>
        withGlobalWalletTransaction(1, async db => {
          const [orders] = await db.execute(
            "SELECT * FROM miban_orders WHERE id = ? LIMIT 1 FOR UPDATE",
            [10]
          );
          if (orders[0].status !== "packing") throw new Error("not packing");
          await assertMibanOrderNoOpenAftersale(db, 10);
          await db.execute(
            "UPDATE miban_orders SET status='shipped' WHERE id=? AND status='packing'",
            [10]
          );
        });
      const result =
        first === "application"
          ? await Promise.allSettled([
              service().submit(buyer, submit()),
              ship(),
            ])
          : await Promise.allSettled([
              ship(),
              service().submit(buyer, submit()),
            ]);
      expect(result.filter(r => r.status === "fulfilled")).toHaveLength(1);
      expect(
        fake.state.orders[0].status === "shipped" && fake.state.cases.length > 0
      ).toBe(false);
    }
  );
  it("read queries perform no DDL and reject unauthorized platform or supplier visibility", async () => {
    await service().submit(buyer, submit());
    fake.logs = [];
    expect(await service().myRequests(buyer)).toHaveLength(1);
    expect(await service().myRequests(merchant)).toHaveLength(0);
    await expect(
      service().allRequests({ id: 2, role: "super_admin" })
    ).rejects.toThrow("权限");
    expect(await service().allRequests(admin)).toHaveLength(1);
    expect(
      await service().supplierRequests(merchant, { supplierId: 3 })
    ).toHaveLength(1);
    fake.member = 0;
    await expect(
      service().supplierRequests(merchant, { supplierId: 3 })
    ).rejects.toThrow("权限");
    expect(fake.logs.some(l => l.startsWith("CREATE") || l === "ENSURE")).toBe(
      false
    );
  });
  it("legacy completed stays read-only needs_review, no invented refundAmount", async () => {
    fake.missingLegacy = false;
    fake.state.legacy.push({
      id: 1,
      order_id: 10,
      order_no: "MB10",
      user_id: 1,
      type: "exchange",
      reason: "legacy",
      status: "completed",
      admin_reply: "旧回复",
      created_at: "2020-01-01",
      refund_amount: 9999,
    });
    const [row] = await service().myRequests(buyer);
    expect(row.source).toBe("legacy");
    expect(row.readOnly).toBe(true);
    expect(row.refundStatus).toBe("needs_review");
    expect(row.refundAmount).toBe(null);
    await expect(service().submit(buyer, submit())).rejects.toThrow("历史争议");
  });
  it("missing new table fails closed while genuinely absent legacy table is compatible", async () => {
    fake.missingNew = true;
    const db = await fake.factory();
    await expect(hasOpenMibanAftersale(db, 10)).rejects.toThrow("尚未就绪");
    await expect(service().myRequests(buyer)).rejects.toThrow("absent");
    expect(fake.logs.some(l => l.startsWith("CREATE"))).toBe(false);
    fake.missingNew = false;
    expect(await hasOpenMibanAftersale(db, 10)).toBe(false);
  });
  it.each(["pending", "approved", "completed", "unknown"])(
    "legacy %s blocks shipment/auto receipt",
    async status => {
      fake.missingLegacy = false;
      fake.state.legacy.push({ id: 1, order_id: 10, status });
      expect(await hasOpenMibanAftersale(await fake.factory(), 10)).toBe(true);
    }
  );
  it("dispute outage propagates and hasOpen takes no merchant or wallet locks", async () => {
    fake.fail = "miban_aftersale_requests";
    await expect(
      hasOpenMibanAftersale(await fake.factory(), 10)
    ).rejects.toThrow("injected");
    expect(
      fake.logs.some(
        l => l.includes("miban_suppliers") || l.includes("FROM users")
      )
    ).toBe(false);
  });
  it("missing immutable scope refuses mutation and rolls back case creation", async () => {
    fake.missingScope = true;
    await expect(service().submit(buyer, submit())).rejects.toThrow("absent");
    expect(fake.state.cases).toHaveLength(0);
  });
  it("initializer uses only new CREATE TABLE on a separate pre-transaction connection", async () => {
    await ensureMibanAftersaleInfrastructure(fake.factory);
    expect(fake.logs.filter(l => l.startsWith("CREATE"))).toHaveLength(2);
    expect(fake.logs).not.toContain("BEGIN");
  });
  it("actual router uses the same injectable service contract", async () => {
    const router = createMibanAftersaleRouter({
      ...phase2Fixture,
      connection: fake.factory,
      ensureInfrastructure: async () => {},
    });
    const caller = router.createCaller({
      user: buyer,
      req: {},
      res: {},
    } as any);
    expect((await caller.submit(submit())).source).toBe("case");
    expect(await caller.myRequests()).toHaveLength(1);
  });
  it("migration never mutates legacy or financial tables", () => {
    const migration = readFileSync(
      new URL(
        "../drizzle/migrations/20261128_miban_aftersale_cases.sql",
        import.meta.url
      ),
      "utf8"
    );
    expect(migration.match(/CREATE TABLE/g) ?? []).toHaveLength(2);
    expect(migration).not.toMatch(/ALTER|INSERT|UPDATE|DROP/);
  });
  it.each(["pending", "confirmed", "packing"])(
    "allows strict refund in current %s state",
    async status => {
      fake.state.orders[0].status = status;
      await service().submit(buyer, submit());
      expect((await service().process(merchant, process())).refundStatus).toBe(
        "refunded"
      );
    }
  );
  it("only injected connection cannot fall back to production wallet connector", async () => {
    bridge.factory = () => {
      throw new Error("unexpected default connector");
    };
    await service().submit(buyer, submit());
    expect((await service().process(merchant, process())).refundStatus).toBe(
      "refunded"
    );
  });
  it("production-default service uses actual wallet wrapper and all real helpers on fake connections", async () => {
    const defaultService = createMibanAftersaleService({
      ...phase2Fixture,
      ensureInfrastructure: async () => {},
    });
    await defaultService.submit(buyer, submit());
    expect(
      (await defaultService.process(merchant, process())).refundStatus
    ).toBe("refunded");
    expect(fake.state.funds).toHaveLength(2);
  });
  it("restore injection borrows same physical executor, its write rolls back with inventory failure", async () => {
    await service().submit(buyer, submit());
    fake.fail = "INSERT INTO miban_limited_stock_movements";
    const restore = vi.fn(async (db: any) => {
      await db.execute("TEST restore benefits");
    });
    await expect(
      service({ restoreBenefits: restore }).process(merchant, process())
    ).rejects.toThrow();
    expect(restore).toHaveBeenCalledTimes(1);
    expect(fake.state.benefitsRestored).toBe(0);
    expect(fake.state.funds).toHaveLength(0);
  });
  it("historical native refund without original conversion price returns null amount, exact actual coins", async () => {
    fake.state.payments = [];
    fake.state.orders[0].walletDeductCny = "1.2";
    fake.state.orders[0].walletDeductUsdt = "0.00000001";
    await service().submit(buyer, submit());
    const result = await service().process(
      admin,
      process(2, { supplierId: undefined })
    );
    expect(result.refundStatus).toBe("refunded");
    expect(result.refundAmount).toBe(null);
    expect(result.walletPayments.map(p => p.amount)).toEqual([
      "1.2",
      "0.00000001",
    ]);
  });
  it.each(["missing", "negative", "invalid-json"])(
    "unproven refunded %s snapshot stays fail closed",
    async kind => {
      await service().submit(buyer, submit());
      fake.state.cases[0].status = "refunded";
      fake.state.cases[0].refund_status = "refunded";
      fake.state.cases[0].wallet_payments_json =
        kind === "missing"
          ? null
          : kind === "negative"
            ? [
                {
                  assetCode: "CNY",
                  amount: "-1",
                  priceCny: "1",
                  priceUsdt: "1",
                  cnyValue: "-1",
                },
              ]
            : "{not json";
      const check = hasOpenMibanAftersale(await fake.factory(), 10);
      if (kind === "missing") {
        expect(await check).toBe(true);
        expect((await service().myRequests(buyer))[0].refundStatus).toBe(
          "needs_review"
        );
      } else await expect(check).rejects.toThrow();
    }
  );
  it("legacy negative ID cannot collide with actionable new case", async () => {
    await service().submit(buyer, submit());
    fake.missingLegacy = false;
    fake.state.legacy.push({
      id: 1,
      order_id: 10,
      order_no: "MB10",
      user_id: 1,
      type: "refund",
      reason: "old",
      status: "completed",
      created_at: "2020",
    });
    const result = await service().myRequests(buyer);
    expect(result.map(r => r.id)).toEqual([1, -1]);
    await expect(
      service().process(admin, process(2, { id: -1 }))
    ).rejects.toThrow();
    expect(fake.state.funds).toHaveLength(0);
  });
  it("settled commissions reject refunds and roll back all writes", async () => {
    await service().submit(buyer, submit());
    fake.state.commissions[0].status = "settled";
    await expect(
      service().process(admin, process(2, { supplierId: undefined }))
    ).rejects.toThrow("奖金已结算");
    expect(fake.state.funds).toHaveLength(0);
  });
  it("corrupt active refund status is not manually closable", async () => {
    await service().submit(buyer, submit());
    fake.state.cases[0].refund_status = "refunded";
    await expect(
      service().process(
        admin,
        process(2, { action: "reject", supplierId: undefined })
      )
    ).rejects.toThrow("退款状态异常");
  });
  it("escalation revokes merchant old reply replay before returning response", async () => {
    await service().submit(buyer, submit());
    const reply = process(2, { action: "reply", reply: "旧商家回复" });
    await service().process(merchant, reply);
    await service().escalate(buyer, {
      id: 1,
      expectedVersion: 2,
      requestId: uuid(3),
    });
    await expect(service().process(merchant, reply)).rejects.toThrow("权限");
  });
  it.each([1, 2, -1])(
    "already refunded or invalid native payment flag %s is never a new refund success",
    async refunded => {
      await service().submit(buyer, submit());
      fake.state.payments[0].refunded = refunded;
      await expect(
        service().process(admin, process(2, { supplierId: undefined }))
      ).rejects.toThrow("原币支付快照");
      expect(fake.state.funds).toHaveLength(0);
    }
  );
  it("after application, shipped order cannot be refunded by platform", async () => {
    await service().submit(buyer, submit());
    fake.state.orders[0].status = "shipped";
    await expect(
      service().process(admin, process(2, { supplierId: undefined }))
    ).rejects.toThrow("未发货");
    expect(fake.state.funds).toHaveLength(0);
  });
});
