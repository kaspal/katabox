// First divergence (D3, ADR 0043): your trace and the reference's on the same failing test,
// aligned stop by stop (the n-th stop of each: both pause at their solution's first body line,
// so the n-th stop is the n-th call), compared on the variables both have under the same name
// (the parameters, at least), then on the return values. Pure: the stops come from two ordinary
// debug sessions.

export type StopVars = {
  /** The line the stop is on (in its own file). */
  line: number;
  /** Variable name → its value as the debugger prints it. */
  vars: Record<string, string>;
};

export type Side = {
  stops: StopVars[];
  /** The returned value as JSON text, or null when the run did not return (an error, a cut). */
  returned: string | null;
};

export type Divergence =
  /** At stop `index`, `name` differs. */
  | { kind: "variable"; index: number; name: string; mine: string; reference: string; compared: string[] }
  /** One trace stopped more often than the other (more calls). */
  | { kind: "stops"; index: number; mine: number; reference: number; compared: string[] }
  /** Every compared stop agreed (or no names matched); the return values differ. */
  | { kind: "return"; mine: string | null; reference: string | null; compared: string[]; namesMatched: boolean }
  /** Nothing differs in what could be compared. */
  | { kind: "none"; compared: string[]; namesMatched: boolean };

/** The names compared at stop `n`: present in both, sorted for a stable report. */
function shared(a: StopVars, b: StopVars): string[] {
  return Object.keys(a.vars)
    .filter((k) => k in b.vars)
    .sort();
}

export function firstDivergence(mine: Side, reference: Side): Divergence {
  const n = Math.min(mine.stops.length, reference.stops.length);
  const compared = new Set<string>();
  for (let i = 0; i < n; i++) {
    const names = shared(mine.stops[i]!, reference.stops[i]!);
    for (const name of names) {
      compared.add(name);
      const a = mine.stops[i]!.vars[name]!;
      const b = reference.stops[i]!.vars[name]!;
      if (a !== b) return { kind: "variable", index: i, name, mine: a, reference: b, compared: [...compared] };
    }
  }
  const names = [...compared];
  const namesMatched = names.length > 0;
  if (namesMatched && mine.stops.length !== reference.stops.length) {
    return { kind: "stops", index: n, mine: mine.stops.length, reference: reference.stops.length, compared: names };
  }
  if (mine.returned !== reference.returned) {
    return { kind: "return", mine: mine.returned, reference: reference.returned, compared: names, namesMatched };
  }
  return { kind: "none", compared: names, namesMatched };
}
