import { DebugThisCase, SeeWhatItDid } from "@/workspace/debug/context";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useState } from "react";
import { Check, X } from "lucide-react";
import type { Failure, JsonValue, ProblemMode, ProblemView, Report, TestKind, TestOutcome } from "@/bindings";
import { Mark } from "@/components/parts";
import { VersusPicture } from "@/problems/VersusPicture";
import { VerdictBadge } from "@/components/Verdict";
import { ShrinkPanel } from "@/workspace/results/Shrink";
import { describeMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { diffParts } from "@/workspace/results/jsonDiff";
import { firstLine, normalizeText, textDiff, type Span } from "@/workspace/results/textDiff";
import { SqlFailureView } from "@/workspace/sql/SqlViews";
import { asRows } from "@/workspace/sql/tables";

export const ms = (us: number) => (us / 1000).toFixed(us < 10_000 ? 2 : 0);
export const mb = (kb: number) => (kb / 1024).toFixed(1);

function Value({ value, other, label }: { value: JsonValue | null | undefined; other?: JsonValue | null; label: string }) {
  const parts = other === undefined ? [{ text: JSON.stringify(value), changed: false }] : diffParts(value, other);
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{label}</p>
      <pre className="overflow-x-auto rounded-lg border border-card-line bg-accent px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-all">
        {parts.map((p, i) => (
          <span
            key={i}
            className={cn(p.changed && "rounded-sm bg-verdict-wrong/15 text-verdict-wrong underline decoration-dotted")}
            data-changed={p.changed || undefined}
          >
            {p.text}
          </span>
        ))}
      </pre>
    </div>
  );
}

export function testLabel(t: TFunction, kind: TestKind, index: number) {
  return `${t(`results.testKind.${kind}`)} ${index}`;
}

const asText = (v: JsonValue | null | undefined): string => (typeof v === "string" ? v : "");

/** A program's text, line by line, with one span marked (the first difference): a
 * dotted underline, bold and a screen-reader note besides the colour. `missing`: the text
 * ended where the other one goes on. */
function ProgramText({
  label,
  text,
  mark,
  missing,
  testId,
}: {
  label: string;
  text: string;
  mark: Span | null;
  missing: boolean;
  testId: string;
}) {
  const { t } = useTranslation();
  const lines = normalizeText(text).replace(/\n$/, "").split("\n");
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{label}</p>
      <pre
        className="max-h-72 overflow-auto rounded-lg border border-card-line bg-accent px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre"
        data-testid={testId}
        tabIndex={0}
      >
        {lines.map((line, i) => {
          const here = mark !== null && mark.line === i;
          return (
            <span key={i} className="block min-h-[1em]">
              {here ? (
                <>
                  {line.slice(0, mark.start)}
                  <mark
                    className="rounded-sm bg-verdict-wrong/15 font-bold text-verdict-wrong underline decoration-dotted"
                    data-diff=""
                  >
                    {line.slice(mark.start, mark.end) || " "}
                  </mark>
                  <span className="sr-only"> ({t("results.program.firstDiff")})</span>
                  {line.slice(mark.end)}
                </>
              ) : (
                line
              )}
            </span>
          );
        })}
        {missing && (
          <span className="block text-verdict-wrong italic" data-diff="">
            {t("results.program.missing")}
          </span>
        )}
      </pre>
    </div>
  );
}

/** Which test, how it ended, and the trace of it. */
function FailureHead({ failure, title }: { failure: Failure; title?: string }) {
  const { t } = useTranslation();
  const label = testLabel(t, failure.kind, failure.index);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h4 className="flex min-w-0 flex-1 flex-wrap items-center gap-2 font-semibold">
        {title ?? t("results.firstFailure", { test: label })}
        <VerdictBadge verdict={failure.verdict} />
      </h4>
      <DebugThisCase input={failure.input} label={label} onlyIfAny />
      {failure.verdict !== "accepted" && <SeeWhatItDid input={failure.input} label={label} />}
    </div>
  );
}

/** The first failure of a program problem (ADR 0028): its stdin, the expected and the
 * actual output side by side with the first difference marked, and stderr. */
function ProgramFailureView({ failure, checker, title, testId = "first-failure" }: { failure: Failure; checker: string; title?: string; testId?: string }) {
  const { t, i18n } = useTranslation();
  const expected = asText(failure.expected);
  const actual = failure.actual === null ? null : asText(failure.actual);
  const diff = actual !== null && failure.verdict === "wrong_answer" ? textDiff(expected, actual, checker) : null;
  return (
    <section className="space-y-3" data-testid={testId}>
      <FailureHead failure={failure} title={title} />
      <div>
        <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{t("results.program.input")}</p>
        <pre
          className="max-h-48 overflow-auto rounded-lg border border-card-line bg-accent px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre"
          data-testid="program-stdin"
          tabIndex={0}
        >
          {asText(failure.input.stdin)}
        </pre>
      </div>
      <div className="flex flex-col gap-3 @[560px]:flex-row">
        <ProgramText
          label={t("results.program.expected")}
          text={expected}
          mark={diff?.expected ?? null}
          missing={diff !== null && diff.expected === null}
          testId="program-expected"
        />
        {actual !== null && (
          <ProgramText
            label={t("results.program.actual")}
            text={actual}
            mark={diff?.actual ?? null}
            missing={diff !== null && diff.actual === null}
            testId="program-actual"
          />
        )}
      </div>
      {failure.message && (
        <div>
          <p className="text-sm">{describeMessage(i18n, failure.message)}</p>
          {failure.message.text && (
            <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-accent px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
              {failure.message.text}
            </pre>
          )}
        </div>
      )}
      {failure.stderr && (
        <div>
          <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{t("results.program.stderr")}</p>
          <pre
            className="max-h-40 overflow-auto rounded-lg bg-accent px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre-wrap"
            data-testid="program-stderr"
          >
            {failure.stderr}
          </pre>
        </div>
      )}
      {SHRINKABLE.has(failure.verdict) && (
        <p className="text-xs text-muted-foreground" data-testid="shrink-program">
          {t("results.shrink.programUnavailable")}
        </p>
      )}
    </section>
  );
}

export function FailureView({
  failure,
  mode = "function",
  checker = "exact",
  sqlColumns = {},
  title,
  testId = "first-failure",
}: {
  failure: Failure;
  /** Another test than the first failure. */
  title?: string;
  testId?: string;
  mode?: ProblemMode;
  checker?: string;
  /** An SQL problem's column names per table (ADR 0031). */
  sqlColumns?: Record<string, string[]>;
}) {
  const { t, i18n } = useTranslation();
  if (mode === "program") return <ProgramFailureView failure={failure} checker={checker} title={title} testId={testId} />;
  if (mode === "sql") return <SqlFailureView failure={failure} checker={checker} columns={sqlColumns} title={title} testId={testId} />;
  const hasActual = failure.actual !== null;
  // A passed test may answer in another order: nothing to mark there.
  const compare = hasActual && failure.verdict !== "accepted";
  return (
    <section className="space-y-3" data-testid={testId}>
      <FailureHead failure={failure} title={title} />
      <div>
        <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{t("results.input")}</p>
        <pre className="overflow-x-auto rounded-lg border border-card-line bg-accent px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-all">
          {Object.entries(failure.input)
            .map(([k, v]) => `${k} = ${JSON.stringify(v)}`)
            .join("\n")}
        </pre>
      </div>
      <div className="flex flex-col gap-3 @[560px]:flex-row">
        <Value label={t("results.expected")} value={failure.expected} other={compare ? failure.actual : undefined} />
        <Value
          label={t("results.actual")}
          value={hasActual ? failure.actual : undefined}
          other={compare ? failure.expected : undefined}
        />
      </div>
      {failure.message && (
        <div>
          <p className="text-sm">{describeMessage(i18n, failure.message)}</p>
          {failure.message.text && (
            <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-accent px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
              {failure.message.text}
            </pre>
          )}
        </div>
      )}
      {failure.stdout && (
        <div>
          <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{t("results.stdout")}</p>
          <pre className="max-h-40 overflow-auto rounded-lg bg-accent px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
            {failure.stdout}
          </pre>
        </div>
      )}
      {SHRINKABLE.has(failure.verdict) && <ShrinkPanel input={failure.input} />}
    </section>
  );
}

/** Verdicts the shrinker can chase (ADR 0030). */
const SHRINKABLE = new Set(["wrong_answer", "runtime_error", "time_limit_exceeded", "memory_limit_exceeded"]);

/** How many tests that passed are in the list before the rest is one line. */
const FEW = 4;

/** The tests that ran: a line for each of yours and the examples, one line for the other
 * hidden ones that passed. */
function TestList({ report, chosen, onChoose, note }: { report: Report; chosen: string; onChoose: (key: string) => void; note?: React.ReactNode }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const quiet = (r: TestOutcome) => r.kind === "hidden" && r.verdict === "accepted";
  const rest = report.tests.filter(quiet), short = !all && rest.length > 1 && report.tests.length > FEW;
  const slowest = Math.max(0, ...report.tests.map((r) => r.time_us));
  return (
    <aside className="border-card-line bg-panel2/60 @[700px]:border-r" aria-label={t("results.tests")} data-testid="test-list">
      <div className={cn("flex flex-wrap items-center gap-1 p-3 @[700px]:flex-col @[700px]:items-stretch", !all && "@[700px]:sticky @[700px]:top-0")}>
      <ul className="flex flex-wrap gap-1 @[700px]:flex-col">
        {(short ? report.tests.filter((r) => !quiet(r)) : report.tests).map((r) => {
          const key = keyOf(r), ok = r.verdict === "accepted";
          return (
            <li key={key}>
              <button
                type="button"
                aria-pressed={key === chosen}
                onClick={() => onChoose(key)}
                className="flex min-h-9 @[700px]:min-h-12 w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left transition-colors hover:bg-accent aria-pressed:bg-chip hc:aria-pressed:ring-2 hc:aria-pressed:ring-ring hc:aria-pressed:ring-inset"
              >
                <Mark tone={ok ? "ok" : "bad"} className="size-[26px] rounded-lg">
                  {ok ? <Check aria-hidden strokeWidth={3} /> : <X aria-hidden strokeWidth={3} />}
                </Mark>
                <span className="min-w-0">
                  <span className="block text-sm font-bold">{testLabel(t, r.kind, r.index)}</span>
                  <span className="block text-[13px] text-muted-foreground tabular-nums @max-[700px]:sr-only">
                    <span className={ok ? "sr-only" : undefined}>{t(`judge.verdict.${r.verdict}`)}, </span>
                    {ms(r.time_us)} ms
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {short && (
        <button type="button" onClick={() => setAll(true)} className="flex min-h-12 items-center gap-3 rounded-xl px-3 py-1.5 text-left transition-colors hover:bg-accent" data-testid="more-tests">
          <Mark tone="ok" className="size-[26px] rounded-lg">
            <Check aria-hidden strokeWidth={3} />
          </Mark>
          <span className="min-w-0">
            <span className="block text-sm font-bold">{t("results.more", { count: rest.length })}</span>
            <span className="block text-[13px] text-muted-foreground">{t("results.allPass")}</span>
          </span>
        </button>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-0.5 px-3 text-[13px] text-muted-foreground tabular-nums @[700px]:pt-3">
        {report.tests.length > 1 && <p>{t("results.slowest", { ms: ms(slowest) })}</p>}
        <p>
          {t("results.total", { ms: ms(report.time_us), mb: mb(report.memory_kb) })}
        </p>
        {note}
      </div>
      </div>
    </aside>
  );
}

const keyOf = (r: { kind: TestKind; index: number }) => `${r.kind}-${r.index}`;

/** What the report and the problem's own examples say about one test. Null: only that it ran. */
function detailOf(r: TestOutcome, examples: ProblemView["public_tests"]): Failure | null {
  const test = r.kind === "public" ? examples.find((x) => x.index === r.index) : undefined;
  if (!test) return null;
  return { kind: r.kind, index: r.index, verdict: r.verdict, input: test.input, expected: test.output, actual: r.actual, message: r.message, stdout: r.stdout, stderr: r.stderr };
}

/** A judge report: the tests, the picture of the chosen one, its details, and everything
 * else the report says. `pane`: with the list of tests (the Result tab, whose bar has the
 * verdict); without it, a summary line comes first. */
export function ResultView({
  report,
  celebrate = false,
  afterSummary,
  mode = "function",
  checker = "exact",
  sqlColumns,
  pane = false,
  returns = null,
  examples = NO_EXAMPLES,
}: {
  report: Report;
  celebrate?: boolean;
  /** Shown before the details: the practice outcome, the complexity, the reflection. */
  afterSummary?: React.ReactNode;
  /** A program problem shows text output and stderr (ADR 0028); an SQL one rows (ADR 0031). */
  mode?: ProblemMode;
  checker?: string;
  sqlColumns?: Record<string, string[]>;
  pane?: boolean;
  /** The type the function returns, for the picture. */
  returns?: string | null;
  /** The problem's examples: their expected values. */
  examples?: ProblemView["public_tests"];
}) {
  const { t, i18n } = useTranslation();
  const program = mode === "program";
  const sql = mode === "sql";
  const accepted = report.verdict === "accepted";
  const passed = report.tests.filter((r) => r.verdict === "accepted").length;
  const first = report.first_failure;
  const start = first ? keyOf(first) : report.tests[0] ? keyOf(report.tests[0]) : "";
  const [picked, setPicked] = useState<{ report: Report; key: string } | null>(null);
  const chosen = picked?.report === report ? picked.key : start;
  const at = report.tests.find((r) => keyOf(r) === chosen);
  const isFirst = first !== null && keyOf(first) === chosen;
  const detail = isFirst ? first : at ? detailOf(at, examples) : null;
  const main = (
    <div className={cn("min-w-0 space-y-4", pane && "p-4")}>
      {!pane && (
        <header className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-card-line bg-accent px-4 py-3", accepted && celebrate && "kb-celebrate")}>
          <VerdictBadge verdict={report.verdict} size="lg" />
          <span className="text-sm text-muted-foreground">{t("results.passed", { passed, total: report.total_tests })}</span>
          <span className="text-sm text-muted-foreground tabular-nums">{t("results.total", { ms: ms(report.time_us), mb: mb(report.memory_kb) })}</span>
          {(program || sql) && <span className="text-[13px] text-muted-foreground">{t("results.program.timeNote")}</span>}
        </header>
      )}

      {report.compile_output && (
        <section>
          <h4 className="mb-1 font-semibold">{t("results.compilerOutput")}</h4>
          <p className="mb-2">{describeMessage(i18n, report.compile_output)}</p>
          <pre className="max-h-64 overflow-auto rounded-lg border border-card-line bg-accent px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre-wrap" data-testid="compiler-output" tabIndex={0}>
            {report.compile_output.text}
          </pre>
        </section>
      )}

      {pane && mode === "function" && returns && detail && detail.actual !== null && (
        <VersusPicture returns={returns} expected={detail.expected} actual={detail.actual} mark={detail.verdict === "accepted" ? "none" : checker === "exact" ? "word" : "places"} className="h-[clamp(168px,calc(60vh-340px),300px)] rounded-xl" />
      )}
      {accepted && afterSummary}
      {detail && (
        <FailureView
          failure={detail}
          mode={mode}
          checker={checker}
          sqlColumns={sqlColumns}
          title={isFirst ? undefined : testLabel(t, detail.kind, detail.index)}
          testId={isFirst ? "first-failure" : "test-detail"}
        />
      )}
      {pane && !detail && at && (
        <section data-testid="test-detail">
          <h4 className="flex flex-wrap items-center gap-2 font-semibold">
            {testLabel(t, at.kind, at.index)}
            <VerdictBadge verdict={at.verdict} />
          </h4>
          <p className="mt-1 text-muted-foreground">{t(at.kind === "hidden" ? "results.hiddenNote" : "results.customNote")}</p>
          {at.actual !== null && at.kind !== "hidden" && !sql && (
            <pre className="mt-2 overflow-auto rounded-lg border border-card-line bg-accent px-3 py-2 font-mono text-[13px] whitespace-pre-wrap [overflow-wrap:anywhere]">{program ? asText(at.actual) : JSON.stringify(at.actual)}</pre>
          )}
        </section>
      )}
      {!accepted && afterSummary}

      {report.tests.length > 0 && (
        <table className="w-full text-sm">
          <caption className={pane ? "pt-1 pb-1.5 text-left font-semibold" : "sr-only"}>{t("results.tests")}</caption>
          <thead className="text-left text-[13px] text-muted-foreground">
            <tr>
              <th className="py-1.5 pr-3 font-medium">{t("results.test")}</th>
              <th className="py-1.5 pr-3 font-medium">{t("results.verdict")}</th>
              <th className="py-1.5 pr-3 font-medium">{t("results.timeCol")}</th>
              <th className="py-1.5 font-medium">
                {t(program ? "results.program.output" : sql ? "sqlProblem.result" : "results.returned")}
              </th>
            </tr>
          </thead>
          <tbody>
            {report.tests.map((r) => (
              <tr key={keyOf(r)} className="border-t border-card-line">
                <td className="py-1.5 pr-3 whitespace-nowrap">{testLabel(t, r.kind, r.index)}</td>
                <td className="py-1.5 pr-3">
                  <VerdictBadge verdict={r.verdict} />
                </td>
                <td className="py-1.5 pr-3 tabular-nums whitespace-nowrap">{ms(r.time_us)} ms</td>
                <td className="max-w-0 truncate py-1.5 font-mono text-[13px]" title={r.actual === null || sql ? undefined : program ? asText(r.actual) : JSON.stringify(r.actual)}>
                  {r.actual === null
                    ? r.kind === "hidden"
                      ? t("results.hidden")
                      : ""
                    : program
                      ? firstLine(asText(r.actual))
                      : sql
                        ? t("sqlProblem.rowsCount", { count: asRows(r.actual)?.rows.length ?? 0 })
                        : JSON.stringify(r.actual)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {report.tests.length < report.total_tests && report.verdict !== "compilation_error" && (
        <p className="text-[13px] text-muted-foreground">{t("results.notRun", { count: report.total_tests - report.tests.length })}</p>
      )}
    </div>
  );
  return (
    <div className={cn("@container", pane && "min-h-full")} data-testid="result-view">
      {pane && report.tests.length > 0 ? (
        <div className="grid min-h-full @[700px]:grid-cols-[210px_minmax(0,1fr)] @[900px]:grid-cols-[262px_minmax(0,1fr)]">
          <TestList
            report={report}
            chosen={chosen}
            onChoose={(key) => setPicked({ report, key })}
            note={(program || sql) && <p>{t("results.program.timeNote")}</p>}
          />
          {main}
        </div>
      ) : (
        main
      )}
    </div>
  );
}
const NO_EXAMPLES: ProblemView["public_tests"] = [];
