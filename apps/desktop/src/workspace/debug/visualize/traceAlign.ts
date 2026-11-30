// Side-by-side trace (B1): your stops and the reference's, walked with one shared scrubber.
// Pure. Two ways to line them up:
//  - by a loop index: when both traces have an int that only grows and stays inside the
//    same array parameter (`i` over `nums`), steps pair up by how far each has got through
//    that input;
//  - otherwise proportionally: step k of n pairs with step round(k·m/n) of m ("aligned by
//    progress").
// A pair is [mine, reference]; a side with no steps has `null` there.

export type TraceStop = {
  line: number;
  /** Variable name → its value as the debugger prints it. */
  vars: Record<string, string>;
};

export type LoopIndex = { name: string; param: string };

export type Alignment =
  | { mode: "index"; pairs: [number | null, number | null][]; mine: LoopIndex; reference: LoopIndex }
  | { mode: "proportional"; pairs: [number | null, number | null][] };

const INT = /^-?\d+$/;

/** Every (int variable, array parameter) pair where the int only grows, stays within
 * 0..length and takes at least two values; best (most distinct values) first. */
export function loopIndexes(stops: TraceStop[], arrays: Record<string, number>): (LoopIndex & { distinct: number })[] {
  const names = new Set(stops.flatMap((s) => Object.keys(s.vars)));
  const out: (LoopIndex & { distinct: number })[] = [];
  for (const name of names) {
    if (name in arrays) continue;
    const values: number[] = [];
    let ok = true;
    for (const s of stops) {
      const v = s.vars[name];
      if (v === undefined) continue;
      if (!INT.test(v)) {
        ok = false;
        break;
      }
      const n = Number(v);
      if (values.length && n < values[values.length - 1]!) {
        ok = false;
        break;
      }
      values.push(n);
    }
    const distinct = new Set(values).size;
    if (!ok || distinct < 2 || values[0]! < 0) continue;
    const top = values[values.length - 1]!;
    for (const [param, len] of Object.entries(arrays)) {
      if (top <= len) out.push({ name, param, distinct });
    }
  }
  return out.sort((a, b) => b.distinct - a.distinct || a.name.localeCompare(b.name) || a.param.localeCompare(b.param));
}

/** How far each stop has got: the index's value, carried forward; -1 before it appears. */
function progress(stops: TraceStop[], name: string): number[] {
  let last = -1;
  return stops.map((s) => {
    const v = s.vars[name];
    if (v !== undefined && INT.test(v)) last = Number(v);
    return last;
  });
}

function proportional(n: number, m: number): [number | null, number | null][] {
  if (n === 0 && m === 0) return [];
  if (n === 0) return Array.from({ length: m }, (_, j) => [null, j]);
  if (m === 0) return Array.from({ length: n }, (_, i) => [i, null]);
  const pairs: [number, number][] = [];
  if (n >= m) for (let k = 0; k < n; k++) pairs.push([k, Math.min(m - 1, Math.round((k * m) / n))]);
  else for (let k = 0; k < m; k++) pairs.push([Math.min(n - 1, Math.round((k * n) / m)), k]);
  return pairs;
}

/** Walk both traces by progress: advance the side whose next step has got less far (both
 * when they tie), so every step of each side is visited once, in order. */
function byProgress(a: number[], b: number[]): [number, number][] {
  const pairs: [number, number][] = [[0, 0]];
  let i = 0;
  let j = 0;
  while (i < a.length - 1 || j < b.length - 1) {
    const ni = i < a.length - 1 ? a[i + 1]! : Infinity;
    const nj = j < b.length - 1 ? b[j + 1]! : Infinity;
    if (ni < nj) i++;
    else if (nj < ni) j++;
    else {
      if (i < a.length - 1) i++;
      if (j < b.length - 1) j++;
    }
    pairs.push([i, j]);
  }
  return pairs;
}

/** `arrays`: the test's array parameters and their lengths (from the input both ran on). */
export function alignTraces(mine: TraceStop[], reference: TraceStop[], arrays: Record<string, number>): Alignment {
  if (mine.length && reference.length) {
    const a = loopIndexes(mine, arrays);
    const b = loopIndexes(reference, arrays);
    for (const x of a) {
      const y = b.find((c) => c.param === x.param);
      if (y) {
        return {
          mode: "index",
          pairs: byProgress(progress(mine, x.name), progress(reference, y.name)),
          mine: { name: x.name, param: x.param },
          reference: { name: y.name, param: y.param },
        };
      }
    }
  }
  return { mode: "proportional", pairs: proportional(mine.length, reference.length) };
}

/** The array parameters of a test input and their lengths. */
export function arrayParams(input: Record<string, unknown>): Record<string, number> {
  return Object.fromEntries(
    Object.entries(input)
      .filter(([, v]) => Array.isArray(v))
      .map(([k, v]) => [k, (v as unknown[]).length]),
  );
}
