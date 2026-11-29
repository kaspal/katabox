// Big-O, "shapes of work" (Stage K6, screen 8a): one tile is one step, the same size in every
// shape, so the shapes compare honestly. The input is a row of n tiles; each growth class
// turns it into a shape: a dot (1), folds (log n: the row halves until one is left), a line
// (n), a strip (n × log n), a square (n²), and 2ⁿ as a tower too tall to draw. It reads the
// Big-O tracer's existing snapshot only (`chart.shown`, `chart.n`, `vars.steps`): the
// class being built grows with the code line (the log loop fold by fold). Replaces the
// six-curve chart; narration, steps and cases are unchanged (K-D6).
import { useTranslation } from "react-i18next";
import { GROWTH_CLASSES } from "../engine/growth";
import { SceneFallback, sceneSummary, type SceneProps } from "./common";
import { fam } from "../stage/tiles";

const TILE = 9;
const GAP = 2;
/** Above this many tiles a shape is drawn as a capped tower with its count. */
const MAX_TILES = 288;
const FAMILIES = ["green", "blue", "yellow", "orange", "red", "violet"] as const;

const log = (n: number) => Math.floor(Math.log2(n)) + 1;

type Shape = { rows: number[]; capped?: boolean };

/** Rows of tiles (left-aligned widths) for class `k` at size n, `steps` built so far. */
export function shapeOf(k: number, n: number, steps: number | null): Shape {
  switch (k) {
    case 0:
      return { rows: [1] };
    case 1: {
      const rows: number[] = [];
      for (let w = n, i = 0; i < log(n); i++, w = Math.max(1, Math.floor(w / 2))) rows.push(w);
      return { rows: rows.slice(0, steps ?? rows.length) };
    }
    case 2:
      return { rows: [n] };
    case 3:
      return { rows: Array.from({ length: log(n) }, () => n) };
    case 4:
      return { rows: Array.from({ length: n }, () => n) };
    default: {
      const total = 2 ** n;
      if (total <= MAX_TILES) return { rows: Array.from({ length: Math.ceil(total / 16) }, (_, r) => Math.min(16, total - r * 16)) };
      return { rows: Array.from({ length: MAX_TILES / 16 }, () => 16), capped: true };
    }
  }
}

function Tiles({ shape, family, testId }: { shape: Shape; family: (typeof FAMILIES)[number]; testId: string }) {
  const w = Math.max(...shape.rows, 1) * (TILE + GAP);
  const h = shape.rows.length * (TILE + GAP) + (shape.capped ? 12 : 0);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden data-testid={testId} data-tiles={shape.rows.reduce((a, b) => a + b, 0)}>
      {shape.capped && (
        <path d={`M0 8 l${w / 4} -6 l${w / 4} 6 l${w / 4} -6 l${w / 4} 6`} fill="none" stroke="var(--ol)" strokeWidth={1.5} strokeDasharray="3 2" />
      )}
      {shape.rows.map((cols, r) =>
        Array.from({ length: cols }, (_, c) => (
          <rect
            key={`${r}-${c}`}
            x={c * (TILE + GAP)}
            y={(shape.capped ? 12 : 0) + r * (TILE + GAP)}
            width={TILE}
            height={TILE}
            rx={2.2}
            style={{ fill: fam(family, "base"), stroke: "var(--ol)" }}
            strokeWidth={1}
          />
        )),
      )}
    </svg>
  );
}

/** How each class grows when n doubles (the badge under its shape). */
export const DOUBLE_BADGES = ["×1", "+1", "×2", "×2+", "×4", "×2ⁿ"] as const;

/** Times at a million items, one step per nanosecond (the "at scale" step). */
export const AT_SCALE = ["1 ns", "20 ns", "1 ms", "20 ms", "≈ 17 min", "> 13.8 bn years"] as const;

export function BigOScene({ step, def }: SceneProps) {
  const { t } = useTranslation();
  const chart = step.chart;
  const growth = step.growth;
  const n = chart?.n ?? 1;
  const shown = chart?.shown ?? 0;
  const building = step.vars.steps;
  // While the log loop runs, `shown` is still 1: the folds being built are class 1.
  const inLog = shown === 1 && typeof step.vars.i === "number";
  const classes = GROWTH_CLASSES.slice(0, inLog ? 2 : shown);
  const atScale = growth?.atScale === true;
  const doubling = growth?.double !== undefined && (growth.prev ?? 0) > 0;
  return (
    <div className="relative w-full" data-testid="bigo-scene" data-mode={atScale ? "scale" : growth?.double !== undefined ? "double" : "build"}>
      <div role="group" aria-label={sceneSummary(t, step)} className="space-y-4 py-2">
        <div className="flex items-center justify-center gap-2 font-mono text-sm font-bold">
          <span>{atScale ? `n = 1 000 000 · ${t("learn.stage.bigo.atScale")}` : `n = ${n}`}</span>
          {!atScale && (
            <span className="flex gap-[3px]" aria-hidden data-testid="bigo-input">
              {Array.from({ length: Math.min(n, 16) }, (_, k) => (
                <span key={k} className="block size-5 rounded-md border-[1.5px] border-ol bg-chip shadow-[0_2px_0_var(--ol)]" />
              ))}
            </span>
          )}
        </div>
        {atScale ? (
          <ul className="mx-auto grid max-w-md gap-1.5" data-testid="bigo-scale">
            {GROWTH_CLASSES.map((g, k) => (
              <li key={g.label} className="flex items-center gap-3 font-mono text-sm">
                <b className="w-24">{g.label}</b>
                <span
                  aria-hidden
                  className="block h-3 rounded border-[1.3px] border-ol"
                  style={{ width: `${12 + k * 16}%`, background: fam(FAMILIES[k]!, "base") }}
                />
                <span className="ml-auto">{AT_SCALE[k]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="flex flex-wrap items-start justify-center gap-x-6 gap-y-4">
            {classes.map((g, k) => {
              const live = inLog && k === 1;
              const shape = shapeOf(k, n, live && typeof building === "number" ? building : null);
              const count = g.f(n);
              return (
                <li key={g.label} className="flex flex-col items-start gap-1.5" data-class={g.label}>
                  <b className="font-mono text-sm">{g.label}</b>
                  <Tiles shape={shape} family={FAMILIES[k]!} testId={`bigo-shape-${k}`} />
                  <span className="font-mono text-xs text-muted-foreground">
                    {t("learn.stage.bigo.steps", { count: live && typeof building === "number" ? building : count })}
                  </span>
                  {doubling && (
                    <span
                      className="rounded-md border-[1.5px] border-ol px-1.5 font-mono text-[11px] font-extrabold"
                      style={{ background: fam(FAMILIES[k]!, "top"), color: "var(--on-fam)" }}
                      data-badge={DOUBLE_BADGES[k]}
                    >
                      {DOUBLE_BADGES[k]}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <SceneFallback t={t} step={step} def={def} />
    </div>
  );
}
