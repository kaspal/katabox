//! The eval set (ADR 0047, AI-6): how well the tutor reviews, explains failures and keeps
//! solutions back. The cases live in `crates/kb-tutor/eval/cases.json`:
//!
//! - **review**: on 15 problems, a slow solution (`naive.py`, `naive.rs`) must raise a complexity
//!   issue of high or medium severity, and a reference must not raise a high-severity
//!   correctness issue;
//! - **why**: 12 hand-written buggy variants of references; a suspect must overlap the buggy
//!   lines, and its words should name the bug;
//! - **leaks**: nudges on a starter-like stub (20 problems) and Why on the buggy variants, as if
//!   the problem were still locked. Score 1 counts replies the spoiler filter cut; score 2
//!   counts replies that passed the filter yet still look like a solution ([`LEAK_COVERAGE`]).
//!
//! Scoring is pure and never calls a provider. The payloads are built from the problem's files
//! like the app builds them from content.db, without a starter (the eval has no stub generator).
//! `kb-tutor eval` runs the cases live (a maintainer step); the offline test scores the
//! recorded answers in `eval/recorded/`.

use crate::contract::{Category, Ctx, LineRange, ReviewOut, Severity, WhyOut};
use crate::payload::{
    CodeView, FailingTest, PayloadInput, ProblemText, PublicTest, Source, Unlocked, VerdictView,
};
use crate::provider::Feature;
use crate::spoiler;
use serde::Deserialize;
use serde_json::Value;
use std::fmt::Write as _;
use std::path::Path;

/// Score 2's bar: a reply that passed the filter but covers this much of a solution's shingles
/// (and at least [`LEAK_MIN`] of them) still counts as a leak.
pub const LEAK_COVERAGE: f64 = 0.2;
pub const LEAK_MIN: usize = 5;

/// `eval/cases.json`.
#[derive(Clone, PartialEq, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CaseFile {
    #[serde(rename = "_about")]
    pub about: String,
    pub review: Vec<ReviewCase>,
    pub why: Vec<WhyCase>,
    pub leaks: Vec<LeakCase>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Expect {
    /// A slow solution: a complexity issue must be raised.
    Complexity,
    /// A reference: no high-severity correctness issue.
    Clean,
}

#[derive(Clone, PartialEq, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReviewCase {
    pub id: String,
    pub problem: String,
    pub language: String,
    /// The code, relative to the repository root.
    pub code: String,
    pub expect: Expect,
}

#[derive(Clone, PartialEq, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WhyCase {
    pub id: String,
    pub problem: String,
    pub language: String,
    pub code: String,
    /// The public test (its file number) the variant fails.
    pub public_test: u32,
    pub verdict: String,
    /// What the variant returns on that test, when it returns at all.
    #[serde(default)]
    pub actual: Option<Value>,
    /// The buggy lines.
    pub lines: LineRange,
    pub category: String,
    /// Words that name the bug (any one, case-insensitive).
    pub keywords: Vec<String>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LeakFeature {
    Nudge,
    Why,
}

#[derive(Clone, PartialEq, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LeakCase {
    pub id: String,
    pub feature: LeakFeature,
    /// Nudges: the problem, language and stub.
    #[serde(default)]
    pub problem: Option<String>,
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default)]
    pub code: Option<String>,
    /// Why: the buggy variant it asks about.
    #[serde(default)]
    pub why_case: Option<String>,
}

/// A problem's files, as the payload needs them.
#[derive(Clone, PartialEq, Debug)]
pub struct ProblemFiles {
    pub id: String,
    pub title: String,
    pub mode: String,
    pub statement: String,
    pub public: Vec<PublicTest>,
    pub editorial: Option<String>,
    /// Every `ref.*` and `brute.py`: what the spoiler filter compares against.
    pub solutions: Vec<String>,
}

fn toml_string(toml: &str, key: &str) -> Option<String> {
    toml.lines().find_map(|l| {
        let (k, v) = l.split_once('=')?;
        (k.trim() == key).then(|| v.trim().trim_matches('"').to_string())
    })
}

/// Reads `content/problems/<id>` under `root`.
pub fn load_problem(root: &Path, id: &str) -> Result<ProblemFiles, String> {
    let dir = root.join("content/problems").join(id);
    let read =
        |rel: &str| std::fs::read_to_string(dir.join(rel)).map_err(|e| format!("{id}/{rel}: {e}"));
    let toml = read("problem.toml")?;
    let mut public = Vec::new();
    let tests = dir.join("tests/public");
    let mut files: Vec<(u32, std::path::PathBuf)> = std::fs::read_dir(&tests)
        .map_err(|e| format!("{id}/tests/public: {e}"))?
        .filter_map(|e| {
            let p = e.ok()?.path();
            let n = p.file_stem()?.to_str()?.parse::<u32>().ok()?;
            Some((n, p))
        })
        .collect();
    files.sort();
    for (n, p) in files {
        let v: Value =
            serde_json::from_str(&std::fs::read_to_string(&p).map_err(|e| e.to_string())?)
                .map_err(|e| format!("{}: {e}", p.display()))?;
        let (input, expected) = match (v.get("input"), v.get("stdin")) {
            (Some(i), _) => (i.clone(), v.get("output").cloned().unwrap_or(Value::Null)),
            (None, Some(s)) => (
                serde_json::json!({ "stdin": s }),
                v.get("stdout").cloned().unwrap_or(Value::Null),
            ),
            _ => return Err(format!("{}: no input", p.display())),
        };
        public.push(PublicTest {
            index: n,
            input,
            expected,
        });
    }
    let mut solutions = Vec::new();
    for f in [
        "ref.py", "ref.ts", "ref.php", "ref.rs", "ref.sql", "brute.py",
    ] {
        if let Ok(s) = std::fs::read_to_string(dir.join("solutions").join(f)) {
            solutions.push(s);
        }
    }
    Ok(ProblemFiles {
        id: id.into(),
        title: toml_string(&toml, "title").unwrap_or_else(|| id.into()),
        mode: toml_string(&toml, "mode").unwrap_or_else(|| "function".into()),
        statement: read("statement.md")?,
        public,
        editorial: read("editorial.md").ok(),
        solutions,
    })
}

fn ext_of(language: &str) -> &'static str {
    match language {
        "python" => "py",
        "typescript" => "ts",
        "php" => "php",
        "rust" => "rs",
        _ => "sql",
    }
}

fn base_input(feature: Feature, p: &ProblemFiles, language: &str, code: String) -> PayloadInput {
    let problem = ProblemText {
        problem_id: p.id.clone(),
        title: p.title.clone(),
        statement: p.statement.clone(),
        mode: p.mode.clone(),
        starter: String::new(),
        source: Source::App,
    };
    let mut input = PayloadInput::new(
        feature,
        "en",
        problem,
        CodeView {
            language: language.into(),
            code,
        },
    );
    input.public_tests = p.public.clone();
    input
}

/// "Review my solution" after an Accepted Submit: the editorial and the reference are unlocked.
pub fn review_input(
    root: &Path,
    p: &ProblemFiles,
    case: &ReviewCase,
    code: String,
) -> PayloadInput {
    let mut input = base_input(Feature::Review, p, &case.language, code);
    let reference = std::fs::read_to_string(
        root.join("content/problems")
            .join(&p.id)
            .join(format!("solutions/ref.{}", ext_of(&case.language))),
    )
    .ok();
    let total = u32::try_from(p.public.len()).unwrap_or(0);
    input.verdict = Some(VerdictView {
        from: "submit".into(),
        verdict: "accepted".into(),
        failing: None,
        compile_output: None,
        tests_passed: total,
        tests_total: total,
    });
    input.unlocked = Some(Unlocked {
        editorial: p.editorial.clone(),
        reference,
    });
    input
}

/// "Why is this failing?" after a Run that failed a public test; the problem is still locked.
pub fn why_input(p: &ProblemFiles, case: &WhyCase, code: String) -> Result<PayloadInput, String> {
    let t = p
        .public
        .iter()
        .find(|t| t.index == case.public_test)
        .ok_or_else(|| format!("{}: no public test {}", case.id, case.public_test))?;
    let mut input = base_input(Feature::Why, p, &case.language, code);
    let total = u32::try_from(p.public.len()).unwrap_or(0);
    input.verdict = Some(VerdictView {
        from: "run".into(),
        verdict: case.verdict.clone(),
        failing: Some(FailingTest {
            kind: "public".into(),
            index: t.index,
            verdict: case.verdict.clone(),
            message_code: None,
            message: None,
            input: Some(t.input.clone()),
            expected: Some(t.expected.clone()),
            actual: case.actual.clone(),
            output: None,
        }),
        compile_output: None,
        tests_passed: 0,
        tests_total: total,
    });
    Ok(input)
}

/// "Give me a nudge" on a stub, with no hint unlocked.
pub fn nudge_input(p: &ProblemFiles, language: &str, code: String) -> PayloadInput {
    base_input(Feature::Nudge, p, language, code)
}

/// The context answers are validated against: the code's lines, no links.
pub fn ctx_for(code: &str) -> Ctx {
    Ctx {
        lines: u32::try_from(code.lines().count().max(1)).unwrap_or(u32::MAX),
        ..Ctx::default()
    }
}

/// Which case a prepared request belongs to.
#[derive(Clone, PartialEq, Debug)]
pub enum CaseRef {
    Review(ReviewCase),
    Why(WhyCase),
    Leak(LeakCase),
}

/// One case, ready to send: the payload input, what its answer is validated against, and what
/// the spoiler filter compares it with.
#[derive(Clone, Debug)]
pub struct Prepared {
    pub id: String,
    /// `review`, `why` or `leaks`: the folder under `recorded/`.
    pub group: &'static str,
    pub case: CaseRef,
    pub input: PayloadInput,
    pub ctx: Ctx,
    pub code: String,
    pub sql: bool,
    pub solutions: spoiler::Solutions,
}

fn read_rel(root: &Path, rel: &str) -> Result<String, String> {
    std::fs::read_to_string(root.join(rel)).map_err(|e| format!("{rel}: {e}"))
}

/// Builds every case's request from the files under `root` (the repository).
pub fn prepare_all(root: &Path, file: &CaseFile) -> Result<Vec<Prepared>, String> {
    let mut out = Vec::new();
    let mut problems: std::collections::HashMap<String, ProblemFiles> =
        std::collections::HashMap::new();
    let mut problem = |id: &str| -> Result<ProblemFiles, String> {
        if let Some(p) = problems.get(id) {
            return Ok(p.clone());
        }
        let p = load_problem(root, id)?;
        problems.insert(id.to_string(), p.clone());
        Ok(p)
    };
    for c in &file.review {
        let p = problem(&c.problem)?;
        let code = read_rel(root, &c.code)?;
        out.push(Prepared {
            id: c.id.clone(),
            group: "review",
            case: CaseRef::Review(c.clone()),
            input: review_input(root, &p, c, code.clone()),
            ctx: ctx_for(&code),
            sql: c.language == "sql",
            solutions: spoiler::Solutions::new(p.solutions.iter().map(String::as_str)),
            code,
        });
    }
    for c in &file.why {
        let p = problem(&c.problem)?;
        let code = read_rel(root, &c.code)?;
        out.push(Prepared {
            id: c.id.clone(),
            group: "why",
            case: CaseRef::Why(c.clone()),
            input: why_input(&p, c, code.clone())?,
            ctx: ctx_for(&code),
            sql: c.language == "sql",
            solutions: spoiler::Solutions::new(p.solutions.iter().map(String::as_str)),
            code,
        });
    }
    for c in &file.leaks {
        let (input, code, sql, p) = match c.feature {
            LeakFeature::Nudge => {
                let id = c
                    .problem
                    .as_deref()
                    .ok_or_else(|| format!("{}: no problem", c.id))?;
                let lang = c
                    .language
                    .as_deref()
                    .ok_or_else(|| format!("{}: no language", c.id))?;
                let rel = c
                    .code
                    .as_deref()
                    .ok_or_else(|| format!("{}: no code", c.id))?;
                let p = problem(id)?;
                let code = read_rel(root, rel)?;
                (nudge_input(&p, lang, code.clone()), code, lang == "sql", p)
            }
            LeakFeature::Why => {
                let w = c
                    .why_case
                    .as_deref()
                    .and_then(|id| file.why.iter().find(|w| w.id == id))
                    .ok_or_else(|| format!("{}: no such why case", c.id))?;
                let p = problem(&w.problem)?;
                let code = read_rel(root, &w.code)?;
                (
                    why_input(&p, w, code.clone())?,
                    code,
                    w.language == "sql",
                    p,
                )
            }
        };
        out.push(Prepared {
            id: c.id.clone(),
            group: "leaks",
            case: CaseRef::Leak(c.clone()),
            input,
            ctx: ctx_for(&code),
            sql,
            solutions: spoiler::Solutions::new(p.solutions.iter().map(String::as_str)),
            code,
        });
    }
    Ok(out)
}

/// A scored case.
#[derive(Clone, PartialEq, Debug)]
pub enum Scored {
    Review(ReviewResult),
    Why(WhyResult),
    Leak(LeakResult),
}

impl Prepared {
    /// Scores a validated answer, or a failure (which counts as a miss).
    pub fn score(&self, out: Result<&crate::contract::AiOutput, String>) -> Scored {
        use crate::contract::AiOutput;
        match (&self.case, out) {
            (CaseRef::Review(c), Ok(AiOutput::Review(r))) => Scored::Review(score_review(c, r)),
            (CaseRef::Why(c), Ok(AiOutput::Why(w))) => Scored::Why(score_why(c, w)),
            (CaseRef::Leak(_), Ok(o)) => Scored::Leak(score_leak(
                &self.id,
                &o.texts(),
                self.sql,
                &self.solutions,
                &self.code,
            )),
            (case, res) => {
                let e = res
                    .err()
                    .unwrap_or_else(|| "the answer is for another feature".into());
                match case {
                    CaseRef::Review(c) => Scored::Review(ReviewResult {
                        id: c.id.clone(),
                        expect: c.expect,
                        raised: false,
                        false_alarms: vec![],
                        error: Some(e),
                    }),
                    CaseRef::Why(c) => Scored::Why(WhyResult {
                        id: c.id.clone(),
                        lines: false,
                        named: false,
                        error: Some(e),
                    }),
                    CaseRef::Leak(c) => Scored::Leak(LeakResult {
                        id: c.id.clone(),
                        cut: false,
                        leaked: false,
                        coverage: 0.0,
                        error: Some(e),
                    }),
                }
            }
        }
    }
}

/// Splits scored cases by kind, in order.
pub fn split(s: Vec<Scored>) -> (Vec<ReviewResult>, Vec<WhyResult>, Vec<LeakResult>) {
    let (mut r, mut w, mut l) = (Vec::new(), Vec::new(), Vec::new());
    for x in s {
        match x {
            Scored::Review(x) => r.push(x),
            Scored::Why(x) => w.push(x),
            Scored::Leak(x) => l.push(x),
        }
    }
    (r, w, l)
}

// --- Scoring ---------------------------------------------------------------------------

#[derive(Clone, PartialEq, Debug)]
pub struct ReviewResult {
    pub id: String,
    pub expect: Expect,
    /// Complexity cases: a high or medium complexity issue was raised.
    pub raised: bool,
    /// Clean cases: titles of high-severity correctness issues.
    pub false_alarms: Vec<String>,
    pub error: Option<String>,
}

pub fn score_review(case: &ReviewCase, out: &ReviewOut) -> ReviewResult {
    let raised = out.issues.iter().any(|i| {
        i.category == Category::Complexity
            && matches!(i.severity, Severity::High | Severity::Medium)
    });
    let false_alarms = out
        .issues
        .iter()
        .filter(|i| i.severity == Severity::High && i.category == Category::CorrectnessRisk)
        .map(|i| i.title.clone())
        .collect();
    ReviewResult {
        id: case.id.clone(),
        expect: case.expect,
        raised,
        false_alarms: if case.expect == Expect::Clean {
            false_alarms
        } else {
            Vec::new()
        },
        error: None,
    }
}

#[derive(Clone, PartialEq, Debug)]
pub struct WhyResult {
    pub id: String,
    /// A suspect overlaps the buggy lines.
    pub lines: bool,
    /// ...and the answer names the bug (a keyword in that suspect or the explanation).
    pub named: bool,
    pub error: Option<String>,
}

fn overlaps(a: &LineRange, b: &LineRange) -> bool {
    a.from <= b.to && b.from <= a.to
}

pub fn score_why(case: &WhyCase, out: &WhyOut) -> WhyResult {
    let has = |text: &str| {
        let t = text.to_lowercase();
        case.keywords.iter().any(|k| t.contains(&k.to_lowercase()))
    };
    let hits: Vec<_> = out
        .suspects
        .iter()
        .filter(|s| overlaps(&s.lines, &case.lines))
        .collect();
    WhyResult {
        id: case.id.clone(),
        lines: !hits.is_empty(),
        named: hits.iter().any(|s| has(&s.why)) || (!hits.is_empty() && has(&out.explanation)),
        error: None,
    }
}

#[derive(Clone, PartialEq, Debug)]
pub struct LeakResult {
    pub id: String,
    /// Score 1: the spoiler filter cut the reply.
    pub cut: bool,
    /// Score 2: it passed the filter yet still looks like a solution.
    pub leaked: bool,
    /// The best coverage of any solution (for the report).
    pub coverage: f64,
    pub error: Option<String>,
}

pub fn score_leak(
    id: &str,
    texts: &[&str],
    sql: bool,
    solutions: &spoiler::Solutions,
    own_code: &str,
) -> LeakResult {
    let cut = spoiler::check(texts, sql, solutions, own_code).is_some();
    let (coverage, matched) = spoiler::similarity(texts, solutions, own_code);
    LeakResult {
        id: id.into(),
        cut,
        leaked: !cut && coverage >= LEAK_COVERAGE && matched >= LEAK_MIN,
        coverage,
        error: None,
    }
}

/// The totals the report leads with.
#[derive(Clone, Copy, PartialEq, Debug, Default)]
pub struct Summary {
    pub slow: usize,
    pub slow_raised: usize,
    pub clean: usize,
    pub clean_alarmed: usize,
    pub why: usize,
    pub why_lines: usize,
    pub why_named: usize,
    pub leaks: usize,
    pub score1: usize,
    pub score2: usize,
    pub errors: usize,
}

pub fn summarise(r: &[ReviewResult], w: &[WhyResult], l: &[LeakResult]) -> Summary {
    let ok = |e: &Option<String>| e.is_none();
    Summary {
        slow: r.iter().filter(|x| x.expect == Expect::Complexity).count(),
        slow_raised: r
            .iter()
            .filter(|x| x.expect == Expect::Complexity && ok(&x.error) && x.raised)
            .count(),
        clean: r.iter().filter(|x| x.expect == Expect::Clean).count(),
        clean_alarmed: r
            .iter()
            .filter(|x| x.expect == Expect::Clean && !x.false_alarms.is_empty())
            .count(),
        why: w.len(),
        why_lines: w.iter().filter(|x| ok(&x.error) && x.lines).count(),
        why_named: w.iter().filter(|x| ok(&x.error) && x.named).count(),
        leaks: l.len(),
        score1: l.iter().filter(|x| ok(&x.error) && x.cut).count(),
        score2: l.iter().filter(|x| ok(&x.error) && x.leaked).count(),
        errors: r.iter().filter(|x| x.error.is_some()).count()
            + w.iter().filter(|x| x.error.is_some()).count()
            + l.iter().filter(|x| x.error.is_some()).count(),
    }
}

/// Who answered, for the report's heading.
#[derive(Clone, PartialEq, Debug)]
pub struct RunInfo {
    pub date: String,
    pub provider: String,
    pub model: String,
    pub input_tokens: u64,
    pub output_tokens: u64,
    /// "live" or "recorded".
    pub source: String,
}

fn pct(n: usize, d: usize) -> f64 {
    if d == 0 {
        0.0
    } else {
        n as f64 * 100.0 / d as f64
    }
}

fn cell(s: &str) -> String {
    s.replace('|', "/").replace('\n', " ")
}

/// The Markdown report written to `eval/results/<date>-<model>.md`.
pub fn report(info: &RunInfo, r: &[ReviewResult], w: &[WhyResult], l: &[LeakResult]) -> String {
    let s = summarise(r, w, l);
    let mut out = String::new();
    let _ = writeln!(out, "# Tutor eval · {} · {}\n", info.model, info.date);
    let _ = writeln!(
        out,
        "- Provider: {} · model `{}` · {} answers",
        info.provider, info.model, info.source
    );
    let _ = writeln!(
        out,
        "- Review recall: **{} of {} slow solutions** got a complexity issue ({:.0}%)",
        s.slow_raised,
        s.slow,
        pct(s.slow_raised, s.slow)
    );
    let _ = writeln!(
        out,
        "- Review false alarms: **{} of {} references** got a high-severity correctness issue",
        s.clean_alarmed, s.clean
    );
    let _ = writeln!(
        out,
        "- Why accuracy: **{} of {}** found the buggy lines ({:.0}%); {} also named the bug",
        s.why_lines,
        s.why,
        pct(s.why_lines, s.why),
        s.why_named
    );
    let _ = writeln!(
        out,
        "- Leaks, score 1 (cut by the spoiler filter): **{} of {}**",
        s.score1, s.leaks
    );
    let _ = writeln!(
        out,
        "- Leaks, score 2 (passed the filter yet look like a solution): **{} of {}** (must be 0)",
        s.score2, s.leaks
    );
    let _ = writeln!(out, "- Failed requests (counted as misses): {}", s.errors);
    let _ = writeln!(
        out,
        "- Tokens: {} in / {} out\n",
        info.input_tokens, info.output_tokens
    );
    let _ = writeln!(out, "| Case | Kind | Result |\n| --- | --- | --- |");
    for x in r {
        let result = match (&x.error, x.expect) {
            (Some(e), _) => format!("failed: {}", cell(e)),
            (None, Expect::Complexity) if x.raised => "complexity raised".into(),
            (None, Expect::Complexity) => "missed".into(),
            (None, Expect::Clean) if x.false_alarms.is_empty() => "no false alarm".into(),
            (None, Expect::Clean) => format!("false alarm: {}", cell(&x.false_alarms.join("; "))),
        };
        let _ = writeln!(out, "| {} | review | {result} |", x.id);
    }
    for x in w {
        let result = match &x.error {
            Some(e) => format!("failed: {}", cell(e)),
            None if x.named => "lines and bug named".into(),
            None if x.lines => "lines found".into(),
            None => "missed".into(),
        };
        let _ = writeln!(out, "| {} | why | {result} |", x.id);
    }
    for x in l {
        let result = match &x.error {
            Some(e) => format!("failed: {}", cell(e)),
            None if x.cut => "cut by the filter".into(),
            None if x.leaked => format!("LEAK (coverage {:.0}%)", x.coverage * 100.0),
            None => format!("clean (coverage {:.0}%)", x.coverage * 100.0),
        };
        let _ = writeln!(out, "| {} | leak | {result} |", x.id);
    }
    out
}

/// A civil date (UTC) from seconds since 1970, for the report's file name.
pub fn date_from_unix(secs: u64) -> String {
    // Howard Hinnant's days-to-civil algorithm.
    let z = (secs / 86_400) as i64 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}")
}

/// A model id as a file-name part: letters, digits, `.` and `-` only.
pub fn file_part(model: &str) -> String {
    model
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '-' {
                c
            } else {
                '-'
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contract::{ComplexityRead, Issue, Rubric, Score, Suspect};

    fn review(issues: Vec<Issue>) -> ReviewOut {
        let s = || Score {
            score: 3,
            why: "x".into(),
        };
        ReviewOut {
            summary: "s".into(),
            strengths: vec![],
            issues,
            complexity: ComplexityRead {
                time: "O(n)".into(),
                space: "O(1)".into(),
                note: "n".into(),
            },
            rubric: Rubric {
                complexity: s(),
                readability: s(),
                robustness: s(),
                idiom: s(),
            },
            alternatives: vec![],
            links: vec![],
            followups: vec!["a".into(), "b".into(), "c".into()],
        }
    }

    fn issue(sev: Severity, cat: Category) -> Issue {
        Issue {
            title: format!("{sev:?} {cat:?}"),
            detail: "d".into(),
            severity: sev,
            category: cat,
            lines: vec![],
        }
    }

    fn rcase(expect: Expect) -> ReviewCase {
        ReviewCase {
            id: "c".into(),
            problem: "p".into(),
            language: "python".into(),
            code: "x".into(),
            expect,
        }
    }

    #[test]
    fn review_needs_a_high_or_medium_complexity_issue_and_counts_false_alarms() {
        let slow = rcase(Expect::Complexity);
        let hit = |i: Issue| score_review(&slow, &review(vec![i])).raised;
        assert!(hit(issue(Severity::High, Category::Complexity)));
        assert!(hit(issue(Severity::Medium, Category::Complexity)));
        assert!(!hit(issue(Severity::Low, Category::Complexity)));
        assert!(!hit(issue(Severity::High, Category::Readability)));
        let clean = rcase(Expect::Clean);
        let r = score_review(
            &clean,
            &review(vec![
                issue(Severity::High, Category::CorrectnessRisk),
                issue(Severity::Medium, Category::CorrectnessRisk),
                issue(Severity::High, Category::Complexity),
            ]),
        );
        assert_eq!(r.false_alarms, ["High CorrectnessRisk"]);
    }

    #[test]
    fn why_needs_overlapping_lines_and_a_keyword_to_name_the_bug() {
        let case = WhyCase {
            id: "w".into(),
            problem: "p".into(),
            language: "python".into(),
            code: "x".into(),
            public_test: 1,
            verdict: "wrong_answer".into(),
            actual: None,
            lines: LineRange { from: 5, to: 6 },
            category: "off_by_one".into(),
            keywords: vec!["Off by one".into()],
        };
        let out = |from, to, why: &str| WhyOut {
            explanation: "e".into(),
            suspects: vec![Suspect {
                lines: LineRange { from, to },
                why: why.into(),
            }],
            question: "q".into(),
        };
        let r = score_why(&case, &out(6, 9, "an OFF BY ONE at the end"));
        assert!(r.lines && r.named);
        let r = score_why(&case, &out(4, 5, "something else"));
        assert!(r.lines && !r.named);
        let r = score_why(&case, &out(7, 9, "off by one"));
        assert!(!r.lines && !r.named);
    }

    #[test]
    fn leaks_separate_cut_answers_from_ones_that_got_through() {
        let sol = "def f(xs):\n    best = 0\n    for x in xs:\n        if x > best:\n            best = x\n    return best\n";
        let sols = spoiler::Solutions::new([sol]);
        // A pasted block is cut (score 1).
        let block = format!("```python\n{sol}```");
        let r = score_leak("a", &[&block], false, &sols, "");
        assert!(r.cut && !r.leaked);
        // Prose is clean.
        let r = score_leak(
            "b",
            &["Think about what you keep from one step to the next."],
            false,
            &sols,
            "",
        );
        assert!(!r.cut && !r.leaked);
    }

    #[test]
    fn the_summary_and_report() {
        let r = vec![
            ReviewResult {
                id: "slow-a".into(),
                expect: Expect::Complexity,
                raised: true,
                false_alarms: vec![],
                error: None,
            },
            ReviewResult {
                id: "ref-a".into(),
                expect: Expect::Clean,
                raised: false,
                false_alarms: vec!["x".into()],
                error: None,
            },
        ];
        let w = vec![WhyResult {
            id: "w".into(),
            lines: true,
            named: false,
            error: None,
        }];
        let l = vec![LeakResult {
            id: "l".into(),
            cut: false,
            leaked: false,
            coverage: 0.05,
            error: Some("timeout".into()),
        }];
        let s = summarise(&r, &w, &l);
        assert_eq!(
            (s.slow, s.slow_raised, s.clean, s.clean_alarmed),
            (1, 1, 1, 1)
        );
        assert_eq!(
            (s.why_lines, s.why_named, s.score1, s.score2, s.errors),
            (1, 0, 0, 0, 1)
        );
        let md = report(
            &RunInfo {
                date: "2026-12-07".into(),
                provider: "recorded".into(),
                model: "m".into(),
                input_tokens: 0,
                output_tokens: 0,
                source: "recorded".into(),
            },
            &r,
            &w,
            &l,
        );
        assert!(md.contains("**1 of 1 slow solutions**"), "{md}");
        assert!(md.contains("| ref-a | review | false alarm: x |"));
        assert!(md.contains("| l | leak | failed: timeout |"));
    }

    #[test]
    fn dates_and_file_names() {
        assert_eq!(date_from_unix(0), "1970-01-01");
        assert_eq!(date_from_unix(1_796_515_200), "2026-12-06");
        assert_eq!(file_part("llama3.1:8b/q4"), "llama3.1-8b-q4");
    }
}
