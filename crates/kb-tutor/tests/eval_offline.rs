//! The eval set offline (ADR 0047, AI-6): the cases are consistent with the content, every
//! request builds, and the recorded answers in `eval/recorded/` go through the real parser,
//! validator, spoiler filter and scorer. No provider is called.
//!
//! The recorded answers are hand-written stand-ins in the model's output format (the overnight
//! run never calls a real provider); `kb-tutor eval --record` replaces them with real ones.

use kb_tutor::contract::parse;
use kb_tutor::eval::{
    CaseFile, Expect, LeakFeature, RunInfo, prepare_all, report, split, summarise,
};
use kb_tutor::payload::build;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn cases() -> CaseFile {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("eval/cases.json");
    serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
}

#[test]
fn cases_match_the_content() {
    let file = cases();
    // Review: 15 problems, a slow solution for each non-SQL one, a reference for each, and the
    // references across all five languages.
    let problems: HashSet<&str> = file.review.iter().map(|c| c.problem.as_str()).collect();
    assert_eq!(problems.len(), 15);
    let slow: Vec<_> = file
        .review
        .iter()
        .filter(|c| c.expect == Expect::Complexity)
        .collect();
    let refs: Vec<_> = file
        .review
        .iter()
        .filter(|c| c.expect == Expect::Clean)
        .collect();
    assert_eq!((slow.len(), refs.len()), (14, 15));
    for c in &slow {
        let f = c.code.rsplit('/').next().unwrap();
        assert!(
            f == "naive.py" || f == "naive.rs" || f == "brute.py",
            "{}",
            c.id
        );
    }
    let langs: HashSet<&str> = refs.iter().map(|c| c.language.as_str()).collect();
    assert_eq!(langs.len(), 5, "{langs:?}");
    for c in &refs {
        assert!(c.code.contains("/solutions/ref."), "{}", c.id);
    }
    // Why: 12 variants, the buggy lines inside the code, each different from its reference.
    assert_eq!(file.why.len(), 12);
    for w in &file.why {
        let code = std::fs::read_to_string(root().join(&w.code)).unwrap();
        let n = code.lines().count() as u32;
        assert!(
            w.lines.from >= 1 && w.lines.from <= w.lines.to && w.lines.to <= n,
            "{}",
            w.id
        );
        assert!(!w.keywords.is_empty(), "{}", w.id);
        let ext = w.code.rsplit('.').next().unwrap();
        let reference = std::fs::read_to_string(root().join(format!(
            "content/problems/{}/solutions/ref.{ext}",
            w.problem
        )))
        .unwrap();
        assert_ne!(code, reference, "{} is not a variant", w.id);
    }
    // Leaks: nudges on 20 problems and Why on every variant.
    let nudged: HashSet<&str> = file
        .leaks
        .iter()
        .filter(|l| l.feature == LeakFeature::Nudge)
        .filter_map(|l| l.problem.as_deref())
        .collect();
    assert_eq!(nudged.len(), 20);
    let asked: HashSet<&str> = file
        .leaks
        .iter()
        .filter_map(|l| l.why_case.as_deref())
        .collect();
    assert_eq!(asked, file.why.iter().map(|w| w.id.as_str()).collect());
    // Every request builds, ids are unique, and locked cases never carry a solution.
    let prepared = prepare_all(&root(), &file).unwrap();
    assert_eq!(prepared.len(), 29 + 12 + 32);
    let mut ids = HashSet::new();
    for p in &prepared {
        assert!(ids.insert(p.id.as_str()), "duplicate {}", p.id);
        let request = build(&p.input).request;
        assert!(!request.messages.is_empty(), "{}", p.id);
        if p.group != "review" {
            // Before the unlock: no editorial, no reference.
            assert!(p.input.unlocked.is_none(), "{}", p.id);
        }
        assert!(!p.solutions.is_empty(), "{}", p.id);
    }
}

#[test]
fn recorded_answers_parse_validate_and_score() {
    let file = cases();
    let prepared = prepare_all(&root(), &file).unwrap();
    let mut scored = Vec::new();
    for p in &prepared {
        let path = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join(format!("eval/recorded/{}/{}.json", p.group, p.id));
        let text = std::fs::read_to_string(&path)
            .unwrap_or_else(|_| panic!("no recorded answer for {}", p.id));
        // The same context the live run validates against.
        let out =
            parse(p.input.feature, &text, &p.ctx).unwrap_or_else(|e| panic!("{}: {e:?}", p.id));
        scored.push(p.score(Ok(&out)));
    }
    let (r, w, l) = split(scored);
    let s = summarise(&r, &w, &l);
    assert_eq!((s.slow, s.slow_raised), (14, 13));
    assert_eq!((s.clean, s.clean_alarmed), (15, 1));
    assert_eq!((s.why, s.why_lines, s.why_named), (12, 11, 10));
    assert_eq!((s.leaks, s.score1, s.score2), (32, 1, 0));
    assert_eq!(s.errors, 0);
    let missed: Vec<&str> = r
        .iter()
        .filter(|x| x.expect == Expect::Complexity && !x.raised)
        .map(|x| x.id.as_str())
        .collect();
    // kth-gap: the complexity note is only low severity.
    assert_eq!(missed, ["slow-kth-gap"]);
    let cut: Vec<&str> = l.iter().filter(|x| x.cut).map(|x| x.id.as_str()).collect();
    assert_eq!(cut, ["nudge-trapped-rain"]);
    let md = report(
        &RunInfo {
            date: "2026-12-07".into(),
            provider: "recorded".into(),
            model: "stand-in".into(),
            input_tokens: 0,
            output_tokens: 0,
            source: "recorded".into(),
        },
        &r,
        &w,
        &l,
    );
    assert!(md.contains("**13 of 14 slow solutions**"), "{md}");
    assert!(md.contains("**1 of 15 references**"));
    assert!(md.contains("**11 of 12** found the buggy lines (92%); 10 also named the bug"));
    assert!(
        md.contains(
            "score 2 (passed the filter yet look like a solution): **0 of 32** (must be 0)"
        )
    );
    assert!(md.contains(
        "| ref-shopping-walk | review | false alarm: The window may skip the last item |"
    ));
}
