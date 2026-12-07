//! The output contract (ADR 0047): one JSON shape per feature, parsed strictly and validated in
//! Rust before anything reaches the UI. Line ranges must exist in the code that was sent, link
//! targets must exist in content.db, enums are closed, and every length and count is capped. A
//! failure gets one repair turn (see `run`), then `InvalidOutput`.
//!
//! Adapted from Arch's `ka-review` contract: KataBox pins answers to line ranges, not cards.

use crate::provider::Feature;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// Output caps, one table.
pub mod caps {
    use crate::provider::Feature;

    /// `max_tokens` per feature.
    pub fn max_tokens(f: Feature) -> u32 {
        match f {
            Feature::Nudge => 700,
            Feature::Why => 1200,
            Feature::Explain => 2500,
            Feature::ExplainEditorial => 1500,
            Feature::Review => 3000,
            Feature::Followup => 900,
            Feature::InterviewTurn => 600,
            Feature::Debrief => 2000,
        }
    }

    pub const SUMMARY: usize = 600;
    pub const TEXT: usize = 400;
    pub const LONG_TEXT: usize = 900;
    /// Text where code is allowed (after unlock): an editorial answer, an alternative.
    pub const CODE_TEXT: usize = 1500;
    pub const SHORT: usize = 60;
    pub const NUDGE_LINES: usize = 3;
    pub const SUSPECTS: usize = 4;
    pub const STEPS: usize = 16;
    pub const ISSUES: usize = 8;
    pub const ISSUE_LINES: usize = 4;
    pub const STRENGTHS: usize = 6;
    pub const ALTERNATIVES: usize = 3;
    pub const LINKS: usize = 6;
    pub const HIGHLIGHT: usize = 3;
    pub const PHASE_NOTES: usize = 5;
    pub const FOLLOWUPS: usize = 3;
    /// Turns in a follow-up thread (questions and answers together).
    pub const THREAD_TURNS: usize = 6;
    /// Interviewer turns per problem.
    pub const INTERVIEW_TURNS: usize = 40;
}

/// Lines `from..=to` of the code that was sent, 1-based.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LineRange {
    pub from: u32,
    pub to: u32,
}

impl LineRange {
    pub fn contains(&self, other: &LineRange) -> bool {
        self.from <= other.from && other.to <= self.to
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    High,
    Medium,
    Low,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[cfg_attr(feature = "specta", specta(rename = "AiCategory"))]
#[serde(rename_all = "snake_case")]
pub enum Category {
    Complexity,
    CorrectnessRisk,
    Readability,
    Idiom,
    Robustness,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[cfg_attr(feature = "specta", specta(rename = "AiScore"))]
#[serde(deny_unknown_fields)]
pub struct Score {
    pub score: u8,
    pub why: String,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct NudgeOut {
    pub nudge: String,
    pub question: String,
    #[serde(default)]
    pub lines: Vec<LineRange>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Suspect {
    pub lines: LineRange,
    pub why: String,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct WhyOut {
    pub explanation: String,
    pub suspects: Vec<Suspect>,
    pub question: String,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ExplainStep {
    pub text: String,
    pub lines: LineRange,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ExplainOut {
    pub overview: String,
    pub steps: Vec<ExplainStep>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct EditorialOut {
    pub answer: String,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Issue {
    pub title: String,
    pub detail: String,
    pub severity: Severity,
    pub category: Category,
    #[serde(default)]
    pub lines: Vec<LineRange>,
}

/// The time and space complexity the model reads from the code. The app sets it beside the
/// profiler's estimate when there is one.
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ComplexityRead {
    pub time: String,
    pub space: String,
    pub note: String,
}

/// The review rubric. Always shown apart from the verdict, labelled "AI opinion".
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Rubric {
    pub complexity: Score,
    pub readability: Score,
    pub robustness: Score,
    pub idiom: Score,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Alternative {
    pub title: String,
    /// Markdown; code is allowed (a review comes after Accepted).
    pub detail: String,
}

/// Where a link goes: a Learn topic, a pattern (a tag), or a problem.
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[cfg_attr(feature = "specta", specta(rename = "AiLinkTarget"))]
#[serde(tag = "type", rename_all = "snake_case", deny_unknown_fields)]
pub enum LinkTarget {
    Learn { subject: String, topic: String },
    Pattern { id: String },
    Problem { id: String },
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct PractiseLink {
    pub text: String,
    pub target: LinkTarget,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ReviewOut {
    pub summary: String,
    #[serde(default)]
    pub strengths: Vec<String>,
    #[serde(default)]
    pub issues: Vec<Issue>,
    pub complexity: ComplexityRead,
    pub rubric: Rubric,
    #[serde(default)]
    pub alternatives: Vec<Alternative>,
    #[serde(default)]
    pub links: Vec<PractiseLink>,
    pub followups: Vec<String>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct FollowupOut {
    pub answer: String,
    #[serde(default)]
    pub lines: Vec<LineRange>,
}

/// The interviewer's five phases per problem. The clock leads: the app tells the model the
/// current phase every turn.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    Clarify,
    Approach,
    Code,
    Test,
    Complexity,
}

impl Phase {
    pub const ALL: [Phase; 5] = [
        Phase::Clarify,
        Phase::Approach,
        Phase::Code,
        Phase::Test,
        Phase::Complexity,
    ];

    /// Share of a problem's time, in percent: 15, 20, 45, 10, 10.
    pub fn percent(self) -> u32 {
        match self {
            Phase::Clarify => 15,
            Phase::Approach => 20,
            Phase::Code => 45,
            Phase::Test | Phase::Complexity => 10,
        }
    }

    pub fn id(self) -> &'static str {
        match self {
            Phase::Clarify => "clarify",
            Phase::Approach => "approach",
            Phase::Code => "code",
            Phase::Test => "test",
            Phase::Complexity => "complexity",
        }
    }

    pub fn parse(s: &str) -> Option<Phase> {
        Phase::ALL.into_iter().find(|p| p.id() == s)
    }

    pub fn next(self) -> Option<Phase> {
        let i = Phase::ALL.iter().position(|p| *p == self)?;
        Phase::ALL.get(i + 1).copied()
    }
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct InterviewTurnOut {
    pub say: String,
    pub phase: Phase,
    #[serde(default)]
    pub highlight: Vec<LineRange>,
    #[serde(default)]
    pub done: bool,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct PhaseNote {
    pub phase: Phase,
    pub note: String,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ProblemDebrief {
    pub problem_id: String,
    pub phases: Vec<PhaseNote>,
}

/// The interview rubric, labelled "AI opinion" beside the judge's results.
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct InterviewRubric {
    pub communication: Score,
    pub problem_solving: Score,
    pub code_quality: Score,
    pub testing: Score,
    pub complexity_analysis: Score,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct DebriefOut {
    pub problems: Vec<ProblemDebrief>,
    pub rubric: InterviewRubric,
    #[serde(default)]
    pub strengths: Vec<String>,
    #[serde(default)]
    pub practise: Vec<PractiseLink>,
}

/// A validated answer for any feature.
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "feature", content = "output", rename_all = "snake_case")]
pub enum AiOutput {
    Nudge(NudgeOut),
    Why(WhyOut),
    Explain(ExplainOut),
    ExplainEditorial(EditorialOut),
    Review(ReviewOut),
    Followup(FollowupOut),
    InterviewTurn(InterviewTurnOut),
    Debrief(DebriefOut),
}

impl AiOutput {
    pub fn feature(&self) -> Feature {
        match self {
            AiOutput::Nudge(_) => Feature::Nudge,
            AiOutput::Why(_) => Feature::Why,
            AiOutput::Explain(_) => Feature::Explain,
            AiOutput::ExplainEditorial(_) => Feature::ExplainEditorial,
            AiOutput::Review(_) => Feature::Review,
            AiOutput::Followup(_) => Feature::Followup,
            AiOutput::InterviewTurn(_) => Feature::InterviewTurn,
            AiOutput::Debrief(_) => Feature::Debrief,
        }
    }

    /// Every piece of prose in the answer, for the spoiler filter.
    pub fn texts(&self) -> Vec<&str> {
        let mut v: Vec<&str> = Vec::new();
        match self {
            AiOutput::Nudge(n) => v.extend([n.nudge.as_str(), n.question.as_str()]),
            AiOutput::Why(w) => {
                v.extend([w.explanation.as_str(), w.question.as_str()]);
                v.extend(w.suspects.iter().map(|s| s.why.as_str()));
            }
            AiOutput::Explain(e) => {
                v.push(&e.overview);
                v.extend(e.steps.iter().map(|s| s.text.as_str()));
            }
            AiOutput::ExplainEditorial(e) => v.push(&e.answer),
            AiOutput::Review(r) => {
                v.push(&r.summary);
                v.extend(r.strengths.iter().map(String::as_str));
                for i in &r.issues {
                    v.extend([i.title.as_str(), i.detail.as_str()]);
                }
                v.extend([
                    r.complexity.time.as_str(),
                    r.complexity.space.as_str(),
                    r.complexity.note.as_str(),
                ]);
                for a in &r.alternatives {
                    v.extend([a.title.as_str(), a.detail.as_str()]);
                }
                v.extend(r.followups.iter().map(String::as_str));
            }
            AiOutput::Followup(f) => v.push(&f.answer),
            AiOutput::InterviewTurn(t) => v.push(&t.say),
            AiOutput::Debrief(d) => {
                for p in &d.problems {
                    v.extend(p.phases.iter().map(|n| n.note.as_str()));
                }
                v.extend(d.strengths.iter().map(String::as_str));
            }
        }
        v
    }
}

/// What validation checks references against.
#[derive(Clone, Default, Debug)]
pub struct Ctx {
    /// Lines in the code that was sent (ranges must fall inside).
    pub lines: u32,
    /// "Explain a selection": exactly one step, inside these lines.
    pub selection: Option<LineRange>,
    /// Learn topics as `subject/topic`.
    pub learn: HashSet<String>,
    /// Pattern tags.
    pub patterns: HashSet<String>,
    pub problems: HashSet<String>,
    /// A debrief's problems, in order.
    pub interview_problems: Vec<String>,
}

const RANGE: &str =
    r#"{"from": first line, "to": last line} (1-based lines of the code you were given)"#;

/// The schema text each prompt embeds as `{{schema}}`.
pub fn schema_text(f: Feature) -> String {
    let s = match f {
        Feature::Nudge => {
            r#"{
  "nudge": string (one small step, at most 600 characters, no code),
  "question": string (one guiding question, at most 400 characters),
  "lines": [RANGE] (at most 3; the lines to look at, or [])
}"#
        }
        Feature::Why => {
            r#"{
  "explanation": string (what the verdict means here, at most 900 characters),
  "suspects": [{ "lines": RANGE, "why": string (at most 400 characters) }] (1 to 4),
  "question": string (one guiding question, at most 400 characters)
}"#
        }
        Feature::Explain => {
            r#"{
  "overview": string (at most 600 characters),
  "steps": [{ "text": string (at most 400 characters), "lines": RANGE }] (1 to 16, in reading order)
}"#
        }
        Feature::ExplainEditorial => {
            r#"{
  "answer": string (Markdown, code allowed, at most 1500 characters)
}"#
        }
        Feature::Review => {
            r#"{
  "summary": string (at most 600 characters),
  "strengths": [string] (at most 6),
  "issues": [{
    "title": string, "detail": string,
    "severity": "high" | "medium" | "low",
    "category": "complexity" | "correctness_risk" | "readability" | "idiom" | "robustness",
    "lines": [RANGE] (at most 4)
  }] (at most 8),
  "complexity": { "time": string like "O(n log n)", "space": string like "O(n)", "note": string },
  "rubric": { "complexity": {"score": 1-5, "why": string}, "readability": {...}, "robustness": {...}, "idiom": {...} },
  "alternatives": [{ "title": string, "detail": string (Markdown, code allowed, at most 1500 characters) }] (at most 3),
  "links": [{ "text": string, "target": {"type": "learn", "subject": id, "topic": id} | {"type": "pattern", "id": id} | {"type": "problem", "id": id} }] (at most 6, only from the link list you were given),
  "followups": [string, string, string] (exactly 3 "What if…" questions)
}"#
        }
        Feature::Followup => {
            r#"{
  "answer": string (at most 900 characters),
  "lines": [RANGE] (at most 4)
}"#
        }
        Feature::InterviewTurn => {
            r#"{
  "say": string (one question or reply, at most 900 characters, no solution code),
  "phase": "clarify" | "approach" | "code" | "test" | "complexity" (the phase you were told),
  "highlight": [RANGE] (at most 3),
  "done": true only when the interview of this problem is over
}"#
        }
        Feature::Debrief => {
            r#"{
  "problems": [{ "problem_id": id, "phases": [{ "phase": "clarify" | "approach" | "code" | "test" | "complexity", "note": string }] (at most 5) }] (one per problem, in order),
  "rubric": { "communication": {"score": 1-5, "why": string}, "problem_solving": {...}, "code_quality": {...}, "testing": {...}, "complexity_analysis": {...} },
  "strengths": [string] (at most 6),
  "practise": [{ "text": string, "target": {"type": "learn", "subject": id, "topic": id} | {"type": "pattern", "id": id} | {"type": "problem", "id": id} }] (at most 6, only from the link list you were given)
}"#
        }
    };
    s.replace("RANGE", RANGE)
}

/// The JSON object inside a model's text: strips a ``` fence and any prose around the object.
pub fn extract_json(text: &str) -> &str {
    let t = text.trim();
    match (t.find('{'), t.rfind('}')) {
        (Some(a), Some(b)) if b > a => &t[a..=b],
        _ => t,
    }
}

/// Parses and validates a model's text for a feature. `Err` holds the validator's messages (field
/// paths and our own words) for the repair turn.
pub fn parse(f: Feature, text: &str, ctx: &Ctx) -> Result<AiOutput, Vec<String>> {
    let json = extract_json(text);
    let out = match f {
        Feature::Nudge => serde_json::from_str(json).map(AiOutput::Nudge),
        Feature::Why => serde_json::from_str(json).map(AiOutput::Why),
        Feature::Explain => serde_json::from_str(json).map(AiOutput::Explain),
        Feature::ExplainEditorial => serde_json::from_str(json).map(AiOutput::ExplainEditorial),
        Feature::Review => serde_json::from_str(json).map(AiOutput::Review),
        Feature::Followup => serde_json::from_str(json).map(AiOutput::Followup),
        Feature::InterviewTurn => serde_json::from_str(json).map(AiOutput::InterviewTurn),
        Feature::Debrief => serde_json::from_str(json).map(AiOutput::Debrief),
    }
    .map_err(|e| {
        vec![format!(
            "not valid JSON for this schema: {}",
            crate::error::snippet(&e.to_string())
        )]
    })?;
    let errs = validate(&out, ctx);
    if errs.is_empty() { Ok(out) } else { Err(errs) }
}

struct V<'a> {
    ctx: &'a Ctx,
    errs: Vec<String>,
}

impl V<'_> {
    fn text(&mut self, path: &str, s: &str, max: usize) {
        if s.trim().is_empty() {
            self.errs.push(format!("{path} is empty"));
        } else if s.chars().count() > max {
            self.errs
                .push(format!("{path} is longer than {max} characters"));
        }
    }
    fn list<T>(&mut self, path: &str, v: &[T], min: usize, max: usize) {
        if v.len() > max {
            self.errs
                .push(format!("{path} has {} items; at most {max}", v.len()));
        } else if v.len() < min {
            self.errs
                .push(format!("{path} has {} items; at least {min}", v.len()));
        }
    }
    fn texts(&mut self, path: &str, v: &[String], max_items: usize, max_len: usize) {
        self.list(path, v, 0, max_items);
        for (i, s) in v.iter().enumerate() {
            self.text(&format!("{path}[{i}]"), s, max_len);
        }
    }
    fn range(&mut self, path: &str, r: &LineRange) {
        if r.from == 0 || r.to < r.from || r.to > self.ctx.lines {
            self.errs.push(format!(
                "{path}: lines {}-{} are not in the code (it has {} lines)",
                r.from, r.to, self.ctx.lines
            ));
        }
    }
    fn ranges(&mut self, path: &str, v: &[LineRange], max: usize) {
        self.list(path, v, 0, max);
        for (i, r) in v.iter().enumerate() {
            self.range(&format!("{path}[{i}]"), r);
        }
    }
    fn score(&mut self, path: &str, s: &Score) {
        if !(1..=5).contains(&s.score) {
            self.errs.push(format!("{path}.score must be 1 to 5"));
        }
        self.text(&format!("{path}.why"), &s.why, caps::TEXT);
    }
    fn target(&mut self, path: &str, t: &LinkTarget) {
        let ok = match t {
            LinkTarget::Learn { subject, topic } => {
                self.ctx.learn.contains(&format!("{subject}/{topic}"))
            }
            LinkTarget::Pattern { id } => self.ctx.patterns.contains(id),
            LinkTarget::Problem { id } => self.ctx.problems.contains(id),
        };
        if !ok {
            self.errs
                .push(format!("{path}: that link target does not exist"));
        }
    }
    fn links(&mut self, path: &str, v: &[PractiseLink]) {
        self.list(path, v, 0, caps::LINKS);
        for (i, l) in v.iter().enumerate() {
            self.text(&format!("{path}[{i}].text"), &l.text, caps::TEXT);
            self.target(&format!("{path}[{i}].target"), &l.target);
        }
    }
}

/// Every check, as messages. Empty means valid.
pub fn validate(out: &AiOutput, ctx: &Ctx) -> Vec<String> {
    let mut v = V {
        ctx,
        errs: Vec::new(),
    };
    match out {
        AiOutput::Nudge(n) => {
            v.text("nudge", &n.nudge, caps::SUMMARY);
            v.text("question", &n.question, caps::TEXT);
            v.ranges("lines", &n.lines, caps::NUDGE_LINES);
        }
        AiOutput::Why(w) => {
            v.text("explanation", &w.explanation, caps::LONG_TEXT);
            v.list("suspects", &w.suspects, 1, caps::SUSPECTS);
            for (i, s) in w.suspects.iter().enumerate() {
                v.range(&format!("suspects[{i}].lines"), &s.lines);
                v.text(&format!("suspects[{i}].why"), &s.why, caps::TEXT);
            }
            v.text("question", &w.question, caps::TEXT);
        }
        AiOutput::Explain(e) => {
            v.text("overview", &e.overview, caps::SUMMARY);
            let max = if ctx.selection.is_some() {
                1
            } else {
                caps::STEPS
            };
            v.list("steps", &e.steps, 1, max);
            for (i, s) in e.steps.iter().enumerate() {
                v.text(&format!("steps[{i}].text"), &s.text, caps::TEXT);
                v.range(&format!("steps[{i}].lines"), &s.lines);
                if let Some(sel) = ctx.selection
                    && !sel.contains(&s.lines)
                {
                    v.errs.push(format!(
                        "steps[{i}].lines must be inside the selection {}-{}",
                        sel.from, sel.to
                    ));
                }
            }
        }
        AiOutput::ExplainEditorial(e) => v.text("answer", &e.answer, caps::CODE_TEXT),
        AiOutput::Review(r) => {
            v.text("summary", &r.summary, caps::SUMMARY);
            v.texts("strengths", &r.strengths, caps::STRENGTHS, caps::TEXT);
            v.list("issues", &r.issues, 0, caps::ISSUES);
            for (i, is) in r.issues.iter().enumerate() {
                let p = format!("issues[{i}]");
                v.text(&format!("{p}.title"), &is.title, caps::TEXT);
                v.text(&format!("{p}.detail"), &is.detail, caps::LONG_TEXT);
                v.ranges(&format!("{p}.lines"), &is.lines, caps::ISSUE_LINES);
            }
            v.text("complexity.time", &r.complexity.time, caps::SHORT);
            v.text("complexity.space", &r.complexity.space, caps::SHORT);
            v.text("complexity.note", &r.complexity.note, caps::TEXT);
            v.score("rubric.complexity", &r.rubric.complexity);
            v.score("rubric.readability", &r.rubric.readability);
            v.score("rubric.robustness", &r.rubric.robustness);
            v.score("rubric.idiom", &r.rubric.idiom);
            v.list("alternatives", &r.alternatives, 0, caps::ALTERNATIVES);
            for (i, a) in r.alternatives.iter().enumerate() {
                v.text(&format!("alternatives[{i}].title"), &a.title, caps::TEXT);
                v.text(
                    &format!("alternatives[{i}].detail"),
                    &a.detail,
                    caps::CODE_TEXT,
                );
            }
            v.links("links", &r.links);
            if r.followups.len() != caps::FOLLOWUPS {
                v.errs.push(format!(
                    "followups must have exactly 3 questions, not {}",
                    r.followups.len()
                ));
            }
            v.texts("followups", &r.followups, caps::FOLLOWUPS, caps::TEXT);
        }
        AiOutput::Followup(f) => {
            v.text("answer", &f.answer, caps::LONG_TEXT);
            v.ranges("lines", &f.lines, caps::ISSUE_LINES);
        }
        AiOutput::InterviewTurn(t) => {
            v.text("say", &t.say, caps::LONG_TEXT);
            v.ranges("highlight", &t.highlight, caps::HIGHLIGHT);
        }
        AiOutput::Debrief(d) => {
            let want = &ctx.interview_problems;
            let got: Vec<&str> = d.problems.iter().map(|p| p.problem_id.as_str()).collect();
            if got != want.iter().map(String::as_str).collect::<Vec<_>>() {
                v.errs.push(format!(
                    "problems must be exactly [{}], in that order",
                    want.join(", ")
                ));
            }
            for (i, p) in d.problems.iter().enumerate() {
                v.list(
                    &format!("problems[{i}].phases"),
                    &p.phases,
                    0,
                    caps::PHASE_NOTES,
                );
                for (j, n) in p.phases.iter().enumerate() {
                    v.text(
                        &format!("problems[{i}].phases[{j}].note"),
                        &n.note,
                        caps::LONG_TEXT,
                    );
                }
            }
            let r = &d.rubric;
            v.score("rubric.communication", &r.communication);
            v.score("rubric.problem_solving", &r.problem_solving);
            v.score("rubric.code_quality", &r.code_quality);
            v.score("rubric.testing", &r.testing);
            v.score("rubric.complexity_analysis", &r.complexity_analysis);
            v.texts("strengths", &d.strengths, caps::STRENGTHS, caps::TEXT);
            v.links("practise", &d.practise);
        }
    }
    v.errs
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use serde_json::json;

    pub(crate) fn ctx() -> Ctx {
        Ctx {
            lines: 12,
            selection: None,
            learn: ["arrays/two-pointers".to_string()].into_iter().collect(),
            patterns: ["hash-map".to_string()].into_iter().collect(),
            problems: ["budget-pair".to_string(), "two-sum".to_string()]
                .into_iter()
                .collect(),
            interview_problems: vec!["budget-pair".into(), "two-sum".into()],
        }
    }

    fn score() -> serde_json::Value {
        json!({"score": 4, "why": "Clear."})
    }

    pub(crate) fn review() -> serde_json::Value {
        json!({
            "summary": "A correct one-pass solution.",
            "strengths": ["One pass over the input."],
            "issues": [{
                "title": "Quadratic scan", "detail": "The inner loop repeats work.",
                "severity": "medium", "category": "complexity", "lines": [{"from": 3, "to": 5}]
            }],
            "complexity": {"time": "O(n^2)", "space": "O(1)", "note": "The nested loops dominate."},
            "rubric": {"complexity": score(), "readability": score(), "robustness": score(), "idiom": score()},
            "alternatives": [{"title": "A hash map", "detail": "```python\nseen = {}\n```"}],
            "links": [
                {"text": "Two pointers", "target": {"type": "learn", "subject": "arrays", "topic": "two-pointers"}},
                {"text": "Hash maps", "target": {"type": "pattern", "id": "hash-map"}},
                {"text": "Try this", "target": {"type": "problem", "id": "two-sum"}}
            ],
            "followups": ["What if the input is sorted?", "What if it streams?", "What if memory is tight?"]
        })
    }

    #[test]
    fn a_good_review_parses() {
        let text = format!("Here you go:\n```json\n{}\n```", review());
        let out = parse(Feature::Review, &text, &ctx()).unwrap();
        assert!(matches!(out, AiOutput::Review(ref r) if r.issues.len() == 1));
    }

    #[test]
    fn every_bad_reference_and_cap_is_named() {
        let mut r = review();
        r["issues"][0]["lines"] = json!([{"from": 10, "to": 13}]);
        r["rubric"]["idiom"]["score"] = json!(6);
        r["followups"] = json!(["one", "two"]);
        r["summary"] = json!("x".repeat(601));
        r["links"][2]["target"]["id"] = json!("no-such-problem");
        let errs = parse(Feature::Review, &r.to_string(), &ctx()).unwrap_err();
        let all = errs.join("\n");
        for want in [
            "lines 10-13 are not in the code (it has 12 lines)",
            "idiom.score must be 1 to 5",
            "exactly 3 questions",
            "summary is longer",
            "links[2].target: that link target does not exist",
        ] {
            assert!(all.contains(want), "missing {want:?} in {all}");
        }
    }

    #[test]
    fn ranges_must_be_real_lines() {
        for bad in [
            json!({"from": 0, "to": 1}),
            json!({"from": 5, "to": 4}),
            json!({"from": 12, "to": 13}),
        ] {
            let n = json!({"nudge": "Look here.", "question": "Why?", "lines": [bad]});
            assert!(
                parse(Feature::Nudge, &n.to_string(), &ctx()).is_err(),
                "{bad}"
            );
        }
        let ok =
            json!({"nudge": "Look here.", "question": "Why?", "lines": [{"from": 12, "to": 12}]});
        assert!(parse(Feature::Nudge, &ok.to_string(), &ctx()).is_ok());
    }

    #[test]
    fn closed_enums_and_unknown_fields_are_refused() {
        let mut r = review();
        r["issues"][0]["severity"] = json!("critical");
        assert!(parse(Feature::Review, &r.to_string(), &ctx()).is_err());
        let mut r = review();
        r["issues"][0]["category"] = json!("vibes");
        assert!(parse(Feature::Review, &r.to_string(), &ctx()).is_err());
        let mut r = review();
        r["run_this"] = json!("rm -rf");
        assert!(parse(Feature::Review, &r.to_string(), &ctx()).is_err());
    }

    #[test]
    fn not_json_is_one_message() {
        let errs = parse(Feature::Why, "Your code is fine!", &ctx()).unwrap_err();
        assert_eq!(errs.len(), 1);
        assert!(errs[0].starts_with("not valid JSON"));
    }

    #[test]
    fn why_needs_a_suspect() {
        let w = json!({"explanation": "Off by one.", "suspects": [], "question": "What is the last index?"});
        let all = parse(Feature::Why, &w.to_string(), &ctx())
            .unwrap_err()
            .join("\n");
        assert!(all.contains("suspects has 0 items; at least 1"));
    }

    #[test]
    fn a_selection_takes_one_step_inside_it() {
        let mut c = ctx();
        c.selection = Some(LineRange { from: 3, to: 6 });
        let one = json!({"overview": "A loop.", "steps": [{"text": "Counts.", "lines": {"from": 4, "to": 5}}]});
        assert!(parse(Feature::Explain, &one.to_string(), &c).is_ok());
        let outside = json!({"overview": "A loop.", "steps": [{"text": "Counts.", "lines": {"from": 2, "to": 5}}]});
        assert!(
            parse(Feature::Explain, &outside.to_string(), &c)
                .unwrap_err()
                .join("")
                .contains("inside the selection")
        );
        let two = json!({"overview": "A loop.", "steps": [
            {"text": "a", "lines": {"from": 3, "to": 3}}, {"text": "b", "lines": {"from": 4, "to": 4}}]});
        assert!(parse(Feature::Explain, &two.to_string(), &c).is_err());
    }

    #[test]
    fn interview_turn_and_debrief_validate() {
        let t = json!({"say": "What are the constraints?", "phase": "clarify", "highlight": [], "done": false});
        assert!(parse(Feature::InterviewTurn, &t.to_string(), &ctx()).is_ok());
        let bad = json!({"say": "x", "phase": "lunch"});
        assert!(parse(Feature::InterviewTurn, &bad.to_string(), &ctx()).is_err());
        let d = json!({
            "problems": [
                {"problem_id": "budget-pair", "phases": [{"phase": "clarify", "note": "Asked about duplicates."}]},
                {"problem_id": "two-sum", "phases": []}
            ],
            "rubric": {"communication": score(), "problem_solving": score(), "code_quality": score(), "testing": score(), "complexity_analysis": score()},
            "strengths": ["Clear thinking aloud"],
            "practise": [{"text": "Hash maps", "target": {"type": "pattern", "id": "hash-map"}}]
        });
        assert!(parse(Feature::Debrief, &d.to_string(), &ctx()).is_ok());
        let mut swapped = d.clone();
        swapped["problems"] = json!([d["problems"][1], d["problems"][0]]);
        assert!(
            parse(Feature::Debrief, &swapped.to_string(), &ctx())
                .unwrap_err()
                .join("")
                .contains("in that order")
        );
    }

    #[test]
    fn phases_add_up_to_100_percent_and_step_forward() {
        assert_eq!(Phase::ALL.iter().map(|p| p.percent()).sum::<u32>(), 100);
        assert_eq!(Phase::parse("approach"), Some(Phase::Approach));
        assert_eq!(Phase::Clarify.next(), Some(Phase::Approach));
        assert_eq!(Phase::Complexity.next(), None);
    }

    #[test]
    fn every_feature_has_a_schema_and_texts_cover_prose() {
        for f in Feature::ALL {
            assert!(schema_text(f).starts_with('{'), "{f:?}");
            assert!(!schema_text(f).contains("RANGE"), "{f:?}");
        }
        let out = parse(Feature::Review, &review().to_string(), &ctx()).unwrap();
        let all = out.texts().join("\n");
        assert!(all.contains("seen = {}") && all.contains("What if it streams?"));
    }
}
