// The visualizer's cards (ADR 0027, 0049): one per variable. Arrays, sets, grids, lists,
// trees, heaps and graphs are drawn on the canvas stage; maps and plain values are text.
// A change is always marked twice, never by colour alone.
import { useId, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Maximize2, Minimize2 } from "lucide-react";
import { css, THEMES, type Stage } from "@katabox/stage/canvas";
import type { Reach } from "@/learn/canvas/CanvasScene";
import { useCanvasTheme } from "@/learn/canvas/useCanvasTheme";
import { wholeScene } from "@/learn/canvas/zoom";
import { cn } from "@/lib/utils";
import { Drawing } from "@/workspace/debug/visualize/Drawing";
import type { Changes } from "@/workspace/debug/visualize/diff";
import { shownOf, type MapModel, type Model, type ScalarModel } from "@/workspace/debug/visualize/model";
import { isDrawn, namesOutside, type DrawnModel } from "@/workspace/debug/visualize/poses";

type Props<M> = { m: M; changes: Changes };

const SUMMARY_VALUES = 30;
function list(values: string[]): string {
  const head = values.slice(0, SUMMARY_VALUES).join(", ");
  return values.length > SUMMARY_VALUES ? head + ", …" : head;
}

/** What a screen reader hears for a drawing. */
export function labelOf(t: TFunction, m: DrawnModel): string {
  const name = m.name;
  switch (m.kind) {
    case "array":
      return t("debug.visualize.aria.array", { name, values: list(m.cells.map((c) => c.text)) });
    case "set":
      return t("debug.visualize.aria.set", { name, values: list(m.cells.map((c) => c.text)) });
    case "grid":
      return t("debug.visualize.aria.grid", { name, rows: m.len, cols: m.cols });
    case "linked": {
      const values = m.nodes.map((n) => n.text);
      return t("debug.visualize.aria.linked", { name, values: list(values) + (m.cycleTo !== null ? ` ↺ ${values[m.cycleTo]}` : "") });
    }
    case "tree":
      return t(m.heap ? "debug.visualize.aria.heap" : "debug.visualize.aria.tree", { name, count: m.nodes.length });
    case "graph":
      return t("debug.visualize.aria.graph", { name, nodes: m.total, edges: m.edges.length });
  }
}

/** Where each name points: the drawing shows it, and this says it. */
function placesOf(m: DrawnModel, end: string): { name: string; at: string }[] {
  switch (m.kind) {
    case "array":
      return m.pointers.map((p) => ({ name: p.name, at: p.index >= m.cells.length ? `${p.index} (${end})` : String(p.index) }));
    case "grid":
      return m.pointers.map((p) => ({ name: p.name, at: `${p.r},${p.c}` }));
    case "linked":
    case "tree":
      return m.nodes.flatMap((n) => n.labels.map((name) => ({ name, at: n.text })));
    default:
      return [];
  }
}

function Places({ m, changes }: Props<DrawnModel>) {
  const { t } = useTranslation();
  const places = placesOf(m, t("debug.visualize.end"));
  if (places.length === 0) return null;
  return (
    <ul className={namesOutside(m) ? "flex flex-wrap gap-x-3 font-mono text-[13px] text-viz-pointer" : "sr-only"}>
      {places.map((p) => {
        const moved = changes.pointers.has(p.name);
        return (
          <li key={p.name} data-pointer={p.name} data-changed={moved ? "" : undefined} className={cn(moved && "font-bold")}>
            {p.name}: {p.at}
            {moved ? " •" : ""}
          </li>
        );
      })}
    </ul>
  );
}

const CELL = "border-b px-3 py-1";

export function MapView({ m, changes }: Props<MapModel>) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1.5">
      {m.entries.length > 0 && (
        <div className="max-h-72 w-fit max-w-full overflow-auto rounded-xl border border-card-line bg-card">
          <table className="border-separate border-spacing-0 font-mono text-[13px]" aria-label={t("debug.visualize.aria.map", { name: m.name, count: m.len })}>
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className={cn(CELL, "sticky top-0 bg-background font-semibold")}>{t("debug.visualize.key")}</th>
                <th scope="col" className={cn(CELL, "sticky top-0 bg-background font-semibold")}>{t("debug.visualize.value")}</th>
                <th scope="col" className={cn(CELL, "sticky top-0 bg-background")} />
              </tr>
            </thead>
            <tbody className="[&>tr:last-child>td]:border-b-0">
              {m.entries.map((e) => {
                const changed = changes.cells.has(e.key), mark = changed && "bg-[color-mix(in_srgb,var(--viz-changed)_14%,transparent)] font-bold";
                return (
                  <tr key={e.key} data-changed={changed ? "" : undefined}>
                    <td className={cn(CELL, mark)}>{e.key}</td>
                    <td className={cn(CELL, mark)}>{e.value}</td>
                    <td className={cn(CELL, mark, "pl-0 text-viz-changed")} aria-label={changed ? t("debug.visualize.changed") : undefined}>
                      {changed ? "•" : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {m.entries.length === 0 && <p className="text-xs text-muted-foreground">{t("debug.visualize.empty_value")}</p>}
      {changes.removed.length > 0 && <p className="text-xs text-muted-foreground">{t("debug.visualize.removed", { keys: changes.removed.join(", ") })}</p>}
    </div>
  );
}

export function ScalarView({ m, changes }: Props<ScalarModel>) {
  const changed = changes.cells.size > 0;
  return (
    <p className={cn("font-mono text-sm break-all", changed && "font-bold")} data-changed={changed ? "" : undefined}>
      {m.text}
      {changed && <span className="ml-1 text-viz-changed"> •</span>}
    </p>
  );
}

/** A card for one variable: its name, what is shown of it, how many changes, the drawing. */
export function ModelCard({ m, changes, fill }: Props<Model> & { fill?: boolean }) {
  const { t } = useTranslation();
  const titleId = useId();
  const stage = useRef<Stage | null>(null);
  const [reach, setReach] = useState<Reach>({ whole: true, moved: false, fits: true });
  const onReach = (r: Reach) => setReach((was) => (was.whole === r.whole && was.moved === r.moved && was.fits === r.fits ? was : r));
  const shown = shownOf(m), drawn = isDrawn(m);
  const count = changes.cells.size + changes.nodes.size + changes.pointers.size + changes.edges.size + changes.removed.length;
  const empty = drawn && (m.kind === "grid" ? m.rows : m.kind === "array" || m.kind === "set" ? m.cells : m.nodes).length === 0;
  return (
    <figure
      tabIndex={0}
      aria-labelledby={titleId}
      className={cn("relative min-w-0 rounded-2xl border bg-card p-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", drawn ? "space-y-2" : "space-y-1", fill && "flex min-h-0 flex-1 flex-col")}
      data-testid={`viz-${m.name}`}
      data-kind={m.kind}
    >
      <div className="flex min-h-8 items-center gap-2">
        <figcaption id={titleId} className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-xs">
          <span className="font-mono text-[13px] font-bold">{m.name}</span>
          {empty && <span className="text-muted-foreground">{t("debug.visualize.empty_value")}</span>}
          {m.kind === "linked" && m.cycleTo !== null && (
            <span className="text-muted-foreground" data-cycle="">
              ↺ {t("debug.visualize.cycle", { value: m.nodes[m.cycleTo]!.text })}
            </span>
          )}
          {shown && (
            <span className="text-muted-foreground">
              {shown.total === null
                ? t("debug.visualize.showingSome", { shown: shown.shown })
                : t("debug.visualize.showing", { shown: shown.shown, total: shown.total })}
            </span>
          )}
          {count > 0 && <span className="font-semibold text-viz-changed">• {t("debug.visualize.changedCount", { count })}</span>}
        </figcaption>
        {drawn && (!reach.whole || reach.moved) && (
          <button
            type="button"
            onClick={() => stage.current && wholeScene(stage.current)}
            className="flex h-8 flex-none items-center gap-1.5 rounded-lg px-2 text-xs font-semibold hover:bg-accent"
            data-testid="whole-scene"
          >
            {reach.whole ? <Minimize2 aria-hidden className="size-3.5" /> : <Maximize2 aria-hidden className="size-3.5" />}
            {reach.whole ? t("learn.stage.follow") : t("learn.stage.whole")}
          </button>
        )}
      </div>
      {drawn && <Places m={m} changes={changes} />}
      {drawn ? (
        <Drawing m={m} changes={changes} label={labelOf(t, m)} fill={fill} stage={stage} onReach={onReach} />
      ) : m.kind === "map" ? (
        <MapView m={m} changes={changes} />
      ) : (
        <ScalarView m={m} changes={changes} />
      )}
    </figure>
  );
}

/** The legend for the change marker: a lifted block on its plate, and the dot of the texts. */
export function ChangeLegend() {
  const { t } = useTranslation();
  const [top, side, , line] = THEMES[useCanvasTheme()].fam.orange;
  return (
    <p className="flex items-center gap-2 text-xs text-muted-foreground">
      <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden className="flex-none">
        <rect x="1" y="12" width="24" height="7" rx="3" fill={css(side)} stroke={css(line)} strokeWidth="1.3" />
        <rect x="5" y="3" width="16" height="12" rx="3" fill={css(side)} />
        <path d="M5 9V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3z" fill={css(top)} />
        <rect x="5" y="3" width="16" height="12" rx="3" fill="none" stroke={css(line)} strokeWidth="1.3" />
      </svg>
      <span>
        <span className="font-bold text-viz-changed">•</span> {t("debug.visualize.changed")}
      </span>
    </p>
  );
}
