// Side-by-side trace (B1): your stops on the left, the reference's on the right, one shared
// scrubber. Each side draws its own variables with the existing visualizer and shows its own
// current line in a read-only code strip. The reference code appears only here, after the
// user asked for this view, labelled "Reference solution".
import { useMemo, useState } from "react";
import { ViewSwitch } from "@/learn/canvas/ViewSwitch";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEFAULT_SETTINGS } from "@/workspace/debug/visualize/model";
import type { SideTrace } from "@/workspace/debug/visualize/sideTrace";
import { alignTraces } from "@/workspace/debug/visualize/traceAlign";
import type { DrawContext } from "@/workspace/debug/visualize/Drawing";
import { StopCanvas } from "@/workspace/debug/visualize/VisualizeTab";

const HIDDEN = new Set(["function", "module", "type", "builtin_function_or_method", "method"]);
/** Lines shown around the current one. */
const AROUND = 3;

/** A few lines of `code` around `line` (1-based), the current one marked. */
export function CodeStrip({ code, line, label }: { code: string; line: number | null; label: string }) {
  const lines = code.split(/\r?\n/);
  const at = line ?? 1;
  const from = Math.max(1, Math.min(at - AROUND, lines.length - AROUND * 2));
  const to = Math.min(lines.length, from + AROUND * 2);
  return (
    <figure className="overflow-hidden rounded-lg border-[1.5px] border-border bg-background" aria-label={label} data-testid="code-strip">
      <pre className="overflow-x-auto py-1 font-mono text-xs leading-5">
        {lines.slice(from - 1, to).map((text, k) => {
          const n = from + k;
          const current = n === line;
          return (
            <div key={n} className={current ? "bg-[var(--fam-yellow-top)] text-[var(--on-fam)]" : undefined} data-current={current || undefined}>
              <span className="inline-block w-8 select-none pr-2 text-right text-muted-foreground" aria-hidden>
                {current ? "▶" : n}
              </span>
              {text || " "}
            </div>
          );
        })}
      </pre>
    </figure>
  );
}

function Side({
  title,
  tag,
  trace,
  at,
  code,
  testId,
  draw,
}: {
  title: string;
  tag?: boolean;
  trace: SideTrace;
  at: number | null;
  code: string;
  testId: string;
  draw: DrawContext;
}) {
  const { t } = useTranslation();
  const stop = at === null ? null : trace.stops[at];
  const previous = at !== null && at > 0 ? trace.stops[at - 1]!.info : null;
  // Containers are drawn; plain values are one compact line each (ints still point into the
  // arrays drawn above them, as in the Visualize tab).
  const shown = useMemo(() => (stop ? stop.info.locals.filter((l) => !HIDDEN.has(l.type)) : []), [stop]);
  const names = useMemo(() => shown.filter((l) => l.children > 0).map((l) => l.name), [shown]);
  const scalars = shown.filter((l) => l.children === 0);
  const last = at !== null && at === trace.stops.length - 1;
  return (
    <section className="min-w-0 space-y-2 rounded-xl border-[1.5px] border-border bg-panel2 p-3" data-testid={testId}>
      <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {tag ? (
          <span className="rounded-md border-[1.5px] border-ol px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-wider" style={{ background: "var(--fam-violet-top)", color: "var(--on-fam)" }}>
            {title}
          </span>
        ) : (
          title
        )}
        <span className="ml-auto font-normal normal-case tracking-normal">
          {stop ? t("debug.sideBySide.step", { n: at! + 1, total: trace.stops.length }) : t("debug.sideBySide.noStop")}
        </span>
      </h4>
      <CodeStrip code={code} line={stop?.line ?? null} label={title} />
      {scalars.length > 0 && (
        <dl className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs" data-testid={`${testId}-scalars`}>
          {scalars.map((l) => (
            <div key={l.name} className="flex gap-1">
              <dt className="text-muted-foreground">{l.name}</dt>
              <dd>= {l.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {stop && names.length > 0 && <StopCanvas stop={stop.info} previous={previous} names={names} settings={DEFAULT_SETTINGS} draw={draw} />}
      {(last || !stop) && (
        <p className="font-mono text-xs" data-testid={`${testId}-returned`}>
          {trace.failed
            ? t("debug.sideBySide.failed", { reason: trace.failed })
            : t("debug.compare.returned", { value: trace.returned ?? "—" })}
        </p>
      )}
      {trace.truncated && last && <p className="text-xs text-muted-foreground">{t("debug.sideBySide.truncated", { n: trace.stops.length })}</p>}
    </section>
  );
}

export function SideBySide({
  mine,
  reference,
  code,
  referenceCode,
  arrays,
  view = "2d",
  onView,
}: {
  mine: SideTrace;
  reference: SideTrace;
  code: string;
  referenceCode: string;
  /** The test's array parameters and their lengths, for index alignment. */
  arrays: Record<string, number>;
  /** Iso or 2D, as in the Visualize tab. */
  view?: "iso" | "2d";
  onView?: (v: "iso" | "2d") => void;
}) {
  const { t } = useTranslation();
  const al = useMemo(() => alignTraces(mine.stops, reference.stops, arrays), [mine, reference, arrays]);
  const [[k, cut], setAt] = useState<[number, boolean]>([0, false]);
  // One step moves the drawings; a jump on the scrubber cuts.
  const setK = (to: number) => setAt([to, Math.abs(to - k) !== 1]);
  const draw = useMemo<DrawContext>(() => ({ pane: "panel", view, cut }), [view, cut]);
  const total = al.pairs.length;
  const pair = al.pairs[Math.min(k, total - 1)] ?? [null, null];
  return (
    <div className="space-y-3" data-testid="side-by-side" data-mode={al.mode}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{t("debug.sideBySide.title")}</h3>
        <span className="text-xs text-muted-foreground" data-testid="side-by-side-aligned">
          {al.mode === "index"
            ? t("debug.sideBySide.alignedIndex", { mine: al.mine.name, reference: al.reference.name, param: al.mine.param })
            : t("debug.sideBySide.alignedProgress")}
        </span>
        {onView && (
          <span className="ml-auto">
            <ViewSwitch small view={view} onView={onView} />
          </span>
        )}
      </div>
      {total > 0 && (
        <div className="flex items-center gap-2">
          <Button size="icon" variant="outline" className="size-7" aria-label={t("debug.sideBySide.prev")} disabled={k <= 0} onClick={() => setK(k - 1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <input
            type="range"
            min={0}
            max={total - 1}
            value={Math.min(k, total - 1)}
            onChange={(e) => setK(Number(e.target.value))}
            aria-label={t("debug.sideBySide.scrubber")}
            aria-valuetext={t("debug.sideBySide.position", { n: k + 1, total })}
            className="min-w-0 flex-1 accent-[var(--primary)]"
            data-testid="side-by-side-scrubber"
          />
          <Button size="icon" variant="outline" className="size-7" aria-label={t("debug.sideBySide.next")} disabled={k >= total - 1} onClick={() => setK(k + 1)}>
            <ChevronRight aria-hidden />
          </Button>
          <span className="w-16 text-right text-xs tabular-nums text-muted-foreground">
            {k + 1} / {total}
          </span>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Side title={t("debug.compare.mine")} trace={mine} at={pair[0]} code={code} testId="side-mine" draw={draw} />
        <Side title={t("debug.visualize.referenceTag")} tag trace={reference} at={pair[1]} code={referenceCode} testId="side-reference" draw={draw} />
      </div>
    </div>
  );
}
