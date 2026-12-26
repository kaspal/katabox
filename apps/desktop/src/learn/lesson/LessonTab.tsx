// The Lesson tab (ADR 0050): one step's text at a time, beside the stage it drives. The
// texts come in the content language; right and wrong are told by an icon and a word.
import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, CircleCheck, CircleX, ListChecks, Play } from "lucide-react";
import type { Lesson } from "@/bindings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LessonPlayer } from "./useLesson";

/** A cost such as O(n log n), a set such as {4, 7} or a range such as 2-3 stays on one line. */
const whole = (text: string) =>
  text.replace(/O\([^)]*\)|\{[^}]{1,14}\}/g, (x) => x.replace(/ /g, "\u00a0")).replace(/(\d)-(?=\d)/g, "$1\u2011");

export function LessonTab({
  lesson,
  player: p,
  onFullRun,
  onQuiz,
}: {
  lesson: Lesson;
  player: LessonPlayer;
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

  return (
    <section aria-label={t("learn.lesson.label")} className="flex min-h-full flex-col gap-4 p-4 text-sm" data-testid="lesson">
      <div aria-hidden className="flex gap-1.5" data-testid="lesson-bars">
        {lesson.steps.map((x, k) => (
          <i key={x.id} className="block h-1.5 flex-1 overflow-hidden rounded bg-border">
            <i
              className="block h-full rounded bg-primary"
              style={{ width: `${k < p.step ? 100 : k > p.step || p.asking ? 0 : ((p.at + 1) / p.count) * 100}%` }}
            />
          </i>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground" data-testid="lesson-step">
          {t("learn.lesson.step", { step: p.step + 1, total })}
        </span>
        <span
          className="rounded-md border-[1.5px] border-ol px-2 py-0.5 font-semibold"
          style={{ background: "var(--fam-orange-top)", color: "var(--on-fam)" }}
          data-tag={s.tag}
        >
          {t(`learn.lesson.tag.${s.tag}`)}
        </span>
      </div>
      <div className="flex flex-col gap-2.5">
        <h2
          ref={title}
          tabIndex={-1}
          aria-describedby={`${id}-body`}
          className="rounded text-lg font-bold leading-snug outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {s.title}
        </h2>
        <p id={`${id}-body`} className="text-[15px] leading-relaxed" data-testid="lesson-body">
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
                  "flex min-h-10 min-w-24 flex-1 items-center justify-center gap-1.5 rounded-lg border-[1.5px] px-3 py-1.5 font-semibold transition-colors enabled:hover:bg-accent",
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

      <div className="sticky bottom-0 -mx-4 -mb-4 mt-auto flex flex-wrap gap-2 border-t bg-card p-4">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11 flex-none"
          aria-label={t("learn.lesson.back")}
          disabled={p.step === 0}
          onClick={() => p.go(p.step - 1)}
        >
          <ArrowLeft aria-hidden className="size-4" />
        </Button>
        {next ? (
          <Button
            type="button"
            className="h-auto min-h-11 min-w-40 flex-1 whitespace-normal py-1.5"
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
            <Button type="button" className="h-auto min-h-11 min-w-40 flex-1 whitespace-normal py-1.5" disabled={p.asking} onClick={onFullRun} data-testid="lesson-full-run">
              <Play aria-hidden className="size-4" />
              {p.asking ? t("learn.lesson.pick") : t("learn.lesson.full_run")}
            </Button>
            <Button type="button" variant="outline" className="h-auto min-h-11 flex-1 whitespace-normal py-1.5" disabled={p.asking} onClick={onQuiz} data-testid="lesson-quiz">
              <ListChecks aria-hidden className="size-4" />
              {t("learn.lesson.quiz")}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
