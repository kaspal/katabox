# 43. Debugging the reference solution

Date: 2026-11-29 · Status: proposed (feat/debug-reference; design approved by the maintainer on 2026-11-28)

## Context
The Stage redesign (ADR 0042) asked the workspace's Visualize tab to show the reference solution on an example
before you run, and to stop at the first place where your code and the reference disagree on a failing test. Both
need a trace of the reference. The judge already runs the reference in the sandbox (custom tests, the shrinker), but
nothing could debug it: the debugger (ADR 0022) only replayed the user's code.

## Decision
- A kb-app command `debug_reference(problem, language, input)` opens an ordinary debug session on the problem's
  reference solution in that language: the source comes from content.db (`reference_solutions`, as the judge reads
  it), and the session runs through **the same sandboxed debug harness and session code** as `debug_start` (same
  limits, output budget, timeouts, replay, no network). The runner is not changed.
- It pauses at the reference's first body line (the line after the solution function's declaration); when there is
  none (a program's script), at its first step. Navigation (continue, step, step back) is the normal debugger's.
- The source never leaves kb-app: a reference session shows stops (line numbers and variables), and refuses console
  evaluation and watches, because both run expressions that could read the file.
- Locked like the editorial and solutions during a mock interview, a kata or an assignment without hints.
- Errors: `reference_unavailable` (no reference in that language, e.g. a pack problem), `debug_unsupported` (a language
  the debugger does not support, or an SQL problem). The command takes the test's input, like `debug_start`, so the UI
  can pass a public test or the failing test it already shows.

## Consequences
- The Visualize tab can draw the reference's stops with the existing visualizer (D2) and compare your stops with the
  reference's on a failing test (D3), with no new execution path.
- Stops reveal the reference's variables and line numbers; that is the feature's purpose, only on demand, and never
  during an interview, kata or locked assignment.
