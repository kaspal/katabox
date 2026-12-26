// The side menu (ADR 0052): the logo with the DEV DATA badge under it, the five places, and
// at the bottom the running timers, Search and Settings. In a narrow window it shows icons
// only, with tooltips; in a low one its items get lower. It never scrolls.
import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { DEV_NAV, NAV, NAV_SETTINGS, isLit, type NavItem } from "@/app/nav";
import { Logo } from "@/components/Logo";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MENU_ICONS, useMedia } from "@/lib/media";
import { PREVIEW } from "@/lib/build";
import { useAppInfo } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { InterviewTimer } from "@/practice/interview";
import { FocusTimer } from "@/practice/focus";

const itemClass = (lit: boolean) =>
  cn(
    "flex h-[62px] min-h-9 w-20 shrink flex-col items-center justify-center gap-[5px] rounded-xl border border-transparent text-center text-xs leading-tight transition-colors narrow:h-12 narrow:w-12 low:h-[46px] low:gap-0.5",
    lit
      ? "border-card-line bg-accent-soft font-bold text-selected-foreground"
      : "font-medium text-muted-foreground hover:bg-accent hover:text-foreground",
  );

/** The words are hidden in a narrow window: a tooltip says them there. */
function WithTip({ tip, children }: { tip: string; children: React.ReactElement }) {
  const icons = useMedia(MENU_ICONS);
  if (!icons) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{tip}</TooltipContent>
    </Tooltip>
  );
}

function MenuLink({ item, path }: { item: NavItem; path: string }) {
  const { t } = useTranslation();
  const lit = isLit(item, path);
  const label = t(item.labelKey);
  return (
    <WithTip tip={label}>
      <Link
        to={item.to}
        aria-label={label}
        aria-current={lit ? "page" : undefined}
        // The router marks an exact match itself; `isLit` adds the pages behind it.
        activeOptions={{ exact: true }}
        data-tour={item.to === "/learn" ? "learn" : undefined}
        className={itemClass(lit)}
      >
        <item.icon aria-hidden className="size-[22px] flex-none low:size-5" />
        <span className="narrow:hidden">{label}</span>
      </Link>
    </WithTip>
  );
}

/** Under the logo: this is a development build, or KataBox Preview. */
function BuildBadge({ word, hint, testId }: { word: string; hint: string; testId: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge tabIndex={0} className="mb-1 max-w-[92%] flex-none bg-dev-badge px-1.5 text-center leading-tight font-bold whitespace-normal text-dev-badge-foreground" data-testid={testId}>
          {word}
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="right">{hint}</TooltipContent>
    </Tooltip>
  );
}

export function SideMenu({ hidden, onSearch }: { hidden: boolean; onSearch: () => void }) {
  const { t } = useTranslation();
  const info = useAppInfo();
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav
      hidden={hidden}
      aria-label={t("nav.label")}
      className={cn(
        "h-full min-h-0 w-24 flex-col items-center gap-1.5 overflow-hidden border-r border-card-line bg-rail pt-[18px] pb-4 narrow:w-16 low:gap-1 low:pt-3 low:pb-2",
        hidden ? "hidden" : "flex",
      )}
    >
      <Logo className="size-[42px] flex-none low:size-9" aria-hidden />
      {PREVIEW && <BuildBadge word={t("app.preview")} hint={t("app.previewHint")} testId="preview-badge" />}
      {info.data?.dev_data && <BuildBadge word={t("app.devData")} hint={t("app.devDataHint")} testId="dev-data-badge" />}
      {!PREVIEW && !info.data?.dev_data && <span aria-hidden className="h-3 flex-none low:h-1" />}
      {NAV.map((item) => (
        <MenuLink key={item.to} item={item} path={path} />
      ))}
      <span aria-hidden className="min-h-0 flex-1" />
      <InterviewTimer place="menu" />
      <FocusTimer place="menu" />
      {DEV_NAV.map((item) => (
        <MenuLink key={item.to} item={item} path={path} />
      ))}
      <WithTip tip={`${t("nav.search")} (Ctrl K)`}>
        <button
          type="button"
          onClick={onSearch}
          aria-label={t("nav.search")}
          aria-keyshortcuts="Control+K"
          className={itemClass(false)}
          data-testid="menu-search"
        >
          <Search aria-hidden className="size-[22px] flex-none low:size-5" />
          <span className="narrow:hidden">{t("nav.search")}</span>
        </button>
      </WithTip>
      <MenuLink item={NAV_SETTINGS} path={path} />
    </nav>
  );
}
