// Invented data for the drawings' checks: the user's own is unknown, so these are the odd
// shapes and the limits a session can bring (test code only).
import type { DebugSnapshot, SnapObject, SnapValue, VarInfo } from "@/bindings";
import { diffModels, nodeIndex, type Changes } from "@/workspace/debug/visualize/diff";
import { DEFAULT_SETTINGS, modelFor, type Model, type ViewAs } from "@/workspace/debug/visualize/model";
import { isDrawn, type DrawnModel } from "@/workspace/debug/visualize/poses";

type V = number | string | null | readonly V[];
export type TreeSpec = { v: V; l?: TreeSpec; r?: TreeSpec; name?: string; input?: number };
/** Builds a snapshot the way the debug harness does: objects by number, values as text. */
export class Snap {
  objects: SnapObject[] = [];
  roots: { name: string; value: SnapValue }[] = [];
  value(v: V): SnapValue {
    if (v === null) return { t: "none", v: "None" };
    if (typeof v === "number") return { t: Number.isInteger(v) ? "int" : "float", v: String(v) } as SnapValue;
    if (typeof v === "string") return { t: "str", v: `'${v}'` } as SnapValue;
    const at = this.add({ kind: "list", type: "list", items: [], len: v.length });
    (this.objects[at.id] as Extract<SnapObject, { kind: "list" }>).items = v.map((x) => this.value(x));
    return at;
  }
  add(o: SnapObject) {
    this.objects.push(o);
    return { t: "ref" as const, id: this.objects.length - 1 };
  }
  list(values: readonly V[], o: { cycle?: number; names?: Record<string, number>; order?: readonly number[] } = {}): SnapValue {
    const first = this.objects.length, none = this.value(null);
    values.forEach((v, k) => this.add({ kind: "list_node", val: this.value(v), next: none, input: o.order ? o.order[k]! : k }));
    values.forEach((_, k) => {
      const to = k + 1 < values.length ? k + 1 : o.cycle;
      if (to !== undefined) (this.objects[first + k] as Extract<SnapObject, { kind: "list_node" }>).next = { t: "ref", id: first + to };
    });
    for (const [name, k] of Object.entries(o.names ?? {})) this.roots.push({ name, value: { t: "ref", id: first + k } });
    return values.length ? { t: "ref", id: first } : none;
  }
  tree(s: TreeSpec | undefined): SnapValue {
    if (!s) return this.value(null);
    const at = this.add({ kind: "tree_node", val: this.value(s.v), left: this.value(null), right: this.value(null), input: s.input ?? null });
    const o = this.objects[at.id] as Extract<SnapObject, { kind: "tree_node" }>;
    o.left = this.tree(s.l);
    o.right = this.tree(s.r);
    if (s.name) for (const name of s.name.split(",")) this.roots.push({ name, value: at });
    return at;
  }
  done(name: string, value: SnapValue): DebugSnapshot {
    return { objects: this.objects, roots: [{ name, value }, ...this.roots], truncated: false, error: null };
  }
}

export type Sample = { model: DrawnModel; changes: Changes };
const ints = (o: Record<string, number>): VarInfo[] => Object.entries(o).map(([name, v]) => ({ name, value: String(v), type: "int", children: 0 }) as VarInfo);
const drawn = (m: Model): DrawnModel => {
  if (!isDrawn(m)) throw new Error(`${m.kind} is not drawn`);
  return m;
};
type Made = { snap: DebugSnapshot; locals?: Record<string, number>; as?: ViewAs };
export function modelOf({ snap, locals = {}, as = "auto" }: Made): DrawnModel {
  const pointers = Object.fromEntries(Object.keys(locals).map((n) => [n, true]));
  return drawn(modelFor("x", snap.roots![0]!.value, snap, ints(locals), { ...DEFAULT_SETTINGS, as: { x: as }, pointers }));
}
/** A step from one value to another, as the tab shows it. */
export function stepOf(from: Made, to: Made): Sample {
  const before = modelOf(from), model = modelOf(to);
  return { model, changes: diffModels(before, model, nodeIndex([before])) };
}
const of = (v: V, locals?: Record<string, number>, as?: ViewAs): Made => {
  const s = new Snap();
  return { snap: s.done("x", s.value(v)), ...(locals ? { locals } : {}), ...(as ? { as } : {}) };
};
const listOf = (...a: Parameters<Snap["list"]>): Made => {
  const s = new Snap();
  return { snap: s.done("x", s.list(...a)) };
};
const treeOf = (t: TreeSpec | undefined): Made => {
  const s = new Snap();
  if (!t) return { snap: s.done("x", s.value(null)) };
  return { snap: s.done("x", s.tree(t)) };
};
const setOf = (v: readonly (number | string)[]): Made => {
  const s = new Snap();
  return { snap: s.done("x", s.add({ kind: "set", type: "set", items: v.map((x) => s.value(x)), len: v.length } as SnapObject)) };
};
const upTo = (n: number, f: (k: number) => V = (k) => k) => Array.from({ length: n }, (_, k) => f(k));
/** Settled noise: the same numbers on every run. */
const some = (k: number) => ((k * 7919 + 13) % 97) - 40;
function full(depth: number, text: (k: number) => V = (k) => k, at = 1): TreeSpec {
  return { v: text(at), input: at, ...(depth > 0 ? { l: full(depth - 1, text, at * 2), r: full(depth - 1, text, at * 2 + 1) } : {}) };
}
function side(n: number, way: "l" | "r", at = 0): TreeSpec {
  return { v: at, input: at, ...(at + 1 < n ? { [way]: side(n, way, at + 1) } : {}), ...(at === n - 2 ? { name: "node" } : {}) };
}
const LONG = "a rather long string, cut on the drawing", ACCENTS = "Ñandú über São João";
const BIG = [-2147483648, 2147483647, -1000000007, 0, 998244353];
const ring = (n: number, more: (k: number) => number[] = () => []) => upTo(n, (k) => [(k + 1) % n, (k + n - 1) % n, ...more(k)]);
const zero = (rows: number, cols: number) => upTo(rows, (r) => upTo(cols, (c) => (r === 1 && c < 3 ? r + c : 0)));

const step = (a: Made, b: Made) => () => stepOf(a, b);
export const SAMPLES: Record<string, () => Sample> = {
  "array empty": step(of([]), of([])),
  "array first item": step(of([]), of([5], { i: 0 })),
  "array of five, a pointer moves": step(of([4, 11, 7, 15, 2], { i: 2 }), of([4, 11, 7, 15, 2], { i: 3 })),
  "array, a swap": step(of([4, 11, 7, 15, 2], { left: 1, right: 4 }), of([4, 2, 7, 15, 11], { left: 1, right: 4 })),
  "array, five pointers on one cell": step(of([3, 1, 2, 9, 8], { i: 0 }), of([3, 1, 2, 9, 8], { i: 2, j: 2, left: 2, right: 2, mid: 2 })),
  "array, five pointers past the end": step(of([3, 1, 2], { i: 0 }), of([3, 1, 2], { i: 3, j: 3, left: 3, right: 3, mid: 3 })),
  "array, pointers on neighbours with long names": step(of([3, 1, 2, 4]), of([3, 1, 2, 4], { left_boundary: 0, right_boundary: 1, current_index: 2 })),
  "array of 30": step(of(upTo(30, some)), of(upTo(30, (k) => (k === 17 ? 99 : some(k))), { i: 17, j: 18 })),
  "array of 500": step(of(upTo(500, some), { i: 249 }), of(upTo(500, (k) => (k === 250 ? 0 : some(k))), { i: 250 })),
  "array of 500, everything new": step(of(upTo(500, some)), of(upTo(500, (k) => some(k + 1)))),
  "array of big numbers": step(of(BIG), of([...BIG].reverse(), { i: 1 })),
  "array of strings": step(of([LONG, "a", ""]), of([LONG, ACCENTS, "", "日本語テキスト"], { i: 1 })),
  "array of lists of lists": step(of([1, [2, [3, 4]], []]), of([[1], [2, [3, 4]], [[]], null])),
  "set empty": step(setOf([]), setOf([])),
  "set of three": step(setOf([1, 2]), setOf([1, 2, 3])),
  "set of 60 strings": step(setOf([]), setOf(upTo(60, (k) => `word ${k}`) as string[])),
  "set of 500": step(setOf(upTo(499) as number[]), setOf(upTo(500) as number[])),
  "grid 1 by 1": step(of([[1]]), of([[2]], { r: 0, c: 0 })),
  "grid 3 by 4": step(of(zero(3, 4), { r: 1, c: 1 }), of(upTo(3, (r) => upTo(4, (c) => (r === 1 && c === 2 ? 9 : 0))), { r: 1, c: 2 })),
  "grid, four pairs on one cell": step(of(zero(5, 5)), of(zero(5, 5), { r: 2, c: 2, i: 2, j: 2, row: 2, col: 2, x: 2, y: 2 })),
  "grid with uneven rows": step(of([[1], [], [1, 2]]), of([[1], [], [1, 2, 3, 4, 5, 6], [], [7, 8]])),
  "grid of long strings": step(of([[LONG, "b"], ["c", ACCENTS]]), of([[LONG, "x"], ["c", ACCENTS]])),
  "grid 4 by 60": step(of(zero(4, 60), { i: 1, j: 30 }), of(zero(4, 60), { i: 1, j: 31 })),
  "grid 60 by 6": step(of(zero(60, 6), { i: 30, j: 3 }), of(zero(60, 6), { i: 31, j: 3 })),
  "grid 30 by 30": step(of(zero(30, 30)), of(upTo(30, (r) => upTo(30, () => (r === 15 ? 1 : 0))), { i: 15, j: 15 })),
  "grid 100 by 100": step(of(zero(100, 100)), of(upTo(100, (r) => upTo(100, (c) => (r === 50 ? c : 0))), { i: 50, j: 50 })),
  "grid of big negatives": step(of([BIG, BIG]), of([BIG, [...BIG].reverse()])),
  "list of one": step(listOf([6]), listOf([7], { names: { curr: 0 } })),
  "list of five": step(listOf([1, 2, 3, 4, 5], { names: { slow: 1, fast: 2 } }), listOf([1, 2, 3, 4, 5], { names: { slow: 2, fast: 4 } })),
  "list, a node moved to the front": step(listOf([1, 2, 3, 4], { order: [0, 1, 2, 3] }), listOf([3, 1, 2, 4], { order: [2, 0, 1, 3], names: { prev: 0 } })),
  "list, five names on one node": step(listOf([1, 2, 3]), listOf([1, 2, 3], { names: { prev: 1, curr: 1, slow: 1, fast: 1, node: 1 } })),
  "list with a cycle": step(listOf([3, 2, 0, -4]), listOf([3, 2, 0, -4], { cycle: 1, names: { slow: 1, fast: 3 } })),
  "list, a cycle to itself": step(listOf([1, 2]), listOf([1, 2], { cycle: 1 })),
  "list of 60 with a cycle": step(listOf(upTo(60)), listOf(upTo(60), { cycle: 0, names: { slow: 30 } })),
  "list of 90": step(listOf(upTo(90)), listOf(upTo(90), { names: { curr: 45 } })),
  "list of long strings": step(listOf([LONG]), listOf([LONG, ACCENTS, "c"], { names: { tail: 2 } })),
  "tree of one": step(treeOf({ v: 1, input: 0 }), treeOf({ v: 2, input: 0, name: "node" })),
  "tree of seven": step(treeOf(full(2)), treeOf({ ...full(2), l: { v: 9, input: 2, name: "node,parent", l: { v: 4, input: 4 }, r: { v: 5, input: 5, name: "left" } } })),
  "tree of 127": step(treeOf(full(5)), treeOf(full(6))),
  "tree of 127, one change": step(treeOf(full(6)), treeOf(full(6, (k) => (k === 77 ? 0 : k)))),
  "tree, all to the left": step(treeOf(side(127, "l")), treeOf(side(127, "l"))),
  "tree, all to the right": step(treeOf(side(20, "r")), treeOf(side(21, "r"))),
  "tree of long strings": step(treeOf(full(3)), treeOf(full(3, (k) => (k % 3 ? ACCENTS : LONG)))),
  "tree, lone children on their sides": step(treeOf({ v: 5, input: 0 }), treeOf({ v: 5, input: 0, l: { v: 3, input: 1, r: { v: 4, input: 2, l: { v: 35, input: 5 } } }, r: { v: 8, input: 3, l: { v: 6, input: 4, r: { v: 7, input: 6 } } } })),
  "heap of ten": step(of([1, 3, 2, 7, 4], undefined, "heap"), of([1, 3, 2, 7, 4, 9, 8, 10, 11, 5], undefined, "heap")),
  "heap of 200": step(of(upTo(200), undefined, "heap"), of(upTo(200, (k) => k as number + 1), undefined, "heap")),
  "graph empty edges": step(of([[], [], []], undefined, "graph"), of([[], [], []], undefined, "graph")),
  "graph, a ring of six": step(of(ring(6), undefined, "graph"), of(ring(6, (k) => (k === 0 ? [3] : k === 3 ? [0] : [])), undefined, "graph")),
  "graph in several parts": step(of([[1], [0], [3], [2], [], [6], [5, 7], [6], []], undefined, "graph"), of([[1], [0], [3], [2, 4], [3], [6], [5, 7], [6], []], undefined, "graph")),
  "graph, weights both ways": step(of([[[1, 4]], [[0, 4]], []], undefined, "graph"), of([[[1, 4], [2, 10]], [[0, 7], [2, -120]], [[2, 5]]], undefined, "graph")),
  "graph, arrows, repeats and loops": step(of([[1], [2], []], undefined, "graph"), of([[1, 1, 0], [2, 0], [2, 2, 0]], undefined, "graph")),
  "graph of 50, a ring": step(of(ring(50), undefined, "graph"), of(ring(50), undefined, "graph")),
  "graph of 50 with crossings": step(of(ring(50), undefined, "graph"), of(ring(50, (k) => (k % 5 ? [] : [(k + 17) % 50])), undefined, "graph")),
  "graph of 70, cut to 50": step(of(ring(70), undefined, "graph"), of(ring(70, (k) => (k === 3 ? [9] : [])), undefined, "graph")),
  "graph from a matrix": step(of([[0, 1, 0], [1, 0, 0], [0, 0, 0]], undefined, "graph"), of([[0, 1, 1], [1, 0, 1], [1, 1, 0]], undefined, "graph")),
};
