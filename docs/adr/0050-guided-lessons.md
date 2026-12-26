# 50. Guided lessons in Learn

Date: 2026-12-25 · Status: accepted, 2026-12-26 (feat/guided-lessons; asked for by the maintainer in the planning chat)

ADR 0049 is the canvas stage, on its own branch.

## Context
A Learn topic had an animation, theory, code and a quiz, but nothing that led a beginner through them. KataBox Mobile has a
short guided lesson for each of the 118 topics, by the same author. They name stretches of the same tracer runs, so they can
play here without new drawings.

## Decision
- **Source:** `content/learn/<subject>/<topic>/lesson.json`, copied from KataBox Mobile at `5c1f2fb`. From now on this
  repository is the source and mobile vendors them. Every topic has one, in English and Spanish like the rest of the content.
- **Format:** [docs/lesson-format.md](../lesson-format.md); the tone is in [docs/lesson-voice.md](../lesson-voice.md). A lesson
  has 5 to 8 steps. Each has short texts and a stretch of a run, and most lessons have one question. It never has drawings,
  colours or code.
- **Anchors:** a stretch is named by narration keys ("the third `carry`"), not by step numbers. So **a narration key may not be
  renamed, split or removed, and steps may not be added or reordered, without running the lesson tests.**
- **Route:** the same as the quiz. kb-pack checks the structure and the text limits and writes the file as it is to
  `learn_lessons` in content.db (content schema 14). kb-store returns it in the content language with the topic.
- **Checks that need a tracer** are a Vitest suite (`learn/lesson/lessons.test.ts`):
  - the anchors name steps, and the inputs are accepted;
  - every number is visible in that stretch, or listed in `facts` with a reason;
  - no stretch is longer than 40 pictures, and no two lessons share a sentence.

  Another test plays all lessons to the end in both languages.
- **The Lesson tab** is the first tab, and open until its lesson is finished. While it is open it drives the scene; the
  player, the input row and the narration make way, so there is one text to follow. The full run keeps its step, input and
  speed. A question holds the picture before the move until it is answered; any answer goes on.
- **Reduced motion:** a step opens on its last picture, with buttons to go through the pictures by hand.
- **Progress:** the setting `learn.lessons`, `{"<topic>": {"step": 3, "done": false}}`, with the farthest step reached. No
  migration. It travels with an export. An import checks it strictly and keeps the farther side for each topic, whichever
  file is newer.
- **"Viewed" does not change** (ADR 0029): finishing a lesson does not count the topic as viewed.

## Consequences
- A new topic needs a lesson; `kb-pack new-topic` writes a template.
- Changing a tracer can fail a lesson's test. The lesson is then corrected in both languages, never the check.
- The lesson plays on whatever draws the topic, so new graphics need no change to the lessons.
