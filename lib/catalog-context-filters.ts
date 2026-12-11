import {
  getCategoryDisplayLabel,
  getCategoryFamilySlugs,
  sortCategoriesForDisplay,
} from "@/lib/category-hierarchy";
import { filterStorefrontVisibleCategories } from "@/lib/category-visibility";
import type {
  StorefrontCategory,
  StorefrontProduct,
} from "@/lib/storefront/types";

export type ContextFilterOption = {
  value: string;
  label: string;
  count: number;
};

export function firstContextFilterValue(
  value: string | string[] | undefined,
): string {
  return (Array.isArray(value) ? value[0] ?? "" : value ?? "").trim();
}

export function hasContextFilterParams(
  params: Record<string, string | string[] | undefined>,
): boolean {
  return Object.keys(params).length > 0;
}

export function getOccasionFilterOptions(
  categories: StorefrontCategory[],
  products: StorefrontProduct[],
): ContextFilterOption[] {
  const visibleCategories = filterStorefrontVisibleCategories(categories);
  return visibleCategories
    .filter(category => category.category_type === "occasion")
    .map(category => {
      const familySlugs = new Set(getCategoryFamilySlugs(visibleCategories, category));
      return {
        value: category.slug,
        label: getCategoryDisplayLabel(visibleCategories, category),
        count: products.filter(product =>
          product.categorySlugs.some(slug => familySlugs.has(slug)),
        ).length,
      };
    })
    .filter(option => option.count > 0)
    .sort((left, right) => left.label.localeCompare(right.label, "bg"));
}

export function getProductCategoryFilterOptions(
  categories: StorefrontCategory[],
  products: StorefrontProduct[],
): ContextFilterOption[] {
  return sortCategoriesForDisplay(
    filterStorefrontVisibleCategories(categories).filter(
      (category) => category.category_type === "product",
    ),
  )
    .map((category) => {
      const familySlugs = new Set(getCategoryFamilySlugs(categories, category));
      return {
        value: category.slug,
        label: getCategoryDisplayLabel(categories, category),
        count: products.filter((product) =>
          product.categorySlugs.some((slug) => familySlugs.has(slug)),
        ).length,
      };
    })
    .filter((option) => option.count > 0);
}

export function filterProductsByOccasion(
  products: StorefrontProduct[],
  occasionSlug: string,
  options: ContextFilterOption[],
  categories: StorefrontCategory[] = [],
): StorefrontProduct[] {
  if (!occasionSlug || !options.some((option) => option.value === occasionSlug)) {
    return products;
  }

  const visibleCategories = filterStorefrontVisibleCategories(categories);
  const occasion = visibleCategories.find(category => category.category_type === "occasion" && category.slug === occasionSlug);
  const familySlugs = new Set(occasion ? getCategoryFamilySlugs(visibleCategories, occasion) : [occasionSlug]);
  return products.filter(product => product.categorySlugs.some(slug => familySlugs.has(slug)));
}

export function filterProductsByProductCategory(
  products: StorefrontProduct[],
  productCategorySlug: string,
  categories: StorefrontCategory[],
  options: ContextFilterOption[],
): StorefrontProduct[] {
  if (
    !productCategorySlug ||
    !options.some((option) => option.value === productCategorySlug)
  ) {
    return products;
  }

  const category = categories.find(
    (entry) =>
      entry.category_type === "product" &&
      entry.slug === productCategorySlug,
  );
  if (!category) {
    return products;
  }

  const familySlugs = new Set(getCategoryFamilySlugs(categories, category));
  return products.filter((product) =>
    product.categorySlugs.some((slug) => familySlugs.has(slug)),
  );
}
