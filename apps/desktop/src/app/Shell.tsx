import { useEffect, useState } from "react";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CommandPalette } from "@/app/CommandPalette";
import { ShortcutsDialog } from "@/app/ShortcutsDialog";
import { WhatsNewDialog, useWhatsNew } from "@/app/WhatsNew";
import { useAppReady } from "@/app/appReady";
import { useKataboxLinks } from "@/app/links";
import { SideMenu } from "@/app/SideMenu";
import { onOpenPalette, onOpenShortcuts, openPalette } from "@/app/shortcuts";
import { SearchEverything, onOpenSearchEverything } from "@/app/SearchEverything";
import { useFocusMode } from "@/lib/focus";
import { useAppInfo, useLanguages } from "@/lib/queries";
import { Welcome } from "@/onboarding/Welcome";
import { useOnboardingDone } from "@/onboarding/state";
import { FocusNotice } from "@/practice/focus";

/**
 * The welcome flow (features-content M2; it starts with ADR 0015's language install):
 * decided once, when the language list and `onboarding.done` first load, and kept until
 * the user finishes or skips it. Shown when asked again from Settings (`false`), or on a
 * first start (never decided) with no language installed. An install that already has a
 * language (an upgrade) is marked done without showing it.
 */
function useFirstRun() {
  const langs = useLanguages();
  const onboarding = useOnboardingDone();
  const [show, setShow] = useState<boolean | null>(null);
  useEffect(() => {
    if (!langs.data || !onboarding.loaded) return;
    if (onboarding.done === false) {
      setShow(true);
      return;
    }
    if (show !== null) return;
    const none = !langs.data.languages.some((l) => l.runtime_installed);
    if (onboarding.done === null && !none) onboarding.setDone(true);
    setShow(onboarding.done === null && langs.data.platform_supported && none);
  }, [langs.data, onboarding.loaded, onboarding.done, show]);
  return { show: show === true, hide: () => setShow(false), onboarding };
}

/** The side menu and the page. The window itself never scrolls: `main` does. */
export function Shell() {
  const { t } = useTranslation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const info = useAppInfo();
  // Show the main window (and close the splash) after this first render (ADR 0041).
  useAppReady(!info.isPending);
  // katabox:// links from other apps (ADR 0044).
  useKataboxLinks();
  const { focus } = useFocusMode();
  const firstRun = useFirstRun();
  const whatsNew = useWhatsNew(info.data?.app_version, firstRun.onboarding, firstRun.show);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Settings and the dev screens stay reachable from the menu.
  const gated = firstRun.show && !pathname.startsWith("/settings") && !pathname.startsWith("/dev");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setSearchOpen((open) => !open);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (e.key === "F1" && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    const off = onOpenShortcuts(() => setShortcutsOpen(true));
    const offPalette = onOpenPalette(() => setPaletteOpen(true));
    const offSearch = onOpenSearchEverything(() => setSearchOpen(true));
    return () => {
      window.removeEventListener("keydown", onKey);
      off();
      offPalette();
      offSearch();
    };
  }, []);

  return (
    <div
      className={
        focus ? "grid h-full grid-cols-[minmax(0,1fr)] overflow-hidden" : "grid h-full grid-cols-[auto_minmax(0,1fr)] overflow-hidden"
      }
      data-focus={focus || undefined}
    >
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary text-primary-foreground focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:px-3 focus:py-2 focus:text-sm focus:font-medium"
        onClick={(e) => {
          // The router uses the hash: move focus instead of navigating.
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
        data-testid="skip-link"
      >
        {t("app.skipToContent")}
      </a>
      <SideMenu hidden={focus} onSearch={openPalette} />

      <main id="main" tabIndex={-1} className="relative h-full min-h-0 min-w-0 overflow-auto outline-none">
        {gated ? (
          <Welcome onClose={firstRun.hide} />
        ) : (
          <Outlet />
        )}
      </main>

      <FocusNotice />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <SearchEverything open={searchOpen} onOpenChange={setSearchOpen} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      {info.data && (
        <WhatsNewDialog open={whatsNew.show} version={info.data.app_version} onClose={whatsNew.hide} />
      )}
    </div>
  );
}
