// Side-by-side trace (B1): your code and the reference on the same failing test, step by step.
// Two ordinary debug sessions, one after the other (the backend holds one at a time), each
// stepped line by line (`step_into`) up to SIDE_STOPS stops. Every stop carries the
// visualizer's snapshot of that side's own locals (asked again when new locals appear), so
// each side is drawn with the existing visualizer. Then the rest runs to the end for the
// returned value. Every stop is a sandboxed replay, so the stops are capped. The reference
// session keeps D1's rules: no watches, no console.
import type { DebugView, JsonValue, Language, StopInfo } from "@/bindings";
import { api, type CustomInput } from "@/lib/api";
import type { TraceStop } from "@/workspace/debug/visualize/traceAlign";

/** Line stops collected per side. */
export const SIDE_STOPS = 30;

/** Never drawn: the visualizer's hidden types (as in the Visualize tab). */
const HIDDEN = new Set(["function", "module", "type", "builtin_function_or_method", "method"]);

export type SideStop = TraceStop & { info: StopInfo };

export type SideTrace = {
  stops: SideStop[];
  /** The returned value as JSON text; null when the run did not return. */
  returned: string | null;
  /** More steps ran after the last collected one. */
  truncated: boolean;
  /** Why the session stopped early (`time_limit`, …), if it did. */
  failed: string | null;
};

const shown = (s: StopInfo) => s.locals.filter((l) => !HIDDEN.has(l.type)).map((l) => l.name);

async function collect(first: DebugView, asked: string[]): Promise<SideTrace> {
  let v = first;
  const want = new Set(asked);
  const stops: SideStop[] = [];
  while (v.state.state === "paused" && stops.length < SIDE_STOPS) {
    // New locals at this stop: ask for them too, so they are drawn from the step they appear.
    const fresh = shown(v.state.stop).filter((n) => !want.has(n));
    if (fresh.length || !v.state.stop.snapshot) {
      fresh.forEach((n) => want.add(n));
      v = await api.debugInspect(v.session, { frame: 0, expand: [], watches: [], visualize: [...want] });
      if (v.state.state !== "paused") break;
    }
    const { line, stop } = v.state;
    stops.push({ line, vars: Object.fromEntries(stop.locals.map((l) => [l.name, l.value])), info: stop });
    v = await api.debugAction(v.session, "step_into");
  }
  let truncated = false;
  if (v.state.state === "paused") {
    // Cut at the cap: no breakpoints, run to the end for the returned value.
    truncated = true;
    await api.debugSetBreakpoints(v.session, []);
    v = await api.debugAction(v.session, "continue");
  }
  const returned =
    v.state.state === "finished" && v.state.outcome?.status === "ok" ? JSON.stringify(v.state.outcome.value ?? null) : null;
  const failed = v.state.state === "failed" ? v.state.reason : null;
  if (v.state.state !== "failed") await api.debugEnd(v.session).catch(() => null);
  return { stops, returned, truncated, failed };
}

export async function traceSideBySide(args: {
  problem: string;
  language: Language;
  code: string;
  input: CustomInput;
  params: string[];
  /** The first body line of your solution (where your side pauses). */
  entryLine: number | null;
}): Promise<{ mine: SideTrace; reference: SideTrace; referenceCode: string }> {
  const input = args.input as { [key in string]: JsonValue };
  const mine = await collect(
    await api.debugStart({
      problem: args.problem,
      language: args.language,
      code: args.code,
      input,
      breakpoints: args.entryLine ? [args.entryLine] : [],
      watches: [],
      visualize: args.params,
    }),
    args.params,
  );
  const reference = await collect(
    await api.debugReference({ problem: args.problem, language: args.language, input, visualize: args.params }),
    args.params,
  );
  // Shown only here, on demand, labelled "Reference solution" (ADR 0043 amendment).
  const referenceCode = await api.debugReferenceSource(args.problem, args.language);
  return { mine, reference, referenceCode };
}
