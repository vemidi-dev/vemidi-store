import type { Metadata } from "next";

import { resolveCategoryCoverImage } from "@/lib/category-image-resolution";
import { getOccasionPath } from "@/lib/category-url";
import { findVisibleOccasionCategoryBySlug } from "@/lib/category-visibility";
import { buildOccasionMetaDescription } from "@/lib/seo/category-description-seo";
import {
  resolveCategoryMetaTitle,
  resolveCategoryOgDescription,
  resolveCategoryOgTitle,
  resolveCategoryPageRobots,
} from "@/lib/seo/category-page-content";
import { isOccasionIndexable } from "@/lib/seo/occasion-indexability";
import { OG_DEFAULTS } from "@/lib/seo/social-images";
import type { StorefrontCategory } from "@/lib/storefront/types";

type BuildOccasionMetadataInput = {
  occasion: StorefrontCategory;
  categories: StorefrontCategory[];
  productCategorySlugs: string[][];
  faceted?: boolean;
};

export function findOccasionCategory(
  categories: StorefrontCategory[],
  slug: string,
): StorefrontCategory | null {
  return findVisibleOccasionCategoryBySlug(categories, slug);
}

export function buildInvalidOccasionMetadata(): Metadata {
  return {
    title: "Поводът не е намерен",
    robots: { index: false, follow: true },
  };
}

export function resolveOccasionPageMetadata(
  slug: string,
  categories: StorefrontCategory[],
  productCategorySlugs: string[][],
): Metadata {
  const occasion = findOccasionCategory(categories, slug);
  if (!occasion) {
    return buildInvalidOccasionMetadata();
  }

  return buildOccasionPageMetadata({
    occasion,
    categories,
    productCategorySlugs,
  });
}

export function buildOccasionPageMetadata({
  occasion,
  categories,
  productCategorySlugs,
  faceted = false,
}: BuildOccasionMetadataInput): Metadata {
  const parent = categories.find(category => category.id === occasion.parent_id);
  const heroImage = resolveCategoryCoverImage(occasion, parent);
  const title = resolveCategoryMetaTitle(occasion);
  const description = buildOccasionMetaDescription(occasion);
  const ogTitle = resolveCategoryOgTitle(occasion, title);
  const ogDescription = resolveCategoryOgDescription(occasion, description);
  const canonicalPath = getOccasionPath(occasion.slug);
  const indexable = isOccasionIndexable(categories, productCategorySlugs, occasion);

  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    robots: resolveCategoryPageRobots({
      faceted,
      indexable,
      robotsIndex: occasion.robots_index,
    }),
    openGraph: {
      type: "website",
      ...OG_DEFAULTS,
      title: ogTitle,
      description: ogDescription,
      url: canonicalPath,
      images: heroImage.src
        ? [{ url: heroImage.src, alt: ogTitle }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: heroImage.src ? [heroImage.src] : undefined,
    },
  };
}
