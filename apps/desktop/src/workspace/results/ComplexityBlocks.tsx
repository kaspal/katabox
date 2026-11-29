// The complexity estimate as Big-O blocks (F4, the Learn "shapes of work" language): one column
// per measured size n, as many tiles as your code's time at n is a multiple of its time at the
// smallest n (one tile = the work at the smallest size), the reference's column as a dashed
// outline beside it. Same tile size everywhere, so the shapes compare honestly. Still an
// estimate: the label says "Estimated", as the chart does.
import { useTranslation } from "react-i18next";
import type { ProfileView } from "@/bindings";

/** Tiles drawn per column at most; above it the column is capped with a zigzag and its count. */
export const MAX_TILES = 48;
const TILE = 8;
const GAP = 2;
const COLS = 4; // tiles per row inside a column

/** Work units per size: time / time at the smallest size, rounded, at least 1. */
export function workUnits(times: readonly { n: number; us: number }[]): { n: number; units: number }[] {
  if (times.length === 0) return [];
  const base = Math.max(1, times[0]!.us);
  return times.map((p) => ({ n: p.n, units: Math.max(1, Math.round(p.us / base)) }));
}

function Column({ units, family, dashed, testId }: { units: number; family: string; dashed?: boolean; testId: string }) {
  const shown = Math.min(units, MAX_TILES);
  const rows = Math.ceil(shown / COLS);
  const w = COLS * (TILE + GAP);
  const capped = units > MAX_TILES;
  const h = rows * (TILE + GAP) + (capped ? 10 : 0);
  return (
    <svg width={w} height={Math.max(h, TILE)} viewBox={`0 0 ${w} ${Math.max(h, TILE)}`} aria-hidden data-testid={testId} data-units={units}>
      {capped && <path d={`M0 6 l${w / 4} -5 l${w / 4} 5 l${w / 4} -5 l${w / 4} 5`} fill="none" stroke="var(--ol)" strokeWidth={1.3} strokeDasharray="3 2" />}
      {Array.from({ length: shown }, (_, k) => {
        const r = rows - 1 - Math.floor(k / COLS); // bottom-up
        const c = k % COLS;
        return (
          <rect
            key={k}
            x={c * (TILE + GAP)}
            y={(capped ? 10 : 0) + r * (TILE + GAP)}
            width={TILE}
            height={TILE}
            rx={2}
            style={dashed ? { fill: "none", stroke: "var(--muted-foreground)" } : { fill: `var(--fam-${family}-base)`, stroke: "var(--ol)" }}
            strokeWidth={1}
            strokeDasharray={dashed ? "2 1.5" : undefined}
          />
        );
      })}
    </svg>
  );
}

export function ComplexityBlocks({ view, label }: { view: ProfileView; label: string }) {
  const { t } = useTranslation();
  const you = workUnits(view.points.map((p) => ({ n: p.n, us: p.median_us })));
  const refTimes = view.reference.filter((r) => view.points.some((p) => p.n === r.n)).map((r) => ({ n: r.n, us: r.us }));
  const ref = workUnits(refTimes);
  const refUnits = new Map(ref.map((r) => [r.n, r.units]));
  return (
    <figure className="space-y-2" data-testid="complexity-blocks">
      <figcaption className="text-xs text-muted-foreground">{t("complexity.blocks.caption", { label })}</figcaption>
      <div className="flex flex-wrap items-end gap-4">
        {you.map((p) => (
          <div key={p.n} className="flex flex-col items-center gap-1" data-n={p.n}>
            <div className="flex items-end gap-1">
              <Column units={p.units} family="blue" testId={`blocks-you-${p.n}`} />
              {refUnits.has(p.n) && <Column units={refUnits.get(p.n)!} family="sand" dashed testId={`blocks-ref-${p.n}`} />}
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">n = {p.n.toLocaleString()}</span>
            <span className="font-mono text-[11px]">×{p.units}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">{t("complexity.blocks.legend")}</p>
    </figure>
  );
}
