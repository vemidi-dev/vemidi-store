import { Suspense, type ReactNode } from "react";

import { AnnouncementProvider } from "@/components/announcements/announcement-provider";
import { AnnouncementSiteTop } from "@/components/announcements/announcement-banner";

import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { ScrollToTop } from "@/components/layout/scroll-to-top";

type SiteShellProps = {
  children: ReactNode;
};

function HeaderFallback() {
  return (
    <div>
      <header className="border-b border-boutique-line/70 bg-boutique-bg/95">
        <div className="mx-auto flex h-[4.25rem] max-w-6xl items-center px-5 sm:px-8 md:h-[4.75rem]">
          <div
            className="h-6 w-40 animate-pulse rounded bg-boutique-line/60"
            aria-hidden
          />
        </div>
      </header>
    </div>
  );
}

/**
 * Must stay a synchronous Server Component so it can sit inside `CartProvider` in the root layout.
 * `Header` is async and wrapped in `Suspense` for a valid RSC boundary.
 */
export function SiteShell({ children }: SiteShellProps) {
  return (
    <AnnouncementProvider>
      <div className="flex min-h-screen flex-col">
        <a
          href="#main-content"
          className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-lg bg-boutique-ink px-4 py-3 text-sm font-semibold text-boutique-paper shadow-boutique transition focus:translate-y-0"
        >
          Към основното съдържание
        </a>
        <AnnouncementSiteTop>
          <Suspense fallback={<HeaderFallback />}>
            <Header />
          </Suspense>
        </AnnouncementSiteTop>
        <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <ScrollToTop />
        <Footer />
      </div>
    </AnnouncementProvider>
  );
}
