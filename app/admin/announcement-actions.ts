"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { checkIsAdmin } from "@/lib/supabase/admin-auth";
import { announcementSettingsKey } from "@/lib/announcements/server";
import {
  parseAnnouncement,
  type Announcement,
} from "@/lib/announcements/model";
import { parseEventDateTime } from "@/lib/events/event-datetime";
export type AnnouncementSaveState = {
  ok: boolean;
  message: string;
  saved?: Announcement;
};
export async function saveAnnouncement(
  _state: AnnouncementSaveState,
  form: FormData,
): Promise<AnnouncementSaveState> {
  const client = await createClient();
  if (!client) return { ok: false, message: "Липсва връзка с базата." };
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user || !(await checkIsAdmin(client, user.id)).isAdmin)
    return { ok: false, message: "Необходим е вход като администратор." };
  const str = (key: string) => String(form.get(key) ?? "").trim();
  const startsAt = parseEventDateTime(str("startsAt"));
  const endsAt = parseEventDateTime(str("endsAt"));
  if (startsAt === undefined || endsAt === undefined)
    return {
      ok: false,
      message: "Въведете валидни дати: ДД/ММ/ГГГГ ЧЧ:ММ, по българско време.",
    };
  if (startsAt && endsAt && startsAt >= endsAt)
    return { ok: false, message: "Краят трябва да бъде след началото." };
  if (
    str("title").length > 100 ||
    str("shortText").length > 160 ||
    str("details").length > 2000
  )
    return { ok: false, message: "Надвишена е дължината на текста." };
  const next: Announcement = {
    revision: randomUUID(),
    title: str("title"),
    shortText: str("shortText"),
    details: str("details"),
    enabled: form.get("enabled") === "on",
    sticky: form.get("sticky") === "on",
    requireAcceptance: form.get("requireAcceptance") === "on",
    startsAt,
    endsAt,
    updatedAt: new Date().toISOString(),
  };
  if (
    next.enabled &&
    /\[(?:начална дата|крайна дата|дата|брой|празник)\]/i.test(
      next.shortText + " " + next.details,
    )
  )
    return {
      ok: false,
      message:
        "Заменете стойностите в квадратни скоби в шаблона преди включване.",
    };
  if (next.enabled && !next.shortText)
    return { ok: false, message: "Добавете кратък текст за банера." };
  if (next.enabled && next.requireAcceptance) {
    const service = createServiceClient();
    const ready = service
      ? await service.rpc("site_announcement_checkout_ready")
      : null;
    if (!ready?.data || ready.error)
      return {
        ok: false,
        message:
          "Първо изпълнете site_announcements.sql в Supabase, за да включите потвърждението при поръчка.",
      };
  }
  const key = announcementSettingsKey();
  const { data: old, error: readError } = await client
    .from("site_content")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  if (readError)
    return {
      ok: false,
      message:
        "Настройките не могат да бъдат прочетени. Текстовете ви са запазени във формата.",
    };
  let previous: Announcement;
  try {
    previous = parseAnnouncement(old?.value);
  } catch {
    return {
      ok: false,
      message: "Запазените настройки са невалидни. Нужна е проверка.",
    };
  }
  if (previous.revision !== str("revision"))
    return {
      ok: false,
      message:
        "Съобщението е редактирано в друг прозорец. Копирайте текста си и презаредете, за да сравните промените.",
    };
  const row = {
    key,
    value: JSON.stringify(next),
    label: "Настройки на съобщението",
    section: "Съобщения",
    sort_order: 0,
    is_multiline: false,
    updated_at: next.updatedAt,
  };
  if (previous.revision) {
    const { error } = await client
      .from("site_content")
      .upsert({
        ...row,
        key: key + ".history.r" + previous.revision.replaceAll("-", ""),
        value: JSON.stringify(previous),
        label: previous.title || "Предишно съобщение",
      });
    if (error)
      return {
        ok: false,
        message: "Историята не беше запазена. Опитайте отново.",
      };
  }
  const result = old
    ? await client
        .from("site_content")
        .update(row)
        .eq("key", key)
        .eq("value", old.value)
        .select("key")
    : await client.from("site_content").insert(row).select("key");
  if (result.error || !result.data?.length)
    return {
      ok: false,
      message:
        "Съобщението не беше запазено. Проверете за редакция в друг прозорец и опитайте отново.",
    };
  revalidatePath("/", "layout");
  return { ok: true, message: "Съобщението е запазено.", saved: next };
}
