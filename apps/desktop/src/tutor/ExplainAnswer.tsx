// "Explain my code" (ADR 0045, AI-3): an overview, then ordered steps pinned to line ranges.
// Stepping highlights the step's lines in the editor; with a debugger session open on the same
// code, "Show in the debugger" goes to the first stop inside them (navigation only).
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Bug, ChevronLeft, ChevronRight } from "lucide-react";
import type { ExplainOut, LineRange } from "@/bindings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LineChips, TutorMarkdown } from "@/tutor/parts";

/** The debugger, as the tutor sees it: whether a session is open on this code, and the jump. */
export type TutorDebug = { canShow: boolean; show: (r: LineRange) => Promise<boolean> };

export function ExplainAnswer({
  out,
  stale,
  onLines,
  debug,
}: {
  out: ExplainOut;
  /** The code changed since: the lines may have moved, so no debugger jump. */
  stale: boolean;
  onLines: (r: LineRange[]) => void;
  debug?: TutorDebug;
}) {
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  // After "Show in the debugger": paused inside the step's lines, or the trace never ran them.
  const [jump, setJump] = useState<"shown" | "missed" | null>(null);
  const [busy, setBusy] = useState(false);
  const steps = out.steps;
  const step = steps[Math.min(at, steps.length - 1)];

  // A new answer starts at its first step.
  useEffect(() => setAt(0), [out]);
  useEffect(() => {
    setJump(null);
    if (step) onLines([step.lines]);
  }, [step, onLines]);

  if (!step) return <TutorMarkdown>{out.overview}</TutorMarkdown>;
  return (
    <div className="space-y-3">
      <TutorMarkdown>{out.overview}</TutorMarkdown>
      <ol className="space-y-1" aria-label={t("tutor.explain.steps")} data-testid="tutor-explain-steps">
        {steps.map((s, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => setAt(i)}
              aria-current={i === at ? "step" : undefined}
              className={cn(
                "flex w-full items-start gap-2 rounded-md p-2 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring",
                i === at ? "bg-muted ring-1 ring-primary/40" : "text-muted-foreground",
              )}
            >
              <span className="w-5 shrink-0 font-mono text-xs tabular-nums" aria-hidden>
                {i + 1}.
              </span>
              <span className="min-w-0 flex-1">
                <TutorMarkdown>{s.text}</TutorMarkdown>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setAt(at - 1)} disabled={at === 0} aria-label={t("tutor.explain.prev")}>
          <ChevronLeft aria-hidden className="size-4" />
        </Button>
        <span className="text-xs tabular-nums text-muted-foreground" aria-live="polite" data-testid="tutor-explain-at">
          {t("tutor.explain.step", { n: at + 1, total: steps.length })}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setAt(at + 1)}
          disabled={at === steps.length - 1}
          aria-label={t("tutor.explain.next")}
        >
          <ChevronRight aria-hidden className="size-4" />
        </Button>
        <LineChips ranges={[step.lines]} onLines={onLines} />
        {debug?.canShow && !stale && (
          <Button
            variant="secondary"
            size="sm"
            className="gap-1.5"
            disabled={busy}
            data-testid="tutor-explain-debugger"
            onClick={async () => {
              setBusy(true);
              const ok = await debug.show(step.lines);
              setBusy(false);
              setJump(ok ? "shown" : "missed");
            }}
          >
            <Bug aria-hidden className="size-4" />
            {t("tutor.explain.debugger")}
          </Button>
        )}
      </div>
      {jump && (
        <p className="text-xs text-muted-foreground" role="status" data-testid="tutor-explain-jump" data-jump={jump}>
          {t(jump === "shown" ? "tutor.explain.shown" : "tutor.explain.notRun")}
        </p>
      )}
    </div>
  );
}
