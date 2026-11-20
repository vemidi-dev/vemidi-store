import type { EventRegistrationRow, EventRow } from "@/lib/admin/types";
import { participantSummaryLines } from "@/lib/events/participant-summary";

export const eventRegistrationStatusLabels = {
  new: "Ново",
  confirmed: "Потвърдено",
  cancelled: "Отказано",
};

export function activeEventParticipantCount(row: EventRegistrationRow) {
  if (row.status === "cancelled") return 0;
  return row.participants?.length ? row.participants.filter((p) => p.status !== "cancelled").length : row.participant_count;
}

export function filterEventRegistrations(
  registrations: EventRegistrationRow[],
  { eventId, status, search }: { eventId: string; status: string; search: string },
) {
  const query = search.trim().toLocaleLowerCase("bg-BG");
  const compactQuery = query.replace(/[\s()+-]/g, "");
  return registrations.filter((registration) => {
    if (eventId && registration.event_id !== eventId) return false;
    if (status && registration.status !== status) return false;
    if (!query) return true;
    const text = [registration.full_name, registration.email, registration.note, ...participantSummaryLines(registration.participants, registration.registration_answers)].filter(Boolean).join(" ").toLocaleLowerCase("bg-BG");
    return text.includes(query) || Boolean(compactQuery && registration.phone.replace(/[\s()+-]/g, "").includes(compactQuery));
  });
}

export function eventPreparationSummary(rows: EventRegistrationRow[]) {
  const counts = new Map<string, { label: string; value: string; count: number }>();
  for (const row of rows.filter((item) => item.status !== "cancelled")) {
    for (const p of row.participants ?? []) {
      if (p.status === "cancelled") continue;
      if (p.materialsOption && p.materialsLabel) {
        const key = JSON.stringify(["materials", p.materialsOption]);
        counts.set(key, { label: "Материали", value: p.materialsLabel, count: (counts.get(key)?.count ?? 0) + 1 });
      }
      for (const a of p.answers.filter((answer) => answer.type === "select")) {
        const key = JSON.stringify([a.id, a.label, a.value]);
        counts.set(key, { label: a.label, value: a.value, count: (counts.get(key)?.count ?? 0) + 1 });
      }
    }
  }
  return [...counts.values()];
}

export function eventRegistrationsCsv(rows: EventRegistrationRow[], events: EventRow[]) {
  const cell = (value: unknown) => {
    const text = String(value ?? "");
    const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return "\ufeff" + [
    ["Събитие", "Контактно лице", "Телефон", "Имейл", "Статус", "Участници", "Данни за участниците", "Сума на място EUR", "Бележка"],
    ...rows.map((row) => [events.find((event) => event.id === row.event_id)?.title ?? "", row.full_name, row.phone, row.email, eventRegistrationStatusLabels[row.status], activeEventParticipantCount(row), participantSummaryLines(row.participants, row.registration_answers).join("\n"), row.total_amount, row.note]),
  ].map((row) => row.map(cell).join(",")).join("\r\n");
}

export function getEventRegistrationCounts(registrations: EventRegistrationRow[]) {
  return {
    total: registrations.length,
    participants: registrations.reduce((sum, row) => sum + activeEventParticipantCount(row), 0),
    new: registrations.filter((row) => row.status === "new").length,
    confirmed: registrations.filter((row) => row.status === "confirmed").length,
    cancelled: registrations.filter((row) => row.status === "cancelled").length,
  };
}

export function groupEventRegistrations(
  rows: EventRegistrationRow[],
  events: Pick<EventRow, "id" | "title" | "starts_at" | "ends_at">[],
  now: number,
) {
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const rowsByEvent = new Map<string, EventRegistrationRow[]>();
  for (const row of rows) {
    const eventRows = rowsByEvent.get(row.event_id) ?? [];
    eventRows.push(row);
    rowsByEvent.set(row.event_id, eventRows);
  }

  const groups = [...rowsByEvent].map(([id, eventRows]) => ({
    id,
    event: eventsById.get(id),
    rows: eventRows,
  }));
  const startsAt = (group: (typeof groups)[number]) => Date.parse(group.event?.starts_at ?? "");
  const endsAt = (group: (typeof groups)[number]) => {
    const end = Date.parse(group.event?.ends_at ?? "");
    return Number.isFinite(end) ? end : startsAt(group);
  };
  return {
    upcoming: groups.filter((group) => endsAt(group) >= now)
      .sort((a, b) => (startsAt(a) || endsAt(a)) - (startsAt(b) || endsAt(b))),
    past: groups.filter((group) => endsAt(group) < now)
      .sort((a, b) => (startsAt(b) || endsAt(b)) - (startsAt(a) || endsAt(a))),
    undated: groups.filter((group) => !Number.isFinite(endsAt(group))),
  };
}
