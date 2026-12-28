import { isUuid } from "@/lib/is-uuid";

export const NOTE_LIMIT = 5000;

export function orderNoteLoadError(code: string) {
  if (code === "PGRST205" || code === "42P01") {
    return "Таблицата за лични коментари не е достъпна. Изпълнете supabase/order_admin_notes.sql в Supabase SQL Editor и презаредете страницата.";
  }
  if (code === "42501") {
    return "Липсват права за личните коментари. Проверете администраторския достъп в Supabase.";
  }
  return "Личният коментар не се зареди. Презаредете страницата.";
}

export function parseOrderNote(id: string, value: string) {
  if (typeof id !== "string" || !isUuid(id) || typeof value !== "string" || value.length > NOTE_LIMIT) {
    return null;
  }
  return { order_id: id.trim(), body: value.trim() };
}
