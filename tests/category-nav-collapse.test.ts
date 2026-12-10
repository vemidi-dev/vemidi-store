import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CategoryNavItems } from "@/components/layout/category-nav-items";
import type { HeaderNavDropdownItem } from "@/lib/category-navigation";

const items: HeaderNavDropdownItem[] = [
  { id: "school", name: "За училище", href: "/categorii/uchilishte", isChild: false, parentId: null },
  { id: "pencils", name: "Моливници", href: "/categorii/molivnitsi", isChild: true, parentId: "school" },
  { id: "envelopes", name: "Пликове за пари", href: "/categorii/plikove", isChild: false, parentId: null },
  { id: "cards", name: "Картички", href: "/categorii/kartichki", isChild: true, parentId: "envelopes" },
];

function render(items: HeaderNavDropdownItem[], menuItems = false) {
  return renderToStaticMarkup(createElement(CategoryNavItems, {
    items, menuItems, linkClassName: "parent", childLinkClassName: "child", onNavigate() {},
  }));
}

test("category branches start collapsed and retain all parent and child destination links", () => {
  for (const menuItems of [false, true]) {
    const html = render(items, menuItems);
    assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 2);
    assert.equal((html.match(/hidden=""/g) ?? []).length, 2);
    assert.match(html, /Покажи подкатегориите на Пликове за пари/);
    for (const item of items) assert.ok(html.includes('href="' + item.href + '"'));
    assert.equal((html.match(/>Картички<\/a>/g) ?? []).length, 1);
  }
});

test("categories whose parent is unavailable remain directly accessible", () => {
  const orphan = { ...items[1], parentId: "missing-parent" };
  const html = render([orphan]);
  assert.ok(html.includes('href="' + orphan.href + '"'));
  assert.ok(!html.includes('hidden=""'));
  assert.ok(!html.includes("aria-expanded"));
});
