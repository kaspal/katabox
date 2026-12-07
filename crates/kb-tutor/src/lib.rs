//! KataBox AI tutor (ADRs 0045–0048).
//!
//! Opt-in, with the user's own Anthropic key or any OpenAI-compatible server (Ollama, LM Studio,
//! OpenAI, a custom URL). The tutor nudges, explains and reviews; **it never changes a verdict,
//! a score, a streak or "solved"**, and nothing here touches the judge or problem data.
//!
//! - [`provider`]: the provider trait; [`anthropic`] and [`openai`] are the two real providers.
//! - [`keys`]: keys in the OS keychain; the UI only ever learns whether one is stored.
//! - [`payload`]: what is sent, built from trusted inputs, with user and content text fenced as data.
//! - [`contract`]: the output shapes, validated against the code that was sent and content.db.
//! - [`spoiler`]: the local post-filter that holds back an answer that shows a solution.
//! - [`run`]: send, validate, one repair turn, cancel.
//! - [`prompts`]: the versioned prompts in `content/tutor/`.
//!
//! Requests happen only when the user starts one: nothing here runs at startup or in the
//! background. Adapted from KataBox Arch's `ka-review` (see `UPSTREAM.md`).

pub mod anthropic;
pub mod contract;
pub mod error;
pub mod eval;
#[cfg(debug_assertions)]
pub mod fake;
pub mod http;
pub mod keys;
pub mod openai;
pub mod payload;
pub mod price;
pub mod prompts;
pub mod provider;
pub mod run;
pub mod spoiler;

pub use contract::{AiOutput, Ctx};
pub use error::{KeychainFailure, TutorError};
pub use keys::{KeyId, KeyStore, MemoryKeyStore, Secret, SystemKeyStore};
pub use provider::{Feature, Provider, ProviderConfig, ProviderKind, Usage, make_provider};
