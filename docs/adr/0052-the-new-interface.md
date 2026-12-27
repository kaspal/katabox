# 52. The new interface: side menu, picture first, one set of parts

Date: 2026-12-27 · Status: proposed (feat/ui-frame to feat/ui-finish)

The number 0051 is left free: the planning notes reserve it.

## Context
Every feature worked, but each part of the app had grown its own page, its own boxes and
its own way to hide things. The Learn scenes (ADR 0049) were the best part of KataBox and
could be seen only inside a lesson. The maintainer approved mockups for every main page.
The list of features stays the same: nothing was dropped, some things moved.

## Decision

### The frame
- A menu at the left with a picture and a word for each place: Home, Learn, Problems,
  Practice, Progress, and at the bottom Search and Settings. There is no bar at the top.
  Below 1120 px of width the words go and the names are tooltips; below 700 px of height the
  rows get lower. The focus and interview timers sit in the menu.
- New page `/practice`: kata, mock interview, getting rusty, reviews, focus timer, study
  plan and classroom. **Every old address still works** (`/library`, `/kata`, `/interview`,
  `/classroom`, `/help`, the tabs, the lessons, the problems, `katabox://` links).
- A page fills the window up to 1840 px and is centred after that; running text keeps a
  readable width. **One scrollbar at a time**, and the window never scrolls. The solve
  page and a lesson never scroll as a page (a lesson stacks below 900 px).

### The look
- Surfaces, corners, control sizes and shadows are tokens in `styles/tokens.css`, with own
  values for Paper, Ink, Blueprint and both high-contrast themes. Where a shadow cannot
  separate two surfaces (Blueprint, high contrast) there are real borders.
- One blue main action in view (Home has two: the large picture's and today's). Text is at
  least 13 px outside code and scenes. No texts in capitals, nothing cut in tabs or
  buttons. Targets are 32 px at least, 40 px for main actions.
- `components/parts.tsx` has the shared parts: page and header, card, side box, chip,
  segmented switch, row, mark, empty state, progress strip and picture card. **A page uses
  these, not its own copy.**

### Pictures
- Learn, All topics, Home and the lesson's topic list show each topic's **own scene**, a
  still by default. `learn/thumb/Showcase` plays a scene once when the page opens and again
  under the pointer, on focus or when chosen. **At most one scene moves**: a small picture
  that starts holds the large one. Reduced motion and "Off" show the last picture.
- The scenes load lazily (`LazyShowcase`), so the Learn engine is not in the first chunk.
- **A problem's first example** is drawn from its public test (`problems/example.ts`) with
  the visualizer's own models. It never runs code. What has no drawing (single numbers,
  maps, long texts, program input, tables) is shown as text or a table.
- **A failed test** shows the expected answer above yours with the differing places
  marked, built only from the judge's report. A hidden test shows no more than before.

### Solving
- Three layouts replace the pane buttons and the separate wide view: **Text and code**,
  **Code and picture** (the visualizer at full height; Ctrl+Shift+E), **Only code**. Each
  keeps its own sizes in `workspace.layout`; older saved sizes are read and converted.
- Changing the layout never restarts a run or a debug session, and keeps the cursor, the
  scroll position and the undo history: the editor is moved, not made again.
- "See what your code did" opens the ordinary replay (ADR 0022) of the failing test in Code
  and picture. No debugger rule changed.
- The locks of interviews, katas, reviews and assignments are still decided in kb-app; the
  layouts are tested with each.

### Progress: the map
- Overview is a map: 14 places on 14 islands, one building per topic. Its state is
  *solved*, *getting rusty* (on the kata's Rusty list), *watched*, *next* or *to come*.
  Colours always come with a sign and a word.
- It is drawn with the stage's canvas package without a change to it: a box and `camera()`
  for the click areas. The list of places beside it does the same with the keyboard.
- "Watch it grow" replays the days topics were first watched. That needs a date, so the UI
  writes `learn.watched_on` (topic to local day; exported with the other `learn.`
  settings). Topics watched before that count from the start.

### What the backend got
- The command `learn_states` (a topic's state from its problems and the Rusty rule).
- The setting `learn.watched_on`. No migration. Small machine-only settings of the page:
  `progress.map_seen`, `progress.map_view`.

## What this replaces
- **ADR 0012:** the shell with a rail and a top bar, the library's table, and two themes as
  the only token sets. Routing, state, i18n and the accessibility rules stay.
- **ADR 0013:** the fixed three panes and their buttons, and the shape of
  `workspace.layout`. Where state lives, when it is saved, locks and history stay.
- **ADR 0032:** Settings' sections as plain tabs and the number of Progress tabs. Window
  memory and palette matching stay.
- **ADR 0041:** the Home's layout, its rings, the window of seven steps and the drawings per
  subject family. The session's and the path's rules, the icon and the splash stay.
- **ADR 0027's** wide view is now the layout Code and picture.

## Consequences
- A new page starts from `components/parts.tsx` and the tokens; a new colour needs all five
  themes and passes the contrast test.
- More scenes are drawn on more pages, so start-up and page speed are measured in the
  release build when they change.
- The lesson checks (ADR 0050) and the layout check (ADR 0049) are unchanged.
