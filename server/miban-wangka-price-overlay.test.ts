import { describe, expect, it, vi } from "vitest";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { applyWangkaSkuPrices, syncWangkaSkuPrices } from "./miban-product-basics";

const wangka = mibanLimitedProducts.find(product => product.key === "wangka-granatapet-surf-turf")!;
const herbalife = mibanLimitedProducts.find(product => product.brand !== "旺咔")!;

function executor(rows: any[] | Error) {
  return {
    execute: vi.fn(async () => {
      if (rows instanceof Error) throw rows;
      return [rows];
    }),
  };
}
function updateExecutor(affectedRows: number) {
  return { execute: vi.fn(async () => [{ affectedRows }]) };
}

describe("米伴目录叠加旺咔商品主档价格", () => {
  it("只替换旺咔品牌 SKU 的价格，其他米伴商品保持原样", async () => {
    const sku = wangka.skus[0];
    const db = executor([{ product_key: wangka.key, sku_id: sku.id, price_cny: "52.50" }]);
    const result = await applyWangkaSkuPrices(db as any, [wangka, herbalife]);

    expect(result.find(product => product.key === wangka.key)?.skus[0].priceCny).toBe(52.5);
    expect(result.find(product => product.key === herbalife.key)).toBe(herbalife);
    expect(db.execute).toHaveBeenCalledTimes(1);
    expect(String(db.execute.mock.calls[0][0])).toContain("brand_store_key = 'wangka'");
  });

  it("忽略零价、负价和缺失的旺咔 SKU，保留模板价", async () => {
    const sku = wangka.skus[0];
    const db = executor([
      { product_key: wangka.key, sku_id: sku.id, price_cny: "0" },
      { product_key: wangka.key, sku_id: "missing-sku", price_cny: "99" },
    ]);
    const result = await applyWangkaSkuPrices(db as any, [wangka]);

    expect(result.find(product => product.key === wangka.key)?.skus[0].priceCny).toBe(sku.priceCny);
  });

  it("旧库缺少旺咔商品主档时回退模板价", async () => {
    const error = Object.assign(new Error("table missing"), { code: "ER_NO_SUCH_TABLE" });
    const result = await applyWangkaSkuPrices(executor(error) as any, [wangka]);

    expect(result).toEqual([wangka]);
  });

  it("没有旺咔商品时不查询旺咔主档", async () => {
    const db = executor([]);
    const result = await applyWangkaSkuPrices(db as any, [herbalife]);

    expect(result).toEqual([herbalife]);
    expect(db.execute).not.toHaveBeenCalled();
  });
});

describe("米伴后台改价写回旺咔商品主表", () => {
  const current = {
    ...wangka,
    skus: wangka.skus.map((sku, index) => index === 0 ? { ...sku, priceCny: 52.5 } : sku),
  };

  it("售价未变化时不写旺咔主表", async () => {
    const db = executor([]);
    await syncWangkaSkuPrices(db as any, wangka, current, current.skus);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it("改售价时按旧价 CAS 写回旺咔主表", async () => {
    const db = updateExecutor(1);
    const changedPrice = current.skus.map((sku, index) => index === 0 ? { ...sku, priceCny: 50 } : sku);
    await syncWangkaSkuPrices(db as any, wangka, current, changedPrice);

    expect(db.execute).toHaveBeenCalledTimes(1);
    expect(String(db.execute.mock.calls[0][0])).toContain("UPDATE commerce_product_skus SET price_cny=?");
    expect(db.execute.mock.calls[0][1]).toEqual([50, wangka.key, current.skus[0].id, 52.5]);
  });

  it("只改参考价时不写旺咔主表", async () => {
    const db = executor([]);
    const changedMarketPrice = current.skus.map((sku, index) => index === 0 ? { ...sku, marketPriceCny: (sku.marketPriceCny ?? 0) + 1 } : sku);
    await syncWangkaSkuPrices(db as any, wangka, current, changedMarketPrice);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it("拒绝在米伴侧给旺咔商品新增规格", async () => {
    const db = updateExecutor(1);
    const addedSku = [...current.skus, { ...current.skus[0], id: "wangka-new-sku" }];
    await expect(syncWangkaSkuPrices(db as any, wangka, current, addedSku)).rejects.toThrow("旺咔商品新增规格请在旺咔后台操作");
  });

  it("旧价已被并发修改时返回冲突", async () => {
    const db = updateExecutor(0);
    const changedPrice = current.skus.map((sku, index) => index === 0 ? { ...sku, priceCny: 50 } : sku);
    await expect(syncWangkaSkuPrices(db as any, wangka, current, changedPrice)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("旺咔主档缺表时给出明确错误", async () => {
    const error = Object.assign(new Error("table missing"), { code: "ER_NO_SUCH_TABLE" });
    const changedPrice = current.skus.map((sku, index) => index === 0 ? { ...sku, priceCny: 50 } : sku);
    await expect(syncWangkaSkuPrices(executor(error) as any, wangka, current, changedPrice)).rejects.toThrow("旺咔商品主档不可用");
  });
});
