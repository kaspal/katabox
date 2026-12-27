# Changelog

All notable changes to KataBox are recorded in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-27

The first full release. A new interface, guided lessons and new graphics in Learn, and a
security update.

### Added
- **Guided lessons in Learn:** all 118 topics have a short lesson, in English and Spanish. The new Lesson
  tab explains one idea at a time while the animation plays just that part, and asks a question on the
  way. It remembers your place, and your progress travels with an export.
- **Practice, a page of its own:** the daily kata, mock interviews, problems getting rusty, reviews, the
  focus timer, study plans and the classroom, each with its state.
- **Your map in Progress:** every Learn topic is a building in one of 14 places. It shows what you
  watched, what you solved and what is getting rusty; "Watch it grow" replays it.
- **Examples as pictures:** Problems has a preview beside the list, with the first example drawn where
  it can be.
- **A failed test as a picture:** what was expected over what your code gave, with the differences
  marked.
- **Three layouts for solving:** Text and code, Code and picture, Only code. Changing the layout never
  stops a run or a debug session. In Code and picture, Visualize has room beside your code; Ctrl+Shift+E
  opens it while debugging.
- **All topics in Learn:** one list with search and filters (not watched, getting rusty, with problems)
  and a moving preview.
- **Zoom in Learn:** look closer with Ctrl and the mouse wheel, the keys + - 0, or by dragging.

### Changed
- **New interface (ADR 0052):** a side menu with words, flat controls and larger text on every page, in
  all five themes. Old addresses and links still work.
- **Home:** one large picture leads to your next topic, and Today has one Start button.
- **New graphics in Learn:** all 118 topics are drawn as solid pieces that glide from step to step.
  Turn a scene between Iso, from a corner, and 2D, from above; nine topics are drawn from above
  only. A Colours button says what each colour means.
- **New graphics in Visualize:** your own arrays, grids, lists, trees, heaps and graphs are drawn the
  same way, in Iso or 2D.
- **Quiz:** a question about one moment of the animation shows its scene, and the right answer plays
  the next step.
- **Compare:** both runs share one player and one view. Sorts are always shown as bars there.

### Fixed
- **Large brackets in formulas** use their own font again; the app's security rules had blocked it.
- **Learn, wrong statements:** corrected in LCS, 3-way quick sort, Dijkstra on a grid, topological
  sort, convex hull, union-find, two pointers, doubly linked list, open addressing, bucket sort,
  Aho-Corasick and maximum flow. Its "Take flow back" example now does take flow back.
- **Learn, marks and counters:** the picture, the counters and the variables now agree with the
  text in KMP, Rabin-Karp, trie, lower and upper bound, Bloom filter, B-tree, bipartite check,
  Manacher, fractional knapsack, Fenwick tree, word break and recursive queries.
- **Learn, wording:** clearer labels and terms, most of them in Spanish and Portuguese.
- **Learn, plurals:** steps say "1 day" and "3 days" instead of "3 day(s)", in all three languages.

### Security
- **A crafted file could close KataBox:** opening a specially made export or problem pack crashed the app
  (RUSTSEC-2026-0650, in `serde_json`). Such files are now refused. It affects beta.5 and beta.3, and
  probably earlier ones, so please update.
- **Updated libraries with published security holes:** `zip`, SQLite, `cookie`, `url`, `time` and
  `quick-xml`. We found no way to reach those holes through KataBox.

## [1.0.0-beta.5] - 2026-12-07

An optional AI tutor that coaches instead of solving (ADRs 0045–0048). 1.0.0-beta.4 was never
published, so this release also brings its changes: see its section below.

### Added
- **AI tutor (optional, off by default):**
  - **Setup:** in Settings › AI tutor, choose Anthropic or an OpenAI-compatible server (Ollama, LM
    Studio, OpenAI and others). Keys are kept in Windows Credential Manager. Test connection
    checks the setup, and Usage shows tokens and cost per model.
  - **When it connects:** only when you press a tutor button. Nothing is sent at startup or in
    the background.
- **The Tutor tab:**
  - **Give me a nudge:** a Socratic step past the hints you opened, three per hint level.
  - **Why is this failing?:** after a failing Run or Submit, with the suspect lines.
  - **Explain my code:** the code or the lines you select, with Show in the debugger.
  - **Review my solution:** after Accepted. Issues by severity, complexity beside the profiler's
    estimate, a rubric, alternatives and three What if… threads.
  - **Ask about the editorial:** once it is unlocked.
- **What is sent:**
  - **The preview:** every request is shown in full before it is sent, with a token and cost
    estimate, until you choose "Don't show this preview again".
  - **Never sent:** hidden tests.
  - **Only once unlocked:** the editorial and the reference.
- **Spoiler control:** before you solve a problem, answers that look like a solution are held
  back. Show anyway reveals one and marks the problem **With help**, a small label in the
  problem list, History and Progress. The tutor never changes a verdict, score, streak, review
  or "solved".
- **AI interviewer:** mock interviews can be Classic (the default) or run by an AI interviewer.
  - **The session:** five phases per problem on the clock (clarify, approach, code, test,
    complexity) with Move on, at most 40 turns per problem, and one Submit.
  - **The debrief:** phase notes, a 1–5 rubric, strengths and what to practise, shown apart from
    the judge's scorecard. History marks the session "AI interview".
- **Tutor evaluation set** (`crates/kb-tutor/eval/`): review, Why and leak cases with a
  `kb-tutor eval` command. CI scores recorded answers offline, which are hand-written stand-ins
  until a live run records real ones.

### Security
- **The network exception:** the AI tutor is the one exception to "no network at runtime"
  besides downloads. It sends only requests you start, over HTTPS, or plain HTTP to loopback
  only, with no redirects.
- **Untrusted answers:** answers are parsed against a strict schema, and links may only point
  inside KataBox. See SECURITY.md.

## 1.0.0-beta.4 - 2026-11-29 (not published; included in 1.0.0-beta.5)

Learning from the reference solution, more Iso views, and links from KataBox Arch.

### Added
- **Side by side:** after a failing Run, Visualize can step through your code and the reference
  on that test with one shared scrubber. Each side shows its current line and its variables
  drawn by the visualizer. The steps are lined up by a shared loop index when there is one (`i`
  over `nums`), otherwise by progress. The reference code appears only in this view, and never
  during mock interviews, katas or assignments.
- **`katabox://` links:** `katabox://learn/<subject>/<topic>` and `katabox://problem/<id>`
  open that lesson or problem, whether KataBox is closed or already open (KataBox Arch sends
  them). The installers register the links for your user and remove them on uninstall
  (ADR 0044). Nothing else is accepted, and links only open pages.
- **See the reference:** before your first Run, Visualize can step through the problem's
  reference on an example, in the same sandboxed replay debugger (ADR 0043). It is locked during
  mock interviews, katas and assignments.
- **Compare with the reference:** after a failing Run, Visualize shows the first place where
  your code and the reference differ: a variable, the number of calls, or the returned value.
- **More Iso views:** trees, graphs, heaps and linked lists (35 topics); grids and boards again,
  with low walls, labels on the tiles and the path as a ribbon; and recursion, where the call
  stack becomes a tower of frames beside the call tree.
- **Complexity as blocks:** under the estimate's chart, your code's measured work at each size
  is shown as columns of tiles, with the reference beside it.
- **Practice frames:** quiz questions in Foundations and Searching show the step of the lesson
  they are about.
- **Home and Progress:** Continue shows the step on the input you were using; the mastery map
  gains an Iso view; the review queue is shown as tiles and focus sessions as chips.

### Changed
- Starting KataBox while it is already running brings the open window forward instead of
  starting a second copy.
- Learn's tiles and the Iso views' edges are drawn by the shared stage package (its new edge
  primitive, tile and React adapter); they look the same as before.

## [1.0.0-beta.3] - 2026-11-29

A new look, shared with KataBox Arch: the **Stage** visual language (ADR 0042). Layouts stay
where they were; the skin and the visualizations change.

### Added
- **Three themes:** Paper (light, the default), Ink (the new dark theme) and Blueprint, plus
  Paper and Ink in high contrast. Settings → Appearance shows them as small previews; a theme
  saved as Light or Dark opens as Paper or Ink.
- **Motion → Off** stops looping thumbnails and auto-play too; **Visualizations** chooses 2D,
  Iso, or the view you last used on each topic.
- **Learn scenes in the stage style:** outlined tiles with one colour family per role, the
  compared item lifted, ruled-out items faded, pointer tags, a step card with a tag (Start,
  Compare, Found…), counters that flash when they change, a segmented scrubber, and table
  topics drawn as sheet cards. Theory gets numbered steps, cost chips and pitfall callouts.
- **Iso view** for 14 topics (sorting bars, array searches and sorts, Towers of Hanoi), switched
  from the scene's header.
- **New Foundations lessons:** Big-O as "shapes of work" (one tile is one step; n doubles 1 → 8;
  times at a million items), recursion where the stack is the path, and bits as switches and
  towers.
- **Home:** Watch next cards play each topic's own steps (one at a time), solid numbered session
  steps, difficulty bars for Solved, and the path as a trail of tiles. **Learn:** Continue shows
  the topic's scene on your step; progress as segment strips. **Progress:** a mastery map and
  language monograms.
- **Library:** pattern pills and a quick-look panel on wide windows (statement, pattern lesson,
  Learn first, Open, Add to list). **Workspace:** constraints as chips, the pattern links to its
  lesson, and **Visualize** is its own tab: the pattern's lesson before you run, and your own
  trace of a failing test after.
- Solid, ink-outlined primary buttons, status shapes (✓, half ring, dashed ring) and new editor
  themes Paper and Ink.

### Changed
- The Big-O topic's six-curve chart is replaced by the shapes of work.
- Developers: the stage renderer is vendored into `packages/stage` from `katabox-stage`;
  `pnpm versions:check` also verifies it.

## [1.0.0-beta.2] - 2026-11-22

The first public release. The Windows installers are unsigned for now (see the release
notes).

### Added
- A new **Home**: today's session (continue, daily problem, daily kata, the next step on
  your path, with time estimates and **Start session**), this week, solved rings, **Your
  path** as a track of Learn topics, **Watch next**, and compact Reviews, Study plan and
  Rusty cards.
- A new app icon ("Kata Box") with sharper small sizes, and new installer artwork.
- A short **startup animation** while KataBox opens. It plays in full only on the first
  start after an install or update; Settings → Appearance → **Startup animation** can
  make it play every time or never.
- The window reopens where it was, at the same size, and maximised if it was. If its
  screen is gone, it opens centred on the main screen. Settings → Appearance → **Reset
  window size and position**.
- **Progress** in tabs: Overview, By pattern, By topic (now with the Learn topics viewed
  per subject) and History.
- **Settings** in sections: Appearance, Editor, Practice, Languages and runtimes, Learn,
  Data and About, with **Search settings**.
  - The Learn section adds the animation speed.
  - Every tab and section can be linked to, and the last one used opens next time.
- The command palette opens each Progress tab and Settings section ("Progress: By
  pattern", "Settings: Editor").
- **Problem packs:** import `.kbpack` problem sets (Settings → Packs) after a preview that
  shows what the pack is; every file is checked (names, types, sizes, hashes, metadata,
  text) and pack code only runs in the sandbox. Packs are marked everywhere, stay out of
  daily and next problem unless you opt in, update only to newer versions, and uninstall
  cleanly. `kb-pack pack` makes them.
- **Debugger auto-play:** step automatically at 0.5×, 1× or 2×, so the Visualize tab
  plays like an animation.
- **Polish:** the workspace's tab lists have accessible names; Learn code samples no
  longer have lines over 80 columns.
- **Portuguese (Brazil) interface:** every screen in Português (Brasil), chosen in
  Settings → Appearance, the command palette or the welcome screen. Problems and Learn
  stay in English or Spanish (your choice, English by default).
- **Problem editor:** make pack problems in a form (Settings → Packs → Show the problem
  editor): signature with the starter code, statement, hints and editorial in English
  and Spanish with a preview, tests with the visual builders, one reference. Drafts save
  as you type with issues shown by field; check the reference in the sandbox and export
  a pack that is verified like an import. Pack problems now need one reference solution.
- **Classroom mode:** a pack can carry an assignment (due date, problems, languages, an
  optional time limit, hints on or off). Students start it on the new Classroom page;
  while it runs its rules are enforced, and the results file they export lists exactly
  what it holds and carries a hash chain that shows casual edits. Teachers import results
  files, see a student × problem table and export a CSV safe to open in a spreadsheet.
  Offline and account-free, so not cheat-proof (docs/classroom.md, also ES and pt-BR).
- **Focus sessions:** work and break periods on the wall clock, a top-bar chip with Stop,
  a notice when the phase changes, and what each session achieved on Progress.
- **Automatic backups:** an export to a folder you choose, every few days and optionally
  on exit; the newest ones are kept and KataBox deletes only its own backup files.
- **Visual test builders:** build custom-test values as a tree, rows, a grid or a graph
  (JSON stays in sync), and **Check inputs** against the problem's constraints without
  running code.
- **Stress test:** a results-pane tab that runs your solution against your own brute force
  on many small inputs in the sandbox (from the problem's generator, or random values
  without Python) until they disagree, then lets you debug, shrink or keep that input.
  Brute forces are kept per problem and language and travel with an export.
- **Reading code:** 70 short exercises in Python and TypeScript on Learn home: "what does
  this print?" (loops, strings, references, recursion, scope) and complexity (loops,
  recursion, data structures). Every answer is checked by running the code when the app
  is built; progress travels with an export.
- **Fix the bug:** 24 new problems that start with buggy code (an off-by-one, a memo key,
  Dijkstra finalising too early, recursion too deep…). A **Fix** badge, a Library
  **Kind** filter and **Reset to the buggy code**; the daily problem and next problem
  leave them out.
- **Follow-ups:** 40 harder variants of 30 problems (many queries, negative values, huge
  inputs, an extra rule), opened once the base problem is solved, each with its own
  tests and solutions.
- **Kata drills:** re-solve solved problems from memory against the clock. A daily kata
  of three problems (leaning towards the rusty ones) or a set from a pattern or a list;
  the editor starts empty and help stays locked until the kata ends. Personal bests,
  a kata streak and recent katas on Progress → Katas, and a **Rusty** card on Home.
  Katas never change submissions, reviews or the daily problem.

- **Skill rating** per pattern and overall, estimated from your solves (difficulty,
  submits, time), with a trend line on Progress. It nudges the daily problem towards
  weaker patterns and lets "Next problem" skip easy problems you have outgrown.
- **Study plans:** a goal, a number of weeks and minutes a day become a day-by-day plan
  of Learn topics, problems, reviews and katas, with Done / Skip / Later, a Home card,
  and **Export to calendar** (`.ics`).

- **Mistake journal:** failed submissions are tagged automatically (wrong answer, time
  or memory limit, the kind of runtime error, edge cases found in the failing input,
  "found by the shrinker"); change the tags and add a note. **Your common mistakes** on
  Progress → Mistakes.
- **Reflections:** after Accepted, an optional "why it works" and a complexity pick,
  shown again in Notes, review mode and katas.

- **Snippets:** your own code per language, inserted with `/snip` in the editor or from
  the command palette (Settings → Editor → Snippets).
- **Compare submissions** side by side in the Submissions tab.
- **Search everything** (Ctrl+Shift+P): problems, Learn topics, snippets, settings and
  the user guide, which is now also inside the app (**Help**).

### Changed
- Exports are now format `katabox-export/v2`, which carries the new kinds of records
  added above. Files exported by 1.0.0-beta.1 (`v1`) still import.
- **Content pack 1.0.1:** the catalogue has 273 problem packages (233 problems and 40
  follow-ups), 118 Learn topics, 8 reading sets and 3 learning paths.
  - Two Sum has a new statement and new examples in KataBox's own setting (a shop's
    ledger); the task, its tests and your history are unchanged.
  - Two follow-ups test their harder idea at full size: "Recent Pages" (least frequently
    used) now has a cache of 50 000 pages, and "Typo Distance: Close Enough?" takes words
    of up to 10⁵ letters, so the full table no longer fits in the time limit.
- `SECURITY.md`: vulnerabilities are reported through GitHub's private vulnerability
  reporting.

### Fixed
- The command palette now finds a command typed exactly as its label, punctuation
  included ("Theme: Dark"), and ignores accents.

## [1.0.0-beta.1] - 2026-11-15

The first release. Everything below is new.

### Practice

- 209 original problems: 150 function problems, 35 program problems that read standard
  input and write standard output, and 24 SQL problems (SQLite). 68 easy, 90 medium and
  51 hard.
- 27 patterns, ordered as a track from fundamentals to SQL, with a pattern map on the
  Progress page.
- Run checks your code on the public tests and your own custom tests; Submit judges it
  against the public and hidden tests.
- Fair time limits per language, scaled to your machine by a short calibration
  benchmark.
- Three hint tiers per problem. The editorial unlocks once you solve the problem or after
  three unsuccessful submissions.
- Linked lists and binary trees (`ListNode`, `TreeNode`) as input and output types in
  every language.
- Program problems check output by tokens or lines, and show the first differing token
  or line next to the expected output.
- SQL problems with a Tables tab, tests shown as tables, and wrong rows shown next to the
  expected ones.
- Daily problem with a streak, spaced-repetition reviews, and a "next problem"
  suggestion after an Accepted submission.
- Personal lists, with drag-and-drop or keyboard reordering.
- Timed mock interviews (30, 45 or 60 minutes, two unseen problems) with hints, the
  editorial and past submissions locked, and a scorecard at the end.
- "Solve in…" another language, with your earlier solution beside the new one.
- Progress page: solved by difficulty, language and topic, a 12-month activity heatmap,
  the review queue and interview history.
- Complexity profiler: 95 problems can estimate your solution's time complexity from
  runs at growing input sizes, shown next to the reference. The result is always marked
  "Estimated".
- Failing-test shrinker: "Find a smaller failing input" reduces a failing visible test
  to a smaller one that still fails, then lets you debug it or keep it as a custom test.
- Welcome flow on first start: install a language, an optional three-problem placement,
  and a short tour of Run, Submit, hints and the debugger.
- Export and import of all your progress as one JSON file (`katabox-export/v1`). Import
  shows a preview and merges, keeping the newer record.

### Learn

- A Learn section with 118 animated topics in 14 subjects, from sorting and searching to
  graphs, dynamic programming, strings and databases.
- Three learning paths: "Start here", "Interview essentials" and "Graph master".
- Each topic has an animation you can play, pause and step through, its theory, sample
  code in Python and TypeScript that follows the animation line by line, and a quiz.
- Try your own input on each topic, within the topic's limits.
- Links between Learn topics and practice problems, and an optional "Review a topic"
  card on Home.

### Editor and debugging

- Code editor (CodeMirror) with default, VS Code, Vim and Emacs keymaps, font size, tab
  width and four colour themes.
- Language servers for diagnostics and completion: basedpyright (Python),
  typescript-language-server (JavaScript/TypeScript) and rust-analyzer (Rust). They
  never run your code.
- Drafts and notes saved automatically; snapshots with their verdicts, side-by-side
  comparison and restore.
- Focus mode (Ctrl+Shift+F), Run (Ctrl+') and Submit (Ctrl+Enter).
- Command palette (Ctrl+K) for pages, problems, theme and language.
- Replay debugger for Python and JavaScript/TypeScript: breakpoints, stepping forward and
  back, variables, watches and a console. Every step is an ordinary sandboxed run.
- "Debug this case" on a failing test.
- Visualize tab in the debugger: arrays with pointers, grids, linked lists, trees and
  graphs drawn from your variables.
- Program problems can be debugged in Python and TypeScript.

### Languages

- Python, JavaScript/TypeScript, PHP and Rust for function and program problems; SQL
  (SQLite) for SQL problems.
- JavaScript/TypeScript is one language: the TypeScript file can be edited as plain
  JavaScript with a per-problem toggle.
- Runtimes and language servers are downloaded on demand, from pinned URLs checked by
  size and SHA-256, and can be uninstalled per language.
- Solutions use each language's standard library only.

### Privacy and security

- Works offline after the first language download. The network is used only to download
  runtimes and language servers, from a fixed list of HTTPS hosts.
- No telemetry and no account.
- Your code runs in an OS sandbox (Windows AppContainer and Job Object) with no network,
  no access to your files, and capped CPU time, memory and output.
- SQL queries run read-only in an in-memory SQLite database with strict limits.
- "Copy diagnostics" in Settings copies the app version, OS, runtime versions and recent
  error codes, with no code and no personal data.
- Your data stays on your machine: `user.db` in `%APPDATA%\dev.katabox.app`; the sandbox,
  runtimes and caches in `%LOCALAPPDATA%\dev.katabox.app`.
- Code is MIT OR Apache-2.0; problems and Learn content are CC BY-SA 4.0.

### Accessibility

- English and Spanish interface, problems and Learn content.
- Keyboard use throughout, with a visible focus ring, a "Skip to main content" link and
  page landmarks.
- Light, dark and system themes, plus a high-contrast option. Colours meet WCAG AA, and
  verdicts, difficulty and status always come with an icon or a label.
- A "Reduce motion" setting that also applies to Learn animations.
- Screen-reader labels on the activity heatmap, the Learn scenes and the output diffs.
- A keyboard-shortcuts dialog, opened with F1, from the command palette or with the
  keyboard button in the top bar.

### Installers

- Windows 10/11 (x64) installers: an NSIS installer (per-user, no administrator rights)
  and MSI packages in English and Spanish (per-machine, for managed machines).
- The installer installs WebView2 silently if it is missing.
- Uninstalling removes the sandbox's Windows profile and folder permissions. Your data is
  kept unless you tick "Delete the application data" (NSIS).
- An About page with the app version, the content pack version and date, licences and
  third-party notices.
- A "What's new" dialog after an upgrade.

[Unreleased]: https://github.com/kaspal/katabox/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/kaspal/katabox/compare/v1.0.0-beta.5...v1.0.0
[1.0.0-beta.5]: https://github.com/kaspal/katabox/compare/v1.0.0-beta.3...v1.0.0-beta.5
[1.0.0-beta.3]: https://github.com/kaspal/katabox/compare/v1.0.0-beta.2...v1.0.0-beta.3
[1.0.0-beta.2]: https://github.com/kaspal/katabox/compare/v1.0.0-beta.1...v1.0.0-beta.2
[1.0.0-beta.1]: https://github.com/kaspal/katabox/releases/tag/v1.0.0-beta.1
