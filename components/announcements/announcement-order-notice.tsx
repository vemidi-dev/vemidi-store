"use client";
import { announcementText } from "@/lib/announcements/model";
import { useAnnouncement } from "./announcement-provider";
export function AnnouncementOrderNotice({
  acceptedRevision,
  onAccept,
}: {
  acceptedRevision?: string;
  onAccept?: (revision: string) => void;
}) {
  const { announcement: a, loading, error, refresh } = useAnnouncement();
  if (onAccept && (error || loading))
    return (
      <div
        className="mt-4 rounded-lg border border-boutique-line bg-boutique-bg p-4 text-sm"
        role="status"
      >
        {loading
          ? "Проверяваме актуалните срокове за поръчка…"
          : "Не успяхме да проверим актуалните срокове. Въведените данни са запазени."}
        {error ? (
          <button
            type="button"
            className="ml-2 underline"
            onClick={() => void refresh()}
          >
            Опитай отново
          </button>
        ) : null}
      </div>
    );
  if (!a) return null;
  const accepted = acceptedRevision === a.revision;
  return (
    <section
      aria-label="Съобщение за поръчката"
      className="mt-4 rounded-xl border border-boutique-sage-deep/30 bg-boutique-sage/10 p-4"
    >
      <h3 className="text-sm font-semibold">
        {a.requireAcceptance ? "Важно за вашата поръчка" : "Съобщение"}
      </h3>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">
        {announcementText(a)}
      </p>
      {a.requireAcceptance && onAccept ? (
        <>
          <input
            type="hidden"
            name="announcement_revision"
            value={accepted ? a.revision : ""}
          />
          <button
            type="button"
            aria-pressed={accepted}
            className="mt-3 w-full rounded-lg bg-[#526447] px-4 py-3 text-sm font-semibold text-white"
            onClick={() => onAccept(a.revision)}
          >
            {accepted
              ? "✓ Потвърдихте, че приемате срока"
              : "Прочетох и приемам този срок"}
          </button>
        </>
      ) : null}
    </section>
  );
}
