// Library → quick look (Stage K5, screen 5): the selected problem at a glance: its statement's
// opening, its pattern as a pill with the pattern's lesson thumbnail (still; plays while
// hovered, the only moving scene on the page), "learn first", and Open / Add to list.
import { Suspense, lazy, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { GraduationCap } from "lucide-react";
import type { ProblemSummary } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DifficultyLabel, StatusIcon, usePatternLabel } from "@/components/Semantic";
import { PatternPill } from "@/components/PatternPill";
import { AddToListMenu } from "@/practice/shared";
import { useLearnByPattern, useProblem } from "@/lib/queries";
import { useMedia } from "@/learn/engine/media";

/** The quick look appears only where there is room beside the table. */
export const QUICK_LOOK_QUERY = "(min-width: 80rem)";

const TopicThumb = lazy(() => import("@/learn/thumb/TopicThumb"));

/** The statement's first paragraph as plain text, cut at about `max` characters. */
export function excerpt(markdown: string, max = 240): string {
  const para =
    markdown
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .find((p) => p && !p.startsWith("#") && !p.startsWith("```") && !p.startsWith("|")) ?? "";
  const text = para
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*?([^*]+)\*\*?/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\$([^$]*)\$/g, "$1")
    .replace(/\s+/g, " ");
  return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, "") + "…" : text;
}

export function QuickLook({ problem }: { problem: ProblemSummary | undefined }) {
  const wide = useMedia(QUICK_LOOK_QUERY);
  if (!wide || !problem) return null;
  return <QuickLookPanel problem={problem} />;
}

function QuickLookPanel({ problem }: { problem: ProblemSummary }) {
  const { t } = useTranslation();
  const patternLabel = usePatternLabel();
  const detail = useProblem(problem.id);
  const byPattern = useLearnByPattern();
  const [hover, setHover] = useState(false);
  const topic = byPattern.data?.find((p) => p.pattern === problem.pattern)?.topics[0];
  return (
    <aside
      aria-label={t("library.quickLook.label")}
      className="flex w-80 flex-none flex-col gap-3 overflow-auto rounded-lg border bg-card p-4"
      data-testid="quick-look"
    >
      <div className="flex items-start gap-2">
        <StatusIcon status={problem.status} />
        <h2 className="min-w-0 flex-1 text-base font-bold leading-tight">{problem.title}</h2>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <DifficultyLabel difficulty={problem.difficulty} />
        <PatternPill pattern={problem.pattern}>{patternLabel(problem.pattern)}</PatternPill>
      </div>
      {detail.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : detail.data ? (
        <p className="text-[13px] leading-relaxed text-muted-foreground" data-testid="quick-look-excerpt">
          {excerpt(detail.data.statement)}
        </p>
      ) : null}
      {topic && (
        <div className="space-y-2">
          <div
            className="overflow-hidden rounded-xl border-[1.5px] border-border"
            onPointerEnter={() => setHover(true)}
            onPointerLeave={() => setHover(false)}
          >
            <Suspense fallback={<div className="h-[110px] bg-panel2" />}>
              <TopicThumb topic={topic.id} playing={hover} height={110} />
            </Suspense>
          </div>
          <Link
            to="/learn/$subject/$topic"
            params={{ subject: topic.subject, topic: topic.id }}
            className="flex items-center gap-1.5 text-[13px] text-primary hover:underline"
            data-testid="quick-look-learn"
          >
            <GraduationCap aria-hidden className="size-4" />
            {t("library.quickLook.learnFirst", { topic: topic.title })}
          </Link>
        </div>
      )}
      <div className="mt-auto flex items-center gap-2">
        <Button asChild size="sm">
          <Link to="/problems/$problemId" params={{ problemId: problem.id }}>
            {t("library.quickLook.open")}
          </Link>
        </Button>
        <AddToListMenu problem={problem.id} />
      </div>
    </aside>
  );
}
