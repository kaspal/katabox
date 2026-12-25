# Guided lesson format

One file per topic: `content/learn/<subject>/<topic>/lesson.json` (ADR 0050). A good example is `content/learn/sorting/quick-sort/lesson.json`.
KataBox Mobile takes its lessons from here.

A lesson never contains drawings or its own animation. Each step names an input and a stretch of the topic's tracer run, so pictures, code and numbers always agree.

## A step

| Field | Meaning |
| --- | --- |
| `tag` | `idea`, `how`, `key`, `try`, `trap` or `cost` (translated by the interface) |
| `title` | The point of the step. At most 34 characters |
| `body` | Two or three short sentences. At most 190 characters |
| `tip` | Optional. At most 110 characters |
| `short` | What the previous step's button says after "Next: ". At most 22 characters |
| `input` | Optional flat input, as the tracer takes it. Defaults to the lesson's `input` |
| `play` | `from` and `to` anchors: the stretch of the run to play |
| `only` | Optional list of narration keys. Other steps are skipped, for a fast overview |
| `predict` | Optional question: options, the right one, and the text shown after answering |

All texts have `en` and `es`.

## Anchors

`{ "key": "place", "nth": 1, "offset": -1 }` means: the first step whose narration key ends in `.place`, then one step back. Use `"nth": -1` for the last one. Anchors survive changes to a tracer that plain step numbers would not.

`key` may be a list. The first step that matches any of the keys counts.

So a narration key may not be renamed, split or removed, and steps may not be added or reordered, without running the lesson
tests: "the third `carry`" would name another step.

## Writing rules

- 5 to 8 steps. Usual order: the idea, how it moves, the key moment (often a `predict`), the trap, the cost.
- One idea per step. Say what to look at, then why it matters.
- Plain words, present tense, "you" only for the reader's own actions. Sentences under 20 words.
- Use the values on screen ("38", not "the element").
- Every number must be true for that exact input. Compare them with the counters in the app.
- Name a role or a value, not a colour or a shape: "the current node", not "the yellow block". The app has five themes and two
  views, and KataBox Mobile draws its own.
- Spanish follows `docs/learn-glossary.md`. Write it as Spanish, not as a translation. Leave room: it runs longer.
- Exactly one `predict` in most lessons, with 2 or 3 options and one correct answer.

## Checks

`cargo run -p kb-pack -- validate --learn` checks the first point, `pnpm test lessons` the others.

1. The structure, the text limits in both languages, and unique step ids.
2. Every anchor resolves, `from` comes before `to`, and the input passes the tracer's own limits.
3. No step plays more than 40 tracer steps unless it uses `only`.
4. Every number in a text appears in that step's input, narration, variables or counters, or is listed in the lesson's `facts` with the reason it is true.
5. No sentence is shared with another lesson.
6. The final step reaches the end of a run, or a step before it does.
