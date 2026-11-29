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
