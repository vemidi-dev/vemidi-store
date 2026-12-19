import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { parseAnnouncement, activeAnnouncement } from "./model";
export function announcementSettingsKey() {
  return process.env.VERCEL_ENV === "production"
    ? "announcements.live"
    : "announcements.preview";
}
export async function loadAnnouncement() {
  const client = createServiceClient();
  if (!client)
    throw new Error("Съобщенията временно не могат да бъдат проверени.");
  const { data, error } = await client
    .from("site_content")
    .select("value")
    .eq("key", announcementSettingsKey())
    .maybeSingle();
  if (error)
    throw new Error("Съобщенията временно не могат да бъдат проверени.");
  return parseAnnouncement(data?.value);
}
export async function loadActiveAnnouncement() {
  return activeAnnouncement(await loadAnnouncement());
}
