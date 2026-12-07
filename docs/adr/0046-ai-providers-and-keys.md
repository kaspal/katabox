# 46. AI tutor: providers and keys

Date: 2026-12-07 · Status: proposed (feat/ai-core; builds on ADR 0045, whose sign-offs 1 and 3 cover this)

## Context
ADR 0045 allows one new kind of network use: a request the user starts, sent to a provider they chose. This ADR
covers how KataBox reaches those providers, and how it keeps the API key away from everything except the
keychain and the one HTTP request that needs it.

## Decision
- **Two providers**, both in `crates/kb-tutor`:
  - **Anthropic:**
    - the Messages API at `https://api.anthropic.com`, version header `2023-06-01`;
    - the default model is `claude-sonnet-5-5`, with presets for Sonnet, Haiku and Opus.
  - **OpenAI-compatible:**
    - `/chat/completions` on a base URL, with presets for Ollama, LM Studio and OpenAI, or a custom URL;
    - the key is optional, because local servers usually have none.
  - The provider is picked in Settings › AI tutor. A third kind, the fake provider, exists only in debug builds
    (ADR 0045).
- **Base URLs** (`http.rs::check_base_url`):
  - `https` works for any host; plain `http` only for `localhost`, `127.0.0.1` and `[::1]`;
  - a URL with user info, a query or a fragment is refused, and so is one over 2048 bytes;
  - the UI and errors only ever show `scheme://host[:port]/path` (`display_endpoint`).
- **The HTTP client:**
  - TLS is rustls with the OS certificate store, the same stack as kb-toolchain;
  - **no redirects**, so a key never follows a redirect to another host;
  - `.no_proxy()` always; a loopback base is never proxied, and a remote base uses only `HTTPS_PROXY`/`ALL_PROXY`
    minus `NO_PROXY`;
  - timeouts are 10 s to connect and 90 s in total;
  - an answer body is capped at 1 MiB;
  - transport errors become typed errors. The reqwest error text is dropped, because it can contain the URL.
- **Keys:**
  - **Storage:** keys live in the OS keychain through `keyring` 4.2.0. The service is `dev.katabox.app`, or
    `dev.katabox.app-dev` in debug builds, so a dev run never touches the installed app's key.
  - **One entry per key:** one for Anthropic, and one per OpenAI-compatible host (the lower-cased host name).
  - **`Secret`:** `Secret` wraps the text. It accepts 8–512 printable ASCII characters. Debug prints `***`, and
    it has no Display or Serialize. Only the HTTP layer and the key stores can read it.
  - **The UI:** the UI sets or clears a key, and only ever learns `has_key`. No command returns a key.
    `TutorError` has no variant that could carry one. Canary tests (`kb-app/src/ai_tests.rs`) check the
    config, the preview, user.db settings, stored answers, outputs and errors (including a provider error that
    echoes the key) for a canary key.
  - **The KataBox Arch copy:** "Use the key saved in KataBox Arch" copies Arch's Anthropic entry
    (`dev.katabox.arch`) into KataBox's own entry, on the user's click only. The key moves between the two
    keychain entries and nowhere else.
  - **Other platforms:** platforms without a supported keychain get `ai_keychain`, and the tutor can only use a
    keyless local server.
- **Usage and cost:**
  - Every answer records its input and output tokens, repairs included.
  - Settings shows per-feature totals and an estimate from a small Anthropic price table (`price.rs`, checked
    2026-12-06).
  - OpenAI-compatible servers and unknown models show no cost.
  - The counter never leaves the machine and never travels in an export.
- **Errors** map to stable codes:
  - setup: `ai_not_configured`, `ai_no_key`, `ai_bad_key`, `ai_keychain`, `ai_url_not_allowed`;
  - the provider: `ai_rate_limited` (with Retry-After), `ai_timeout`, `ai_unreachable` /
    `ai_unreachable_local`, `ai_server`, `ai_bad_request`, `ai_invalid_output`, `ai_cancelled`;
  - the rules: `ai_needs_failure`, `ai_needs_accepted`, `ai_nudge_limit`, `ai_locked_until_unlock`.

  The UI words each one, and none of them carries provider text.
- **Test connection** sends one tiny request (it counts tokens, and the user starts it).

## Consequences
- A user can use the tutor completely offline with Ollama or LM Studio. Nothing then leaves the computer.
- A wrong proxy setup shows as `ai_unreachable` rather than as a leak of the key to the proxy's logs. The proxy sees
  only TLS.
- Linux has no keychain support yet (KataBox does not ship Linux builds). Adding it means a keyring feature flag
  and the same redaction tests.
