"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import React, { useId, useState } from "react";

import type { HeaderNavDropdownItem } from "@/lib/category-navigation";

type CategoryNavItemsProps = {
  items: HeaderNavDropdownItem[];
  linkClassName: string;
  childLinkClassName: string;
  menuItems?: boolean;
  onNavigate: () => void;
};

function CategoryNavBranch({
  item,
  children,
  linkClassName,
  childLinkClassName,
  menuItems,
  onNavigate,
}: Omit<CategoryNavItemsProps, "items"> & {
  item: HeaderNavDropdownItem;
  children: HeaderNavDropdownItem[];
}) {
  const [expanded, setExpanded] = useState(false);
  const childrenId = useId();

  return (
    <li>
      <div className="flex items-center gap-1">
        <Link
          href={item.href}
          role={menuItems ? "menuitem" : undefined}
          className={linkClassName + " min-w-0 flex-1"}
          onClick={onNavigate}
        >
          {item.name}
        </Link>
        {children.length ? (
          <button
            type="button"
            aria-label={(expanded ? "Скрий" : "Покажи") + " подкатегориите на " + item.name}
            aria-expanded={expanded}
            aria-controls={childrenId}
            onClick={() => setExpanded(current => !current)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-boutique-sage-deep transition-colors hover:bg-boutique-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-boutique-sage"
          >
            <ChevronDown
              aria-hidden="true"
              className={"h-4 w-4 transition-transform motion-reduce:transition-none " + (expanded ? "rotate-180" : "")}
            />
          </button>
        ) : null}
      </div>
      {children.length ? (
        <ul id={childrenId} hidden={!expanded} className="ml-3 border-l border-boutique-line/70 pl-2">
          {children.map(child => (
            <li key={child.id}>
              <Link
                href={child.href}
                role={menuItems ? "menuitem" : undefined}
                className={childLinkClassName}
                onClick={onNavigate}
              >
                {child.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function CategoryNavItems({ items, ...props }: CategoryNavItemsProps) {
  const parentIds = new Set(items.filter(item => !item.isChild).map(item => item.id));
  const roots = items.filter(item => !item.parentId || !parentIds.has(item.parentId));

  return (
    <>
      {roots.map(item => (
        <CategoryNavBranch key={item.id} item={item} {...props}>
          {items.filter(child => child.parentId === item.id)}
        </CategoryNavBranch>
      ))}
    </>
  );
}
