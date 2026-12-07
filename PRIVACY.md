# Privacy

KataBox runs on your computer and keeps your data there. This page says what it stores, where, and when it uses the network.

## What KataBox does not do

- No telemetry or analytics.
- No account or sign-in.
- No crash reporting.
- No update checks. The auto-updater is not compiled into the app.
- No ads, and no third-party services unless you set up the optional AI tutor with a provider.

## What is stored, and where

Everything stays on your machine, in two folders.

**`%APPDATA%\dev.katabox.app`** holds `user.db`, a SQLite database with:

- your settings (editor, appearance, languages and similar choices);
- drafts: the code you are writing, per problem and language;
- submissions: your code, the verdict, time, memory and the judge's report;
- code snapshots from Run and Submit, with their verdicts;
- problem status (attempted, solved), which problems you opened and when, and which hints you unlocked;
- if you use the AI tutor: its answers, review threads, AI interview transcripts, nudge counts, "With help" marks and token counts (never your API key);
- your notes;
- spaced reviews, daily problems, your personal lists and mock interview sessions;
- Learn progress (topics viewed and the last topic you opened).

**`%LOCALAPPDATA%\dev.katabox.app`** holds:

- the sandbox folder, where your code runs (each run's work folder is deleted when the run ends);
- the languages you installed (runtimes and language servers);
- caches (for example compiled Rust programs) and partial downloads;
- the project files the language servers use for autocomplete.

KataBox's sandbox also registers a Windows AppContainer profile (`KataBox.Sandbox`). The uninstaller removes it.

When you uninstall, both folders are kept unless you tick **Delete the application data**. You can also delete them yourself.

## When KataBox uses the network

Only when you install a language (on first run, from Settings → Languages, or from an Install button) and only after you click Install or Retry. Then it:

- downloads runtimes and language servers over HTTPS from these hosts only: github.com, release-assets.githubusercontent.com, objects.githubusercontent.com, nodejs.org, windows.php.net, downloads.php.net, static.rust-lang.org and registry.npmjs.org;
- downloads only the files pinned in the app (URL, size and SHA-256), and checks each file before unpacking it;
- uses your system proxy settings;
- sends a User-Agent of `KataBox/<version>` and nothing about you.

Those hosts see a normal download request, including your IP address, as with any download.

The only other connections are the AI tutor's, if you set it up (see below). Running, submitting, debugging and everything else work offline.

## Your code

Your code runs only on your machine, inside the sandbox, which has no network access. It is never uploaded, except inside an AI tutor request you start (see below).

## Export and diagnostics

- **Export** writes a file only to the place you choose. Import reads only the file you pick.
- **Copy diagnostics** (Settings) copies versions, settings flags and recent error codes to your clipboard, so you can paste them into a bug report. It contains no code, file paths or personal data, and nothing is sent.

## The AI tutor (optional)

The AI tutor is off until you choose a provider in Settings › AI tutor. Once it is set up, it connects only when you
press one of its buttons, and only to the provider you chose.

**Providers:**
- **Anthropic:** api.anthropic.com over HTTPS, with your API key.
- **An OpenAI-compatible server:**
  - on this computer: Ollama or LM Studio, at `http://localhost`. Nothing leaves your machine.
  - or a server you name, over HTTPS.

**What a request contains:**
- the problem's statement and public tests;
- your code for that problem;
- the hints you opened;
- the result you saw (for a hidden test, only its number and verdict);
- your question, if you typed one.

**Sent only after you solve the problem or fail three Submits:** the editorial and the reference solution.

**Never sent:** hidden tests, your notes, other problems, file paths, or anything about you or your computer.

**The preview:** each request is shown in full before it is sent, unless you chose "Don't show this preview again"
(Settings › AI tutor › "Show the request preview again" turns it back on). What if… follow-ups in a review thread
and the interviewer's turns after Begin are sent without one.

**Your API key:** stored in Windows Credential Manager, not in `user.db`. It is never shown again, exported, logged
or copied into diagnostics.

**What `user.db` keeps:** the tutor's answers (so a repeated question costs nothing), "With help" marks, AI interview
transcripts and debriefs, and token counts. **Clear AI history** in Settings deletes the answers and transcripts.
Exports include the answers, follow-up threads, nudge counts and "With help" marks, but not AI interview
transcripts, token counts or the key.

**What the provider does with a request:** its own privacy policy applies (for Anthropic, see
anthropic.com/legal/privacy).

## Questions

Open an issue on the repository. For security problems, see [SECURITY.md](SECURITY.md).
