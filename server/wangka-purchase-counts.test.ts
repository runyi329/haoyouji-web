import { describe, expect, it, vi } from "vitest";
import { readWangkaPurchaseCounts } from "./wangka-purchase-counts";

function connection(overrides: { wangka?: any[]; miban?: any[] } = {}) {
  return {
    execute: vi.fn(async (sql: string) => {
      if (sql.includes("FROM wangka_order_items")) {
        return [overrides.wangka ?? []];
      }
      if (sql.includes("FROM miban_orders")) {
        return [overrides.miban ?? []];
      }
      throw new Error(`unexpected SQL: ${sql}`);
    }),
  };
}

describe("旺咔用户购买次数", () => {
  it("统计已付款旺咔订单，并把米伴渠道的旺咔商品按订单合并", async () => {
    const db = connection({
      wangka: [
        { product_key: "wangka-a", purchase_count: 2 },
        { product_key: "wangka-b", purchase_count: 1 },
      ],
      miban: [
        {
          id: 11,
          ingredients: JSON.stringify([
            { productKey: "wangka-a" },
            { productKey: "wangka-a" },
            { productKey: "wangka-c" },
          ]),
        },
        { id: 12, ingredients: [{ productKey: "wangka-a" }] },
        { id: 13, ingredients: JSON.stringify([{ productKey: "herbalife-a" }]) },
        { id: 14, ingredients: "not-json" },
      ],
    });

    const counts = await readWangkaPurchaseCounts(db, 7);

    expect(counts.get("wangka-a")).toBe(4);
    expect(counts.get("wangka-b")).toBe(1);
    expect(counts.get("wangka-c")).toBe(1);
    expect(counts.get("herbalife-a")).toBeUndefined();
    expect(db.execute).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("FROM wangka_order_items"),
      [7, "paid", "refund_requested", "shipped", "completed"]
    );
    expect(db.execute).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("JSON_SEARCH(ingredients, 'one', 'wangka-%')"),
      [7, "confirmed", "packing", "shipped", "delivered"]
    );
  });

  it("未登录用户不查询数据库", async () => {
    const db = connection();
    await expect(readWangkaPurchaseCounts(db, 0)).resolves.toEqual(new Map());
    await expect(readWangkaPurchaseCounts(db, -1)).resolves.toEqual(new Map());
    expect(db.execute).not.toHaveBeenCalled();
  });

  it("坏数据不会阻断商品列表，合法行仍能计数", async () => {
    const db = connection({
      wangka: [{ product_key: "", purchase_count: 3 }, { product_key: "wangka-a", purchase_count: "2" }],
      miban: [
        { id: 21, ingredients: "{broken" },
        { id: 22, ingredients: JSON.stringify({ productKey: "wangka-a" }) },
        { id: 23, ingredients: [{ product_key: "wangka-d" }] },
      ],
    });

    const counts = await readWangkaPurchaseCounts(db, 9);

    expect(counts.get("wangka-a")).toBe(2);
    expect(counts.get("wangka-d")).toBe(1);
    expect(counts.size).toBe(2);
  });
});
