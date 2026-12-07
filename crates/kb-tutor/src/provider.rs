//! The provider trait and the two real providers' shared types (plan §2.1). A provider sends one
//! request and returns the model's text plus the usage it reports. No streaming in v1.

use crate::error::TutorError;
use crate::keys::Secret;
use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

/// What the tutor can be asked for. Each has its own prompt, schema and token cap.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[cfg_attr(feature = "specta", specta(rename = "AiFeature"))]
#[serde(rename_all = "snake_case")]
pub enum Feature {
    /// "Give me a nudge": one Socratic step past the hint tiers already unlocked.
    Nudge,
    /// "Why is this failing?": after a non-Accepted verdict.
    Why,
    /// "Explain my code" (or a selection of it).
    Explain,
    /// "Explain the editorial": after unlock only.
    ExplainEditorial,
    /// "Review my solution": after Accepted only.
    Review,
    /// A "What if…" thread on one of a review's questions.
    Followup,
    /// One turn of the AI interviewer.
    InterviewTurn,
    /// The interviewer's debrief after the session.
    Debrief,
}

impl Feature {
    pub const ALL: [Feature; 8] = [
        Feature::Nudge,
        Feature::Why,
        Feature::Explain,
        Feature::ExplainEditorial,
        Feature::Review,
        Feature::Followup,
        Feature::InterviewTurn,
        Feature::Debrief,
    ];

    pub fn id(self) -> &'static str {
        match self {
            Feature::Nudge => "nudge",
            Feature::Why => "why",
            Feature::Explain => "explain",
            Feature::ExplainEditorial => "explain_editorial",
            Feature::Review => "review",
            Feature::Followup => "followup",
            Feature::InterviewTurn => "interview_turn",
            Feature::Debrief => "debrief",
        }
    }

    pub fn parse(s: &str) -> Option<Feature> {
        Feature::ALL.into_iter().find(|f| f.id() == s)
    }
}

/// Which provider. The fake exists only in debug builds (plan D7).
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ProviderKind {
    Anthropic,
    OpenAiCompat,
    #[cfg(debug_assertions)]
    Fake(crate::fake::FakeScenario),
}

impl ProviderKind {
    /// The id stored in settings and shown with usage: `anthropic`, `openai-compat` (or `fake`).
    pub fn id(self) -> &'static str {
        match self {
            ProviderKind::Anthropic => "anthropic",
            ProviderKind::OpenAiCompat => "openai-compat",
            #[cfg(debug_assertions)]
            ProviderKind::Fake(_) => "fake",
        }
    }

    /// Every provider this build has.
    pub fn all() -> Vec<&'static str> {
        let v = vec!["anthropic", "openai-compat"];
        #[cfg(debug_assertions)]
        let v = {
            let mut v = v;
            v.push("fake");
            v
        };
        v
    }
}

/// Where and how to reach a provider.
#[derive(Clone, PartialEq, Debug)]
pub struct ProviderConfig {
    pub kind: ProviderKind,
    pub model: String,
    /// OpenAI-compatible only; Anthropic always uses its own API.
    pub base_url: Option<String>,
    pub connect_timeout: Duration,
    pub total_timeout: Duration,
}

impl ProviderConfig {
    pub const DEFAULT_CONNECT: Duration = Duration::from_secs(10);
    pub const DEFAULT_TOTAL: Duration = Duration::from_secs(90);
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, serde::Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    User,
    Assistant,
}

#[derive(Clone, PartialEq, Debug, serde::Serialize)]
pub struct Msg {
    pub role: Role,
    pub text: String,
}

/// One request: a system prompt, the conversation, and the output cap.
#[derive(Clone, PartialEq, Debug)]
pub struct Request {
    pub feature: Feature,
    pub system: String,
    pub messages: Vec<Msg>,
    pub max_tokens: u32,
}

/// Tokens a response reports.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Usage {
    pub input_tokens: u64,
    pub output_tokens: u64,
}

impl std::ops::AddAssign for Usage {
    fn add_assign(&mut self, o: Usage) {
        self.input_tokens += o.input_tokens;
        self.output_tokens += o.output_tokens;
    }
}

#[derive(Clone, PartialEq, Debug)]
pub struct Response {
    pub text: String,
    pub usage: Usage,
}

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

pub trait Provider: Send + Sync {
    /// The exact JSON body `complete` sends for this request (the preview shows these bytes).
    fn encode(&self, req: &Request) -> String;
    /// The endpoint the request goes to, as `scheme://host[:port]/path` (no key, no query).
    fn endpoint(&self) -> String;
    fn complete<'a>(&'a self, req: &'a Request) -> BoxFuture<'a, Result<Response, TutorError>>;
    /// Checks the URL and key without spending tokens; returns the model ids the server lists.
    fn test_connection(&self) -> BoxFuture<'_, Result<Vec<String>, TutorError>>;
}

/// Builds the provider for a config. `key` is required for Anthropic and optional for
/// OpenAI-compatible servers (Ollama needs none).
pub fn make_provider(
    cfg: &ProviderConfig,
    key: Option<Secret>,
) -> Result<Box<dyn Provider>, TutorError> {
    match cfg.kind {
        ProviderKind::Anthropic => {
            let key = key.ok_or(TutorError::NoKey)?;
            Ok(Box::new(crate::anthropic::Anthropic::new(
                cfg,
                key,
                crate::anthropic::API_BASE,
            )?))
        }
        ProviderKind::OpenAiCompat => {
            let base = cfg.base_url.as_deref().ok_or(TutorError::NotConfigured)?;
            Ok(Box::new(crate::openai::OpenAiCompat::new(cfg, key, base)?))
        }
        #[cfg(debug_assertions)]
        ProviderKind::Fake(s) => Ok(Box::new(crate::fake::FakeProvider::new(s))),
    }
}
