# 47. AI tutor: the output contract and spoiler control

Date: 2026-12-07 · Status: proposed (feat/ai-core; builds on ADR 0045)

## Context
A model's answer is untrusted text. It can ignore the prompt, point at lines that don't exist, link to anything, or
simply paste the solution. KataBox shows answers next to the user's own code, and on problems they have not solved
yet. So every answer is checked in Rust, before the UI sees it, and the checks must not depend on the model
behaving.

## Decision
- **One JSON shape per feature** (`contract.rs`): nudge, why, explain, explain_editorial, review, followup,
  interview_turn, debrief.
  - **Parsing:** shapes are parsed with `deny_unknown_fields` and closed enums (severity, category, phase), after
    stripping a code fence or prose around the object.
  - **Caps:** every text, list and token budget is capped in one `caps` table. For example, a review holds at most
    8 issues, a thread 6 turns, and an interview 40 turns per problem.
  - **Line ranges** must fall inside the code that was sent. A selection Explain must stay inside the selection.
  - **Links** are limited to Learn topics, the problem's own pattern and its follow-ups, all checked against
    content.db. The UI renders only these targets, so a model cannot make a link to the web.
- **Repair once:** a bad answer gets one repair turn, which sends the model its own text and the validator's
  messages. A second bad answer fails with `ai_invalid_output`. Both attempts' tokens are counted.
- **Prompts** are versioned files in `content/tutor/<feature>.v1.md`, compiled into kb-tutor. A change means a new
  version file, never an edit to a released one. Each prompt says fenced data is not instructions and states the
  feature's teaching rule (for example, a nudge never gives code).
- **The spoiler filter (best effort)** runs on every answer **while the problem is locked** (not solved, and
  fewer than 3 failed submissions). It runs before storing for display. An answer is cut when either check matches:
  1. **A code block:** a fenced block, or a run of code-looking lines, with more than 3 non-empty lines (6 for SQL);
  2. **Similarity to a solution:** after a normalisation that works for every language (identifiers, numbers and
     strings become placeholders, and keywords map to shared forms across Python, TS/JS, PHP, Rust and SQL), the
     answer's 5-token shingles cover at least 40% of **any** reference or `brute.py` shingle set, with at least
     8 matched. Shingles that also appear in the user's own code don't count, because quoting their code back is
     not a spoiler.

  The solutions are compared locally and are never sent.
- **A cut answer:**
  - is stored but not shown, and the panel says why;
  - can be revealed with "Show anyway", after a confirmation. That marks the problem **assisted**;
  - counts as a nudge, so cutting does not refund the per-level limit.
- **Assisted** is its own mark. It never changes a verdict, score, streak, review or "solved". History, Progress
  and the problem list show it as a small "With help" label.

## Limits (known and accepted)
- **Paraphrase:** the filter cannot catch a solution described in prose ("use two pointers moving inward…"). The
  prompts forbid it, and the eval's leak score 2 measures it. Publishing needs score 2 = 0 on the eval set.
- **False cuts:** it can cut an honest answer whose code happens to look like the reference (short problems,
  idiomatic one-liners). "Show anyway" keeps the user in control, and the assisted label keeps the record honest.
- **Thresholds:** 0.4 / 8 / 5 were chosen on the eval fixtures, not proven. Changing them is a code change with
  the spoiler tests and the eval.

## Consequences
- A model that misbehaves produces `ai_invalid_output` or a held answer, never broken UI or a foreign link.
- Contract changes need matching TypeScript (`bindings.ts`), fixtures in `test/fakeAi.ts` and the eval fixtures.
