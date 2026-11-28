import { vi } from "vitest";
import type { SupplierTransactionConnection, SupplierActor } from "./miban-supplier";
import type { TrpcContext } from "./_core/context";
import { supplierCatalog, type SupplierOrderSource } from "../shared/miban-supplier";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { toProductBasicsSku } from "../shared/miban-product-basics";

export const phase1Base = mibanLimitedProducts[0];
export const phase1Other = mibanLimitedProducts.find(p => p.brand !== phase1Base.brand)!;
export const phase1Series = supplierCatalog().products.find(p => p.productKey === phase1Base.key)!.seriesKey;
export const phase1DynamicId = "phase1-trusted-new-sku";
export const phase1Member = { id: 10, role: "parent" };
export const phase1Admin = { id: 99, role: "super_admin" };
export const phase1Line = (skuId = phase1DynamicId) => ({
  kind: "limited_product", productKey: phase1Base.key, skuId, quantity: 2,
  lineTotalCny: "46.00",
});
export const phase1Tracking = (id = 100, trackingNo = "PHASE1-SF-100") => ({
  orderNo: `AA${id}`, trackingCompany: "SF", trackingNo,
});
export function phase1Context(actor: SupplierActor): TrpcContext {
  return { user: actor as TrpcContext["user"], realUser: null, isViewingAs: false,
    isGuest: false, req: {} as TrpcContext["req"], res: {} as TrpcContext["res"] };
}
export function phase1Order(id = 100, ingredients: unknown = [phase1Line()]) {
  return { id, orderNo: `AA${id}`, userId: 50, createdAt: "2026-11-28 10:00:00",
    updatedAt: "2026-11-28 10:00:00", status: "pending" as const, totalPrice: "46.00",
    ingredients: JSON.stringify(ingredients), receiverName: "仅归属商家可见",
    receiverPhone: "13800000000", receiverAddress: "测试地址", trackingNo: null,
    trackingCompany: null, shippedAt: null, autoConfirmAt: null };
}
type Order = SupplierOrderSource & { userId: number; updatedAt: string; autoConfirmAt: string | null };
export function phase1Database() {
  let state = {
    suppliers: [{ id: 1, name: "测试商家一", active: 1 }, { id: 2, name: "测试商家二", active: 1 }],
    members: [{ supplierId: 1, userId: 10, active: 1 }, { supplierId: 2, userId: 20, active: 1 }],
    series: supplierCatalog().series.map(s => ({ seriesKey: s.key, supplierId: s.key === phase1Series ? 1 : null as number | null })),
    scopes: [{ orderId: 100, seriesKey: phase1Series, supplierId: 1 as number | null }],
    orders: [phase1Order()] as Order[],
    basics: [{ product_key: phase1Base.key, version: 1, override_json: JSON.stringify({
      name: "当前服务端商品名", skus: [...phase1Base.skus.map(toProductBasicsSku), {
        ...toProductBasicsSku(phase1Base.skus[0]), id: phase1DynamicId,
        sourceSkuId: phase1Base.skus[0].id, name: "可信新增规格", quantityPerOrder: 7,
        priceCny: 23, active: false,
      }],
    }) }],
    itemAftersaleCases: [] as any[],
    audits: [] as unknown[][],
  };
  const log: { connection: number; sql: string; values: unknown[] }[] = [];
  const connections: SupplierTransactionConnection[] = [];
  let failAudit = false, failUpdate = false;
  let held: number | null = null;
  const waiters: (() => void)[] = [];
  const factory = async () => {
    const connection = connections.length;
    let snapshot: typeof state | undefined;
    const db: SupplierTransactionConnection = {
      beginTransaction: vi.fn(async () => { snapshot = structuredClone(state); }),
      commit: vi.fn(async () => { snapshot = undefined; }),
      rollback: vi.fn(async () => { if (snapshot) state = snapshot; snapshot = undefined; }),
      release: vi.fn(),
      execute: vi.fn(async (raw, values = []) => {
        const sql = raw.replace(/\s+/g, " ").trim();
        log.push({ connection, sql, values });
        const result = (rows: unknown) => [rows, []];
        if (/CREATE TABLE|ALTER TABLE/.test(sql)) throw new Error("DDL FORBIDDEN IN FAKE EXECUTOR");
        if (sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE") return result(state.itemAftersaleCases.filter(row => String(row.order_id) === String(values[0])));
        if (sql.includes("GET_LOCK")) {
          while (held !== null) await new Promise<void>(resolve => waiters.push(resolve));
          held = connection; return result([{ acquired: 1 }]);
        }
        if (sql.includes("RELEASE_LOCK")) {
          if (held !== connection) throw new Error("wrong physical session");
          held = null; waiters.splice(0).forEach(resolve => resolve()); return result([{ released: 1 }]);
        }
        if (sql.startsWith("SELECT product_key,version,override_json")) return result(state.basics);
        if (sql.startsWith("SELECT can_edit_basics")) throw Object.assign(new Error("missing permissions"), { code: "ER_NO_SUCH_TABLE" });
        if (sql.startsWith("SELECT id,name,active FROM miban_suppliers WHERE")) return result(state.suppliers.filter(s => s.id === values[0]));
        if (sql.startsWith("SELECT active FROM miban_supplier_members")) return result(state.members.filter(m => m.supplierId === values[0] && m.userId === values[1]));
        if (sql.startsWith("SELECT m.user_id AS userId")) return result(state.members.filter(m => m.supplierId === values[0] && m.active).map(m => ({ userId: m.userId, name: "员工", username: "test" })));
        if (sql.startsWith("SELECT user_id FROM miban_supplier_members")) return result(state.members.filter(m => m.supplierId === values[0]));
        if (sql.startsWith("SELECT series_key AS seriesKey FROM miban_supplier_series")) return result(state.series.filter(s => s.supplierId === values[0]));
        if (sql.startsWith("SELECT series_key AS seriesKey,supplier_id AS supplierId")) return result(sql.includes("WHERE series_key=?") ? state.series.filter(s => s.seriesKey === values[0]) : state.series);
        if (sql.startsWith("SELECT DISTINCT series_key")) return result(state.scopes.filter(s => s.supplierId === values[0]));
        if (sql.startsWith("INSERT IGNORE INTO miban_supplier_series")) {
          if (!state.series.some(s => s.seriesKey === values[0])) state.series.push({ seriesKey: String(values[0]), supplierId: null });
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("SELECT o.id,o.orderNo")) {
          if (sql.includes("WHERE o.orderNo=?")) return result(state.orders.filter(o => o.orderNo === values[0]).map(o => ({ ...o })));
          if (sql.includes("WHERE o.id=?")) return result(state.orders.filter(o => o.id === values[0]).map(o => ({ ...o })));
          if (sql.includes("WHERE s.supplier_id=?")) return result(state.orders.flatMap(o => {
            const scope = state.scopes.find(s => s.orderId === o.id && s.supplierId === values[0]);
            return scope ? [{ ...o, seriesKey: scope.seriesKey }] : [];
          }));
          if (sql.includes("WHERE s.supplier_id IS NULL")) return result(state.orders.filter(o => !state.scopes.find(s => s.orderId === o.id)?.supplierId).map(o => ({ ...o, snapshotSeriesKey: state.scopes.find(s => s.orderId === o.id)?.seriesKey ?? null })));
        }
        if (sql.startsWith("SELECT order_id AS orderId")) return result(state.scopes.filter(s => s.orderId === values[0]).map(s => ({ ...s })));
        if (sql.startsWith("SELECT id FROM miban_supplier_audit")) return result(state.audits.map((a, i) => ({ a, id: i + 1 })).filter(x => x.a[2] === values[0]).slice(-1).map(x => ({ id: x.id })));
        if (sql.startsWith("SELECT id,trackingCompany,trackingNo")) return result(state.orders.filter(o => o.id !== values[0] && o.trackingNo !== null));
        if (sql.startsWith("INSERT INTO miban_supplier_order_scope")) {
          if (state.scopes.some(s => s.orderId === values[0])) throw new Error("duplicate immutable scope");
          state.scopes.push({ orderId: Number(values[0]), seriesKey: String(values[1]), supplierId: values[2] == null ? null : Number(values[2]) });
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_supplier_order_scope")) {
          const scope = state.scopes.find(s => s.orderId === values[1] && s.supplierId === null);
          if (!scope) return result({ affectedRows: 0 });
          scope.supplierId = Number(values[0]); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_orders")) {
          if (held !== connection) throw new Error("logistics guard not held");
          const first = sql.includes("shippedAt=?");
          const order = state.orders.find(o => o.id === values[first ? 4 : 2])!;
          Object.assign(order, { status: "shipped", trackingCompany: values[0], trackingNo: values[1] });
          if (first) Object.assign(order, { shippedAt: values[2], autoConfirmAt: values[3] });
          if (failUpdate) throw new Error("forced update failure");
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_supplier_audit")) {
          if (failAudit) throw new Error("forced audit failure");
          state.audits.push(values); return result({ insertId: state.audits.length });
        }
        if (sql.startsWith("UPDATE miban_suppliers SET")) {
          Object.assign(state.suppliers.find(s => s.id === values[2])!, { name: values[0], active: Number(values[1]) }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_supplier_members SET")) {
          state.members.filter(m => m.supplierId === values[0]).forEach(m => { m.active = 0; }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_supplier_members")) {
          const current = state.members.find(m => m.supplierId === values[0] && m.userId === values[1]);
          if (current) current.active = 1;
          else state.members.push({ supplierId: Number(values[0]), userId: Number(values[1]), active: 1 });
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_supplier_series SET supplier_id=NULL")) {
          state.series.filter(s => s.supplierId === values[0]).forEach(s => { s.supplierId = null; }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_supplier_series SET supplier_id=?")) {
          state.series.find(s => s.seriesKey === values[1])!.supplierId = Number(values[0]); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("SELECT id FROM users WHERE id IN")) return result(values.map((id: number) => ({ id })));
        throw new Error(`UNHANDLED FAKE SQL: ${sql}`);
      }),
    };
    connections.push(db); return db;
  };
  return { factory, log, connections, get state() { return state; },
    setFailAudit: () => { failAudit = true; }, setFailUpdate: () => { failUpdate = true; } };
}
