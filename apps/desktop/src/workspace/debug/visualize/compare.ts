// "Compare with the reference" (D3, ADR 0043): your code and the reference on the same failing
// test, as two ordinary debug sessions run one after the other (the backend holds one session
// at a time). Each pauses at its solution's first body line; `continue` goes from call to call.
// The stops are copied out (line and variables), the session ends, and `firstDivergence`
// aligns them. Every stop is a sandboxed replay, so the number of stops is capped.
import type { DebugView, JsonValue, Language } from "@/bindings";
import { api, type CustomInput } from "@/lib/api";
import type { Side, StopVars } from "@/workspace/debug/visualize/divergence";

/** Stops collected per side (each one is a replay run). */
export const COMPARE_STOPS = 12;

async function collect(first: DebugView): Promise<Side> {
  let v = first;
  const stops: StopVars[] = [];
  // The entry-line breakpoint is hit at each call, but also at each pass when that line is a
  // loop header: a stop counts as a new call only when the call depth changed since the last
  // one (the first stop always counts). Sibling calls at one depth are seen as one; the return
  // value still compares the whole run.
  let depth = -1;
  let replays = 0;
  while (v.state.state === "paused" && stops.length < COMPARE_STOPS && replays < COMPARE_STOPS * 4) {
    const { line, stop } = v.state;
    if (stop.stack.length !== depth) {
      stops.push({ line, vars: Object.fromEntries(stop.locals.map((l) => [l.name, l.value])) });
      depth = stop.stack.length;
    }
    replays++;
    v = await api.debugAction(v.session, "continue");
  }
  const returned =
    v.state.state === "finished" && v.state.outcome?.status === "ok" ? JSON.stringify(v.state.outcome.value ?? null) : null;
  if (v.state.state !== "failed") await api.debugEnd(v.session).catch(() => null);
  return { stops, returned };
}

export async function compareWithReference(args: {
  problem: string;
  language: Language;
  code: string;
  input: CustomInput;
  /** The first body line of your solution (where your side pauses). */
  entryLine: number | null;
}): Promise<{ mine: Side; reference: Side }> {
  const input = args.input as { [key in string]: JsonValue };
  const mine = await collect(
    await api.debugStart({
      problem: args.problem,
      language: args.language,
      code: args.code,
      input,
      breakpoints: args.entryLine ? [args.entryLine] : [],
      watches: [],
      visualize: null,
    }),
  );
  const reference = await collect(
    await api.debugReference({ problem: args.problem, language: args.language, input, visualize: null }),
  );
  return { mine, reference };
}
