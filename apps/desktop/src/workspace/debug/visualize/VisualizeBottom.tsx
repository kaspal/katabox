// The Visualize bottom tab (Stage K5, screen 6). Three states, no new execution path:
//  - a debug session is open: the visualizer for your own trace (VisualizeTab, ADR 0027);
//  - the last Run failed a test: one button traces that test with the ordinary debugger
//    (a sandboxed replay of the debug harness, exactly like "Debug this case");
//  - before Run (or all passed): the Learn animation of the problem's pattern when there is
//    one (read-only, nothing runs), with "Run to see your code".
// No reference trace and no divergence view (deferred: review of 2026-11-28).
import { Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Play } from "lucide-react";
import type { Failure } from "@/bindings";
import type { CustomInput } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useLearnByPattern } from "@/lib/queries";
import type { Debugger } from "@/workspace/debug/useDebugger";
import { VisualizeTab } from "@/workspace/debug/visualize/VisualizeTab";
import { testLabel } from "@/workspace/results/ResultView";

const TopicThumb = lazy(() => import("@/learn/thumb/TopicThumb"));

export function VisualizeBottom({
  dbg,
  problem,
  params,
  pattern,
  failure,
  judged,
  disabledReason,
  onTrace,
}: {
  dbg: Debugger;
  problem: string;
  params: string[];
  pattern: string | null;
  failure: Failure | null;
  /** A Run or Submit report exists for the code in the editor. */
  judged: boolean;
  disabledReason: string | null;
  onTrace: (input: CustomInput, label: string) => void;
}) {
  const { t } = useTranslation();
  const byPattern = useLearnByPattern();
  if (dbg.view) return <VisualizeTab dbg={dbg} problem={problem} params={params} />;
  if (failure) {
    const label = testLabel(t, failure.kind, failure.index);
    return (
      <div className="space-y-3 p-4 text-sm" data-testid="visualize-failing">
        <p>{t("debug.visualize.failing", { test: label })}</p>
        <Button
          size="sm"
          onClick={() => onTrace(failure.input as CustomInput, label)}
          disabled={disabledReason !== null}
          title={disabledReason ?? undefined}
          data-testid="visualize-trace"
        >
          <Play aria-hidden />
          {t("debug.visualize.trace")}
        </Button>
        {disabledReason && <p className="text-xs text-muted-foreground">{disabledReason}</p>}
      </div>
    );
  }
  const topic = pattern ? byPattern.data?.find((p) => p.pattern === pattern)?.topics[0] : undefined;
  return (
    <div className="flex flex-wrap items-start gap-4 p-4 text-sm" data-testid="visualize-before">
      {topic && (
        <div className="w-[260px] flex-none overflow-hidden rounded-xl border-[1.5px] border-border">
          <Suspense fallback={<div className="h-[120px] bg-panel2" />}>
            <TopicThumb topic={topic.id} playing height={120} />
          </Suspense>
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-semibold">{t(judged ? "debug.visualize.passed" : "debug.visualize.beforeRun")}</p>
        {topic && (
          <p className="text-muted-foreground">
            {t("debug.visualize.lesson")}{" "}
            <Link to="/learn/$subject/$topic" params={{ subject: topic.subject, topic: topic.id }} className="text-primary hover:underline">
              {topic.title}
            </Link>
          </p>
        )}
        <p className="text-xs text-muted-foreground">{t("debug.visualize.bottomEmpty")}</p>
      </div>
    </div>
  );
}
