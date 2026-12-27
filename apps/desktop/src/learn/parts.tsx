// What the Learn pages share (ADR 0052): a topic's mark and strip, its facts, the problems
// that use it, and where "Go on" leads.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Check, CheckCheck, Play, RotateCw } from "lucide-react";
import type { LearnTopic, LearnTopicSummary, ProblemSummary, TopicProgress } from "@/bindings";
import { DifficultyLabel, StatusIcon } from "@/components/Semantic";
import { cn } from "@/lib/utils";
import type { LastTopic, Lessons } from "./engine/progress";
import type { TopicTab } from "./topicsSearch";
import { isWatched, shownState, watchedOf, type States } from "./states";

const TONE: Record<TopicProgress, string> = {
  to_come: "bg-chip text-muted-foreground",
  watched: "bg-primary text-primary-foreground",
  solved: "bg-verdict-accepted text-card",
  rusty: "bg-verdict-error text-card",
  next: "bg-pick text-pick-foreground",
};
const SIGN = { watched: Check, solved: CheckCheck, rusty: RotateCw, next: Play } as const;

/** The square in front of a topic: its state as a sign, or its number while it is to come. */
export function TopicMark({ state, here, n, className }: { state: TopicProgress; /** The topic that is open, or one left half way. */ here?: "here" | "started"; n?: number; className?: string }) {
  const { t } = useTranslation();
  const Sign = here ? Play : state === "to_come" ? null : SIGN[state];
  const label = `${here ? `${t(here === "here" ? "learn.picker.here" : "learn.state.started")}, ` : ""}${t(`learn.state.${state}`)}`;
  return (
    <span role="img" aria-label={label} title={label} data-state={here ?? state} className={cn("flex size-[30px] flex-none items-center justify-center rounded-[10px] text-[13px] font-bold hc:outline-1 hc:outline-border", TONE[here ? "next" : state], className)}>
      {Sign ? <Sign aria-hidden className={cn("size-4", Sign === Play && "size-3 fill-current")} /> : n}
    </span>
  );
}

/** The small square of the open list. */
export function StateDot({ state, here = false }: { state: TopicProgress; here?: boolean }) {
  return <span aria-hidden className={cn("size-[9px] flex-none rounded-[3px] hc:outline-1 hc:outline-border", TONE[here ? "next" : state])} />;
}

/** One segment per topic in its state's colour; the words beside it give the count. */
export function StateStrip({ topics, states, next, label, className }: { topics: readonly string[]; states: States; /** The topic marked as the next one. */ next?: string; label: string; className?: string }) {
  return (
    <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={topics.length} aria-valuenow={watchedOf(states, topics)} className={cn("flex gap-1", className)} data-testid="segment-strip">
      {topics.map((id) => (
        <i key={id} className={cn("block h-[7px] flex-1 rounded hc:outline-1 hc:outline-border", TONE[shownState(states.get(id), id === next)])} />
      ))}
    </span>
  );
}

export function StateLegend({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {(["watched", "solved", "rusty"] as const).map((s) => (
        <li key={s} className="flex items-center gap-2">
          <i aria-hidden className={cn("block h-[7px] w-3.5 rounded", TONE[s])} />
          {t(`learn.state.${s}`)}
        </li>
      ))}
    </ul>
  );
}

/** "O(n log n), 6 steps, 4 min": what is known is shown. */
export function useFacts() {
  const { t } = useTranslation();
  return (o: { cost?: string; steps?: number | null; minutes?: number | null; problems?: number }) =>
    [
      o.cost && o.cost !== "—" ? o.cost : null,
      o.steps ? t("learn.facts.steps", { count: o.steps }) : null,
      o.minutes ? t("learn.facts.minutes", { count: o.minutes }) : null,
      o.problems ? t("learn.facts.problems", { count: o.problems }) : null,
    ]
      .filter(Boolean)
      .join(", ");
}

/** Tags, cost, in place and stable, as in the topic's Theory tab. */
export function TopicTraits({ topic, className }: { topic: LearnTopic; className?: string }) {
  const { t } = useTranslation();
  const chip = "rounded-full bg-chip px-2.5 py-1 hc:outline-1 hc:outline-border";
  return (
    <ul className={cn("flex flex-wrap gap-1.5 text-xs", className)} aria-label={t("learn.topic.traits")} data-testid="topic-traits">
      {topic.tags.map((tag) => (
        <li key={tag} className={cn(chip, "font-semibold")}>
          {t(`learn.tags.${tag}` as "learn.title")}
        </li>
      ))}
      {/* A topic about cost itself (Big-O growth) writes "—": no chip. */}
      {topic.complexity.average !== "—" && (
        <li className={cn(chip, "font-mono")}>
          {t(topic.subject === "sorting" ? "learn.topic.average" : "learn.topic.cost", { cost: topic.complexity.average })}
        </li>
      )}
      {/* Stability and in-place are sorting traits; other subjects leave them out. */}
      {topic.subject === "sorting" && (
        <>
          <li className={chip}>{topic.complexity.in_place ? t("learn.topic.in_place") : t("learn.topic.not_in_place")}</li>
          <li className={chip}>{topic.complexity.stable ? t("learn.topic.stable") : t("learn.topic.not_stable")}</li>
        </>
      )}
    </ul>
  );
}

/** "Then use it here": the topic's problems, each with its state and difficulty. */
export function UseItHere({ problems, className }: { problems: ProblemSummary[]; className?: string }) {
  const { t } = useTranslation();
  if (problems.length === 0) return null;
  return (
    <section aria-label={t("learn.use")} className={className} data-testid="use-it-here">
      <h3 className="px-2 pb-1 text-sm text-muted-foreground">{t("learn.use")}</h3>
      <ul>
        {problems.map((p) => (
          <li key={p.id}>
            <Link to="/problems/$problemId" params={{ problemId: p.id }} className="flex min-h-[34px] items-center gap-2 rounded-md px-2 py-1 hover:bg-chip">
              <span className="min-w-0 flex-1 font-semibold">{p.title}</span>
              {p.status && <StatusIcon status={p.status} />}
              <DifficultyLabel difficulty={p.difficulty} className="flex-none text-sm" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type GoOn = {
  kind: "step" | "start" | "again";
  /** The step to go on from, counted from 1, and how many there are. */
  step: number;
  total: number;
  /** The tab that holds that step; the lesson page picks its own without one. */
  tab?: TopicTab;
};

/** Where the user is in a topic: in its lesson, else in its full run, else at the start. */
export function goOnOf(topic: string, last: LastTopic | null, lessons: Lessons, states: States): GoOn {
  const lesson = lessons[topic], steps = states.get(topic)?.steps ?? 0;
  if (lesson && !lesson.done && lesson.step > 0) return { kind: "step", step: lesson.step + 1, total: Math.max(steps, lesson.step + 1), tab: "lesson" };
  if (last?.topic === topic && last.step > 0 && last.step < last.total - 1) return { kind: "step", step: last.step + 1, total: Math.max(last.total, last.step + 1), tab: "code" };
  return { kind: isWatched(states, topic) || lesson?.done ? "again" : "start", step: 1, total: steps };
}

/** The blue button's words for `goOnOf`. */
export function useGoOnLabel() {
  const { t } = useTranslation();
  return (g: GoOn) => (g.kind === "step" ? t("learn.go.step", { step: g.step }) : t(`learn.go.${g.kind}`));
}

export function TopicLink({ topic, tab, ...rest }: { topic: Pick<LearnTopicSummary, "id" | "subject">; tab?: TopicTab } & Omit<React.ComponentProps<"a">, "href">) {
  return <Link to="/learn/$subject/$topic" params={{ subject: topic.subject, topic: topic.id }} search={tab ? { tab } : {}} {...rest} />;
}
