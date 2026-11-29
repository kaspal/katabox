# CLAUDE.md

Guidance for Claude (and any AI pair) working in this repo. Read it at the start of every session.

## What KataBox is

A free, open-source, offline desktop app for coding practice (LeetCode/HackerRank style) on Windows and Linux. Users solve problems in Python, JavaScript/TypeScript, PHP and Rust; code runs locally in an OS sandbox and is judged against public and hidden tests. The full plan lives in the "KataBox — Desktop Coding Practice Platform: Build Plan" doc; decisions are summarized in `docs/adr/`.

## Layout

| Path | What it is |
| --- | --- |
| `apps/desktop/` | Tauri 2 app. `src/` = React 19 + TypeScript UI (ADR 0012: `app/` shell, router, palette; `pages/`; `workspace/` editor, problem and results panes (ADR 0013), `workspace/debug/` debugger panels (ADR 0022), `workspace/debug/visualize/` the Visualize tab (ADR 0027); `learn/` the Learn section: engine, scenes, tracers, pages (ADR 0029); `practice/home/` the Home's session, path, week and Watch next (pure rules + hooks; ADR 0041); `splash/` the startup splash page, a second Vite entry with `apps/desktop/splash.html` (static, no React or IPC; ADR 0041); `components/ui/` shadcn; `lib/api.ts` is the only door to the generated `bindings.ts`; `i18n/locales/`; `styles/tokens.css`; `smoke/` is a temporary dev-only screen), `src-tauri/` = thin Rust shell (commands and wiring only; ADR 0011; `windows/` installer hooks, `icons/katabox.svg` the icon source and `icons/katabox-small.svg` its 16-32 px variant; `splash.rs` the splash handover; ADR 0021, 0041) |
| `packages/stage` | The shared stage renderer (github.com/kaspal/katabox-stage), vendored at the commit in `VERSION` by `scripts/sync-stage.mjs`; never edited here (ADR 0042) |
| `crates/kb-app` | App service behind the Tauri commands: state, sandbox root, Run/Submit, typed `AppError` (ADR 0011); `practice.rs`: reviews, daily problem, streak, pattern map, next problem, lists (ADR 0019); `interview.rs`, `transfer.rs` (ADR 0020); `debug.rs`: debugger sessions and navigation (ADR 0022); `window.rs`: where the window reopens (pure rules; `src-tauri/src/window_state.rs` applies them; ADR 0032) |
| `crates/kb-core` | Domain types (Language, Difficulty, Verdict, Limits, TestResult, the judge Report). No I/O |
| `crates/kb-judge` | Checkers, harness/stub codegen (minijinja), and the judge: Python, TypeScript, PHP, Rust (ADR 0008, 0009); per-language time limits and the machine calibration benchmark (ADR 0017); `debug.rs`: replay debugger runs (ADR 0022); `profile.rs` + `complexity.rs`: complexity profiler runs and fit (ADR 0024) |
| `crates/kb-runner` | Sandboxed execution. **Security-critical** |
| `crates/kb-store` | SQLite via sqlx (runtime queries only): `content.db` (read-only, FTS5, tests zstd-compressed per ADR 0018) + `user.db` (WAL, migrations in `migrations/`; ADR 0010) |
| `crates/kb-toolchain` | Installs languages (runtimes + language servers) into the sandbox root: compiled-in `manifest.toml` (the only place pins live), safe downloader and extractor, receipts; `kb-toolchain` CLI (ADR 0015). **Download verification lives here** |
| `crates/kb-bridge` | Language servers over stdio, outside the sandbox: sessions, message policy, virtual project per problem (ADR 0014). DAP later |
| `crates/kb-pack` | `kb-pack validate [--run]`, `generate`, `profile` and `build` (content.db) CLI for problem packages; `--run` runs every problem script in the sandbox (ADR 0016) and judges speed per language (ADR 0017); `profile` records complexity-profile inputs and reference times (ADR 0024) |
| `content/problems/` | Problem packages (CC BY-SA 4.0) |
| `content/learn/` | Learn topics (ADR 0029): `subjects.toml`, `paths.toml` (learning paths), then `<subject>/<topic>/` with `topic.toml`, theory EN/ES, `sample.py` + `sample.ts` with `@step` markers, `quiz.json`, generated `cases.json` |
| `languages/` | Per-language runtime definitions (`language.toml`, with the `[time]` factor and startup allowance of ADR 0017) and harness templates |

## Commands

```sh
scripts/fetch-toolchains.sh # Linux: Python + JS/TS into target/katabox via `kb-toolchain install` (.ps1 on Windows: every language; -NoLanguageServers for runtimes only)
cargo run -p kb-toolchain -- list            # what is installed in the dev root (install/uninstall LANG; --root DIR)
KB_REAL_PINS=1 cargo test -p kb-toolchain --release --test real_pins -- --nocapture  # download and check every pin (network; required before changing manifest.toml)
cargo test                       # library crates (default-members); Linux needs libseccomp-dev
cargo deny check licenses        # license check (hakoniwa is an approved LGPL exception)
kb-sandbox probe                 # Linux: what this kernel supports (cargo run -p kb-runner --bin kb-sandbox -- probe)
cargo clippy --all-targets -- -D warnings
cargo fmt --all
cargo run -p kb-pack -- validate # validate every problem, with each problem's compressed test size (budget 512 KB; --run: machine factor, then sandbox checks: validator, reference speed per language, 500-seed stress vs brute.py, naive.py TLE, naive.rs needs ≥ 1.5× the Rust CPU cap (ratio printed); `--run --problems a,b` or `--from FILE` checks only those problems; Windows)
cargo run -p kb-pack -- generate content/problems/<id> --size max --seeds 1,2  # write hidden tests from gen.py (sandbox; committed)
cargo run --release -p kb-pack -- profile content/problems/<id>  # complexity profile: input hashes + reference times in every language into profile/reference.json (sandbox; committed; ADR 0024)
cargo run --release -p kb-pack -- profile --inputs  # regenerate the gitignored profile input caches from gen.py and verify their hashes (sandbox; the build packs profiles only from these)
cargo test -p kb-judge --release --test complexity_windows -- --nocapture  # profiler calibration set (28 known solutions; prints the hit rate, needs ≥ 85%)
cargo run -p kb-pack -- validate --learn --run  # Learn topics only: structure, then both samples on every case in the sandbox (ADR 0029); --topics a,b or --subject s limits the sandbox part (unknown ids fail)
pnpm learn:cases                 # regenerate content/learn/*/*/cases.json from the tracers (Vitest fails when stale)
cargo test -p kb-pack --test learn_samples_windows -- --nocapture  # Learn samples vs tracers in the sandbox (Windows; KB_LEARN_TOPICS=a,b to scope)
cargo run -p kb-pack -- build    # validate, then compile content/problems into target/content.db (--out FILE) and content/learn
cargo run -p kb-pack -- new <id> [--mode function|program|sql]  # scaffold a problem package with TODO(kb-pack) markers (validate refuses them); new-topic SUBJECT ID for Learn; preview PROBLEM_DIR renders statements to target/preview (docs/contributing-content.md)
cargo run -p kb-judge -- run two-sum --lang <python|typescript|php|rust> <file>  # judge a file (Windows; --public, --json)
cargo test -p kb-judge --test debug_windows -- --nocapture  # debugger e2e in the sandbox (prints the replay timings; debug_js_windows for JS/TS)
cargo test -p kb-judge --release --test visualize_windows -- --nocapture  # visualizer snapshots, Python + TS: shapes, identity, caps, no user code, cost per stop (ADR 0027)
cargo test -p kb-judge --test nodes_windows -- --nocapture  # ListNode / TreeNode round trips and cycle guards in every language (Windows; ADR 0025)
cargo test -p kb-judge --test calibration_windows -- --nocapture  # calibration benchmark (prints this machine's rounds; re-measure the reference times when it or a runtime pin changes)
cargo test -p kb-bridge          # language servers: fake-server lifecycle; real basedpyright, typescript-language-server, rust-analyzer on Windows (needs the .ps1 fetch)
pnpm install && pnpm build       # UI build (tsc + vite)
pnpm test                        # UI tests (Vitest + Testing Library; includes token contrast and en/es/pt-BR key parity)
pnpm licenses:check              # npm license allow-list (scripts/check-npm-licenses.mjs; mirrors deny.toml)
pnpm versions:check              # app version equal in Cargo.toml / package.json / tauri.conf.json, Cargo.lock refreshed, MSI version per the rule in docs/packaging.md
node scripts/sync-stage.mjs <commit>  # vendor katabox-stage (../katabox-stage) at a commit into packages/stage; pnpm stage:check (also run by versions:check) verifies VERSION
pnpm dev                         # run the desktop app (needs WebView2 / WebKitGTK 4.1); debug builds use <identifier>-dev data folders ("DEV DATA" badge) and target/katabox as sandbox root, or KATABOX_SANDBOX_ROOT
cargo check -p katabox-desktop   # desktop shell (needs WebKitGTK on Linux); build.rs builds resources/content.db
cargo run -p katabox-desktop --features bindings --bin export-bindings  # regenerate apps/desktop/src/bindings.ts after changing a command or IPC type
pnpm notices                     # third-party notices into src-tauri/resources (release builds refuse the placeholder)
pnpm tauri icon src-tauri/icons/katabox.svg  # every icon size from the master (run in apps/desktop; delete the android/ and ios/ folders it adds), then:
pnpm icon-small                  # icon.ico's 16/24/32 layers and 32x32.png from icons/katabox-small.svg (scripts/lib/svg-raster.mjs; reads the ICO back)
pnpm installer-art               # NSIS sidebar/header BMPs from icons/katabox.svg (committed; re-run after changing the icon)
pnpm release:build -- --bundles nsis,msi  # Windows installers into target/release/bundle (notices first; docs/release-checklist.md)
```

## Rules

- Small PRs, one concern each, with tests. CI must be green before merge; the maintainer reviews every PR.
- **Never change `crates/kb-runner` sandbox code, toolchain download verification, or the CSP in `tauri.conf.json` without the maintainer's explicit sign-off in the PR description.**
- Business logic goes in `crates/`, never in `src-tauri` or React components.
- The UI never touches the file system or spawns processes; it calls typed Tauri commands through the generated `bindings.ts` (never `invoke` with strings). Commands return `Result<T, AppError>` with a stable error code (ADR 0011).
- No network access at runtime except toolchain, pack and update downloads.
- No telemetry, ever.
- Pins (URL, size, SHA-256) change only in `crates/kb-toolchain/manifest.toml`, and only after the real-pins test downloaded and matched them. Installs never execute anything (no npm, no installers) and keep ADR 0015's rules: allow-listed HTTPS hosts and redirects, verify before extract, whole-folder promotion, receipt last.
- Language servers (ADR 0014) run outside the sandbox and **never execute user code**: no build scripts, proc-macros, `cargo check`, interpreters, type acquisition or commands. rust-analyzer never invokes cargo; never add cargo to the bundled Rust toolchain. Server settings and the message policy live in `crates/kb-bridge` (`spec.rs`, `policy.rs`); loosening either needs the maintainer's sign-off.
- Every user-facing string goes through i18n in three UI languages (English, Spanish and Brazilian Portuguese; ADR 0040): add the key to `apps/desktop/src/i18n/locales/{en,es,pt-BR}.json` (keys are typed; the three-locale parity test in `lib/static.test.ts` checks that all three have the same keys, no empty value, and the same `{{placeholders}}` and `$t()` references as English). Content (problems, Learn theory, quizzes, reading items) stays English and Spanish; with the Portuguese UI the `content_lang` setting picks which. Show errors and judge messages by their stable codes (`errors.<code>`, `judge.verdict.<v>`, `judge.message.<code>`). Colors for verdicts, difficulty and status always come with an icon or label, and design tokens must keep the WCAG AA contrast test passing (ADR 0012).
- Workspace state (drafts, notes, snapshots with verdicts, layout and editor settings `workspace.layout`, `editor.keymap`, `editor.font_size`, `editor.language`) and its save rules are in ADR 0013; keep CodeMirror and other heavy code inside the lazy workspace route.
- New data in `user.db` only via a numbered migration: a new `crates/kb-store/migrations/NNNN_*.sql` added to `MIGRATIONS`. Never edit a released migration (ADR 0010).
- Time limits (ADR 0017): `time_limit_ms` in problem.toml is the base (Rust) limit; languages scale it by their `[time]` table in `language.toml`, and the app by the machine's calibration (0.5-3.0). kb-pack judges at 1.0. Changing a factor, startup allowance or the benchmark means re-running `validate --run` on every problem (and re-measuring the benchmark's reference times).
- Test data (ADR 0018): each problem's tests must stay within 512 KB compressed (`kb-pack validate` enforces it); keep max tests lean (small values, one max test when it suffices). Tests stay committed as JSON; the build never generates them.
- Complexity profiler (ADR 0024): problems with `naive.py` + `naive.rs` set `profile = true` and `profile_sizes`; gen.py takes an int size (`--n`); `kb-pack profile` writes the committed `profile/reference.json` (sizes, seed, input SHA-256s, reference times); the inputs themselves are a gitignored cache (`profile/inputs/`, 512 KB compressed budget per problem) regenerated and hash-verified by `kb-pack profile --inputs` or `validate --run`. Builds pack a profile only from a matching cache (a mismatch fails; no cache = no profile, with a warning), so builds never need toolchains; the Windows release job generates the caches. Re-run `kb-pack profile` after changing the int branch, the sizes, a reference or a runtime pin. Profiles run through the ordinary judge path (12 s budget, no kb-runner change); the UI always says "Estimated". The fit's rules and the calibration results are in the ADR.
- JS / TS editor mode (ADR 0024): a per-problem toggle (`editor.script.<problem>`) edits the TypeScript entry as plain JavaScript (JavaScript grammar, `Language::JavaScript` language server, a `checkJs`, non-strict tsconfig in `kb-bridge/src/project.rs`); drafts, the judge and the debugger stay TypeScript.
- Node types (ADR 0025): `ListNode` / `TreeNode` (and `[]` of them) travel as JSON arrays (a list's values; a tree's canonical level order with nulls, trailing nulls trimmed). The starter code defines the classes before the function and references must contain the same definitions (kb-pack compares the function's declaration line, `kb_judge::signature_line`). Harnesses build nodes iteratively with the solution's classes without running constructors, write results back, and refuse cycles or shared nodes (`node_cycle`); the shared code is `languages/<lang>/nodes.*`. `check_input` and kb-pack type-check every test value. Keep tree height ≤ 1000 in problems. The Python project config sets `reportOptionalMemberAccess` to "warning" so `node.next.next` is not an error (maintainer-approved; ADR 0014 notes).
- Every tag in a problem.toml needs a display name in `tag.names` of both `en.json` and `es.json` (a kb-pack test checks it).
- Practice features (ADR 0019): "today" is always the user's local date sent by the UI (`lib/today.ts`, `YYYY-MM-DD`); kb-app never guesses the time zone. Day values are stored as calendar dates (`kb_core::Day`). The rules live in `kb-app/src/practice.rs` (pure, unit tested), the queries in `kb-store/src/practice.rs`; review mode never reads or writes drafts.
- Practice modes (ADR 0020): mock-interview locks are enforced in kb-app (`ensure_unlocked` on every locked command), never only in the UI; the interview timer is wall-clock (`started_at` + `duration_s`). The export format is versioned (`katabox-export/v1`); import validates strictly (size cap, exact format, `deny_unknown_fields`, value checks, settings allow-list), merges in one transaction keeping the newer record, and never executes anything. File dialogs are opened from Rust commands (`tauri-plugin-dialog`), so the webview has no dialog permission.
- Packaging (ADR 0021): installers come from `tauri.conf.json` + `src-tauri/windows/`; uninstall cleanup only calls kb-runner's existing `cleanup` (`kb-app/src/uninstall.rs`). Auto-update stays off (cargo feature `updater`, `tauri.updater.conf.json`) and code signing stays off until the maintainer turns them on; never generate, commit or ask for a signing or updater key. The release workflow runs only on `v*` tags. Keep `@tauri-apps/api` and `@tauri-apps/cli` on the same minor as the `tauri` crate (today 2.12; `tauri build` checks it), and `rust-version` (1.99) at the stable toolchain the repo uses.
- Problems must be original. Never copy statements or tests from LeetCode, HackerRank or similar sites.
- Solutions use each language's standard library only.
- Debugger (ADR 0022): replay only. Every debugger action is an ordinary sandboxed run of the language's debug harness (`languages/python/debug.py.j2`; `languages/typescript/debug.ts.j2` steps the solution through Node's in-process inspector from a worker thread, ADR 0023; `kb-judge/src/debug.rs`); never add sockets, a loopback exemption, a network capability or a kb-runner change for debugging. Harness frames stay hidden (only `solution.*` is traced). The debug run's output budget (`TRACE_BUDGET_BYTES` + `RECORD_ALLOWANCE` + prints) is its `max_output_bytes`; truncate the trace gracefully, never raise the cap. The editor is read-only during a session. `debug_reference` runs the problem's reference through the same sandboxed debug harness; it never changes the runner (ADR 0043).
- Learn (ADR 0029): tracers are pure TypeScript teaching content in `apps/desktop/src/learn/tracers/`, the one exception to "business logic in `crates/`"; they never touch I/O, emit i18n narration keys only, and their samples are checked against them in the sandbox by `kb-pack validate --run`. Steps are snapshots with stable item ids; a topic counts as viewed only when its last step is reached by playing or stepping. `learn.viewed` and `learn.last` travel with an export; the scenes use only `--viz-*` tokens and the stage theme bridge (ADR 0042), which maps the stage's colour families to `--viz-*` tokens.
- SQL problems (ADR 0031): `mode = "sql"`, one SELECT judged by `languages/sql/harness.py` on the Python host (read-only, authorizer, SQLite limits; never loosen them). `Language::Sql` fits only SQL problems and SQL problems take only SQL; SQL has no language server (kb-bridge reports it unavailable) and no debugger, profiler or custom tests. Packages have `schema.sql`, `ref.sql`, `wrong.sql` (caught with Wrong Answer), `brute.py` (`solve(tables)` in plain Python), `validate.py`, `gen.py`, and a `sql-*` pattern. The daily problem and "next problem" never suggest SQL before the user has run or submitted one.
- Home and splash (ADR 0041): the session and path rules live in `practice/home/` (pure, unit tested) and use only existing data. **The splash window never gets a capability** (it stays out of `capabilities/`, loads no Tauri API, and `app_ready` ignores other windows). **The splash adds delay only on the first run after an install or update, or in `always` mode**; otherwise it closes as soon as the UI calls `app_ready`, and the 15 s failsafe always shows the main window.
- Stage (ADR 0042): never edit `packages/stage` here; change `katabox-stage` upstream, then re-vendor with `scripts/sync-stage.mjs <commit>`. Scenes stay read-only (snapshots in, SVG out); Iso is opt-in per topic in `learn/isoTopics.ts`; at most one moving scene in view.
- Record significant decisions as a new ADR in `docs/adr/`.

## Problem package format

See `docs/problem-authoring.md` and `content/problems/budget-pair/` for a complete example: `problem.toml` (with `title_es`), `statement.md`, `statement.es.md`, `hints.md` + `hints.es.md` (3 tiers separated by `---`), `editorial.md` + `editorial.es.md`, `tests/public/*.json` (3-5), `tests/hidden/*.json` (15-40; `{"input": {...}, "output": ...}`), `solutions/ref.{py,ts,php,rs}`, `gen.py`, `validate.py`, `solutions/brute.py`, and `solutions/naive.py` plus `solutions/naive.rs` (always together) when the complexity matters, and then `profile = true` with `profile_sizes` and the committed `profile/reference.json` (ADR 0024). Problem scripts never run on the host: kb-pack and the app run them in the sandbox (ADR 0016). `validate --run` must pass before merge; generated tests are committed.
