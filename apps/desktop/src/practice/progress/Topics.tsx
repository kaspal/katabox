// Progress → By topic: solved by tag, and Learn topics viewed to the end per subject.
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorNotice } from "@/components/ErrorNotice";
import { ProgressStrip, SideBox } from "@/components/parts";
import { useTagLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useViewed } from "@/learn/engine/progress";
import { useSolvedBreakdown } from "@/lib/progress";
import { useLearnCatalog } from "@/lib/queries";

/** The largest topics first; "Show all" lists the rest. */
const SHOWN = 24;
const GRID = "grid gap-x-10 gap-y-3 [grid-template-columns:repeat(auto-fill,minmax(270px,1fr))]";

function CountBar({ link, name, text, value, total }: { link: ReactNode; name: string; text: string; value: number; total: number }) {
  return (
    <>
      <div className="flex min-h-8 items-center justify-between gap-3">
        {link}
        <span className="flex-none text-[13px] tabular-nums text-muted-foreground">{text}</span>
      </div>
      <ProgressStrip value={value} total={total} label={`${name}: ${text}`} />
    </>
  );
}
const LINK = "inline-flex min-h-8 min-w-0 items-center font-semibold hover:underline";

export function Topics() {
  const { t } = useTranslation();
  const tagLabel = useTagLabel();
  const breakdown = useSolvedBreakdown(), catalog = useLearnCatalog(), { viewed } = useViewed();
  const seen = useMemo(() => new Set(viewed), [viewed]);
  const [all, setAll] = useState(false);
  const tags = breakdown.data?.by_tag ?? [];
  return (
    <div className="flex flex-col gap-4">
      <SideBox title={t("progress.topics.title")} data-testid="by-topic">
        {breakdown.error ? (
          <ErrorNotice error={breakdown.error} onRetry={() => void breakdown.refetch()} />
        ) : breakdown.isPending ? (
          <Skeleton className="h-40 w-full" />
        ) : tags.length === 0 ? (
          <p className="text-muted-foreground">{t("progress.topics.empty")}</p>
        ) : (
          <ul className={GRID}>
            {tags.slice(0, all ? undefined : SHOWN).map((c) => (
              <li key={c.tag} data-testid={`topic-${c.tag}`}>
                <CountBar
                  link={
                    <Link to="/library" search={{ tag: c.tag }} className={LINK}>
                      {tagLabel(c.tag)}
                    </Link>
                  }
                  name={tagLabel(c.tag)}
                  text={t("practice.patterns.solved", { solved: c.solved, total: c.total })}
                  value={c.solved}
                  total={c.total}
                />
              </li>
            ))}
          </ul>
        )}
        {tags.length > SHOWN && (
          <Button variant="secondary" className="mt-1 self-start" aria-expanded={all} onClick={() => setAll(!all)} data-testid="topics-all">
            {all ? t("progress.topics.fewer") : t("progress.topics.all", { count: tags.length })}
          </Button>
        )}
      </SideBox>
      <SideBox title={t("progress.learn.title")} data-testid="learn-viewed">
        {catalog.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : catalog.error ? (
          <ErrorNotice error={catalog.error} onRetry={() => void catalog.refetch()} />
        ) : (
          <ul className={GRID}>
            {(catalog.data ?? []).map((s) => {
              const done = s.topics.filter((x) => seen.has(x.id)).length;
              return (
                <li key={s.id} data-testid={`learn-subject-${s.id}`}>
                  <CountBar
                    link={
                      <Link to="/learn/topics" search={{ subject: s.id }} className={LINK}>
                        {s.name}
                      </Link>
                    }
                    name={s.name}
                    text={t("progress.learn.viewed", { viewed: done, total: s.topics.length })}
                    value={done}
                    total={s.topics.length}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </SideBox>
    </div>
  );
}
