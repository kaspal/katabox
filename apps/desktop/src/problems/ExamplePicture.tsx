// An example of a problem as a picture (ADR 0052): the input comes in, then the output. It
// runs no code (`example.ts`). It moves once when it appears and rests; under the pointer or on
// focus it moves again. What cannot be drawn is shown as clear text or as a table instead.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Stage } from "@katabox/stage/canvas";
import type { ProblemView } from "@/bindings";
import { CanvasScene, type Space } from "@/learn/canvas/CanvasScene";
import { useCanvasTheme } from "@/learn/canvas/useCanvasTheme";
import { useTopicView } from "@/learn/canvas/useTopicView";
import { useReducedMotion } from "@/learn/engine/media";
import { usePainted } from "@/lib/usePainted";
import { cn } from "@/lib/utils";
import { parseSignature } from "@/workspace/results/validate";
import { NamedInputTables } from "@/workspace/sql/SqlViews";
import { RowsTable } from "@/workspace/sql/RowsTable";
import { asRows, parseSqlTables } from "@/workspace/sql/tables";
import { callsOf, partsOf, pictureOf, type Part } from "./example";

/** Room for the label at the top left, and air at the other sides. */
const LABELLED: Space["pad"] = [46, 16, 16, 16], PLAIN: Space["pad"] = [10, 12, 10, 12];
const NOTHING: never[] = [];
/** How long the input stands before the output comes. */
const WAIT_MS = 1100;

export type ExampleData = { inputs: Part[]; output: Part; calls: ReturnType<typeof callsOf> };
/** Example `index` (from 0) of a function problem; null for programs and SQL. */
export function useExample(p: ProblemView, index: number): ExampleData | null {
  return useMemo(() => {
    const sig = p.mode === "function" ? parseSignature(p.signature) : null, test = p.public_tests[index];
    if (!sig || !test) return null;
    return { ...partsOf(p.id, sig, test), calls: callsOf(sig, test) };
  }, [p, index]);
}

const pre = "min-w-0 overflow-auto rounded-xl border border-card-line bg-card px-4 py-3 font-mono text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]";
const Label = (p: { children: ReactNode }) => <p className="mb-1.5 text-[13px] font-semibold text-muted-foreground" {...p} />;

/** The example in words, large, where there is no drawing. */
function InWords({ problem, index, example }: { problem: ProblemView; index: number; example: ExampleData | null }) {
  const { t } = useTranslation();
  const test = problem.public_tests[index];
  if (!test) return null;
  if (problem.mode === "sql") {
    const columns = Object.fromEntries(parseSqlTables(problem.sql_tables).map((x) => [x.name, x.columns.map((c) => c.name)])), out = asRows(test.output);
    return (
      <div className="flex flex-col gap-3">
        <NamedInputTables input={test.input} columns={columns} limit={4} />
        {out && <RowsTable caption={t("problems.output")} columns={out.columns} rows={out.rows} limit={4} />}
      </div>
    );
  }
  if (example?.calls)
    return (
      <div className="flex flex-wrap items-start gap-4">
        <table className="font-mono text-[15px]" data-testid="example-calls">
          <caption className="mb-1.5 text-left font-sans text-[13px] font-semibold text-muted-foreground">{t("problems.calls")}</caption>
          <tbody>
            {example.calls.map((c, k) => (
              <tr key={k}>
                <td className="py-0.5 pr-6">{c.call}</td>
                {c.result !== null && <td className="py-0.5 text-difficulty-easy">{c.result}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {example.calls[0]?.result === null && (
          <div>
            <Label>{t("problems.output")}</Label>
            <pre className={pre}>{example.output.text}</pre>
          </div>
        )}
      </div>
    );
  const text = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));
  return (
    <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))]">
      <div className="flex min-w-0 flex-col">
        <Label>{t("problems.input")}</Label>
        <pre className={pre}>{example ? example.inputs.map((p) => `${p.name} = ${p.text}`).join("\n") : text(test.input.stdin)}</pre>
      </div>
      <div className="flex min-w-0 flex-col">
        <Label>{t("problems.output")}</Label>
        <pre className={pre}>{example ? example.output.text : text(typeof test.output === "object" && test.output !== null && "stdout" in test.output ? test.output.stdout : test.output)}</pre>
      </div>
    </div>
  );
}

export function ExamplePicture({ problem, index = 0, hold = false, words = true, className, label }: { problem: ProblemView; index?: number; /** Another picture moves now. */ hold?: boolean; /** Where there is no drawing, show the values in words (false: nothing). */ words?: boolean; className?: string; /** What stands at the top left. */ label?: ReactNode }) {
  const { t } = useTranslation();
  const example = useExample(problem, index);
  // The room a picture has here; the words take the height they need.
  const probe = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null);
  const theme = useCanvasTheme(), still = useReducedMotion(), [view] = useTopicView("");
  const [size, setSize] = useState({ w: 690, h: 376 });
  const painted = usePainted();
  useLayoutEffect(() => {
    if (!painted) return;
    const el = probe.current!;
    const read = () => el.clientWidth > 0 && setSize((was) => (was.w === el.clientWidth && was.h === el.clientHeight ? was : { w: el.clientWidth, h: el.clientHeight }));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [painted]);
  const outName = t("problems.output_name"), pad = label ? LABELLED : PLAIN;
  const picture = useMemo(() => (painted && example && !example.calls ? pictureOf(example.inputs, example.output, outName, { ...size, pad }) : null), [painted, example, outName, size, pad]);
  // Until then the picture's room is kept.
  const room = !painted && !!example && !example.calls && example.inputs.some((p) => p.model);
  const key = `${problem.id}:${index}`, end = picture?.steps === 2 ? 1 : 0;
  const [step, setStep] = useState(0);
  useEffect(() => setStep(0), [key]);
  useEffect(() => {
    if (still || hold || step >= end) return;
    const id = window.setTimeout(() => setStep(end), WAIT_MS);
    return () => window.clearTimeout(id);
  }, [still, hold, step, end, key]);
  const again = () => !still && setStep((s) => (s >= end ? 0 : s));
  const cuts = picture ? [...(example?.inputs ?? []), ...(end ? [example!.output] : [])].filter((p) => p.cut) : [];
  return (
    <div onPointerEnter={again} className={cn("relative overflow-hidden bg-panel2", picture || room ? className : "flex-none")} data-testid="example-picture" data-drawn={picture ? "" : undefined} data-step={picture ? (still ? end : step) : undefined}>
      <div ref={probe} aria-hidden className={cn("invisible absolute inset-x-0 top-0", className)} />
      {picture ? (
        <div aria-hidden inert className="pointer-events-none absolute inset-0">
          <CanvasScene key={key} stage={stage} scene={picture.scene} index={still ? end : Math.min(step, end)} theme={theme} view={view} still={still} label="" pad={pad} keepOut={NOTHING} />
        </div>
      ) : (
        words && !room && <div className={cn("px-5 pb-5", label ? "pt-[62px]" : "pt-5")} role="group" aria-label={t("problems.example", { n: index + 1 })}>
          <InWords problem={problem} index={index} example={example} />
        </div>
      )}
      {label && <div className="absolute top-3.5 left-4">{label}</div>}
      {cuts.length > 0 && (
        <p className="absolute right-4 bottom-3 rounded-lg bg-float px-2.5 py-1 text-[13px] text-muted-foreground" data-testid="example-cut">
          {cuts.map((p) => t("problems.first_part", { name: p.name || outName, shown: p.cut!.shown, total: p.cut!.total })).join(", ")}
        </p>
      )}
    </div>
  );
}

/** The example's values as the statement writes them. */
export function ExampleText({ example, className }: { example: ExampleData; className?: string }) {
  const { t } = useTranslation();
  return (
    <dl className={cn("grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-xl border border-card-line bg-accent px-4 py-3 font-mono text-sm leading-relaxed", className)} data-testid="example-text">
      {example.inputs.map((p) => (
        <div key={p.name} className="contents">
          <dt className="text-muted-foreground">{p.name}</dt>
          <dd className="[overflow-wrap:anywhere]">{p.text}</dd>
        </div>
      ))}
      <dt className="text-muted-foreground">{t("problems.output_name")}</dt>
      <dd className="font-semibold [overflow-wrap:anywhere]">{example.output.text}</dd>
    </dl>
  );
}
