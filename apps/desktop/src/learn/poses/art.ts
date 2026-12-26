// One small picture per subject, for the cards of the Learn index, and the loop that says in a
// few seconds what the subject is about (from KataBox Mobile fcdd57d).
import type { Box, Edge, Family, Piece, Pose, Shot } from "@katabox/stage/canvas";
import type { Scene } from "./common";

export function artOf(subject: string): { pose: Pose; shot: Shot } {
  const pieces: Record<string, Piece> = {};
  let n = 0;
  let box: Box = [-2.6, 2.6, -2.6, 2.6, 0, 1.2];
  let edges: Edge[] = [];
  const b = (x: number, y: number, z: number, w: number, d: number, h: number, f: Family, o: Partial<Piece> = {}) => {
    pieces[`a${n++}`] = { x, y, z, w, d, h, f, r: Math.min(w, d) * 0.16, fl: z, ...o };
    return `a${n - 1}`;
  };
  const disc = (x: number, y: number, f: Family) => b(x, y, 0, 0.95, 0.95, 0.5, f, { r: 0.475 });
  const link = (q: string[], pairs: [number, number][]): Edge[] => pairs.map(([x, y], k) => ({ id: `e${k}`, a: q[x]!, b: q[y]! }));
  const square = (size: number, f: (r: number, c: number) => void) => { for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) f(r, c); };
  switch (subject) {
    case "foundations":
      ([0.4, 0.8, 1.5, 2.6] as const).forEach((h, k) => b(-1.8 + k * 1.2, 0, 0, 0.95, 0.95, h, (["green", "blue", "yellow", "orange"] as const)[k]!));
      box = [-2.4, 2.4, -0.9, 0.9, 0, 2.4];
      break;
    case "sorting":
      [0.5, 0.95, 1.4, 1.85, 2.3].forEach((h, k) => b(-2.2 + k * 1.1, 0, 0, 0.88, 0.88, h, k < 3 ? "green" : "blue"));
      box = [-2.8, 2.8, -0.9, 0.9, 0, 2];
      break;
    case "searching":
      for (let k = 0; k < 6; k++) b(-2.75 + k * 1.1, 0, k === 3 ? 0.7 : 0, 0.88, 0.88, 0.66, k === 3 ? "orange" : k < 3 ? "sand" : "blue", { fl: 0 });
      box = [-3.2, 3.2, -0.7, 0.7, 0, 1.4];
      break;
    case "linear":
      edges = link([0, 1, 2, 3].map((k) => b(-2.7 + k * 1.8, 0, 0, 1, 1, 0.6, (["violet", "blue", "blue", "sand"] as const)[k]!)), [[0, 1], [1, 2], [2, 3]]);
      box = [-3.2, 3.2, -0.7, 0.7, 0, 0.8];
      break;
    case "hashing":
      [2, 3, 1].forEach((m, r) => { for (let k = 0; k < m; k++) b(-1.3 + k * 1.1, -1.2 + r * 1.2, 0, 0.92, 0.92, 0.5, k ? "violet" : "yellow"); });
      box = [-1.9, 1.5, -1.8, 1.8, 0, 0.6];
      break;
    case "trees":
      edges = link([disc(-1.6, -1.6, "violet"), disc(0.3, -1.9, "green"), disc(-1.9, 0.3, "green"), disc(2, -1.6, "blue"), disc(0.1, 0.1, "blue"), disc(-1.6, 2, "blue")], [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5]]);
      box = [-2.3, 2.2, -2.3, 2.2, 0, 0.6];
      break;
    case "graphs":
      edges = link([disc(-2, -0.5, "orange"), disc(-0.2, -1.9, "blue"), disc(1.9, -1.2, "sand"), disc(1.3, 1.1, "green"), disc(-0.9, 1.3, "blue")], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [1, 3]]);
      box = [-2.4, 2.4, -2.3, 1.8, 0, 0.6];
      break;
    case "grid-pathfinding": {
      const on = ["0,0", "1,0", "1,1", "1,2", "2,2", "3,2", "3,3"], walls = ["2,0", "2,1", "0,2"];
      square(4, (r, c) => {
        const k = `${c},${r}`, wall = walls.includes(k), path = on.includes(k);
        b(-1.5 + c, -1.5 + r, 0, 0.93, 0.93, wall ? 0.7 : path ? 0.3 : 0.12, wall ? "slate" : path ? "green" : "sand", { ns: !wall });
      });
      box = [-2, 2, -2, 2, 0, 0.5];
      break;
    }
    case "dynamic-programming":
      square(4, (r, c) => b(-1.5 + c, -1.5 + r, 0, 0.93, 0.93, 0.15 + 0.17 * (r + c), r + c < 4 ? "yellow" : r + c === 6 ? "orange" : "sand", { ns: true }));
      box = [-2, 2, -2, 2, 0, 0.8];
      break;
    case "greedy":
      b(-1.2, -1.1, 0, 2, 0.8, 0.5, "green");
      b(0.4, 0, 0, 1.6, 0.8, 0.5, "sand");
      b(1.3, 1.1, 0, 2.2, 0.8, 0.5, "green");
      box = [-2.3, 2.4, -1.5, 1.5, 0, 0.5];
      break;
    case "backtracking":
      square(4, (r, c) => b(-1.5 + c, -1.5 + r, 0, 0.97, 0.97, 0.14, (r + c) % 2 ? "sand" : "slab", { ns: true, r: 0.06 }));
      for (const [r, c] of [[0, 1], [1, 3], [2, 0], [3, 2]] as const) b(-1.5 + c, -1.5 + r, 0.14, 0.58, 0.58, 0.75, "violet", { r: 0.29 });
      box = [-2, 2, -2, 2, 0, 0.8];
      break;
    case "strings":
      [..."abab"].forEach((t, k) => b(-1.95 + k * 1.05, -0.6, 0, 0.95, 0.95, 0.55, k < 2 ? "blue" : "sand", { t, fs: 0.5 }));
      [..."ab"].forEach((t, k) => b(0.15 + k * 1.05, 0.7, 0, 0.95, 0.95, 0.55, "orange", { t, fs: 0.5 }));
      box = [-2.5, 1.8, -1.1, 1.2, 0, 0.5];
      break;
    case "math-geometry":
      [3, 2, 1].forEach((m, k) => square(m, (r, c) => b(-1 + c + k * 0.5, -1 + r + k * 0.5, k * 0.7, 0.95, 0.95, 0.7, (["blue", "violet", "yellow"] as const)[k]!, { ns: k > 0 })));
      box = [-1.5, 1.5, -1.5, 1.5, 0, 2];
      break;
    case "databases":
    default:
      for (let k = 0; k < 3; k++) b(-1.4, 0, k * 0.55, 1.7, 1.7, 0.5, "violet", { r: 0.85, ns: k > 0 });
      for (let r = 0; r < 3; r++) b(1.5, -1 + r, 0, 1.9, 0.85, 0.3, r === 1 ? "green" : "sand");
      box = [-2.3, 2.5, -1.5, 1.5, 0, 1.4];
  }
  return { pose: { pieces, edges }, shot: { box, flat: "top", yaw: 45, room: [0, 0, 0, 0], text: null, kmax: 40 } };
}

type Look = Record<string, Partial<Piece>>;
type Beat = { pose: Pose; ms: number };

/** The beats of a subject's loop. Each is the whole picture; the last glides into the first. */
function beats(subject: string): { list: Beat[]; box: Box; still: number } {
  const art = artOf(subject), base = art.pose.pieces, list: Beat[] = [];
  let box = art.shot.box, still = -1;
  const add = (pieces: Record<string, Piece>, ms: number, edges: Edge[] = art.pose.edges ?? []) => void list.push({ pose: { pieces, edges }, ms });
  /** The still picture with some pieces changed. */
  const change = (look: Look, ms: number, edges?: Edge[]) => add(Object.fromEntries(Object.entries(base).map(([id, p]) => [id, { ...p, ...look[id] }])), ms, edges);
  const all = (n: number, f: (k: number) => Partial<Piece>): Look => Object.fromEntries(Array.from({ length: n }, (_, k) => [`a${k}`, f(k)]));
  const bar = (x: number, h: number, f: Family, o: Partial<Piece> = {}): Piece => ({ x, y: 0, z: 0, w: 0.88, d: 0.88, h, f, r: 0.14, fl: 0, ...o });
  switch (subject) {
    case "foundations":
      // The same input four times larger: one stays, one hardly grows, one doubles, one runs off.
      for (const hs of [[0.4, 0.4, 0.4, 0.4], [0.4, 0.55, 0.75, 0.9], [0.4, 0.68, 1.1, 1.7], [0.4, 0.8, 1.5, 2.6]]) change(all(4, (k) => ({ h: hs[k]! })), list.length === 3 ? 1500 : 720);
      box = [-2.4, 2.4, -0.9, 0.9, 0, 2.6];
      break;
    case "sorting": {
      const at = [3, 0, 4, 1, 2], h = (v: number) => 0.5 + v * 0.45;
      const draw = (hot: number[], ms: number, done = false) => add(Object.fromEntries(at.map((v, k) => [`b${v}`, bar(-2.2 + k * 1.1, h(v), done ? "green" : hot.includes(v) ? "orange" : "blue")])), ms);
      draw([], 500);
      for (const [i, j] of [[0, 1], [2, 4], [1, 3], [2, 3]] as const) {
        const a = at[i]!, b = at[j]!;
        if (a < b) continue;
        [at[i], at[j]] = [b, a];
        draw([a, b], 640);
      }
      at.sort((a, b) => a - b);
      draw([], 1500, true);
      break;
    }
    case "searching": {
      const N = 7, row = (lo: number, hi: number, mid: number, f: Family, ms: number) => add(Object.fromEntries(Array.from({ length: N }, (_, k) => [`b${k}`, bar(-3.3 + k * 1.1, 0.66, k === mid ? f : k < lo || k > hi ? "sand" : "blue", { z: k === mid ? 0.7 : 0, dim: k < lo || k > hi ? 0.8 : 0 })])), ms);
      row(0, 6, -1, "blue", 500);
      row(0, 6, 3, "orange", 800);
      row(4, 6, 5, "orange", 800);
      row(4, 4, 4, "green", 1500);
      box = [-3.75, 3.75, -0.6, 0.6, 0, 1.4];
      break;
    }
    case "linear": {
      const node = (x: number, y: number, f: Family, z = 0): Piece => ({ x, y, z, w: 1, d: 1, h: 0.6, r: 0.16, f, fl: 0 }), e = (...p: string[]): Edge[] => p.map((q) => ({ id: q, a: q[0]!, b: q[1]!, arrow: true }));
      const three = { a: node(-2.7, 0, "violet"), b: node(-0.9, 0, "blue"), d: node(2.7, 0, "blue") };
      add(three, 650, e("ab", "bd"));
      add({ ...three, c: { ...node(0.9, 1.5, "orange"), in: 1 } }, 800, e("ab", "bd"));
      add({ ...three, c: node(0.9, 1.5, "orange") }, 700, e("ab", "bd", "cd"));
      add({ ...three, c: node(0.9, 0, "green") }, 1500, e("ab", "bc", "cd"));
      box = [-3.2, 3.2, -0.6, 2, 0, 0.9];
      break;
    }
    case "hashing": {
      const lanes = [1, 2, 1], put = (key: Piece | null, ms: number, on = -1) => {
        const p: Record<string, Piece> = {};
        lanes.forEach((m, r) => {
          p[`t${r}`] = { x: 0.35, y: -1.2 + r * 1.2, z: -0.12, w: 4.5, d: 1.06, h: 0.12, r: 0.2, f: r === on ? "yellow" : "slab", flat: true, fl: -0.12, in: 0 };
          for (let k = 0; k < m; k++) p[`k${r}_${k}`] = { x: -1.3 + k * 1.1, y: -1.2 + r * 1.2, w: 0.88, d: 0.88, h: 0.5, r: 0.14, f: "violet", fl: 0 };
        });
        if (key) p["key"] = key;
        add(p, ms);
      };
      const key = (x: number, y: number, z: number, f: Family): Piece => ({ x, y, z, w: 0.88, d: 0.88, h: 0.5, r: 0.14, f, fl: 0, in: 0.6 });
      put(null, 450);
      put(key(-1.3, 0, 1.7, "orange"), 750);
      put(key(0.9, 0, 1.1, "orange"), 650, 1);
      put(key(0.9, 0, 0, "green"), 1400, 1);
      box = [-1.95, 2.6, -1.8, 1.8, -0.12, 1.9];
      break;
    }
    case "trees":
    case "graphs": {
      const waves = subject === "trees" ? [[], [0], [0, 1], [0, 1, 4]] : [[], [0], [0, 1, 4], [0, 1, 2, 3, 4]], n = subject === "trees" ? 6 : 5;
      waves.forEach((on, w) => {
        const last = w === waves.length - 1, was = waves[w - 1] ?? [];
        change(all(n, (k) => ({ f: !on.includes(k) ? "sand" : subject === "trees" ? (last ? "green" : on.at(-1) === k ? "orange" : "blue") : was.includes(k) ? "blue" : "orange", z: on.includes(k) && !was.includes(k) ? 0.35 : 0, fl: 0 })), last ? 1500 : w ? 760 : 450,
          (art.pose.edges ?? []).map((e) => ({ ...e, ...(on.includes(Number(e.a.slice(1))) && on.includes(Number(e.b.slice(1))) ? { f: "orange" as const, strong: true } : {}) })));
      });
      break;
    }
    case "grid-pathfinding": {
      const path = [0, 1, 5, 9, 10, 11, 15];
      for (const m of [0, 2, 4, 6, 7]) change(all(16, (k) => (base[`a${k}`]!.f === "slate" ? {} : path.slice(0, m).includes(k) ? { h: 0.34, f: m === 7 ? "green" : k === path[m - 1] ? "orange" : "blue" } : { h: 0.12, f: k === 15 ? "yellow" : "sand" })), m === 7 ? 1500 : m ? 560 : 450);
      break;
    }
    case "dynamic-programming":
      for (let d = -1; d < 7; d++) change(all(16, (k) => { const q = Math.floor(k / 4) + (k % 4); return q <= d ? {} : { h: 0.08, f: "sand" }; }), d === 6 ? 1400 : 390);
      change(all(16, (k) => ({ f: k === 15 ? "green" : base[`a${k}`]!.f! })), 860);
      break;
    case "greedy": {
      const x = [[-1.6, 1.3], [-0.55, 1.5], [0.35, 1.1], [1.5, 1.5]] as const;
      const pick = (chosen: number[], out: number[], hot: number, ms: number) => add(Object.fromEntries(x.map(([cx, w], k) => [`g${k}`, { x: cx, y: -1.35 + k * 0.9, z: k === hot ? 0.45 : 0, w, d: 0.7, h: 0.45, r: 0.14, fl: 0, f: chosen.includes(k) ? "green" : k === hot ? "orange" : "sand", dim: out.includes(k) ? 0.8 : 0 } satisfies Piece])), ms);
      pick([], [], -1, 450);
      pick([], [], 0, 520);
      pick([0], [1], -1, 560);
      pick([0], [1], 2, 520);
      pick([0, 2], [1], -1, 560);
      pick([0, 2], [1], 3, 520);
      pick([0, 2, 3], [1], -1, 1400);
      box = [-2.3, 2.3, -1.75, 1.75, 0, 0.9];
      break;
    }
    case "backtracking": {
      const cells = Object.fromEntries(Object.entries(base).slice(0, 16)), q = (r: number, c: number, f: Family = "violet", z = 0.14): Piece => ({ x: -1.5 + c, y: -1.5 + r, z, w: 0.58, d: 0.58, h: 0.75, r: 0.29, f, fl: 0.14, in: 0.8 });
      const put = (ms: number, ...p: Piece[]) => add({ ...cells, ...Object.fromEntries(p.map((v, k) => [`q${k}`, v])) }, ms);
      put(550, q(0, 1));
      put(620, q(0, 1), q(1, 3));
      put(620, q(0, 1), q(1, 3), q(2, 1, "red"));
      put(520, q(0, 1), q(1, 3), q(2, 1, "red", 0.95));
      put(620, q(0, 1), q(1, 3), q(2, 0));
      put(1500, q(0, 1, "green"), q(1, 3, "green"), q(2, 0, "green"), q(3, 2, "green"));
      box = [-2, 2, -2, 2, 0, 1.1];
      break;
    }
    case "strings": {
      const text = [..."babab"], pat = [..."aba"], slide = (at: number, hit: boolean, ms: number) => add({
        ...Object.fromEntries(text.map((t, k) => [`t${k}`, { x: -2.1 + k * 1.05, y: -0.6, w: 0.95, d: 0.95, h: 0.55, r: 0.14, f: hit && k >= at && k < at + 3 ? "green" : "blue", t, fs: 0.5 } satisfies Piece])),
        ...Object.fromEntries(pat.map((t, k) => [`p${k}`, { x: -2.1 + (at + k) * 1.05, y: 0.75, w: 0.95, d: 0.95, h: 0.55, r: 0.14, f: hit ? "green" : "orange", t, fs: 0.5 } satisfies Piece])),
      }, ms);
      slide(0, false, 900);
      slide(1, false, 600);
      slide(1, true, 900);
      slide(2, false, 700);
      slide(1, true, 1000);
      list.pop();
      box = [-2.6, 2.6, -1.1, 1.25, 0, 0.55];
      break;
    }
    case "math-geometry": {
      const of = (n: number) => Object.fromEntries(Object.entries(base).filter((_, k) => k < n).map(([id, p], k) => [id, { ...p, in: 0.9, dl: k < 9 ? k * 22 : ((k - 9) % 4) * 40, du: 420 }]));
      add(of(9), 850);
      add(of(13), 850);
      add(of(14), 1700);
      box = [-1.5, 1.5, -1.5, 1.5, 0, 2.1];
      break;
    }
    case "databases":
    default: {
      const pairs = [[0, 1], [2, 0]] as const, table = (id: string, x: number, f: Family, joined: number, hot: number, side: 0 | 1) => Object.fromEntries([0, 1, 2].map((r) => {
        const j = pairs.findIndex((p) => p[side] === r), home = j >= 0 && j < joined, on = j >= 0 && j === hot;
        return [`${id}${r}`, { x: home ? (side ? 0.62 : -0.62) : x, y: home ? 1.9 + j * 0.75 : -1.1 + r * 0.75, z: on && !home ? 0.3 : 0, w: 1.2, d: 0.62, h: 0.32, r: 0.1, fl: 0, f: home ? "green" : on ? "orange" : f } satisfies Piece];
      }));
      const show = (joined: number, hot: number, ms: number) => add({ ...table("l", -1.3, "violet", joined, hot, 0), ...table("r", 1.3, "blue", joined, hot, 1) }, ms);
      show(0, -1, 500);
      show(0, 0, 620);
      show(1, -1, 620);
      show(1, 1, 620);
      show(2, -1, 1500);
      box = [-1.95, 1.95, -1.45, 3, 0, 0.6];
    }
  }
  if (still < 0) still = list.length - 1;
  return { list, box, still };
}

export type SubjectLoop = {
  scene: Scene;
  /** How long each beat stays. */
  ms: readonly number[];
  /** The beat to show at rest. */
  still: number;
};

/** A subject's picture in motion: 3 to 5 seconds that end where they begin. */
export function subjectLoop(subject: string): SubjectLoop {
  const { list, box, still } = beats(subject), { shot } = artOf(subject);
  return {
    scene: { shot: { ...shot, box, ...(subject === "greedy" ? { yaw: 18 } : {}) }, pose: (k) => list[k]!.pose },
    ms: list.map((b) => b.ms),
    still,
  };
}
