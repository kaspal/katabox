// The Visualize bottom tab (Stage K5, screen 6). Three states, no new execution path:
//  - a debug session is open: the visualizer for your own trace (VisualizeTab, ADR 0027);
//  - the last Run failed a test: one button traces that test with the ordinary debugger
//    (a sandboxed replay of the debug harness, exactly like "Debug this case");
//  - before Run (or all passed): the Learn animation of the problem's pattern when there is
//    one (read-only, nothing runs), with "Run to see your code".
// Before Run there is also "See the reference on Example 1" (a button, never automatic): the
// problem's reference solution in the same sandboxed debugger (ADR 0043), drawn by the same
// visualizer and labelled "Reference solution".
// After a failing Run, "Compare with the reference" reports the first divergence (D3), and
// "Side by side" (B1) steps through both traces with one scrubber; the reference code is shown
// only in that view.
import { Suspense, lazy, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BookOpenCheck, Columns2, GitCompare, Loader2, Play } from "lucide-react";
import { SideBySide } from "@/workspace/debug/visualize/SideBySide";
import type { SideTrace } from "@/workspace/debug/visualize/sideTrace";
import { arrayParams } from "@/workspace/debug/visualize/traceAlign";
import { DivergenceView } from "@/workspace/debug/visualize/DivergenceView";
import { firstDivergence, type Side } from "@/workspace/debug/visualize/divergence";
import { ErrorNotice } from "@/components/ErrorNotice";
import { isAppError } from "@/lib/errors";
import type { Failure } from "@/bindings";
import type { CustomInput } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useLearnByPattern } from "@/lib/queries";
import type { Debugger } from "@/workspace/debug/useDebugger";
import { VisualizeTab, useVizSettings, useVizView } from "@/workspace/debug/visualize/VisualizeTab";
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
  example,
  onReference,
  onCompare,
  onSideBySide,
  code = "",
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
  /** The first public test, for "See the reference on Example 1". */
  example?: { input: CustomInput; label: string } | null;
  onReference?: (input: CustomInput, label: string) => void;
  /** D3: run your code and the reference on the failing test and collect both sides' stops. */
  onCompare?: (input: CustomInput) => Promise<{ mine: Side; reference: Side }>;
  /** B1: both traces step by step, and the reference code for that view only. */
  onSideBySide?: (input: CustomInput) => Promise<{ mine: SideTrace; reference: SideTrace; referenceCode: string }>;
  /** Your code as it ran (the left side's code strip). */
  code?: string;
}) {
  const { t } = useTranslation();
  const byPattern = useLearnByPattern();
  const [settings, setSettings] = useVizSettings(problem);
  const [view, setView] = useVizView(settings, setSettings);
  const [compare, setCompare] = useState<{ busy: boolean; result?: { mine: Side; reference: Side }; error?: unknown }>({ busy: false });
  const [side, setSide] = useState<{
    busy: boolean;
    result?: { mine: SideTrace; reference: SideTrace; referenceCode: string; code: string };
    error?: unknown;
  }>({ busy: false });
  if (dbg.view && dbg.reference) {
    return (
      <div className="flex h-full min-h-0 flex-col" data-testid="visualize-reference">
        <p className="flex items-center gap-2 flex-none px-4 pt-3 text-sm font-semibold">
          <span className="rounded-md border-[1.5px] border-ol px-2 py-0.5 text-[13px] font-bold" style={{ background: "var(--fam-violet-top)", color: "var(--on-fam)" }}>
            {t("debug.visualize.referenceTag")}
          </span>
          {t("debug.visualize.referenceOn", { test: dbg.label })}
        </p>
        <div className="min-h-0 flex-1">
          <VisualizeTab dbg={dbg} problem={problem} params={params} controls />
        </div>
      </div>
    );
  }
  if (dbg.view) return <VisualizeTab dbg={dbg} problem={problem} params={params} controls />;
  if (failure) {
    const label = testLabel(t, failure.kind, failure.index);
    return (
      <div className="space-y-3 p-4 text-sm" data-testid="visualize-failing">
        <p className="text-base">{t("debug.visualize.failing", { test: label })}</p>
        <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => onTrace(failure.input as CustomInput, label)}
          disabled={disabledReason !== null}
          title={disabledReason ?? undefined}
          data-testid="visualize-trace"
        >
          <Play aria-hidden />
          {t("debug.visualize.trace")}
        </Button>
        {onCompare && (
          <Button
            variant="secondary"
            disabled={disabledReason !== null || compare.busy}
            onClick={() => {
              setCompare({ busy: true });
              onCompare(failure.input as CustomInput).then(
                (result) => setCompare({ busy: false, result }),
                (error) => setCompare({ busy: false, error }),
              );
            }}
            data-testid="visualize-compare"
          >
            {compare.busy ? <Loader2 aria-hidden className="animate-spin" /> : <GitCompare aria-hidden />}
            {t("debug.compare.compare")}
          </Button>
        )}
        {onSideBySide && (
          <Button
            variant="secondary"
            disabled={disabledReason !== null || side.busy || compare.busy}
            onClick={() => {
              setSide({ busy: true });
              onSideBySide(failure.input as CustomInput).then(
                (result) => setSide({ busy: false, result: { ...result, code } }),
                (error) => setSide({ busy: false, error }),
              );
            }}
            data-testid="visualize-side-by-side"
          >
            {side.busy ? <Loader2 aria-hidden className="animate-spin" /> : <Columns2 aria-hidden />}
            {t("debug.sideBySide.open")}
          </Button>
        )}
        </div>
        {disabledReason && <p className="text-xs text-muted-foreground">{disabledReason}</p>}
        {compare.busy && <p className="text-xs text-muted-foreground" role="status">{t("debug.compare.comparing")}</p>}
        {compare.error !== undefined && <ErrorNotice error={compare.error} />}
        {compare.result && (
          <DivergenceView d={firstDivergence(compare.result.mine, compare.result.reference)} mine={compare.result.mine} reference={compare.result.reference} />
        )}
        {side.busy && <p className="text-xs text-muted-foreground" role="status">{t("debug.sideBySide.tracing")}</p>}
        {side.error !== undefined && <ErrorNotice error={side.error} />}
        {side.result && (
          <SideBySide
            mine={side.result.mine}
            reference={side.result.reference}
            code={side.result.code}
            referenceCode={side.result.referenceCode}
            arrays={arrayParams(failure.input as Record<string, unknown>)}
            view={view}
            onView={setView}
          />
        )}
      </div>
    );
  }
  const topic = pattern ? byPattern.data?.find((p) => p.pattern === pattern)?.topics[0] : undefined;
  const noReference = isAppError(dbg.error) && dbg.error.code === "reference_unavailable";
  return (
    <div className="flex flex-wrap items-start gap-5 p-4" data-testid="visualize-before">
      {topic && (
        <div className="w-[340px] max-w-full flex-none overflow-hidden rounded-xl border border-card-line">
          <Suspense fallback={<div className="h-[190px] bg-panel2" />}>
            <TopicThumb topic={topic.id} playing height={190} />
          </Suspense>
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-base font-bold">{t(judged ? "debug.visualize.passed" : "debug.visualize.beforeRun")}</p>
        {topic && (
          <p className="text-muted-foreground">
            {t("debug.visualize.lesson")}{" "}
            <Link to="/learn/$subject/$topic" params={{ subject: topic.subject, topic: topic.id }} className="text-link hover:underline">
              {topic.title}
            </Link>
          </p>
        )}
        {example && onReference && !noReference && (
          <Button
            variant="secondary"
            onClick={() => onReference(example.input, example.label)}
            disabled={disabledReason !== null || dbg.busy}
            data-testid="visualize-see-reference"
          >
            <BookOpenCheck aria-hidden />
            {t("debug.visualize.seeReference", { test: example.label })}
          </Button>
        )}
        {noReference && <p className="text-xs text-muted-foreground">{t("errors.reference_unavailable")}</p>}
        <p className="text-xs text-muted-foreground">{t("debug.visualize.bottomEmpty")}</p>
      </div>
    </div>
  );
}
