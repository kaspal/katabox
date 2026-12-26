// What the Colours button lists: the topic's roles in the colours its scene really uses, plus
// the few looks a scene adds of its own. `legend.test.ts` compares it with what is drawn.
import type { Role, TracerDef } from "../engine/types";
import type { Family } from "@katabox/stage/canvas";
import { ROLE_FAMILY } from "./common";
import { familyOf } from "./families";

export type LegendEntry = {
  /** `learn.roles.<name>` */
  name: string;
  family: Family;
  faded?: boolean;
  raised?: boolean;
  /** Only ever a rod or a line, never a block. */
  line?: "solid" | "dashed";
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
  "heap-sort": [["swap", { name: "root", family: "violet" }]],
  "floyd-warshall": [["key", { name: "read", family: "orange" }]],
  "grid-paths": [["sorted", { name: "wall", family: "slate" }]],
  sudoku: [["key", { name: "filled", family: "blue" }], ["key", { name: "given", family: "slate" }]],
};
const WALL: LegendEntry = { name: "wall", family: "slate" };
/** Roles of the tracer that its scene never shows. */
const HIDDEN: Record<string, readonly Role[]> = {
  "bubble-sort": ["out"], "selection-sort": ["out"],
  "counting-sort": ["compare"], "radix-sort": ["compare"], "bucket-sort": ["compare"], "separate-chaining": ["swap"], "fractional-knapsack": ["key"],
};
/** Roles that only edges and lines show; a dashed one is being looked at or left out. */
const LINES: Record<string, Partial<Record<Role, "solid" | "dashed">>> = {
  "graph-representations": { sorted: "solid" },
  bfs: { compare: "dashed" }, dfs: { compare: "dashed" }, dijkstra: { compare: "dashed" }, "cycle-detection": { compare: "dashed" }, "bipartite-check": { compare: "dashed" }, "bridges-articulation": { compare: "dashed" },
  prim: { pivot: "solid", out: "dashed" }, kruskal: { swap: "solid" }, "eulerian-path": { swap: "solid" }, "max-flow": { out: "dashed" },
  "convex-hull": { swap: "dashed" }, "segment-intersection": { compare: "dashed", sorted: "solid", out: "solid" },
};
/** Roles drawn above the row as well. */
const RAISED: Record<string, readonly Role[]> = { "quick-sort": ["swap"] };

function entryOf(def: Pick<TracerDef, "id" | "scene" | "roleLabels">, role: Role): LegendEntry {
  const name = def.roleLabels?.[role] ?? role, line = LINES[def.id]?.[role];
  if (line) return { name, family: role === "out" ? "slate" : familyOf(def, role), line };
  return { name, family: familyOf(def, role), ...(role === "out" ? { faded: true } : {}), ...(RAISED[def.id]?.includes(role) ? { raised: true } : {}) };
}

/** The stretches being merged carry no label there. */
const RUNS: Record<string, readonly LegendEntry[]> = {
  "merge-sort": [{ name: "left_run", family: "blue" }, { name: "right_run", family: "yellow" }],
  "tim-sort": [{ name: "run", family: "blue" }],
};

/** Beside another sort every topic is one row of bars: only the roles themselves show, and
 * what waits in a bucket is faded in its place. */
function barsLegend(def: Pick<TracerDef, "id" | "legend" | "roleLabels">): LegendEntry[] {
  const lanes = EXTRA[def.id] === LANES;
  return [
    ...def.legend.filter((role) => !HIDDEN[def.id]?.includes(role)).map((role): LegendEntry => ({ name: def.roleLabels?.[role] ?? role, family: ROLE_FAMILY[role], ...(role === "out" ? { faded: true } : {}) })),
    ...(lanes ? [{ name: "in_bucket", family: "sand", faded: true } as const] : []),
    ...(def.id === "heap-sort" ? EXTRA[def.id]!.map(([, e]) => e) : []),
    ...(RUNS[def.id] ?? []),
  ];
}

export function legendOf(def: Pick<TracerDef, "id" | "scene" | "legend" | "roleLabels" | "compareGroup">, compare = false): LegendEntry[] {
  if (compare && def.compareGroup === "sort") return barsLegend(def);
  return [...def.legend.flatMap((role): LegendEntry[] => [
    ...(HIDDEN[def.id]?.includes(role) ? [] : [entryOf(def, role)]),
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
  // The dark squares of the board, and queens at rest, which carry a Q.
  "n-queens": ["slate", "violet"],
  // Points at rest carry their number.
  "convex-hull": ["slate"], "segment-intersection": ["slate"],
  // The header rows.
  "join-algorithms": ["slate"], "group-by": ["slate"], "window-functions": ["slate"], "recursive-cte": ["slate"],
};
