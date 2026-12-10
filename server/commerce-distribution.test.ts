import { describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  getDbConnection: vi.fn(),
  getDbTransactionConnection: vi.fn(),
}));
const accountMocks = vi.hoisted(() => ({
  creditCommerceStoreAccountInTransaction: vi.fn(async () => ({ entryId: 1, balanceAfter: "0.00", alreadyCompleted: false })),
  debitCommerceStoreAccountInTransaction: vi.fn(async () => ({ entryId: 1, balanceAfter: "0.00", alreadyCompleted: false })),
}));

vi.mock("./db", () => dbMocks);
vi.mock("./commerce-store-accounts", () => accountMocks);

import {
  listCommerceProductCommissions,
  reverseCommerceOrderDistribution,
  settleCommerceOrderDistribution,
  syncCommerceOrderAllocations,
} from "./commerce-distribution";

type Handler = (sql: string, params: any[]) => any;

function fakeConn(handler: Handler): any {
  return {
    execute: vi.fn(async (sql: string, params: any[]) => handler(sql, params)),
  };
}

function orderRow(overrides: Record<string, any> = {}): any {
  return {
    id: 88,
    store_id: 3,
    seller_store_id: 2,
    merchant_store_id: 3,
    source: "miban",
    status: "delivered",
    items_json: JSON.stringify([{
      productKey: "wangka-dog-food",
      skuId: "1kg",
      name: "旺咔狗粮",
      quantity: 1,
      unitPriceCny: 100,
      lineTotalCny: 100,
    }]),
    ...overrides,
  };
}

function syncHandler(order: any, captured: any[]): Handler {
  return (sql, params) => {
    if (sql.includes("FROM commerce_orders WHERE id=?") && sql.includes("FOR UPDATE")) return [[order]];
    if (sql.includes("SELECT brand_store_key FROM commerce_product_master")) return [[{ brand_store_key: "wangka" }]];
    if (sql.includes("SELECT id FROM commerce_stores WHERE store_key=?")) return [[{ id: 3 }]];
    if (sql.includes("SELECT price_cny FROM commerce_product_skus")) return [[{ price_cny: "100.00" }]];
    if (sql.includes("FROM commerce_agent_commission_settings")) return [[]];
    if (sql.includes("FROM commerce_agent_product_commissions")) return [[]];
    if (sql.includes("SELECT commission_rate_bps FROM commerce_product_commissions")) return [[{ commission_rate_bps: 3000 }]];
    if (sql.includes("INSERT INTO commerce_order_allocations")) {
      captured.push(params);
      return [{}];
    }
    throw new Error(`unexpected SQL: ${sql}`);
  };
}

describe("commerce distribution allocation", () => {
  it("splits a cross-store sale by the owner retail price and commission rate", async () => {
    const captured: any[] = [];
    const conn = fakeConn(syncHandler(orderRow(), captured));
    await syncCommerceOrderAllocations(conn, 88);
    expect(captured).toHaveLength(1);
    expect(captured[0]).toEqual([
      88, 2, 3, "wangka-dog-food", "1kg", "旺咔狗粮", 1,
      "100.00", "100.00", 3000, "30.00", "70.00", "100.00", "30.00",
    ]);
  });

  it("keeps the owner revenue fixed when the seller gives a discount", async () => {
    const captured: any[] = [];
    const discounted = orderRow({
      items_json: JSON.stringify([{
        productKey: "wangka-dog-food", skuId: "1kg", name: "旺咔狗粮",
        quantity: 1, unitPriceCny: 90, lineTotalCny: 90,
      }]),
    });
    const conn = fakeConn(syncHandler(discounted, captured));
    await syncCommerceOrderAllocations(conn, 88);
    expect(captured[0][11]).toBe("70.00");
    expect(captured[0][12]).toBe("90.00");
    expect(captured[0][13]).toBe("20.00");
  });

  it("does not charge commission when the owner sells its own product", async () => {
    const captured: any[] = [];
    const ownSale = orderRow({ seller_store_id: 3, source: "wangka" });
    const conn = fakeConn(syncHandler(ownSale, captured));
    await syncCommerceOrderAllocations(conn, 88);
    expect(captured[0][9]).toBe(0);
    expect(captured[0][10]).toBe("0.00");
    expect(captured[0][11]).toBe("100.00");
    expect(captured[0][13]).toBe("0.00");
  });

  it("uses the global default rate when a product has no explicit commission", async () => {
    const captured: any[] = [];
    const conn = fakeConn((sql, params) => {
      if (sql.includes("FROM commerce_orders WHERE id=?") && sql.includes("FOR UPDATE")) return [[orderRow()]];
      if (sql.includes("SELECT brand_store_key FROM commerce_product_master")) return [[{ brand_store_key: "wangka" }]];
      if (sql.includes("SELECT id FROM commerce_stores WHERE store_key=?")) return [[{ id: 3 }]];
      if (sql.includes("SELECT price_cny FROM commerce_product_skus")) return [[{ price_cny: "100.00" }]];
      if (sql.includes("FROM commerce_agent_commission_settings")) return [[]];
      if (sql.includes("FROM commerce_agent_product_commissions")) return [[]];
      if (sql.includes("SELECT commission_rate_bps FROM commerce_product_commissions")) return [[]];
      if (sql.includes("FROM commerce_distribution_settings")) return [[{ setting_value: "2500" }]];
      if (sql.includes("INSERT INTO commerce_order_allocations")) {
        captured.push(params);
        return [{}];
      }
      throw new Error(`unexpected SQL: ${sql}`);
    });
    await syncCommerceOrderAllocations(conn, 88);
    expect(captured).toHaveLength(1);
    expect(captured[0][9]).toBe(2500);
    expect(captured[0][10]).toBe("25.00");
    expect(captured[0][11]).toBe("75.00");
    expect(captured[0][13]).toBe("25.00");
  });

  it("keeps an explicit zero commission instead of falling back to the default", async () => {
    const captured: any[] = [];
    const conn = fakeConn((sql, params) => {
      if (sql.includes("FROM commerce_orders WHERE id=?") && sql.includes("FOR UPDATE")) return [[orderRow()]];
      if (sql.includes("SELECT brand_store_key FROM commerce_product_master")) return [[{ brand_store_key: "wangka" }]];
      if (sql.includes("SELECT id FROM commerce_stores WHERE store_key=?")) return [[{ id: 3 }]];
      if (sql.includes("SELECT price_cny FROM commerce_product_skus")) return [[{ price_cny: "100.00" }]];
      if (sql.includes("FROM commerce_agent_commission_settings")) return [[]];
      if (sql.includes("FROM commerce_agent_product_commissions")) return [[]];
      if (sql.includes("SELECT commission_rate_bps FROM commerce_product_commissions")) return [[{ commission_rate_bps: 0 }]];
      if (sql.includes("INSERT INTO commerce_order_allocations")) {
        captured.push(params);
        return [{}];
      }
      throw new Error(`unexpected SQL: ${sql}`);
    });
    await syncCommerceOrderAllocations(conn, 88);
    expect(captured[0][9]).toBe(0);
    expect(captured[0][10]).toBe("0.00");
    expect(captured[0][11]).toBe("100.00");
    expect(captured[0][13]).toBe("0.00");
  });

  it("uses the agent store default before product-level and platform defaults", async () => {
    const captured: any[] = [];
    const conn = fakeConn((sql, params) => {
      if (sql.includes("FROM commerce_orders WHERE id=?") && sql.includes("FOR UPDATE")) return [[orderRow()]];
      if (sql.includes("SELECT brand_store_key FROM commerce_product_master")) return [[{ brand_store_key: "wangka" }]];
      if (sql.includes("SELECT id FROM commerce_stores WHERE store_key=?")) return [[{ id: 3 }]];
      if (sql.includes("SELECT price_cny FROM commerce_product_skus")) return [[{ price_cny: "100.00" }]];
      if (sql.includes("FROM commerce_agent_commission_settings")) return [[{ commission_rate_bps: 2000 }]];
      if (sql.includes("FROM commerce_agent_product_commissions")) return [[]];
      if (sql.includes("INSERT INTO commerce_order_allocations")) {
        captured.push(params);
        return [{}];
      }
      throw new Error(`unexpected SQL: ${sql}`);
    });
    await syncCommerceOrderAllocations(conn, 88);
    expect(captured[0][9]).toBe(2000);
    expect(captured[0][10]).toBe("20.00");
    expect(captured[0][11]).toBe("80.00");
    expect(captured[0][13]).toBe("20.00");
  });

  it("uses an agent store product override before the store default", async () => {
    const captured: any[] = [];
    const conn = fakeConn((sql, params) => {
      if (sql.includes("FROM commerce_orders WHERE id=?") && sql.includes("FOR UPDATE")) return [[orderRow()]];
      if (sql.includes("SELECT brand_store_key FROM commerce_product_master")) return [[{ brand_store_key: "wangka" }]];
      if (sql.includes("SELECT id FROM commerce_stores WHERE store_key=?")) return [[{ id: 3 }]];
      if (sql.includes("SELECT price_cny FROM commerce_product_skus")) return [[{ price_cny: "100.00" }]];
      if (sql.includes("FROM commerce_agent_commission_settings")) return [[{ commission_rate_bps: 2000 }]];
      if (sql.includes("FROM commerce_agent_product_commissions")) {
        return [[{ product_key: "wangka-dog-food", commission_rate_bps: 1500 }]];
      }
      if (sql.includes("INSERT INTO commerce_order_allocations")) {
        captured.push(params);
        return [{}];
      }
      throw new Error(`unexpected SQL: ${sql}`);
    });
    await syncCommerceOrderAllocations(conn, 88);
    expect(captured[0][9]).toBe(1500);
    expect(captured[0][10]).toBe("15.00");
    expect(captured[0][11]).toBe("85.00");
    expect(captured[0][13]).toBe("15.00");
  });
});

describe("commerce product commission settings", () => {
  it("reports the global default when no product-level override exists", async () => {
    dbMocks.getDbConnection.mockResolvedValue({
      execute: vi.fn(async (sql: string) => {
        if (sql.includes("information_schema.columns")) return [[{ COLUMN_NAME: "seller_store_id" }]];
        if (sql.includes("CREATE TABLE")) return [{}];
        if (sql.includes("SELECT brand_store_key FROM commerce_product_master")) return [[{ brand_store_key: "wangka" }]];
        if (sql.includes("SELECT id FROM commerce_stores WHERE store_key=?")) return [[{ id: 3 }]];
        if (sql.includes("SELECT sku_id, commission_rate_bps FROM commerce_product_commissions")) return [[]];
        if (sql.includes("FROM commerce_distribution_settings")) return [[{ setting_value: "2500" }]];
        return [{}];
      }),
      end: vi.fn(async () => undefined),
    });
    const result = await listCommerceProductCommissions("wangka-dog-food");
    expect(result.defaultCommissionRateBps).toBe(2500);
    expect(result.effectiveCommissionRateBps).toBe(2500);
    expect(result.isDefault).toBe(true);
  });

  it("reports a product-level override as the effective rate", async () => {
    dbMocks.getDbConnection.mockResolvedValue({
      execute: vi.fn(async (sql: string) => {
        if (sql.includes("information_schema.columns")) return [[{ COLUMN_NAME: "seller_store_id" }]];
        if (sql.includes("CREATE TABLE")) return [{}];
        if (sql.includes("SELECT brand_store_key FROM commerce_product_master")) return [[{ brand_store_key: "wangka" }]];
        if (sql.includes("SELECT id FROM commerce_stores WHERE store_key=?")) return [[{ id: 3 }]];
        if (sql.includes("SELECT sku_id, commission_rate_bps FROM commerce_product_commissions")) {
          return [[{ sku_id: "", commission_rate_bps: 3000 }]];
        }
        if (sql.includes("FROM commerce_distribution_settings")) return [[{ setting_value: "2500" }]];
        return [{}];
      }),
      end: vi.fn(async () => undefined),
    });
    const result = await listCommerceProductCommissions("wangka-dog-food");
    expect(result.defaultCommissionRateBps).toBe(2500);
    expect(result.effectiveCommissionRateBps).toBe(3000);
    expect(result.isDefault).toBe(false);
  });
});

describe("commerce distribution settlement", () => {
  it("credits the merchant and seller accounts once and marks lines settled", async () => {
    accountMocks.creditCommerceStoreAccountInTransaction.mockClear();
    dbMocks.getDbConnection.mockResolvedValue({
      execute: vi.fn(async (sql: string) => {
        if (sql.includes("information_schema.columns")) return [[{ COLUMN_NAME: "seller_store_id" }]];
        return [{}];
      }),
      end: vi.fn(async () => undefined),
    });
    const tx = fakeConn((sql) => {
      if (sql.includes("FROM commerce_orders WHERE id=?") && sql.includes("FOR UPDATE")) return [[orderRow()]];
      if (sql.includes("FROM commerce_order_allocations WHERE commerce_order_id=? AND status='pending'")) {
        return [[{
          id: 7, merchant_store_id: 3, seller_store_id: 2,
          merchant_net_cny: "70.00", seller_net_cny: "30.00",
        }]];
      }
      if (sql.startsWith("UPDATE commerce_order_allocations SET status='settled'")) return [{}];
      if (sql.includes("INSERT INTO commerce_order_allocations")) return [{}];
      if (sql.includes("SELECT brand_store_key FROM commerce_product_master")) return [[{ brand_store_key: "wangka" }]];
      if (sql.includes("SELECT id FROM commerce_stores WHERE store_key=?")) return [[{ id: 3 }]];
      if (sql.includes("SELECT price_cny FROM commerce_product_skus")) return [[{ price_cny: "100.00" }]];
      if (sql.includes("FROM commerce_agent_commission_settings")) return [[]];
      if (sql.includes("FROM commerce_agent_product_commissions")) return [[]];
      if (sql.includes("SELECT commission_rate_bps FROM commerce_product_commissions")) return [[{ commission_rate_bps: 3000 }]];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    tx.beginTransaction = vi.fn(async () => undefined);
    tx.commit = vi.fn(async () => undefined);
    tx.rollback = vi.fn(async () => undefined);
    tx.release = vi.fn();
    dbMocks.getDbTransactionConnection.mockResolvedValueOnce(tx);

    const result = await settleCommerceOrderDistribution(88);
    expect(result).toEqual({ orderId: 88, settledLines: 1, merchantTotal: 70, sellerTotal: 30 });
    expect(accountMocks.creditCommerceStoreAccountInTransaction).toHaveBeenCalledTimes(2);
    expect(accountMocks.creditCommerceStoreAccountInTransaction).toHaveBeenNthCalledWith(1, tx, expect.objectContaining({
      storeId: 3, amount: "70.00", requestId: "alloc-m-88-7",
    }));
    expect(accountMocks.creditCommerceStoreAccountInTransaction).toHaveBeenNthCalledWith(2, tx, expect.objectContaining({
      storeId: 2, amount: "30.00", requestId: "alloc-s-88-7",
    }));
    expect(tx.commit).toHaveBeenCalledTimes(1);
  });
});

describe("commerce distribution reversal", () => {
  it("debits settled merchant and seller accounts once and marks lines reversed", async () => {
    accountMocks.debitCommerceStoreAccountInTransaction.mockClear();
    accountMocks.creditCommerceStoreAccountInTransaction.mockClear();
    dbMocks.getDbConnection.mockResolvedValue({
      execute: vi.fn(async (sql: string) => {
        if (sql.includes("information_schema.columns")) return [[{ COLUMN_NAME: "reversed_at" }]];
        return [{}];
      }),
      end: vi.fn(async () => undefined),
    });
    const tx = fakeConn((sql) => {
      if (sql.includes("FROM commerce_orders WHERE id=?") && sql.includes("FOR UPDATE")) return [[orderRow()]];
      if (sql.includes("FROM commerce_order_allocations WHERE commerce_order_id=? AND status='settled'")) {
        return [[{
          id: 7, merchant_store_id: 3, seller_store_id: 2,
          merchant_net_cny: "70.00", seller_net_cny: "30.00",
        }]];
      }
      if (sql.startsWith("UPDATE commerce_order_allocations SET status='reversed'")) return [{}];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    tx.beginTransaction = vi.fn(async () => undefined);
    tx.commit = vi.fn(async () => undefined);
    tx.rollback = vi.fn(async () => undefined);
    tx.release = vi.fn();
    dbMocks.getDbTransactionConnection.mockResolvedValueOnce(tx);

    const result = await reverseCommerceOrderDistribution(88, "买家退款");
    expect(result).toEqual({ orderId: 88, reversedLines: 1, merchantTotal: -70, sellerTotal: -30 });
    expect(accountMocks.debitCommerceStoreAccountInTransaction).toHaveBeenCalledTimes(2);
    expect(accountMocks.debitCommerceStoreAccountInTransaction).toHaveBeenNthCalledWith(1, tx, expect.objectContaining({
      storeId: 3, amount: "70.00", requestId: "alloc-m-rev-88-7", allowNegative: true,
    }));
    expect(accountMocks.debitCommerceStoreAccountInTransaction).toHaveBeenNthCalledWith(2, tx, expect.objectContaining({
      storeId: 2, amount: "30.00", requestId: "alloc-s-rev-88-7", allowNegative: true,
    }));
    expect(tx.commit).toHaveBeenCalledTimes(1);
  });

  it("returns no changes when the order has no settled allocation", async () => {
    accountMocks.debitCommerceStoreAccountInTransaction.mockClear();
    dbMocks.getDbConnection.mockResolvedValue({
      execute: vi.fn(async (sql: string) => {
        if (sql.includes("information_schema.columns")) return [[{ COLUMN_NAME: "reversed_at" }]];
        return [{}];
      }),
      end: vi.fn(async () => undefined),
    });
    const tx = fakeConn((sql) => {
      if (sql.includes("FROM commerce_orders WHERE id=?") && sql.includes("FOR UPDATE")) return [[orderRow({ status: "cancelled" })]];
      if (sql.includes("FROM commerce_order_allocations WHERE commerce_order_id=? AND status='settled'")) return [[]];
      throw new Error(`unexpected SQL: ${sql}`);
    });
    tx.beginTransaction = vi.fn(async () => undefined);
    tx.commit = vi.fn(async () => undefined);
    tx.rollback = vi.fn(async () => undefined);
    tx.release = vi.fn();
    dbMocks.getDbTransactionConnection.mockResolvedValueOnce(tx);

    await expect(reverseCommerceOrderDistribution(88)).resolves.toEqual({
      orderId: 88, reversedLines: 0, merchantTotal: 0, sellerTotal: 0,
    });
    expect(accountMocks.debitCommerceStoreAccountInTransaction).not.toHaveBeenCalled();
  });
});
