// Home's large picture (ADR 0052, mockup A1): the next thing on the path, or something new
// when the path is done. It plays once and rests; it plays again under the pointer.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Play } from "lucide-react";
import type { LearnTopicSummary, ProblemSummary } from "@/bindings";
import { Card, Whole } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { useLastTopic, useLessons } from "@/learn/engine/progress";
import { goOnOf, TopicLink, useGoOnLabel } from "@/learn/parts";
import { useTopicStates } from "@/learn/states";
import { LazyShowcase } from "@/learn/thumb/ShowcaseFrame";
import type { PathProgress } from "@/practice/home/path";

export type HeroPick = {
  topic: LearnTopicSummary;
  /** Its place on the path, from 1; null for a topic off the path. */
  step: number | null;
  /** Already watched: the problem is what is left. */
  watched: boolean;
  /** The first linked problem still to solve. */
  problem: ProblemSummary | null;
};

/** The path's current step; on a finished path the first suggestion, else its last step. */
export function heroOf(path: PathProgress | null, suggestion: { topic: LearnTopicSummary; problem: ProblemSummary | null } | undefined, viewed: ReadonlySet<string>): HeroPick | null {
  const now = path?.steps[path.current];
  if (now) return { topic: now.topic, step: path!.current + 1, watched: now.viewed, problem: now.nextUnsolved };
  if (suggestion) return { ...suggestion, step: null, watched: viewed.has(suggestion.topic.id) };
  const last = path?.steps.at(-1);
  return last ? { topic: last.topic, step: null, watched: true, problem: null } : null;
}

export function Hero({ pick, path, hold, className }: { pick: HeroPick; path: PathProgress | null; /** Another picture on the page moves. */ hold: boolean; className?: string }) {
  const { t } = useTranslation();
  const { topic, problem, watched } = pick;
  const { states } = useTopicStates(), { lessons } = useLessons(), [last] = useLastTopic();
  const go = goOnOf(topic.id, last, lessons, states), label = useGoOnLabel();
  const minutes = states.get(topic.id)?.minutes;
  const solveFirst = watched && !!problem;
  const watch = go.kind === "step" ? label(go) : watched ? t("home.hero.again") : minutes ? t("home.hero.watch", { count: minutes }) : t("home.hero.open");
  const big = "h-[50px] low:h-11 narrow:h-11";
  return (
    <Card aria-label={topic.title} className={className} data-testid="home-hero" data-topic={topic.id}>
        <LazyShowcase topic={topic.id} input={last?.topic === topic.id ? last.input : undefined} frame={go.tab === "code" ? go.step - 1 : undefined} hold={hold} className="absolute inset-0">
          <div data-side className="absolute inset-y-0 left-0 flex w-[min(420px,48%)] flex-col items-start justify-end pb-[30px] pl-8 low:pb-5 low:pl-6">
            <p className="mb-1.5 font-semibold text-link" data-testid="hero-kind">
              {pick.step !== null ? t("home.hero.path", { step: pick.step, total: path!.steps.length }) : path ? t("home.hero.finished", { path: path.path.title }) : t("home.watch.title")}
            </p>
            <h2 className="text-[clamp(26px,2.4vw,38px)] leading-[1.1] font-[780] tracking-[-0.025em]"><Whole text={topic.title} /></h2>
            <p className="mt-2.5 mb-5 text-base text-muted-foreground low:mb-3">{solveFirst ? t("home.hero.solve", { problem: problem.title }) : t(problem ? "home.hero.then" : "home.hero.short")}</p>
            <div className="flex flex-wrap gap-2.5">
              {solveFirst && (
                <Button asChild size="lg" className={big}>
                  <Link to="/problems/$problemId" params={{ problemId: problem.id }}>
                    {t("home.hero.problem")}
                  </Link>
                </Button>
              )}
              <Button asChild size="lg" variant={solveFirst ? "secondary" : "default"} className={big}>
                <TopicLink topic={topic} tab={go.tab}>
                  <Play aria-hidden className="size-[18px]" />
                  {watch}
                </TopicLink>
              </Button>
              {!solveFirst && problem && (
                <Button asChild variant="secondary" size="lg" className={big}>
                  <Link to="/problems/$problemId" params={{ problemId: problem.id }}>
                    {t("home.hero.problem")}
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </LazyShowcase>
    </Card>
  );
}
