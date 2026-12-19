"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { saveAnnouncement } from "@/app/admin/announcement-actions";
import {
  announcementStatus,
  announcementText,
  type Announcement,
} from "@/lib/announcements/model";
import {
  eventDateTimeDisplay,
  toEventDateTimeLocal,
} from "@/lib/events/event-datetime";
import { adminFieldClass, adminPanelClass } from "@/components/admin/styles";
const labels = {
  draft: "Изключено / чернова",
  scheduled: "Планирано",
  active: "Активно",
  expired: "Изтекло",
};
const templates = [
  {
    name: "Ваканция",
    short: "Празнична пауза · Вижте сроковете за обработване на поръчки.",
    details:
      "Поръчките, направени през периода [начална дата] – [крайна дата], ще започнем да обработваме от [дата]. Срокът за изработка се брои от тази дата.",
  },
  {
    name: "Забавено обработване",
    short: "Удължен срок за обработване на поръчките.",
    details:
      "Поради повишен брой поръчки срокът за обработване е [брой] работни дни. Благодарим ви за търпението!",
  },
  {
    name: "Празничен срок",
    short: "Празнични поръчки · Вижте крайния срок.",
    details:
      "Приемаме поръчки за [празник] до [дата]. Поръчките след тази дата ще се обработват от [дата].",
  },
];
export function AnnouncementPanel({
  initial,
  history,
  preview,
  error,
}: {
  initial: Announcement;
  history: Announcement[];
  preview: boolean;
  error?: string;
}) {
  const [draft, setDraft] = useState(initial);
  const [start, setStart] = useState(
    eventDateTimeDisplay(toEventDateTimeLocal(initial.startsAt)),
  );
  const [end, setEnd] = useState(
    eventDateTimeDisplay(toEventDateTimeLocal(initial.endsAt)),
  );
  const [mobile, setMobile] = useState(false);
  const [state, action, pending] = useActionState(saveAnnouncement, {
    ok: false,
    message: "",
  });
  const router = useRouter();
  useEffect(() => {
    if (state.saved) {
      setDraft(state.saved);
      router.refresh();
    }
  }, [state.saved, router]);
  function restore(a: Announcement) {
    setDraft({ ...a, revision: draft.revision, enabled: false });
    setStart(eventDateTimeDisplay(toEventDateTimeLocal(a.startsAt)));
    setEnd(eventDateTimeDisplay(toEventDateTimeLocal(a.endsAt)));
  }
  return (
    <section className={adminPanelClass}>
      <h2 className="font-heading text-2xl">Съобщения на сайта</h2>
      <p className="mt-2 text-sm text-boutique-muted">
        Едно активно съобщение за всички публични страници. Началото и краят са
        по българско време. Празни дати означават без ограничение.
      </p>
      {preview ? (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Тестова среда: тези настройки важат само за тестовите версии.
          Съобщението на основния сайт се управлява отделно.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      ) : null}
      <p className="mt-4 text-sm font-semibold">
        Състояние: {labels[announcementStatus(draft)]}
      </p>
      <form action={action} className="mt-6 space-y-5">
        <input type="hidden" name="revision" value={draft.revision} />
        <div className="flex flex-wrap gap-2">
          {templates.map((t) => (
            <button
              type="button"
              key={t.name}
              className="rounded-lg border border-boutique-line px-3 py-2 text-sm"
              onClick={() =>
                setDraft({
                  ...draft,
                  title: t.name,
                  shortText: t.short,
                  details: t.details,
                  enabled: false,
                })
              }
            >
              {t.name}
            </button>
          ))}
        </div>
        <p className="text-xs text-boutique-muted">
          Заменете датите и стойностите в квадратни скоби в шаблона преди
          включване.
        </p>
        <label className="block text-sm font-medium">
          Име за администратора
          <input
            name="title"
            maxLength={100}
            className={adminFieldClass}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        <label className="block text-sm font-medium">
          Кратък текст за банера · до 160 символа
          <textarea
            name="shortText"
            rows={2}
            maxLength={160}
            className={adminFieldClass}
            value={draft.shortText}
            onChange={(e) => setDraft({ ...draft, shortText: e.target.value })}
          />
          <span className="text-xs text-boutique-muted">
            {draft.shortText.length}/160 · Препоръчително до 90 символа за
            телефон.
          </span>
        </label>
        <label className="block text-sm font-medium">
          Подробности и текст при поръчка
          <textarea
            name="details"
            rows={5}
            maxLength={2000}
            className={adminFieldClass}
            value={draft.details}
            onChange={(e) => setDraft({ ...draft, details: e.target.value })}
          />
          <span className="text-xs text-boutique-muted">
            Ако е празно, се използва краткият текст.
          </span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Показване от
            <input
              name="startsAt"
              type="text"
              placeholder="ДД/ММ/ГГГГ ЧЧ:ММ"
              className={adminFieldClass}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Показване до
            <input
              name="endsAt"
              type="text"
              placeholder="ДД/ММ/ГГГГ ЧЧ:ММ"
              className={adminFieldClass}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
        <div className="space-y-3">
          {(
            [
              ["enabled", "Включено"],
              ["sticky", "Остава видимо при скролиране"],
              [
                "requireAcceptance",
                "Изисква потвърждение при продуктова поръчка",
              ],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                name={key}
                checked={draft[key]}
                onChange={(e) =>
                  setDraft({ ...draft, [key]: e.target.checked })
                }
              />
              {label}
            </label>
          ))}
        </div>
        <p className="text-xs text-boutique-muted">
          Затварянето на банера не е потвърждение при поръчка. Записванията за
          работилници не се блокират.
        </p>
        <div className="rounded-xl border border-boutique-line p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Преглед на банера</h3>
            <button
              type="button"
              className="text-sm underline"
              onClick={() => setMobile(!mobile)}
            >
              {mobile ? "Компютър" : "Телефон"}
            </button>
          </div>
          <div className={mobile ? "max-w-[375px]" : ""}>
            <div className="flex items-center gap-3 bg-[#526447] px-4 py-2 text-xs leading-snug text-white">
              <p className="min-w-0 flex-1 break-words">
                {draft.shortText || "Краткият текст ще се появи тук."}
              </p>
              <span className="shrink-0 underline">Подробности</span>
            </div>
          </div>
          <div className="mt-3 whitespace-pre-wrap rounded-lg bg-boutique-bg p-3 text-sm">
            {announcementText(draft) || "Подробният текст ще се появи тук."}
          </div>
          {draft.requireAcceptance ? (
            <button
              type="button"
              className="mt-3 rounded-lg bg-[#526447] px-4 py-2 text-sm text-white"
            >
              Прочетох и приемам този срок
            </button>
          ) : null}
        </div>
        {state.message ? (
          <p
            role="status"
            className={
              state.ok ? "text-sm text-green-800" : "text-sm text-red-700"
            }
          >
            {state.message}
          </p>
        ) : null}
        <button
          disabled={pending || Boolean(error)}
          className="rounded-lg bg-boutique-ink px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Запазване…" : "Запази съобщението"}
        </button>
      </form>
      <details className="mt-8 border-t border-boutique-line pt-4">
        <summary className="cursor-pointer font-semibold">
          История · {history.length} последни версии
        </summary>
        <div className="mt-3 space-y-3">
          {history.map((a) => (
            <div
              key={a.revision}
              className="rounded-lg border border-boutique-line p-3"
            >
              <p className="text-sm font-semibold">
                {a.title || "Съобщение"} ·{" "}
                {new Date(a.updatedAt).toLocaleString("bg-BG", {
                  timeZone: "Europe/Sofia",
                })}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{a.shortText}</p>
              <button
                type="button"
                className="mt-2 text-sm underline"
                onClick={() => restore(a)}
              >
                Използвай като чернова
              </button>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
