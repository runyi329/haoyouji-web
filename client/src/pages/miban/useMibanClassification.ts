import { useMemo } from "react";
import {
  MIBAN_PRODUCT_SEARCH_INDEX,
  applyMibanClassificationTags,
  type MibanProductAutoTags,
  type MibanProductSearchItem,
} from "@shared/miban-limited-product-search";
import {
  MIBAN_LIMITED_FILTER_GROUPS,
  type MibanLimitedFilterGroup,
} from "@shared/miban-limited-category-meta";
import { mtrpc } from "./mibanTrpc";
import { isMibanCategoryPreview } from "./useMibanLimitedCollections";

type ClassificationTagRow = {
  productKey: string;
  tags: Partial<MibanProductAutoTags>;
};

type ClassificationTaxonomy = {
  dimensions: Array<{
    key: string;
    label: string;
    sortOrder: number;
    isActive: boolean;
    options: Array<{ key: string; label: string; isActive: boolean }>;
  }>;
};

/**
 * 后台分类是商品归类的事实来源；接口失败或预览模式时保持系统自动标签，
 * 保证限时列表的搜索与筛选始终可用。
 */
export function useMibanClassification() {
  const preview = isMibanCategoryPreview();
  const query = mtrpc.limitedProduct.classificationTags.useQuery(undefined, {
    enabled: !preview,
    staleTime: 60_000,
    retry: 1,
  });
  const taxonomyQuery = mtrpc.limitedProduct.classificationTaxonomy.useQuery(undefined, {
    enabled: !preview,
    staleTime: 60_000,
    retry: 1,
  });

  const index = useMemo<MibanProductSearchItem[]>(() => {
    const rows = (query.data as ClassificationTagRow[] | undefined) ?? [];
    if (rows.length === 0) return MIBAN_PRODUCT_SEARCH_INDEX;
    const tagsByProduct = new Map(
      rows.map(row => [row.productKey, row.tags] as const)
    );
    const taxonomy = taxonomyQuery.data as ClassificationTaxonomy | undefined;
    const labels = new Map<string, string>();
    taxonomy?.dimensions.forEach(dimension => {
      dimension.options.forEach(option => {
        labels.set(`${dimension.key}:${option.key}`, option.label);
      });
    });
    return applyMibanClassificationTags(MIBAN_PRODUCT_SEARCH_INDEX, tagsByProduct, labels);
  }, [query.data, taxonomyQuery.data]);

  const groups = useMemo<MibanLimitedFilterGroup[]>(() => {
    const taxonomy = taxonomyQuery.data as ClassificationTaxonomy | undefined;
    if (!taxonomy?.dimensions?.length) return MIBAN_LIMITED_FILTER_GROUPS;
    const baseGroups = new Map(MIBAN_LIMITED_FILTER_GROUPS.map(group => [group.key, group] as const));
    const dynamic = taxonomy.dimensions
      .filter(dimension => dimension.isActive !== false)
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map(dimension => {
      const base = baseGroups.get(dimension.key);
      // 已有后台维度时以数据库启用项为准，避免已隐藏的内置选项继续出现在前台。
      const merged = new Map<string, { value: string; label: string }>();
      dimension.options
        .filter(option => option.isActive)
        .forEach(option => merged.set(option.key, { value: option.key, label: option.label || option.key }));
      return {
        key: dimension.key,
        label: dimension.label || base?.label || dimension.key,
        shortLabel: dimension.label || base?.shortLabel || dimension.key,
        options: Array.from(merged.values()),
      };
    });
    const missing = MIBAN_LIMITED_FILTER_GROUPS.filter(group => !taxonomy.dimensions.some(item => item.key === group.key));
    return [...dynamic, ...missing];
  }, [taxonomyQuery.data]);

  return {
    index,
    groups,
    isConfigured: !preview && Array.isArray(query.data) && query.data.length > 0,
    isLoading: !preview && query.isLoading,
  };
}
