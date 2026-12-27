// Home → "Watch next" (ADR 0041): up to three Learn topics. 1: the path's next topic;
// 2: a watched topic with an unsolved linked problem (useTopicToReview); 3: an unwatched
// topic for the daily problem's pattern (the daily leans toward the weakest pattern), else
// the next unwatched one on the path, else in the catalogue. Thumbnails are the topics' own
// scenes (`learn/thumb/TopicThumb`, lazy): still, moving under the pointer or on focus only.
import { Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { LearnTopicSummary, ProblemSummary } from "@/bindings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Card, CardTitle } from "@/components/parts";
import { Skeleton } from "@/components/ui/skeleton";
import { useViewed } from "@/learn/engine/progress";
import { TopicLink } from "@/learn/parts";
import { useDailyProblem, usePracticePrefs } from "@/lib/practice";
import { useLearnByPattern, useLearnCatalog, useTopicToReview } from "@/lib/queries";
import type { PathProgress } from "@/practice/home/path";

type Pick = { topic: LearnTopicSummary; kind: "path" | "review" | "weak"; problem: ProblemSummary | null };

export const WATCH_CARDS = 3;

const TopicThumb = lazy(() => import("@/learn/thumb/TopicThumb"));

/** Up to three distinct topics, never one the session already offers (`exclude`): the
 * path's next topic, a watched topic to practise, then unwatched topics for the daily's
 * pattern, then along the path, then anywhere, until there are three. */
export function pickWatchNext(input: {
  path: PathProgress | null;
  review: { topic: LearnTopicSummary; problem: ProblemSummary } | null;
  patternTopics: LearnTopicSummary[];
  catalog: LearnTopicSummary[];
  viewed: ReadonlySet<string>;
  exclude?: ReadonlySet<string>;
}): Pick[] {
  const out: Pick[] = [];
  const taken = new Set<string>(input.exclude ?? []);
  const add = (p: Pick) => {
    if (out.length >= WATCH_CARDS || taken.has(p.topic.id)) return;
    taken.add(p.topic.id);
    out.push(p);
  };
  const path = input.path;
  if (path?.nextTopic) add({ topic: path.nextTopic, kind: "path", problem: path.nextProblem });
  if (input.review) add({ topic: input.review.topic, kind: "review", problem: input.review.problem });
  const fallbacks = [
    ...input.patternTopics,
    ...(path?.steps.slice(path.current + 1).map((s) => s.topic) ?? []),
    ...input.catalog,
  ];
  for (const topic of fallbacks) {
    if (out.length >= WATCH_CARDS) break;
    if (!input.viewed.has(topic.id)) add({ topic, kind: "weak", problem: null });
  }
  return out;
}

/** What to watch besides the large picture's topic. */
export function useWatchNext(path: PathProgress | null | undefined) {
  const { viewed } = useViewed(), prefs = usePracticePrefs();
  const catalog = useLearnCatalog(), byPattern = useLearnByPattern(), daily = useDailyProblem(prefs.daily);
  const review = useTopicToReview(viewed, prefs.learnReview && viewed.length > 0);
  const all = (catalog.data ?? []).flatMap((s) => s.topics);
  const pattern = daily.data?.problem.pattern;
  return {
    subjects: catalog.data ?? [],
    total: all.length,
    viewed: new Set(viewed),
    pending: catalog.isPending || byPattern.isPending || path === undefined,
    error: catalog.error ?? byPattern.error,
    refetch: () => {
      void catalog.refetch();
      void byPattern.refetch();
    },
    /** Never one the page already shows (`exclude`). */
    picks: (exclude: Iterable<string>) =>
      pickWatchNext({
        path: path ?? null,
        review: prefs.learnReview ? (review.data ?? null) : null,
        patternTopics: (byPattern.data ?? []).find((p) => p.pattern === pattern)?.topics ?? [],
        catalog: all,
        viewed: new Set(viewed),
        exclude: new Set(exclude),
      }),
  };
}

export function WatchNext({ next, exclude, moving, onMove }: { next: ReturnType<typeof useWatchNext>; exclude: string[]; /** The topic whose picture moves. */ moving: string | null; onMove: (id: string | null) => void }) {
  const { t } = useTranslation();
  const picks = next.pending || next.error ? [] : next.picks(exclude);
  return (
    <Card aria-labelledby="home-watch-title" className="grid flex-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 px-6 py-2.5 max-[1399px]:grid-cols-[minmax(0,1fr)_auto]" data-testid="watch-next">
      <CardTitle id="home-watch-title">{t("home.watch.title")}</CardTitle>
      <Link to="/learn/topics" search={{}} className="order-last inline-flex min-h-8 items-center font-semibold text-link hover:underline max-[1399px]:order-none">
        {t("home.watch.all", { count: next.total })}
      </Link>
      <div className="min-w-0 max-[1399px]:col-span-2">
        {next.pending ? (
          <Skeleton className="h-[58px] w-full rounded-xl" />
        ) : next.error ? (
          <ErrorNotice error={next.error} onRetry={next.refetch} />
        ) : picks.length === 0 ? (
          <p className="text-muted-foreground">{t("home.watch.empty")}</p>
        ) : (
          <ul className="grid grid-cols-3 gap-3 max-[1000px]:grid-cols-1">
            {picks.map((p) => (
              <li key={p.topic.id} onPointerEnter={() => onMove(p.topic.id)} onPointerLeave={() => onMove(null)} onFocus={() => onMove(p.topic.id)} onBlur={() => onMove(null)}>
                <WatchCard pick={p} subject={next.subjects.find((s) => s.id === p.topic.subject)?.name} playing={moving === p.topic.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function WatchCard({ pick, subject, playing }: { pick: Pick; subject: string | undefined; playing: boolean }) {
  const { t } = useTranslation();
  const { topic } = pick;
  return (
    <article className="relative flex h-full items-center gap-3.5 overflow-hidden rounded-xl border border-card-line bg-accent pr-3.5 transition-colors hover:bg-chip" data-testid={`watch-${pick.kind}`}>
      <Suspense fallback={<div aria-hidden className="h-[58px] w-[92px] flex-none" />}>
        <TopicThumb topic={topic.id} playing={playing} height={58} className="w-[92px] flex-none bg-transparent" />
      </Suspense>
      <div className="min-w-0 flex-1 py-1.5">
        <h3 className="leading-snug font-semibold">
          {/* The title link covers the card; the problem link below sits above it. */}
          <TopicLink topic={topic} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">
            {topic.title}
          </TopicLink>
        </h3>
        <p className="text-[13px] text-muted-foreground">
          {pick.kind === "path" ? (
            <>
              <span className="font-semibold text-link">{t("home.watch.onPath")}</span>
              {pick.problem && <>, {t("home.watch.before", { problem: pick.problem.title })}</>}
            </>
          ) : pick.kind === "review" && pick.problem ? (
            <>
              {t("home.watch.watched")}{" "}
              <Link to="/problems/$problemId" params={{ problemId: pick.problem.id }} className="relative z-10 font-semibold text-link hover:underline">
                {pick.problem.title}
              </Link>
            </>
          ) : (
            (subject ?? "")
          )}
        </p>
      </div>
    </article>
  );
}
