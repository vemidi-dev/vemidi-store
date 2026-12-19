"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  activeAnnouncement,
  type Announcement,
} from "@/lib/announcements/model";
type NoticeContext = {
  announcement: Announcement | null;
  loading: boolean;
  error: boolean;
  refresh: () => Promise<void>;
};
const Context = createContext<NoticeContext>({
  announcement: null,
  loading: true,
  error: false,
  refresh: async () => {},
});
export function AnnouncementProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Announcement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const inflight = useRef<Promise<void> | null>(null);
  const pathname = usePathname();
  const admin = pathname.startsWith("/admin");
  const refresh = useCallback(async () => {
    if (inflight.current) return inflight.current;
    const request = (async () => {
      try {
        const response = await fetch("/api/announcements", {
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error("unavailable");
        const body = await response.json();
        setSettings(body.settings);
        setNow(Date.now());
        setError(false);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    })();
    inflight.current = request;
    try {
      await request;
    } finally {
      inflight.current = null;
    }
  }, []);
  useEffect(() => {
    if (admin) return;
    void refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30000);
    const focus = () => {
      void refresh();
    };
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [refresh, admin]);
  useEffect(() => {
    if (!settings) return;
    const boundary = [settings.startsAt, settings.endsAt]
      .filter((v): v is string => Boolean(v))
      .map(Date.parse)
      .filter((v) => v > now)
      .sort((a, b) => a - b)[0];
    if (!boundary) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(boundary - now + 10, 2147483647),
    );
    return () => clearTimeout(timer);
  }, [settings, now]);
  const announcement = settings ? activeAnnouncement(settings, now) : null;
  return (
    <Context.Provider
      value={{
        announcement: admin ? null : announcement,
        loading,
        error,
        refresh,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAnnouncement() {
  return useContext(Context);
}
