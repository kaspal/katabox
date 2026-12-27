// A topic in one or two sentences, for the large picture and the previews: the start of its
// theory's first paragraph, without the Markdown.
const plain = (md: string) =>
  md
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*?|`|\$/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Short first sentences bring the next one along. */
const SHORT = 90;

export function blurbOf(theory: string): string {
  const first = theory
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p !== "" && !/^(#|[-*|>] |```|\d+\. )/.test(p));
  if (!first) return "";
  const [one = "", two] = plain(first).split(/(?<=[.!?])\s+(?=[\p{Lu}\d¿¡([])/u);
  return one.length < SHORT && two ? `${one} ${two}` : one;
}
