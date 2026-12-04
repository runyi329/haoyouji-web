import {
  MIBAN_LIMITED_BRAND_META,
  MIBAN_LIMITED_FILTER_GROUPS,
  type MibanLimitedFilterGroupKey,
} from "./miban-limited-category-meta";
import type { MibanProductAutoTags } from "./miban-limited-product-search";

export type MibanClassificationDimensionKey = MibanLimitedFilterGroupKey;
export type MibanClassificationTags = MibanProductAutoTags;

export type MibanClassificationDimension = {
  key: MibanClassificationDimensionKey;
  label: string;
  sortOrder: number;
  options: Array<{ key: string; label: string }>;
};

/** 当前固定的五个维度；以后新增维度只需在后台选项表和这里同步登记。 */
export const MIBAN_CLASSIFICATION_DIMENSIONS: MibanClassificationDimension[] =
  MIBAN_LIMITED_FILTER_GROUPS.map((group, index) => ({
    key: group.key,
    label: group.label,
    sortOrder: index,
    options: group.options.map(option => ({
      key: option.value,
      label: option.label,
    })),
  }));

const optionLabels = new Map(
  MIBAN_CLASSIFICATION_DIMENSIONS.flatMap(dimension =>
    dimension.options.map(option => [
      `${dimension.key}:${option.key}`,
      option.label,
    ] as const)
  )
);

export function getMibanClassificationOptionLabel(
  dimension: MibanClassificationDimensionKey,
  value: string
): string {
  const direct = optionLabels.get(`${dimension}:${value}`);
  if (direct) return direct;
  if (dimension === "brand") {
    return MIBAN_LIMITED_BRAND_META[value]?.brand ?? value;
  }
  return value;
}

export function emptyMibanClassificationTags(): MibanClassificationTags {
  return { brand: [], category: [], origin: [], use: [], price: [] };
}
