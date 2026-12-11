"use client";

import React, { useState } from "react";
import { adminFieldClass } from "@/components/admin/styles";
import { adminFormFields } from "@/lib/admin/form-fields";
import type { CategoryRow, CategoryType } from "@/lib/admin/types";

type Props = {
  categories: Pick<CategoryRow, "id" | "name" | "category_type" | "parent_id">[];
  initialType?: CategoryType;
  initialParentId?: string | null;
  excludeId?: string;
};

export function CategoryHierarchyFields({
  categories, initialType = "product", initialParentId, excludeId,
}: Props) {
  const [categoryType, setCategoryType] = useState(initialType);
  const [parentId, setParentId] = useState(initialParentId ?? "");
  const parents = categories.filter(category =>
    category.category_type === categoryType &&
    category.parent_id === null &&
    category.id !== excludeId,
  ).sort((left, right) => left.name.localeCompare(right.name, "bg"));

  return (
    <>
      <label className="text-sm font-medium text-boutique-ink">
        Тип категория
        <select
          name={adminFormFields.category.type}
          required
          value={categoryType}
          onChange={event => {
            setCategoryType(event.target.value as CategoryType);
            setParentId("");
          }}
          className={adminFieldClass}
        >
          <option value="product">Продуктова категория</option>
          <option value="occasion">Повод</option>
          <option value="material">Заготовки и материали</option>
        </select>
      </label>
      <label className="text-sm font-medium text-boutique-ink">
        Основна категория
        <select
          name={adminFormFields.category.parentId}
          value={parentId}
          onChange={event => setParentId(event.target.value)}
          className={adminFieldClass}
        >
          <option value="">Няма — основна категория</option>
          {parents.map(parent => <option key={parent.id} value={parent.id}>{parent.name}</option>)}
        </select>
      </label>
    </>
  );
}
