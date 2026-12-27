import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { DebugThisCase } from "@/workspace/debug/context";
import type { PracticeOutcome } from "@/bindings";
import { SubmitPractice } from "@/practice/SubmitPractice";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { JudgeEvent, ProblemView } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ParamBuilder } from "@/workspace/results/builders/Builders";
import { CheckCustoms } from "@/workspace/results/builders/CheckCustoms";
import { ErrorNotice } from "@/components/ErrorNotice";
import { isAppError } from "@/lib/errors";
import { VerdictBadge } from "@/components/Verdict";
import { cn } from "@/lib/utils";
import type { Phase } from "@/workspace/hooks";
import { ResultView } from "@/workspace/results/ResultView";
import {
  elementType,
  validateCustom,
  valuesFrom,
  type CustomTestDraft,
  type FieldError,
  type Signature,
} from "@/workspace/results/validate";
import type { Report } from "@/bindings";
import { RowsTable } from "@/workspace/sql/RowsTable";
import { NamedInputTables } from "@/workspace/sql/SqlViews";
import { asRows, parseSqlTables } from "@/workspace/sql/tables";

export type ResultsTab = "testcases" | "result" | "debug" | "visualize" | "stress" | "tutor";

function usePhaseText() {
  const { t } = useTranslation();
  return (phase: Phase): string => {
    if (phase.kind === "starting") return t("results.phase.starting");
    if (phase.kind !== "event") return "";
    const e: JudgeEvent = phase.event;
    switch (e.event) {
      case "compiling":
        return t("results.phase.compiling");
      case "running":
        return t("results.phase.running", { count: e.total });
      case "checked":
        return t("results.phase.checked", { done: e.done, total: e.total });
      case "finished":
        return "";
    }
  };
}

/** A tab of the solve page: its whole name, never cut. */
export const WORK_TAB =
  "h-10 flex-none rounded-lg border-0 px-3.5 text-sm font-semibold text-muted-foreground shadow-none hover:bg-accent hover:text-foreground data-[state=active]:bg-chip data-[state=active]:text-foreground data-[state=active]:shadow-none dark:data-[state=active]:bg-chip hc:data-[state=active]:ring-2 hc:data-[state=active]:ring-ring hc:data-[state=active]:ring-inset max-[1279px]:px-2.5 low:h-8";

/** "Wrong answer, 1 of 4" beside the tabs. */
function Outcome({ report, celebrate }: { report: Report; celebrate: boolean }) {
  const { t } = useTranslation();
  const passed = report.tests.filter((r) => r.verdict === "accepted").length;
  return (
    <span className={cn("flex flex-wrap items-center gap-x-2 rounded-lg", report.verdict === "accepted" && celebrate && "kb-celebrate")} role="status" data-testid="outcome">
      <VerdictBadge verdict={report.verdict} className="font-bold" />
      {report.total_tests > 0 && report.verdict !== "compilation_error" && <span className="font-semibold text-muted-foreground tabular-nums">{t("results.of", { passed, total: report.total_tests })}</span>}
    </span>
  );
}

const MONO = "overflow-auto rounded-lg bg-card px-3 py-2 font-mono text-[13px] leading-relaxed";
const CASE = "flex min-w-0 flex-col gap-2.5 rounded-2xl border border-card-line bg-accent px-4 py-3.5";

/** A test's name with its two actions, the same for all of them. */
function CaseHead({ children, onRemove, removeLabel }: { children: ReactNode; onRemove?: () => void; removeLabel?: string }) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-2">
      <h4 className="text-[15px] font-bold">{children}</h4>
      {onRemove && (
        <Button size="icon-xs" variant="ghost" onClick={onRemove} aria-label={removeLabel} title={removeLabel}>
          <Trash2 aria-hidden />
        </Button>
      )}
    </div>
  );
}

export function ResultsPane({
  problem,
  signature,
  tab,
  onTab,
  customs,
  onCustoms,
  busy,
  phase,
  report,
  error,
  celebrate,
  validatorNeedsPython = false,
  onInstallPython,
  practice = null,
  debugPanel = null,
  stressPanel = null,
  visualizePanel = null,
  tutorPanel = null,
  tutorLabel,
  complexity = null,
  folded = false,
  onNote,
}: {
  problem: ProblemView;
  signature: Signature | null;
  tab: ResultsTab;
  onTab: (tab: ResultsTab) => void;
  customs: CustomTestDraft[];
  onCustoms: (next: CustomTestDraft[]) => void;
  busy: boolean;
  phase: Phase;
  report: Report | null;
  error: unknown;
  celebrate: boolean;
  /** The problem has validate.py but Python is not installed (constraints unchecked). */
  validatorNeedsPython?: boolean;
  onInstallPython?: () => void;
  /** What the last Submit did for practice (ADR 0019); null after a Run. */
  practice?: PracticeOutcome | null;
  /** The Debug tab's content (ADR 0022); no tab when null. */
  debugPanel?: ReactNode;
  /** The stress lab (expansion M8); no tab when null. */
  stressPanel?: ReactNode;
  /** Stage K5: the Visualize view as its own tab (the debugger's replay snapshots). */
  visualizePanel?: ReactNode;
  /** The AI tutor (ADR 0045); no tab when null. */
  tutorPanel?: ReactNode;
  /** The tab's name (the AI interviewer replaces the tutor during an AI interview). */
  tutorLabel?: string;
  /** The complexity profiler under an Accepted result (ADR 0024). */
  complexity?: ReactNode;
  /** Only the bar of tabs is in view; choosing any of them opens the pane. */
  folded?: boolean;
  /** Open the notes of this problem. */
  onNote?: () => void;
}) {
  const { t } = useTranslation();
  const phaseText = usePhaseText()(phase);
  const program = problem.mode === "program";
  // SQL problems (ADR 0031): tables in, rows out; no custom tests yet.
  const sql = problem.mode === "sql";
  const sqlColumns = useMemo(
    () => Object.fromEntries(parseSqlTables(problem.sql_tables).map((t) => [t.name, t.columns.map((c) => c.name)])),
    [problem.sql_tables],
  );
  const nextId = () => Math.max(0, ...customs.map((c) => c.id)) + 1;
  const customError =
    isAppError(error) && error.code === "invalid_custom_input" ? error.message : null;
  // "custom input N: <why>" from the backend: the validator's broken constraint, a wrong
  // key, or what the reference solution could not handle.
  const customParts = customError?.match(/^custom input (\d+): ([\s\S]*)$/);
  // Bring the reason into view: it sits below the custom tests the user just edited.
  const customErrorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (customError) customErrorRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [customError]);

  const tabs: [ResultsTab, string, string?][] = [
    ["testcases", t("results.tabs.testcases")],
    ["result", t("results.tabs.result")],
    ...(debugPanel ? [["debug", t("debug.tab")] as [ResultsTab, string]] : []),
    ...(visualizePanel ? [["visualize", t("debug.visualize.tab"), "visualize-bottom-tab"] as [ResultsTab, string, string]] : []),
    ...(stressPanel ? [["stress", t("stress.tab")] as [ResultsTab, string]] : []),
    ...(tutorPanel ? [["tutor", tutorLabel ?? t("tutor.tab"), "tutor-tab"] as [ResultsTab, string, string]] : []),
  ];

  return (
    <Tabs
      value={tab}
      onValueChange={(v) => onTab(v as ResultsTab)}
      className="flex h-full min-h-0 flex-col gap-0"
      data-tour="results"
    >
      <div className="flex min-h-[60px] flex-none flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-3 py-2.5 low:min-h-0 low:py-1.5">
        <TabsList className="h-auto flex-wrap justify-start gap-1 bg-transparent p-0" aria-label={t("results.tabs.label")}>
          {tabs.map(([value, name, testId]) => (
            <TabsTrigger key={value} value={value} className={WORK_TAB} data-testid={testId} onClick={() => folded && onTab(value)}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="ml-auto flex min-w-0 items-center gap-2 pr-1 text-sm font-bold">
          {busy ? (
            <span className="flex items-center gap-2 font-semibold text-muted-foreground" aria-live="polite" data-testid="phase">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              {phaseText}
            </span>
          ) : (
            report && tab === "result" && <Outcome report={report} celebrate={celebrate} />
          )}
        </div>
      </div>
      <div className={cn("@container relative min-h-0 flex-1 overflow-auto", folded && "invisible")} inert={folded} data-testid="results-content">
        <TabsContent value="testcases" className="flex min-h-full flex-col gap-3 p-4">
          <div className={cn("grid items-start gap-3", sql || program ? "@[900px]:grid-cols-2" : "@[520px]:grid-cols-2 @[860px]:grid-cols-3")}>
          {problem.public_tests.map((test) => (
            <section key={test.index} className={cn(CASE, "h-full")} data-testid={`public-${test.index}`}>
              <CaseHead>
                {t("results.testKind.public")} {test.index}
              </CaseHead>
              {sql ? (
                <div className="space-y-2">
                  <NamedInputTables input={test.input} columns={sqlColumns} limit={20} />
                  {asRows(test.output) && (
                    <RowsTable
                      caption={t("sqlProblem.expected")}
                      columns={asRows(test.output)!.columns}
                      rows={asRows(test.output)!.rows}
                      limit={20}
                      testId={`public-${test.index}-expected`}
                    />
                  )}
                </div>
              ) : program ? (
                <div className="grid gap-2 @[640px]:grid-cols-2">
                  <div className="min-w-0">
                    <p className="mb-1 text-[13px] text-muted-foreground">{t("results.program.input")}</p>
                    <pre className={cn(MONO, "max-h-48 whitespace-pre")} tabIndex={0}>
                      {typeof test.input.stdin === "string" ? test.input.stdin : ""}
                    </pre>
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1 text-[13px] text-muted-foreground">{t("results.program.expected")}</p>
                    <pre className={cn(MONO, "max-h-48 whitespace-pre")} tabIndex={0}>
                      {typeof test.output === "string" ? test.output : ""}
                    </pre>
                  </div>
                </div>
              ) : (
                <dl className="space-y-1 font-mono text-[13px] leading-relaxed [overflow-wrap:anywhere]">
                  {[...Object.entries(test.input), [t("results.expectedShort"), test.output] as const].map(([k, v], i) => (
                    <div key={i}>
                      <dt className="mr-2 inline text-muted-foreground">{k}</dt>
                      <dd className="inline">{JSON.stringify(v)}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <DebugThisCase input={test.input} label={`${t("results.testKind.public")} ${test.index}`} className="mt-auto w-full" />
            </section>
          ))}
          {program &&
            customs.map((c, i) => (
              <ProgramCustomCard
                key={c.id}
                index={i + 1}
                draft={c}
                onChange={(values) => onCustoms(customs.map((x) => (x.id === c.id ? { ...x, values } : x)))}
                onRemove={() => onCustoms(customs.filter((x) => x.id !== c.id))}
              />
            ))}
          {signature &&
            !program &&
            customs.map((c, i) => (
              <CustomTestCard
                key={c.id}
                index={i + 1}
                signature={signature}
                draft={c}
                onChange={(values) => onCustoms(customs.map((x) => (x.id === c.id ? { ...x, values } : x)))}
                onRemove={() => onCustoms(customs.filter((x) => x.id !== c.id))}
              />
            ))}
          </div>
          {customError && (
            <div role="alert" data-testid="custom-error" className="space-y-1" ref={customErrorRef}>
              {customParts ? (
                <p className="rounded-xl border border-destructive/40 bg-bad-soft p-3 text-sm">
                  {t("results.custom.invalid", { index: customParts[1], message: customParts[2] })}
                </p>
              ) : (
                <ErrorNotice error={error} />
              )}
            </div>
          )}
          {validatorNeedsPython && customs.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground" data-testid="validator-needs-python">
              {t("results.custom.needsPython")}
              {onInstallPython && (
                <Button size="xs" variant="secondary" onClick={onInstallPython}>
                  {t("results.custom.installPython")}
                </Button>
              )}
            </p>
          )}
          {sql && (
            <p className="text-[13px] text-muted-foreground" data-testid="sql-no-custom">
              {t("sqlProblem.customUnavailable")}
            </p>
          )}
          {signature && !sql && (
            <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
              <Button
                variant="secondary"
                onClick={() =>
                  onCustoms([
                    ...customs,
                    {
                      id: nextId(),
                      values: program
                        ? { stdin: typeof problem.public_tests[0]?.input.stdin === "string" ? problem.public_tests[0].input.stdin : "" }
                        : problem.public_tests[0]
                          ? valuesFrom(signature, problem.public_tests[0].input)
                          : Object.fromEntries(signature.params.map((p) => [p.name, ""])),
                    },
                  ])
                }
              >
                <Plus aria-hidden />
                {t("results.custom.add")}
              </Button>
              {!program && customs.length > 0 && (
                <CheckCustoms problemId={problem.id} signature={signature} customs={customs} disabled={busy} />
              )}
              <p className="text-sm text-muted-foreground">{t("results.runNote")}</p>
            </div>
          )}
        </TabsContent>
        <TabsContent value="result" className="min-h-full">
          {error && !customError ? (
            <div className="p-4">
              <ErrorNotice error={error} />
            </div>
          ) : report ? (
            <ResultView
              pane
              report={report}
              returns={signature?.returns ?? null}
              examples={problem.public_tests}
              mode={problem.mode}
              checker={problem.checker}
              sqlColumns={sqlColumns}
              afterSummary={
                (practice || complexity) && (
                  <>
                    {practice && <SubmitPractice practice={practice} accepted={report.verdict === "accepted"} whatIf={problem.followups.find((f) => f.unlocked)?.id ?? null} onNote={onNote} />}
                    {complexity}
                  </>
                )
              }
            />
          ) : busy ? (
            <p className="flex items-center gap-2 p-5 text-muted-foreground">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              {phaseText}
            </p>
          ) : (
            <p className="p-5 text-muted-foreground">{t("results.empty")}</p>
          )}
        </TabsContent>
        {debugPanel && <TabsContent value="debug">{debugPanel}</TabsContent>}
        {visualizePanel && <TabsContent value="visualize" className="h-full">{visualizePanel}</TabsContent>}
        {stressPanel && <TabsContent value="stress" className="h-full">{stressPanel}</TabsContent>}
        {tutorPanel && <TabsContent value="tutor" className="min-h-full">{tutorPanel}</TabsContent>}
      </div>
    </Tabs>
  );
}

function fieldErrorText(t: TFunction, e: FieldError): string {
  switch (e.kind) {
    case "empty":
      return t("results.custom.errors.empty");
    case "json":
      return t("results.custom.errors.json");
    case "type": {
      // Lists and trees get a hint at their JSON form (ADR 0025).
      const element = elementType(e.expected);
      if (element === "ListNode") return t("results.custom.errors.list", { type: e.expected });
      if (element === "TreeNode") return t("results.custom.errors.tree", { type: e.expected });
      return t("results.custom.errors.type", { type: e.expected });
    }
  }
}

/** A program problem's custom test (ADR 0028): the stdin text, typed as is. The expected
 * output comes from the reference solution when it runs. */
function ProgramCustomCard({
  index,
  draft,
  onChange,
  onRemove,
}: {
  index: number;
  draft: CustomTestDraft;
  onChange: (values: Record<string, string>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const id = `custom-${draft.id}-stdin`;
  const stdin = draft.values.stdin ?? "";
  return (
    <section className={cn(CASE, "border-dashed border-input")} data-testid={`custom-${index}`}>
      <CaseHead onRemove={onRemove} removeLabel={t("results.custom.remove", { index })}>
        {t("results.testKind.custom")} {index}
      </CaseHead>
      <label htmlFor={id} className="block text-[13px] text-muted-foreground">
        {t("results.program.input")}
      </label>
      <textarea
        id={id}
        value={stdin}
        onChange={(e) => onChange({ stdin: e.target.value })}
        spellCheck={false}
        rows={Math.min(12, Math.max(3, stdin.split("\n").length))}
        className="w-full rounded-lg border border-input bg-card p-2 font-mono text-[13px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      />
      <DebugThisCase input={{ stdin }} label={`${t("results.testKind.custom")} ${index}`} className="mt-auto w-full" />
    </section>
  );
}

function CustomTestCard({
  index,
  signature,
  draft,
  onChange,
  onRemove,
}: {
  index: number;
  signature: Signature;
  draft: CustomTestDraft;
  onChange: (values: Record<string, string>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { errors, input } = validateCustom(signature, draft.values);
  return (
    <section className={cn(CASE, "border-dashed border-input")} data-testid={`custom-${index}`}>
      <CaseHead onRemove={onRemove} removeLabel={t("results.custom.remove", { index })}>
        {t("results.testKind.custom")} {index}
      </CaseHead>
      {signature.params.map((p) => {
        const err = errors[p.name];
        const id = `custom-${draft.id}-${p.name}`;
        return (
          <div key={p.name} className="grid grid-cols-[auto_1fr] items-start gap-x-2 gap-y-1">
            <label htmlFor={id} className="pt-1.5 font-mono text-[13px]">
              {p.name}
              <span className="text-muted-foreground">: {p.type}</span>
            </label>
            <div>
              <Input
                id={id}
                value={draft.values[p.name] ?? ""}
                onChange={(e) => onChange({ ...draft.values, [p.name]: e.target.value })}
                aria-invalid={!!err}
                aria-describedby={err ? `${id}-error` : undefined}
                spellCheck={false}
                className={"h-9 bg-card font-mono text-[13px]"}
              />
              {err && (
                <p id={`${id}-error`} className="mt-1 text-[13px] text-destructive">
                  {fieldErrorText(t, err)}
                </p>
              )}
              <ParamBuilder
                name={p.name}
                type={p.type}
                text={draft.values[p.name] ?? ""}
                onText={(text) => onChange({ ...draft.values, [p.name]: text })}
              />
            </div>
          </div>
        );
      })}
      <DebugThisCase input={input} label={`${t("results.testKind.custom")} ${index}`} className="mt-auto w-full" />
    </section>
  );
}
