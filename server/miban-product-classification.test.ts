import { describe, expect, it } from "vitest";
import {
  ensureClassificationTables,
  readClassificationOverrides,
  readClassificationTaxonomy,
  saveClassificationDimension,
  saveClassificationOption,
} from "./miban-product-classification";

class FakeConnection {
  calls: Array<{ sql: string; values?: unknown[] }> = [];

  constructor(private rows: { dimensions?: unknown[]; options?: unknown[]; modes?: unknown[]; tags?: unknown[] } = {}) {}

  async execute(sql: string, values?: unknown[]): Promise<[unknown, unknown]> {
    this.calls.push({ sql, values });
    if (sql.includes("FROM miban_product_classification_dimensions")) {
      return [this.rows.dimensions ?? [], []];
    }
    if (sql.includes("FROM miban_product_classification_options")) {
      return [this.rows.options ?? [], []];
    }
    if (sql.includes("FROM miban_product_classification_modes")) {
      return [this.rows.modes ?? [], []];
    }
    if (sql.includes("FROM miban_product_classification_tags")) {
      return [this.rows.tags ?? [], []];
    }
    return [[], []];
  }
}

describe("米伴产品分类管理服务", () => {
  it("幂等创建四张表并写入内置维度与选项种子", async () => {
    const conn = new FakeConnection();
    await ensureClassificationTables(conn);
    const creates = conn.calls.filter(call => call.sql.startsWith("CREATE TABLE IF NOT EXISTS"));
    expect(creates.map(call => call.sql.match(/miban_[a-z_]+/)?.[0])).toEqual([
      "miban_product_classification_dimensions",
      "miban_product_classification_options",
      "miban_product_classification_modes",
      "miban_product_classification_tags",
    ]);
    expect(conn.calls.some(call => call.sql.includes("INSERT IGNORE INTO miban_product_classification_dimensions"))).toBe(true);
    expect(conn.calls.some(call => call.sql.includes("INSERT IGNORE INTO miban_product_classification_options"))).toBe(true);
    expect(conn.calls.some(call => call.values?.[0] === "nutrition")).toBe(true);
    expect(conn.calls.some(call => call.values?.[0] === "nutrition" && call.values?.[1] === "protein")).toBe(true);
    expect(conn.calls.length).toBeGreaterThan(40);
  });

  it("读取启用维度与选项，并保留后台需要的隐藏选项标记", async () => {
    const conn = new FakeConnection({
      dimensions: [{ dimension_key: "brand", label: "品牌", sort_order: 0 }],
      options: [
        { dimension_key: "brand", option_key: "guizhou", label: "贵州精选", is_active: 1 },
        { dimension_key: "brand", option_key: "old", label: "旧品牌", is_active: 0 },
        { dimension_key: "unknown", option_key: "x", label: "忽略", is_active: 1 },
      ],
    });
    const taxonomy = await readClassificationTaxonomy(conn, true);
    expect(taxonomy.dimensions).toHaveLength(1);
    expect(taxonomy.dimensions[0].options).toEqual([
      { key: "guizhou", label: "贵州精选", isActive: true },
      { key: "old", label: "旧品牌", isActive: false },
    ]);
    expect(conn.calls[0].sql).not.toContain("WHERE is_active = 1");
  });

  it("读取后台新增的任意维度，而不是只认固定五维", async () => {
    const conn = new FakeConnection({
      dimensions: [
        { dimension_key: "brand", label: "品牌", sort_order: 0, is_active: 1 },
        { dimension_key: "custom-efficacy", label: "功效", sort_order: 9, is_active: 1 },
      ],
      options: [
        { dimension_key: "custom-efficacy", option_key: "sleep", label: "助眠", is_active: 1 },
      ],
    });
    const taxonomy = await readClassificationTaxonomy(conn, true);
    expect(taxonomy.dimensions.map(dimension => dimension.key)).toContain("custom-efficacy");
    expect(taxonomy.dimensions.find(dimension => dimension.key === "custom-efficacy")?.label).toBe("功效");
    expect(taxonomy.dimensions.find(dimension => dimension.key === "custom-efficacy")?.options).toEqual([
      { key: "sleep", label: "助眠", isActive: true },
    ]);
  });

  it("公开 taxonomy 只读取启用维度与选项", async () => {
    const conn = new FakeConnection();
    await readClassificationTaxonomy(conn);
    expect(conn.calls[0].sql).toContain("WHERE is_active = 1");
    expect(conn.calls[1].sql).toContain("WHERE is_active = 1");
  });

  it("按商品聚合自动/手动模式与手动标签", async () => {
    const conn = new FakeConnection({
      modes: [
        { product_key: "p1", dimension_key: "category", mode: "manual" },
        { product_key: "p1", dimension_key: "brand", mode: "auto" },
        { product_key: "p1", dimension_key: "bad key", mode: "manual" },
      ],
      tags: [
        { product_key: "p1", dimension_key: "category", option_key: "食品" },
        { product_key: "p1", dimension_key: "category", option_key: "营养保健" },
        { product_key: "p1", dimension_key: "bad key", option_key: "忽略" },
      ],
    });
    const overrides = await readClassificationOverrides(conn);
    expect(overrides.get("p1")?.modes.category).toBe("manual");
    expect(overrides.get("p1")?.modes.brand).toBe("auto");
    expect(overrides.get("p1")?.tags.category).toEqual(["食品", "营养保健"]);
    expect(overrides.get("p1")?.tags["bad key"]).toBeUndefined();
  });

  it("新增或修改选项时生成稳定键并写入排序与启停状态", async () => {
    const conn = new FakeConnection({ dimensions: [{ dimension_key: "category" }] });
    const created = await saveClassificationOption(conn, {
      dimensionKey: "category",
      label: "  广西特产  ",
      sortOrder: 8,
    }, "admin-1");
    expect(created.label).toBe("广西特产");
    expect(created.key).toMatch(/^custom-[a-f0-9]{10}$/);
    const insert = conn.calls.find(call => call.sql.includes("INSERT INTO miban_product_classification_options"))!;
    expect(insert.sql).toContain("ON DUPLICATE KEY UPDATE");
    expect(insert.values).toEqual(["category", created.key, "广西特产", 8, 1, "admin-1"]);
  });

  it("可隐藏已有选项并修改维度排序，不误删历史标签", async () => {
    const conn = new FakeConnection({ dimensions: [{ dimension_key: "brand" }] });
    await saveClassificationOption(conn, {
      dimensionKey: "brand",
      optionKey: "spain",
      label: "西班牙精选",
      sortOrder: 1,
      isActive: false,
    }, "admin-1");
    const optionInsert = conn.calls.find(call => call.sql.includes("INSERT INTO miban_product_classification_options"))!;
    expect(optionInsert.values).toEqual(["brand", "spain", "西班牙精选", 1, 0, "admin-1"]);

    await saveClassificationDimension(conn, {
      dimensionKey: "category",
      label: "商品品类",
      isActive: false,
    }, "admin-1");
    const dimensionUpdate = conn.calls.find(call => call.sql.includes("INSERT INTO miban_product_classification_dimensions"))!;
    expect(dimensionUpdate.sql).toContain("ON DUPLICATE KEY UPDATE");
    expect(dimensionUpdate.values).toEqual(["category", "商品品类", 100, 0, "admin-1"]);
  });

  it("新增自定义维度时自动生成稳定键，并可继续添加选项", async () => {
    const conn = new FakeConnection({ dimensions: [{ dimension_key: "custom-efficacy" }] });
    const created = await saveClassificationDimension(conn, {
      label: "功效",
      sortOrder: 9,
    }, "admin-1");
    expect(created.key).toMatch(/^custom-[a-f0-9]{10}$/);
    expect(created.label).toBe("功效");
    expect(conn.calls[0].values).toEqual([created.key, "功效", 9, 1, "admin-1"]);

    const option = await saveClassificationOption(conn, {
      dimensionKey: "custom-efficacy",
      label: "助眠",
      sortOrder: 0,
    }, "admin-1");
    expect(option.label).toBe("助眠");
    expect(conn.calls.some(call => call.sql.includes("SELECT dimension_key FROM miban_product_classification_dimensions"))).toBe(true);
  });
});
