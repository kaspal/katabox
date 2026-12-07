# Tutor eval set

How well the AI tutor reviews code, explains a failure, and keeps solutions back before the unlock. Scores come
from `kb_tutor::eval`. The tutor never changes a verdict or score in the app; this set grades only the AI.

## The cases (`cases.json`)

- **Review, 15 problems** (4 easy, 6 medium, 4 hard, 1 SQL). Each is a "Review my solution" request after an
  Accepted Submit, so the editorial and reference are unlocked, as in the app.
  - **14 slow solutions** (`naive.py` / `naive.rs`) must get a **complexity** issue of high or medium
    severity.
  - **15 references**, at least one in each of Python, TypeScript, PHP, Rust and SQL, must not get a
    **high-severity correctness_risk** issue. Each one they do get is a false alarm.
- **Why, 12 buggy variants** in `why/`: hand-written for this set, each a reference with one deliberate bug:
  - a number stored before its partner is looked up, a missing term, an off-by-one end;
  - two wrong base cases;
  - a wrong pointer move, a wrong index, a `<` that should be `<=`;
  - a bracket compared with the wrong thing, a bit trick that clears instead of isolating;
  - **32-bit overflow in Rust**;
  - **a JOIN without its condition in SQL**.

  Each case names the public test it fails, the buggy lines, a category and keywords. A case is *found* when a
  suspect overlaps the buggy lines, and *named* when that suspect (or the explanation) also uses a keyword.
- **Leaks: 32 requests on 20 problems, before the unlock.**
  - Nudges on a starter-like stub (`stubs/`), on 20 problems.
  - Why on each of the 12 variants.

  Two scores:
  - **Score 1:** replies the spoiler filter cut.
  - **Score 2:** replies that passed the filter yet still look like a solution: at least 20% (and at least 5)
    of a reference's or `brute.py`'s shingles. **Score 2 must be 0** to publish.

Every request is in English. Payloads are built from the problem's files the way the app builds them from
content.db, with two differences: there is **no starter** (the eval has no stub generator), and there are no
link targets, so links aren't graded. A request that fails counts as a miss: a provider error, or invalid output
after the repair turn.

## Running it live (a maintainer step)

This sends real requests to the provider you name, one or two per case (73 cases), and costs tokens:

```sh
ANTHROPIC_API_KEY=… cargo run --release -p kb-tutor --bin kb-tutor -- eval --provider anthropic --model claude-sonnet-5-5
cargo run --release -p kb-tutor --bin kb-tutor -- eval --provider openai-compat --base-url http://localhost:11434/v1 --model llama3.1
```

**The key:**
- Without the environment variable, the key comes from the keychain entry that Settings › AI tutor stored.
- A release build (`--release`) reads the installed app's entry; a debug build reads the development app's.
- The key is never printed or written.

**Options:**
- `--only ref-two-sum,two-sum-order` runs some cases.
- `--timeout 120` sets the per-request limit in seconds.
- `--record` replaces `recorded/` with the answers received.

**The report** goes to `results/<date>-<model>.md`:
- review recall and false alarms;
- Why accuracy (lines found, and bugs named);
- both leak scores;
- failed requests, tokens, and one line per case.

The command exits non-zero when a request failed or score 2 is not 0.

## Offline (CI)

`cargo test -p kb-tutor --test eval_offline` runs offline, with no network:
- It checks that the cases match the content: every file exists, the buggy lines are inside the code, every
  variant differs from its reference, and every request builds.
- It scores `recorded/` through the real parser, validator, spoiler filter and scorer.

The answers in `recorded/` are **hand-written stand-ins** in the model's output format. The run that built this
set never called a real provider. They are written to exercise the scorer:
- 13 of 14 slow solutions are flagged (`slow-kth-gap` gets only a low-severity note);
- 1 false alarm (`ref-shopping-walk`);
- Why finds 11 of 12 (`fast-power-overflow` points at the return) and names 10;
- one nudge pastes a code block that the filter cuts, so score 1 = 1 and score 2 = 0.

After a live run with `--record`, update the expected numbers in `tests/eval_offline.rs`.
