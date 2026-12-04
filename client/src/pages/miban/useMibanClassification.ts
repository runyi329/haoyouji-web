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
    return applyMibanClassificationTags(MIBAN_PRODUCT_SEARCH_INDEX, tagsByProduct);
  }, [query.data]);

  const groups = useMemo<MibanLimitedFilterGroup[]>(() => {
    const taxonomy = taxonomyQuery.data as ClassificationTaxonomy | undefined;
    if (!taxonomy?.dimensions?.length) return MIBAN_LIMITED_FILTER_GROUPS;
    return MIBAN_LIMITED_FILTER_GROUPS.map(group => {
      const dimension = taxonomy.dimensions.find(item => item.key === group.key);
      if (!dimension) return group;
      const merged = new Map(group.options.map(option => [option.value, option] as const));
      dimension.options
        .filter(option => option.isActive)
        .forEach(option => merged.set(option.key, { value: option.key, label: option.label }));
      return {
        ...group,
        label: dimension.label || group.label,
        options: Array.from(merged.values()),
      };
    });
  }, [taxonomyQuery.data]);

  return {
    index,
    groups,
    isConfigured: !preview && Array.isArray(query.data) && query.data.length > 0,
    isLoading: !preview && query.isLoading,
  };
}
