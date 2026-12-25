// The rules of docs/lesson-format.md that need the tracer or both languages at once (kb-pack
// checks the structure). Used by lessons.test.ts only; never bundled.
import type { Lesson, LessonAnchor, LessonTag } from "@/bindings";
import i18n from "@/i18n";
import { checkInput } from "../engine/inputs";
import type { Step, TracerDef } from "../engine/types";
import { framesOf, runsOf } from "./play";

export type Text = { en: string; es: string };
type Anchor = { key: string | string[]; nth?: number; offset?: number };
/** `lesson.json` as written. */
export type LessonFile = {
  topic: string;
  version: 1;
  minutes: number;
  input: number[];
  steps: {
    id: string;
    tag: LessonTag;
    title: Text;
    body: Text;
    tip?: Text;
    short: Text;
    input?: number[];
    play: { from: Anchor; to: Anchor };
    only?: string[];
    predict?: { options: Text[]; answer: number; after: Text };
  }[];
  facts?: { number: number; why: string }[];
};
type FileStep = LessonFile["steps"][number];
const LANGS = ["en", "es"] as const;
export type ContentLang = (typeof LANGS)[number];

const anchor = (a: Anchor): LessonAnchor => ({ keys: [a.key].flat(), nth: a.nth ?? 1, offset: a.offset ?? 0 });

/** The lesson in one language, as kb-store returns it. */
export function localize(l: LessonFile, lang: ContentLang): Lesson {
  return {
    minutes: l.minutes,
    steps: l.steps.map((s) => ({
      id: s.id,
      tag: s.tag,
      title: s.title[lang],
      body: s.body[lang],
      tip: s.tip?.[lang] ?? null,
      short: s.short[lang],
      input: s.input ?? l.input,
      from: anchor(s.play.from),
      to: anchor(s.play.to),
      only: s.only ?? null,
      question: s.predict
        ? { options: s.predict.options.map((o) => o[lang]), answer: s.predict.answer, after: s.predict.after[lang] }
        : null,
    })),
  };
}

export const MAX_FRAMES = 40;

/** Every text of a step in one language, with where it is. */
function textsOf(s: FileStep, lang: ContentLang): [string, string][] {
  const out: [string, string][] = [
    ["title", s.title[lang]],
    ["body", s.body[lang]],
  ];
  if (s.tip) out.push(["tip", s.tip[lang]]);
  out.push(["short", s.short[lang]]);
  s.predict?.options.forEach((o, k) => out.push([`option ${k + 1}`, o[lang]]));
  if (s.predict) out.push(["after", s.predict.after[lang]]);
  return out;
}

/** Numerals in a text. "O(n²)", "a1" and "2n" are formulas, not claims about the run. */
export function numbersIn(text: string): number[] {
  const plain = text
    .replace(/O\([^)]*\)/g, " ")
    .replace(/[\p{L}\d]+[⁰¹²³⁴-⁹ⁿᵏ⁻]+/gu, " ")
    .replace(/\b[a-zA-Z_]+\d+\b/g, " ")
    .replace(/\b\d+[a-z]\b/gi, " ")
    .replace(/(\d)[,\u00a0\u202f](?=\d{3}\b)/g, "$1");
  return [...plain.matchAll(/(?<![\w.])[−-]?\d+(?:\.\d+)?/g)].map((m) => Number(m[0].replace("−", "-")));
}

/** The numbers a reader can see during these frames. */
function seen(steps: readonly Step[], frames: readonly number[], input: readonly number[]): Set<number> {
  const out = new Set<number>(input);
  const t = i18n.getFixedT("en");
  const add = (v: unknown) => {
    if (typeof v === "number") out.add(v);
    else if (typeof v === "string") for (const m of v.matchAll(/-?\d+(?:\.\d+)?/g)) out.add(Number(m[0]));
  };
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
    else add(v);
  };
  for (const k of frames) {
    const s = steps[k]!;
    add(t(`learn.narration.${s.narration.key}` as "learn.title", (s.narration.params ?? {}) as never) as unknown as string);
    Object.values(s.vars).forEach(add);
    Object.values(s.counters).forEach(add);
    s.items.forEach((it) => add(it.text ?? it.value));
    s.pointers.forEach((p) => add(p.at));
    walk(s.result);
  }
  return out;
}

const sentences = (t: string) => (t.match(/[^.!?]+[.!?]+/g) ?? [t]).map((x) => x.trim().toLowerCase());

/** Every problem of one lesson, as readable lines. `shared` collects sentences across
 * lessons: sentence → the topic that used it. */
export function lessonProblems(file: LessonFile, def: TracerDef, shared: Map<string, string>): string[] {
  const out: string[] = [];
  const lesson = localize(file, "en");
  file.steps.forEach((s, k) => {
    const refused = checkInput(def, lesson.steps[k]!.input);
    if (refused) out.push(`${s.id}: the input is refused (${JSON.stringify(refused)})`);
    for (const l of LANGS) {
      for (const [where, t] of textsOf(s, l)) {
        if (t !== t.trim() || / {2}/.test(t)) out.push(`${s.id}: stray spaces in ${where} (${l})`);
        if (/[—–]/.test(t)) out.push(`${s.id}: a dash in ${where} (${l}); use a full stop or a colon`);
        if (!["body", "tip", "after"].includes(where)) continue;
        for (const x of sentences(t)) {
          const words = x.split(/\s+/).length;
          if (words > 24) out.push(`${s.id}: a sentence of ${words} words in ${where} (${l})`);
          if (words < 4) continue;
          const other = shared.get(x);
          if (other && other !== file.topic) out.push(`${s.id}: "${x}" is also in ${other}`);
          shared.set(x, file.topic);
        }
      }
      if (s.predict && new Set(s.predict.options.map((o) => o[l])).size !== s.predict.options.length)
        out.push(`${s.id}: two equal options (${l})`);
    }
  });
  if (out.some((p) => p.includes("refused"))) return out;
  if (file.steps.filter((s) => s.predict).length > 2) out.push("more than two questions");

  const runs = runsOf(lesson, def);
  const facts = new Set((file.facts ?? []).map((f) => f.number));
  const used = new Set<number>();
  let ends = false;
  file.steps.forEach((s, k) => {
    const run = runs[k]!;
    const frames = framesOf(lesson.steps[k]!, run);
    if (!frames?.length) {
      out.push(`${s.id}: the anchors name nothing to play`);
      return;
    }
    for (const key of s.only ?? [])
      if (!def.narrationKeys.some((n) => n.endsWith(`.${key}`))) out.push(`${s.id}: no narration key ${key}`);
    if (frames.length > MAX_FRAMES) out.push(`${s.id}: plays ${frames.length} steps`);
    ends ||= frames.at(-1) === run.steps.length - 1;
    const visible = seen(run.steps, s.predict ? [Math.max(0, frames[0]! - 1), ...frames] : frames, run.input);
    for (const l of LANGS)
      for (const [where, t] of textsOf(s, l))
        for (const n of numbersIn(t)) {
          if (facts.has(n)) used.add(n);
          else if (!visible.has(n) && !where.startsWith("option"))
            out.push(`${s.id}: ${n} in ${where} (${l}) is not in the run; correct it, or add it to "facts" with the reason`);
        }
    const spanish = textsOf(s, "es");
    textsOf(s, "en").forEach(([where, t], j) => {
      const list = (x: string) => numbersIn(x).sort().join() || "none";
      const [x, y] = [list(t), list(spanish[j]![1])];
      if (x !== y) out.push(`${s.id}: ${where} has other numbers in Spanish (${x} / ${y})`);
    });
  });
  if (!ends) out.push("no step reaches the end of a run");
  for (const f of facts) if (!used.has(f)) out.push(`the fact ${f} is not used`);
  return out;
}
