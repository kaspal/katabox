// Where a trace started from the Visualize tab first pauses (Stage K5): the first line inside
// the solution function, passed as an ordinary breakpoint when the user has set none. It only
// chooses a breakpoint line for the existing debugger; nothing about how it runs changes.
const DECL = /^\s*(?:export\s+)?(?:pub\s+)?(?:async\s+)?(?:def|function|fn)\s+([A-Za-z_]\w*)/;

const norm = (s: string) => s.replace(/_/g, "").toLowerCase();

/** The 1-based line after the solution's declaration, or null when none is found. */
export function entryLine(code: string, name: string | null | undefined): number | null {
  const lines = code.split("\n");
  let first: number | null = null;
  for (let k = 0; k < lines.length; k++) {
    const m = DECL.exec(lines[k]!);
    if (!m) continue;
    if (first === null) first = k;
    if (name && norm(m[1]!) === norm(name)) return k + 2 <= lines.length ? k + 2 : null;
  }
  return first !== null && first + 2 <= lines.length ? first + 2 : null;
}
