// A pattern as a stage pill (Stage K5, screen 5): the pattern's name on a family tint, outlined
// in ink. The family is fixed per pattern (a stable hash), so the same pattern always looks
// the same in the Library, the workspace and Progress; the name is always shown.
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useLearnByPattern } from "@/lib/queries";
import { cn } from "@/lib/utils";

const PILL_FAMILIES = ["blue", "orange", "yellow", "green", "violet", "sand"] as const;

export function patternFamily(pattern: string): (typeof PILL_FAMILIES)[number] {
  let h = 0;
  for (const ch of pattern) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PILL_FAMILIES[h % PILL_FAMILIES.length]!;
}

export function PatternPill({ pattern, children, className }: { pattern: string; children: ReactNode; className?: string }) {
  const f = patternFamily(pattern);
  return (
    <span
      className={cn("inline-flex max-w-full items-center truncate rounded-lg border-[1.5px] border-ol px-2 py-0.5 text-[11.5px] font-bold", className)}
      style={{ background: `var(--fam-${f}-top)`, color: "var(--on-fam)" }}
      data-pattern={pattern}
      data-family={f}
    >
      {children}
    </span>
  );
}

/** The pattern's name as plain words, a link to its first Learn topic when there is one. */
export function PatternLessonLink({ pattern, label, className }: { pattern: string; label: string; className?: string }) {
  const { t } = useTranslation();
  const topic = useLearnByPattern().data?.find((p) => p.pattern === pattern)?.topics[0];
  if (!topic) return <span className={cn("font-semibold text-muted-foreground", className)}>{label}</span>;
  return (
    <Link to="/learn/$subject/$topic" params={{ subject: topic.subject, topic: topic.id }} title={t("learn.patternLinks.prefix") + " " + topic.title} className={cn("inline-flex min-h-8 items-center rounded-md font-semibold text-link hover:underline", className)} data-testid="header-pattern">
      {label}
    </Link>
  );
}

/** The workspace's pattern pill: links to the pattern's first Learn lesson when there is one
 * (kb-app learn_by_pattern), else a plain pill. */
export function PatternLessonPill({ pattern, label }: { pattern: string; label: string }) {
  const { t } = useTranslation();
  const byPattern = useLearnByPattern();
  const topic = byPattern.data?.find((p) => p.pattern === pattern)?.topics[0];
  if (!topic) return <PatternPill pattern={pattern}>{label}</PatternPill>;
  return (
    <Link
      to="/learn/$subject/$topic"
      params={{ subject: topic.subject, topic: topic.id }}
      title={t("learn.patternLinks.prefix") + " " + topic.title}
      className="rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
      data-testid="pattern-lesson"
    >
      <PatternPill pattern={pattern} className="hover:brightness-95">
        {label} →
      </PatternPill>
    </Link>
  );
}
