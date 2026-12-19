export type Announcement = {
  revision: string;
  title: string;
  shortText: string;
  details: string;
  enabled: boolean;
  sticky: boolean;
  requireAcceptance: boolean;
  startsAt: string | null;
  endsAt: string | null;
  updatedAt: string;
};
export const emptyAnnouncement: Announcement = {
  revision: "",
  title: "",
  shortText: "",
  details: "",
  enabled: false,
  sticky: true,
  requireAcceptance: false,
  startsAt: null,
  endsAt: null,
  updatedAt: "",
};
export function parseAnnouncement(
  value: string | null | undefined,
): Announcement {
  if (!value) return { ...emptyAnnouncement };
  const a: unknown = JSON.parse(value);
  if (!a || typeof a !== "object")
    throw new Error("Невалидни настройки на съобщението.");
  const v = a as Record<string, unknown>;
  for (const k of ["revision", "title", "shortText", "details", "updatedAt"]) {
    if (typeof v[k] !== "string")
      throw new Error("Невалидни настройки на съобщението.");
  }
  for (const k of ["enabled", "sticky", "requireAcceptance"]) {
    if (typeof v[k] !== "boolean")
      throw new Error("Невалидни настройки на съобщението.");
  }
  for (const k of ["startsAt", "endsAt"]) {
    if (
      v[k] !== null &&
      (typeof v[k] !== "string" || !Number.isFinite(Date.parse(v[k] as string)))
    )
      throw new Error("Невалиден период на съобщението.");
  }
  if (v.enabled && (!String(v.shortText).trim() || !String(v.revision)))
    throw new Error("Липсва текст на съобщението.");
  return v as Announcement;
}
export function announcementStatus(
  a: Announcement,
  now = Date.now(),
): "draft" | "scheduled" | "active" | "expired" {
  if (!a.enabled || !a.shortText.trim()) return "draft";
  if (a.endsAt && Date.parse(a.endsAt) <= now) return "expired";
  if (a.startsAt && Date.parse(a.startsAt) > now) return "scheduled";
  return "active";
}
export function activeAnnouncement(
  a: Announcement,
  now = Date.now(),
): Announcement | null {
  return announcementStatus(a, now) === "active" ? a : null;
}
export function announcementText(a: Announcement) {
  return a.details.trim() || a.shortText.trim();
}
export type AnnouncementAcceptance = {
  revision: string;
  text: string;
  acceptedAt: string;
};
export function getOrderAnnouncement(
  raw: unknown,
): AnnouncementAcceptance | null {
  if (!raw || typeof raw !== "object") return null;
  const value = (raw as Record<string, unknown>).announcementAcceptance;
  if (!value || typeof value !== "object") return null;
  const a = value as Record<string, unknown>;
  if (
    typeof a.revision !== "string" ||
    typeof a.text !== "string" ||
    typeof a.acceptedAt !== "string"
  )
    return null;
  return a as AnnouncementAcceptance;
}
