import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CategoryHierarchyFields } from "@/components/admin/category-hierarchy-fields";
import { buildOccasionCategoryNavItems } from "@/lib/category-navigation";
import { getCategoryFamilySlugs, getCategoryProductCount } from "@/lib/category-hierarchy";
import { getOccasionFilterOptions, filterProductsByOccasion } from "@/lib/catalog-context-filters";
import { isOccasionIndexable } from "@/lib/seo/occasion-indexability";
import { buildOccasionBreadcrumbItems } from "@/lib/seo/breadcrumbs";
import { buildOccasionPageMetadata } from "@/lib/seo/occasion-metadata";
import type { StorefrontCategory, StorefrontProduct } from "@/lib/storefront/types";

function category(id: string, name: string, parent_id: string | null = null): StorefrontCategory {
  return { id, name, slug: id, parent_id, category_type: "occasion", show_on_home: false,
    home_sort_order: 10, card_description: null, createdAt: null };
}
const christmas = category("koleda", "Коледа");
const ornaments = category("ornamenti", "Орнаменти", christmas.id);
const home = category("za-doma", "За дома", christmas.id);
const wedding = category("svatba", "Сватба");
const productCategory = {...category("products", "Продукти"), category_type: "product" as const};
const categories = [home, wedding, ornaments, productCategory, christmas];

function product(id: string, categorySlugs: string[]): StorefrontProduct {
  return { id, slug: id, productCode: id, title: id, description: "", price: 10, images: [],
    fulfillmentType: "made_to_order", availabilityLabel: "По поръчка", orderable: true,
    primaryCategoryId: null, createdAt: null, updatedAt: null, categorySlugs };
}
const products = [
  product("ornament-only", [ornaments.slug]),
  product("home-only", [home.slug]),
  product("both", [christmas.slug, ornaments.slug]),
  product("wedding", [wedding.slug]),
];

test("occasion menu nests children under Christmas and links to their own pages", () => {
  const items = buildOccasionCategoryNavItems(categories);
  assert.deepEqual(items.map(item => item.id), ["koleda", "za-doma", "ornamenti", "svatba"]);
  assert.equal(items[0].isChild, false);
  assert.equal(items[1].parentId, christmas.id);
  assert.equal(items[2].isChild, true);
  assert.ok(items[2].href.endsWith("/ornamenti"));
  const hidden = buildOccasionCategoryNavItems(categories.map(c =>
    c.id === christmas.id ? {...c, is_visible: false} : c,
  ));
  assert.deepEqual(hidden.map(item => item.id), ["svatba"]);
});

test("Christmas includes descendant products once and a child remains specific", () => {
  const slugs = getCategoryFamilySlugs(categories, christmas);
  assert.equal(getCategoryProductCount(products.map(p => p.categorySlugs), slugs), 3);
  const options = getOccasionFilterOptions(categories, products);
  assert.equal(options.find(option => option.value === christmas.slug)?.count, 3);
  assert.equal(options.find(option => option.value === ornaments.slug)?.label, "Коледа / Орнаменти");
  assert.deepEqual(filterProductsByOccasion(products, christmas.slug, options, categories).map(p => p.id),
    ["ornament-only", "home-only", "both"]);
  assert.deepEqual(filterProductsByOccasion(products, ornaments.slug, options, categories).map(p => p.id),
    ["ornament-only", "both"]);
  assert.equal(filterProductsByOccasion(products, "", options, categories), products);
});

test("occasion parent is indexable with child-only products and breadcrumbs include the parent", () => {
  assert.equal(isOccasionIndexable(categories, [[ornaments.slug]], christmas), true);
  assert.equal(isOccasionIndexable(categories, [[ornaments.slug]], ornaments), true);
  assert.equal(isOccasionIndexable(categories, [], christmas), false);
  assert.deepEqual(buildOccasionBreadcrumbItems(ornaments, categories).map(item => item.name),
    ["Начало", "По повод", "Коледа", "Орнаменти"]);
  const metadata = buildOccasionPageMetadata({
    occasion: ornaments, categories, productCategorySlugs: [[ornaments.slug]],
  });
  assert.ok(String(metadata.alternates?.canonical).endsWith("/ornamenti"));
});

test("admin create and edit offer only top-level parents of the selected type", () => {
  for (const initialType of ["occasion", "product", "material"] as const) {
    const html = renderToStaticMarkup(createElement(CategoryHierarchyFields, {
      categories, initialType, initialParentId: initialType === "occasion" ? christmas.id : null,
      excludeId: ornaments.id,
    }));
    const parentOptions = html.match(/<select name="parent_id"[^>]*>([\s\S]*?)<\/select>/)?.[1];
    assert.ok(parentOptions);
    if (initialType === "occasion") {
      assert.ok(parentOptions.includes('value="koleda" selected=""'));
      assert.ok(parentOptions.includes('value="svatba"'));
      assert.ok(!parentOptions.includes('value="products"'));
    } else {
      assert.ok(!parentOptions.includes('value="koleda"'));
    }
    assert.ok(!parentOptions.includes('value="za-doma"'));
    assert.ok(!parentOptions.includes('value="ornamenti"'));
  }
});
