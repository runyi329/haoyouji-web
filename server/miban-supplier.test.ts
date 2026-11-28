import { describe, it, expect, vi, beforeEach } from "vitest";
import type { TrpcContext } from "./_core/context";
import { readFileSync } from "node:fs";
import { transpileModule, ModuleKind, ScriptTarget } from "typescript";
import { TRPCError } from "@trpc/server";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { snapshotMibanOrderSeller } from "./miban-merchant";
import { assertMibanNewTradeSellerInTransaction } from "./miban-merchant";
import { assertMibanD01NewOrderScope } from "./miban-architecture-d01-new-trade";
import { freezeD30OrderIngredientsInTransaction } from "./miban-architecture-d30";
import { MIBAN_D11_CAPABILITIES_DDL } from "../drizzle/miban-architecture-d11-schema";
import { emptyD11Capabilities, type D11Capabilities } from "../shared/miban-architecture-d11-capabilities";
import { toProductBasicsSku } from "../shared/miban-product-basics";
import {
  supplierCatalog,
  resolveSupplierOrderScope,
  parseSupplierOrderItems,
  toSupplierOrderDTO,
  supplierDateBounds,
  filterSupplierOrders,
  supplierStats,
  supplierOrdersCsv,
  supplierCsvCell,
  type SupplierOrderSource,
} from "../shared/miban-supplier";
import {
  createMibanSupplierRouter,
  snapshotMibanSupplierOrderScope,
  withSupplierTransaction,
  type SupplierTransactionConnection,
} from "./miban-supplier";
vi.mock("./db", () => ({
  getDbConnection: vi.fn(() => {
    throw new Error("REAL DB FORBIDDEN");
  }),
  getDbTransactionConnection: vi.fn(() => {
    throw new Error("REAL DB FORBIDDEN");
  }),
  getActiveZidingLoginBlock: vi.fn(async () => null),
  setCurrentIsGuest: vi.fn(),
}));
// Router has no phase2 dependency parameter: retain actual fulfillment logic and
// inject only its new table boundary. The independent business bridge proves it.
vi.mock("./miban-fulfillment", async importOriginal => {
  const actual = await importOriginal<typeof import("./miban-fulfillment")>();
  return { ...actual, createFulfillmentService: (...args: Parameters<typeof actual.createFulfillmentService>) =>
    actual.createFulfillmentService(args[0], args[1], { prepare: vi.fn(async () => {}), sync: vi.fn(async () => {}) }) };
});

const catalog = supplierCatalog();
const first = catalog.products[0];
const other = catalog.products.find(
  product => product.seriesKey !== first.seriesKey
)!;
const line = (product = first) => ({
  kind: "limited_product",
  productKey: product.productKey,
  skuId: product.skus[0].id,
  quantity: 2,
  name: product.name,
  skuName: product.skus[0].name,
  unitLabel: product.skus[0].unitLabel,
  quantityPerOrder: 3,
  lineTotalCny: "10.10",
});
export function order(id = 100, overrides: Partial<Order> = {}): Order {
  return {
    id,
    orderNo: `AA${id}`,
    userId: 50,
    createdAt: "2026-11-23 10:00:00",
    status: "pending",
    totalPrice: "10.10",
    ingredients: JSON.stringify([line()]),
    receiverName: "收货人",
    receiverPhone: "13800000000",
    receiverAddress: "地址",
    trackingCompany: null,
    trackingNo: null,
    shippedAt: null,
    autoConfirmAt: null,
    ...overrides,
  };
}
type Order = SupplierOrderSource & { autoConfirmAt: string | null };
type State = {
  users: { id: number; role: string }[];
  sellers: { orderId: number; supplierId: number | null; sellerJson: string }[];
  itemAftersaleCases: any[];
  aftersaleCases: { id: number; order_id: number; status: string; refund_status?: string; wallet_payments_json?: string }[];
  legacyAftersales: { id: number; order_id: number; status: string }[];
  suppliers: { id: number; name: string; active: number }[];
  members: { id: string; supplierId: number; userId: number; active: number }[];
  capabilities: { supplierId: string; userId: string; member_id: string; version: string; responsibility: string; job_title: string; capabilities_json: string; updated_at_ms: number; operator_id: number }[];
  capabilityAudits: unknown[][];
  exitPlans: { supplierId: string; version: number; plan_json: string; stopped_at_ms: number; updated_at_ms: number }[];
  logisticsWork: { work_key: string; order_id: string; shipment_version: string; observation: string; status: string; attempts: number; next_attempt_at: number; last_code: string | null; callback_received_at: number | null; created_at: number; updated_at: number }[];
  operationTasks: { task_key: string; order_id: string; category: string; status: string; version: number; updated_at: number }[];
  series: { seriesKey: string; supplierId: number | null }[];
  scopes: {
    orderId: number;
    seriesKey: string;
    supplierId: number | null;
    source?: string;
  }[];
  orders: Order[];
  audits: unknown[][];
  permissions: { supplierId: number; can_edit_basics: number; can_manage_listing: number; scope_mode: string; product_keys_json: string; operator_id: number }[];
  basics: { product_key: string; version: number; override_json: string }[];
};
export function mockDatabase() {
  let state: State = {
    users: [{ id: 10, role: "parent" }, { id: 20, role: "parent" }, { id: 99, role: "super_admin" }],
    itemAftersaleCases: [], aftersaleCases: [], legacyAftersales: [], sellers: [],
    suppliers: [
      { id: 1, name: "供货商一", active: 1 },
      { id: 2, name: "供货商二", active: 1 },
    ],
    members: [
      { id: "1", supplierId: 1, userId: 10, active: 1 },
      { id: "2", supplierId: 2, userId: 20, active: 1 },
    ],
    // Existing identities are fulfillment staff, not owners or all-capability users.
    // The real D11 guard still checks the current role, active supplier/member and member_id.
    capabilities: [ ["1", "10", "1"], ["2", "20", "2"] ].map(([supplierId, userId, member_id]) => ({
      supplierId, userId, member_id, version: "1", responsibility: "employee", job_title: "隔离夹具履约员工",
      capabilities_json: JSON.stringify({ ...emptyD11Capabilities(), fulfillment: true } satisfies D11Capabilities),
      operator_id: 99, updated_at_ms: Date.now() - 1000,
    })),
    capabilityAudits: [], exitPlans: [],
    logisticsWork: [], operationTasks: [],
    series: catalog.series.map(series => ({
      seriesKey: series.key,
      supplierId:
        series.key === first.seriesKey
          ? 1
          : series.key === other.seriesKey
            ? 2
            : null,
    })),
    scopes: [
      { orderId: 100, seriesKey: first.seriesKey, supplierId: 1 },
      { orderId: 200, seriesKey: other.seriesKey, supplierId: 2 },
    ],
    orders: [
      order(),
      order(200, { ingredients: JSON.stringify([line(other)]) }),
    ],
    audits: [],
    permissions: [],
    basics: [],
  };
  let snapshot: State | undefined;
  const sqlLog: { sql: string; values: unknown[] }[] = [];
  let permissionsTableMissing = true;
  let failAudit = false, failSeller = false;
  const preparedD11Ddl = new Set<string>();
  const knownD11Ddl = MIBAN_D11_CAPABILITIES_DDL.map(ddl => ddl.replace(/\s+/g, " ").trim());
  const db: SupplierTransactionConnection = {
    beginTransaction: vi.fn(async () => {
      snapshot = structuredClone(state);
    }),
    commit: vi.fn(async () => {
      snapshot = undefined;
    }),
    rollback: vi.fn(async () => {
      if (snapshot) state = snapshot;
      snapshot = undefined;
    }),
    release: vi.fn(),
    execute: vi.fn(async (raw, values = []) => {
      const sql = raw.replace(/\s+/g, " ").trim();
      sqlLog.push({ sql, values });
      const result = (rows: unknown) => [rows, []];
      if (knownD11Ddl.includes(sql)) { preparedD11Ddl.add(sql); return result({ affectedRows: 0 }); }
      if (sql === "SELECT CAST(id AS CHAR) AS id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE")
        return result(state.suppliers.filter(row => String(row.id) === String(values[0])).map(row => ({ ...row, id: String(row.id) })));
      if (sql === "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE")
        return result(state.exitPlans.filter(row => row.supplierId === String(values[0])));
      if (sql === "SELECT CAST(id AS CHAR) AS memberId,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE")
        return result(state.members.filter(row => String(row.supplierId) === String(values[0]) && String(row.userId) === String(values[1])).map(row => ({ memberId: row.id, active: row.active })));
      if (sql === "SELECT CAST(id AS CHAR) AS memberId,CAST(user_id AS CHAR) AS userId,active FROM miban_supplier_members WHERE supplier_id=? ORDER BY user_id FOR UPDATE")
        return result(state.members.filter(row => String(row.supplierId) === String(values[0])).sort((a, b) => a.userId - b.userId).map(row => ({ memberId: row.id, userId: String(row.userId), active: row.active })));
      if (sql === "SELECT CAST(version AS CHAR) AS version,member_id,responsibility,job_title,capabilities_json,updated_at_ms FROM miban_d11_member_capabilities WHERE supplier_id=? AND user_id=? FOR UPDATE")
        return result(state.capabilities.filter(row => row.supplierId === String(values[0]) && row.userId === String(values[1])));
      if (sql === "UPDATE miban_d11_member_capabilities SET version=?,responsibility='employee',job_title=?,capabilities_json=?,operator_id=?,updated_at_ms=? WHERE supplier_id=? AND user_id=?") {
        const row = state.capabilities.find(row => row.supplierId === String(values[5]) && row.userId === String(values[6]));
        if (!row) return result({ affectedRows: 0 });
        Object.assign(row, { version: String(values[0]), responsibility: "employee", job_title: String(values[1]), capabilities_json: String(values[2]), operator_id: Number(values[3]), updated_at_ms: Number(values[4]) });
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("INSERT INTO miban_d11_capability_audits ")) { state.capabilityAudits.push(values); return result({ affectedRows: 1 }); }
      if (sql === "SELECT CAST(id AS CHAR) AS id,orderNo,status,trackingCompany,trackingNo,receiverPhone FROM miban_orders WHERE id=? FOR UPDATE")
        return result(state.orders.filter(row => String(row.id) === String(values[0])).map(row => ({ id: String(row.id), orderNo: row.orderNo, status: row.status, trackingCompany: row.trackingCompany, trackingNo: row.trackingNo, receiverPhone: row.receiverPhone })));
      if (sql === "SELECT CAST(supplier_id AS CHAR) AS supplier_id,series_key FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE")
        return result(state.scopes.filter(row => String(row.orderId) === String(values[0])).map(row => ({ supplier_id: row.supplierId === null ? null : String(row.supplierId), series_key: row.seriesKey })));
      if (sql === "SELECT CAST(supplier_id AS CHAR) AS supplier_id FROM miban_order_sellers WHERE order_id=? FOR UPDATE")
        return result(state.sellers.filter(row => String(row.orderId) === String(values[0])).map(row => ({ supplier_id: row.supplierId === null ? null : String(row.supplierId) })));
      if (sql === "SELECT CAST(id AS CHAR) AS id FROM miban_supplier_audit WHERE order_id=? AND action IN ('ship','correct_tracking') ORDER BY id DESC LIMIT 1 FOR UPDATE")
        return result(state.audits.map((row, index) => ({ row, id: String(index + 1) })).filter(({ row }) => String(row[2]) === String(values[0]) && ["ship", "correct_tracking"].includes(String(row[3]))).slice(-1).map(({ id }) => ({ id })));
      if (sql === "UPDATE miban_d28_logistics_work SET status='superseded',updated_at=? WHERE order_id=? AND shipment_version<>? AND status<>'superseded'") {
        const found = state.logisticsWork.filter(row => row.order_id === String(values[1]) && row.shipment_version !== values[2] && row.status !== "superseded");
        found.forEach(row => { row.status = "superseded"; row.updated_at = Number(values[0]); });
        return result({ affectedRows: found.length });
      }
      if (sql === "UPDATE miban_operation_tasks SET status='resolved',version=version+1,updated_at=? WHERE order_id=? AND category='logistics_exception' AND task_key LIKE 'd28:%' AND task_key<>? AND status<>'resolved'") {
        const found = state.operationTasks.filter(row => row.order_id === String(values[1]) && row.category === "logistics_exception" && row.task_key.startsWith("d28:") && row.task_key !== values[2] && row.status !== "resolved");
        found.forEach(row => { row.status = "resolved"; row.version++; row.updated_at = Number(values[0]); });
        return result({ affectedRows: found.length });
      }
      if (sql === "INSERT IGNORE INTO miban_d28_logistics_work (work_key,order_id,shipment_version,observation,status,attempts,next_attempt_at,last_code,callback_received_at,created_at,updated_at) VALUES (?,?,?,'unknown','awaiting_enable',0,?,NULL,NULL,?,?)") {
        if (state.logisticsWork.some(row => row.work_key === values[0])) return result({ affectedRows: 0 });
        state.logisticsWork.push({ work_key: String(values[0]), order_id: String(values[1]), shipment_version: String(values[2]), observation: "unknown", status: "awaiting_enable", attempts: 0, next_attempt_at: Number(values[3]), last_code: null, callback_received_at: null, created_at: Number(values[4]), updated_at: Number(values[5]) });
        return result({ affectedRows: 1 });
      }
      if (/^SELECT (id,role|role) FROM users WHERE id=/.test(sql)) return result(state.users.filter(user => user.id === values[0]));
      if (sql === "SELECT id,status,refund_status,user_id,order_id,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE") return result(state.aftersaleCases.filter(row => row.order_id === values[0]));
      if (sql === "SELECT id,type,status,refund_status,user_id,order_id,supplier_id,version,active_order_id,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE") return result(state.aftersaleCases.filter(row => row.order_id === values[0]));
      if (sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE") return result(state.itemAftersaleCases.filter(row => String(row.order_id) === String(values[0])));
        if (sql === "SELECT id,status FROM miban_aftersale_requests WHERE order_id=? ORDER BY id FOR UPDATE") return result(state.legacyAftersales.filter(row => row.order_id === values[0]));
      if (sql.startsWith("SELECT supplier_id AS supplierId,series_key AS seriesKey FROM miban_supplier_order_scope")) return result(state.scopes.filter(row => row.orderId === values[0]));
      if (sql.startsWith("SELECT id,active FROM miban_suppliers")) return result(state.suppliers.filter(row => String(row.id) === String(values[0])));
      if (sql === "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE")
        return result(state.series.map(row => ({ seriesKey: row.seriesKey, supplierId: row.supplierId === null ? null : String(row.supplierId) })));
      if (sql === "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE")
        return result(state.suppliers.map(row => ({ id: String(row.id), active: row.active })));
      if (sql === "SELECT supplier_id AS supplierId FROM miban_supplier_series WHERE series_key=? FOR UPDATE")
        return result(state.series.filter(row => row.seriesKey === values[0]).map(row => ({ supplierId: row.supplierId })));
      if (sql === "SELECT active FROM miban_suppliers WHERE id=? FOR UPDATE") return result(state.suppliers.filter(row => String(row.id) === String(values[0])));
      // No admission evidence was configured by the legacy test. Absence is not approval.
      if (sql === "SELECT supplier_id FROM miban_d06_invitations WHERE supplier_id=? FOR UPDATE") return result([]);
      if (sql.startsWith("SELECT version,profile_json AS profileJson")) return result([{ version: 1, profileJson: JSON.stringify({
        legalName: "隔离测试真实销售商", entityType: "company", unifiedCreditCode: "91350100M000100Y43", businessAddress: "隔离测试经营地址",
        qualifications: [], qualificationsNotApplicableReason: "隔离测试目录无需特别经营资质", reviewStatus: "approved", reviewNote: "测试核验",
        aftersalesContact: { name: "隔离售后", phone: "13800000000", email: "fixture@example.test", serviceHours: "09:00-18:00" },
      }), reviewedBy: 99, reviewedAt: Date.now() }]);
      if (sql.startsWith("INSERT INTO miban_order_sellers")) {
        if (failSeller) throw new Error("seller insert failure");
        if (state.sellers.some(row => row.orderId === values[0])) throw new Error("duplicate immutable seller");
        state.sellers.push({ orderId: Number(values[0]), supplierId: values[1] == null ? null : Number(values[1]), sellerJson: String(values[2]) }); return result({ affectedRows: 1 });
      }
      if (sql.startsWith("SELECT product_key,version,override_json FROM miban_product_basics")) return result(state.basics);
      if (sql.startsWith("SELECT can_edit_basics,can_manage_listing,scope_mode,product_keys_json")) {
        if (permissionsTableMissing) throw Object.assign(new Error("missing permission table"), { code: "ER_NO_SUCH_TABLE" });
        return result(state.permissions.filter(row => row.supplierId === values[0]));
      }
      if (sql.startsWith("INSERT INTO miban_supplier_product_permissions")) {
        if (permissionsTableMissing) throw Object.assign(new Error("missing permission table"), { code: "ER_NO_SUCH_TABLE" });
        const row = { supplierId: Number(values[0]), can_edit_basics: Number(values[2]), can_manage_listing: Number(values[3]), scope_mode: String(values[4]), product_keys_json: String(values[5]), operator_id: Number(values[6]) };
        const existing = state.permissions.find(row => row.supplierId === values[0]);
        if (existing) Object.assign(existing, row);
        else state.permissions.push(row);
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("SELECT GET_LOCK")) return result([{ acquired: 1 }]);
      if (sql.startsWith("SELECT RELEASE_LOCK"))
        return result([{ released: 1 }]);
      if (sql.startsWith("SELECT id FROM miban_supplier_audit")) {
        const audits = state.audits
          .map((a, i) => ({ a, id: i + 1 }))
          .filter(x => x.a[2] === values[0]);
        return result(audits.length ? [{ id: audits.at(-1)!.id }] : []);
      }
      if (
        sql.startsWith("SELECT id,trackingCompany,trackingNo FROM miban_orders")
      )
        return result(
          state.orders.filter(o => o.id !== values[0] && o.trackingNo != null)
        );
      if (sql.startsWith("SELECT o.id,o.orderNo,o.userId,o.status"))
        return result(
          state.orders.filter(o => o.orderNo === values[0]).map(o => ({ ...o }))
        );
      if (sql.startsWith("INSERT INTO miban_supplier_audit")) {
        if (failAudit) throw new Error("audit unavailable");
        state.audits.push(values);
        return result({ insertId: state.audits.length });
      }
      if (sql.startsWith("SELECT id,name,active FROM miban_suppliers WHERE"))
        return result(state.suppliers.filter(s => s.id === values[0]));
      if (sql === "SELECT id,name,active FROM miban_suppliers ORDER BY id")
        return result(state.suppliers);
      if (sql.startsWith("SELECT s.id,s.name,s.active"))
        return result(
          state.suppliers.filter(
            s =>
              s.active &&
              state.members.some(
                m => m.supplierId === s.id && m.userId === values[0] && m.active
              )
          )
        );
      if (sql.startsWith("SELECT active FROM miban_supplier_members"))
        return result(
          state.members.filter(
            m => String(m.supplierId) === String(values[0]) && String(m.userId) === String(values[1])
          )
        );
      if (sql.startsWith("SELECT m.user_id AS userId"))
        return result(
          state.members
            .filter(m => m.supplierId === values[0] && m.active)
            .map(m => ({
              userId: m.userId,
              name: `员工${m.userId}`,
              username: `user${m.userId}`,
            }))
        );
      if (sql.startsWith("SELECT user_id FROM miban_supplier_members"))
        return result(state.members.filter(m => m.supplierId === values[0]));
      if (
        sql.startsWith(
          "SELECT series_key AS seriesKey FROM miban_supplier_series"
        )
      )
        return result(
          state.series
            .filter(s => s.supplierId === values[0])
            .map(s => ({ seriesKey: s.seriesKey }))
        );
      if (
        sql.startsWith(
          "SELECT series_key AS seriesKey,supplier_id AS supplierId FROM miban_supplier_series"
        )
      )
        return result(
          sql.includes("WHERE")
            ? state.series.filter(s => s.seriesKey === values[0])
            : [...state.series].sort((a, b) =>
                a.seriesKey.localeCompare(b.seriesKey)
              )
        );
      if (
        sql.startsWith(
          "SELECT DISTINCT series_key AS seriesKey FROM miban_supplier_order_scope"
        )
      )
        return result(
          state.scopes
            .filter(s => s.supplierId === values[0])
            .map(s => ({ seriesKey: s.seriesKey }))
        );
      if (sql.startsWith("INSERT IGNORE INTO miban_supplier_series")) {
        if (!state.series.some(s => s.seriesKey === values[0]))
          state.series.push({ seriesKey: String(values[0]), supplierId: null });
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("SELECT o.id FROM miban_orders"))
        return result(
          state.orders
            .filter(
              o =>
                o.orderNo === values[0] &&
                state.scopes.some(
                  s => s.orderId === o.id && s.supplierId === values[1]
                )
            )
            .map(o => ({ id: o.id }))
        );
      if (sql.startsWith("SELECT o.id,o.orderNo")) {
        if (sql.includes("WHERE o.id=?"))
          return result(state.orders.filter(o => o.id === values[0]));
        if (sql.includes("WHERE s.supplier_id=?"))
          return result(
            state.orders.flatMap(o => {
              const scope = state.scopes.find(
                s => s.orderId === o.id && s.supplierId === values[0]
              );
              return scope
                ? [
                    {
                      ...o,
                      userName: "用户",
                      userUsername: "user",
                      seriesKey: scope.seriesKey,
                    },
                  ]
                : [];
            })
          );
        if (sql.includes("WHERE s.supplier_id IS NULL"))
          return result(
            state.orders
              .filter(
                o => !state.scopes.find(s => s.orderId === o.id)?.supplierId
              )
              .map(o => ({
                ...o,
                snapshotSeriesKey:
                  state.scopes.find(s => s.orderId === o.id)?.seriesKey ?? null,
              }))
          );
      }
      if (sql.startsWith("SELECT order_id AS orderId"))
        return result(state.scopes.filter(s => s.orderId === values[0]));
      if (sql.startsWith("INSERT INTO miban_supplier_order_scope")) {
        if (state.scopes.some(s => s.orderId === values[0]))
          throw new Error("duplicate immutable scope");
        state.scopes.push({
          orderId: Number(values[0]),
          seriesKey: String(values[1]),
          supplierId: values[2] == null ? null : Number(values[2]),
          source: sql.includes("admin_history") ? "admin_history" : "new_order",
        });
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("UPDATE miban_supplier_order_scope")) {
        const scope = state.scopes.find(
          s => s.orderId === values[1] && s.supplierId === null
        )!;
        scope.supplierId = Number(values[0]);
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("UPDATE miban_orders SET status='shipped'")) {
        const firstShipment = sql.includes("shippedAt=?");
        const o = state.orders.find(
          o => o.id === values[firstShipment ? 4 : 2]
        )!;
        o.status = "shipped";
        o.trackingCompany = String(values[0]);
        o.trackingNo = String(values[1]);
        if (firstShipment) {
          o.shippedAt = String(values[2]);
          o.autoConfirmAt = String(values[3]);
        }
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("SELECT id FROM users WHERE id IN"))
        return result(values.map(id => ({ id })));
      if (sql.startsWith("SELECT id,name,COALESCE(username,''"))
        return result([{ id: 10, name: "员工10", username: "user10" }]);
      if (sql.startsWith("INSERT INTO miban_suppliers")) {
        const id = Math.max(...state.suppliers.map(s => s.id)) + 1;
        state.suppliers.push({
          id,
          name: String(values[0]),
          active: Number(values[1]),
        });
        return result({ insertId: id });
      }
      if (sql.startsWith("UPDATE miban_suppliers SET")) {
        Object.assign(state.suppliers.find(s => s.id === values[2])!, {
          name: values[0],
          active: Number(values[1]),
        });
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("UPDATE miban_supplier_members SET active=0")) {
        state.members
          .filter(m => m.supplierId === values[0])
          .forEach(m => {
            m.active = 0;
          });
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("INSERT INTO miban_supplier_members")) {
        const existing = state.members.find(
          m => m.supplierId === values[0] && m.userId === values[1]
        );
        if (existing) existing.active = 1;
        else
          state.members.push({
            id: String(Math.max(0, ...state.members.map(row => Number(row.id))) + 1),
            supplierId: Number(values[0]),
            userId: Number(values[1]),
            active: 1,
          });
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("UPDATE miban_supplier_series SET supplier_id=NULL")) {
        state.series
          .filter(s => s.supplierId === values[0])
          .forEach(s => {
            s.supplierId = null;
          });
        return result({ affectedRows: 1 });
      }
      if (sql.startsWith("UPDATE miban_supplier_series SET supplier_id=?")) {
        state.series.find(s => s.seriesKey === values[1])!.supplierId = Number(
          values[0]
        );
        return result({ affectedRows: 1 });
      }
      throw new Error(`Unhandled MOCK SQL: ${sql}`);
    }),
  };
  return {
    db,
    get state() {
      return state;
    },
    preparedD11Ddl,
    enablePermissionsTable: () => { permissionsTableMissing = false; },
    sqlLog,
    setFailAudit: (value = true) => { failAudit = value; },
    setFailSeller: (value = true) => { failSeller = value; },
    factory: async () => db,
  };
}
export function ctx(id: number | null, role = "parent"): TrpcContext {
  return {
    user: id === null ? null : ({ id, role } as TrpcContext["user"]),
    realUser: id === null ? null : ({ id, role } as TrpcContext["user"]),
    isViewingAs: false,
    isGuest: false,
    req: {} as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}
type SupplierCaller = ReturnType<
  ReturnType<typeof createMibanSupplierRouter>["createCaller"]
>;
async function fulfill(
  caller: SupplierCaller,
  input: {
    supplierId: number;
    orderId: number;
    trackingCompany: string;
    trackingNo: string;
  },
  mode: "ship" | "correct" = "ship"
) {
  const preview = await caller.fulfillmentPreview({
    supplierId: input.supplierId,
    mode,
    rows: [
      {
        orderNo: `AA${input.orderId}`,
        trackingCompany: input.trackingCompany,
        trackingNo: input.trackingNo,
      },
    ],
  });
  const row = preview.rows[0];
  if (!row.ok)
    throw new TRPCError({
      code: row.error === "无此供货商或订单权限" ? "FORBIDDEN" : "BAD_REQUEST",
      message: row.error,
    });
  const result = await caller.fulfillmentApply({
    supplierId: input.supplierId,
    mode,
    rows: [
      {
        orderNo: row.orderNo,
        trackingCompany: row.trackingCompany,
        trackingNo: row.trackingNo,
        revision: row.revision!,
      },
    ],
  });
  if (!result.results[0].success)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: result.results[0].error,
    });
  return result;
}
async function fulfillBatch(
  caller: SupplierCaller,
  input: {
    supplierId: number;
    rows: { orderNo: string; trackingCompany: string; trackingNo: string }[];
  }
) {
  const preview = await caller.fulfillmentPreview({ ...input, mode: "ship" });
  // Include rejected preview rows with an invalid-but-well-shaped token to retain row-level isolation checks.
  return caller.fulfillmentApply({
    ...input,
    mode: "ship",
    rows: preview.rows.map(row => ({
      ...row,
      revision: row.revision ?? "0".repeat(64),
    })),
  });
}
beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("DEV_BYPASS_AUTH", "false");
  vi.stubEnv("MIBAN_FULFILLMENT_SECRET", "fictional-isolated-test-signing-key-not-a-credential");
});

describe("supplier pure allowlist, scopes, dates, totals and CSV", () => {
  it("maps catalog exactly to static series slug, not checkoutGroupKey or claimed brand", () => {
    expect(resolveSupplierOrderScope([line()])).toEqual({
      kind: "series",
      seriesKey: first.seriesKey,
    });
    expect(
      resolveSupplierOrderScope([
        { ...line(), brand: other.seriesKey, checkoutGroupKey: "fake" },
      ])
    ).toEqual({ kind: "series", seriesKey: first.seriesKey });
    expect(
      catalog.series.every(
        s =>
          s.productCount ===
          catalog.products.filter(p => p.seriesKey === s.key).length
      )
    ).toBe(true);
  });
  it.each([
    "unknown product",
    "unknown sku",
    "missing sku",
    "bad quantity",
    "mixed series",
    "ordinary mixture",
    "malformed",
  ])("denies %s", kind => {
    const ingredients =
      kind === "unknown product"
        ? [{ ...line(), productKey: "no-such" }]
        : kind === "unknown sku"
          ? [{ ...line(), skuId: "no-such" }]
          : kind === "missing sku"
            ? [{ ...line(), skuId: undefined }]
            : kind === "bad quantity"
              ? [{ ...line(), quantity: 0 }]
              : kind === "mixed series"
                ? [line(), line(other)]
                : kind === "ordinary mixture"
                  ? [line(), { kind: "rice" }]
                  : "{broken";
    expect(resolveSupplierOrderScope(ingredients).kind).toBe("denied");
  });
  it("ordinary orders produce no scope", () => {
    expect(resolveSupplierOrderScope([{ riceId: 1 }])).toEqual({
      kind: "none",
    });
  });
  it("DTO excludes funds, notes and commissions", () => {
    const dto = toSupplierOrderDTO({
      ...order(),
      walletDeductCny: "999",
      adminNote: "SECRET",
    } as Order);
    expect(Object.keys(dto)).not.toContain("walletDeductCny");
    expect(JSON.stringify(dto)).not.toContain("SECRET");
    expect(parseSupplierOrderItems([line()])[0]).toMatchObject({
      quantity: 2,
      quantityPerOrder: 3,
      lineTotal: "10.10",
    });
  });
  it("independent Beijing day bounds include end-of-day and convert ISO UTC", () => {
    expect(supplierDateBounds({ dateTo: "2026-11-23" })).toEqual({
      from: undefined,
      to: "2026-11-23 23:59:59.999",
    });
    const orders = [
      toSupplierOrderDTO(order(1, { createdAt: "2026-11-22T16:00:00Z" })),
      toSupplierOrderDTO(order(2, { createdAt: "2026-11-23 23:59:59.999" })),
      toSupplierOrderDTO(order(3, { createdAt: "2026-11-23T16:00:00Z" })),
    ];
    expect(
      filterSupplierOrders(orders, {
        dateFrom: "2026-11-23",
        dateTo: "2026-11-23",
      }).map(o => o.id)
    ).toEqual([1, 2]);
    expect(() => supplierDateBounds({ dateTo: "2026-02-30" })).toThrow();
    expect(() =>
      supplierDateBounds({ dateFrom: "2026-11-24", dateTo: "2026-11-23" })
    ).toThrow();
  });
  it("stats follow filters and exclude cancelled units/sales using exact cents", () => {
    const orders = [
      toSupplierOrderDTO(order()),
      toSupplierOrderDTO(
        order(2, { status: "cancelled", totalPrice: "999.99" })
      ),
      toSupplierOrderDTO(order(3, { status: "shipped", totalPrice: "0.20" })),
    ];
    expect(supplierStats(orders)).toEqual({
      orderCount: 3,
      soldUnits: 12,
      salesCny: "10.30",
      pendingCount: 1,
      shippedCount: 1,
      deliveredCount: 0,
      cancelledCount: 1,
    });
    expect(
      supplierStats(filterSupplierOrders(orders, { status: "shipped" }))
        .salesCny
    ).toBe("0.20");
  });
  it("quotes CSV cells, stops formula injection and never exports internal fields", () => {
    for (const value of ["=SUM(A1)", " +cmd", "\t@exec", "-cmd", "\runsafe"])
      expect(supplierCsvCell(value)).toContain("'");
    expect(supplierCsvCell('a,"b"')).toBe('"a,""b"""');
    const csv = supplierOrdersCsv([
      toSupplierOrderDTO(
        order(1, {
          receiverName: "=1+1",
          ingredients: JSON.stringify([
            { ...line(), adminNote: "SECRET", commissionBaseCny: 999 },
          ]),
        })
      ),
    ]);
    expect(csv).toContain("'=1+1");
    expect(csv).not.toContain("SECRET");
    expect(csv).not.toContain("commission");
  });
});

describe("supplier tRPC authorization and transactions (mock DB only)", () => {
  it("old adminSave preserves permissions and never forces new table DDL; missing table DTO defaults deny", async () => {
    const m = mockDatabase();
    const ensure = vi.fn(async () => { m.enablePermissionsTable(); });
    const admin = createMibanSupplierRouter(m.factory, { ensureProductPermissionsInfrastructure: ensure }).createCaller(ctx(99, "super_admin"));
    const oldInput = { id: 1, name: "one", active: true, seriesKeys: [first.seriesKey], userIds: [10] };
    const defaultDto = await admin.adminSave(oldInput);
    expect(defaultDto.productPermissions).toEqual({ canEditBasics: false, canManageListing: false, scopeMode: "series", productKeys: [] });
    expect(ensure).not.toHaveBeenCalled();
    m.enablePermissionsTable();
    m.state.permissions.push({ supplierId: 1, can_edit_basics: 1, can_manage_listing: 0, scope_mode: "products", product_keys_json: JSON.stringify([first.productKey]), operator_id: 99 });
    expect((await admin.adminSave(oldInput)).productPermissions).toEqual({ canEditBasics: true, canManageListing: false, scopeMode: "products", productKeys: [first.productKey] });
    expect(ensure).not.toHaveBeenCalled();
    expect(m.sqlLog.every(query => !/CREATE TABLE|ALTER TABLE|INSERT INTO miban_supplier_product_permissions/.test(query.sql))).toBe(true);
  });
  it("explicit permission save ensures before transaction, locks series->supplier->members->permissions, audits and can revoke", async () => {
    const m = mockDatabase();
    const ensure = vi.fn(async () => {
      expect(m.sqlLog.every(query => query.sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE")).toBe(true);
      expect(m.db.commit).toHaveBeenCalledTimes(1);
      m.enablePermissionsTable();
    });
    const admin = createMibanSupplierRouter(m.factory, { ensureProductPermissionsInfrastructure: ensure }).createCaller(ctx(99, "super_admin"));
    const productPermissions = { canEditBasics: true, canManageListing: false, scopeMode: "products" as const, productKeys: [first.productKey] };
    const input = { id: 1, name: "one", active: true, seriesKeys: [first.seriesKey], userIds: [10], productPermissions };
    const saved = await admin.adminSave(input);
    expect(saved.productPermissions).toEqual(productPermissions);
    expect(ensure).toHaveBeenCalledTimes(1);
    const locks = m.sqlLog.filter(query => query.sql.includes("FOR UPDATE"));
    expect(locks.map(query => query.sql)).toEqual([
      expect.stringContaining("miban_supplier_series ORDER BY series_key FOR UPDATE"),
      expect.stringContaining("miban_suppliers WHERE id=? FOR UPDATE"),
      expect.stringContaining("miban_supplier_members WHERE supplier_id=? ORDER BY user_id FOR UPDATE"),
      expect.stringContaining("miban_supplier_product_permissions WHERE supplier_id=? AND storefront=? FOR UPDATE"),
    ]);
    expect(JSON.parse(String(m.state.audits.at(-1)![5])).productPermissions).toEqual(productPermissions);
    ensure.mockImplementation(async () => { m.enablePermissionsTable(); });
    const revoked = await admin.adminSave({ ...input, productPermissions: { ...productPermissions, canEditBasics: false } });
    expect(revoked.productPermissions?.canEditBasics).toBe(false);
    expect(m.state.scopes.map(scope => scope.supplierId)).toEqual([1, 2]);
  });
  it("invalid or out-of-series products are rejected before ensure/transaction; ctx.realUser never grants admin access", async () => {
    const m = mockDatabase();
    const ensure = vi.fn(async () => { m.enablePermissionsTable(); });
    const router = createMibanSupplierRouter(m.factory, { ensureProductPermissionsInfrastructure: ensure });
    const admin = router.createCaller(ctx(99, "super_admin"));
    const input = { id: 1, name: "one", active: true, seriesKeys: [first.seriesKey], userIds: [10] };
    for (const productKeys of [["unknown-product"], [other.productKey]])
      await expect(admin.adminSave({ ...input, productPermissions: { canEditBasics: true, canManageListing: true, scopeMode: "products", productKeys } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const viewing = ctx(10);
    viewing.realUser = ctx(99, "super_admin").user;
    await expect(router.createCaller(viewing).adminSave({ ...input, productPermissions: { canEditBasics: true, canManageListing: true, scopeMode: "series", productKeys: [] } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(ensure).not.toHaveBeenCalled();
    expect(m.sqlLog.every(query => query.sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE")).toBe(true);
    expect(m.db.beginTransaction).toHaveBeenCalledTimes(2);
    expect(m.state.audits).toEqual([]); expect(m.state.permissions).toEqual([]);
  });
  it("adminCatalog and workspace use persisted resolved name and SKU prices, while product identity and order ownership remain unchanged", async () => {
    const m = mockDatabase();
    const base = mibanLimitedProducts.find(product => product.key === first.productKey)!;
    const skus = base.skus.map(sku => ({ ...toProductBasicsSku(sku), priceCny: 123.45 }));
    m.state.basics.push({ product_key: first.productKey, version: 1, override_json: JSON.stringify({ name: "已保存的实际商品名称", skus }) });
    const admin = createMibanSupplierRouter(m.factory).createCaller(ctx(99, "super_admin"));
    const adminCatalog = await admin.adminCatalog();
    expect(adminCatalog.products.find(product => product.productKey === first.productKey)).toMatchObject({ name: "已保存的实际商品名称", seriesKey: first.seriesKey });
    expect(adminCatalog.products.find(product => product.productKey === first.productKey)?.skus[0].priceCny).toBe(123.45);
    const workspace = await createMibanSupplierRouter(m.factory).createCaller(ctx(10)).workspace({ supplierId: 1 });
    expect(workspace.products.find(product => product.productKey === first.productKey)?.name).toBe("已保存的实际商品名称");
    expect(workspace.products.find(product => product.productKey === first.productKey)?.skus[0].priceCny).toBe(123.45);
    expect(workspace.products.every(product => product.seriesKey === first.seriesKey)).toBe(true);
    expect(workspace.orders.map(order => order.id)).toEqual([100]);
    expect(workspace.orders[0].items[0].name).toBe(first.name);
    expect(workspace.supplier.productPermissions?.canEditBasics).toBe(false);
  });
  it("failed supplier audit rolls back new permission grants and member/subject edits without changing historical ownership", async () => {
    const m = mockDatabase();
    m.setFailAudit();
    const admin = createMibanSupplierRouter(m.factory, { ensureProductPermissionsInfrastructure: async () => { m.enablePermissionsTable(); } }).createCaller(ctx(99, "super_admin"));
    await expect(admin.adminSave({ id: 1, name: "must rollback", active: true, seriesKeys: [first.seriesKey], userIds: [], productPermissions: { canEditBasics: true, canManageListing: true, scopeMode: "series", productKeys: [] } })).rejects.toThrow("audit unavailable");
    expect(m.state.permissions).toEqual([]);
    expect(m.state.suppliers[0].name).toBe("供货商一");
    expect(m.state.members[0].active).toBe(1);
    expect(m.state.scopes.map(scope => scope.supplierId)).toEqual([1, 2]);
    expect(m.db.rollback).toHaveBeenCalledOnce();
  });
  it("module import does not create connections or tables", async () => {
    const { getDbTransactionConnection } = await import("./db");
    expect(getDbTransactionConnection).not.toHaveBeenCalled();
  });
  it("unauthenticated access rejected by protectedProcedure", async () => {
    const m = mockDatabase();
    const caller = createMibanSupplierRouter(m.factory).createCaller(ctx(null));
    await expect(caller.access()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(m.db.beginTransaction).not.toHaveBeenCalled();
  });
  it("ordinary users cannot call every admin procedure", async () => {
    const m = mockDatabase();
    const caller = createMibanSupplierRouter(m.factory).createCaller(ctx(10));
    await expect(caller.adminCatalog()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.adminSearchUsers({ keyword: "员工" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller.adminSave({
        id: 1,
        name: "one",
        active: true,
        seriesKeys: [],
        userIds: [],
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.adminHistory({ supplierId: 1 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.adminAssignHistory({ supplierId: 1, orderIds: [100] })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("access scopes effective memberships, workspace includes only assigned orders", async () => {
    const m = mockDatabase();
    m.state.orders.push(order(300));
    const caller = createMibanSupplierRouter(m.factory).createCaller(ctx(10));
    expect((await caller.access()).suppliers.map(s => s.id)).toEqual([1]);
    const result = await caller.workspace({ supplierId: 1 });
    expect(result.orders.map(o => o.id)).toEqual([100]);
    expect(result.stats.orderCount).toBe(1);
    await expect(caller.workspace({ supplierId: 2 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(caller.exportOrders({ supplierId: 2 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.ship({
        supplierId: 2,
        orderId: 200,
        trackingCompany: "SF",
        trackingNo: "1",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller.batchShip({
        supplierId: 2,
        rows: [{ orderNo: "AA200", trackingCompany: "SF", trackingNo: "1" }],
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("rejects a different supplier's order and corrupt/unknown scope", async () => {
    const m = mockDatabase();
    const caller = createMibanSupplierRouter(m.factory).createCaller(ctx(10));
    await expect(
      caller.ship({
        supplierId: 1,
        orderId: 200,
        trackingCompany: "SF",
        trackingNo: "1",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    m.state.orders[0].ingredients = JSON.stringify([
      { ...line(), productKey: "unknown" },
    ]);
    expect((await caller.workspace({ supplierId: 1 })).orders).toEqual([]);
    await expect(
      caller.ship({
        supplierId: 1,
        orderId: 100,
        trackingCompany: "SF",
        trackingNo: "1",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.state.audits).toHaveLength(0);
  });
  it.each(["cancelled", "delivered"] as const)("rejects %s", async status => {
    const m = mockDatabase();
    m.state.orders[0].status = status;
    await expect(
      fulfill(createMibanSupplierRouter(m.factory).createCaller(ctx(10)), {
        supplierId: 1,
        orderId: 100,
        trackingCompany: "SF",
        trackingNo: "1",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.state.orders[0].status).toBe(status);
  });
  it.each(["pending", "confirmed", "packing"] as const)(
    "ships %s with 30-day deadline, trimmed logistics and audit",
    async status => {
      const m = mockDatabase();
      m.state.orders[0].status = status;
      await fulfill(
        createMibanSupplierRouter(m.factory).createCaller(ctx(10)),
        {
          supplierId: 1,
          orderId: 100,
          trackingCompany: " SF ",
          trackingNo: " 123 ",
        }
      );
      const shipped = m.state.orders[0];
      expect(shipped.status).toBe("shipped");
      expect(shipped.trackingNo).toBe("123");
      expect(shipped.trackingCompany).toBe("顺丰速运");
      expect(
        new Date(
          String(shipped.autoConfirmAt).replace(" ", "T") + "+08:00"
        ).getTime() -
          new Date(
            String(shipped.shippedAt).replace(" ", "T") + "+08:00"
          ).getTime()
      ).toBe(30 * 24 * 60 * 60 * 1000);
      expect(m.state.audits[0].slice(0, 4)).toEqual([10, 1, 100, "ship"]);
      expect(
        m.sqlLog.filter(q => q.sql.includes("FOR UPDATE")).map(q => q.sql)
      ).toEqual(
        expect.arrayContaining([
          expect.stringContaining("miban_suppliers"),
          expect.stringContaining("miban_supplier_members"),
          expect.stringContaining("miban_orders"),
          expect.stringContaining("miban_supplier_order_scope"),
        ])
      );
    }
  );
  it("correction never resets shippedAt/autoConfirmAt, including legacy null", async () => {
    for (const shippedAt of ["2026-10-01 10:00:00", null]) {
      const m = mockDatabase();
      Object.assign(m.state.orders[0], {
        status: "shipped",
        shippedAt,
        autoConfirmAt: "2026-10-31 10:00:00",
      });
      await fulfill(
        createMibanSupplierRouter(m.factory).createCaller(ctx(10)),
        {
          supplierId: 1,
          orderId: 100,
          trackingCompany: "SF",
          trackingNo: "NEW",
        },
        "correct"
      );
      expect(m.state.orders[0].shippedAt).toBe(shippedAt);
      expect(m.state.orders[0].autoConfirmAt).toBe("2026-10-31 10:00:00");
      expect(
        m.sqlLog.find(q => q.sql.startsWith("UPDATE miban_orders"))!.sql
      ).not.toContain("autoConfirmAt");
      expect(m.state.audits[0][3]).toBe("correct_tracking");
    }
  });
  it("revoked member and paused supplier fail closed; admin can inspect and fulfill paused", async () => {
    const m = mockDatabase();
    const caller = createMibanSupplierRouter(m.factory).createCaller(ctx(10));
    m.state.members[0].active = 0;
    await expect(caller.workspace({ supplierId: 1 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.ship({
        supplierId: 1,
        orderId: 100,
        trackingCompany: "SF",
        trackingNo: "1",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    m.state.members[0].active = 1;
    m.state.suppliers[0].active = 0;
    expect((await caller.access()).suppliers).toEqual([]);
    const admin = createMibanSupplierRouter(m.factory).createCaller(
      ctx(99, "super_admin")
    );
    expect((await admin.workspace({ supplierId: 1 })).supplier.active).toBe(
      false
    );
    await fulfill(admin, {
      supplierId: 1,
      orderId: 100,
      trackingCompany: "SF",
      trackingNo: "1",
    });
    expect(m.state.orders[0].status).toBe("shipped");
  });
  it("audit failure rolls back logistics update and releases transaction", async () => {
    const m = mockDatabase();
    m.setFailAudit();
    await expect(
      fulfill(createMibanSupplierRouter(m.factory).createCaller(ctx(10)), {
        supplierId: 1,
        orderId: 100,
        trackingCompany: "SF",
        trackingNo: "1",
      })
    ).rejects.toThrow();
    expect(m.state.orders[0].status).toBe("pending");
    expect(m.state.orders[0].trackingNo).toBeNull();
    expect(m.db.rollback).toHaveBeenCalledTimes(1);
    expect(m.db.commit).toHaveBeenCalledTimes(2);
    expect(m.db.release).toHaveBeenCalledTimes(3);
  });
  it("batch has each-row transactions/authorization and no cross-supplier enumeration", async () => {
    const m = mockDatabase();
    const result = await fulfillBatch(
      createMibanSupplierRouter(m.factory).createCaller(ctx(10)),
      {
        supplierId: 1,
        rows: [
          { orderNo: "AA100", trackingCompany: "SF", trackingNo: "1" },
          { orderNo: "AA200", trackingCompany: "SF", trackingNo: "2" },
        ],
      }
    );
    expect(result.successCount).toBe(1);
    expect(result.results[1]).toMatchObject({
      success: false,
      error: "无此供货商或订单权限",
    });
    expect(m.db.beginTransaction).toHaveBeenCalledTimes(4);
    expect(m.state.orders[1].status).toBe("pending");
    expect(
      m.sqlLog.filter(q =>
        q.sql.startsWith("SELECT active FROM miban_supplier_members")
      ).length
    ).toBeGreaterThanOrEqual(3);
  });
  it("batch rechecks membership after first transaction so mid-batch revocation cannot ship second row", async () => {
    const m = mockDatabase();
    m.state.orders.push(order(101));
    m.state.scopes.push({
      orderId: 101,
      seriesKey: first.seriesKey,
      supplierId: 1,
    });
    let commits = 0;
    vi.mocked(m.db.commit).mockImplementation(async () => {
      commits++;
      if (commits === 3) m.state.members[0].active = 0;
    });
    const result = await fulfillBatch(
      createMibanSupplierRouter(m.factory).createCaller(ctx(10)),
      {
        supplierId: 1,
        rows: [
          { orderNo: "AA100", trackingCompany: "SF", trackingNo: "1" },
          { orderNo: "AA101", trackingCompany: "SF", trackingNo: "2" },
        ],
      }
    );
    expect(result.successCount).toBe(1);
    expect(m.state.orders.find(o => o.id === 101)!.status).toBe("pending");
  });
  it("adminSave conflicts with paused occupancy and does not expose unassigned history", async () => {
    const m = mockDatabase();
    m.state.suppliers[1].active = 0;
    m.state.orders.push(order(300));
    m.state.scopes.push({
      orderId: 300,
      seriesKey: first.seriesKey,
      supplierId: null,
    });
    const admin = createMibanSupplierRouter(m.factory).createCaller(
      ctx(99, "super_admin")
    );
    await expect(
      admin.adminSave({
        id: 1,
        name: "one",
        active: true,
        seriesKeys: [other.seriesKey],
        userIds: [10],
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await admin.adminSave({
      id: 1,
      name: "one",
      active: false,
      seriesKeys: [first.seriesKey],
      userIds: [10],
    });
    expect(m.state.scopes.find(s => s.orderId === 300)!.supplierId).toBeNull();
    expect(
      m.state.series.find(s => s.seriesKey === first.seriesKey)!.supplierId
    ).toBe(1);
    expect(m.state.audits.at(-1)![3]).toBe("save_supplier");
  });
  it("new unbound series snapshots are kept unassigned on later supplier setup", async () => {
    const m = mockDatabase();
    m.state.series.find(s => s.seriesKey === first.seriesKey)!.supplierId =
      null;
    await withSupplierTransaction(m.factory, db =>
      snapshotMibanSupplierOrderScope(db, 300, [line()], 10)
    );
    expect(m.state.scopes.find(s => s.orderId === 300)).toMatchObject({
      supplierId: null,
      seriesKey: first.seriesKey,
    });
    await createMibanSupplierRouter(m.factory)
      .createCaller(ctx(99, "super_admin"))
      .adminSave({
        id: 1,
        name: "one",
        active: true,
        seriesKeys: [first.seriesKey],
        userIds: [10],
      });
    expect(m.state.scopes.find(s => s.orderId === 300)!.supplierId).toBeNull();
  });
  it("new snapshots deny mixed/unknown lines and are immutable; ordinary order touches no supplier SQL", async () => {
    const m = mockDatabase();
    await snapshotMibanSupplierOrderScope(m.db, 333, [{ riceId: 1 }], 10);
    expect(m.sqlLog).toHaveLength(0);
    await expect(
      snapshotMibanSupplierOrderScope(m.db, 333, [line(), line(other)], 10)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await withSupplierTransaction(m.factory, db =>
      snapshotMibanSupplierOrderScope(db, 333, [line()], 10)
    );
    expect(m.state.scopes.find(s => s.orderId === 333)).toMatchObject({
      seriesKey: first.seriesKey,
      supplierId: 1,
    });
    await expect(
      withSupplierTransaction(m.factory, db =>
        snapshotMibanSupplierOrderScope(db, 333, [line()], 10)
      )
    ).rejects.toThrow("duplicate");
    expect(m.sqlLog.every(q => !/CREATE TABLE|ALTER TABLE/.test(q.sql))).toBe(
      true
    );
  });
  it("history exposes only definite own-series unassigned candidates and requires explicit confirmation", async () => {
    const m = mockDatabase();
    m.state.orders.push(
      order(300),
      order(301, { ingredients: JSON.stringify([line(other)]) }),
      order(302, {
        ingredients: JSON.stringify([{ ...line(), productKey: "unknown" }]),
      })
    );
    const admin = createMibanSupplierRouter(m.factory).createCaller(
      ctx(99, "super_admin")
    );
    const history = await admin.adminHistory({ supplierId: 1 });
    expect(history.candidates.map(o => o.id)).toEqual([300]);
    expect(history.unresolvedCount).toBe(1);
    const member = createMibanSupplierRouter(m.factory).createCaller(ctx(10));
    expect(
      (await member.workspace({ supplierId: 1 })).orders.map(o => o.id)
    ).toEqual([100]);
    expect(
      await admin.adminAssignHistory({ supplierId: 1, orderIds: [300] })
    ).toEqual({ assignedCount: 1 });
    expect(
      (await member.workspace({ supplierId: 1 })).orders.map(o => o.id)
    ).toEqual([100, 300]);
    expect(
      await admin.adminAssignHistory({ supplierId: 1, orderIds: [300] })
    ).toEqual({ assignedCount: 0 });
  });
  it("history confirmation rejects different supplier/series and rolls back earlier rows", async () => {
    const m = mockDatabase();
    m.state.orders.push(
      order(300),
      order(301, { ingredients: JSON.stringify([line(other)]) })
    );
    const admin = createMibanSupplierRouter(m.factory).createCaller(
      ctx(99, "super_admin")
    );
    await expect(
      admin.adminAssignHistory({ supplierId: 1, orderIds: [300, 301] })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.state.scopes.some(s => s.orderId === 300)).toBe(false);
    expect(m.state.audits).toEqual([]);
    m.state.orders[1].ingredients = JSON.stringify([line()]);
    await expect(
      admin.adminAssignHistory({ supplierId: 1, orderIds: [200] })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("safe Zod contracts reject invalid days, logistics and batch >100", async () => {
    const caller = createMibanSupplierRouter(
      mockDatabase().factory
    ).createCaller(ctx(10));
    await expect(
      caller.workspace({ supplierId: 1, filters: { dateFrom: "2026-02-30" } })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.ship({
        supplierId: 1,
        orderId: 100,
        trackingCompany: " ",
        trackingNo: "1",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.batchShip({
        supplierId: 1,
        rows: Array.from({ length: 101 }, () => ({
          orderNo: "AA100",
          trackingCompany: "SF",
          trackingNo: "1",
        })),
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("pause cannot drop series and attributed history prevents detaching series", async () => {
    const m = mockDatabase();
    const admin = createMibanSupplierRouter(m.factory).createCaller(
      ctx(99, "super_admin")
    );
    await expect(
      admin.adminSave({
        id: 1,
        name: "one",
        active: false,
        seriesKeys: [],
        userIds: [10],
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      admin.adminSave({
        id: 1,
        name: "one",
        active: true,
        seriesKeys: [],
        userIds: [10],
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.state.suppliers[0].active).toBe(1);
    expect(
      m.state.series.find(s => s.seriesKey === first.seriesKey)!.supplierId
    ).toBe(1);
  });
  it("administrator legacy endpoint cannot bypass preview; unified fulfillment is audited", async () => {
    const m = mockDatabase();
    const admin = createMibanSupplierRouter(m.factory).createCaller(
      ctx(99, "super_admin")
    );
    await expect(
      admin.ship({
        supplierId: 1,
        orderId: 200,
        trackingCompany: "SF",
        trackingNo: "1",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await fulfill(admin, {
      supplierId: 1,
      orderId: 100,
      trackingCompany: "SF",
      trackingNo: "1",
    });
    expect(m.state.audits[0][0]).toBe(99);
    expect((await admin.access()).suppliers).toHaveLength(2);
  });
  it("missing tables fail closed without returning false access or lazy DDL", async () => {
    const m = mockDatabase();
    vi.mocked(m.db.execute).mockRejectedValue(new Error("ER_NO_SUCH_TABLE"));
    await expect(
      createMibanSupplierRouter(m.factory).createCaller(ctx(10)).access()
    ).rejects.toThrow("ER_NO_SUCH_TABLE");
    expect(m.db.rollback).toHaveBeenCalledTimes(1);
  });
  it("adminSearchUsers returns only identity fields and escapes wildcard input", async () => {
    const m = mockDatabase();
    const admin = createMibanSupplierRouter(m.factory).createCaller(
      ctx(99, "super_admin")
    );
    expect(await admin.adminSearchUsers({ keyword: "%_!" })).toEqual([
      { id: 10, name: "员工10", username: "user10" },
    ]);
    const query = m.sqlLog.find(q =>
      q.sql.startsWith("SELECT id,name,COALESCE(username,''")
    )!;
    expect(query.values).toEqual(["%_!", "%!%!_!!%", "%!%!_!!%"]);
    expect(query.sql).toContain("LIMIT 20");
    expect(query.sql).not.toContain("balance");
  });
  it("historical snapshot series is immutable even when supplier is still unassigned", async () => {
    const m = mockDatabase();
    m.state.orders.push(order(300));
    m.state.scopes.push({
      orderId: 300,
      supplierId: null,
      seriesKey: other.seriesKey,
    });
    const admin = createMibanSupplierRouter(m.factory).createCaller(
      ctx(99, "super_admin")
    );
    expect((await admin.adminHistory({ supplierId: 1 })).unresolvedCount).toBe(
      1
    );
    await expect(
      admin.adminAssignHistory({ supplierId: 1, orderIds: [300] })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.state.scopes.find(s => s.orderId === 300)!.seriesKey).toBe(
      other.seriesKey
    );
  });
  it("actual createOrder hook uses same transaction and audit failure rolls back inserted order + scope", async () => {
    const m = mockDatabase();
    const source = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
    const start = source.indexOf("async function createOrder(");
    const end = source.indexOf("// 米伴商城沿用", start);
    const isolated = transpileModule(source.slice(start, end), {
      compilerOptions: {
        module: ModuleKind.ESNext,
        target: ScriptTarget.ES2020,
      },
    }).outputText;
    const mockDrizzle = vi.fn((transaction: SupplierTransactionConnection) => {
      expect(transaction).toBe(m.db);
      return {
        insert: () => ({
          values: async (data: Order) => {
            m.state.orders.push(data);
            return [{ insertId: data.id }];
          },
        }),
      };
    });
    const createOrder = new Function(
      "drizzle",
      "getDb",
      "mibanOrders",
      "resolveSupplierOrderScope",
      "snapshotMibanSupplierOrderScope",
      "getResolvedMibanLimitedProducts",
      "snapshotMibanOrderSeller",
      "TRPCError",
      "console",
      "assertMibanD01NewOrderScope",
      "assertMibanNewTradeSellerInTransaction",
      "freezeD30OrderIngredientsInTransaction",
      `${isolated}\nreturn createOrder;`
    )(
      mockDrizzle,
      vi.fn(),
      {},
      resolveSupplierOrderScope,
      snapshotMibanSupplierOrderScope,
      getResolvedMibanLimitedProducts,
      snapshotMibanOrderSeller,
      TRPCError,
      { log: vi.fn(), error: vi.fn() },
      assertMibanD01NewOrderScope,
      assertMibanNewTradeSellerInTransaction,
      freezeD30OrderIngredientsInTransaction
    ) as (
      data: Order,
      transaction?: SupplierTransactionConnection
    ) => Promise<number>;
    m.setFailAudit();
    await expect(
      withSupplierTransaction(m.factory, db =>
        createOrder(order(333), db as SupplierTransactionConnection)
      )
    ).rejects.toThrow("audit unavailable");
    expect(m.state.orders.some(o => o.id === 333)).toBe(false);
    expect(m.state.scopes.some(s => s.orderId === 333)).toBe(false);
    expect(m.db.rollback).toHaveBeenCalledTimes(1);
    expect(m.db.commit).not.toHaveBeenCalled(); expect(m.state.sellers).toEqual([]);
    m.setFailAudit(false);
    await withSupplierTransaction(m.factory, db => createOrder(order(334), db as SupplierTransactionConnection));
    expect(m.state.sellers).toHaveLength(1);
    expect(JSON.parse(m.state.sellers[0].sellerJson)).toMatchObject({ supplierId: 1, status: "verified", source: "order_snapshot", legalName: "隔离测试真实销售商" });
    const scopeIndex = m.sqlLog.findIndex(query => query.sql.startsWith("INSERT INTO miban_supplier_order_scope") && query.values[0] === 334);
    const sellerIndex = m.sqlLog.findIndex(query => query.sql.startsWith("INSERT INTO miban_order_sellers") && query.values[0] === 334);
    expect(scopeIndex).toBeGreaterThanOrEqual(0); expect(sellerIndex).toBeGreaterThan(scopeIndex);
    expect(m.db.commit).toHaveBeenCalledTimes(1);
    const beforeSellerFailure = structuredClone(m.state);
    m.setFailSeller();
    await expect(withSupplierTransaction(m.factory, db => createOrder(order(335), db as SupplierTransactionConnection))).rejects.toThrow("seller insert failure");
    expect(m.state).toEqual(beforeSellerFailure); expect(m.db.rollback).toHaveBeenCalledTimes(2); expect(m.db.commit).toHaveBeenCalledTimes(1);
  });
  it("new-order snapshot for paused supplier remains unassigned", async () => {
    const m = mockDatabase();
    m.state.suppliers[0].active = 0;
    await withSupplierTransaction(m.factory, db =>
      snapshotMibanSupplierOrderScope(db, 333, [line()], 10)
    );
    expect(m.state.scopes.find(s => s.orderId === 333)).toMatchObject({
      seriesKey: first.seriesKey,
      supplierId: null,
    });
  });
});
