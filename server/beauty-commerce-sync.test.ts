import { describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({
  getDbConnection: vi.fn(),
  getDbTransactionConnection: vi.fn(),
}));

import { recordBeautyOrderInCommerce } from "./commerce-orders";

type Handler = (sql: string, params: any[]) => any;

function fakeConn(handler: Handler): any {
  return { execute: vi.fn(async (sql: string, params: any[]) => handler(sql, params)) };
}

function beautyOrder(overrides: Record<string, any> = {}): any {
  return {
    id: 501,
    orderNumber: "SB2612221200001234",
    userId: 77,
    status: "paid",
    totalAmount: "199.00",
    total_usdt: "28.000000",
    usdt_cny_rate: "7.100000",
    receiver_name: "林女士",
    receiver_phone: "13800000000",
    shippingAddress: "林女士 13800000000 上海市 浦东新区 世纪大道 100 号",
    buyer_note: "周末到店",
    admin_note: null,
    tracking_no: null,
    tracking_company: null,
    paid_at: new Date("2026-12-22T04:00:00Z"),
    shipped_at: null,
    completed_at: null,
    cancelled_at: null,
    createdAt: new Date("2026-12-22T04:00:00Z"),
    updatedAt: new Date("2026-12-22T04:00:00Z"),
    ...overrides,
  };
}

function syncHandler(options: { order?: any; payments?: any[]; cancelled?: boolean } = {}) {
  const captured = { orderInsert: null as any, reservations: [] as any[], payments: [] as any[], refunds: [] as any[], events: [] as any[] };
  const order = options.order ?? beautyOrder();
  const payments = options.payments ?? [
    { id: 1, order_id: 501, asset_code: "CNY", amount: "100.00", cny_value: "100.00", refunded: 0, payment_entry_id: "9001" },
    { id: 2, order_id: 501, asset_code: "USDT", amount: "13.943662", cny_value: "99.00", refunded: 0, payment_entry_id: "9002" },
  ];
  const handler: Handler = (sql, params) => {
    if (sql.includes("FROM beauty_orders WHERE id=?")) return [[order]];
    if (sql.includes("FROM beauty_order_items WHERE orderId=?")) {
      return [[
        { id: 11, orderId: 501, product_key: "beauty-red-light-aaaa", sku_id: "default", productName: "细胞焕能红光养护 · 单次体验", sku_name: "单次 · 30分钟", image_url: "https://img/1.webp", price: "199.00", quantity: 1, subtotal: "199.00" },
      ]];
    }
    if (sql.includes("FROM beauty_order_wallet_payments WHERE order_id=?")) return [payments];
    if (sql.includes("SELECT id, store_key, name, order_prefix FROM commerce_stores WHERE store_key=?")) {
      expect(params).toEqual(["beauty"]);
      return [[{ id: 9, store_key: "beauty", name: "奢贝美容院", order_prefix: "SB" }]];
    }
    if (sql.includes("SELECT id FROM commerce_orders WHERE source=? AND source_order_id=?")) return [[]];
    if (sql.includes("INSERT INTO commerce_orders")) {
      captured.orderInsert = params;
      return [{ insertId: 700 }];
    }
    if (sql.includes("INSERT INTO commerce_order_events")) {
      captured.events.push(params);
      return [{}];
    }
    if (sql.includes("INSERT INTO commerce_inventory_reservations")) {
      captured.reservations.push(params);
      return [{}];
    }
    if (sql.includes("INSERT INTO commerce_payment_records")) {
      captured.payments.push(params);
      return [{}];
    }
    if (sql.includes("INSERT INTO commerce_refunds")) {
      captured.refunds.push(params);
      return [{}];
    }
    throw new Error(`unexpected SQL: ${sql}`);
  };
  return { conn: fakeConn(handler), captured, order, payments };
}

describe("beauty orders in unified commerce center", () => {
  it("maps paid beauty orders to confirmed with wallet totals and SB global number", async () => {
    const { conn, captured } = syncHandler();
    const id = await recordBeautyOrderInCommerce(conn, 501);
    expect(id).toBe(700);
    const params = captured.orderInsert;
    // [globalOrderNo, storeId, source, sourceOrderId, userId, status, sourceStatus, totalCny, ...]
    expect(String(params[0])).toMatch(/^SB-\d{8}-[0-9A-Z]{6}$/);
    expect(params[1]).toBe(9);
    expect(params[2]).toBe("beauty");
    expect(params[3]).toBe(501);
    expect(params[4]).toBe(77);
    expect(params[5]).toBe("confirmed");
    expect(params[6]).toBe("paid");
    expect(Number(params[7])).toBe(199);
    expect(params[8]).toBe(1);
    const items = JSON.parse(params[9]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "beauty-501-11", productKey: "beauty-red-light-aaaa", skuId: "default", priceCny: 199, qty: 1 });
    expect(Number(params[16])).toBeCloseTo(199, 2);
    expect(Number(params[17])).toBeCloseTo(13.943662, 6);
    expect(params[18]).toBe("SB2612221200001234");
    expect(params[19]).toBe("周末到店");
    // 支付幂等键按门店前缀，避免与米伴、旺咔冲突
    expect(captured.payments.map((row) => row[5])).toEqual(["wallet:beauty:501:CNY", "wallet:beauty:501:USDT"]);
    expect(captured.reservations[0].slice(1)).toEqual([9, "beauty-red-light-aaaa", "default", 1, "deducted"]);
    expect(captured.events[0].slice(0, 3)).toEqual([700, "order_synced", null]);
  });

  it("maps cancelled refunded beauty orders to cancelled and released reservations", async () => {
    const { conn, captured } = syncHandler({
      order: beautyOrder({ status: "cancelled", cancelled_at: new Date("2026-12-22T05:00:00Z") }),
      payments: [
        { id: 1, order_id: 501, asset_code: "CNY", amount: "199.00", cny_value: "199.00", refunded: 1, payment_entry_id: "9001" },
      ],
    });
    await recordBeautyOrderInCommerce(conn, 501);
    const params = captured.orderInsert;
    expect(params[5]).toBe("cancelled");
    expect(params[6]).toBe("cancelled");
    // 已退款金额不计入钱包扣款
    expect(Number(params[16])).toBe(0);
    expect(captured.payments[0][4]).toBe("refunded");
    expect(captured.refunds).toHaveLength(1);
    expect(captured.reservations[0][5]).toBe("released");
  });

  it("maps shipped and completed beauty orders to the unified status", async () => {
    const cases: Array<[string, string]> = [["shipped", "shipped"], ["completed", "delivered"]];
    for (const [status, expected] of cases) {
      const { conn, captured } = syncHandler({ order: beautyOrder({ status }) });
      await recordBeautyOrderInCommerce(conn, 501);
      expect(captured.orderInsert[5]).toBe(expected);
      expect(captured.orderInsert[6]).toBe(status);
    }
  });

  it("keeps refund requests as confirmed in the unified center while the store reviews", async () => {
    const { conn, captured } = syncHandler({
      order: beautyOrder({ status: "refund_requested", refund_reason: "临时取消", refund_requested_at: new Date("2026-12-22T04:30:00Z") }),
    });
    await recordBeautyOrderInCommerce(conn, 501);
    expect(captured.orderInsert[5]).toBe("confirmed");
    expect(captured.orderInsert[6]).toBe("refund_requested");
    // 申请处理中仍占用库存，钱包扣款仍有效
    expect(captured.reservations[0][5]).toBe("deducted");
    expect(Number(captured.orderInsert[16])).toBeCloseTo(199, 2);
  });
});
