# Security policy

KataBox runs code on the user's machine: the user's own solutions, and the problem scripts that ship with the app. It runs all of it inside an OS sandbox. If you find a way around the sandbox or the other protections below, please report it privately.

## Supported versions

| Version | Supported |
| --- | --- |
| 1.0.0 | Yes |
| 1.0.0-beta.1 to 1.0.0-beta.5 | No (upgrade to 1.0.0) |
| Earlier development builds | No |

1.0.0-beta.4 was not published. Fixes ship in a new release; there is no automatic update, so users install it themselves.

**Fixed in 1.0.0:** in 1.0.0-beta.5 and 1.0.0-beta.3, and probably earlier ones, a specially made export or problem pack closes KataBox when it is opened ([RUSTSEC-2026-0650](https://rustsec.org/advisories/RUSTSEC-2026-0650)). Until you have updated, open only files from people you trust. 1.0.0 also updates `zip`, SQLite, `cookie`, `url`, `time` and `quick-xml`, which had published holes that we found no way to reach through KataBox. One known hole is left, in `zbus`: it is used only on Linux, for which there is no release.

## How KataBox protects your machine

### The sandbox

Every run (Run, Submit, custom tests, the debugger, the complexity profiler, the shrinker) is an ordinary sandboxed process with limits on CPU time (user + kernel), wall-clock time, memory, number of processes and output size. Runs never inherit the host environment, and only one sandboxed run is active at a time.

**Windows** ([ADR 0006](docs/adr/0006-windows-sandbox-details.md)):

- an AppContainer (`KataBox.Sandbox`) with **no capabilities**, so no network access;
- a Job Object per run: memory, CPU and process caps, kill-on-close, no breakaway;
- file access by explicit grants only: read-only on the installed language, read-write on a fresh work folder that exists only for that run and is deleted afterwards;
- every path is checked to be inside KataBox's sandbox root; drive roots, network paths and the user profile are refused, and links are never followed during cleanup.

**Linux** ([ADR 0007](docs/adr/0007-linux-sandbox-details.md)): namespaces (user, mount, PID, network, IPC, UTS), Landlock and a seccomp deny-list, with a Landlock + seccomp fallback where user namespaces are blocked. **Linux builds are not released yet.**

### Language downloads

Runtimes and language servers are downloaded only when the user installs a language ([ADR 0015](docs/adr/0015-toolchain-manager.md)):

- HTTPS only, to an allow-list of hosts compiled into the app (see `crates/kb-toolchain/manifest.toml`); redirects must stay on the list;
- every file is pinned by URL, size and SHA-256 (npm packages also by their sha512 integrity) and verified before extraction;
- archives are extracted by KataBox's own code: no absolute paths, `..`, links, devices or duplicate names, with a size cap; nothing is executed during an install.

### Language servers

Language servers (autocomplete and diagnostics) run outside the sandbox, so they are configured never to execute user code: no build scripts, proc-macros, `cargo`, interpreters or type acquisition ([ADR 0014](docs/adr/0014-language-servers.md)).

### The app

- The UI talks to Rust only through typed commands; it cannot read files or start processes.
- The webview's Content Security Policy allows only the app's own resources and its IPC channel (`connect-src ipc: http://ipc.localhost`). The AI tutor's requests are made by Rust, not the webview, so the CSP is unchanged.
- Import files are size-capped and parsed strictly (exact format, no unknown fields, value checks); importing never executes anything.

### The AI tutor (optional, off by default)

The AI tutor ([ADRs 0045–0048](docs/adr/0045-ai-tutor.md)) is the only feature that connects to a server other
than the language downloads.

- **It connects only when you press a tutor button or Test connection**, and only to the provider you set up in Settings › AI tutor:
  - Anthropic's API over HTTPS, or
  - an OpenAI-compatible server; plain `http://` is allowed only for `localhost`, `127.0.0.1` and `[::1]`.

  Nothing connects at startup, in the background, in tests or in CI.
- **The client:** no redirects are followed, and loopback servers are never proxied.
- **API keys:** keys are stored in Windows Credential Manager. The webview can set or delete a key but never read
  one back. No error, log, database row, export or IPC answer contains it.
- **What leaves the computer:**
  - **Sent:** the statement, public tests, your code, the hints you opened, and the result you saw;
  - **Never sent:** hidden test inputs or outputs;
  - **After the unlock only:** the editorial and the reference solution.

  Each request is shown in full before it is sent, unless you turned the preview off (follow-ups in a review
  thread and interviewer turns after Begin go without one). User and problem text is
  sent inside marked data blocks that the prompts treat as data.
- **Answers are untrusted:** every answer is parsed against a strict schema in Rust before the UI sees it:
  - line references must exist, and links may only point to KataBox's own Learn topics and problems;
  - Markdown is rendered like an imported pack's: no HTML, links as plain text, images as their alt text;
  - while a problem is locked (not solved, fewer than three failed Submits), a local filter holds back answers
    that look like a solution.

## In scope

- **Sandbox escapes:** code run by KataBox that reaches the network, reads or writes files outside its work folder and the installed language, affects other processes, survives the run, or exhausts the machine despite the limits.
- **Download verification:** a way to make KataBox install a file other than the pinned one, contact a host outside the allow-list, or write outside the sandbox root while extracting.
- **Language servers:** a way for problem or user code to be executed by a language server.
- **IPC and CSP:** a way for content shown in the app (problem statements, editorials, Learn topics, program output) to run script, call commands it should not, or load remote resources.
- **Import files:** a crafted export file that crashes the app, corrupts data, writes outside `user.db` or executes anything.
- **Installer and uninstaller:** for example cleanup that touches files outside KataBox's folders.
- **AI tutor:**
  - a way to make KataBox send a request you did not start, or to a host other than the provider you set up;
  - a way to put hidden tests, a locked editorial or reference, your notes or file paths into a request (these
    are not secret, but the tutor's rules promise they are never sent);
  - a way for an API key to reach a file, log, export, error message or the webview;
  - a way for a provider's answer to run script, link outside KataBox, or change a verdict, score or streak.

## Out of scope

- **Hidden tests are not secret.** They ship as plain data with the app, by design ([ADR 0005](docs/adr/0005-open-source-and-privacy.md)); there is no anti-cheat.
- Attacks that need another process already running as the same user: it can change the app and its folders anyway.
- Known, recorded limitations: on Windows the sandbox can read files Windows grants to all AppContainers (much of `C:\Windows` and `Program Files`).
- Unsigned installers (SmartScreen warnings), until signing is set up.
- What the AI provider you chose does with the data you send it: its own privacy policy applies.
- A spoiler that the tutor's local filter misses, such as an approach described only in words: the filter is
  best-effort.

## Reporting a vulnerability

**Do not open a public issue, discussion or pull request for a vulnerability.** Public reports put every user at risk before a fix exists.

Report it privately through GitHub's private vulnerability reporting: open the repository's **Security** tab and choose **Report a vulnerability**, or go straight to <https://github.com/kaspal/katabox/security/advisories/new>. Only the maintainer sees the report, and the fix and the advisory are prepared there before anything is published.

Please include the KataBox version, your Windows version, what you did (a minimal solution file or import file helps) and what happened. Copy diagnostics (Settings) gives the versions without any personal data.

We aim to acknowledge reports within 7 days.
