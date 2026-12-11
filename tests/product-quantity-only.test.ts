import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { Product } from "@/lib/catalog";
import type { ProductOptionGroup } from "@/lib/product-options";
import { productUsesPreparedVariants } from "@/lib/product-option-layout";
import { prepareCartLineInput, mergeCartLineForAdd } from "@/lib/cart/prepare-cart-line";
import { updateCartLineQuantityWithLinkedUpsells } from "@/lib/cart/update-cart-line-quantity";
import { getCartTotals } from "@/lib/cart-storage";

const plain: Product = {
  id: "11111111-1111-4111-8111-111111111111", slug: "plain-product", productCode: "VM-PLAIN",
  title: "Продукт без варианти", description: "", price: 17, images: [],
  fulfillmentType: "stocked", availabilityLabel: "В наличност", orderable: true,
  allowQuantitySelector: true, customizable: false, maxCartQuantity: 35,
};
const group: ProductOptionGroup = {
  id: "model", name: "Модел", key: "model", inputType: "single",
  isRequired: true, minSelect: 1, maxSelect: 1, sortOrder: 0, isActive: true,
  pricingMode: "delta", textPriceDelta: 0,
  values: [{
    id: "ornament", label: "Орнамент", key: "ornament", priceDelta: 0,
    isDefault: true, isActive: true, isSoldOut: false, sortOrder: 0,
  }],
};

test("quantity alone never requires a prepared-variant list", () => {
  assert.equal(productUsesPreparedVariants(plain), false);
  assert.equal(productUsesPreparedVariants({...plain, optionGroups: [], colorFields: [], personalizationFields: []}), false);
  assert.equal(productUsesPreparedVariants({...plain, optionGroups: [{...group, isActive: false}]}), false);
  assert.equal(productUsesPreparedVariants({...plain, optionGroups: [{...group, values: []}]}), false);
});

test("products with configurable choices retain batch variant selection", () => {
  assert.equal(productUsesPreparedVariants({...plain, optionGroups: [group]}), true);
  assert.equal(productUsesPreparedVariants({...plain, optionGroups: [{...group, inputType: "text", values: []}]}), true);
  assert.equal(productUsesPreparedVariants({...plain, customizable: true}), true);
  assert.equal(productUsesPreparedVariants({...plain, colorFields: [{
    id: "color", label: "Цвят", key: "color", groupId: "colors", groupLabel: "Цвят",
    minSelect: 1, maxSelect: 1, options: [{id: "red", name: "Червен", hex: "#ff0000"}],
  }]}), true);
  assert.equal(productUsesPreparedVariants({...plain, allowQuantitySelector: false, optionGroups: [group]}), false);
  assert.equal(productUsesPreparedVariants({...plain, fulfillmentType: "made_to_order", optionGroups: [group]}), false);
});

test("a plain product adds two units directly for 34 EUR and honors its stock limit", () => {
  const prepared = prepareCartLineInput({product: plain, quantity: 2});
  assert.ok(prepared);
  let lines = mergeCartLineForAdd([], prepared);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].quantity, 2);
  assert.equal(getCartTotals(lines).subtotal, 34);
  assert.equal(lines[0].optionDelta, 0);
  lines = updateCartLineQuantityWithLinkedUpsells(lines, prepared.lineId, 40);
  assert.equal(lines[0].quantity, 35);
  assert.equal(getCartTotals(lines).subtotal, 595);
});

test("the product page uses configuration-aware mode for regular and sticky actions", () => {
  const source = readFileSync("components/product/product-detail-add-to-cart.tsx", "utf8");
  assert.ok(source.includes("const usePreparedVariants = productUsesPreparedVariants(product)"));
  assert.ok(source.includes("const stickyActionHandler = usePreparedVariants"));
  assert.ok(source.includes("[product.id, usePreparedVariants]"));
});
