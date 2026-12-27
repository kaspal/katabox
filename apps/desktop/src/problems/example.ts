// The picture of a problem's first example (ADR 0052): its input, then its output, with the
// drawings Visualize has (`visualize/model.ts`, `poses.ts`). Pure, and it runs no code: the
// values are the ones the problem's public test holds. What has no drawing (a map, a single
// number, a long text, a program's input, SQL tables) stays text; `partsOf` says which is which.
import { MIN_PX, boxesOf, fit, problemsOf, type Box, type Edge, type Piece, type Pin, type Pose, type Shot, type Tag, type Viewport } from "@katabox/stage/canvas";
import type { DebugSnapshot, JsonValue, SnapObject, SnapValue } from "@/bindings";
import { FRONT, type Scene } from "@/learn/poses/common";
import { DEFAULT_SETTINGS, modelFor, shownOf, type GraphModel, type TreeModel } from "@/workspace/debug/visualize/model";
import { clip, isDrawn, vizScene, type DrawnModel } from "@/workspace/debug/visualize/poses";
import { NO_CHANGES, type Changes } from "@/workspace/debug/visualize/diff";
import type { Signature } from "@/workspace/results/validate";

/** How much of a value is drawn: the picture is small, and the text beside it has it all. */
const MOST = { row: 12, list: 8, rows: 8, cols: 8, tree: 31, nodes: 12, letters: 16 } as const;

/** Built-in problems whose rows of pairs are the lines of a graph, and which way they go. A
 * third number in a row is the line's weight. */
const GRAPHS: Record<string, { param: string; oneWay?: boolean }> = {
  "cheapest-route": { param: "roads" },
  "club-count": { param: "friendships" },
  "club-merges": { param: "merges" },
  "critical-footbridges": { param: "bridges" },
  "delivery-times": { param: "roads" },
  "ferry-timetable": { param: "routes" },
  "fewest-hops": { param: "links" },
  "island-ferries": { param: "links" },
  "mutual-reach": { param: "links", oneWay: true },
  "reachable-count": { param: "doors" },
  "recipe-steps": { param: "before", oneWay: true },
  "ring-road": { param: "roads" },
  "toll-refunds": { param: "roads", oneWay: true },
  "two-teams": { param: "rivalries" },
  "village-cables": { param: "cables" },
};

export type Part = {
  name: string;
  /** The value as JSON, as the statement writes it. */
  text: string;
  /** How it is drawn; null: text only. */
  model: DrawnModel | null;
  /** Only the first of it is drawn. */
  cut: { shown: number; total: number } | null;
  /** What stands out (`versusOf`). */
  changes?: Changes;
};

type J = JsonValue;
const none: SnapValue = { t: "none", v: "null" };

/** A value in the shape Visualize reads, cut to what a small picture can show. */
class Values {
  objects: SnapObject[] = [];
  cut: Part["cut"] = null;
  private add(o: SnapObject): SnapValue {
    this.objects.push(o);
    return { t: "ref", id: this.objects.length - 1 };
  }
  private first<T>(xs: readonly T[], most: number): readonly T[] {
    if (xs.length > most) this.cut ??= { shown: most, total: xs.length };
    return xs.slice(0, most);
  }
  scalar(v: J): SnapValue {
    if (typeof v === "number") return { t: Number.isInteger(v) ? "int" : "float", v: String(v) };
    if (typeof v === "boolean") return { t: "bool", v: String(v) };
    return v === null ? none : { t: "str", v: typeof v === "string" ? v : JSON.stringify(v) };
  }
  letters(v: string): SnapValue {
    const cells = [...v].map((c): SnapValue => ({ t: "str", v: c === " " ? "␣" : c }));
    return this.add({ kind: "list", type: "str", items: cells, len: cells.length });
  }
  row(v: readonly J[], most: number): SnapValue {
    return this.add({ kind: "list", type: "list", items: this.first(v, most).map((x) => this.scalar(x)), len: v.length });
  }
  grid(v: readonly (readonly J[])[]): SnapValue {
    const rows = this.first(v, MOST.rows).map((r) => this.row(r, MOST.cols));
    return this.add({ kind: "list", type: "list", items: rows, len: v.length });
  }
  linked(v: readonly J[]): SnapValue {
    const shown = this.first(v, MOST.list);
    let next: SnapValue = shown.length < v.length ? { t: "opaque", v: "…" } : none;
    for (let k = shown.length - 1; k >= 0; k--) next = this.add({ kind: "list_node", val: this.scalar(shown[k]!), next, input: k });
    return next;
  }
  /** Level order with nulls (ADR 0025). */
  tree(v: readonly J[]): SnapValue {
    if (v.length === 0 || v[0] === null) return none;
    const total = v.filter((x) => x !== null).length, nodes: { at: SnapValue; o: Extract<SnapObject, { kind: "tree_node" }> }[] = [];
    const make = (x: J): SnapValue => {
      if (x === null || x === undefined || nodes.length >= MOST.tree) return none;
      const o: Extract<SnapObject, { kind: "tree_node" }> = { kind: "tree_node", val: this.scalar(x), left: none, right: none, input: nodes.length };
      const at = this.add(o);
      nodes.push({ at, o });
      return at;
    };
    const root = make(v[0]!);
    for (let k = 0, i = 1; k < nodes.length && i < v.length; k++) {
      nodes[k]!.o.left = make(v[i++] ?? null);
      nodes[k]!.o.right = make(v[i++] ?? null);
    }
    if (nodes.length < total) this.cut = { shown: nodes.length, total };
    return root;
  }
  snapshot(name: string, value: SnapValue): DebugSnapshot {
    return { objects: this.objects, roots: [{ name, value }], truncated: false, error: null };
  }
}

const isRow = (v: J): v is J[] => Array.isArray(v);
const plain = (v: J) => v === null || typeof v !== "object";

/** The lines of a graph, one per row; `n` nodes named by number. */
function graphOf(name: string, rows: readonly (readonly J[])[], n: number, oneWay: boolean): GraphModel {
  const edges = rows.map(([a, b, w]) => ({ a: Number(a), b: Number(b), count: 1, both: !oneWay, ...(w === undefined ? {} : { weight: String(w) }) }));
  // The same line twice is drawn once, with a count.
  const once: GraphModel["edges"] = [];
  for (const e of edges) {
    const same = once.find((x) => (x.a === e.a && x.b === e.b) || (!oneWay && x.a === e.b && x.b === e.a));
    if (!same) once.push(e);
    else {
      same.count++;
      if (e.weight !== undefined && e.weight !== same.weight) same.weight = `${same.weight} / ${e.weight}`;
    }
  }
  return { kind: "graph", name, nodes: Array.from({ length: n }, (_, i) => String(i)), edges: once, total: n };
}

function partOf(name: string, type: string, v: J, problem?: { id: string; input: Partial<Record<string, J>> }): Part {
  const text = JSON.stringify(v), bare: Part = { name, text, model: null, cut: null };
  const as = problem && GRAPHS[problem.id];
  if (as && as.param === name && isRow(v)) {
    const n = Number(problem.input.n), rows = v.filter(isRow);
    if (n > 0 && n <= MOST.nodes && rows.length > 0 && rows.every((r) => r.length >= 2 && r.slice(0, 2).every((x) => typeof x === "number" && x >= 0 && x < n))) return { ...bare, model: graphOf(name, rows, n, as.oneWay === true) };
  }
  const values = new Values();
  let value: SnapValue;
  if (type === "ListNode" && isRow(v)) value = values.linked(v);
  else if (type === "TreeNode" && isRow(v)) value = values.tree(v);
  else if (type === "ListNode[]" && isRow(v) && v.every(isRow)) value = values.grid(v);
  else if (typeof v === "string") {
    if (v.length < 2 || [...v].length > MOST.letters || /[\n\t]/.test(v)) return bare;
    value = values.letters(v);
  } else if (isRow(v) && v.length > 0 && v.every(plain)) value = values.row(v, MOST.row);
  else if (isRow(v) && v.length > 0 && v.every((r) => isRow(r) && r.every(plain)) && v.some((r) => (r as J[]).length > 0)) value = values.grid(v as J[][]);
  else return bare;
  if (value.t !== "ref") return bare; // An empty list or tree.
  const m = modelFor(name, value, values.snapshot(name, value), [], DEFAULT_SETTINGS);
  if (!isDrawn(m)) return bare;
  const less = shownOf(m);
  return { ...bare, model: m, cut: values.cut ?? (less && less.total !== null ? { shown: less.shown, total: less.total } : null) };
}

/** The example's inputs and its output. A method call list ("ops", "args") reads better as
 * `callsOf` than as two rows. */
export function partsOf(problem: string, sig: Signature, test: { input: Partial<Record<string, J>>; output: J }): { inputs: Part[]; output: Part } {
  return {
    inputs: sig.params.map((p) => partOf(p.name, p.type, test.input[p.name] ?? null, { id: problem, input: test.input })),
    output: partOf("", sig.returns, test.output),
  };
}

/** Problems about a class: what is called, with what, and what it answers. */
export function callsOf(sig: Signature, test: { input: Partial<Record<string, J>>; output: J }): { call: string; result: string | null }[] | null {
  const { ops, args } = test.input, out = test.output;
  if (sig.params.length < 2 || !isRow(ops ?? null) || !isRow(args ?? null) || !isRow(out)) return null;
  const names = ops as J[], given = args as J[];
  if (names.length !== given.length || !given.every(isRow) || !names.every((x) => typeof x === "string")) return null;
  // Some answer every call; others only those that ask for something, and then the answers
  // stand on their own.
  const every = out.length === names.length;
  return names.map((op, k) => ({ call: `${String(op)}(${(given[k] as J[]).map((x) => JSON.stringify(x)).join(", ")})`, result: every ? JSON.stringify(out[k]) : null }));
}

// ---- One picture of all of them ---------------------------------------------------------------

/** From a corner, as everywhere else in KataBox, or straight in front, with the names over the
 * values or left of them (which leaves more height). */
type How = "turned" | "over" | "beside";
/** Room between two values, in world units, and for a name over each. */
const GAP: Record<How, number> = { turned: 1.5, over: 1.8, beside: 1.1 }, NAME_PX = 13, NAME_CHAR = 7.6;
const OUT = "out";

type Placed = { id: string; box: Box; pose: Pose; room: Shot["room"] };

function compose(parts: readonly Part[], output: Part, outName: string, how: How): Scene {
  const turned = how === "turned";
  const shown = [...parts.map((p, k) => ({ p, id: `p${k}`, name: p.name })), { p: output, id: OUT, name: outName }].filter((x) => x.p.model);
  const placed: Placed[] = [], names: Tag[] = [];
  const gap = GAP[how];
  let y = 0, x1 = 0;
  const scenes = shown.map(({ p }) => {
    const s = vizScene(p.model!, { end: "" }, p.changes);
    return turned ? s : (s.wide?.() ?? s);
  });
  const width = Math.max(...scenes.map((s) => s.shot.box[1] - s.shot.box[0]));
  shown.forEach(({ p, id, name }, k) => {
    const s = scenes[k]!, b = s.shot.box, w = b[1] - b[0];
    // Rows start together; a tree or a graph stands in the middle.
    const dx = (p.model!.kind === "tree" || p.model!.kind === "graph" ? (width - w) / 2 : 0) - b[0], dy = y - b[2];
    const move = <T extends { x: number; y: number }>(o: T): T => ({ ...o, x: o.x + dx, y: o.y + dy });
    const pose = s.pose(0), key = (n: string) => `${id}:${n}`;
    placed.push({
      id,
      box: [b[0] + dx, b[1] + dx, b[2] + dy, b[3] + dy, b[4], b[5]],
      room: s.shot.room,
      pose: {
        pieces: Object.fromEntries(Object.entries(pose.pieces).map(([n, q]) => [key(n), { ...move(q), ...(id === OUT && q.f === "sand" ? { f: "green" as const } : {}) } satisfies Piece])),
        edges: pose.edges?.map((e): Edge => ({ ...e, id: key(e.id), a: key(e.a), b: key(e.b) })),
        tags: pose.tags?.map((q): Tag => ({ ...move(q), id: key(q.id) })),
        pins: pose.pins?.map((q): Pin => ({ ...move(q), id: key(q.id) })),
      },
    });
    names.push({ id: key("name"), t: name, ...(how === "beside" ? { x: b[0] + dx, y: y + (b[3] - b[2]) / 2, z: b[5] / 2, side: "left", gap: 10 } : { x: 0.1, y, z: b[5], side: "over", /** Above the numbers of a grid's columns. */ gap: p.model!.kind === "grid" ? 21 : 3 }), size: NAME_PX, bold: true, tone: id === OUT ? "i" : "ink" });
    y += b[3] - b[2] + gap + (shown[k + 1]?.p.model?.kind === "grid" ? 0.5 : 0);
    x1 = Math.max(x1, b[1] + dx);
  });
  const z0 = Math.min(...placed.map((p) => p.box[4])), z1 = Math.max(...placed.map((p) => p.box[5]));
  const side = (k: 0 | 1 | 2 | 3) => Math.max(...placed.map((p) => p.room[k]));
  const last = placed.at(-1)!;
  const join = (from: readonly Placed[], tags: readonly Tag[]): Pose => ({
    pieces: Object.assign({}, ...from.map((p) => p.pose.pieces)) as Record<string, Piece>,
    edges: from.flatMap((p) => p.pose.edges ?? []),
    tags: [...from.flatMap((p) => p.pose.tags ?? []), ...tags],
    pins: from.flatMap((p) => p.pose.pins ?? []),
  });
  const before = placed.filter((p) => p.id !== OUT), after = join(placed, names);
  // Until the output comes, its place is empty.
  const first: Pose = output.model && before.length ? { ...join(before, names), pieces: { ...join(before, []).pieces, ...Object.fromEntries(Object.entries(last.pose.pieces).filter(([, q]) => q.f === "slab")) } } : after;
  const shot: Shot = {
    box: [0, x1, 0, y - gap, z0, z1],
    room: [Math.max(shown[0]!.p.model!.kind === "grid" ? 44 : 26, side(0)), side(1), side(2), Math.max(side(3), how === "beside" ? Math.max(...shown.map((x) => x.name.length)) * NAME_CHAR + 16 : 0)],
    flat: "top",
    floor: z0,
    kmax: 62,
    ...(turned ? { yaw: 45, text: { fs: 0.46, at: "front" } } : { yaw: 0, pitch: FRONT, text: { fs: 0.46, at: "top" } }),
  };
  return { shot, pose: (k) => (k === 0 ? first : after) };
}

const VIEWS = ["iso", "2d"] as const;
export type ExamplePicture = { scene: Scene; /** The input, then the output when it is drawn too. */ steps: 1 | 2 };

function best(inputs: readonly Part[], output: Part, outName: string, view: Viewport): Scene | null {
  const kinds = [...inputs, output].map((p) => p.model?.kind);
  // A grid has the numbers of its rows at the left; a tree is drawn from the front only.
  const ways: How[] = [...(kinds.includes("tree") ? [] : ["turned" as const]), ...(kinds.includes("grid") || kinds.includes("graph") ? [] : ["beside" as const]), "over"];
  let found: { scene: Scene; k: number } | null = null;
  for (const how of ways) {
    const scene = compose(inputs, output, outName, how), at = VIEWS.map((_, v) => fit(scene.shot, boxesOf(scene.shot), undefined, view, v));
    // Everything in view, every value readable, nothing covered.
    if (at.some((c) => c.fit * 0.46 * (scene.shot.text!.at === "front" ? Math.max(c.cp, 0.8) : 1) < MIN_PX)) continue;
    if (VIEWS.some((v) => problemsOf(scene.pose(1), scene.shot, view, v, []).length > 0)) continue;
    const k = Math.min(...at.map((c) => c.fit));
    if (!found || k > found.k * 1.25) found = { scene, k };
  }
  return found?.scene ?? null;
}

/** The picture for a pane of this size. Where there is no room for the output it shows the
 * input alone; null when nothing can be drawn that a reader could read: then the text says it. */
export function pictureOf(inputs: readonly Part[], output: Part, outName: string, view: Viewport): ExamplePicture | null {
  if (!inputs.some((p) => p.model)) return null;
  const both = output.model && best(inputs, output, outName, view);
  if (both) return { scene: both, steps: 2 };
  const alone = best(inputs, { ...output, model: null }, outName, view);
  return alone && { scene: alone, steps: 1 };
}

// ---- A test's expected value and yours ---------------------------------------------------------

/** What to mark: nothing (the test passed, perhaps in another order), the places that differ,
 * or those with a word at the first one (only where every place has one right value). */
export type VersusMark = "none" | "places" | "word";
/** Words at the first place that differs. */
export type VersusWords = { expected: string; yours: string; shouldBe: (value: string) => string; extra: string; missing: string };

/** A tree's values by their way down from the root. */
function ways(m: TreeModel): Map<string, { key: string; text: string }> {
  const found = new Map<string, { key: string; text: string }>();
  const walk = (i: number | null, way: string) => {
    if (i === null || !m.nodes[i]) return;
    const n = m.nodes[i];
    found.set(way, n);
    walk(n.left, `${way}l`);
    walk(n.right, `${way}r`);
  };
  walk(m.nodes.length ? 0 : null, "");
  return found;
}

/** The two values one under the other, the places that differ lifted, in orange and with a
 * word at the first one. Null when they cannot be drawn alike, or when the difference lies
 * outside the part that is drawn: the text says it then. */
export function versusOf(returns: string, expected: J, actual: J, words: VersusWords, view: Viewport, mark: VersusMark = "word"): Scene | null {
  const want = partOf(words.expected, returns, expected), got = partOf("", returns, actual), a = want.model, b = got.model;
  if (!a || !b || a.kind !== b.kind) return null;
  const mine: Changes = { ...NO_CHANGES, cells: new Set(), nodes: new Set() }, theirs: Changes = { ...NO_CHANGES, cells: new Set(), nodes: new Set() };
  const draw = (m: { a: DrawnModel; b: DrawnModel }) => best([{ ...want, model: m.a, changes: theirs }], { ...got, model: m.b, changes: mine }, words.yours, view);
  if (mark === "none") return draw({ a, b });
  let withWord: { a: DrawnModel; b: DrawnModel } | null = null;
  const row = (x: readonly { text: string }[], y: readonly { text: string }[], at: (k: number) => string, put: "cells" | "nodes", from = at) => {
    let first = -1;
    for (let k = 0; k < Math.max(x.length, y.length); k++) {
      if (x[k]?.text === y[k]?.text) continue;
      if (first < 0) first = k;
      if (k < y.length) mine[put].add(at(k));
      else theirs[put].add(from(k));
    }
    return first;
  };
  if (a.kind === "array" && b.kind === "array") {
    const k = row(a.cells, b.cells, String, "cells");
    if (k >= 0) {
      const x = a.cells[k], y = b.cells[k];
      withWord = y ? { a, b: { ...b, pointers: [{ name: x ? words.shouldBe(clip(x.text)) : words.extra, index: k }] } } : { a: { ...a, pointers: [{ name: words.missing, index: k }] }, b };
    }
  } else if (a.kind === "linked" && b.kind === "linked") {
    const k = row(a.nodes, b.nodes, (i) => b.nodes[i]!.key, "nodes", (i) => a.nodes[i]!.key);
    const say = <T extends { labels: string[] }>(nodes: T[], text: string) => nodes.map((n, i) => (i === k ? { ...n, labels: [text] } : n));
    if (k >= 0) {
      const x = a.nodes[k], y = b.nodes[k];
      withWord = y ? { a, b: { ...b, nodes: say(b.nodes, x ? words.shouldBe(clip(x.text)) : words.extra) } } : { a: { ...a, nodes: say(a.nodes, words.missing) }, b };
    }
  } else if (a.kind === "grid" && b.kind === "grid") {
    for (let r = 0; r < Math.max(a.rows.length, b.rows.length); r++) row(a.rows[r] ?? [], b.rows[r] ?? [], (k) => `${r},${k}`, "cells");
  } else if (a.kind === "tree" && b.kind === "tree") {
    const x = ways(a), y = ways(b);
    for (const [way, n] of y) if (x.get(way)?.text !== n.text) mine.nodes.add(n.key);
    for (const [way, n] of x) if (!y.has(way)) theirs.nodes.add(n.key);
  } else return null;
  const differ = JSON.stringify(expected) !== JSON.stringify(actual), marked = mine.cells.size + mine.nodes.size + theirs.cells.size + theirs.nodes.size > 0;
  if (differ && !marked) return null;
  return (mark === "word" && withWord ? draw(withWord) : null) ?? draw({ a, b });
}
