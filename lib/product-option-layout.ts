import type { Product } from "@/lib/catalog";
import { isChoiceOptionGroup, type ProductOptionGroup, type ProductOptionValue } from "@/lib/product-options";

export function productHasMaterialOptionValues(groups: ProductOptionGroup[]): boolean {
  return groups.some((group) =>
    group.values.some((value) => value.isActive && Boolean(value.material)),
  );
}

export function productUsesStockConfiguratorLayout(
  product: Pick<Product, "fulfillmentType" | "allowQuantitySelector">,
): boolean {
  return (
    product.fulfillmentType === "stocked" || Boolean(product.allowQuantitySelector)
  );
}

/** Stocked/quantity products or products with linked material variants. */
export function shouldUseMaterialOptionCards(
  product: Pick<Product, "fulfillmentType" | "allowQuantitySelector">,
  groups: ProductOptionGroup[],
): boolean {
  return (
    productUsesStockConfiguratorLayout(product) ||
    productHasMaterialOptionValues(groups)
  );
}

export function optionValueSupportsMaterialCard(value: ProductOptionValue): boolean {
  return Boolean(value.material);
}

/** Batch choices are useful only when a stocked product can be configured. */
export function productUsesPreparedVariants(
  product: Pick<Product,
    "fulfillmentType" | "allowQuantitySelector" | "optionGroups" |
    "colorFields" | "personalizationFields" | "customizable"
  >,
): boolean {
  const hasOptionChoices = product.optionGroups?.some(group =>
    group.isActive &&
    (!isChoiceOptionGroup(group) || group.values.some(value => value.isActive)),
  );
  const hasColorChoices = product.colorFields?.some(field => field.options.length > 0);
  const hasPersonalization = Boolean(product.customizable || product.personalizationFields?.length);

  return Boolean(
    product.allowQuantitySelector &&
    product.fulfillmentType === "stocked" &&
    (hasOptionChoices || hasColorChoices || hasPersonalization),
  );
}
