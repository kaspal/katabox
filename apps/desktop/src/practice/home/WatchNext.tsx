// Home → "Watch next" (ADR 0041): up to three Learn topics. 1: the path's next topic;
// 2: a watched topic with an unsolved linked problem (useTopicToReview); 3: an unwatched
// topic for the daily problem's pattern (the daily leans toward the weakest pattern), else
// the next unwatched one on the path, else in the catalogue. Thumbnails are the topics' own
// scenes looping their steps (Stage K4, `learn/thumb/TopicThumb`, lazy): at most one plays
// at a time (the hovered card, else the first), off-screen ones pause, motion off shows a
// still picture. Until they are loaded there is an empty box of the same height.
import { Suspense, lazy, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { LearnSubject, LearnTopicSummary, ProblemSummary } from "@/bindings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Skeleton } from "@/components/ui/skeleton";
import { useViewed } from "@/learn/engine/progress";
import { useDailyProblem, usePracticePrefs } from "@/lib/practice";
import { useLearnByPattern, useLearnCatalog, useTopicToReview } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { PathProgress } from "@/practice/home/path";
import { CARD } from "@/practice/home/TodayRow";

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

export function WatchNext({
  path,
  exclude = [],
}: {
  path: PathProgress | null | undefined;
  /** Topics the session already suggests watching. */
  exclude?: string[];
}) {
  const { t } = useTranslation();
  const { viewed } = useViewed();
  const prefs = usePracticePrefs();
  const catalog = useLearnCatalog();
  const byPattern = useLearnByPattern();
  const daily = useDailyProblem(prefs.daily);
  const review = useTopicToReview(viewed, prefs.learnReview && viewed.length > 0);
  const subjects = new Map((catalog.data ?? []).map((s) => [s.id, s]));
  const all = (catalog.data ?? []).flatMap((s) => s.topics);
  const pending = catalog.isPending || byPattern.isPending || path === undefined;
  const error = catalog.error ?? byPattern.error;
  const pattern = daily.data?.problem.pattern;
  // One moving scene in view: the hovered or focused card, else the first.
  const [hover, setHover] = useState<string | null>(null);
  const picks =
    pending || error
      ? []
      : pickWatchNext({
          path: path ?? null,
          review: prefs.learnReview ? (review.data ?? null) : null,
          patternTopics: (byPattern.data ?? []).find((p) => p.pattern === pattern)?.topics ?? [],
          catalog: all,
          viewed: new Set(viewed),
          exclude: new Set(exclude),
        });
  return (
    <section aria-labelledby="home-watch-title" data-testid="watch-next">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="home-watch-title" className="text-lg font-semibold">
          {t("home.watch.title")}
        </h2>
        <Link to="/learn" className="text-[13px] text-primary hover:underline">
          {t("home.watch.all", { count: all.length })}
        </Link>
      </div>
      {pending ? (
        <div className="grid gap-4 sm:grid-cols-2 min-[68.75rem]:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorNotice
          error={error}
          onRetry={() => {
            void catalog.refetch();
            void byPattern.refetch();
          }}
        />
      ) : picks.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("home.watch.empty")}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 min-[68.75rem]:grid-cols-3">
          {picks.map((p, i) => (
            <li
              key={p.topic.id}
              onPointerEnter={() => setHover(p.topic.id)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(p.topic.id)}
              onBlur={() => setHover(null)}
            >
              <WatchCard
                pick={p}
                subject={subjects.get(p.topic.subject)}
                playing={hover ? hover === p.topic.id : i === 0}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function WatchCard({ pick, subject, playing }: { pick: Pick; subject: LearnSubject | undefined; playing: boolean }) {
  const { t } = useTranslation();
  const { topic } = pick;
  return (
    <article
      className={cn(CARD, "relative overflow-hidden transition-colors hover:border-primary/50", pick.kind === "path" && "border-primary/40")}
      data-testid={`watch-${pick.kind}`}
    >
      <Suspense fallback={<div aria-hidden className="h-[110px] bg-panel2" />}>
        <TopicThumb topic={topic.id} playing={playing} height={110} />
      </Suspense>
      <div className="px-4 py-3">
        <h3 className="font-semibold">
          {/* The title link covers the card; the problem link below sits above it. */}
          <Link
            to="/learn/$subject/$topic"
            params={{ subject: topic.subject, topic: topic.id }}
            className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {topic.title}
          </Link>
        </h3>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {pick.kind === "path" ? (
            <>
              <span className="text-primary">{t("home.watch.onPath")}</span>
              {pick.problem && <> · {t("home.watch.before", { problem: pick.problem.title })}</>}
            </>
          ) : pick.kind === "review" && pick.problem ? (
            <>
              {t("home.watch.watched")}{" "}
              <Link
                to="/problems/$problemId"
                params={{ problemId: pick.problem.id }}
                className="relative z-10 text-primary hover:underline"
              >
                {pick.problem.title}
              </Link>
            </>
          ) : (
            (subject?.name ?? "")
          )}
        </p>
      </div>
    </article>
  );
}
