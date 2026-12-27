// Home's last row (ADR 0041, 0052): this week, what to keep fresh, what is solved and the
// study plan. What Settings → Practice turns off leaves no gap.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Flame } from "lucide-react";
import type { Difficulty } from "@/bindings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { SideBox } from "@/components/parts";
import { DifficultyLabel } from "@/components/Semantic";
import { Skeleton } from "@/components/ui/skeleton";
import { useKataOverview } from "@/lib/kata";
import { usePlan } from "@/lib/plan";
import { usePracticePrefs, useReviewsDue, useStreak } from "@/lib/practice";
import { dayDate } from "@/lib/progress";
import { useProblems } from "@/lib/queries";
import { useToday } from "@/lib/today";
import { cn } from "@/lib/utils";
import { useWeekActivity } from "@/practice/home/week";
import { planLeft } from "@/practice/planLeft";
import { ReviewMenu } from "@/practice/ReviewMenu";

const BOX = "gap-2 px-[22px] py-4";
const LINK = "inline-flex min-h-8 items-center font-semibold text-link hover:underline";

export function WeekCard() {
  const { t, i18n } = useTranslation();
  const week = useWeekActivity(), { daily, rusty } = usePracticePrefs();
  const streak = useStreak(), kata = useKataOverview(rusty);
  const narrow = new Intl.DateTimeFormat(i18n.language, { weekday: "narrow" }), long = new Intl.DateTimeFormat(i18n.language, { weekday: "long" });
  return (
    <SideBox
      title={t("home.week.title")}
      titleId="home-week-title"
      className={BOX}
      data-testid="week-card"
      note={
        <span className="flex flex-wrap gap-x-3 text-sm">
          {daily && (
            <span className="flex items-center gap-1.5 font-bold text-verdict-error" data-testid="week-daily-streak" title={t("home.week.daily")}>
              <Flame aria-hidden className="size-[18px]" />
              <span className="sr-only">{t("home.week.daily")}: </span>
              {t("progress.side.days", { count: streak.data ?? 0 })}
            </span>
          )}
          {rusty && <span data-testid="week-kata-streak">{t("home.week.kata")} {kata.data?.streak ?? 0}</span>}
        </span>
      }
    >
      {week.isPending ? (
        <Skeleton className="mt-2 h-9 w-full" />
      ) : week.error || !week.days ? (
        <ErrorNotice error={week.error} onRetry={week.refetch} />
      ) : (
        <ol className="mt-2 grid grid-cols-7 gap-2" data-testid="week-days">
          {week.days.map((d) => {
            const date = dayDate(d.day), active = d.submissions > 0;
            const label = t(active ? "home.week.dayActive" : "home.week.dayIdle", { day: long.format(date), count: d.submissions });
            const name = d.today ? `${label} (${t("home.week.today")})` : label;
            return (
              <li key={d.day}>
                <span
                  role="img"
                  aria-label={name}
                  title={name}
                  data-active={active || undefined}
                  data-today={d.today || undefined}
                  className={cn("flex h-9 flex-col items-center justify-center rounded-[11px] text-[13px] leading-none font-bold hc:border hc:border-border", active ? "bg-ok-soft text-verdict-accepted" : "bg-accent text-muted-foreground", d.today && "ring-2 ring-primary")}
                >
                  {narrow.format(date)}
                  {/* Not by colour alone. */}
                  {active && <i aria-hidden className="mt-1 block h-[3px] w-3.5 rounded-full bg-verdict-accepted" />}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </SideBox>
  );
}

/** Reviews and rusty problems, each with its own switch in Settings. */
export function FreshCard() {
  const { t } = useTranslation();
  const prefs = usePracticePrefs();
  if (!prefs.review && !prefs.rusty) return null;
  return (
    <SideBox title={t("home.fresh.title")} titleId="home-fresh-title" className={BOX} data-testid="keep-fresh">
      {prefs.review && <Reviews />}
      {prefs.rusty && <Rusty />}
    </SideBox>
  );
}

function Reviews() {
  const { t } = useTranslation();
  const reviews = useReviewsDue(), due = reviews.data ?? [];
  if (reviews.error) return <ErrorNotice error={reviews.error} onRetry={() => void reviews.refetch()} />;
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3" data-testid="review-card">
      <span className="text-muted-foreground">{reviews.isPending ? "\u00a0" : due.length === 0 ? t("home.fresh.reviewNone") : t("home.fresh.reviewDue", { count: due.length })}</span>
      {due.length > 0 && (
        <span className="flex items-center gap-1">
          <Link to="/problems/$problemId" params={{ problemId: due[0]!.problem.id }} search={{ review: true }} className={LINK}>
            {t("home.fresh.reviewOpen")}
          </Link>
          <ReviewMenu due={due} className="size-8" />
        </span>
      )}
    </div>
  );
}

function Rusty() {
  const { t } = useTranslation();
  const kata = useKataOverview(), count = kata.data?.rusty.length ?? 0;
  if (kata.error) return <ErrorNotice error={kata.error} onRetry={() => void kata.refetch()} />;
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3" data-testid="rusty-card">
      <span className="text-muted-foreground">{kata.isPending ? "\u00a0" : count === 0 ? t("home.fresh.rustyNone") : t("home.fresh.rustySome", { count })}</span>
      {count > 0 && (
        <Link to="/kata" className={LINK}>
          {t("home.fresh.rustyOpen")}
        </Link>
      )}
    </div>
  );
}

const LEVELS: readonly Difficulty[] = ["easy", "medium", "hard"];

export function SolvedCard() {
  const { t } = useTranslation();
  const problems = useProblems(), all = problems.data ?? [];
  const counts = LEVELS.map((d) => {
    const of = all.filter((p) => p.difficulty === d);
    return { d, total: of.length, solved: of.filter((p) => p.status === "solved").length };
  });
  const solved = counts.reduce((s, c) => s + c.solved, 0), total = counts.reduce((s, c) => s + c.total, 0);
  return (
    <SideBox
      title={t("home.solved")}
      titleId="home-solved-title"
      className={BOX}
      data-testid="solved-card"
      note={!problems.isPending && !problems.error && <span className="text-sm">{t("home.solvedOf", { solved, total })}</span>}
    >
      {problems.isPending ? (
        <Skeleton className="h-12 w-full" />
      ) : problems.error ? (
        <ErrorNotice error={problems.error} onRetry={() => void problems.refetch()} />
      ) : (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label={t("home.solvedAria", { solved, total })}>
          {counts.map((c) => (
            <li key={c.d} className="flex items-center gap-1.5">
              <DifficultyLabel difficulty={c.d} />
              <span className="font-mono text-[13px] text-muted-foreground tabular-nums" data-testid={`solved-${c.d}`}>
                {t("home.path.solved", { solved: c.solved, total: c.total })}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/progress" className={cn(LINK, "mt-auto self-start")}>
        {t("home.solvedOpen")}
      </Link>
    </SideBox>
  );
}

export function PlanCard() {
  const { t } = useTranslation();
  const today = useToday(), plan = usePlan(), p = plan.data;
  const { days, now, left } = p ? planLeft(p, today) : { days: 0, now: 0, left: 0 };
  return (
    <SideBox title={t("plan.card")} titleId="home-plan-title" className={BOX} data-testid="plan-card">
      {plan.isPending ? (
        <Skeleton className="h-10 w-full" />
      ) : plan.error ? (
        <ErrorNotice error={plan.error} />
      ) : (
        <>
          <p className="text-muted-foreground">
            {!p ? (
              t("home.fresh.planNone")
            ) : left === 0 ? (
              t("practice.hub.plan.done")
            ) : (
              <>
                <span>{now === 0 ? t("home.fresh.planNothing") : t("home.fresh.planToday", { count: now })}</span>. {t("home.fresh.planDays", { count: days })}
              </>
            )}
          </p>
          <Link to="/progress" search={{ tab: "plan" }} className={cn(LINK, "mt-auto self-start")}>
            {p ? t("practice.hub.plan.open") : t("plan.make")}
          </Link>
        </>
      )}
    </SideBox>
  );
}
