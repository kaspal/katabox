// Progress → By pattern: every pattern with what is solved, its rating, its Learn topics and
// the next problem (ADR 0019, 0033).
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Card, ProgressStrip } from "@/components/parts";
import { PatternLearnLinks } from "@/components/PatternLearnLinks";
import { DifficultyLabel, usePatternLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRatings } from "@/lib/plan";
import { usePatterns } from "@/lib/practice";
import { RatingBadge } from "@/practice/rating";

const GRID = "grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(330px,1fr))]";

export function Patterns() {
  const { t } = useTranslation();
  const patternLabel = usePatternLabel();
  const patterns = usePatterns(), ratings = useRatings();
  if (patterns.isPending)
    return (
      <div className={GRID}>
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-44 rounded-card" />
        ))}
      </div>
    );
  if (patterns.error) return <ErrorNotice error={patterns.error} onRetry={() => void patterns.refetch()} />;
  if ((patterns.data ?? []).length === 0) return <p className="text-muted-foreground">{t("practice.patterns.empty")}</p>;
  return (
    <ul className={GRID} aria-label={t("practice.patterns.title")} data-testid="pattern-map">
      {patterns.data!.map((p) => {
        const solved = t("practice.patterns.solved", { solved: p.solved, total: p.total });
        const rating = ratings.data?.patterns.find((r) => r.pattern === p.pattern)?.rating;
        return (
          <li key={p.pattern} data-testid={`pattern-${p.pattern}`}>
            <Card as="div" className="flex h-full flex-col gap-3 px-[22px] py-[18px]">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[17px] leading-snug font-bold">{patternLabel(p.pattern)}</h2>
                <span className="flex-none text-[13px] tabular-nums text-muted-foreground">{solved}</span>
              </div>
              <ProgressStrip value={p.solved} total={p.total} label={`${patternLabel(p.pattern)}: ${solved}`} />
              {rating && <RatingBadge view={rating} />}
              <PatternLearnLinks pattern={p.pattern} className="text-[13px]" />
              <div className="mt-auto flex items-center justify-between gap-3">
                {p.solved === p.total || !p.next ? (
                  <span className="inline-flex min-h-9 items-center gap-1.5 text-verdict-accepted">
                    <CheckCircle2 aria-hidden className="size-4" />
                    {t("practice.patterns.done")}
                  </span>
                ) : (
                  <Link to="/problems/$problemId" params={{ problemId: p.next.id }} className="flex min-h-9 min-w-0 flex-wrap items-center gap-x-2.5 font-semibold hover:underline">
                    {t("practice.patterns.next", { title: p.next.title })}
                    <DifficultyLabel difficulty={p.next.difficulty} className="flex-none text-[13px] font-normal" />
                  </Link>
                )}
                <Button asChild variant="ghost" size="sm" className="flex-none">
                  <Link to="/library" search={{ pattern: p.pattern }}>
                    {t("practice.patterns.browse")}
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
