// Constraints as chips (Stage K5, screen 6): the statement's "### Constraints" (or
// "### Restricciones") bullet list is pulled out so the workspace can show each item as a chip.
// Pure and content-preserving: before + the heading + the items + after is the statement.

export type SplitStatement = { before: string; heading: string; items: string[]; after: string } | null;

const HEADING = /^(#{2,3})\s+(Constraints|Restricciones)\s*$/m;

export function splitConstraints(md: string): SplitStatement {
  const m = HEADING.exec(md);
  if (!m) return null;
  const start = m.index;
  const lines = md.slice(start + m[0].length).split("\n");
  const items: string[] = [];
  let k = 0;
  // Blank lines, then "- item" lines (an item may wrap onto indented lines), until anything else.
  while (k < lines.length && lines[k]!.trim() === "") k++;
  while (k < lines.length) {
    const line = lines[k]!;
    if (/^\s*[-*]\s+/.test(line)) items.push(line.replace(/^\s*[-*]\s+/, "").trim());
    else if (/^\s{2,}\S/.test(line) && items.length) items[items.length - 1] += " " + line.trim();
    else break;
    k++;
  }
  if (items.length === 0) return null;
  return { before: md.slice(0, start), heading: m[2]!, items, after: lines.slice(k).join("\n") };
}

export type StatementExample = { n: number; heading: string; body: string };
export type SplitExamples = { before: string; examples: StatementExample[]; after: string } | null;

const EXAMPLE = /^###\s+(?:Example|Ejemplo)\s+(\d+)\s*$/;

/** The statement's "### Example N" sections, one after the other, for the box they share. A
 * heading inside a code fence is code. Nothing is lost: before + the examples + after is the
 * statement. */
export function splitExamples(md: string): SplitExamples {
  const lines = md.split("\n");
  const examples: StatementExample[] = [];
  let first = -1, end = lines.length, fence = false;
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k]!;
    if (/^\s*```/.test(line)) fence = !fence;
    if (!fence && /^#{1,6}\s/.test(line)) {
      const m = EXAMPLE.exec(line);
      if (m) {
        if (first < 0) first = k;
        examples.push({ n: Number(m[1]), heading: line.replace(/^#+\s+/, "").trim(), body: "" });
        continue;
      }
      if (first >= 0) {
        end = k;
        break;
      }
    }
    if (first >= 0) examples.at(-1)!.body += line + "\n";
  }
  if (first < 0) return null;
  return { before: lines.slice(0, first).join("\n"), examples: examples.map((e) => ({ ...e, body: e.body.trim() })), after: lines.slice(end).join("\n") };
}

const bare = (s: string) => s.replace(/\s+/g, "");

/** The section shows the values of this test: only then may the test's picture stand over it. */
export function showsTest(body: string, test: { input: Record<string, unknown>; output: unknown }): boolean {
  const text = bare(body);
  return [...Object.values(test.input), test.output].every((v) => text.includes(bare(JSON.stringify(v) ?? "")));
}
