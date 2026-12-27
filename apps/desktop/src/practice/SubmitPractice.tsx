// What a Submit did for practice (ADR 0019), shown under the result: the review outcome,
// the first review scheduled, the daily problem and the "Next" suggestion.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, CalendarCheck, CheckCircle2, RotateCcw } from "lucide-react";
import type { PracticeOutcome } from "@/bindings";
import { Button } from "@/components/ui/button";
import { DifficultyLabel, usePatternLabel } from "@/components/Semantic";
import { StreakBadge, formatDay } from "@/practice/shared";

export function SubmitPractice({
  practice,
  accepted,
  whatIf = null,
  onNote,
}: {
  practice: PracticeOutcome;
  accepted: boolean;
  /** The first harder version of this problem that is open now. */
  whatIf?: string | null;
  onNote?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const patternLabel = usePatternLabel();
  const review = practice.review;
  return (
    <div className="space-y-3" data-testid="submit-practice">
      {review && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5"
          data-testid="review-outcome"
        >
          <RotateCcw aria-hidden className="size-4 shrink-0" />
          {review.outcome === "scheduled"
            ? t("practice.review.passed", { date: formatDay(review.due_on, i18n.language) })
            : review.outcome === "graduated"
              ? t("practice.review.graduated")
              : t("practice.review.lapsedBanner")}
        </p>
      )}
      {practice.first_solve && !review && (
        <p className="flex items-center gap-2" data-testid="first-review">
          <CalendarCheck aria-hidden className="size-4 shrink-0" />
          {t("practice.review.scheduled", {
            date: formatDay(threeDaysFromToday(), i18n.language),
          })}
        </p>
      )}
      {practice.daily_solved && (
        <p className="flex items-center gap-3" data-testid="daily-solved">
          <span className="inline-flex items-center gap-1.5 font-medium text-verdict-accepted">
            <CheckCircle2 aria-hidden className="size-4" />
            {t("practice.daily.solved")}
          </span>
          <StreakBadge count={practice.streak} />
        </p>
      )}
      {accepted && (
        <section className="flex flex-wrap items-center gap-2" data-testid="next-card">
          {whatIf && (
            <Button asChild variant="secondary">
              <Link to="/problems/$problemId" params={{ problemId: whatIf }}>
                {t("practice.next.whatIf")}
              </Link>
            </Button>
          )}
          {onNote && (
            <Button variant="secondary" onClick={onNote}>
              {t("practice.next.note")}
            </Button>
          )}
          {practice.next ? (
            <>
              <Button asChild className="h-auto min-h-10 whitespace-normal">
                <Link to="/problems/$problemId" params={{ problemId: practice.next.id }}>
                  {t("practice.next.open", { title: practice.next.title })}
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
              <span className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
                <DifficultyLabel difficulty={practice.next.difficulty} />
                <span>{patternLabel(practice.next.pattern)}</span>
              </span>
            </>
          ) : (
            <p>{t("practice.next.allSolved")}</p>
          )}
        </section>
      )}
    </div>
  );
}

function threeDaysFromToday(): string {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
