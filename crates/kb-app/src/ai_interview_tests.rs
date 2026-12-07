//! AI interviewer tests (fake provider, no network): AI off changes nothing, attaching, the
//! clock and "Move on", what a turn sends (and never sends), the turn cap, the spoiler filter,
//! the tutor lock, and the debrief.

// The fake provider exists only in debug builds; its tests and their helpers are skipped in release.
#![cfg_attr(not(debug_assertions), allow(unused_imports, dead_code))]

use std::sync::Arc;

use kb_core::{Failure, Message, MessageCode, Report, TestKind, Verdict};
use kb_tutor::MemoryKeyStore;
use serde_json::json;

use super::*;
use crate::ai::{AiFeature, AiRequest};
use crate::interview::InterviewSetup;
use crate::testutil::paths;

const T0: i64 = 1_800_000_000_000;
const MIN: i64 = 60_000;

async fn app(name: &str) -> App {
    let mut p = paths(name);
    p.dev_data = true;
    let mut a = App::open(&p).await.unwrap();
    a.set_key_stores(
        Arc::new(MemoryKeyStore::new()),
        Arc::new(MemoryKeyStore::new()),
    );
    a.set_clock(Some(T0));
    a
}

/// Starts a 30-minute interview on two known easy problems.
async fn start(app: &App) -> Vec<String> {
    let all = app
        .list_problems(&kb_store::ProblemFilter::default())
        .await
        .unwrap();
    for pr in &all {
        if pr.id != "lonely-sock" && pr.id != "same-letters" {
            app.mark_opened(&pr.id).await.unwrap();
        }
    }
    let v = app
        .start_interview(
            &InterviewSetup {
                duration_min: 30,
                mix: "easy+easy".into(),
                languages: vec![Language::Python],
            },
            UiLang::En,
        )
        .await
        .unwrap();
    v.problems.iter().map(|p| p.id.clone()).collect()
}

fn turn(problem: &str, text: Option<&str>) -> AiInterviewTurnRequest {
    AiInterviewTurnRequest {
        problem_id: problem.into(),
        language: Language::Python,
        script_mode: false,
        code: "def f(x):\n    return x\n".into(),
        lang: "en".into(),
        content_lang: UiLang::En,
        text: text.map(str::to_string),
        submission_id: None,
        run: None,
    }
}

fn hidden_failure_report() -> Report {
    Report {
        verdict: Verdict::WrongAnswer,
        tests: vec![],
        total_tests: 9,
        first_failure: Some(Failure {
            kind: TestKind::Hidden,
            index: 4,
            verdict: Verdict::WrongAnswer,
            input: json!({"x": "HIDDENCANARY-IN"}).as_object().unwrap().clone(),
            expected: json!("HIDDENCANARY-EXPECTED"),
            actual: Some(json!("HIDDENCANARY-ACTUAL")),
            message: Some(Message::new(
                MessageCode::OutputMismatch,
                "HIDDENCANARY-MESSAGE".to_string(),
            )),
            stdout: "HIDDENCANARY-STDOUT".into(),
            stderr: None,
        }),
        compile_output: None,
        time_us: 1,
        cpu_us: 0,
        memory_kb: 1,
        compile: None,
    }
}

#[tokio::test]
async fn without_ai_a_classic_interview_is_unchanged() {
    let app = app("aiv-off").await;
    // No session, no interviewer.
    let e = app.ai_interview_attach("en".into()).await.unwrap_err();
    assert_eq!(e.code, AppErrorCode::NotFound);
    let ids = start(&app).await;
    assert_eq!(ids.len(), 2);
    // AI off: attaching fails before anything is stored.
    let e = app.ai_interview_attach("en".into()).await.unwrap_err();
    assert_eq!(e.code, AppErrorCode::AiNotConfigured);
    assert!(app.ai_interview_current().await.unwrap().is_none());
    assert!(app.ai_interview_sessions().await.unwrap().is_empty());
    let e = app
        .ai_interview_turn(turn(&ids[0], None), 1)
        .await
        .unwrap_err();
    assert_eq!(e.code, AppErrorCode::NotFound);
    app.end_interview(UiLang::En).await.unwrap();
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn a_fake_session_runs_turns_moves_on_and_gets_a_debrief() {
    let app = app("aiv-session").await;
    app.set_ai_fake(Some("ok".into())).await.unwrap();
    let ids = start(&app).await;
    let v = app.ai_interview_attach("en".into()).await.unwrap();
    assert!(v.running && v.turns.is_empty());
    assert_eq!(v.problems.len(), 2);
    assert_eq!(v.problems[0].phase, Phase::Clarify);
    assert_eq!(v.problems[0].ends_at, T0 + 15 * MIN);
    assert_eq!(v.problems[1].started_at, None);
    // Attaching again changes nothing.
    assert_eq!(app.ai_interview_attach("en".into()).await.unwrap().id, v.id);
    assert_eq!(
        app.ai_interview_sessions().await.unwrap(),
        vec![v.session_id]
    );

    // A note on the problem never travels; neither do hints, the editorial or a reference.
    app.set_note(&ids[0], "NOTECANARY").await.unwrap();
    let p = app.ai_interview_preview(turn(&ids[0], None)).await.unwrap();
    assert_eq!(p.feature, Feature::InterviewTurn);
    assert!(p.body.contains("Current phase: clarify"), "{}", p.body);
    assert!(p.body.contains("return x"));
    assert!(!p.body.contains("NOTECANARY"));
    assert!(!p.unlocked);
    let view = app
        .store
        .content
        .get_problem(&ids[0], UiLang::En)
        .await
        .unwrap();
    if let Some(ed) = &view.editorial {
        let probe: String = ed.chars().take(60).collect();
        assert!(!p.body.contains(&probe));
    }
    for h in &view.hints {
        let probe: String = h.chars().take(60).collect();
        assert!(!p.body.contains(&probe), "a hint was sent");
    }

    // "Begin": the interviewer speaks first.
    let o = app.ai_interview_turn(turn(&ids[0], None), 1).await.unwrap();
    assert!(o.held.is_none());
    assert_eq!(o.view.turns.len(), 1);
    assert!(o.view.turns[0].ai && !o.view.turns[0].text.is_empty());
    // An answer: the candidate's words and the next question.
    let o = app
        .ai_interview_turn(turn(&ids[0], Some("Can the list be empty?")), 2)
        .await
        .unwrap();
    assert_eq!(o.view.turns.len(), 3);
    assert_eq!(o.view.turns[1].text, "Can the list be empty?");
    assert!(!o.view.turns[1].ai);
    assert_eq!(o.view.problems[0].turns_used, 2);
    assert!(o.view.input_tokens > 0);
    // The other problem is not the current one.
    let e = app
        .ai_interview_turn(turn(&ids[1], Some("hi")), 3)
        .await
        .unwrap_err();
    assert_eq!(e.code, AppErrorCode::InvalidInput);
    // A language outside the session's.
    let mut ts = turn(&ids[0], Some("hi"));
    ts.language = Language::TypeScript;
    assert_eq!(
        app.ai_interview_turn(ts, 3).await.unwrap_err().code,
        AppErrorCode::InvalidInput
    );

    // The tutor stays locked for the session's problems.
    let r = AiRequest {
        feature: AiFeature::Nudge,
        problem_id: ids[0].clone(),
        language: Language::Python,
        script_mode: false,
        code: "x = 1\n".into(),
        lang: "en".into(),
        content_lang: UiLang::En,
        submission_id: None,
        run: None,
        counterexample: None,
        divergence: None,
        complexity: None,
        selection: None,
        question: None,
    };
    assert_eq!(
        app.ai_run(r, 9, false).await.unwrap_err().code,
        AppErrorCode::LockedInInterview
    );

    // "Move on" walks the phases, then to the next problem.
    let v = app.ai_interview_move_on().await.unwrap();
    assert_eq!(v.problems[0].phase, Phase::Approach);
    for _ in 0..3 {
        app.ai_interview_move_on().await.unwrap();
    }
    app.set_clock(Some(T0 + 5 * MIN));
    let v = app.ai_interview_move_on().await.unwrap();
    assert_eq!(v.current, 1);
    assert_eq!(v.problems[1].started_at, Some(T0 + 5 * MIN));
    assert_eq!(v.problems[1].phase, Phase::Clarify);
    // The next turn is about problem two and says what changed since the last one it saw.
    let o = app.ai_interview_turn(turn(&ids[1], None), 4).await.unwrap();
    assert_eq!(o.view.turns.last().unwrap().problem_id, ids[1]);

    // No debrief while the session runs.
    let sid = v.session_id;
    assert_eq!(
        app.ai_interview_debrief(sid, UiLang::En, 5)
            .await
            .unwrap_err()
            .code,
        AppErrorCode::InvalidInput
    );
    app.set_clock(Some(T0 + 10 * MIN));
    app.end_interview(UiLang::En).await.unwrap();
    assert!(app.ai_interview_current().await.unwrap().is_none());
    let d = app.ai_interview_debrief(sid, UiLang::En, 5).await.unwrap();
    assert!(!d.running);
    let debrief = d.debrief.clone().expect("a debrief");
    assert_eq!(debrief.problems.len(), 2);
    assert!((1..=5).contains(&debrief.rubric.communication.score));
    // Asked once: the second call reuses it.
    let again = app.ai_interview_debrief(sid, UiLang::En, 6).await.unwrap();
    assert_eq!(again.input_tokens, d.input_tokens);
    // History can read it back.
    let h = app.ai_interview_for_session(sid).await.unwrap().unwrap();
    assert_eq!(h.debrief, d.debrief);
    assert_eq!(h.turns.len(), d.turns.len());
    // The interviewer never solved anything.
    for id in &ids {
        assert!(
            !app.list_submissions(id)
                .await
                .unwrap()
                .iter()
                .any(|s| s.verdict.is_accepted())
        );
    }
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn hidden_failures_never_reach_a_turn() {
    let app = app("aiv-hidden").await;
    app.set_ai_fake(Some("ok".into())).await.unwrap();
    // The store stamps submissions with the real time: start the session 2 s ahead of it, so a
    // submission recorded now is older than the session and one recorded 2.5 s later is not.
    let real = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64;
    app.set_clock(Some(real + 2_000));
    let ids = start(&app).await;
    let old = app
        .store
        .user
        .record_submission(
            &ids[0],
            Language::Python,
            "x = 1\n",
            &hidden_failure_report(),
        )
        .await
        .unwrap();
    tokio::time::sleep(std::time::Duration::from_millis(2_500)).await;
    app.ai_interview_attach("en".into()).await.unwrap();
    let sub = app
        .store
        .user
        .record_submission(
            &ids[0],
            Language::Python,
            "x = 1\n",
            &hidden_failure_report(),
        )
        .await
        .unwrap();
    let mut r = turn(&ids[0], Some("I submitted."));
    r.submission_id = Some(sub);
    let p = app.ai_interview_preview(r.clone()).await.unwrap();
    // The redacted failure is there (its message code), its hidden details are not.
    assert!(p.body.contains("output_mismatch"), "{}", p.body);
    assert!(!p.body.contains("HIDDENCANARY"), "{}", p.body);
    // A Run's report is the UI's word: its hidden details are dropped too.
    let mut r2 = turn(&ids[0], Some("I ran it."));
    r2.run = Some(hidden_failure_report());
    let p = app.ai_interview_preview(r2).await.unwrap();
    assert!(!p.body.contains("HIDDENCANARY"));
    // A submission from before the session, or of another problem, is refused.
    let mut r3 = turn(&ids[0], Some("I submitted."));
    r3.submission_id = Some(old);
    assert_eq!(
        app.ai_interview_preview(r3).await.unwrap_err().code,
        AppErrorCode::InvalidInput
    );
    let other = app
        .store
        .user
        .record_submission(
            "two-sum",
            Language::Python,
            "x = 1\n",
            &hidden_failure_report(),
        )
        .await
        .unwrap();
    r.submission_id = Some(other);
    assert_eq!(
        app.ai_interview_preview(r).await.unwrap_err().code,
        AppErrorCode::InvalidInput
    );
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn a_spoiling_turn_is_held_and_not_stored() {
    let app = app("aiv-spoiler").await;
    app.set_ai_fake(Some("spoiler".into())).await.unwrap();
    let ids = start(&app).await;
    app.ai_interview_attach("en".into()).await.unwrap();
    let o = app
        .ai_interview_turn(turn(&ids[0], Some("How would you do it?")), 1)
        .await
        .unwrap();
    assert!(o.held.is_some());
    // The candidate's words stay; the reply does not.
    assert_eq!(o.view.turns.len(), 1);
    assert!(!o.view.turns[0].ai);
    assert_eq!(o.view.problems[0].turns_used, 0);
    assert!(
        o.view.input_tokens > 0,
        "held turns still count their tokens"
    );
    assert!(app.ai_assisted().await.unwrap().is_empty());
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn forty_interviewer_turns_per_problem() {
    let app = app("aiv-cap").await;
    app.set_ai_fake(Some("ok".into())).await.unwrap();
    let ids = start(&app).await;
    let v = app.ai_interview_attach("en".into()).await.unwrap();
    for _ in 0..caps::INTERVIEW_TURNS {
        app.store
            .user
            .push_ai_interview_turn(
                v.id,
                &NewAiInterviewTurn {
                    problem_id: &ids[0],
                    role: "ai",
                    phase: "clarify",
                    text: r#"{"say":"Next?","phase":"clarify"}"#,
                    highlight: "[]",
                    code_hash: None,
                    code: None,
                },
            )
            .await
            .unwrap();
    }
    let e = app
        .ai_interview_turn(turn(&ids[0], Some("hi")), 1)
        .await
        .unwrap_err();
    assert_eq!(e.code, AppErrorCode::AiTurnLimit);
    assert_eq!(
        app.ai_interview_preview(turn(&ids[0], None))
            .await
            .unwrap_err()
            .code,
        AppErrorCode::AiTurnLimit
    );
}
