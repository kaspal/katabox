//! AI tutor tests (no toolchain, no network): off by default, keys and redaction, what is never
//! sent (canaries in every forbidden source), locks, feature rules, the nudge cap, the spoiler
//! filter and "Show anyway", follow-ups, and one end-to-end request against a loopback stub.

// The fake provider exists only in debug builds; its tests and their helpers are skipped in release.
#![cfg_attr(not(debug_assertions), allow(unused_imports, dead_code))]

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};

use kb_core::{Failure, Message, MessageCode, Report, TestKind, TestOutcome, TestResult, Verdict};
use kb_tutor::MemoryKeyStore;
use serde_json::{Value, json};

use super::*;
use crate::testutil::paths;

const KEY: &str = "sk-ant-KEYCANARY-0123456789abcdef";
const PROBLEM: &str = "two-sum";
const CODE: &str = "def two_sum(nums: list[int], target: int) -> list[int]:\n    seen = {}\n    for i, x in enumerate(nums):\n        seen[x] = i\n    return []\n";

async fn app(name: &str, dev: bool) -> App {
    let mut p = paths(name);
    p.dev_data = dev;
    let mut a = App::open(&p).await.unwrap();
    a.set_key_stores(
        Arc::new(MemoryKeyStore::new()),
        Arc::new(MemoryKeyStore::new()),
    );
    a
}

fn req(feature: Feature) -> AiRequest {
    AiRequest {
        feature,
        problem_id: PROBLEM.into(),
        language: Language::Python,
        script_mode: false,
        code: CODE.into(),
        lang: "en".into(),
        content_lang: UiLang::En,
        submission_id: None,
        run: None,
        counterexample: None,
        divergence: None,
        complexity: None,
        selection: None,
        question: None,
    }
}

fn anthropic_config() -> AiConfigInput {
    AiConfigInput {
        provider: Some("anthropic".into()),
        model: "claude-sonnet-5-5".into(),
        base_url: None,
        connect_timeout_s: 5,
        total_timeout_s: 30,
        preview_skip: false,
    }
}

fn report(verdict: Verdict, failure: Option<Failure>) -> Report {
    Report {
        verdict,
        tests: vec![],
        total_tests: 7,
        first_failure: failure,
        compile_output: None,
        time_us: 1,
        cpu_us: 0,
        memory_kb: 1,
        compile: None,
    }
}

fn failure(kind: TestKind, index: u32, tag: &str) -> Failure {
    Failure {
        kind,
        index,
        verdict: Verdict::WrongAnswer,
        input: json!({"nums": [format!("{tag}-IN")], "target": 1})
            .as_object()
            .unwrap()
            .clone(),
        expected: json!(format!("{tag}-EXPECTED")),
        actual: Some(json!(format!("{tag}-ACTUAL"))),
        message: Some(Message::new(
            MessageCode::OutputMismatch,
            format!("{tag}-MESSAGE"),
        )),
        stdout: format!("{tag}-STDOUT"),
        stderr: Some(format!("{tag}-STDERR")),
    }
}

async fn record(app: &App, verdict: Verdict, code: &str, f: Option<Failure>) -> i64 {
    app.store
        .user
        .record_submission(PROBLEM, Language::Python, code, &report(verdict, f))
        .await
        .unwrap()
}

fn code(e: &AppError) -> AppErrorCode {
    e.code
}

/// The release-only proof (plan D7): a release build refuses the fake provider even with the
/// dev data folder, and lists no fake scenarios.
#[cfg(not(debug_assertions))]
#[tokio::test]
async fn a_release_build_refuses_the_fake_even_with_dev_data() {
    let app = app("ai-release-fake", true).await;
    let e = app.set_ai_fake(Some("ok".into())).await.unwrap_err();
    assert_eq!(code(&e), AppErrorCode::DevOnly);
    let c = app.ai_config().await.unwrap();
    assert!(c.fake_scenarios.is_empty() && c.fake.is_none());
}

#[tokio::test]
async fn the_tutor_is_off_by_default_and_makes_no_request() {
    let app = app("ai-off", false).await;
    let c = app.ai_config().await.unwrap();
    assert_eq!(c.provider, None);
    assert!(!c.has_key && !c.enabled());
    assert_eq!(c.model, "claude-sonnet-5-5");
    assert!(c.fake_scenarios.is_empty() && c.fake.is_none());
    for f in [Feature::Nudge, Feature::Explain] {
        let e = app.ai_preview(req(f)).await.unwrap_err();
        assert_eq!(code(&e), AppErrorCode::AiNotConfigured);
        let e = app.ai_run(req(f), 1, false).await.unwrap_err();
        assert_eq!(code(&e), AppErrorCode::AiNotConfigured);
    }
    // The fake provider needs a debug build with the dev data folder.
    let e = app.set_ai_fake(Some("ok".into())).await.unwrap_err();
    assert_eq!(code(&e), AppErrorCode::DevOnly);
    assert!(app.ai_usage().await.unwrap().is_empty());
}

#[tokio::test]
async fn config_is_checked_and_the_key_never_leaves_the_keychain() {
    let app = app("ai-config", false).await;
    let bad = |c: AiConfigInput| {
        let app = &app;
        async move { app.set_ai_config(c).await.unwrap_err().code }
    };
    let base = anthropic_config;
    assert_eq!(
        bad(AiConfigInput {
            provider: Some("other".into()),
            ..base()
        })
        .await,
        AppErrorCode::InvalidInput
    );
    assert_eq!(
        bad(AiConfigInput {
            total_timeout_s: 1,
            ..base()
        })
        .await,
        AppErrorCode::InvalidInput
    );
    assert_eq!(
        bad(AiConfigInput {
            model: " ".into(),
            ..base()
        })
        .await,
        AppErrorCode::InvalidInput
    );
    // http only for this computer.
    assert_eq!(
        bad(AiConfigInput {
            provider: Some("openai-compat".into()),
            base_url: Some("http://example.com/v1".into()),
            ..base()
        })
        .await,
        AppErrorCode::AiUrlNotAllowed
    );
    let local = app
        .set_ai_config(AiConfigInput {
            provider: Some("openai-compat".into()),
            base_url: Some("http://localhost:11434/v1".into()),
            ..base()
        })
        .await
        .unwrap();
    assert_eq!(local.base_url.as_deref(), Some("http://localhost:11434/v1"));

    // No key without a provider.
    let off = AiConfigInput {
        provider: None,
        ..base()
    };
    app.set_ai_config(off).await.unwrap();
    let e = app.set_ai_key(KEY.into()).await.unwrap_err();
    assert_eq!(code(&e), AppErrorCode::AiNotConfigured);

    app.set_ai_config(base()).await.unwrap();
    let e = app.set_ai_key("short".into()).await.unwrap_err();
    assert_eq!(code(&e), AppErrorCode::AiKeychain);
    assert!(!e.message.contains("short"));
    let c = app.set_ai_key(KEY.into()).await.unwrap();
    assert!(c.has_key && c.enabled());
    // Neither the config nor a preview carries the key.
    assert!(!serde_json::to_string(&c).unwrap().contains("KEYCANARY"));
    let preview = app.ai_preview(req(Feature::Nudge)).await.unwrap();
    assert!(
        !serde_json::to_string(&preview)
            .unwrap()
            .contains("KEYCANARY")
    );
    assert!(preview.endpoint.starts_with("https://api.anthropic.com"));
    // Nor user.db.
    let settings = app.store.user.get_setting(AI_CONFIG_KEY).await.unwrap();
    assert!(!settings.unwrap().to_string().contains("KEYCANARY"));
    let c = app.remove_ai_key().await.unwrap();
    assert!(!c.has_key);
    let c = app.reset_ai_previews().await.unwrap();
    assert!(!c.preview_skip);
}

#[tokio::test]
async fn the_arch_key_is_copied_only_on_request() {
    let mut app = app("ai-arch", false).await;
    let mine = Arc::new(MemoryKeyStore::new());
    let arch = Arc::new(MemoryKeyStore::new());
    app.set_key_stores(mine.clone(), arch.clone());
    assert!(!app.ai_arch_key_status().unwrap());
    let e = app.use_arch_key().await.unwrap_err();
    assert_eq!(code(&e), AppErrorCode::AiNoKey);
    arch.set(&KeyId::Anthropic, Secret::new(KEY).unwrap())
        .unwrap();
    assert!(app.ai_arch_key_status().unwrap());
    // Asking for the status copies nothing.
    assert!(!mine.has(&KeyId::Anthropic).unwrap());
    app.set_ai_config(anthropic_config()).await.unwrap();
    let c = app.use_arch_key().await.unwrap();
    assert!(c.has_key);
    assert!(mine.get(&KeyId::Anthropic).unwrap() == Some(Secret::new(KEY).unwrap()));
}

#[tokio::test]
async fn hidden_tests_locked_content_and_private_data_are_never_sent() {
    let app = app("ai-canary", false).await;
    app.set_ai_config(anthropic_config()).await.unwrap();
    app.set_ai_key(KEY.into()).await.unwrap();
    // Private data in every other source.
    app.set_note(PROBLEM, "NOTECANARY").await.unwrap();
    app.set_note("same-letters", "OTHERNOTECANARY")
        .await
        .unwrap();
    app.save_draft("same-letters", Language::Python, "OTHERDRAFTCANARY")
        .await
        .unwrap();
    app.set_setting("editor.font_size", &json!("SETTINGCANARY"))
        .await
        .unwrap();
    // A failed Submit whose first failure is a hidden test.
    let hidden = record(
        &app,
        Verdict::WrongAnswer,
        "OLDCODECANARY",
        Some(failure(TestKind::Hidden, 4, "HIDDENCANARY")),
    )
    .await;
    // A Run whose public failure claims made-up inputs: they are re-read from content.db.
    let mut run = report(
        Verdict::WrongAnswer,
        Some(failure(TestKind::Public, 1, "RUNCANARY")),
    );
    run.tests.push(TestOutcome {
        result: TestResult {
            index: 9,
            kind: TestKind::Hidden,
            verdict: Verdict::WrongAnswer,
            time_us: 1,
            memory_kb: 1,
            message: None,
        },
        actual: Some(json!("RUNHIDDENCANARY")),
        stdout: "RUNHIDDENCANARY".into(),
        stderr: None,
    });

    let content = app
        .store
        .content
        .get_problem(PROBLEM, UiLang::En)
        .await
        .unwrap();
    let editorial = content.editorial.clone().unwrap();
    let editorial_line = editorial
        .lines()
        .find(|l| l.trim().len() > 40)
        .unwrap()
        .trim()
        .to_string();
    let hidden_input = "[-4, -9, -1, -7]";
    let reference = app
        .store
        .content
        .reference_solution(PROBLEM, Language::Python)
        .await
        .unwrap()
        .unwrap();
    let reference_line = reference
        .lines()
        .find(|l| l.trim().len() > 20 && !l.contains("def two_sum"))
        .unwrap()
        .trim()
        .to_string();

    let mut bodies = Vec::new();
    for r in [
        AiRequest {
            submission_id: Some(hidden),
            ..req(Feature::Why)
        },
        AiRequest {
            run: Some(run.clone()),
            ..req(Feature::Why)
        },
        req(Feature::Nudge),
        req(Feature::Explain),
    ] {
        let p = app.ai_preview(r).await.unwrap();
        assert!(!p.unlocked);
        bodies.push(p.body);
    }
    let paths = [
        app.data_dir.display().to_string(),
        app.local_dir.display().to_string(),
    ];
    let user = std::env::var("USERNAME")
        .or_else(|_| std::env::var("USER"))
        .unwrap_or_default();
    for body in &bodies {
        for canary in [
            "KEYCANARY",
            "NOTECANARY",
            "OTHERDRAFTCANARY",
            "SETTINGCANARY",
            "OLDCODECANARY",
            "HIDDENCANARY",
            // A Run's public inputs and expected values come from content.db only.
            "RUNCANARY-IN",
            "RUNCANARY-EXPECTED",
            "RUNHIDDENCANARY",
            "same-letters",
        ] {
            assert!(!body.contains(canary), "{canary} was sent");
        }
        assert!(!body.contains(hidden_input), "a hidden test was sent");
        assert!(
            !body.contains(&editorial_line),
            "the locked editorial was sent"
        );
        assert!(
            !body.contains(&reference_line),
            "the locked reference was sent"
        );
        for p in &paths {
            assert!(!body.contains(p.as_str()), "a path was sent");
        }
        if user.len() >= 4 {
            assert!(
                !body.contains(&format!("\\\\{user}")),
                "the OS user was sent"
            );
        }
        // What is always sent: the statement and the code.
        assert!(body.contains("seen[x] = i"));
    }
    // The hidden failure keeps its kind, index, verdict and message code only.
    assert!(bodies[0].contains("hidden") && bodies[0].contains("output_mismatch"));
    // The Run's public failure carries content.db's public test 1.
    // ...while the user's own output on it is sent.
    assert!(bodies[1].contains("RUNCANARY-ACTUAL"));
    let public1 = &content.public_tests[0];
    let target = public1.input["target"].to_string();
    assert!(bodies[1].contains(&format!("\\\"target\\\":{target}")));

    // Solved: the editorial and the reference are sent.
    record(&app, Verdict::Accepted, CODE, None).await;
    let p = app.ai_preview(req(Feature::Explain)).await.unwrap();
    assert!(p.unlocked);
    assert!(p.body.contains(&json_escaped(&editorial_line)));
    assert!(p.body.contains(&json_escaped(&reference_line)));
}

fn json_escaped(s: &str) -> String {
    let j = serde_json::to_string(s).unwrap();
    // Escaped twice: the payload text is itself a JSON string in the body.
    let j = serde_json::to_string(&j[1..j.len() - 1]).unwrap();
    j[1..j.len() - 1].to_string()
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn feature_rules_are_checked_in_rust() {
    let app = app("ai-rules", true).await;
    app.set_ai_fake(Some("ok".into())).await.unwrap();
    let e = |r: AiRequest| {
        let app = &app;
        async move { app.ai_preview(r).await.unwrap_err().code }
    };
    assert_eq!(e(req(Feature::Why)).await, AppErrorCode::AiNeedsFailure);
    assert_eq!(e(req(Feature::Review)).await, AppErrorCode::AiNeedsAccepted);
    let wa = record(&app, Verdict::WrongAnswer, CODE, None).await;
    assert_eq!(
        e(AiRequest {
            submission_id: Some(wa),
            ..req(Feature::Review)
        })
        .await,
        AppErrorCode::AiNeedsAccepted
    );
    assert_eq!(
        e(AiRequest {
            question: Some("why sort?".into()),
            ..req(Feature::ExplainEditorial)
        })
        .await,
        AppErrorCode::AiLockedUntilUnlock
    );
    assert_eq!(
        e(AiRequest {
            divergence: Some(AiDivergence {
                step: 3,
                user: "a".into(),
                reference: "b".into()
            }),
            ..req(Feature::Explain)
        })
        .await,
        AppErrorCode::AiLockedUntilUnlock
    );
    assert_eq!(
        e(AiRequest {
            selection: Some(LineRange { from: 2, to: 99 }),
            ..req(Feature::Explain)
        })
        .await,
        AppErrorCode::InvalidInput
    );
    assert_eq!(
        e(AiRequest {
            lang: "fr".into(),
            ..req(Feature::Nudge)
        })
        .await,
        AppErrorCode::InvalidInput
    );
    assert_eq!(
        e(AiRequest {
            code: "x".repeat(MAX_CODE_BYTES + 1),
            ..req(Feature::Nudge)
        })
        .await,
        AppErrorCode::InvalidInput
    );
    assert_eq!(e(req(Feature::Followup)).await, AppErrorCode::InvalidInput);
    assert_eq!(
        e(AiRequest {
            counterexample: Some(AiCounterexample {
                input: json!([1]),
                brute_output: json!(1),
                user_output: json!(2)
            }),
            ..req(Feature::Why)
        })
        .await,
        AppErrorCode::AiNeedsFailure
    );
    // A Review takes its code from the submission, never the editor.
    let ac = record(&app, Verdict::Accepted, "SUBMITTEDCODE = 1\n", None).await;
    let p = app
        .ai_preview(AiRequest {
            submission_id: Some(ac),
            ..req(Feature::Review)
        })
        .await
        .unwrap();
    assert!(p.body.contains("SUBMITTEDCODE") && !p.body.contains("seen[x] = i"));
    // Unknown submissions are not found; another problem's are refused.
    let e2 = app
        .ai_preview(AiRequest {
            submission_id: Some(9999),
            ..req(Feature::Why)
        })
        .await
        .unwrap_err();
    assert_eq!(e2.code, AppErrorCode::NotFound);
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn nudges_are_capped_per_hint_level() {
    let app = app("ai-nudge", true).await;
    app.set_ai_fake(Some("ok".into())).await.unwrap();
    let n = app.ai_nudges_left(PROBLEM.into()).await.unwrap();
    assert_eq!((n.level, n.used, n.left), (0, 0, 3));
    assert!(n.hint_tiers >= 1);
    for i in 0..3u32 {
        let out = app.ai_run(req(Feature::Nudge), i, true).await.unwrap();
        assert!(matches!(out.output, Some(AiOutput::Nudge(_))));
        assert!(!out.cached);
    }
    // A cached answer is free; a new request is over the cap.
    let cached = app.ai_run(req(Feature::Nudge), 10, false).await.unwrap();
    assert!(cached.cached);
    let e = app.ai_run(req(Feature::Nudge), 11, true).await.unwrap_err();
    assert_eq!(e.code, AppErrorCode::AiNudgeLimit);
    assert_eq!(app.ai_nudges_left(PROBLEM.into()).await.unwrap().left, 0);
    // The next hint tier opens a new level.
    app.unlock_hint(PROBLEM, 1).await.unwrap();
    let n = app.ai_nudges_left(PROBLEM.into()).await.unwrap();
    assert_eq!((n.level, n.left), (1, 3));
    app.ai_run(req(Feature::Nudge), 12, true).await.unwrap();
    assert_eq!(app.ai_nudges_left(PROBLEM.into()).await.unwrap().left, 2);
    let usage = app.ai_usage().await.unwrap();
    assert_eq!(usage.len(), 1);
    assert_eq!((usage[0].provider.as_str(), usage[0].requests), ("fake", 4));
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn a_spoiler_is_held_back_until_show_anyway_marks_the_problem_assisted() {
    let app = app("ai-spoiler", true).await;
    app.set_ai_fake(Some("spoiler".into())).await.unwrap();
    let out = app.ai_run(req(Feature::Explain), 1, false).await.unwrap();
    assert_eq!(out.output, None);
    assert!(out.filtered.is_some());
    // Reopening the tab keeps it held back.
    let latest = app
        .ai_latest(Feature::Explain, PROBLEM.into(), CODE.into())
        .await
        .unwrap()
        .unwrap();
    assert_eq!((latest.output, latest.filtered.is_some()), (None, true));
    assert!(app.ai_assisted().await.unwrap().is_empty());

    let shown = app.ai_show_anyway(out.response_id).await.unwrap();
    assert!(shown.output.is_some());
    let marks = app.ai_assisted().await.unwrap();
    assert_eq!(marks.len(), 1);
    assert_eq!(
        (marks[0].problem_id.as_str(), marks[0].feature.as_str()),
        (PROBLEM, "explain")
    );
    // Assisted is only a mark: the problem is not solved and no submission was made.
    assert!(
        app.store
            .user
            .list_submissions(PROBLEM)
            .await
            .unwrap()
            .is_empty()
    );
    assert!(
        app.store
            .user
            .problem_status(PROBLEM)
            .await
            .unwrap()
            .is_none()
    );

    // Once solved, the filter is off.
    record(&app, Verdict::Accepted, CODE, None).await;
    let out = app.ai_run(req(Feature::Explain), 2, true).await.unwrap();
    assert!(out.filtered.is_none() && out.output.is_some());
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn reviews_take_three_what_if_threads_and_go_stale_on_edit() {
    let app = app("ai-review", true).await;
    app.set_ai_fake(Some("ok".into())).await.unwrap();
    let ac = record(&app, Verdict::Accepted, CODE, None).await;
    let r = AiRequest {
        submission_id: Some(ac),
        ..req(Feature::Review)
    };
    let out = app.ai_run(r.clone(), 1, false).await.unwrap();
    let Some(AiOutput::Review(review)) = &out.output else {
        panic!("not a review: {out:?}")
    };
    assert_eq!(review.followups.len(), 3);
    let ask = |q: u32, text: &str, code: &str| AiFollowupRequest {
        response_id: out.response_id,
        question: q,
        text: text.into(),
        request: AiRequest {
            code: code.into(),
            ..r.clone()
        },
    };
    for i in 0..3 {
        let t = app
            .ai_followup(ask(0, "and if n were huge?", CODE), i)
            .await
            .unwrap();
        assert!(t.ai && !t.text.is_empty());
    }
    // Six turns: the thread is full.
    let e = app.ai_followup(ask(0, "more?", CODE), 9).await.unwrap_err();
    assert_eq!(e.code, AppErrorCode::InvalidInput);
    assert_eq!(app.ai_thread(out.response_id, 0).await.unwrap().len(), 6);
    // Another question has its own thread; an edited code makes the review stale.
    let e = app
        .ai_followup(ask(1, "why?", "def two_sum(): pass\n"), 10)
        .await
        .unwrap_err();
    assert_eq!(e.code, AppErrorCode::InvalidInput);
    assert!(e.message.contains("changed"));
    let e = app.ai_followup(ask(7, "why?", CODE), 11).await.unwrap_err();
    assert_eq!(e.code, AppErrorCode::InvalidInput);
    // The latest review is found again for the same code only.
    assert!(
        app.ai_latest(Feature::Review, PROBLEM.into(), CODE.into())
            .await
            .unwrap()
            .is_some()
    );
    assert!(
        app.ai_latest(Feature::Review, PROBLEM.into(), "x = 1\n".into())
            .await
            .unwrap()
            .is_none()
    );
    app.clear_ai_history().await.unwrap();
    assert!(
        app.ai_latest(Feature::Review, PROBLEM.into(), CODE.into())
            .await
            .unwrap()
            .is_none()
    );
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn tutor_commands_are_locked_in_a_mock_interview() {
    use crate::interview::InterviewSetup;
    let app = app("ai-interview-lock", true).await;
    app.set_ai_fake(Some("ok".into())).await.unwrap();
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
    let pid = v.problems[0].id.clone();
    let r = AiRequest {
        problem_id: pid.clone(),
        code: "x = 1\n".into(),
        ..req(Feature::Nudge)
    };
    let locked = |e: AppError| assert_eq!(e.code, AppErrorCode::LockedInInterview, "{e}");
    locked(app.ai_preview(r.clone()).await.unwrap_err());
    locked(app.ai_run(r.clone(), 1, false).await.unwrap_err());
    locked(
        app.ai_latest(Feature::Nudge, pid.clone(), "x".into())
            .await
            .unwrap_err(),
    );
    locked(app.ai_nudges_left(pid.clone()).await.unwrap_err());
    // Other problems still work.
    app.ai_preview(req(Feature::Nudge)).await.unwrap();
}

/// One scripted HTTP reply on 127.0.0.1; returns the base URL and what it received.
fn stub(status: u16, body: String) -> (String, Arc<Mutex<String>>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://127.0.0.1:{}", listener.local_addr().unwrap().port());
    let seen = Arc::new(Mutex::new(String::new()));
    let log = seen.clone();
    std::thread::spawn(move || {
        let Ok((stream, _)) = listener.accept() else {
            return;
        };
        let mut reader = BufReader::new(stream.try_clone().unwrap());
        let mut head = String::new();
        let mut len = 0usize;
        loop {
            let mut h = String::new();
            reader.read_line(&mut h).unwrap();
            if h.trim().is_empty() {
                break;
            }
            if let Some((k, v)) = h.split_once(':')
                && k.trim().eq_ignore_ascii_case("content-length")
            {
                len = v.trim().parse().unwrap();
            }
            head.push_str(&h);
        }
        let mut b = vec![0u8; len];
        reader.read_exact(&mut b).unwrap();
        head.push_str(&String::from_utf8_lossy(&b));
        *log.lock().unwrap() = head;
        let out = format!(
            "HTTP/1.1 {status} X\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
            body.len()
        );
        let mut stream = stream;
        let _ = stream.write_all(out.as_bytes());
    });
    (base, seen)
}

#[tokio::test]
async fn a_request_reaches_the_provider_with_the_key_only_in_its_header() {
    let mut app = app("ai-stub", false).await;
    let nudge = json!({"nudge": "Look at what you store in seen before you check it.", "question": "What should you look up first?", "lines": [{"from": 3, "to": 4}]});
    let answer = json!({
        "content": [{"type": "text", "text": nudge.to_string()}],
        "usage": {"input_tokens": 120, "output_tokens": 40}
    });
    let (base, seen) = stub(200, answer.to_string());
    app.set_anthropic_base(&base);
    app.set_ai_config(anthropic_config()).await.unwrap();
    app.set_ai_key(KEY.into()).await.unwrap();
    let out = app.ai_run(req(Feature::Nudge), 1, false).await.unwrap();
    assert!(matches!(out.output, Some(AiOutput::Nudge(_))), "{out:?}");
    assert_eq!((out.input_tokens, out.output_tokens), (120, 40));
    assert!(out.cost_usd.is_some());
    let got = seen.lock().unwrap().clone();
    assert!(got.starts_with("POST /v1/messages"));
    assert!(
        got.to_ascii_lowercase()
            .contains(&format!("x-api-key: {}", KEY.to_ascii_lowercase()))
    );
    // The key is in the header and nowhere in the body.
    assert_eq!(got.matches("KEYCANARY").count(), 1);
    assert!(!serde_json::to_string(&out).unwrap().contains("KEYCANARY"));
    let rows = app.store.user.ai_responses().await.unwrap();
    assert!(rows.iter().all(|r| !format!("{r:?}").contains("KEYCANARY")));

    // A refused key is a typed error without the key.
    let (base, _) = stub(
        401,
        "{\"error\":{\"message\":\"bad key KEYCANARY\"}}".into(),
    );
    app.set_anthropic_base(&base);
    let e = app.ai_run(req(Feature::Nudge), 2, true).await.unwrap_err();
    assert_eq!(e.code, AppErrorCode::AiBadKey);
    assert!(!e.message.contains("KEYCANARY"));
}

#[cfg(debug_assertions)] // needs the fake provider, which release builds don't have
#[tokio::test]
async fn ai_history_travels_in_a_v3_export_without_usage_or_config() {
    let a = app("ai-export-a", true).await;
    a.set_ai_fake(Some("ok".into())).await.unwrap();
    a.set_ai_config(anthropic_config()).await.unwrap();
    let ac = record(&a, Verdict::Accepted, CODE, None).await;
    let r = AiRequest {
        submission_id: Some(ac),
        ..req(Feature::Review)
    };
    let review = a.ai_run(r.clone(), 1, false).await.unwrap();
    a.ai_followup(
        AiFollowupRequest {
            response_id: review.response_id,
            question: 1,
            text: "what if the input were sorted?".into(),
            request: r,
        },
        2,
    )
    .await
    .unwrap();
    a.store.user.add_ai_nudge(PROBLEM, 0).await.unwrap();
    a.store
        .user
        .mark_ai_assisted(PROBLEM, "nudge")
        .await
        .unwrap();

    let dir = crate::testutil::temp_dir("ai-export");
    let file = dir.join("out.kbx.json");
    let counts = a.export_to(&file).await.unwrap();
    assert_eq!(
        (
            counts.ai_responses,
            counts.ai_threads,
            counts.ai_nudges,
            counts.ai_assisted
        ),
        (1, 1, 1, 1)
    );
    let text = std::fs::read_to_string(&file).unwrap();
    assert!(text.contains("\"format\": \"katabox-export/v3\""));
    assert!(!text.contains(AI_CONFIG_KEY) && !text.contains(AI_FAKE_KEY));
    assert!(!text.contains("ai_usage"));

    let b = app("ai-export-b", true).await;
    let p = b.import_preview_from(&file).await.unwrap();
    assert_eq!(p.counts.ai_responses, 1);
    b.import_apply(p.id).await.unwrap();
    let rows = b.store.user.ai_responses().await.unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(
        b.store
            .user
            .ai_thread_turns(rows[0].id, 1)
            .await
            .unwrap()
            .len(),
        2
    );
    assert_eq!(b.ai_assisted().await.unwrap().len(), 1);
    assert_eq!(b.store.user.ai_nudge_count(PROBLEM, 0).await.unwrap(), 1);
    assert!(b.ai_usage().await.unwrap().is_empty());
    assert_eq!(b.ai_config().await.unwrap().provider, None);
    // Importing again changes nothing.
    let p = b.import_preview_from(&file).await.unwrap();
    let again = b.import_apply(p.id).await.unwrap();
    assert_eq!((again.added, again.updated), (0, 0));

    // Refused: AI records in a v2 file, and bad AI rows.
    let base: Value = serde_json::from_str(&text).unwrap();
    type Mutation = Box<dyn Fn(&mut Value)>;
    let cases: Vec<(&str, Mutation)> = vec![
        (
            "v2 with v3 records",
            Box::new(|v| v["format"] = json!("katabox-export/v2")),
        ),
        (
            "feature",
            Box::new(|v| v["data"]["ai_responses"][0]["feature"] = json!("interview_turn")),
        ),
        (
            "provider",
            Box::new(|v| v["data"]["ai_responses"][0]["provider"] = json!("evil")),
        ),
        (
            "output",
            Box::new(|v| v["data"]["ai_responses"][0]["output"] = json!("{\"feature\":\"nudge\"}")),
        ),
        (
            "cache key",
            Box::new(|v| v["data"]["ai_responses"][0]["cache_key"] = json!("../x")),
        ),
        (
            "orphan thread",
            Box::new(|v| v["data"]["ai_threads"][0]["cache_key"] = json!("0".repeat(64))),
        ),
        (
            "turn order",
            Box::new(|v| v["data"]["ai_threads"][0]["turns"][0]["role"] = json!("ai")),
        ),
        (
            "nudge count",
            Box::new(|v| v["data"]["ai_nudges"][0]["count"] = json!(9)),
        ),
        (
            "unknown field",
            Box::new(|v| v["data"]["ai_assisted"][0]["key"] = json!("sk-ant")),
        ),
    ];
    let c = app("ai-export-c", false).await;
    for (what, mutate) in cases {
        let mut v = base.clone();
        mutate(&mut v);
        let f = dir.join("bad.kbx.json");
        std::fs::write(&f, serde_json::to_vec(&v).unwrap()).unwrap();
        let e = c.import_preview_from(&f).await.unwrap_err();
        assert_eq!(e.code, AppErrorCode::ImportInvalid, "{what}");
    }
    assert!(c.store.user.ai_responses().await.unwrap().is_empty());
}
