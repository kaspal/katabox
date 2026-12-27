// The Practice tab (ADR 0029): "predict the next step" questions, then the linked
// catalogue problems. Right and wrong answers are marked with an icon and a word.
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CircleCheck, CircleX } from "lucide-react";
import type { ProblemSummary, QuizQuestion, ReadingLink } from "@/bindings";
import { Button } from "@/components/ui/button";
import { DifficultyLabel, StatusIcon, usePatternLabel } from "@/components/Semantic";
import { cn } from "@/lib/utils";
import type { TopicView } from "../canvas/useTopicView";
import type { Step, TracerDef } from "../engine/types";
import { runTrace } from "../engine/useTrace";
import { QuizScene } from "../quiz/QuizScene";
import { TRACERS } from "../tracers";

type Run = { def: TracerDef; steps: readonly Step[] };

function Question({ q, n, total, run, view }: { q: QuizQuestion; n: number; total: number; run: Run | null; view: TopicView }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === q.answer, shown = run && q.step !== null ? { ...run, step: q.step } : null;
  return (
    <fieldset className="@container min-w-0 rounded-[18px] border border-card-line bg-accent p-4" data-testid="quiz-question">
      <legend className="sr-only">{t("learn.practice.question", { n, total })}</legend>
      <div className="mb-1 text-xs font-medium text-muted-foreground" aria-hidden>
        {t("learn.practice.question", { n, total })}
      </div>
      <div className={cn(shown && "grid gap-x-5 gap-y-3 @[36rem]:grid-cols-2")}>
      {/* The moment the question is about; the right answer plays the next step. A question
          about no moment has no picture: any one would seem to belong to it. */}
      {shown && <QuizScene {...shown} answered={right} view={view} />}
      <div className="min-w-0">
      <p className="mb-3 text-[15px] leading-relaxed">{q.prompt}</p>
      <div className="flex flex-col gap-1.5">
        {q.options.map((o, k) => {
          const chosen = picked === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={chosen}
              disabled={picked !== null && !chosen}
              onClick={() => setPicked(k)}
              className={cn(
                "flex min-h-10 items-center gap-2 rounded-lg border bg-card px-3.5 py-1.5 text-left text-sm transition-colors hover:bg-chip disabled:opacity-60",
                chosen && right && "border-verdict-accepted",
                chosen && !right && "border-verdict-wrong",
              )}
            >
              {chosen &&
                (right ? (
                  <CircleCheck aria-hidden className="size-4 flex-none text-verdict-accepted" />
                ) : (
                  <CircleX aria-hidden className="size-4 flex-none text-verdict-wrong" />
                ))}
              {o}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div role="status" className="mt-3 text-sm">
          <p className={cn("font-semibold", right ? "text-verdict-accepted" : "text-verdict-wrong")}>
            {right ? t("learn.practice.correct") : t("learn.practice.incorrect")}
          </p>
          {right ? (
            <p className="mt-1 leading-relaxed text-muted-foreground">{q.explain}</p>
          ) : (
            <Button variant="outline" size="sm" className="mt-2" onClick={() => setPicked(null)}>
              {t("learn.practice.again")}
            </Button>
          )}
        </div>
      )}
      </div>
      </div>
    </fieldset>
  );
}

export function PracticeTab({
  quiz,
  topic,
  input,
  problems,
  reading = [],
  view = "2d",
}: {
  quiz: QuizQuestion[];
  /** The topic and its default input: the run that questions point at. */
  topic?: string;
  input?: number[];
  problems: ProblemSummary[];
  /** Reading exercises linked to this topic (expansion M7). */
  reading?: ReadingLink[];
  view?: TopicView;
}) {
  const { t } = useTranslation();
  const run = useMemo((): Run | null => {
    const def = topic ? TRACERS[topic] : undefined, r = def && input && quiz.length > 0 ? runTrace(def, input) : null;
    return def && r && "steps" in r ? { def, steps: r.steps } : null;
    // The input's contents, not its identity, decide the run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic, input?.join(), quiz.length > 0]);
  const patternLabel = usePatternLabel();
  return (
    <div className="flex flex-col gap-3 p-4 text-sm">
      <h2 className="text-base font-bold">{t("learn.practice.quiz")}</h2>
      {quiz.map((q, k) => (
        <Question key={k} q={q} n={k + 1} total={quiz.length} run={run} view={view} />
      ))}
      <h2 className="mt-3 text-base font-bold">{t("learn.practice.problems")}</h2>
      {problems.length === 0 && <p className="text-muted-foreground">{t("learn.practice.no_problems")}</p>}
      <ul className="flex flex-col gap-2" data-testid="linked-problems">
        {problems.map((p) => (
          <li key={p.id}>
            <Link
              to="/problems/$problemId"
              params={{ problemId: p.id }}
              className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-xl border border-card-line bg-accent px-3.5 py-2 hover:bg-chip"
            >
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <StatusIcon status={p.status} />
                {p.title}
              </span>
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs">
                <DifficultyLabel difficulty={p.difficulty} />
                <span className="text-muted-foreground">{patternLabel(p.pattern)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {reading.length > 0 && (
        <>
          <h2 className="mt-3 text-base font-bold">{t("reading.practiceHeading")}</h2>
          <ul className="flex flex-col gap-2" data-testid="linked-reading">
            {reading.map((r) => (
              <li key={r.id}>
                <Link
                  to="/learn/reading/$set"
                  params={{ set: r.set }}
                  search={{ item: r.n }}
                  className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-card-line bg-accent px-3.5 py-2 hover:bg-chip"
                >
                  <span className="font-medium">{t("reading.linkTitle", { set: r.set_title, n: r.n })}</span>
                  <span className="text-xs text-muted-foreground">{t(`exercise.kind.${r.kind}`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
