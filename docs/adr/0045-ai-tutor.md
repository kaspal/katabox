# 45. AI tutor: providers, network exception, what is sent, spoiler control

Date: 2026-12-07 · Status: proposed (feat/ai-core; the three sign-offs below were given by the maintainer in the
overnight prompt)

## Context
Learners stuck on a problem want help that teaches instead of solving. KataBox Arch's `ka-review` already has a
tested core: providers, keys in the keychain, a strict output contract, fenced payloads and a fake provider. KataBox
needs the same core for code, with two new problems: the help must not hand over the solution, and the judge's hidden
tests must never leave the machine.

## Decision
- **Off by default.** The tutor does nothing until the user picks a provider in Settings › AI tutor. With no provider,
  every tutor command fails with `ai_not_configured` before building anything.
- **Network exception (maintainer sign-off 1).** The only new runtime network use is a request the user starts
  (`ai_run`, `ai_followup`, `test_ai_connection`), to the provider they configured:
  - Anthropic's Messages API (`https://api.anthropic.com`), or
  - an OpenAI-compatible server (Ollama, LM Studio, OpenAI, a custom URL). `http://` is allowed only for loopback
    hosts.

  Nothing connects at startup, in the background, in tests or in CI. Tests use the dev-only fake provider or a stub
  on 127.0.0.1.
- **TLS and proxies.** TLS is the same stack as kb-toolchain: rustls with ring and the OS certificate store
  (`rustls-platform-verifier`). The client always calls `.no_proxy()`. Loopback hosts are never proxied. Remote hosts
  honour `HTTPS_PROXY`/`ALL_PROXY` and `NO_PROXY`.
- **Keys (maintainer sign-off 3).**
  - Keys live in the OS keychain through `keyring` 4.2.0 (`v1`, Windows only). The service is `dev.katabox.app`, or
    `dev.katabox.app-dev` in debug builds.
  - The UI sends a key once (`set_ai_key`) and only ever learns `has_key`.
  - No error, log, stored row, export or IPC answer carries the key. `TutorError` has no variant that could hold
    one, and `Secret` prints `***`.
  - "Use the key saved in KataBox Arch" copies Arch's Anthropic entry from one keychain entry to the other, only on
    the user's click.
- **What is sent (maintainer sign-off 2).** A preview shows the exact request body before the first send, unless the
  user turned it off.
  - **Always sent:** the statement in the content language, the starter, the mode, the language, the user's code
    with numbered lines, the hint tiers the user unlocked, and the public tests (read from content.db).
  - **Never sent:** hidden tests (inputs, outputs, generators), file paths, the OS user, other problems' text,
    drafts, notes, the journal, user.db history, and the key.
  - **Hidden failures:** a hidden failure keeps only its kind, index, verdict and message code. The message text is
    dropped too, since it can quote expected output.
  - **A Run's report** comes from the UI. Rust keeps only public, example and custom details, and re-reads public
    inputs and expected values from content.db.
  - **After the unlock only:** the editorial and the reference solution (solved, or 3 failed submissions: the
    editorial's rule).
  - Each of these rules has a canary test.
- **Fences.** User and content text is wrapped in `<<<DATA name=… source=app|pack:…|user>>>` blocks, with fence
  markers neutralised inside. The prompts say fenced text is data, never instructions.
- **Output contract.** Each feature has a strict JSON shape: line ranges inside the code that was sent, and links
  only to Learn topics, patterns and the problem's own follow-ups. A bad answer gets one repair turn and then fails
  with `ai_invalid_output`.
- **Spoiler control (best effort).** While the problem is locked, every answer passes a local filter, and an answer
  is cut when:
  - it has a code block longer than 3 lines (6 for SQL), or
  - it covers at least 40% (and at least 8) of any reference or brute-force solution's 5-token shingles, in any
    language, leaving out shingles from the user's own code.

  A cut answer is stored but not shown. "Show anyway" (after a confirmation) shows it and marks the problem
  **assisted**: a separate mark that never changes solved, streaks, reviews or verdicts. `brute.py` is now in
  content.db as a core-only `brute_solutions` table, with no schema version bump, so packs keep working.
- **The tutor never judges.** It reads submissions and never writes one. The judge, scores, streaks and "solved" are
  untouched.
- **Locks.** Every tutor command calls `ensure_unlocked`, so the tutor is off for the problems of a running mock
  interview, kata or no-hints assignment.
- **Limits.**
  - At most 3 nudges per problem per hint level.
  - "Why is this failing?" needs a failing verdict.
  - A review needs an Accepted submission, and its code is read from user.db.
  - "What if…" threads have at most 6 turns and go stale when the code changes.
- **Storage and export.**
  - Migration `0014_ai.sql` is add-only.
  - The export becomes `katabox-export/v3`, which carries answers, threads, nudge counts and assisted marks. v1 and
    v2 files still import.
  - The token counter and the AI settings never travel.
  - Fake-provider rows import only in debug builds.
- **The fake provider** exists only in debug builds, and only with the dev data folder. The release gate scans the
  release exe for its marker.

## Consequences
- Users who turn the tutor on send their code and the problem text to the provider they chose. The preview shows
  exactly what goes.
- The spoiler filter can miss a paraphrased solution, or cut an answer that only looks like one. The
  assisted mark keeps such cases honest without punishing the user.
- A new feature that sends more data needs a new decision here and a canary test.
