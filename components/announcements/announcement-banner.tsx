"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAnnouncement } from "./announcement-provider";
import { announcementText } from "@/lib/announcements/model";
export function AnnouncementBanner() {
  const { announcement: a } = useAnnouncement();
  const [dismissed, setDismissed] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    try {
      setDismissed(
        sessionStorage.getItem("vemidi-dismissed-announcement") || "",
      );
    } catch {}
  }, []);
  useEffect(() => {
    dialog.current?.close();
  }, [a?.revision]);
  if (!a || (!a.requireAcceptance && dismissed === a.revision)) return null;
  return (
    <>
      <aside
        aria-label="Важно съобщение"
        className="border-b border-white/15 bg-[#526447] text-white"
      >
        <div className="mx-auto flex max-w-[90rem] items-center gap-2 px-4 py-2 text-[11px] leading-snug sm:gap-4 sm:px-8 sm:text-xs">
          <p className="min-w-0 flex-1 break-words line-clamp-2 sm:line-clamp-none">
            {a.shortText}
          </p>
          <button
            type="button"
            className="shrink-0 rounded px-1 py-1 font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
            onClick={() => dialog.current?.showModal()}
          >
            Подробности
          </button>
          {!a.requireAcceptance ? (
            <button
              type="button"
              aria-label="Скрий съобщението"
              className="shrink-0 rounded px-2 py-1 text-lg leading-none"
              onClick={() => {
                setDismissed(a.revision);
                try {
                  sessionStorage.setItem(
                    "vemidi-dismissed-announcement",
                    a.revision,
                  );
                } catch {}
              }}
            >
              ×
            </button>
          ) : null}
        </div>
      </aside>
      <dialog
        ref={dialog}
        aria-labelledby={id}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-boutique-line bg-white p-6 text-boutique-ink shadow-xl backdrop:bg-black/40"
      >
        <h2 id={id} className="font-heading text-2xl">
          Важно съобщение
        </h2>
        <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed">
          {announcementText(a)}
        </p>
        <button
          type="button"
          className="mt-5 rounded-lg bg-[#526447] px-5 py-2.5 text-sm font-semibold text-white"
          onClick={() => dialog.current?.close()}
        >
          Затвори
        </button>
      </dialog>
    </>
  );
}
export function AnnouncementSiteTop({ children }: { children: ReactNode }) {
  const { announcement } = useAnnouncement();
  const admin = usePathname().startsWith("/admin");
  const sticky = Boolean(announcement?.sticky) && !admin;
  return (
    <>
      <div className="sticky top-0 z-50 shadow-[0_1px_0_rgb(44_40_37_/0.05)]">
        {children}
        {sticky ? <AnnouncementBanner /> : null}
      </div>
      {!sticky && !admin ? <AnnouncementBanner /> : null}
    </>
  );
}
