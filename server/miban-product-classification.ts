import { createHash } from "node:crypto";
import {
  MIBAN_CLASSIFICATION_DIMENSIONS,
  type MibanClassificationTags,
} from "../shared/miban-product-classification";
import {
  getMibanProductAutoTags,
  MIBAN_PRODUCT_SEARCH_INDEX,
} from "../shared/miban-limited-product-search";
import type { LimitedProduct } from "../shared/miban-limited-products";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";

export interface ClassificationConnection {
  execute(sql: string, values?: unknown[]): Promise<[unknown, unknown]>;
  beginTransaction?(): Promise<void>;
  commit?(): Promise<void>;
  rollback?(): Promise<void>;
}

export type ClassificationMode = "auto" | "manual";
export type ClassificationModes = Record<string, ClassificationMode>;

export type ClassificationTaxonomy = {
  dimensions: Array<{
    key: string;
    label: string;
    sortOrder: number;
    isActive: boolean;
    options: Array<{ key: string; label: string; isActive: boolean }>;
  }>;
};

export type ClassificationOverride = {
  modes: Record<string, ClassificationMode>;
  tags: Record<string, string[]>;
};

export type ClassificationAdminProduct = {
  key: string;
  title: string;
  brand: string;
  category: string;
  image: string;
  autoTags: MibanClassificationTags;
  manualTags: MibanClassificationTags;
  modes: ClassificationModes;
  effectiveTags: MibanClassificationTags;
};

const DIMENSION_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;

function isDimensionKey(value: string): boolean {
  return DIMENSION_KEY_PATTERN.test(value);
}

const createDimensionsTable = `CREATE TABLE IF NOT EXISTS miban_product_classification_dimensions (
  dimension_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  label VARCHAR(32) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (dimension_key)
) ENGINE=InnoDB`;

const createOptionsTable = `CREATE TABLE IF NOT EXISTS miban_product_classification_options (
  dimension_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  option_key VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  label VARCHAR(64) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (dimension_key, option_key)
) ENGINE=InnoDB`;

const createModesTable = `CREATE TABLE IF NOT EXISTS miban_product_classification_modes (
  product_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  dimension_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  mode ENUM('auto','manual') NOT NULL DEFAULT 'auto',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (product_key, dimension_key)
) ENGINE=InnoDB`;

const createTagsTable = `CREATE TABLE IF NOT EXISTS miban_product_classification_tags (
  product_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  dimension_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  option_key VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (product_key, dimension_key, option_key)
) ENGINE=InnoDB`;

export async function ensureClassificationTables(
  connection: ClassificationConnection
): Promise<void> {
  await connection.execute(createDimensionsTable);
  await connection.execute(createOptionsTable);
  await connection.execute(createModesTable);
  await connection.execute(createTagsTable);

  for (const dimension of MIBAN_CLASSIFICATION_DIMENSIONS) {
    await connection.execute(
      `INSERT IGNORE INTO miban_product_classification_dimensions
       (dimension_key, label, sort_order, is_active, updated_by)
       VALUES (?, ?, ?, 1, '')`,
      [dimension.key, dimension.label, dimension.sortOrder]
    );
    for (let index = 0; index < dimension.options.length; index += 1) {
      const option = dimension.options[index];
      await connection.execute(
        `INSERT IGNORE INTO miban_product_classification_options
         (dimension_key, option_key, label, sort_order, is_active, updated_by)
         VALUES (?, ?, ?, ?, 1, '')`,
        [dimension.key, option.key, option.label, index]
      );
    }
  }
}

function rowsOf<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export async function readClassificationTaxonomy(
  connection: ClassificationConnection,
  includeInactive = false
): Promise<ClassificationTaxonomy> {
  const [dimensionRows] = await connection.execute(
    `SELECT dimension_key, label, sort_order, is_active
     FROM miban_product_classification_dimensions
     ${includeInactive ? "" : "WHERE is_active = 1"}
     ORDER BY sort_order, dimension_key`
  );
  const [optionRows] = await connection.execute(
    `SELECT dimension_key, option_key, label, is_active
     FROM miban_product_classification_options
     ${includeInactive ? "" : "WHERE is_active = 1"}
     ORDER BY dimension_key, sort_order, label`
  );
  if (!Array.isArray(dimensionRows) || !Array.isArray(optionRows)) {
    throw new Error("Invalid classification taxonomy rows");
  }
  const options = new Map<string, Array<{ key: string; label: string; isActive: boolean }>>();
  for (const row of rowsOf<{
    dimension_key: string;
    option_key: string;
    label: string;
    is_active: number | boolean;
  }>(optionRows)) {
    if (!isDimensionKey(row.dimension_key)) continue;
    const list = options.get(row.dimension_key) ?? [];
    list.push({ key: row.option_key, label: row.label, isActive: Boolean(Number(row.is_active)) });
    options.set(row.dimension_key, list);
  }
  return {
    dimensions: rowsOf<{
      dimension_key: string;
      label: string;
      sort_order: number;
      is_active: number | boolean;
    }>(dimensionRows)
      .filter(row => isDimensionKey(row.dimension_key))
      .map(row => ({
        key: row.dimension_key,
        label: row.label,
        sortOrder: Number(row.sort_order),
        isActive: Boolean(Number(row.is_active)),
        options: options.get(row.dimension_key) ?? [],
      })),
  };
}

export async function readClassificationOverrides(
  connection: ClassificationConnection
): Promise<Map<string, ClassificationOverride>> {
  const [modeRows] = await connection.execute(
    `SELECT product_key, dimension_key, mode FROM miban_product_classification_modes`
  );
  const [tagRows] = await connection.execute(
    `SELECT product_key, dimension_key, option_key FROM miban_product_classification_tags`
  );
  if (!Array.isArray(modeRows) || !Array.isArray(tagRows)) {
    throw new Error("Invalid classification override rows");
  }
  const result = new Map<string, ClassificationOverride>();
  const get = (productKey: string) => {
    let entry = result.get(productKey);
    if (!entry) {
      entry = { modes: {}, tags: {} };
      result.set(productKey, entry);
    }
    return entry;
  };
  for (const row of rowsOf<{ product_key: string; dimension_key: string; mode: string }>(modeRows)) {
    if (!isDimensionKey(row.dimension_key)) continue;
    const entry = get(row.product_key);
    entry.modes[row.dimension_key] = row.mode === "manual" ? "manual" : "auto";
  }
  for (const row of rowsOf<{ product_key: string; dimension_key: string; option_key: string }>(tagRows)) {
    if (!isDimensionKey(row.dimension_key)) continue;
    const entry = get(row.product_key);
    entry.tags[row.dimension_key] = [...(entry.tags[row.dimension_key] ?? []), row.option_key];
  }
  return result;
}

function cloneTags(tags: MibanClassificationTags): MibanClassificationTags {
  return Object.fromEntries(
    Object.entries(tags).map(([key, values]) => [key, [...values]])
  );
}

function taxonomyKeys(taxonomy?: ClassificationTaxonomy): string[] {
  return taxonomy?.dimensions.map(dimension => dimension.key) ?? [];
}

function ensureAutoTags(
  autoTags: MibanClassificationTags,
  taxonomy?: ClassificationTaxonomy
): MibanClassificationTags {
  const result = cloneTags(autoTags);
  for (const key of taxonomyKeys(taxonomy)) {
    if (!result[key]) result[key] = [];
  }
  return result;
}

function effectiveTags(
  autoTags: MibanClassificationTags,
  override: ClassificationOverride | undefined,
  taxonomy?: ClassificationTaxonomy
): { modes: ClassificationModes; manualTags: MibanClassificationTags; effective: MibanClassificationTags } {
  const auto = ensureAutoTags(autoTags, taxonomy);
  const keys = new Set([
    ...Object.keys(auto),
    ...taxonomyKeys(taxonomy),
    ...Object.keys(override?.modes ?? {}),
    ...Object.keys(override?.tags ?? {}),
  ]);
  const modes: ClassificationModes = {};
  const manualTags: MibanClassificationTags = {};
  const effective: MibanClassificationTags = {};
  for (const key of keys) {
    if (!isDimensionKey(key)) continue;
    modes[key] = override?.modes[key] === "manual" ? "manual" : "auto";
    // 首次切换到手动时以系统底稿为起点；已保存的手动空集合仍保持为空。
    manualTags[key] = modes[key] === "manual"
      ? [...(override?.tags[key] ?? [])]
      : [...(auto[key] ?? [])];
    effective[key] = modes[key] === "manual"
      ? [...manualTags[key]]
      : [...(auto[key] ?? [])];
  }
  return { modes, manualTags, effective };
}

function filterActiveTags(
  tags: MibanClassificationTags,
  taxonomy: ClassificationTaxonomy
): MibanClassificationTags {
  const result: MibanClassificationTags = {};
  for (const dimension of taxonomy.dimensions) {
    const active = new Set(
      dimension.options.filter(option => option.isActive).map(option => option.key)
    );
    result[dimension.key] = (tags[dimension.key] ?? []).filter(value => active.has(value));
  }
  return result;
}

const MOUTAI_AUTO_TAGS: MibanClassificationTags = {
  brand: ["guizhou"],
  category: ["酒水"],
  nutrition: [],
  origin: ["中国"],
  use: ["送礼", "自用"],
  price: ["1000元以上"],
};

function buildMoutaiAdminProduct(
  override: ClassificationOverride | undefined,
  taxonomy: ClassificationTaxonomy
): ClassificationAdminProduct {
  const autoTags = ensureAutoTags(MOUTAI_AUTO_TAGS, taxonomy);
  const { modes, manualTags, effective } = effectiveTags(autoTags, override, taxonomy);
  return {
    key: "moutai-feitian",
    title: "飞天茅台",
    brand: "贵州茅台",
    category: "白酒",
    image: MIBAN_PRODUCT_SEARCH_INDEX.find(item => item.key === "moutai-feitian")?.image ?? "",
    autoTags,
    manualTags,
    modes,
    effectiveTags: filterActiveTags(effective, taxonomy),
  };
}

export async function readClassificationAdminCatalog(
  connection: ClassificationConnection
): Promise<{ taxonomy: ClassificationTaxonomy; products: ClassificationAdminProduct[] }> {
  const [taxonomy, overrides, products] = await Promise.all([
    readClassificationTaxonomy(connection, true),
    readClassificationOverrides(connection),
    getResolvedMibanLimitedProducts(connection as any),
  ]);
  const rows = products.map(product => {
    const autoTags = ensureAutoTags(getMibanProductAutoTags(product), taxonomy);
    const { modes, manualTags, effective } = effectiveTags(
      autoTags,
      overrides.get(product.key),
      taxonomy
    );
    return {
      key: product.key,
      title: product.card.title,
      brand: product.brand,
      category: product.category,
      image: product.card.image || product.detail.productImage || product.skus[0]?.image || "",
      autoTags,
      manualTags,
      modes,
      effectiveTags: filterActiveTags(effective, taxonomy),
    };
  });
  rows.push(buildMoutaiAdminProduct(overrides.get("moutai-feitian"), taxonomy));
  rows.sort((left, right) => left.title.localeCompare(right.title, "zh-CN"));
  return { taxonomy, products: rows };
}

export async function readPublicClassificationTags(
  connection: ClassificationConnection
): Promise<Array<{ productKey: string; tags: MibanClassificationTags }>> {
  const [taxonomy, overrides, products] = await Promise.all([
    readClassificationTaxonomy(connection),
    readClassificationOverrides(connection),
    getResolvedMibanLimitedProducts(connection as any),
  ]);
  const visibleKeys = new Set(MIBAN_PRODUCT_SEARCH_INDEX.map(item => item.key));
  const rows = products
    .filter(product => visibleKeys.has(product.key))
    .map(product => {
      const autoTags = ensureAutoTags(getMibanProductAutoTags(product), taxonomy);
      const { effective } = effectiveTags(autoTags, overrides.get(product.key), taxonomy);
      return {
        productKey: product.key,
        tags: filterActiveTags(effective, taxonomy),
      };
    });
  const moutai = buildMoutaiAdminProduct(overrides.get("moutai-feitian"), taxonomy);
  rows.push({ productKey: "moutai-feitian", tags: moutai.effectiveTags });
  return rows;
}

export type SaveClassificationInput = {
  productKey: string;
  dimensions: Array<{
    dimensionKey: string;
    mode: ClassificationMode;
    tags: string[];
  }>;
};

export async function saveProductClassification(
  connection: ClassificationConnection,
  input: SaveClassificationInput,
  actor: string
): Promise<ClassificationAdminProduct> {
  const [taxonomy, overrides, products] = await Promise.all([
    readClassificationTaxonomy(connection),
    readClassificationOverrides(connection),
    getResolvedMibanLimitedProducts(connection as any),
  ]);
  const product = products.find(item => item.key === input.productKey);
  if (!product && input.productKey !== "moutai-feitian") {
    throw new Error("商品不存在或不可归类");
  }
  const dimensions = new Map(taxonomy.dimensions.map(dimension => [dimension.key, dimension]));
  for (const dimension of input.dimensions) {
    if (!isDimensionKey(dimension.dimensionKey)) {
      throw new Error("分类维度无效");
    }
    const target = dimensions.get(dimension.dimensionKey);
    if (!target) throw new Error("分类维度未启用");
    const allowed = new Set(
      target.options.filter(option => option.isActive).map(option => option.key)
    );
    for (const tag of dimension.tags) {
      if (!allowed.has(tag)) throw new Error("分类选项无效");
    }
  }

  const run = async () => {
    for (const dimension of input.dimensions) {
      await connection.execute(
        `INSERT INTO miban_product_classification_modes
         (product_key, dimension_key, mode, updated_by)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE mode = VALUES(mode), updated_by = VALUES(updated_by)`,
        [input.productKey, dimension.dimensionKey, dimension.mode, actor]
      );
      await connection.execute(
        `DELETE FROM miban_product_classification_tags
         WHERE product_key = ? AND dimension_key = ?`,
        [input.productKey, dimension.dimensionKey]
      );
      if (dimension.mode === "manual") {
        for (const tag of Array.from(new Set(dimension.tags))) {
          await connection.execute(
            `INSERT INTO miban_product_classification_tags
             (product_key, dimension_key, option_key, updated_by)
             VALUES (?, ?, ?, ?)`,
            [input.productKey, dimension.dimensionKey, tag, actor]
          );
        }
      }
    }
  };

  if (connection.beginTransaction && connection.commit && connection.rollback) {
    await connection.beginTransaction();
    try {
      await run();
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } else {
    await run();
  }

  const nextOverrides = await readClassificationOverrides(connection);
  if (product) {
    const autoTags = ensureAutoTags(getMibanProductAutoTags(product), taxonomy);
    const { modes, manualTags, effective } = effectiveTags(
      autoTags,
      nextOverrides.get(product.key),
      taxonomy
    );
    return {
      key: product.key,
      title: product.card.title,
      brand: product.brand,
      category: product.category,
      image: product.card.image || product.detail.productImage || product.skus[0]?.image || "",
      autoTags,
      manualTags,
      modes,
      effectiveTags: filterActiveTags(effective, taxonomy),
    };
  }
  return buildMoutaiAdminProduct(nextOverrides.get(input.productKey), taxonomy);
}

export type SaveClassificationBatchInput = {
  dimensionKey: string;
  items: Array<{
    productKey: string;
    tags: string[];
  }>;
};

/**
 * 按分类批量点亮：同一维度下把一批商品设置为手动标签。
 * 调用方传入每个商品该维度的完整标签，避免只点亮一个选项时误删其他标签。
 */
export async function saveClassificationBatch(
  connection: ClassificationConnection,
  input: SaveClassificationBatchInput,
  actor: string
): Promise<{ updated: number }> {
  if (!isDimensionKey(input.dimensionKey)) throw new Error("分类维度无效");
  if (input.items.length === 0) return { updated: 0 };
  const [taxonomy, products] = await Promise.all([
    readClassificationTaxonomy(connection),
    getResolvedMibanLimitedProducts(connection as any),
  ]);
  const dimension = taxonomy.dimensions.find(item => item.key === input.dimensionKey);
  if (!dimension) throw new Error("分类维度未启用");
  const allowed = new Set(
    dimension.options.filter(option => option.isActive).map(option => option.key)
  );
  const validProducts = new Set(products.map(product => product.key));
  validProducts.add("moutai-feitian");
  const seenProducts = new Set<string>();
  for (const item of input.items) {
    if (!validProducts.has(item.productKey)) throw new Error("商品不存在或不可归类");
    if (seenProducts.has(item.productKey)) throw new Error("同一商品不能重复提交");
    seenProducts.add(item.productKey);
    for (const tag of item.tags) {
      if (!allowed.has(tag)) throw new Error("分类选项无效");
    }
  }

  const run = async () => {
    for (const item of input.items) {
      await connection.execute(
        `INSERT INTO miban_product_classification_modes
         (product_key, dimension_key, mode, updated_by)
         VALUES (?, ?, 'manual', ?)
         ON DUPLICATE KEY UPDATE mode = 'manual', updated_by = VALUES(updated_by)`,
        [item.productKey, input.dimensionKey, actor]
      );
      await connection.execute(
        `DELETE FROM miban_product_classification_tags
         WHERE product_key = ? AND dimension_key = ?`,
        [item.productKey, input.dimensionKey]
      );
      for (const tag of Array.from(new Set(item.tags))) {
        await connection.execute(
          `INSERT INTO miban_product_classification_tags
           (product_key, dimension_key, option_key, updated_by)
           VALUES (?, ?, ?, ?)`,
          [item.productKey, input.dimensionKey, tag, actor]
        );
      }
    }
  };

  if (connection.beginTransaction && connection.commit && connection.rollback) {
    await connection.beginTransaction();
    try {
      await run();
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } else {
    await run();
  }
  return { updated: input.items.length };
}

export type SaveClassificationOptionInput = {
  dimensionKey: string;
  optionKey?: string;
  label: string;
  sortOrder?: number;
  isActive?: boolean;
};

export async function saveClassificationOption(
  connection: ClassificationConnection,
  input: SaveClassificationOptionInput,
  actor: string
): Promise<{ key: string; label: string }> {
  if (!isDimensionKey(input.dimensionKey)) throw new Error("分类维度无效");
  const [dimensionRows] = await connection.execute(
    `SELECT dimension_key FROM miban_product_classification_dimensions
     WHERE dimension_key = ? AND is_active = 1`,
    [input.dimensionKey]
  );
  if (!Array.isArray(dimensionRows) || dimensionRows.length === 0) {
    throw new Error("分类维度不存在或已隐藏");
  }
  const label = input.label.trim();
  if (!label || label.length > 64) throw new Error("分类选项名称须为1至64个字符");
  const key =
    input.optionKey?.trim() ||
    `custom-${createHash("sha1").update(label).digest("hex").slice(0, 10)}`;
  await connection.execute(
    `INSERT INTO miban_product_classification_options
     (dimension_key, option_key, label, sort_order, is_active, updated_by)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), sort_order = VALUES(sort_order),
       is_active = VALUES(is_active), updated_by = VALUES(updated_by)`,
    [
      input.dimensionKey,
      key,
      label,
      input.sortOrder ?? 100,
      input.isActive === false ? 0 : 1,
      actor,
    ]
  );
  return { key, label };
}

export type SaveClassificationDimensionInput = {
  dimensionKey?: string;
  label: string;
  sortOrder?: number;
  isActive?: boolean;
};

export async function saveClassificationDimension(
  connection: ClassificationConnection,
  input: SaveClassificationDimensionInput,
  actor: string
): Promise<{ key: string; label: string; isActive: boolean }> {
  const label = input.label.trim();
  if (!label || label.length > 32) {
    throw new Error("分类维度名称须为1至32个字符");
  }
  const key =
    input.dimensionKey?.trim() ||
    `custom-${createHash("sha1").update(label).digest("hex").slice(0, 10)}`;
  if (!isDimensionKey(key)) throw new Error("分类维度键无效");
  const isActive = input.isActive !== false;
  await connection.execute(
    `INSERT INTO miban_product_classification_dimensions
     (dimension_key, label, sort_order, is_active, updated_by)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), sort_order = VALUES(sort_order),
       is_active = VALUES(is_active), updated_by = VALUES(updated_by)`,
    [key, label, input.sortOrder ?? 100, isActive ? 1 : 0, actor]
  );
  return { key, label, isActive };
}
