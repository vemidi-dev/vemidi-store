"use client";

import {
  createCategory,
  moveCategory,
  updateCategory,
} from "@/app/admin/actions";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { ProductFormPendingContext } from "@/components/admin/product-form-status";
import { prepareCategoryFormImages } from "@/lib/admin/category-form-images";

type CategoryMutationKind = "create" | "update" | "move";

type CategoryRedirectingFormProps = {
  kind: CategoryMutationKind;
  children: ReactNode;
  className?: string;
  pendingMessage?: string;
};

const actions = {
  create: createCategory,
  update: updateCategory,
  move: moveCategory,
} as const;

export function CategoryRedirectingForm({
  kind,
  children,
  className,
  pendingMessage,
}: CategoryRedirectingFormProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const action = actions[kind];

  return (
    <ProductFormPendingContext.Provider value={pending}>
      <form
        className={className}
        aria-busy={pending}
        onSubmit={(event) => {
          event.preventDefault();
          if (submitting.current) return;
          const formData = new FormData(event.currentTarget);
          setError(null);
          submitting.current = true;
          // Manual submission retains uncontrolled fields and files after an error.
          startTransition(async () => {
            try {
              await prepareCategoryFormImages(formData);
              const result = await action(formData);
              if (!result?.href) {
                setError("Не получихме потвърждение за записа. Данните остават във формата.");
                return;
              }
              const target = new URL(result.href, window.location.origin);
              const validationError = target.searchParams.get("error");
              if (validationError) {
                setError(validationError);
                return;
              }
              window.location.assign(result.href);
            } catch (caught) {
              if (
                typeof caught === "object" &&
                caught !== null &&
                "digest" in caught &&
                String(caught.digest).startsWith("NEXT_REDIRECT")
              ) {
                throw caught;
              }
              const message = caught instanceof Error ? caught.message : "";
              setError(message && !message.includes("unexpected response") && !message.includes("Failed to fetch")
                ? message
                : "Не получихме потвърждение за записа. Данните остават във формата. Проверете връзката и опитайте отново.");
            } finally {
              submitting.current = false;
            }
          });
        }}
      >
        <fieldset disabled={pending} className="contents">{children}</fieldset>
        {pending && pendingMessage ? (
          <p role="status" aria-live="polite" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {pendingMessage}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}
      </form>
    </ProductFormPendingContext.Provider>
  );
}
