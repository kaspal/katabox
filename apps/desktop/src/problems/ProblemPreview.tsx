// The chosen problem beside the list (ADR 0052; mockup A2): its first example as a picture,
// what it asks, what to learn first, and what you did with it.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CalendarClock, CalendarPlus, GraduationCap } from "lucide-react";
import type { ProblemSummary } from "@/bindings";
import { AssistedLabel } from "@/components/AssistedLabel";
import { ErrorNotice } from "@/components/ErrorNotice";
import { DifficultyLabel, FixLabel, ModeLabel, PackLabel, usePatternLabel, useTagLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useReviewActions, useReviewState } from "@/lib/practice";
import { useLearnByPattern, useProblem } from "@/lib/queries";
import { AddToListMenu, formatDay } from "@/practice/shared";
import { ExamplePicture, ExampleText, useExample } from "./ExamplePicture";
import { useBest } from "./facts";
import type { ProblemView } from "@/bindings";

/** The statement's first paragraph as plain text. */
export function firstParagraph(markdown: string): string {
  const para = markdown.split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !/^(#|```|\||>)/.test(p)) ?? "";
  return para
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*?([^*]+)\*\*?/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\$([^$]*)\$/g, "$1")
    .replace(/\s+/g, " ");
}

const PICTURE = "h-[376px] flex-none max-[1399px]:h-[290px] [@media(max-height:860px)]:h-[262px] low:h-[200px]";
const side = "flex min-w-0 flex-col gap-1 rounded-xl border border-card-line bg-accent px-4 py-3";

function Example({ view, hold }: { view: ProblemView; hold: boolean }) {
  const { t } = useTranslation();
  const label = <span className="inline-flex h-9 items-center rounded-lg bg-float px-3.5 text-sm font-semibold text-muted-foreground">{t("problems.example", { n: 1 })}</span>;
  return <ExamplePicture key={view.id} problem={view} hold={hold} label={label} className={PICTURE} />;
}

function Values({ view }: { view: ProblemView }) {
  const example = useExample(view, 0);
  return example && <ExampleText example={example} />;
}

export function ProblemPreview({ problem, resting, assisted }: { problem: ProblemSummary; /** The list rests on this problem: its picture may be drawn. */ resting: boolean; assisted: boolean }) {
  const { t, i18n } = useTranslation();
  const patternLabel = usePatternLabel(), tagLabel = useTagLabel();
  const detail = useProblem(problem.id, resting);
  const topics = useLearnByPattern().data?.find((p) => p.pattern === problem.pattern)?.topics ?? [];
  const review = useReviewState(problem.id), actions = useReviewActions();
  const best = useBest(problem.id);
  const view = resting && detail.data?.id === problem.id ? detail.data : undefined;
  const status = problem.status ?? "todo";
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="problem-preview" data-problem={problem.id}>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        {view ? <Example view={view} hold={false} /> : <div className={`${PICTURE} bg-panel2`} />}
        <div className="flex flex-col gap-3.5 px-[30px] pt-6 pb-4 max-[1399px]:px-5 max-[1399px]:pt-4 low:pt-4">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-[26px] leading-tight font-[750] tracking-[-0.015em] narrow:text-xl">{problem.title}</h2>
            <DifficultyLabel difficulty={problem.difficulty} className="mt-1.5 flex-none font-bold" />
          </div>
          {(problem.mode !== "function" || problem.fix || problem.pack || assisted) && (
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <ModeLabel mode={problem.mode} />
              <FixLabel fix={problem.fix} />
              <PackLabel pack={problem.pack} />
              {assisted && <AssistedLabel />}
            </div>
          )}
          {detail.error ? <ErrorNotice error={detail.error} onRetry={() => void detail.refetch()} /> : view ? <p className="max-w-prose text-base leading-normal text-muted-foreground" data-testid="preview-text">{firstParagraph(view.statement)}</p> : <Skeleton className="h-12 w-full" />}
          {view && <Values view={view} />}
          <div className="grid grid-cols-2 gap-3 narrow:grid-cols-1">
            <div className={side}>
              <h3 className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                <GraduationCap aria-hidden className="size-4" />
                {t("problems.learn_first")}
              </h3>
              {topics.length === 0 ? (
                <p>{t("problems.no_topic")}</p>
              ) : (
                <ul data-testid="preview-topics">
                  {topics.slice(0, 3).map((x) => (
                    <li key={x.id}>
                      <Link to="/learn/$subject/$topic" params={{ subject: x.subject, topic: x.id }} search={{}} className="flex min-h-8 items-center font-semibold hover:text-link hover:underline">
                        {x.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className={side}>
              <h3 className="text-[13px] text-muted-foreground">{t("problems.you")}</h3>
              <p className="flex min-h-8 items-center font-semibold">{t(`problems.state.${status}`)}</p>
              {best && <p className="text-[13px] text-muted-foreground">{t("problems.best_long", { time: best })}</p>}
              {review.data && <p className="text-[13px] text-muted-foreground">{t("practice.review.inQueue", { date: formatDay(review.data.due_on, i18n.language) })}</p>}
            </div>
          </div>
          <p className="flex flex-wrap gap-1.5" aria-label={t("tag.label")}>
            {[patternLabel(problem.pattern), ...problem.tags.map(tagLabel)].filter((x, k, all) => all.indexOf(x) === k).map((x) => (
              <span key={x} className="rounded-full bg-chip px-2.5 py-1 text-[13px]">
                {x}
              </span>
            ))}
          </p>
        </div>
      </div>
      <div className="flex flex-none flex-wrap gap-3 px-[30px] pt-3 pb-7 max-[1399px]:gap-2 max-[1399px]:px-5 max-[1399px]:pb-5 low:pb-4">
        <Button asChild size="lg" className="h-[50px] min-w-28 flex-1 text-base max-[1399px]:px-3 low:h-11">
          <Link to="/problems/$problemId" params={{ problemId: problem.id }} data-testid="preview-open">
            {t(status === "solved" ? "problems.again" : status === "attempted" ? "problems.go_on" : "problems.solve")}
          </Link>
        </Button>
        <AddToListMenu problem={problem.id} size="lg" />
        {review.data === null && (
          <Button variant="secondary" size="lg" className="h-[50px] max-[1399px]:gap-2 max-[1399px]:px-4 low:h-11" title={t("practice.review.add")} disabled={actions.add.isPending} onClick={() => actions.add.mutate(problem.id)} data-testid="preview-review">
            <CalendarPlus aria-hidden className="size-4" />
            <span className="narrow:sr-only">{t("practice.review.add")}</span>
          </Button>
        )}
        {review.data && (
          <span className="flex h-[50px] items-center gap-2 px-2 text-sm font-semibold text-muted-foreground low:h-11">
            <CalendarClock aria-hidden className="size-4" />
            {t("problems.in_queue")}
          </span>
        )}
      </div>
    </div>
  );
}
