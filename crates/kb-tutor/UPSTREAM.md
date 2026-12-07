# Upstream

`kb-tutor` is adapted from KataBox Arch's `ka-review` crate (github.com/kaspal/katabox-arch), at `main`
**5f937e0** (0.7.0, "Merge pull request #58 from kaspal/chore/release-0.7.0"). KataBox stays standalone: there is no
shared crate, and changes here are not synced back automatically.

| File | Origin |
| --- | --- |
| `src/anthropic.rs`, `src/openai.rs`, `src/price.rs`, `src/run.rs`, `src/error.rs` | copied (renames only: `ReviewError` → `TutorError`) |
| `src/http.rs` | adapted: TLS through `rustls-platform-verifier` like kb-toolchain; explicit proxy rules (plan D-T1, D-T2) |
| `src/keys.rs` | adapted: KataBox service names; the KataBox Arch key copy (D-T13) |
| `src/provider.rs` | adapted: KataBox's eight features |
| `src/contract.rs` | adapted: line ranges instead of node ids; KataBox's output shapes |
| `src/payload.rs` | adapted: problems, code, verdicts and unlock state; fences, cache key and token estimate copied |
| `src/prompts.rs` | adapted: `content/tutor/`, the `{{reveal_policy}}` placeholder |
| `src/fake.rs`, `fixtures/` | adapted: KataBox fixtures, the spoiler scenario |
| `src/spoiler.rs` | new |
| `tests/stub_server.rs` | adapted, plus the loopback proxy test |
| `tests/release_has_no_fake.rs` | copied |
