import { createHash } from "node:crypto";
import {
  MIBAN_CLASSIFICATION_DIMENSIONS,
  type MibanClassificationDimensionKey,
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
export type ClassificationModes = Record<MibanClassificationDimensionKey, ClassificationMode>;

export type ClassificationTaxonomy = {
  dimensions: Array<{
    key: MibanClassificationDimensionKey;
    label: string;
    sortOrder: number;
    options: Array<{ key: string; label: string; isActive: boolean }>;
  }>;
};

export type ClassificationOverride = {
  modes: Partial<Record<MibanClassificationDimensionKey, ClassificationMode>>;
  tags: Partial<Record<MibanClassificationDimensionKey, string[]>>;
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

const DIMENSION_KEYS = MIBAN_CLASSIFICATION_DIMENSIONS.map(item => item.key);
const DIMENSION_KEY_SET = new Set<string>(DIMENSION_KEYS);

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

export async function readClassificationTaxonomy(
  connection: ClassificationConnection,
  includeInactive = false
): Promise<ClassificationTaxonomy> {
  const [dimensionRows] = await connection.execute(
    `SELECT dimension_key, label, sort_order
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
  for (const row of optionRows as Array<{ dimension_key: string; option_key: string; label: string; is_active: number | boolean }>) {
    if (!DIMENSION_KEY_SET.has(row.dimension_key)) continue;
    const list = options.get(row.dimension_key) ?? [];
    list.push({ key: row.option_key, label: row.label, isActive: Boolean(Number(row.is_active)) });
    options.set(row.dimension_key, list);
  }
  return {
    dimensions: (dimensionRows as Array<{ dimension_key: string; label: string; sort_order: number }>)
      .filter(row => DIMENSION_KEY_SET.has(row.dimension_key))
      .map(row => ({
        key: row.dimension_key as MibanClassificationDimensionKey,
        label: row.label,
        sortOrder: Number(row.sort_order),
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
  for (const row of modeRows as Array<{ product_key: string; dimension_key: string; mode: string }>) {
    if (!DIMENSION_KEY_SET.has(row.dimension_key)) continue;
    const entry = get(row.product_key);
    entry.modes[row.dimension_key as MibanClassificationDimensionKey] =
      row.mode === "manual" ? "manual" : "auto";
  }
  for (const row of tagRows as Array<{ product_key: string; dimension_key: string; option_key: string }>) {
    if (!DIMENSION_KEY_SET.has(row.dimension_key)) continue;
    const entry = get(row.product_key);
    const key = row.dimension_key as MibanClassificationDimensionKey;
    entry.tags[key] = [...(entry.tags[key] ?? []), row.option_key];
  }
  return result;
}

function cloneTags(tags: MibanClassificationTags): MibanClassificationTags {
  return {
    brand: [...tags.brand],
    category: [...tags.category],
    origin: [...tags.origin],
    use: [...tags.use],
    price: [...tags.price],
  };
}

function effectiveTags(
  autoTags: MibanClassificationTags,
  override: ClassificationOverride | undefined
): { modes: ClassificationModes; manualTags: MibanClassificationTags; effective: MibanClassificationTags } {
  const manualTags = cloneTags(autoTags);
  const modes = Object.fromEntries(DIMENSION_KEYS.map(key => [key, "auto"])) as ClassificationModes;
  for (const key of DIMENSION_KEYS) {
    modes[key] = override?.modes[key] === "manual" ? "manual" : "auto";
    // 首次切换到手动时以系统底稿为起点；已保存的手动空集合仍保持为空。
    manualTags[key] = modes[key] === "manual"
      ? [...(override?.tags[key] ?? [])]
      : [...autoTags[key]];
  }
  const effective = cloneTags(autoTags);
  for (const key of DIMENSION_KEYS) {
    if (modes[key] === "manual") effective[key] = [...manualTags[key]];
  }
  return { modes, manualTags, effective };
}

function filterActiveTags(
  tags: MibanClassificationTags,
  taxonomy: ClassificationTaxonomy
): MibanClassificationTags {
  const active = new Map(
    taxonomy.dimensions.map(dimension => [
      dimension.key,
      new Set(dimension.options.filter(option => option.isActive).map(option => option.key)),
    ])
  );
  return {
    brand: tags.brand.filter(value => active.get("brand")?.has(value) ?? false),
    category: tags.category.filter(value => active.get("category")?.has(value) ?? false),
    origin: tags.origin.filter(value => active.get("origin")?.has(value) ?? false),
    use: tags.use.filter(value => active.get("use")?.has(value) ?? false),
    price: tags.price.filter(value => active.get("price")?.has(value) ?? false),
  };
}

const MOUTAI_AUTO_TAGS: MibanClassificationTags = {
  brand: ["guizhou"],
  category: ["酒水"],
  origin: ["中国"],
  use: ["送礼", "自用"],
  price: ["1000元以上"],
};

function buildMoutaiAdminProduct(
  override: ClassificationOverride | undefined,
  taxonomy: ClassificationTaxonomy
): ClassificationAdminProduct {
  const autoTags = cloneTags(MOUTAI_AUTO_TAGS);
  const { modes, manualTags, effective } = effectiveTags(autoTags, override);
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
    const autoTags = getMibanProductAutoTags(product);
    const { modes, manualTags, effective } = effectiveTags(
      autoTags,
      overrides.get(product.key)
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
      const autoTags = getMibanProductAutoTags(product);
      const { effective } = effectiveTags(autoTags, overrides.get(product.key));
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
    dimensionKey: MibanClassificationDimensionKey;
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
  const optionSets = new Map(
    taxonomy.dimensions.map(dimension => [
      dimension.key,
      new Set(dimension.options.map(option => option.key)),
    ])
  );
  for (const dimension of input.dimensions) {
    if (!DIMENSION_KEY_SET.has(dimension.dimensionKey)) {
      throw new Error("分类维度无效");
    }
    const allowed = optionSets.get(dimension.dimensionKey);
    if (!allowed) throw new Error("分类维度未启用");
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
    const autoTags = getMibanProductAutoTags(product);
    const { modes, manualTags, effective } = effectiveTags(
      autoTags,
      nextOverrides.get(product.key)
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

export type SaveClassificationOptionInput = {
  dimensionKey: MibanClassificationDimensionKey;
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
  if (!DIMENSION_KEY_SET.has(input.dimensionKey)) throw new Error("分类维度无效");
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
  dimensionKey: MibanClassificationDimensionKey;
  label?: string;
  sortOrder?: number;
  isActive?: boolean;
};

export async function saveClassificationDimension(
  connection: ClassificationConnection,
  input: SaveClassificationDimensionInput,
  actor: string
): Promise<void> {
  if (!DIMENSION_KEY_SET.has(input.dimensionKey)) throw new Error("分类维度无效");
  const label = input.label?.trim();
  if (label !== undefined && (!label || label.length > 32)) {
    throw new Error("分类维度名称须为1至32个字符");
  }
  await connection.execute(
    `UPDATE miban_product_classification_dimensions
     SET label = COALESCE(?, label),
         sort_order = COALESCE(?, sort_order),
         is_active = COALESCE(?, is_active),
         updated_by = ?
     WHERE dimension_key = ?`,
    [
      label ?? null,
      input.sortOrder ?? null,
      input.isActive === undefined ? null : input.isActive ? 1 : 0,
      actor,
      input.dimensionKey,
    ]
  );
}
