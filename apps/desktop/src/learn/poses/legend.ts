// What the Colours button lists: the topic's roles in the colours its scene really uses, plus
// the few looks a scene adds of its own. `legend.test.ts` compares it with what is drawn.
import type { Role, TracerDef } from "../engine/types";
import type { Family } from "@katabox/stage/canvas";
import { familyOf } from "./families";

export type LegendEntry = {
  /** `learn.roles.<name>` */
  name: string;
  family: Family;
  faded?: boolean;
  raised?: boolean;
};

const WINDOW: LegendEntry = { name: "window", family: "blue" };
const LANES: readonly [Role, LegendEntry][] = [["compare", { name: "bucket", family: "yellow" }], ["compare", { name: "in_bucket", family: "blue" }]];
const THE_KEY: LegendEntry = { name: "the_key", family: "green" };

/** Looks beyond the tracer's roles, and the role each one follows. */
const EXTRA: Record<string, readonly [after: Role, entry: LegendEntry][]> = {
  "quick-sort": [["pivot", { name: "smaller_than_pivot", family: "blue" }]],
  "red-black-insert": [["idle", { name: "just_changed", family: "green" }]],
  "tree-traversals": [["key", { name: "written", family: "red" }]],
  "counting-sort": LANES, "radix-sort": LANES, "bucket-sort": LANES,
  "sliding-window": [["swap", WINDOW]], "rolling-hash": [["swap", WINDOW]], "deque-monotonic-queue": [["swap", WINDOW]],
  "monotonic-stack": [["sorted", { name: "written", family: "red" }]],
  stack: [["compare", { name: "popped", family: "green" }]],
  "separate-chaining": [["compare", THE_KEY]],
  "open-addressing": [["compare", { name: "visited", family: "yellow" }], ["compare", THE_KEY], ["compare", { name: "removed", family: "slate" }]],
  "bloom-filter": [["swap", { name: "set_bit", family: "blue" }]],
  "towers-of-hanoi": [["swap", { name: "running", family: "yellow" }]],
};
const WALL: LegendEntry = { name: "wall", family: "slate" };
/** Roles of the tracer that its scene never shows. */
const HIDDEN: Record<string, readonly Role[]> = {
  "bubble-sort": ["out"], "selection-sort": ["out"],
  "counting-sort": ["compare"], "radix-sort": ["compare"], "bucket-sort": ["compare"], "separate-chaining": ["swap"], "fractional-knapsack": ["key"],
};
/** Roles drawn above the row as well. */
const RAISED: Record<string, readonly Role[]> = { "quick-sort": ["swap"] };

export function legendOf(def: Pick<TracerDef, "id" | "scene" | "legend" | "roleLabels">): LegendEntry[] {
  return [...def.legend.flatMap((role): LegendEntry[] => [
    ...(HIDDEN[def.id]?.includes(role) ? [] : [{ name: def.roleLabels?.[role] ?? role, family: familyOf(def, role), ...(role === "out" ? { faded: true } : {}), ...(RAISED[def.id]?.includes(role) ? { raised: true } : {}) }]),
    ...(EXTRA[def.id] ?? []).filter(([after]) => after === role).map(([, e]) => e),
  ]), ...(def.scene === "grid" ? [WALL] : [])];
}

/** Colours a scene explains by itself, with a label on the pieces. */
export const UNLISTED: Record<string, readonly Family[]> = {
  // Each shape carries the name of its class, each row of switches its own.
  "big-o-growth": ["green", "violet", "blue", "yellow", "orange", "red"],
  "bit-manipulation": ["yellow", "blue"],
  // Pegs are named, discs numbered.
  "towers-of-hanoi": ["slate", "violet"],
  // "Left run" and "right run" stand above theirs.
  "merge-sort": ["blue", "yellow"], "tim-sort": ["blue"],
};
