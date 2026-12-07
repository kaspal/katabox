//! The dev-only fake provider (Arch D7). It exists only in debug builds, and the app offers it
//! only with the dev data folder. It answers every feature from recorded fixtures, with line
//! ranges fitted to the code that was sent and link targets taken from the request's own link
//! list, or fails in a chosen way. So a real-app pass can reach every tutor screen without a key
//! or a network. Adapted from Arch's `ka-review` fake.

use crate::error::TutorError;
use crate::provider::{BoxFuture, Feature, Provider, Request, Response, Role, Usage};
use serde_json::{Value, json};
use std::time::Duration;

/// A marker that is in debug builds only; the release gate scans the release exe for it.
pub const FAKE_MARKER: &str = "KB_FAKE_PROVIDER_v1";

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum FakeScenario {
    Ok,
    /// Answers with a full solution in a code block, to exercise the spoiler filter.
    Spoiler,
    BadKey,
    RateLimited,
    Timeout,
    Unreachable,
    InvalidOutput,
    Server,
}

impl FakeScenario {
    pub const ALL: [FakeScenario; 8] = [
        FakeScenario::Ok,
        FakeScenario::Spoiler,
        FakeScenario::BadKey,
        FakeScenario::RateLimited,
        FakeScenario::Timeout,
        FakeScenario::Unreachable,
        FakeScenario::InvalidOutput,
        FakeScenario::Server,
    ];

    pub fn id(self) -> &'static str {
        match self {
            FakeScenario::Ok => "ok",
            FakeScenario::Spoiler => "spoiler",
            FakeScenario::BadKey => "bad_key",
            FakeScenario::RateLimited => "rate_limited",
            FakeScenario::Timeout => "timeout",
            FakeScenario::Unreachable => "unreachable",
            FakeScenario::InvalidOutput => "invalid_output",
            FakeScenario::Server => "server",
        }
    }

    pub fn parse(s: &str) -> Option<FakeScenario> {
        FakeScenario::ALL.into_iter().find(|f| f.id() == s)
    }
}

const NUDGE: &str = include_str!("../fixtures/nudge.ok.json");
const WHY: &str = include_str!("../fixtures/why.ok.json");
const EXPLAIN: &str = include_str!("../fixtures/explain.ok.json");
const EDITORIAL: &str = include_str!("../fixtures/explain_editorial.ok.json");
const REVIEW: &str = include_str!("../fixtures/review.ok.json");
const FOLLOWUP: &str = include_str!("../fixtures/followup.ok.json");
const INTERVIEW: &str = include_str!("../fixtures/interview_turn.ok.json");
const DEBRIEF: &str = include_str!("../fixtures/debrief.ok.json");

/// The solution the spoiler scenario "leaks".
const LEAK: &str = "Here is a full solution:\n\n```python\ndef solve(prices, budget):\n    prices.sort()\n    lo, hi, best = 0, len(prices) - 1, -1\n    while lo < hi:\n        s = prices[lo] + prices[hi]\n        if s <= budget:\n            best, lo = max(best, s), lo + 1\n        else:\n            hi -= 1\n    return best\n```";

pub struct FakeProvider {
    scenario: FakeScenario,
    /// How long an answer takes, so loading states can be seen (0 in tests).
    delay: Duration,
}

impl FakeProvider {
    pub fn new(scenario: FakeScenario) -> Self {
        FakeProvider {
            scenario,
            delay: Duration::from_millis(1200),
        }
    }

    pub fn instant(scenario: FakeScenario) -> Self {
        FakeProvider {
            scenario,
            delay: Duration::ZERO,
        }
    }
}

/// The body of a DATA block in the last user message.
fn block<'a>(req: &'a Request, name: &str) -> Option<&'a str> {
    let text = req
        .messages
        .iter()
        .rev()
        .find(|m| m.role == Role::User)?
        .text
        .as_str();
    let open = format!("<<<DATA name=\"{name}\" source=\"");
    let a = text.find(&open)?;
    let body = &text[a..];
    let start = body.find(">>>\n")? + 4;
    let close = format!("\n<<<END DATA name=\"{name}\">>>");
    let end = body.find(&close)?;
    (end >= start).then(|| &body[start..end])
}

/// Link targets from the request's link list (at most three).
fn links(req: &Request) -> Value {
    let Some(v) = block(req, "links").and_then(|b| serde_json::from_str::<Value>(b).ok()) else {
        return json!([]);
    };
    let mut out = Vec::new();
    if let Some((key, title)) = v["learn"]
        .get(0)
        .and_then(|p| Some((p.get(0)?.as_str()?, p.get(1)?.as_str()?)))
        && let Some((subject, topic)) = key.split_once('/')
    {
        out.push(
            json!({"text": title, "target": {"type": "learn", "subject": subject, "topic": topic}}),
        );
    }
    if let Some(id) = v["patterns"].get(0).and_then(Value::as_str) {
        out.push(json!({"text": id, "target": {"type": "pattern", "id": id}}));
    }
    if let Some((id, title)) = v["problems"]
        .get(0)
        .and_then(|p| Some((p.get(0)?.as_str()?, p.get(1)?.as_str()?)))
    {
        out.push(json!({"text": title, "target": {"type": "problem", "id": id}}));
    }
    Value::Array(out)
}

/// Fits every `{from, to}` into the code's lines and fills `$links` / `$problems`.
fn fill(v: &mut Value, lines: u64, req: &Request) {
    match v {
        Value::Object(map) => {
            if let (Some(f), Some(t)) = (
                map.get("from").and_then(Value::as_u64),
                map.get("to").and_then(Value::as_u64),
            ) && map.len() == 2
            {
                let f = f.clamp(1, lines.max(1));
                let t = t.clamp(f, lines.max(1));
                map.insert("from".into(), json!(f));
                map.insert("to".into(), json!(t));
                return;
            }
            map.values_mut().for_each(|x| fill(x, lines, req));
        }
        Value::Array(items) => items.iter_mut().for_each(|i| fill(i, lines, req)),
        Value::String(s) if s == "$links" => *v = links(req),
        Value::String(s) if s == "$problems" => {
            let ids = block(req, "problem_ids").unwrap_or("");
            *v = Value::Array(
                ids.split(',')
                    .filter(|s| !s.is_empty())
                    .map(|id| json!({"problem_id": id, "phases": [{"phase": "approach", "note": "Reached a working idea, then improved it when asked."}]}))
                    .collect(),
            );
        }
        _ => {}
    }
}

fn answer(req: &Request, scenario: FakeScenario) -> String {
    let lines = block(req, "code").map_or(1, |c| c.lines().count() as u64);
    let mut v: Value = match req.feature {
        Feature::Nudge => serde_json::from_str(NUDGE),
        Feature::Why => serde_json::from_str(WHY),
        Feature::Explain => serde_json::from_str(EXPLAIN),
        Feature::ExplainEditorial => serde_json::from_str(EDITORIAL),
        Feature::Review => serde_json::from_str(REVIEW),
        Feature::Followup => serde_json::from_str(FOLLOWUP),
        Feature::Debrief => serde_json::from_str(DEBRIEF),
        Feature::InterviewTurn => {
            // A scripted interview: the next line of the script.
            let script: Value = serde_json::from_str(INTERVIEW).unwrap_or(Value::Null);
            let asked = req
                .messages
                .iter()
                .filter(|m| m.role == Role::Assistant)
                .count();
            let turns = script["turns"].as_array().cloned().unwrap_or_default();
            Ok(turns
                .get(asked.min(turns.len().saturating_sub(1)))
                .cloned()
                .unwrap_or(Value::Null))
        }
    }
    .unwrap_or(Value::Null);
    if let Value::Object(map) = &mut v {
        map.remove("_marker");
    }
    fill(&mut v, lines, req);
    // "Explain a selection": one step, inside the selection the request names.
    if req.feature == Feature::Explain
        && let Some(sel) = req
            .messages
            .last()
            .and_then(|m| m.text.split("Explain only lines ").nth(1))
            .and_then(|r| r.split_once(' ').map(|(a, _)| a.to_string()))
        && let Some((a, b)) = sel.split_once('-')
        && let (Ok(a), Ok(b)) = (a.parse::<u64>(), b.parse::<u64>())
    {
        v["steps"] = json!([{"text": "These lines update the running best when a pair fits.", "lines": {"from": a, "to": b}}]);
    }
    if scenario == FakeScenario::Spoiler {
        let key = match req.feature {
            Feature::Nudge => Some("nudge"),
            Feature::Why => Some("explanation"),
            Feature::Explain => Some("overview"),
            Feature::Followup => Some("answer"),
            Feature::InterviewTurn => Some("say"),
            _ => None,
        };
        if let Some(k) = key {
            v[k] = json!(LEAK);
        }
    }
    v.to_string()
}

impl Provider for FakeProvider {
    fn encode(&self, req: &Request) -> String {
        json!({ "fake": self.scenario.id(), "max_tokens": req.max_tokens, "system": req.system, "messages": req.messages }).to_string()
    }

    fn endpoint(&self) -> String {
        "fake://dev".into()
    }

    fn complete<'a>(&'a self, req: &'a Request) -> BoxFuture<'a, Result<Response, TutorError>> {
        Box::pin(async move {
            tokio::time::sleep(self.delay).await;
            let usage = Usage {
                input_tokens: crate::payload::estimate_tokens(&self.encode(req)),
                output_tokens: 300,
            };
            match self.scenario {
                FakeScenario::Ok | FakeScenario::Spoiler => Ok(Response {
                    text: answer(req, self.scenario),
                    usage,
                }),
                FakeScenario::InvalidOutput => Ok(Response {
                    text: "Sure! Your code looks great.".into(),
                    usage,
                }),
                FakeScenario::BadKey => Err(TutorError::BadKey),
                FakeScenario::RateLimited => Err(TutorError::RateLimited {
                    retry_after_s: Some(30),
                }),
                FakeScenario::Timeout => Err(TutorError::Timeout),
                FakeScenario::Unreachable => Err(TutorError::Unreachable { local: true }),
                FakeScenario::Server => Err(TutorError::Server { status: 503 }),
            }
        })
    }

    fn test_connection(&self) -> BoxFuture<'_, Result<Vec<String>, TutorError>> {
        Box::pin(async move {
            match self.scenario {
                FakeScenario::BadKey => Err(TutorError::BadKey),
                FakeScenario::Unreachable => Err(TutorError::Unreachable { local: true }),
                _ => Ok(vec!["fake-small".into(), "fake-large".into()]),
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contract::{AiOutput, Ctx, LineRange};
    use crate::payload::{self, DebriefProblem, LinkCatalogue, Turn};
    use crate::run::{cancel_pair, complete_validated};

    fn ctx_for(input: &payload::PayloadInput) -> Ctx {
        Ctx {
            lines: input.code.lines(),
            selection: input.selection,
            learn: input.links.learn.iter().map(|l| l.0.clone()).collect(),
            patterns: input.links.patterns.iter().cloned().collect(),
            problems: input.links.problems.iter().map(|p| p.0.clone()).collect(),
            interview_problems: input
                .debrief
                .iter()
                .map(|d| d.problem.problem_id.clone())
                .collect(),
        }
    }

    fn full(f: Feature) -> payload::PayloadInput {
        let mut input = payload::tests::input(f);
        input.links = LinkCatalogue {
            learn: vec![("arrays/two-pointers".into(), "Two pointers".into())],
            patterns: vec!["two-pointers".into()],
            problems: vec![("two-sum".into(), "Two Sum".into())],
        };
        match f {
            Feature::Followup => {
                input.review = Some("{}".into());
                input.thread = vec![Turn {
                    ai: false,
                    text: "What if?".into(),
                }];
            }
            Feature::Debrief => {
                input.debrief = vec![DebriefProblem {
                    problem: input.problem.clone(),
                    code: input.code.clone(),
                    verdict: "accepted".into(),
                }];
            }
            _ => {}
        }
        input
    }

    #[tokio::test]
    async fn every_feature_answers_validly() {
        let fake = FakeProvider::instant(FakeScenario::Ok);
        for f in Feature::ALL {
            let input = full(f);
            let p = payload::build(&input);
            let ctx = ctx_for(&input);
            let (_tx, rx) = cancel_pair();
            let out = complete_validated(&fake, &p.request, &ctx, rx)
                .await
                .unwrap_or_else(|e| panic!("{f:?}: {e}"));
            assert_eq!(out.output.feature(), f);
            assert!(!out.repaired, "{f:?}");
            if let AiOutput::Review(r) = &out.output {
                assert_eq!(r.links.len(), 3);
            }
        }
    }

    #[tokio::test]
    async fn short_code_gets_fitted_ranges_and_a_selection_one_step() {
        let fake = FakeProvider::instant(FakeScenario::Ok);
        let mut input = full(Feature::Explain);
        input.code.code = "x = 1\n".into();
        let p = payload::build(&input);
        let (_tx, rx) = cancel_pair();
        assert!(
            complete_validated(&fake, &p.request, &ctx_for(&input), rx)
                .await
                .is_ok()
        );
        let mut input = full(Feature::Explain);
        input.selection = Some(LineRange { from: 5, to: 7 });
        let p = payload::build(&input);
        let (_tx, rx) = cancel_pair();
        let out = complete_validated(&fake, &p.request, &ctx_for(&input), rx)
            .await
            .unwrap();
        let AiOutput::Explain(e) = out.output else {
            panic!()
        };
        assert_eq!(e.steps.len(), 1);
        assert_eq!(e.steps[0].lines, LineRange { from: 5, to: 7 });
    }

    #[tokio::test]
    async fn the_spoiler_scenario_leaks_a_solution() {
        let fake = FakeProvider::instant(FakeScenario::Spoiler);
        let input = full(Feature::Nudge);
        let p = payload::build(&input);
        let (_tx, rx) = cancel_pair();
        let out = complete_validated(&fake, &p.request, &ctx_for(&input), rx)
            .await
            .unwrap();
        let cut = crate::spoiler::check(
            &out.output.texts(),
            false,
            &crate::spoiler::Solutions::default(),
            &input.code.code,
        );
        assert!(matches!(cut, Some(crate::spoiler::Cut::CodeBlock { .. })));
    }

    #[tokio::test]
    async fn error_scenarios_fail_the_right_way() {
        let input = full(Feature::Nudge);
        let p = payload::build(&input);
        let ctx = ctx_for(&input);
        for (s, want) in [
            (FakeScenario::BadKey, "ai_bad_key"),
            (FakeScenario::RateLimited, "ai_rate_limited"),
            (FakeScenario::Timeout, "ai_timeout"),
            (FakeScenario::Unreachable, "ai_unreachable_local"),
            (FakeScenario::InvalidOutput, "ai_invalid_output"),
            (FakeScenario::Server, "ai_server"),
        ] {
            let (_tx, rx) = cancel_pair();
            let e = complete_validated(&FakeProvider::instant(s), &p.request, &ctx, rx)
                .await
                .unwrap_err();
            assert_eq!(e.code(), want);
        }
    }

    #[test]
    fn scenario_ids_round_trip() {
        for s in FakeScenario::ALL {
            assert_eq!(FakeScenario::parse(s.id()), Some(s));
        }
    }
}
