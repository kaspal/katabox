// Home → Today (ADR 0041, 0052): today's session, in order, with what is done marked.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Mark, rowClass, SideBox } from "@/components/parts";
import { DifficultyLabel, usePatternLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useContinue } from "@/lib/queries";
import { relativeTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Session, SessionItem } from "@/practice/home/session";

export function TodayBox({ session, isPending, error, onRetry }: { session: Session | undefined; isPending: boolean; error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  const items = session?.items ?? [];
  return (
    <SideBox
      title={<span className="text-[19px]">{t("home.session.label")}</span>}
      titleId="home-session-title"
      note={
        session &&
        items.length > 0 && (
          <span className="text-sm">
            <span data-testid="session-progress">{t("home.session.progress", { done: session.done, total: items.length })}</span>, <span data-testid="session-minutes">{t("home.session.about", { minutes: session.totalMinutes })}</span>
          </span>
        )
      }
      className="px-6 py-5"
      data-testid="session-card"
    >
      {isPending ? (
        [0, 1, 2].map((i) => <Skeleton key={i} className="h-[62px] w-full rounded-xl" />)
      ) : error || !session ? (
        <ErrorNotice error={error} onRetry={onRetry} />
      ) : items.length === 0 ? (
        <p className="text-muted-foreground">{t("home.session.empty")}</p>
      ) : (
        <ol className="flex flex-col gap-2" data-testid="session-items">
          {items.map((item, i) => (
            <Row key={`${item.kind}-${item.problemId ?? ""}`} item={item} n={i + 1} />
          ))}
        </ol>
      )}
      {session && !session.firstOpen && items.length > 0 && <p className="font-semibold text-verdict-accepted">{t("home.session.allDone")}</p>}
      <div className="mt-auto flex gap-2.5 pt-1">
        {session?.firstOpen && (
          <Button asChild size="lg" className="h-[50px] flex-1 low:h-11">
            <Link {...session.firstOpen.route} data-testid="session-start">
              {t("home.session.start")}
            </Link>
          </Button>
        )}
        <Button asChild variant="secondary" size="lg" className="h-[50px] px-[18px] low:h-11">
          <Link to="/settings" search={{ section: "practice" }}>
            {t("home.session.customise")}
          </Link>
        </Button>
      </div>
    </SideBox>
  );
}

function Row({ item, n }: { item: SessionItem; n: number }) {
  const { t, i18n } = useTranslation();
  const patternLabel = usePatternLabel();
  const c = useContinue().data;
  const facts: React.ReactNode[] = [];
  if (item.kind === "continue")
    facts.push(c && c.problem_id === item.problemId ? t("home.continueEdited", { language: t(`languages.${c.language}`), when: relativeTime(c.updated_at, i18n.language) }) : t("home.session.sub.continue"));
  else {
    facts.push(t(`home.session.sub.${item.kind}`));
    // The daily that is also the path's next problem.
    if (item.onPath && item.kind === "daily") facts.push(<span className="font-semibold text-link" data-testid="on-path-badge">{t("home.session.onPath")}</span>);
    if (item.difficulty) facts.push(<DifficultyLabel difficulty={item.difficulty} className="align-bottom text-[13px]" />);
    if (item.pattern) facts.push(patternLabel(item.pattern));
  }
  return (
    <li data-testid={`session-item-${item.kind}`} data-done={item.doneToday || undefined}>
      <Link {...item.route} className={rowClass(false, "px-3.5 py-2")}>
        {item.doneToday ? (
          <Mark tone="ok">
            <Check aria-hidden strokeWidth={3} />
            <span className="sr-only">{t("home.session.doneLabel")}</span>
          </Mark>
        ) : (
          <Mark aria-hidden>{n}</Mark>
        )}
        <span className="min-w-0 flex-1">
          <span className={cn("block text-[15px] leading-snug font-semibold", item.doneToday && "text-muted-foreground")}>{item.kind === "kata" ? t("home.session.kind.kata") : t(`home.session.kind.${item.kind}`, { title: item.title ?? "" })}</span>
          <span className="block text-[13px] text-muted-foreground">
            {facts.map((f, i) => (
              <span key={i}>
                {i > 0 && ", "}
                {f}
              </span>
            ))}
          </span>
        </span>
        <span className="flex-none font-mono text-[13px] text-muted-foreground">{t("home.session.minutes", { minutes: item.minutes })}</span>
      </Link>
    </li>
  );
}
