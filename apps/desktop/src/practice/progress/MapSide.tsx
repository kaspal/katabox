// Beside the map (ADR 0052; mockups N9): what is solved, or the topics of the chosen place.
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";
import type { Difficulty } from "@/bindings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Card, ProgressStrip } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AssistedLabel, useAssistedSet } from "@/components/AssistedLabel";
import { TopicLink } from "@/learn/parts";
import { useKataOverview } from "@/lib/kata";
import { useRatings } from "@/lib/plan";
import { useStreak } from "@/lib/practice";
import { dayStartMs, useSolvedBreakdown, weekStart } from "@/lib/progress";
import { useToday } from "@/lib/today";
import { cn } from "@/lib/utils";
import { useFocusSessions } from "@/practice/focus";
import { useJournalOverview, useTagName } from "@/practice/journal";
import { Sparkline } from "@/practice/rating";
import { Tint } from "./MapPane";
import type { MapData } from "./useMap";

const TONE: Record<Difficulty, { bar: "ok" | "warn" | "bad"; text: string }> = {
  easy: { bar: "ok", text: "text-difficulty-easy" },
  medium: { bar: "warn", text: "text-difficulty-medium" },
  hard: { bar: "bad", text: "text-difficulty-hard" },
};
const SLIPS = 3;

function Fact({ label, children, testId }: { label: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <div className="min-w-0 flex-[1_1_130px] rounded-xl border border-card-line bg-accent px-4 py-2.5" data-testid={testId}>
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className="font-mono text-lg leading-snug font-bold tabular-nums">{children}</div>
    </div>
  );
}

function Rating() {
  const { t, i18n } = useTranslation();
  const ratings = useRatings(), overall = ratings.data?.overall;
  if (!overall || overall.events === 0) return <p className="max-w-32 text-right text-[13px] text-muted-foreground" data-testid="overall-rating">{t("rating.none")}</p>;
  const n = new Intl.NumberFormat(i18n.language).format(overall.rating);
  return (
    <div className="flex flex-col items-end" data-testid="overall-rating">
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} aria-label={t("rating.label", { rating: n })} className="rounded-md text-right" data-testid="rating">
            <span className="block font-mono text-[23px] leading-tight font-bold tabular-nums">{n}</span>
            <span className="block text-[13px] text-muted-foreground">{t("progress.side.rating")}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">{t("rating.help", { count: overall.events })}</TooltipContent>
      </Tooltip>
      <Sparkline points={overall.history.map((p) => p.rating)} width={96} />
    </div>
  );
}

function Solved() {
  const { t } = useTranslation();
  const today = useToday();
  const breakdown = useSolvedBreakdown(), streak = useStreak(), katas = useKataOverview(), focus = useFocusSessions(), journal = useJournalOverview();
  const assisted = useAssistedSet(), tagName = useTagName();
  const by = breakdown.data?.by_difficulty ?? [];
  const solved = by.reduce((a, d) => a + d.solved, 0), total = by.reduce((a, d) => a + d.total, 0);
  const week = dayStartMs(weekStart(today));
  const rounds = (focus.data ?? []).filter((s) => s.started_at >= week).reduce((a, s) => a + s.cycles, 0);
  const slips = journal.data?.tags.slice(0, SLIPS) ?? [];
  return (
    <>
      <div className="flex items-end justify-between gap-4">
        <div data-testid="stat-solved">
          <p className="text-[34px] leading-[1.1] font-[780] tracking-[-0.02em] whitespace-nowrap tabular-nums narrow:text-[28px]">{breakdown.data ? t("progress.map.of", { done: solved, total }) : "–"}</p>
          <p className="mt-0.5 text-muted-foreground">{t("progress.side.solved")}</p>
        </div>
        <Rating />
      </div>
      <section aria-label={t("progress.difficulty.title")} className="flex flex-col gap-3" data-testid="by-difficulty">
        {breakdown.error ? (
          <ErrorNotice error={breakdown.error} onRetry={() => void breakdown.refetch()} />
        ) : breakdown.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          by.map((d) => (
            <div key={d.difficulty} data-testid={`difficulty-${d.difficulty}`}>
              <div className="flex justify-between gap-3 font-semibold">
                <span className={TONE[d.difficulty].text}>{t(`difficulty.${d.difficulty}`)}</span>
                <span className="font-mono text-[13.5px] tabular-nums">
                  {d.solved} / {d.total}
                </span>
              </div>
              <ProgressStrip value={d.solved} total={d.total} tone={TONE[d.difficulty].bar} className="mt-1.5 h-2.5" label={`${t(`difficulty.${d.difficulty}`)}: ${t("practice.patterns.solved", { solved: d.solved, total: d.total })}`} />
            </div>
          ))
        )}
      </section>
      <div className="flex flex-wrap gap-2">
        <Fact label={t("progress.side.streak")} testId="stat-streak">
          {streak.data === undefined ? "–" : t("progress.side.days", { count: streak.data })}
        </Fact>
        <Fact label={t("progress.side.kataStreak")} testId="stat-kata-streak">
          {katas.data ? t("progress.side.days", { count: katas.data.streak }) : "–"}
        </Fact>
        <Fact label={t("progress.side.focus")} testId="stat-focus">
          {focus.data ? t("progress.side.thisWeek", { count: rounds }) : "–"}
        </Fact>
      </div>
      {assisted.size > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground" data-testid="stat-assisted">
          <AssistedLabel />
          {t("tutor.assisted.progress", { count: assisted.size })}
        </p>
      )}
      <section aria-labelledby="slips-title" data-testid="slips">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 id="slips-title" className="text-[15px] font-bold">
            {t("progress.side.slips")}
          </h2>
          {slips.length > 0 && (
            <Link to="/progress" search={{ tab: "mistakes" }} className="inline-flex min-h-8 items-center text-[13px] font-semibold text-link hover:underline">
              {t("progress.side.allSlips")}
            </Link>
          )}
        </div>
        {slips.length === 0 ? (
          <p className="mt-1 text-muted-foreground">{t("progress.side.noSlips")}</p>
        ) : (
          <ul>
            {slips.map((s) => (
              <li key={s.tag} className="flex min-h-7 items-center justify-between gap-3">
                <span className="text-muted-foreground">{tagName(s.tag)}</span>
                <span className="font-mono text-[13.5px] tabular-nums">{t("progress.side.times", { count: s.count })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="mt-auto text-muted-foreground">{t("progress.side.hint")}</p>
    </>
  );
}

export function MapSide({ map, at, onAt, onLit, className }: { map: MapData; at: string | null; onAt: (id: string | null) => void; onLit: (topic: string | null) => void; className?: string }) {
  const { t } = useTranslation();
  const place = map.subjects.find((s) => s.id === at);
  if (!place)
    return (
      <Card as="aside" aria-label={t("progress.side.solved")} className={cn("flex flex-col gap-4 px-6 py-5", className)} data-testid="map-side">
        <Solved />
      </Card>
    );
  const done = place.topics.filter((x) => (map.states.get(x.id)?.order ?? null) !== null).length;
  return (
    <Card as="aside" aria-label={place.name} className={cn("flex min-h-0 flex-col gap-3.5 px-6 py-5", className)} data-testid="map-side" data-place-open={place.id}>
      <div className="flex items-center gap-3">
        <Button variant="secondary" size="icon" className="size-11" aria-label={t("progress.map.back")} title={t("progress.map.back")} onClick={() => onAt(null)}>
          <ChevronLeft aria-hidden />
        </Button>
        <div className="min-w-0 flex-1" role="status">
          <h2 className="text-[21px] leading-tight font-[750]">{place.name}</h2>
          <p className="text-[13.5px] text-muted-foreground">{t("progress.map.learned", { done, count: place.topics.length })}</p>
        </div>
      </div>
      <ul className="-mx-2.5 flex min-h-0 flex-col gap-px [@media(min-height:940px)]:min-[1180px]:flex-1 [@media(min-height:940px)]:min-[1180px]:overflow-y-auto" onPointerLeave={() => onLit(null)} onBlur={() => onLit(null)}>
        {place.topics.map((x) => {
          const state = map.states.get(x.id)?.state ?? "to_come";
          return (
            <li key={x.id}>
              <TopicLink
                topic={x}
                onPointerEnter={() => onLit(x.id)}
                onFocus={() => onLit(x.id)}
                className={cn("flex min-h-[34px] items-center gap-3 rounded-lg px-3 py-1 hover:bg-chip", state === "next" && "bg-accent-soft")}
                data-testid={`map-topic-${x.id}`}
              >
                <Tint state={state} />
                <span className="min-w-0 flex-1 leading-tight font-semibold">{x.title}</span>
                <span className="flex-none text-[13px] text-muted-foreground">{t(`progress.map.state.${state}`)}</span>
              </TopicLink>
            </li>
          );
        })}
      </ul>
      <Button asChild size="lg" className="mt-auto h-[50px] flex-none">
        <Link to="/learn/topics" search={{ subject: place.id }}>
          {t("progress.map.open", { place: place.name })}
        </Link>
      </Button>
    </Card>
  );
}
