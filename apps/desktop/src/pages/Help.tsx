// Help (expansion M4): the user guide inside the app, by section, in the UI language.
// "Search everything" opens it at a section (`?section=`).
import { useEffect, useMemo } from "react";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Keyboard, Search } from "lucide-react";
import { openSearchEverything } from "@/app/SearchEverything";
import { openShortcuts } from "@/app/shortcuts";
import { Card, Page } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { docSections } from "@/lib/docs";
import { cn } from "@/lib/utils";
import { Markdown } from "@/workspace/problem/Markdown";

const route = getRouteApi("/help");

export function Help() {
  const { t, i18n } = useTranslation();
  const { section } = route.useSearch();
  const sections = useMemo(() => docSections(i18n.language), [i18n.language]);
  useEffect(() => {
    if (section) document.getElementById(`help-${section}`)?.scrollIntoView({ block: "start" });
  }, [section, sections]);
  return (
    <Page
      title={t("help.title")}
      className="max-w-[1400px]"
      fill
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={openShortcuts} aria-keyshortcuts="F1">
            <Keyboard aria-hidden />
            {t("shortcuts.open")}
          </Button>
          <Button variant="secondary" onClick={openSearchEverything}>
            <Search aria-hidden />
            {t("search.title")}
          </Button>
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 gap-5">
        <Card as="nav" aria-label={t("help.contents")} className="w-[290px] flex-none overflow-auto p-3 narrow:w-[230px]">
          <ul className="flex flex-col gap-1">
            {sections.map((s) => (
              <li key={s.id}>
                <Link
                  to="/help"
                  search={{ section: s.id }}
                  aria-current={section === s.id ? "true" : undefined}
                  className={cn("flex min-h-10 items-center rounded-xl px-3.5 py-1.5 font-semibold", section === s.id ? "bg-accent-soft text-selected-foreground hc:ring-2 hc:ring-ring hc:ring-inset" : "text-muted-foreground hover:bg-accent hover:text-foreground")}
                >
                  {s.title}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card as="div" className="min-w-0 flex-1 overflow-auto px-8 py-7 narrow:px-5" data-testid="help">
          <div className="max-w-[78ch] space-y-9 text-[15px]">
          {sections.map((s) => (
            <section key={s.id} id={`help-${s.id}`} aria-labelledby={`help-h-${s.id}`} className="scroll-mt-4">
              <h2 id={`help-h-${s.id}`} className="mb-2.5 text-xl font-bold">
                {s.title}
              </h2>
              <Markdown text={s.body} />
            </section>
          ))}
          </div>
        </Card>
      </div>
    </Page>
  );
}
