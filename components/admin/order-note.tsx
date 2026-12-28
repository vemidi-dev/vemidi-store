"use client";

import { useState } from "react";
import { saveOrderNote } from "@/app/admin/order-actions";
import { NOTE_LIMIT } from "@/lib/admin/order-note";
import type { OrderRow } from "@/lib/admin/orders";
import { adminFieldClass } from "./styles";

type Draft = { text: string; pending?: boolean; error?: string; saved?: boolean };

// Both layouts share drafts, including when a desktop row is collapsed.
export function useOrderNotes() {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  return function renderNote(order: OrderRow) {
    if (order.privateNote == null) {
      return (
        <p role="alert" className="break-words text-red-700">
          {order.privateNoteError ?? "Личният коментар не се зареди. Презаредете страницата."}
        </p>
      );
    }

    const id = order.id;
    const draft = drafts[id] ?? { text: order.privateNote };
    function update(next: Draft) {
      setDrafts((prev) => ({ ...prev, [id]: next }));
    }

    async function save() {
      update({ text: draft.text, pending: true });
      try {
        const result = await saveOrderNote(id, draft.text);
        if (result.body !== undefined) {
          update({ text: result.body, saved: true });
        } else {
          update({ text: draft.text, error: result.error });
        }
      } catch {
        update({ text: draft.text, error: "Проверете връзката и опитайте отново." });
      }
    }

    return (
      <section className="rounded-xl border border-boutique-line bg-white p-4">
        <label className="block font-semibold text-boutique-ink">
          Личен коментар
          <span className="ml-2 text-xs font-normal text-boutique-muted">Видим само за мен</span>
          <textarea
            className={adminFieldClass + " mt-2 w-full font-normal"}
            rows={3}
            maxLength={NOTE_LIMIT}
            placeholder="Например какво уточнихме по телефона…"
            value={draft.text}
            disabled={draft.pending}
            onChange={(event) => update({ text: event.target.value })}
          />
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button type="button" onClick={save}
            disabled={draft.pending || draft.saved || !drafts[id]}
            className="rounded-lg bg-boutique-sage-deep px-4 py-2 text-sm text-boutique-on-sage disabled:opacity-50">
            {draft.pending ? "Запазване…" : "Запази коментара"}
          </button>
          <span role="status" className={draft.error ? "text-red-700" : "text-boutique-muted"}>
            {draft.error || (draft.saved ? (draft.text ? "Запазен" : "Изтрит") :
              drafts[id] && !draft.pending ? (draft.text.trim() ? "Незапазени промени" : "Записът ще изтрие коментара.") : "")}
          </span>
        </div>
      </section>
    );
  };
}
