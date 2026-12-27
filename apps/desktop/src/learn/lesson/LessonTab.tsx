// The Lesson tab (ADR 0050, 0052): every step in a list, the current one open with its text,
// beside the stage it drives. A step already reached opens directly; the others come one by
// one with Next, which waits for an answer. The texts come in the content language; right
// and wrong are told by an icon and a word.
import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Check, CircleCheck, CircleX, ListChecks, Play } from "lucide-react";
import type { Lesson, ProblemSummary } from "@/bindings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { UseItHere } from "../parts";
import type { LessonPlayer } from "./useLesson";

/** A cost such as O(n log n), a set such as {4, 7} or a range such as 2-3 stays on one line. */
const whole = (text: string) =>
  text.replace(/O\([^)]*\)|\{[^}]{1,14}\}/g, (x) => x.replace(/ /g, "\u00a0")).replace(/(\d)-(?=\d)/g, "$1\u2011");

export function LessonTab({
  lesson,
  player: p,
  reached,
  problems,
  onFullRun,
  onQuiz,
}: {
  lesson: Lesson;
  player: LessonPlayer;
  /** The farthest step read so far, or the last one once the lesson is done. */
  reached: number;
  problems: ProblemSummary[];
  onFullRun: () => void;
  onQuiz: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const title = useRef<HTMLHeadingElement>(null);
  const s = lesson.steps[p.step]!;
  const next = lesson.steps[p.step + 1];
  const total = lesson.steps.length;
  const right = p.answer !== null && p.answer === s.question?.answer;

  // A new step: its title takes the focus and is read out with its text. Not on opening.
  const shown = useRef(p.step);
  useEffect(() => {
    if (shown.current === p.step) return;
    shown.current = p.step;
    title.current?.focus();
  }, [p.step]);

  const open = (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2 text-[13px]">
        <span className="text-muted-foreground" data-testid="lesson-step">
          {t("learn.lesson.step", { step: p.step + 1, total })}
        </span>
        <span className="rounded-md bg-warn-soft px-2 py-0.5 font-semibold text-verdict-error hc:outline-1 hc:outline-border" data-tag={s.tag}>
          {t(`learn.lesson.tag.${s.tag}`)}
        </span>
      </div>
      <div className="flex flex-col gap-2.5">
        <h2
          ref={title}
          tabIndex={-1}
          aria-describedby={`${id}-body`}
          className="rounded text-xl leading-snug font-[750] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {s.title}
        </h2>
        <p id={`${id}-body`} className="text-[17px] leading-relaxed low:text-[15px]" data-testid="lesson-body">
          {whole(s.body)}
        </p>
        {s.tip && !p.asking && (
          <p className="border-l-[3px] border-primary/60 pl-3 leading-relaxed text-muted-foreground" data-testid="lesson-tip">
            {whole(s.tip)}
          </p>
        )}
      </div>

      {s.question && (
        <div role="group" aria-label={t("learn.lesson.question")} className="flex flex-wrap gap-2">
          {s.question.options.map((o, k) => {
            const good = !p.asking && k === s.question!.answer;
            const bad = !p.asking && k === p.answer && !good;
            return (
              <button
                key={k}
                type="button"
                disabled={!p.asking}
                aria-pressed={p.answer === k}
                aria-keyshortcuts={`${k + 1}`}
                onClick={() => p.pick(k)}
                className={cn(
                  "flex min-h-10 min-w-24 flex-1 items-center justify-center gap-1.5 rounded-lg border-[1.5px] bg-card px-3 py-1.5 font-semibold transition-colors enabled:hover:bg-chip",
                  good && "border-verdict-accepted",
                  bad && "border-verdict-wrong",
                  !p.asking && !good && !bad && "opacity-60",
                )}
              >
                {good && <CircleCheck role="img" aria-label={t("learn.lesson.right_answer")} className="size-4 flex-none text-verdict-accepted" />}
                {bad && <CircleX role="img" aria-label={t("learn.lesson.your_answer")} className="size-4 flex-none text-verdict-wrong" />}
                {o}
              </button>
            );
          })}
        </div>
      )}
      <div role="status">
        {s.question && !p.asking && (p.ended || !p.playing) && (
          <p className="leading-relaxed" data-testid="lesson-after">
            <b className={right ? "text-verdict-accepted" : "text-verdict-wrong"}>
              {right ? t("learn.lesson.right") : t("learn.lesson.wrong")}
            </b>{" "}
            {whole(s.question.after)}
          </p>
        )}
      </div>

    </div>
  );
  const buttons = (
      <div className="flex flex-none flex-wrap gap-2.5 px-5 pt-2 pb-5 low:px-3 low:pb-3">
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="size-[54px] flex-none rounded-xl low:size-11"
          aria-label={t("learn.lesson.back")}
          disabled={p.step === 0}
          onClick={() => p.go(p.step - 1)}
        >
          <ArrowLeft aria-hidden className="size-4" />
        </Button>
        {next ? (
          <Button
            type="button"
            size="lg"
            className="h-auto min-h-[54px] min-w-40 flex-1 py-1.5 text-base whitespace-normal low:min-h-11"
            disabled={p.asking}
            aria-keyshortcuts="Enter"
            onClick={() => p.go(p.step + 1)}
            data-testid="lesson-next"
          >
            {p.asking ? t("learn.lesson.pick") : t("learn.lesson.next", { what: next.short })}
            {!p.asking && <ArrowRight aria-hidden className="size-4" />}
          </Button>
        ) : (
          <>
            <Button type="button" size="lg"
            className="h-auto min-h-[54px] min-w-40 flex-1 py-1.5 text-base whitespace-normal low:min-h-11" disabled={p.asking} onClick={onFullRun} data-testid="lesson-full-run">
              <Play aria-hidden className="size-4" />
              {p.asking ? t("learn.lesson.pick") : t("learn.lesson.full_run")}
            </Button>
            <Button type="button" variant="secondary" size="lg" className="h-auto min-h-[54px] flex-1 py-1.5 whitespace-normal low:min-h-11" disabled={p.asking} onClick={onQuiz} data-testid="lesson-quiz">
              <ListChecks aria-hidden className="size-4" />
              {t("learn.lesson.quiz")}
            </Button>
          </>
        )}
      </div>
  );
  // Next's own rule: on only one step at a time, and not before the answer; back at any time.
  const canOpen = (k: number) => k < p.step || (!p.asking && k <= Math.max(reached, p.step + 1));

  return (
    <section aria-label={t("learn.lesson.label")} className="flex h-full min-h-0 flex-col" data-testid="lesson">
      <ol className="flex min-h-0 flex-1 flex-col gap-1 overflow-auto px-5 pt-1 pb-3 low:px-3" aria-label={t("learn.lesson.steps")}>
        {lesson.steps.map((x, k) =>
          k === p.step ? (
            <li key={x.id} aria-current="step" className="rounded-[18px] border border-card-line bg-accent p-3 pb-4">
              <div className="flex gap-3">
                <span aria-hidden className="flex size-8 flex-none items-center justify-center rounded-[10px] bg-primary text-sm font-bold text-primary-foreground">
                  {k + 1}
                </span>
                {open}
              </div>
            </li>
          ) : (
            <li key={x.id}>
              <button type="button" disabled={!canOpen(k)} onClick={() => p.go(k)} className="flex min-h-[54px] w-full items-center gap-3 rounded-[18px] px-3 text-left font-semibold text-muted-foreground enabled:hover:bg-accent enabled:hover:text-foreground low:min-h-11" data-lesson-step={k}>
                <span className={cn("flex size-8 flex-none items-center justify-center rounded-[10px] text-sm font-bold", k < p.step || k <= reached ? "bg-ok-soft text-verdict-accepted" : "bg-chip")}>
                  {k < p.step || k < reached ? <Check role="img" aria-label={t("learn.lesson.read")} className="size-4" /> : k + 1}
                </span>
                {x.title}
              </button>
            </li>
          ),
        )}
        <li className="mt-auto pt-4">
          <UseItHere problems={problems} className="border-t pt-3" />
        </li>
      </ol>
      {buttons}
    </section>
  );
}
