// "Review my solution" (ADR 0045, AI-4): after Accepted only. A summary, strengths, issues by
// severity, the complexity the AI reads from the code beside the profiler's estimate, a rubric
// labelled as the AI's opinion (never the verdict), alternatives, links checked against
// content.db by Rust, and three "What if…" threads.
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, type LucideIcon } from "lucide-react";
import type { AiRequest, ComplexityClass, LineRange, PractiseLink, ReviewOut, Severity } from "@/bindings";
import { PatternLessonPill } from "@/components/PatternPill";
import { usePatternLabel } from "@/components/Semantic";
import { cn } from "@/lib/utils";
import { notation } from "@/workspace/results/ComplexityPanel";
import { FollowupThread } from "@/tutor/FollowupThread";
import { LineChips, TutorMarkdown } from "@/tutor/parts";

const SEVERITIES: Severity[] = ["high", "medium", "low"];
const SEVERITY_ICON: Record<Severity, LucideIcon> = { high: AlertOctagon, medium: AlertTriangle, low: Info };
const RUBRIC = ["complexity", "readability", "robustness", "idiom"] as const;

/** The notation without spaces, case or exponent spelling, to compare the AI's reading with the
 * profiler's class ("O(n^2)" and "O(n²)" are the same). */
export function sameComplexity(read: string, estimate: ComplexityClass): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/\^2|\*\*2/g, "²")
      .replace(/\^n|\*\*n/g, "ⁿ")
      .replace(/·|\*/g, "");
  return norm(read) === norm(notation(estimate));
}

export function ScoreDots({ score }: { score: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-hidden>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={cn("size-2 rounded-full border border-foreground/50", i <= score && "bg-foreground/70")} />
      ))}
    </span>
  );
}

export function PractiseLinkItem({ link }: { link: PractiseLink }) {
  const patternLabel = usePatternLabel();
  const target = link.target;
  if (target.type === "pattern") {
    return (
      <span className="inline-flex items-center gap-2">
        <PatternLessonPill pattern={target.id} label={patternLabel(target.id)} />
        <span>{link.text}</span>
      </span>
    );
  }
  return target.type === "learn" ? (
    <Link to="/learn/$subject/$topic" params={{ subject: target.subject, topic: target.topic }} className="underline underline-offset-2">
      {link.text}
    </Link>
  ) : (
    <Link to="/problems/$problemId" params={{ problemId: target.id }} className="underline underline-offset-2">
      {link.text}
    </Link>
  );
}

export function ReviewAnswer({
  out,
  responseId,
  stale,
  estimate,
  build,
  onLines,
}: {
  out: ReviewOut;
  responseId: number;
  /** The code changed since the review (Arch D15): follow-ups are off. */
  stale: boolean;
  /** The profiler's estimate for the reviewed code, when one was measured. */
  estimate: ComplexityClass | null;
  build: () => AiRequest | null;
  onLines: (r: LineRange[]) => void;
}) {
  const { t } = useTranslation();
  const issues = out.issues ?? [];
  const disagree = estimate !== null && !sameComplexity(out.complexity.time, estimate);
  return (
    <div className="space-y-4 text-sm">
      <TutorMarkdown>{out.summary}</TutorMarkdown>

      {(out.strengths ?? []).length > 0 && (
        <section aria-labelledby="tutor-review-strengths" className="space-y-1">
          <h4 id="tutor-review-strengths" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("tutor.review.strengths")}
          </h4>
          <ul className="space-y-1">
            {out.strengths!.map((s, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <TutorMarkdown>{s}</TutorMarkdown>
              </li>
            ))}
          </ul>
        </section>
      )}

      {issues.length > 0 && (
        <section aria-labelledby="tutor-review-issues" className="space-y-2" data-testid="tutor-review-issues">
          <h4 id="tutor-review-issues" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("tutor.review.issues")}
          </h4>
          {SEVERITIES.filter((sev) => issues.some((i) => i.severity === sev)).map((sev) => {
            const Icon = SEVERITY_ICON[sev];
            return (
              <div key={sev} className="space-y-1.5" data-severity={sev}>
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  <Icon aria-hidden className="size-4" />
                  {t(`tutor.review.severity.${sev}`)}
                </p>
                <ul className="space-y-2">
                  {issues
                    .filter((i) => i.severity === sev)
                    .map((issue, i) => (
                      <li key={i} className="space-y-1 rounded-md border p-2">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{issue.title}</span>
                          <span className="rounded border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                            {t(`tutor.review.category.${issue.category}`)}
                          </span>
                        </p>
                        <TutorMarkdown>{issue.detail}</TutorMarkdown>
                        {(issue.lines ?? []).length > 0 && <LineChips ranges={issue.lines!} onLines={onLines} />}
                      </li>
                    ))}
                </ul>
              </div>
            );
          })}
        </section>
      )}

      <section aria-labelledby="tutor-review-complexity" className="space-y-1" data-testid="tutor-review-complexity">
        <h4 id="tutor-review-complexity" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("tutor.review.complexity")}
        </h4>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
          <dt className="text-muted-foreground">{t("tutor.review.time")}</dt>
          <dd className="font-mono">{out.complexity.time}</dd>
          <dt className="text-muted-foreground">{t("tutor.review.space")}</dt>
          <dd className="font-mono">{out.complexity.space}</dd>
          {estimate && (
            <>
              <dt className="text-muted-foreground">{t("tutor.review.profiler")}</dt>
              <dd className="font-mono" data-testid="tutor-review-profiler">
                {notation(estimate)}
              </dd>
            </>
          )}
        </dl>
        {out.complexity.note && <TutorMarkdown>{out.complexity.note}</TutorMarkdown>}
        {disagree && (
          <p className="flex items-start gap-2 text-xs" role="note" data-testid="tutor-review-disagree">
            <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            {t("tutor.review.disagree", { ai: out.complexity.time, profiler: notation(estimate!) })}
          </p>
        )}
      </section>

      <section aria-labelledby="tutor-review-rubric" className="space-y-1.5" data-testid="tutor-review-rubric">
        <h4 id="tutor-review-rubric" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("tutor.review.rubric")}
        </h4>
        <ul className="space-y-1.5">
          {RUBRIC.map((k) => {
            const s = out.rubric[k];
            return (
              <li key={k} className="grid grid-cols-[8rem_auto_1fr] items-start gap-x-3">
                <span>{t(`tutor.review.criteria.${k}`)}</span>
                <span className="flex items-center gap-1.5 tabular-nums">
                  <ScoreDots score={s.score} />
                  <span>{t("tutor.review.score", { score: s.score })}</span>
                </span>
                <span className="text-muted-foreground">{s.why}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {(out.alternatives ?? []).length > 0 && (
        <section aria-labelledby="tutor-review-alternatives" className="space-y-1.5">
          <h4 id="tutor-review-alternatives" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("tutor.review.alternatives")}
          </h4>
          <ul className="space-y-2">
            {out.alternatives!.map((a, i) => (
              <li key={i} className="space-y-1">
                <p className="font-medium">{a.title}</p>
                <TutorMarkdown>{a.detail}</TutorMarkdown>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(out.links ?? []).length > 0 && (
        <section aria-labelledby="tutor-review-links" className="space-y-1.5" data-testid="tutor-review-links">
          <h4 id="tutor-review-links" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("tutor.review.links")}
          </h4>
          <ul className="space-y-1">
            {out.links!.map((l, i) => (
              <li key={i}>
                <PractiseLinkItem link={l} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="tutor-review-followups" className="space-y-1.5">
        <h4 id="tutor-review-followups" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("tutor.review.followups")}
        </h4>
        {stale && (
          <p className="text-xs text-muted-foreground" data-testid="tutor-review-stale">
            {t("tutor.followup.stale")}
          </p>
        )}
        <ul className="space-y-2">
          {out.followups.map((q, i) => (
            <FollowupThread key={i} responseId={responseId} question={i} text={q} build={build} stale={stale} onLines={onLines} />
          ))}
        </ul>
      </section>
    </div>
  );
}
