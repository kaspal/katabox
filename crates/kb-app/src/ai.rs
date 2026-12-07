//! The AI tutor behind the Tauri commands (ADRs 0045–0048): settings, the key, the payload
//! preview, sending, the cache, the spoiler filter and "What if…" threads.
//!
//! - **Off by default.** Nothing here runs until the user picks a provider in Settings › AI
//!   tutor, and nothing connects except `ai_run`, `ai_followup` and `test_ai_connection`, each
//!   started by the user. Opening the app, reading the config and building a preview make no
//!   request.
//! - **The key** goes from the UI to the keychain once (`set_ai_key`) and is read back only to
//!   build a request. No answer, error or stored row carries it: the UI learns `has_key` only.
//! - **The tutor never changes a verdict**, a score, a streak, a review or "solved". It reads
//!   submissions; it never writes one. "Assisted" is a separate mark (`ai_assisted`).
//! - **What is sent** is gathered here from trusted sources (content.db, user.db) and checked:
//!   hidden tests never (a hidden failure keeps kind, index, verdict and message code only), the
//!   editorial and the reference only after the unlock, a Run's public tests re-read from
//!   content.db (plan D-T8, D-T9).
//! - **Locks:** every tutor command calls `ensure_unlocked` first, so the tutor is off for the
//!   problems of a mock interview, a kata or an assignment without hints (plan D-T7).

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use kb_core::profile::ComplexityClass;
use kb_core::{Language, Report, TestKind, Verdict};
use kb_store::UiLang;
use kb_tutor::contract::{self, AiOutput, Ctx, LineRange, caps};
use kb_tutor::http::{check_base_url, display_endpoint, host_of};
use kb_tutor::payload::{
    self, CacheParts, CodeView, Counterexample, Divergence, FailingTest, HintText, LinkCatalogue,
    PayloadInput, ProblemText, PublicTest, Source, Turn, Unlocked, VerdictView,
};
use kb_tutor::provider::Provider;
use kb_tutor::spoiler;
use kb_tutor::{
    Feature, KeyId, KeyStore, KeychainFailure, ProviderConfig, ProviderKind, Secret, TutorError,
    price, prompts, run,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::watch;

use crate::{App, AppError, AppErrorCode, EDITORIAL_FAILURES, Result};

/// The tutor's features, as the UI names them.
pub use kb_tutor::Feature as AiFeature;

/// The Rust-only setting holding the AI config. Never exported: it is not on the import
/// allow-list (`editor.`, `workspace.`, `practice.`, `focus.`).
pub const AI_CONFIG_KEY: &str = "ai.config";
/// Debug builds with the dev data folder: the fake provider's scenario. Never exported.
pub const AI_FAKE_KEY: &str = "dev.aiFake";
/// The answer languages: the UI languages (ADR 0040).
pub const AI_LANGS: [&str; 3] = ["en", "es", "pt-BR"];

/// The longest question a user may type (a follow-up, or a question about the editorial).
pub const MAX_QUESTION: usize = 1000;
/// The largest code a request takes.
pub const MAX_CODE_BYTES: usize = 64 * 1024;
/// The most lines of code a request takes.
pub const MAX_CODE_LINES: usize = 2000;
/// Nudges per problem per hint level (plan D-T10).
pub const NUDGES_PER_LEVEL: i64 = 3;
/// Caps on what a failing test sends (plan §5).
const MAX_VALUE: usize = 2 * 1024;
const MAX_OUTPUT: usize = 1024;
const MAX_COMPILE: usize = 4 * 1024;
const MAX_DIVERGENCE: usize = 4 * 1024;

/// A key store for when the shell has not set one: holds nothing and says so.
struct NoKeyStore;

impl KeyStore for NoKeyStore {
    fn get(&self, _: &KeyId) -> std::result::Result<Option<Secret>, TutorError> {
        Ok(None)
    }
    fn set(&self, _: &KeyId, _: Secret) -> std::result::Result<(), TutorError> {
        Err(TutorError::Keychain(KeychainFailure::Unavailable))
    }
    fn delete(&self, _: &KeyId) -> std::result::Result<(), TutorError> {
        Ok(())
    }
    fn available(&self) -> bool {
        false
    }
}

/// The app's AI state: the key stores and the requests in flight (by the UI's request id).
pub struct AiState {
    keys: Arc<dyn KeyStore>,
    /// KataBox Arch's entries, read only for "Use the key saved in KataBox Arch" (D-T13).
    arch_keys: Arc<dyn KeyStore>,
    inflight: Mutex<HashMap<u32, watch::Sender<bool>>>,
    /// Anthropic's API base; tests point it at a local stub.
    anthropic_base: String,
}

impl Default for AiState {
    fn default() -> Self {
        AiState {
            keys: Arc::new(NoKeyStore),
            arch_keys: Arc::new(NoKeyStore),
            inflight: Mutex::new(HashMap::new()),
            anthropic_base: kb_tutor::anthropic::API_BASE.to_string(),
        }
    }
}

impl std::fmt::Debug for AiState {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("AiState")
    }
}

/// What Settings › AI tutor stores. The key is not here: it's in the keychain.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct StoredConfig {
    provider: Option<String>,
    model: String,
    base_url: Option<String>,
    connect_timeout_s: u32,
    total_timeout_s: u32,
    preview_skip: bool,
}

impl Default for StoredConfig {
    fn default() -> Self {
        StoredConfig {
            provider: None,
            model: kb_tutor::anthropic::DEFAULT_MODEL.to_string(),
            base_url: None,
            connect_timeout_s: secs(ProviderConfig::DEFAULT_CONNECT),
            total_timeout_s: secs(ProviderConfig::DEFAULT_TOTAL),
            preview_skip: false,
        }
    }
}

fn secs(d: Duration) -> u32 {
    u32::try_from(d.as_secs()).unwrap_or(u32::MAX)
}

/// An Anthropic model the picker offers, with its list price (US dollars per million tokens).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiModelPreset {
    pub id: String,
    /// "balanced", "cheapest" or "deepest" (an i18n key).
    pub hint: String,
    pub input_usd: Option<f64>,
    pub output_usd: Option<f64>,
}

/// An OpenAI-compatible server the picker offers.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiServerPreset {
    pub id: String,
    pub base_url: String,
}

/// Settings › AI tutor as the UI sees it. Never the key: only whether one is stored.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiConfig {
    /// `anthropic` or `openai-compat`; None while the tutor is off (the default).
    pub provider: Option<String>,
    pub model: String,
    pub base_url: Option<String>,
    pub connect_timeout_s: u32,
    pub total_timeout_s: u32,
    /// "Don't show the preview again".
    pub preview_skip: bool,
    pub has_key: bool,
    /// False where the system has no keychain this release can use.
    pub keychain_available: bool,
    /// Debug builds with dev data: the fake provider's scenario, when one is chosen.
    pub fake: Option<String>,
    /// Debug builds with dev data: the scenarios Settings › Developer offers. Empty otherwise.
    pub fake_scenarios: Vec<String>,
    pub models: Vec<AiModelPreset>,
    pub servers: Vec<AiServerPreset>,
}

impl AiConfig {
    /// The tutor can be used (a provider is chosen, or the dev fake).
    pub fn enabled(&self) -> bool {
        self.provider.is_some() || self.fake.is_some()
    }
}

/// What Settings › AI tutor sends to save.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiConfigInput {
    pub provider: Option<String>,
    pub model: String,
    pub base_url: Option<String>,
    pub connect_timeout_s: u32,
    pub total_timeout_s: u32,
    pub preview_skip: bool,
}

/// "Test connection": the endpoint checked and the models the server lists.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiConnection {
    pub endpoint: String,
    pub models: Vec<String>,
}

/// A stress or shrink counterexample the user asks about (checked and capped in Rust).
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiCounterexample {
    /// Argument values keyed by parameter name.
    pub input: Value,
    pub brute_output: Value,
    pub user_output: Value,
}

/// Visualize › Compare's first divergence (sent only after the unlock).
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiDivergence {
    pub step: u32,
    /// The user's side around the divergence (a few stops, as text).
    pub user: String,
    /// The reference's side.
    pub reference: String,
}

/// A tutor request: nudge, why, explain, explain the editorial or review.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiRequest {
    pub feature: Feature,
    pub problem_id: String,
    pub language: Language,
    /// The TypeScript entry edited as JavaScript (ADR 0024).
    pub script_mode: bool,
    /// The editor's code (Review reads the submission's code instead).
    pub code: String,
    /// The answer language: en, es or pt-BR.
    pub lang: String,
    /// The language problem text is read in.
    pub content_lang: UiLang,
    /// A stored submission whose result is sent (read from user.db); Review requires an
    /// Accepted one.
    pub submission_id: Option<i64>,
    /// A Run's report, as the Results pane has it (Runs aren't stored). Checked in Rust.
    pub run: Option<Report>,
    pub counterexample: Option<AiCounterexample>,
    pub divergence: Option<AiDivergence>,
    /// The profiler's estimate, when the user ran it.
    pub complexity: Option<ComplexityClass>,
    /// "Explain a selection".
    pub selection: Option<LineRange>,
    /// Explain the editorial: the user's question (with the paragraph it is about).
    pub question: Option<String>,
}

/// Exactly what would be sent, before anything is.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiPreview {
    pub feature: Feature,
    pub provider: String,
    pub model: String,
    /// `scheme://host/path`; the API-key header is named in the UI, never shown.
    pub endpoint: String,
    /// The exact JSON body.
    pub body: String,
    /// About how many input tokens (a heuristic).
    pub est_input_tokens: u32,
    pub max_output_tokens: u32,
    /// At most this much (Anthropic models with a listed price only).
    pub est_cost_usd: Option<f64>,
    /// A stored answer exists for these exact inputs: sending would reuse it.
    pub cached: bool,
    /// The editorial and reference are part of the request (the problem is unlocked).
    pub unlocked: bool,
}

/// Why the spoiler filter held an answer back.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum AiCut {
    /// The answer had a code block longer than the limit.
    CodeBlock,
    /// The answer was too close to a reference or brute-force solution.
    Similar,
}

/// A validated answer, fresh or from the cache. A filtered one has no output until the user
/// confirms "Show anyway".
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiOutcome {
    pub response_id: i64,
    pub cached: bool,
    pub output: Option<AiOutput>,
    /// Held back by the spoiler filter (the output is None).
    pub filtered: Option<AiCut>,
    pub provider: String,
    pub model: String,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub cost_usd: Option<f64>,
    pub created_at: i64,
    /// The hash of the code it is about: the UI marks the answer stale when the code moves on.
    pub code_hash: String,
}

/// One turn of a "What if…" thread.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiTurn {
    pub ai: bool,
    /// The user's words, or the model's answer.
    pub text: String,
    pub lines: Vec<LineRange>,
    pub created_at: i64,
}

/// A "What if…" question on one of a review's three follow-ups.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiFollowupRequest {
    pub response_id: i64,
    /// Which of the review's follow-up questions (0–2).
    pub question: u32,
    pub text: String,
    /// The same inputs as the review (the code must still be the reviewed one).
    pub request: AiRequest,
}

/// Tokens spent per provider and model, with the cost where the model has a listed price.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiUsage {
    pub provider: String,
    pub model: String,
    pub requests: i64,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub cost_usd: Option<f64>,
}

/// A problem marked "assisted": the user chose to see an answer the spoiler filter held back.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiAssisted {
    pub problem_id: String,
    pub feature: String,
    pub marked_at: i64,
}

/// Nudges left at the current hint level.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiNudges {
    /// Hint tiers unlocked (the level the count belongs to).
    pub level: u32,
    pub used: u32,
    pub left: u32,
    /// Tiers the problem has (the UI suggests the next one when no nudges are left).
    pub hint_tiers: u32,
}

/// Maps a tutor error to its stable code. The message never holds the key: `TutorError` has
/// no variant that could carry it.
pub fn ai_error(e: TutorError) -> AppError {
    let code = match &e {
        TutorError::NotConfigured => AppErrorCode::AiNotConfigured,
        TutorError::NoKey => AppErrorCode::AiNoKey,
        TutorError::BadKey => AppErrorCode::AiBadKey,
        TutorError::RateLimited { .. } => AppErrorCode::AiRateLimited,
        TutorError::Server { .. } => AppErrorCode::AiServer,
        TutorError::BadRequest { .. } => AppErrorCode::AiBadRequest,
        TutorError::Timeout => AppErrorCode::AiTimeout,
        TutorError::Cancelled => AppErrorCode::AiCancelled,
        TutorError::Unreachable { local: true } => AppErrorCode::AiUnreachableLocal,
        TutorError::Unreachable { local: false } => AppErrorCode::AiUnreachable,
        TutorError::InvalidOutput { .. } => AppErrorCode::AiInvalidOutput,
        TutorError::UrlNotAllowed => AppErrorCode::AiUrlNotAllowed,
        TutorError::Keychain(_) => AppErrorCode::AiKeychain,
    };
    AppError::new(code, e.to_string())
}

pub(crate) fn invalid(msg: impl Into<String>) -> AppError {
    AppError::new(AppErrorCode::InvalidInput, msg)
}

fn text_ok(s: &str, max: usize) -> bool {
    !s.is_empty() && s.chars().count() <= max && !s.chars().any(char::is_control)
}

pub(crate) fn question_ok(s: &str) -> bool {
    !s.is_empty()
        && s.chars().count() <= MAX_QUESTION
        && !s.chars().any(|c| c.is_control() && c != '\n')
}

pub(crate) fn tokens(n: u64) -> i64 {
    i64::try_from(n).unwrap_or(i64::MAX)
}

pub(crate) fn unsigned(n: i64) -> u64 {
    u64::try_from(n).unwrap_or(0)
}

/// Cuts `s` to at most `max` bytes on a character boundary, marking the cut.
fn cap(s: &str, max: usize) -> String {
    if s.len() <= max {
        return s.to_string();
    }
    let mut end = max;
    while !s.is_char_boundary(end) {
        end -= 1;
    }
    format!("{}…[truncated]", &s[..end])
}

/// A JSON value, or its capped text when it is too large to send whole.
pub(crate) fn cap_value(v: &Value) -> Value {
    let text = v.to_string();
    if text.len() <= MAX_VALUE {
        v.clone()
    } else {
        Value::String(cap(&text, MAX_VALUE))
    }
}

fn kind_id(k: TestKind) -> &'static str {
    match k {
        TestKind::Example => "example",
        TestKind::Public => "public",
        TestKind::Custom => "custom",
        TestKind::Hidden => "hidden",
    }
}

/// The language label the model sees: the judge language, or `javascript` for the TypeScript
/// entry's JavaScript mode.
pub(crate) fn code_language(language: Language, script_mode: bool) -> String {
    if script_mode && language == Language::TypeScript {
        "javascript".into()
    } else {
        language.id().into()
    }
}

/// Everything one request is built from, gathered from trusted sources.
struct Prepared {
    input: PayloadInput,
    ctx: Ctx,
    verdict_ref: Option<String>,
    problem_id: String,
    language: Language,
    /// The problem is unlocked (solved, or the editorial opened by failures).
    unlocked: bool,
    /// The current hint level (tiers unlocked), for the nudge count.
    level: u32,
}

impl App {
    /// The shell's key stores: the system keychain for KataBox's entries, and KataBox Arch's
    /// entries for the one-click copy. Tests use [`App::set_key_stores`] with memory stores.
    pub fn use_system_keychain(&mut self) {
        self.set_key_stores(
            Arc::new(kb_tutor::SystemKeyStore::new()),
            Arc::new(kb_tutor::SystemKeyStore::arch()),
        );
    }

    pub fn set_key_stores(&mut self, keys: Arc<dyn KeyStore>, arch: Arc<dyn KeyStore>) {
        self.ai.keys = keys;
        self.ai.arch_keys = arch;
    }

    #[cfg(test)]
    pub(crate) fn set_anthropic_base(&mut self, base: &str) {
        self.ai.anthropic_base = base.to_string();
    }

    async fn stored_ai_config(&self) -> Result<StoredConfig> {
        Ok(self
            .store
            .user
            .get_setting(AI_CONFIG_KEY)
            .await?
            .and_then(|v| serde_json::from_value(v).ok())
            .unwrap_or_default())
    }

    async fn save_ai_config(&self, sc: &StoredConfig) -> Result<()> {
        let v = serde_json::to_value(sc).unwrap_or(Value::Null);
        Ok(self.store.user.set_setting(AI_CONFIG_KEY, &v).await?)
    }

    /// The fake provider's scenario, in a debug build with dev data only.
    #[cfg(debug_assertions)]
    async fn fake_scenario(&self) -> Result<Option<kb_tutor::fake::FakeScenario>> {
        if !self.dev_data {
            return Ok(None);
        }
        Ok(self
            .store
            .user
            .get_setting(AI_FAKE_KEY)
            .await?
            .and_then(|v| v.as_str().and_then(kb_tutor::fake::FakeScenario::parse)))
    }

    fn key_id(sc: &StoredConfig) -> Option<KeyId> {
        match sc.provider.as_deref()? {
            "anthropic" => Some(KeyId::Anthropic),
            "openai-compat" => Some(KeyId::OpenAiCompat {
                host: host_of(sc.base_url.as_deref()?)?,
            }),
            _ => None,
        }
    }

    pub async fn ai_config(&self) -> Result<AiConfig> {
        let sc = self.stored_ai_config().await?;
        let keys = &self.ai.keys;
        let has_key = Self::key_id(&sc).is_some_and(|id| keys.has(&id).unwrap_or(false));
        #[cfg(debug_assertions)]
        let (fake, fake_scenarios) = (
            self.fake_scenario().await?.map(|s| s.id().to_string()),
            if self.dev_data {
                kb_tutor::fake::FakeScenario::ALL
                    .iter()
                    .map(|s| s.id().to_string())
                    .collect()
            } else {
                Vec::new()
            },
        );
        #[cfg(not(debug_assertions))]
        let (fake, fake_scenarios) = (None, Vec::new());
        Ok(AiConfig {
            provider: sc.provider,
            model: sc.model,
            base_url: sc.base_url,
            connect_timeout_s: sc.connect_timeout_s,
            total_timeout_s: sc.total_timeout_s,
            preview_skip: sc.preview_skip,
            has_key,
            keychain_available: keys.available(),
            fake,
            fake_scenarios,
            models: kb_tutor::anthropic::PRESETS
                .iter()
                .map(|(id, hint)| AiModelPreset {
                    id: (*id).into(),
                    hint: (*hint).into(),
                    input_usd: price::price(id).map(|p| p.0),
                    output_usd: price::price(id).map(|p| p.1),
                })
                .collect(),
            servers: kb_tutor::openai::PRESETS
                .iter()
                .map(|(id, url)| AiServerPreset {
                    id: (*id).into(),
                    base_url: (*url).into(),
                })
                .collect(),
        })
    }

    /// Saves Settings › AI tutor. Checks the provider, model, URL rule and timeouts; makes no
    /// request.
    pub async fn set_ai_config(&self, input: AiConfigInput) -> Result<AiConfig> {
        let provider = match input.provider.as_deref() {
            None => None,
            Some(p @ ("anthropic" | "openai-compat")) => Some(p.to_string()),
            Some(_) => return Err(invalid("unknown AI provider")),
        };
        let model = input.model.trim().to_string();
        if !text_ok(&model, 200) {
            return Err(invalid("the model name is empty, too long or not text"));
        }
        if !(1..=60).contains(&input.connect_timeout_s)
            || !(5..=600).contains(&input.total_timeout_s)
        {
            return Err(invalid("timeouts out of range"));
        }
        let base_url = match (provider.as_deref(), input.base_url.as_deref()) {
            (Some("openai-compat"), Some(u)) => Some(check_base_url(u.trim()).map_err(ai_error)?),
            (Some("openai-compat"), None) => return Err(ai_error(TutorError::UrlNotAllowed)),
            // Anthropic always uses its own API; a URL kept while the tutor is off is checked too.
            (None, Some(u)) if !u.trim().is_empty() => {
                Some(check_base_url(u.trim()).map_err(ai_error)?)
            }
            _ => None,
        };
        self.save_ai_config(&StoredConfig {
            provider,
            model,
            base_url,
            connect_timeout_s: input.connect_timeout_s,
            total_timeout_s: input.total_timeout_s,
            preview_skip: input.preview_skip,
        })
        .await?;
        self.ai_config().await
    }

    /// Debug builds with dev data: choose the fake provider's scenario (None: off).
    pub async fn set_ai_fake(&self, scenario: Option<String>) -> Result<AiConfig> {
        #[cfg(debug_assertions)]
        if self.dev_data {
            match scenario.as_deref() {
                None => {
                    self.store
                        .user
                        .set_setting(AI_FAKE_KEY, &Value::Null)
                        .await?
                }
                Some(s) if kb_tutor::fake::FakeScenario::parse(s).is_some() => {
                    self.store
                        .user
                        .set_setting(AI_FAKE_KEY, &serde_json::json!(s))
                        .await?;
                }
                Some(_) => return Err(invalid("unknown fake scenario")),
            }
            return self.ai_config().await;
        }
        let _ = scenario;
        Err(AppError::new(
            AppErrorCode::DevOnly,
            "the fake AI provider exists only in development builds",
        ))
    }

    /// Stores the key for the current provider in the keychain. Returns the config (`has_key`).
    pub async fn set_ai_key(&self, key: String) -> Result<AiConfig> {
        let sc = self.stored_ai_config().await?;
        let id = Self::key_id(&sc).ok_or_else(|| ai_error(TutorError::NotConfigured))?;
        let secret = Secret::new(&key).map_err(ai_error)?;
        drop(key);
        self.ai.keys.set(&id, secret).map_err(ai_error)?;
        self.ai_config().await
    }

    pub async fn remove_ai_key(&self) -> Result<AiConfig> {
        let sc = self.stored_ai_config().await?;
        if let Some(id) = Self::key_id(&sc) {
            self.ai.keys.delete(&id).map_err(ai_error)?;
        }
        self.ai_config().await
    }

    /// Whether KataBox Arch has an Anthropic key saved on this machine (never its text).
    pub fn ai_arch_key_status(&self) -> Result<bool> {
        if !self.ai.arch_keys.available() {
            return Ok(false);
        }
        self.ai.arch_keys.has(&KeyId::Anthropic).map_err(ai_error)
    }

    /// "Use the key saved in KataBox Arch": copies Arch's Anthropic key into KataBox's own
    /// entry. The text goes from one keychain entry to the other and nowhere else.
    pub async fn use_arch_key(&self) -> Result<AiConfig> {
        let copied =
            kb_tutor::keys::copy_anthropic_key(self.ai.arch_keys.as_ref(), self.ai.keys.as_ref())
                .map_err(ai_error)?;
        if !copied {
            return Err(ai_error(TutorError::NoKey));
        }
        self.ai_config().await
    }

    /// Turns "don't show the preview again" back off.
    pub async fn reset_ai_previews(&self) -> Result<AiConfig> {
        let mut sc = self.stored_ai_config().await?;
        sc.preview_skip = false;
        self.save_ai_config(&sc).await?;
        self.ai_config().await
    }

    /// The provider for the current config. `need_key`: refuse without a stored key where the
    /// provider needs one (a preview doesn't: it never sends).
    pub(crate) async fn ai_provider(
        &self,
        need_key: bool,
    ) -> Result<(Box<dyn Provider>, String, String)> {
        #[cfg(debug_assertions)]
        if let Some(s) = self.fake_scenario().await? {
            #[cfg(test)]
            let p = kb_tutor::fake::FakeProvider::instant(s);
            #[cfg(not(test))]
            let p = kb_tutor::fake::FakeProvider::new(s);
            return Ok((Box::new(p), "fake".into(), "fake".into()));
        }
        let sc = self.stored_ai_config().await?;
        let provider = sc
            .provider
            .clone()
            .ok_or_else(|| ai_error(TutorError::NotConfigured))?;
        let kind = match provider.as_str() {
            "anthropic" => ProviderKind::Anthropic,
            _ => ProviderKind::OpenAiCompat,
        };
        let cfg = ProviderConfig {
            kind,
            model: sc.model.clone(),
            base_url: sc.base_url.clone(),
            connect_timeout: Duration::from_secs(sc.connect_timeout_s.into()),
            total_timeout: Duration::from_secs(sc.total_timeout_s.into()),
        };
        let id = Self::key_id(&sc).ok_or_else(|| ai_error(TutorError::NotConfigured))?;
        let key = self.ai.keys.get(&id).map_err(ai_error)?;
        let p: Box<dyn Provider> = match kind {
            ProviderKind::Anthropic => {
                let key = match key {
                    Some(k) => k,
                    None if need_key => return Err(ai_error(TutorError::NoKey)),
                    // The preview only encodes; this placeholder is never sent.
                    None => Secret::new("preview-only").map_err(ai_error)?,
                };
                Box::new(
                    kb_tutor::anthropic::Anthropic::new(&cfg, key, &self.ai.anthropic_base)
                        .map_err(ai_error)?,
                )
            }
            _ => {
                let base = sc
                    .base_url
                    .as_deref()
                    .ok_or_else(|| ai_error(TutorError::NotConfigured))?;
                Box::new(kb_tutor::openai::OpenAiCompat::new(&cfg, key, base).map_err(ai_error)?)
            }
        };
        Ok((p, provider, sc.model))
    }

    /// "Test connection": lists the server's models without spending tokens.
    pub async fn test_ai_connection(&self) -> Result<AiConnection> {
        let (p, _, _) = self.ai_provider(true).await?;
        let models = p.test_connection().await.map_err(ai_error)?;
        Ok(AiConnection {
            endpoint: display_endpoint(&p.endpoint()),
            models,
        })
    }

    /// Solved, or [`EDITORIAL_FAILURES`] failed submissions: the editorial's rule.
    pub(crate) async fn problem_unlocked(&self, problem: &str) -> Result<bool> {
        let subs = self.store.user.list_submissions(problem).await?;
        let solved = subs.iter().any(|s| s.verdict.is_accepted());
        let failed = subs.iter().filter(|s| !s.verdict.is_accepted()).count();
        Ok(solved || failed >= EDITORIAL_FAILURES as usize)
    }

    /// The failing test a verdict shows, as the tutor may see it: details only for public,
    /// example and custom tests; a hidden one keeps kind, index, verdict and message code.
    fn failing_test(report: &Report, public: &[kb_store::PublicTest]) -> Option<FailingTest> {
        let f = report.first_failure.as_ref()?;
        let output = {
            let mut s = f.stdout.clone();
            if let Some(e) = &f.stderr {
                if !s.is_empty() {
                    s.push('\n');
                }
                s.push_str(e);
            }
            (!s.is_empty()).then(|| cap(&s, MAX_OUTPUT))
        };
        let mut t = FailingTest {
            kind: kind_id(f.kind).into(),
            index: f.index,
            verdict: f.verdict.code().into(),
            message_code: f
                .message
                .as_ref()
                .and_then(|m| serde_json::to_value(m.code).ok())
                .and_then(|v| v.as_str().map(str::to_owned)),
            message: f.message.as_ref().map(|m| cap(&m.text, MAX_OUTPUT)),
            input: Some(cap_value(&Value::Object(f.input.clone()))),
            expected: Some(cap_value(&f.expected)),
            actual: f.actual.as_ref().map(cap_value),
            output,
        };
        // Public and example tests: the inputs and expected values come from content.db, never
        // from the report (a Run's report is the UI's word; plan D-T9).
        if matches!(f.kind, TestKind::Public | TestKind::Example) {
            match public.iter().find(|p| p.index == f.index) {
                Some(p) => {
                    t.input = Some(cap_value(&Value::Object(p.input.clone())));
                    t.expected = Some(cap_value(&p.output));
                }
                None => {
                    t.input = None;
                    t.expected = None;
                }
            }
        }
        Some(t.safe())
    }

    pub(crate) fn verdict_view(
        from: &str,
        report: &Report,
        public: &[kb_store::PublicTest],
    ) -> VerdictView {
        let passed = report
            .tests
            .iter()
            .filter(|t| t.result.verdict.is_accepted())
            .count();
        VerdictView {
            from: from.into(),
            verdict: report.verdict.code().into(),
            failing: Self::failing_test(report, public),
            compile_output: report
                .compile_output
                .as_ref()
                .map(|m| cap(&m.text, MAX_COMPILE)),
            tests_passed: u32::try_from(passed).unwrap_or(u32::MAX),
            tests_total: report.total_tests,
        }
        .safe()
    }

    /// The link targets a review may use: the Learn topics of the problem's pattern, the
    /// pattern ids, and this problem's own follow-ups (titles already on its page). No other
    /// problem's text is sent (plan D-T17).
    pub(crate) async fn link_catalogue(
        &self,
        view: &kb_store::ProblemView,
        lang: UiLang,
    ) -> Result<LinkCatalogue> {
        let by_pattern = self.learn_by_pattern(lang).await.unwrap_or_default();
        let mut learn = Vec::new();
        for p in by_pattern.iter().filter(|p| p.pattern == view.pattern) {
            for t in p.topics.iter().take(6) {
                learn.push((format!("{}/{}", t.subject, t.id), t.title.clone()));
            }
        }
        let mut patterns: Vec<String> = by_pattern.iter().map(|p| p.pattern.clone()).collect();
        if !patterns.contains(&view.pattern) {
            patterns.push(view.pattern.clone());
        }
        patterns.sort();
        patterns.dedup();
        let problems = view
            .followups
            .iter()
            .map(|f| (f.id.clone(), f.title.clone()))
            .collect();
        Ok(LinkCatalogue {
            learn,
            patterns,
            problems,
        })
    }

    /// Gathers a request's inputs from trusted sources and checks the feature's rules.
    async fn prepare(&self, req: &AiRequest) -> Result<Prepared> {
        let feature = req.feature;
        if !AI_LANGS.contains(&req.lang.as_str()) {
            return Err(invalid("unknown answer language"));
        }
        if matches!(
            feature,
            Feature::Followup | Feature::InterviewTurn | Feature::Debrief
        ) {
            return Err(invalid("that feature has its own command"));
        }
        let id = req.problem_id.as_str();
        // Mock interview, kata, assignment without hints (plan D-T7).
        self.ensure_unlocked(id).await?;
        if req.script_mode && req.language != Language::TypeScript {
            return Err(invalid("the JavaScript mode is for the TypeScript entry"));
        }
        let view = self.store.content.get_problem(id, req.content_lang).await?;
        let unlocked = self.problem_unlocked(id).await?;

        // Review reads the Accepted submission; everything else the editor's code.
        let mut code = req.code.clone();
        let mut language = req.language;
        let (verdict, verdict_ref) = match (req.submission_id, &req.run) {
            (Some(sub_id), _) => {
                let sub = self.store.user.get_submission(sub_id).await?;
                if sub.summary.problem_id != id {
                    return Err(invalid("that submission is for another problem"));
                }
                let mut report: Report = serde_json::from_value(sub.report).map_err(|e| {
                    AppError::new(AppErrorCode::Store, format!("submission report: {e}"))
                })?;
                report.redact_hidden();
                if feature == Feature::Review {
                    if !sub.summary.verdict.is_accepted() {
                        return Err(AppError::new(
                            AppErrorCode::AiNeedsAccepted,
                            "review needs an Accepted submission",
                        ));
                    }
                    code = sub.code;
                    language = sub.summary.language;
                }
                (
                    Some(Self::verdict_view(
                        "submission",
                        &report,
                        &view.public_tests,
                    )),
                    Some(format!("submission:{sub_id}")),
                )
            }
            (None, Some(run)) => {
                let mut report = run.clone();
                report.redact_hidden();
                let v = Self::verdict_view("run", &report, &view.public_tests);
                let r = format!(
                    "run:{}",
                    payload::digest(&serde_json::to_string(&v).unwrap_or_default())
                );
                (Some(v), Some(r))
            }
            (None, None) => (None, None),
        };
        if feature == Feature::Review && req.submission_id.is_none() {
            return Err(AppError::new(
                AppErrorCode::AiNeedsAccepted,
                "review needs an Accepted submission",
            ));
        }
        if feature == Feature::Why
            && !verdict
                .as_ref()
                .is_some_and(|v| v.verdict != Verdict::Accepted.code())
        {
            return Err(AppError::new(
                AppErrorCode::AiNeedsFailure,
                "\"Why is this failing?\" needs a failing Run or Submit",
            ));
        }
        if feature == Feature::ExplainEditorial && !unlocked {
            return Err(AppError::new(
                AppErrorCode::AiLockedUntilUnlock,
                "the editorial is still locked",
            ));
        }
        if code.len() > MAX_CODE_BYTES || code.lines().count() > MAX_CODE_LINES {
            return Err(invalid("the code is too large to send"));
        }
        if code.trim().is_empty() && feature != Feature::ExplainEditorial {
            return Err(invalid("there is no code to send"));
        }
        // The starter of the language the code is in (checks the language fits the problem).
        let starter = self.get_stub(id, language).await?;
        let code = CodeView {
            language: code_language(language, req.script_mode && language == req.language),
            code,
        };

        let question = match (&req.question, feature) {
            (Some(q), Feature::ExplainEditorial) => {
                let q = q.trim();
                if !question_ok(q) {
                    return Err(invalid("the question is empty, too long or not text"));
                }
                Some(q.to_string())
            }
            (None, Feature::ExplainEditorial) => return Err(invalid("ask a question")),
            (Some(_), _) => return Err(invalid("only Explain the editorial takes a question")),
            (None, _) => None,
        };
        let selection = match (req.selection, feature) {
            (Some(s), Feature::Explain) => {
                if s.from == 0 || s.from > s.to || s.to > code.lines() {
                    return Err(invalid("the selection is outside the code"));
                }
                Some(s)
            }
            (Some(_), _) => return Err(invalid("only Explain takes a selection")),
            (None, _) => None,
        };

        let counterexample = match &req.counterexample {
            Some(c) => {
                if !c.input.is_object() {
                    return Err(invalid("a counterexample's input is an object"));
                }
                Some(Counterexample {
                    input: cap_value(&c.input),
                    brute_output: cap_value(&c.brute_output),
                    user_output: cap_value(&c.user_output),
                })
            }
            None => None,
        };
        let divergence = match &req.divergence {
            Some(_) if !unlocked => {
                return Err(AppError::new(
                    AppErrorCode::AiLockedUntilUnlock,
                    "the comparison with the reference is still locked",
                ));
            }
            Some(d) => Some(Divergence {
                step: d.step,
                user: cap(&d.user, MAX_DIVERGENCE),
                reference: cap(&d.reference, MAX_DIVERGENCE),
            }),
            None => None,
        };

        // Only the tiers the user unlocked.
        let tiers = self.store.user.unlocked_hints(id).await?;
        let hints: Vec<HintText> = tiers
            .iter()
            .filter_map(|t| {
                let i = usize::try_from(t.checked_sub(1)?).ok()?;
                Some(HintText {
                    tier: *t,
                    text: view.hints.get(i)?.clone(),
                })
            })
            .collect();
        let level = u32::try_from(hints.len()).unwrap_or(u32::MAX);

        let unlocked_text = if unlocked {
            // The reference in the user's language (TypeScript for the JavaScript mode).
            let reference = self
                .store
                .content
                .reference_solution(id, language)
                .await
                .ok()
                .flatten();
            Some(Unlocked {
                editorial: view.editorial.clone(),
                reference,
            })
        } else {
            None
        };

        let links = if feature == Feature::Review {
            self.link_catalogue(&view, req.content_lang).await?
        } else {
            LinkCatalogue::default()
        };
        let ctx = Ctx {
            lines: code.lines(),
            selection,
            learn: links.learn.iter().map(|(id, _)| id.clone()).collect(),
            patterns: links.patterns.iter().cloned().collect(),
            problems: links.problems.iter().map(|(id, _)| id.clone()).collect(),
            interview_problems: Vec::new(),
        };

        let problem = ProblemText {
            problem_id: id.into(),
            title: view.title.clone(),
            statement: view.statement.clone(),
            mode: serde_json::to_value(view.mode)
                .ok()
                .and_then(|v| v.as_str().map(str::to_owned))
                .unwrap_or_else(|| "function".into()),
            starter,
            source: match &view.pack {
                Some(p) => Source::Pack(p.clone()),
                None => Source::App,
            },
        };
        let mut input = PayloadInput::new(feature, &req.lang, problem, code);
        input.hints = hints;
        input.public_tests = view
            .public_tests
            .iter()
            .map(|t| PublicTest {
                index: t.index,
                input: cap_value(&Value::Object(t.input.clone())),
                expected: cap_value(&t.output),
            })
            .collect();
        input.verdict = verdict;
        input.counterexample = counterexample;
        input.divergence = divergence;
        input.complexity = req.complexity.map(|c| c.notation().to_string());
        input.unlocked = unlocked_text;
        input.selection = selection;
        input.question = question;
        input.links = links;
        Ok(Prepared {
            input,
            ctx,
            verdict_ref,
            problem_id: id.into(),
            language,
            unlocked,
            level,
        })
    }

    fn cache_key_of(p: &Prepared, built: &payload::Payload, provider: &str, model: &str) -> String {
        let context = payload::request_hash(&built.request);
        payload::cache_key(&CacheParts {
            prompt_version: prompts::version(p.input.feature),
            provider,
            model,
            code_hash: &built.code_hash,
            problem_id: &p.problem_id,
            verdict_ref: p.verdict_ref.as_deref(),
            lang: &p.input.lang,
            feature: p.input.feature,
            context_hash: &context,
        })
    }

    /// The exact request a tutor feature would send. Makes no request.
    pub async fn ai_preview(&self, req: AiRequest) -> Result<AiPreview> {
        let prepared = self.prepare(&req).await?;
        let (p, provider, model) = self.ai_provider(false).await?;
        let built = payload::build(&prepared.input);
        let body = p.encode(&built.request);
        let key = Self::cache_key_of(&prepared, &built, &provider, &model);
        let cached = self.store.user.ai_response_by_key(&key).await?.is_some();
        let est = payload::estimate_tokens(&body);
        let max_out = built.request.max_tokens;
        Ok(AiPreview {
            feature: req.feature,
            endpoint: display_endpoint(&p.endpoint()),
            est_input_tokens: u32::try_from(est).unwrap_or(u32::MAX),
            max_output_tokens: max_out,
            est_cost_usd: if provider == "anthropic" {
                price::cost(&model, est, max_out.into())
            } else {
                None
            },
            provider,
            model,
            body,
            cached,
            unlocked: prepared.unlocked,
        })
    }

    fn outcome(
        row: &kb_store::AiResponseRow,
        output: Option<AiOutput>,
        filtered: Option<AiCut>,
        cached: bool,
    ) -> AiOutcome {
        AiOutcome {
            response_id: row.id,
            cached,
            output,
            filtered,
            cost_usd: price::cost(
                &row.model,
                unsigned(row.input_tokens),
                unsigned(row.output_tokens),
            ),
            provider: row.provider.clone(),
            model: row.model.clone(),
            input_tokens: row.input_tokens,
            output_tokens: row.output_tokens,
            created_at: row.created_at,
            code_hash: row.code_hash.clone(),
        }
    }

    /// A stored answer, parsed and validated again (it may have come from an imported file).
    fn stored_output(row: &kb_store::AiResponseRow, ctx: &Ctx) -> Option<AiOutput> {
        let out: AiOutput = serde_json::from_str(&row.output).ok()?;
        (out.feature().id() == row.feature && contract::validate(&out, ctx).is_empty())
            .then_some(out)
    }

    /// A stored row as the UI gets it: a filtered answer keeps its output back, with the
    /// reason worked out again (the row stores only that it was held back).
    async fn stored_outcome(
        &self,
        row: &kb_store::AiResponseRow,
        out: AiOutput,
        own_code: &str,
        cached: bool,
    ) -> Result<AiOutcome> {
        if !row.filtered {
            return Ok(Self::outcome(row, Some(out), None, cached));
        }
        let sources = self
            .store
            .content
            .spoiler_solutions(&row.problem_id)
            .await?;
        let solutions = spoiler::Solutions::new(sources.iter().map(String::as_str));
        let cut = match spoiler::check(&out.texts(), row.language == "sql", &solutions, own_code) {
            Some(spoiler::Cut::CodeBlock { .. }) => AiCut::CodeBlock,
            _ => AiCut::Similar,
        };
        Ok(Self::outcome(row, None, Some(cut), cached))
    }

    /// Registers a request so `ai_cancel` can stop it.
    pub(crate) fn begin(&self, request_id: u32) -> Result<watch::Receiver<bool>> {
        let (tx, rx) = run::cancel_pair();
        let mut m = self.ai.inflight.lock().unwrap_or_else(|e| e.into_inner());
        if m.contains_key(&request_id) {
            return Err(invalid("that request id is in use"));
        }
        m.insert(request_id, tx);
        Ok(rx)
    }

    pub(crate) fn end(&self, request_id: u32) {
        self.ai
            .inflight
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&request_id);
    }

    pub fn ai_cancel(&self, request_id: u32) {
        if let Some(tx) = self
            .ai
            .inflight
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&request_id)
        {
            let _ = tx.send(true);
        }
    }

    /// The spoiler filter (plan §6): only while the problem is locked.
    async fn spoiler_cut(&self, p: &Prepared, out: &AiOutput) -> Result<Option<AiCut>> {
        if p.unlocked {
            return Ok(None);
        }
        let sources = self.store.content.spoiler_solutions(&p.problem_id).await?;
        let solutions = spoiler::Solutions::new(sources.iter().map(String::as_str));
        let cut = spoiler::check(
            &out.texts(),
            p.language == Language::Sql,
            &solutions,
            &p.input.code.code,
        );
        Ok(cut.map(|c| match c {
            spoiler::Cut::CodeBlock { .. } => AiCut::CodeBlock,
            spoiler::Cut::Similar { .. } => AiCut::Similar,
        }))
    }

    /// Nudges used at the current hint level.
    async fn nudges_used(&self, problem: &str, level: u32) -> Result<i64> {
        Ok(self
            .store
            .user
            .ai_nudge_count(problem, level.into())
            .await?)
    }

    /// Sends a tutor request (or reuses the stored answer for the same inputs unless `force`,
    /// "Ask again"). Only the user starts this.
    pub async fn ai_run(&self, req: AiRequest, request_id: u32, force: bool) -> Result<AiOutcome> {
        let prepared = self.prepare(&req).await?;
        let feature = prepared.input.feature;
        let (p, provider, model) = self.ai_provider(true).await?;
        let built = payload::build(&prepared.input);
        let key = Self::cache_key_of(&prepared, &built, &provider, &model);
        if !force
            && let Some(row) = self.store.user.ai_response_by_key(&key).await?
            && let Some(out) = Self::stored_output(&row, &prepared.ctx)
        {
            return self
                .stored_outcome(&row, out, &prepared.input.code.code, true)
                .await;
        }
        if feature == Feature::Nudge
            && self
                .nudges_used(&prepared.problem_id, prepared.level)
                .await?
                >= NUDGES_PER_LEVEL
        {
            return Err(AppError::new(
                AppErrorCode::AiNudgeLimit,
                "no nudges left at this hint level",
            ));
        }
        let cancel = self.begin(request_id)?;
        let result =
            run::complete_validated(p.as_ref(), &built.request, &prepared.ctx, cancel).await;
        self.end(request_id);
        let done = result.map_err(ai_error)?;
        let cut = self.spoiler_cut(&prepared, &done.output).await?;
        let output = serde_json::to_string(&done.output)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let (input_tokens, output_tokens) = (
            tokens(done.usage.input_tokens),
            tokens(done.usage.output_tokens),
        );
        let language = prepared.language.id();
        let id = self
            .store
            .user
            .put_ai_response(&kb_store::NewAiResponse {
                cache_key: &key,
                feature: feature.id(),
                provider: &provider,
                model: &model,
                prompt_version: prompts::version(feature).into(),
                problem_id: &prepared.problem_id,
                language,
                code_hash: &built.code_hash,
                verdict_ref: prepared.verdict_ref.as_deref(),
                lang: &prepared.input.lang,
                output: &output,
                filtered: cut.is_some(),
                input_tokens,
                output_tokens,
            })
            .await?;
        self.store
            .user
            .add_ai_usage(&provider, &model, input_tokens, output_tokens)
            .await?;
        if feature == Feature::Nudge {
            self.store
                .user
                .add_ai_nudge(&prepared.problem_id, prepared.level.into())
                .await?;
        }
        let row =
            self.store.user.ai_response(id).await?.ok_or_else(|| {
                AppError::new(AppErrorCode::Store, "the stored answer is missing")
            })?;
        Ok(match cut {
            Some(c) => Self::outcome(&row, None, Some(c), false),
            None => Self::outcome(&row, Some(done.output), None, false),
        })
    }

    /// "Show anyway" (after the UI's confirmation): returns an answer the spoiler filter held
    /// back and marks the problem assisted. Assisted never changes solved, streaks or reviews.
    pub async fn ai_show_anyway(&self, response_id: i64) -> Result<AiOutcome> {
        let row = self
            .store
            .user
            .ai_response(response_id)
            .await?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, "no such answer"))?;
        self.ensure_unlocked(&row.problem_id).await?;
        let out: AiOutput = serde_json::from_str(&row.output)
            .map_err(|e| AppError::new(AppErrorCode::Store, format!("stored answer: {e}")))?;
        if out.feature().id() != row.feature {
            return Err(AppError::new(AppErrorCode::Store, "stored answer mismatch"));
        }
        if row.filtered {
            self.store
                .user
                .mark_ai_assisted(&row.problem_id, &row.feature)
                .await?;
        }
        Ok(Self::outcome(&row, Some(out), None, true))
    }

    /// The newest stored answer of a feature for this problem and code, so reopening the
    /// Tutor tab shows it without a request.
    pub async fn ai_latest(
        &self,
        feature: Feature,
        problem_id: String,
        code: String,
    ) -> Result<Option<AiOutcome>> {
        self.ensure_unlocked(&problem_id).await?;
        let hash = payload::digest(&code);
        let Some(row) = self
            .store
            .user
            .ai_latest_response(feature.id(), &problem_id, &hash)
            .await?
        else {
            return Ok(None);
        };
        // Line ranges are checked against this code; a review's links against the problem's
        // link catalogue (ids are the same in every content language).
        let mut ctx = Ctx {
            lines: u32::try_from(code.lines().count().max(1)).unwrap_or(u32::MAX),
            ..Ctx::default()
        };
        if feature == Feature::Review {
            let view = self
                .store
                .content
                .get_problem(&problem_id, UiLang::En)
                .await?;
            let links = self.link_catalogue(&view, UiLang::En).await?;
            ctx.learn = links.learn.into_iter().map(|(id, _)| id).collect();
            ctx.patterns = links.patterns.into_iter().collect();
            ctx.problems = links.problems.into_iter().map(|(id, _)| id).collect();
        }
        let Some(out) = Self::stored_output(&row, &ctx) else {
            return Ok(None);
        };
        Ok(Some(self.stored_outcome(&row, out, &code, true).await?))
    }

    fn turn(row: &kb_store::AiTurnRow) -> AiTurn {
        if row.role == "ai"
            && let Ok(f) =
                serde_json::from_str::<contract::FollowupOut>(contract::extract_json(&row.text))
        {
            return AiTurn {
                ai: true,
                text: f.answer,
                lines: f.lines,
                created_at: row.created_at,
            };
        }
        AiTurn {
            ai: row.role == "ai",
            text: row.text.clone(),
            lines: Vec::new(),
            created_at: row.created_at,
        }
    }

    pub async fn ai_thread(&self, response_id: i64, question: u32) -> Result<Vec<AiTurn>> {
        let row = self
            .store
            .user
            .ai_response(response_id)
            .await?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, "no such review"))?;
        self.ensure_unlocked(&row.problem_id).await?;
        Ok(self
            .store
            .user
            .ai_thread_turns(response_id, question.into())
            .await?
            .iter()
            .map(Self::turn)
            .collect())
    }

    /// Asks about one of a review's "What if…" questions (at most three exchanges each). A
    /// review is stale once the code changes: the request must carry the reviewed code.
    pub async fn ai_followup(&self, f: AiFollowupRequest, request_id: u32) -> Result<AiTurn> {
        let text = f.text.trim().to_string();
        if !question_ok(&text) {
            return Err(invalid("the question is empty, too long or not text"));
        }
        let row = self
            .store
            .user
            .ai_response(f.response_id)
            .await?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, "no such review"))?;
        if row.feature != Feature::Review.id() || f.request.feature != Feature::Review {
            return Err(invalid("follow-ups belong to reviews"));
        }
        if payload::digest(&f.request.code) != row.code_hash {
            return Err(invalid("the code changed since the review"));
        }
        let mut prepared = self.prepare(&f.request).await?;
        if prepared.input.code.hash() != row.code_hash || prepared.problem_id != row.problem_id {
            return Err(invalid("the code changed since the review"));
        }
        let Some(AiOutput::Review(review)) = Self::stored_output(&row, &prepared.ctx) else {
            return Err(AppError::new(
                AppErrorCode::Store,
                "the review can't be read",
            ));
        };
        let question = review
            .followups
            .get(usize::try_from(f.question).unwrap_or(usize::MAX))
            .ok_or_else(|| invalid("no such follow-up question"))?
            .clone();
        let stored = self
            .store
            .user
            .ai_thread_turns(f.response_id, f.question.into())
            .await?;
        if stored.len() + 2 > caps::THREAD_TURNS {
            return Err(invalid("this thread is full"));
        }
        let mut thread: Vec<Turn> = stored
            .iter()
            .map(|t| Turn {
                ai: t.role == "ai",
                text: t.text.clone(),
            })
            .collect();
        thread.push(Turn {
            ai: false,
            text: text.clone(),
        });
        // The first user turn names the question it's about.
        if let Some(first) = thread.iter_mut().find(|t| !t.ai) {
            first.text = format!("Follow-up question: {question}\n\n{}", first.text);
        }
        prepared.input.feature = Feature::Followup;
        prepared.input.review = Some(row.output.clone());
        prepared.input.thread = thread;
        let (p, provider, model) = self.ai_provider(true).await?;
        let built = payload::build(&prepared.input);
        let cancel = self.begin(request_id)?;
        let result =
            run::complete_validated(p.as_ref(), &built.request, &prepared.ctx, cancel).await;
        self.end(request_id);
        let done = result.map_err(ai_error)?;
        self.store
            .user
            .push_ai_thread_turns(
                f.response_id,
                f.question.into(),
                &[("user", text.as_str()), ("ai", done.text.as_str())],
            )
            .await?;
        self.store
            .user
            .add_ai_usage(
                &provider,
                &model,
                tokens(done.usage.input_tokens),
                tokens(done.usage.output_tokens),
            )
            .await?;
        let AiOutput::Followup(out) = done.output else {
            return Err(ai_error(TutorError::InvalidOutput {
                reason: "not a follow-up".into(),
            }));
        };
        Ok(AiTurn {
            ai: true,
            text: out.answer,
            lines: out.lines,
            created_at: self.now_ms(),
        })
    }

    pub async fn ai_usage(&self) -> Result<Vec<AiUsage>> {
        Ok(self
            .store
            .user
            .ai_usage()
            .await?
            .into_iter()
            .map(|u| AiUsage {
                cost_usd: price::cost(
                    &u.model,
                    unsigned(u.input_tokens),
                    unsigned(u.output_tokens),
                ),
                provider: u.provider,
                model: u.model,
                requests: u.requests,
                input_tokens: u.input_tokens,
                output_tokens: u.output_tokens,
            })
            .collect())
    }

    /// Deletes answers, threads and AI interviews. The key, the token counter, the nudge counts
    /// and the assisted marks stay.
    pub async fn clear_ai_history(&self) -> Result<()> {
        Ok(self.store.user.clear_ai_history().await?)
    }

    /// Problems marked assisted (the UI overlays them on History and the Library; D-T11).
    pub async fn ai_assisted(&self) -> Result<Vec<AiAssisted>> {
        Ok(self
            .store
            .user
            .ai_assisted()
            .await?
            .into_iter()
            .map(|a| AiAssisted {
                problem_id: a.problem_id,
                feature: a.feature,
                marked_at: a.marked_at,
            })
            .collect())
    }

    /// Nudges left at the problem's current hint level.
    pub async fn ai_nudges_left(&self, problem_id: String) -> Result<AiNudges> {
        self.ensure_unlocked(&problem_id).await?;
        let view = self
            .store
            .content
            .get_problem(&problem_id, UiLang::En)
            .await?;
        let tiers = self.store.user.unlocked_hints(&problem_id).await?;
        let hint_tiers = u32::try_from(view.hints.len()).unwrap_or(u32::MAX);
        let level = u32::try_from(
            tiers
                .iter()
                .filter(|t| **t >= 1 && **t <= hint_tiers)
                .collect::<HashSet<_>>()
                .len(),
        )
        .unwrap_or(u32::MAX);
        let used = self.nudges_used(&problem_id, level).await?;
        let used = u32::try_from(used.clamp(0, NUDGES_PER_LEVEL)).unwrap_or(0);
        Ok(AiNudges {
            level,
            used,
            left: u32::try_from(NUDGES_PER_LEVEL).unwrap_or(3) - used,
            hint_tiers,
        })
    }
}

#[cfg(test)]
#[path = "ai_tests.rs"]
mod tests;
