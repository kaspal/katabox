// The three layouts of the solve page (ADR 0052) and what `workspace.layout` keeps of them:
// the one in use and each one's own pane sizes, in percent.
import type { JsonValue } from "@/bindings";

export const WORK_LAYOUTS = ["text", "picture", "code"] as const;
/** Text and code: the problem beside the code, the results under it. Code and picture: the
 * code beside the results at full height. Only code: the results are a bar of tabs. */
export type WorkLayout = (typeof WORK_LAYOUTS)[number];

export type Sizes = Record<string, number>;
export type SavedLayouts = {
  layout?: WorkLayout;
  /** `main`: problem and work; `right`: editor and results. */
  text?: { main?: Sizes; right?: Sizes };
  /** Editor and results. */
  picture?: Sizes;
};

/** The bar of tabs that stays of the results when they are folded, in pixels. */
export const RESULTS_BAR = 60;

const object = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Two panes that share the whole width or height; anything else is not a size. */
function pair(v: unknown, a: string, b: string, as: [string, string] = [a, b]): Sizes | undefined {
  const o = object(v), x = o?.[a], y = o?.[b];
  if (typeof x !== "number" || typeof y !== "number" || !(x >= 0) || !(y >= 0) || Math.abs(x + y - 100) > 1) return undefined;
  return { [as[0]]: x, [as[1]]: y };
}

/** Reads what was saved, also in the form KataBox used before the three layouts: `main`,
 * `right`, and `wide` (code and drawing), which became Code and picture. A pane that was
 * hidden then is open again: the buttons that brought it back are gone. */
export function parseLayouts(v: JsonValue | null): SavedLayouts {
  const o = object(v);
  if (!o) return {};
  const old = o.text === undefined && o.picture === undefined && o.layout === undefined;
  if (old) {
    const seen = (s: Sizes | undefined) => (s && Object.values(s).every((x) => x >= 5) ? s : undefined);
    return clean({
      text: { main: seen(pair(o.main, "problem", "work")), right: seen(pair(o.right, "editor", "results")) },
      picture: seen(pair(o.wide, "wide-code", "wide-drawing", ["editor", "results"])),
    });
  }
  const text = object(o.text);
  return clean({
    layout: WORK_LAYOUTS.find((l) => l === o.layout),
    text: { main: pair(text?.main, "problem", "work"), right: pair(text?.right, "editor", "results") },
    picture: pair(o.picture, "editor", "results"),
  });
}

/** Without the parts that say nothing. */
function clean(s: SavedLayouts): SavedLayouts {
  const text = { ...(s.text?.main && { main: s.text.main }), ...(s.text?.right && { right: s.text.right }) };
  return { ...(s.layout && { layout: s.layout }), ...(Object.keys(text).length > 0 && { text }), ...(s.picture && { picture: s.picture }) };
}

/** The problem's share where nothing is saved: as drawn at 1600 px, and never so narrow
 * that the names of its tabs need a second line in English. */
export function problemShare(width: number): number {
  return width > 0 ? Math.min(46, Math.max(31, (430 / width) * 100)) : 36;
}
