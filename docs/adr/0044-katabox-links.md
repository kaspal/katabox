# 44. `katabox://` links

Date: 2026-11-29 · Status: proposed (feat/katabox-protocol; approved by the maintainer in the planning chat)

## Context
KataBox Arch 0.2.0 links to KataBox ("practise this pattern", "the lesson behind this component") with `katabox://`
URLs. Without a registered handler Windows says no app can open them. KataBox needs to accept a small, fixed set of
links from other programs without widening what a link can do.

## Decision
- **Accepted shapes, exactly:** `katabox://learn/<subject>/<topic>` and `katabox://problem/<id>`.
  - Slugs are `[a-z0-9-]+`, at most 100 characters each. The whole link is at most 256 characters.
  - The scheme is case-insensitive; nothing else is.
  - The parser is `kb_app::links::parse_link`: pure and unit tested.
- **Refused and ignored:** any other host or path, a query or fragment, percent encoding, `..`, a trailing slash,
  upper case, or an over-long link. The shell logs the refusal to stderr and does nothing else.
- **Routing:** a known shape routes even when the id does not exist; the page then shows its ordinary "not found".
  Links only navigate. They never run, import, install or change anything.
- **Registration, installers only:** the NSIS hooks and a WiX fragment write
  `HKCU\Software\Classes\katabox`:
  - `URL Protocol`;
  - `shell\open\command` = `"<exe>" "%1"`.

  Both are per-user, matching `installMode: currentUser`. The keys are written on install and removed on a full
  uninstall (not on an update). Dev builds never register.
- **Delivery:**
  - **First launch:** the shell reads the link from the command line.
  - **A running app:** `tauri-plugin-single-instance` (2.5.5, pinned exactly; MIT OR Apache-2.0) forwards a second
    launch's arguments to the first instance and focuses its window. It uses the OS's own mechanisms (a named mutex
    and window messages on Windows, D-Bus on Linux), not the network.
  - **To the UI:** links reach the UI through a Tauri `Channel` the UI opens once (`links_subscribe`), the same IPC
    as the judge's progress events. A link that arrives before the UI subscribes is kept and delivered on
    subscribing.
- No CSP, capability or webview permission changes, and no network use.

## Consequences
- Arch's links open the right page, whether KataBox is closed or already open.
- A second launch of KataBox (a link or not) focuses the running window instead of opening a second app, which
  also stops two instances from sharing one `user.db`.
- Other programs can open a lesson or a problem page, and nothing more. Adding a shape needs a new decision here.
