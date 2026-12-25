//! KataBox desktop shell: resolves the app's folders, holds the [`kb_app::App`] and
//! exposes it as typed Tauri commands (ADR 0011). Keep business logic out of this crate;
//! it belongs in `crates/` (mostly kb-app). Every command is a short forward to kb-app
//! and returns `Result<T, AppError>`.

mod links;
mod splash;
mod window_state;

use std::path::{Path, PathBuf};

use kb_app::ai::{
    AiAssisted, AiConfig, AiConfigInput, AiConnection, AiFeature, AiFollowupRequest, AiNudges,
    AiOutcome, AiPreview, AiRequest, AiTurn, AiUsage,
};
use kb_app::ai_interview::{AiInterviewOutcome, AiInterviewTurnRequest, AiInterviewView};
use kb_app::comforts::{SearchResults, SnippetInput};
use kb_app::debug::{DebugAction, DebugInspect, DebugReference, DebugStart, DebugView};
use kb_app::interview::{InterviewResult, InterviewSetup, InterviewView};
use kb_app::journal::{JournalOverview, MistakeView};
use kb_app::kata::{KataOptions, KataOverview, KataStart, KataView};
use kb_app::plan_app::{PlanIcsLabels, PlanSetup, PlanView};
use kb_app::practice::{
    DailyProblem, ListView, PatternProgress, ReviewItem, ReviewState, ReviewSummary,
    SolvedBreakdown,
};
use kb_app::profile::ProfileView;
use kb_app::rating::RatingsView;
use kb_app::reading::{ReadingAnswer, ReadingResult};
use kb_app::transfer::{ImportPreview, ImportResult, TransferCounts};
use kb_app::{
    App, AppError, AppErrorCode, AppInfo, AppPaths, ContinueItem, CustomInput, EditorialState,
    LanguagesInfo, SubmissionView, SubmitOptions, SubmitResult,
};
use kb_app::{LanguageCount, LearnTopicView};
use kb_core::debug::EvalResult;
use kb_core::{JudgeEvent, Language, Report};
use kb_store::journal::ReflectionRow;
use kb_store::kata::KataAttemptRow;
use kb_store::reading_answers::ReadingAnswerRow;
use kb_store::snippets::SnippetRow;
use kb_store::{AcceptedSolution, ActivityRow, LearnPath, LearnSubject, LearnTopicSummary};
use kb_store::{
    Draft, ProblemFilter, ProblemSummary, ProblemView, Snapshot, SubmissionSummary, UiLang,
};
use kb_store::{ReadingLink, ReadingSetSummary, ReadingSetView};
use serde_json::Value;
use tauri::ipc::Channel;
use tauri::path::BaseDirectory;
use tauri::{Manager, State};

type Res<T> = Result<T, AppError>;

/// The opened app, or why it could not open (every command then returns that error,
/// and the UI shows it instead of crashing).
struct AppState(Result<App, AppError>);

impl AppState {
    fn app(&self) -> Res<&App> {
        self.0.as_ref().map_err(Clone::clone)
    }
}

#[tauri::command]
#[specta::specta]
async fn app_info(state: State<'_, AppState>) -> Res<AppInfo> {
    state.app()?.app_info().await
}

/// The Learn topics of each practice pattern (Library and Progress link to them).
#[tauri::command]
#[specta::specta]
async fn learn_by_pattern(
    state: State<'_, AppState>,
    ui_lang: UiLang,
) -> Res<Vec<kb_app::PatternTopics>> {
    state.app()?.learn_by_pattern(ui_lang).await
}

/// Every Learn topic's state (to come, watched, solved, rusty, next), for the map and the
/// topic lists (ADR 0052). `next` is the next topic of the user's path.
#[tauri::command]
#[specta::specta]
async fn learn_states(
    state: State<'_, AppState>,
    next: Option<String>,
    ui_lang: UiLang,
) -> Res<Vec<kb_app::TopicState>> {
    state.app()?.learn_states(next.as_deref(), ui_lang).await
}

/// Home's "Review a topic": a viewed topic (`learn.viewed`, in order) with an unsolved
/// linked problem.
#[tauri::command]
#[specta::specta]
async fn topic_to_review(
    state: State<'_, AppState>,
    viewed: Vec<String>,
    ui_lang: UiLang,
) -> Res<Option<kb_app::TopicReview>> {
    state.app()?.topic_to_review(&viewed, ui_lang).await
}

/// The welcome flow's three placement problems.
#[tauri::command]
#[specta::specta]
async fn placement_problems(
    state: State<'_, AppState>,
    ui_lang: UiLang,
) -> Res<Vec<ProblemSummary>> {
    state.app()?.placement_problems(ui_lang).await
}

/// Finish the welcome flow: sets where practice starts (from the placement's solves, or
/// fundamentals) and returns the problem to open first.
#[tauri::command]
#[specta::specta]
async fn finish_onboarding(
    state: State<'_, AppState>,
    placement: Option<Vec<String>>,
    ui_lang: UiLang,
) -> Res<Option<ProblemSummary>> {
    state.app()?.finish_onboarding(placement, ui_lang).await
}

/// What "Copy diagnostics" shows: versions and flags, never paths or user data.
#[tauri::command]
#[specta::specta]
async fn diagnostics(state: State<'_, AppState>) -> Res<kb_app::Diagnostics> {
    let mut d = state.app()?.diagnostics().await?;
    if cfg!(feature = "updater") {
        d.features.push("updater".into());
    }
    Ok(d)
}

#[tauri::command]
#[specta::specta]
async fn list_problems(
    state: State<'_, AppState>,
    filter: ProblemFilter,
) -> Res<Vec<ProblemSummary>> {
    state.app()?.list_problems(&filter).await
}

/// Every Learn subject with its topics (ADR 0029).
#[tauri::command]
#[specta::specta]
async fn learn_catalog(state: State<'_, AppState>, ui_lang: UiLang) -> Res<Vec<LearnSubject>> {
    state.app()?.learn_catalog(ui_lang).await
}

/// The learning paths on Learn home (Phase 6).
#[tauri::command]
#[specta::specta]
async fn learn_paths(state: State<'_, AppState>, ui_lang: UiLang) -> Res<Vec<LearnPath>> {
    state.app()?.learn_paths(ui_lang).await
}

/// One Learn topic page with its linked problems.
#[tauri::command]
#[specta::specta]
async fn learn_topic(
    state: State<'_, AppState>,
    id: String,
    ui_lang: UiLang,
) -> Res<LearnTopicView> {
    state.app()?.learn_topic(&id, ui_lang).await
}

/// Learn topics matching free text in either language.
#[tauri::command]
#[specta::specta]
async fn search_learn(
    state: State<'_, AppState>,
    query: String,
    ui_lang: UiLang,
) -> Res<Vec<LearnTopicSummary>> {
    state.app()?.search_learn(&query, ui_lang).await
}

/// The most recently edited draft whose problem exists, for Home's "Continue".
#[tauri::command]
#[specta::specta]
async fn continue_item(state: State<'_, AppState>, ui_lang: UiLang) -> Res<Option<ContinueItem>> {
    state.app()?.continue_item(ui_lang).await
}

#[tauri::command]
#[specta::specta]
async fn get_problem(state: State<'_, AppState>, id: String, ui_lang: UiLang) -> Res<ProblemView> {
    state.app()?.get_problem(&id, ui_lang).await
}

/// The editorial and its lock state (unlocked when solved or after 3 failed submits).
#[tauri::command]
#[specta::specta]
async fn editorial(
    state: State<'_, AppState>,
    problem: String,
    ui_lang: UiLang,
) -> Res<EditorialState> {
    state.app()?.editorial(&problem, ui_lang).await
}

/// The language of the problem's most recently edited draft.
#[tauri::command]
#[specta::specta]
async fn last_language(state: State<'_, AppState>, problem: String) -> Res<Option<Language>> {
    state.app()?.last_language(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn get_stub(state: State<'_, AppState>, problem: String, language: Language) -> Res<String> {
    state.app()?.get_stub(&problem, language).await
}

#[tauri::command]
#[specta::specta]
async fn load_draft(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
) -> Res<Option<Draft>> {
    state.app()?.load_draft(&problem, language).await
}

#[tauri::command]
#[specta::specta]
async fn save_draft(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
    code: String,
) -> Res<()> {
    state.app()?.save_draft(&problem, language, &code).await
}

/// Public tests plus `custom` inputs; progress goes to `on_event`.
#[tauri::command]
#[specta::specta]
async fn run(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
    code: String,
    custom: Vec<CustomInput>,
    on_event: Channel<JudgeEvent>,
) -> Res<Report> {
    let send = move |e| {
        let _ = on_event.send(e);
    };
    state
        .app()?
        .run(&problem, language, &code, custom, send)
        .await
}

/// Shrink a failing input to a smaller one that still fails (ADR 0030); progress goes to
/// `on_event` after each round.
#[tauri::command]
#[specta::specta]
async fn shrink(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
    code: String,
    input: CustomInput,
    on_event: Channel<kb_app::ShrinkEvent>,
) -> Res<kb_app::ShrinkResult> {
    let send = move |e| {
        let _ = on_event.send(e);
    };
    state
        .app()?
        .shrink(&problem, language, &code, input, send)
        .await
}

/// Stop the running shrink after its current sandbox run.
#[tauri::command]
#[specta::specta]
async fn cancel_shrink(state: State<'_, AppState>) -> Res<()> {
    state.app()?.cancel_shrink();
    Ok(())
}

/// Check custom inputs against the signature and validate.py (expansion M9).
#[tauri::command]
#[specta::specta]
async fn check_custom(
    state: State<'_, AppState>,
    problem: String,
    inputs: Vec<CustomInput>,
) -> Res<kb_app::CustomCheck> {
    state.app()?.check_custom(&problem, inputs).await
}

/// The stress lab (expansion M8): `code` against `brute` on generated inputs.
#[tauri::command]
#[specta::specta]
async fn stress_test(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
    code: String,
    brute: String,
    on_event: Channel<kb_app::stress::StressEvent>,
) -> Res<kb_app::stress::StressResult> {
    let send = move |e| {
        let _ = on_event.send(e);
    };
    state
        .app()?
        .stress(&problem, language, &code, &brute, send)
        .await
}

#[tauri::command]
#[specta::specta]
async fn cancel_stress(state: State<'_, AppState>) -> Res<()> {
    state.app()?.cancel_stress();
    Ok(())
}

#[tauri::command]
#[specta::specta]
async fn stress_brute(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
) -> Res<Option<String>> {
    state.app()?.stress_brute(&problem, language).await
}

#[tauri::command]
#[specta::specta]
async fn save_stress_brute(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
    code: String,
) -> Res<()> {
    state
        .app()?
        .save_stress_brute(&problem, language, &code)
        .await
}

/// Every test; the submission is recorded. Progress goes to `on_event`.
#[tauri::command]
#[specta::specta]
async fn submit(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
    code: String,
    opts: SubmitOptions,
    on_event: Channel<JudgeEvent>,
) -> Res<SubmitResult> {
    let send = move |e| {
        let _ = on_event.send(e);
    };
    state
        .app()?
        .submit(&problem, language, &code, &opts, send)
        .await
}

/// Measure the solution at growing sizes and estimate its complexity (ADR 0024).
#[tauri::command]
#[specta::specta]
async fn profile_solution(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
    code: String,
) -> Res<ProfileView> {
    state
        .app()?
        .profile_solution(&problem, language, &code)
        .await
}

#[tauri::command]
#[specta::specta]
async fn list_submissions(
    state: State<'_, AppState>,
    problem: String,
) -> Res<Vec<SubmissionSummary>> {
    state.app()?.list_submissions(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn get_submission(state: State<'_, AppState>, id: i64) -> Res<SubmissionView> {
    state.app()?.get_submission(id).await
}

#[tauri::command]
#[specta::specta]
async fn list_snapshots(state: State<'_, AppState>, problem: String) -> Res<Vec<Snapshot>> {
    state.app()?.list_snapshots(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn restore_snapshot(state: State<'_, AppState>, id: i64) -> Res<Snapshot> {
    state.app()?.restore_snapshot(id).await
}

#[tauri::command]
#[specta::specta]
async fn get_note(state: State<'_, AppState>, problem: String) -> Res<Option<String>> {
    state.app()?.get_note(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn set_note(state: State<'_, AppState>, problem: String, body: String) -> Res<()> {
    state.app()?.set_note(&problem, &body).await
}

#[tauri::command]
#[specta::specta]
async fn unlock_hint(state: State<'_, AppState>, problem: String, tier: u32) -> Res<Vec<u32>> {
    state.app()?.unlock_hint(&problem, tier).await
}

#[tauri::command]
#[specta::specta]
async fn unlocked_hints(state: State<'_, AppState>, problem: String) -> Res<Vec<u32>> {
    state.app()?.unlocked_hints(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn get_setting(state: State<'_, AppState>, key: String) -> Res<Option<Value>> {
    state.app()?.get_setting(&key).await
}

#[tauri::command]
#[specta::specta]
async fn set_setting(state: State<'_, AppState>, key: String, value: Value) -> Res<()> {
    state.app()?.set_setting(&key, &value).await
}

// --- Practice (ADR 0019): `today` is the user's local date, YYYY-MM-DD ---------------

/// The pattern map: every pattern with solved/total and its next problem.
#[tauri::command]
#[specta::specta]
async fn patterns(state: State<'_, AppState>, lang: UiLang) -> Res<Vec<PatternProgress>> {
    state.app()?.patterns(lang).await
}

/// What to solve after `problem` (never a solved one).
#[tauri::command]
#[specta::specta]
async fn next_problem(
    state: State<'_, AppState>,
    problem: String,
    lang: UiLang,
) -> Res<Option<ProblemSummary>> {
    state.app()?.next_problem(&problem, lang).await
}

/// Today's daily problem, picked once per local day.
#[tauri::command]
#[specta::specta]
async fn daily_problem(
    state: State<'_, AppState>,
    today: String,
    lang: UiLang,
) -> Res<Option<DailyProblem>> {
    state.app()?.daily_problem(&today, lang).await
}

/// Progress → heatmap: Submits since `since_ms` (UTC ms); the UI buckets local days.
#[tauri::command]
#[specta::specta]
async fn activity(state: State<'_, AppState>, since_ms: i64) -> Res<Vec<ActivityRow>> {
    state.app()?.activity(since_ms).await
}

/// Progress → solved by difficulty and by topic.
#[tauri::command]
#[specta::specta]
async fn solved_breakdown(state: State<'_, AppState>, lang: UiLang) -> Res<SolvedBreakdown> {
    state.app()?.solved_breakdown(lang).await
}

/// Progress → the review queue at a glance.
#[tauri::command]
#[specta::specta]
async fn review_summary(state: State<'_, AppState>, today: String) -> Res<ReviewSummary> {
    state.app()?.review_summary(&today).await
}

/// The main window's UI has rendered (ADR 0041): show the main window and close the
/// splash. Called once by the UI; calls from any other window are ignored.
#[tauri::command]
#[specta::specta]
async fn app_ready(app: tauri::AppHandle, webview: tauri::WebviewWindow) -> Res<()> {
    if webview.label() != "main" {
        return Ok(());
    }
    tauri::async_runtime::spawn_blocking(move || splash::ready(&app))
        .await
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
}

/// Settings → Appearance → "Reset window size and position": the default size, centred,
/// saved as the window's new bounds.
#[tauri::command]
#[specta::specta]
async fn reset_window(window: tauri::WebviewWindow) -> Res<()> {
    tauri::async_runtime::spawn_blocking(move || window_state::reset(&window))
        .await
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
}

/// Settings → About → Third-party notices (the bundled text; `None` in dev builds).
#[tauri::command]
#[specta::specta]
async fn third_party_notices(app: tauri::AppHandle) -> Res<Option<String>> {
    let path = app
        .path()
        .resolve("THIRD_PARTY_NOTICES.txt", BaseDirectory::Resource)
        .map_err(|e| AppError::new(AppErrorCode::Internal, format!("notices resource: {e}")))?;
    tauri::async_runtime::spawn_blocking(move || kb_app::third_party_notices(&path))
        .await
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?
}

/// Consecutive days with the daily problem solved.
#[tauri::command]
#[specta::specta]
async fn streak(state: State<'_, AppState>, today: String) -> Res<u32> {
    state.app()?.streak(&today).await
}

#[tauri::command]
#[specta::specta]
async fn reviews_due(
    state: State<'_, AppState>,
    today: String,
    lang: UiLang,
) -> Res<Vec<ReviewItem>> {
    state.app()?.reviews_due(&today, lang).await
}

#[tauri::command]
#[specta::specta]
async fn review_state(
    state: State<'_, AppState>,
    problem: String,
    today: String,
) -> Res<Option<ReviewState>> {
    state.app()?.review_state(&problem, &today).await
}

#[tauri::command]
#[specta::specta]
async fn review_snooze(state: State<'_, AppState>, problem: String, today: String) -> Res<()> {
    state.app()?.review_snooze(&problem, &today).await
}

#[tauri::command]
#[specta::specta]
async fn review_remove(state: State<'_, AppState>, problem: String) -> Res<()> {
    state.app()?.review_remove(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn review_add(state: State<'_, AppState>, problem: String, today: String) -> Res<()> {
    state.app()?.review_add(&problem, &today).await
}

#[tauri::command]
#[specta::specta]
async fn lists(state: State<'_, AppState>, lang: UiLang) -> Res<Vec<ListView>> {
    state.app()?.lists(lang).await
}

/// Create a list; returns its id.
#[tauri::command]
#[specta::specta]
async fn create_list(state: State<'_, AppState>, name: String) -> Res<i64> {
    state.app()?.create_list(&name).await
}

#[tauri::command]
#[specta::specta]
async fn rename_list(state: State<'_, AppState>, id: i64, name: String) -> Res<()> {
    state.app()?.rename_list(id, &name).await
}

#[tauri::command]
#[specta::specta]
async fn delete_list(state: State<'_, AppState>, id: i64) -> Res<()> {
    state.app()?.delete_list(id).await
}

#[tauri::command]
#[specta::specta]
async fn add_to_list(state: State<'_, AppState>, id: i64, problem: String) -> Res<()> {
    state.app()?.add_to_list(id, &problem).await
}

#[tauri::command]
#[specta::specta]
async fn remove_from_list(state: State<'_, AppState>, id: i64, problem: String) -> Res<()> {
    state.app()?.remove_from_list(id, &problem).await
}

/// Put a list's problems in this order (exactly the list's problems).
#[tauri::command]
#[specta::specta]
async fn reorder_list(state: State<'_, AppState>, id: i64, problems: Vec<String>) -> Res<()> {
    state.app()?.reorder_list(id, &problems).await
}

/// Ids of the lists holding `problem`.
#[tauri::command]
#[specta::specta]
async fn lists_with(state: State<'_, AppState>, problem: String) -> Res<Vec<i64>> {
    state.app()?.lists_with(&problem).await
}

// --- Practice modes (ADR 0020) --------------------------------------------------------

/// The workspace opened `problem` (mock interviews pick never-opened problems).
#[tauri::command]
#[specta::specta]
async fn mark_opened(state: State<'_, AppState>, problem: String) -> Res<()> {
    state.app()?.mark_opened(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn start_interview(
    state: State<'_, AppState>,
    setup: InterviewSetup,
    lang: UiLang,
) -> Res<InterviewView> {
    state.app()?.start_interview(&setup, lang).await
}

/// The running mock interview, if any (ended first when its time is up).
#[tauri::command]
#[specta::specta]
async fn interview_active(state: State<'_, AppState>, lang: UiLang) -> Res<Option<InterviewView>> {
    state.app()?.interview_active(lang).await
}

#[tauri::command]
#[specta::specta]
async fn end_interview(state: State<'_, AppState>, lang: UiLang) -> Res<InterviewResult> {
    state.app()?.end_interview(lang).await
}

/// Past mock interviews, newest first.
#[tauri::command]
#[specta::specta]
async fn interviews(state: State<'_, AppState>, lang: UiLang) -> Res<Vec<InterviewResult>> {
    state.app()?.interviews(lang).await
}

// --- Reading exercises (expansion M7, ADR 0035) --------------------------------------

#[tauri::command]
#[specta::specta]
async fn reading_sets(state: State<'_, AppState>, ui_lang: UiLang) -> Res<Vec<ReadingSetSummary>> {
    state.app()?.reading_sets(ui_lang).await
}

#[tauri::command]
#[specta::specta]
async fn reading_set(
    state: State<'_, AppState>,
    id: String,
    ui_lang: UiLang,
) -> Res<ReadingSetView> {
    state.app()?.reading_set(&id, ui_lang).await
}

#[tauri::command]
#[specta::specta]
async fn reading_answers(state: State<'_, AppState>) -> Res<Vec<ReadingAnswerRow>> {
    state.app()?.reading_answers().await
}

#[tauri::command]
#[specta::specta]
async fn reading_links(
    state: State<'_, AppState>,
    topic: String,
    ui_lang: UiLang,
) -> Res<Vec<ReadingLink>> {
    state.app()?.reading_links(&topic, ui_lang).await
}

#[tauri::command]
#[specta::specta]
async fn answer_reading(
    state: State<'_, AppState>,
    item: String,
    answer: ReadingAnswer,
    ui_lang: UiLang,
) -> Res<ReadingResult> {
    state.app()?.answer_reading(&item, answer, ui_lang).await
}

// --- Snippets and search (expansion M4, ADR 0034) ------------------------------------

#[tauri::command]
#[specta::specta]
async fn snippets(state: State<'_, AppState>) -> Res<Vec<SnippetRow>> {
    state.app()?.snippets().await
}

#[tauri::command]
#[specta::specta]
async fn save_snippet(state: State<'_, AppState>, snippet: SnippetInput) -> Res<SnippetRow> {
    state.app()?.save_snippet(&snippet).await
}

#[tauri::command]
#[specta::specta]
async fn delete_snippet(state: State<'_, AppState>, uid: String) -> Res<()> {
    state.app()?.delete_snippet(&uid).await
}

/// "Search everything": problems, Learn topics and snippets.
#[tauri::command]
#[specta::specta]
async fn search_all(state: State<'_, AppState>, query: String, lang: UiLang) -> Res<SearchResults> {
    state.app()?.search_all(&query, lang).await
}

// --- Mistake journal and reflections (expansion M3, ADR 0034) ------------------------

/// Progress → Mistakes: counts per tag with the latest examples.
#[tauri::command]
#[specta::specta]
async fn journal_overview(state: State<'_, AppState>, lang: UiLang) -> Res<JournalOverview> {
    state.app()?.journal_overview(lang).await
}

/// A failed submission's tags and note (`None` for an Accepted one).
#[tauri::command]
#[specta::specta]
async fn submission_mistake(
    state: State<'_, AppState>,
    submission: i64,
) -> Res<Option<MistakeView>> {
    state.app()?.submission_mistake(submission).await
}

#[tauri::command]
#[specta::specta]
async fn set_submission_mistake(
    state: State<'_, AppState>,
    submission: i64,
    tags: Vec<String>,
    note: String,
) -> Res<()> {
    state
        .app()?
        .set_submission_mistake(submission, &tags, &note)
        .await
}

/// The shrinker found a smaller failing input for this submission's failure.
#[tauri::command]
#[specta::specta]
async fn tag_shrunk(state: State<'_, AppState>, submission: i64) -> Res<()> {
    state.app()?.tag_shrunk(submission).await
}

#[tauri::command]
#[specta::specta]
async fn reflection(state: State<'_, AppState>, problem: String) -> Res<Option<ReflectionRow>> {
    state.app()?.reflection(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn set_reflection(
    state: State<'_, AppState>,
    problem: String,
    why: String,
    time_class: Option<String>,
    space_class: Option<String>,
) -> Res<()> {
    state
        .app()?
        .set_reflection(
            &problem,
            &why,
            time_class.as_deref(),
            space_class.as_deref(),
        )
        .await
}

// --- Skill rating and study plans (expansion M2, ADR 0033) ---------------------------

/// Ratings per pattern and overall (replayed from the history; estimated).
#[tauri::command]
#[specta::specta]
async fn ratings(state: State<'_, AppState>) -> Res<RatingsView> {
    state.app()?.ratings().await
}

/// The active study plan, if any.
#[tauri::command]
#[specta::specta]
async fn plan_view(state: State<'_, AppState>, lang: UiLang) -> Res<Option<PlanView>> {
    state.app()?.plan_view(lang).await
}

#[tauri::command]
#[specta::specta]
async fn create_plan(state: State<'_, AppState>, setup: PlanSetup, lang: UiLang) -> Res<PlanView> {
    state.app()?.create_plan(&setup, lang).await
}

/// Mark a plan item `pending`, `done` or `skipped`.
#[tauri::command]
#[specta::specta]
async fn set_plan_item(
    state: State<'_, AppState>,
    plan: i64,
    position: u32,
    status: String,
) -> Res<()> {
    state.app()?.set_plan_item(plan, position, &status).await
}

/// Move a plan item (and the pending items after it) one day later.
#[tauri::command]
#[specta::specta]
async fn reschedule_plan_item(state: State<'_, AppState>, plan: i64, position: u32) -> Res<()> {
    state.app()?.reschedule_plan_item(plan, position).await
}

#[tauri::command]
#[specta::specta]
async fn archive_plan(state: State<'_, AppState>, plan: i64) -> Res<()> {
    state.app()?.archive_plan(plan).await
}

/// Progress → Plan → Export to calendar: a Save dialog, then the plan as an `.ics`
/// file. `None` when cancelled, else the file name.
#[tauri::command]
#[specta::specta]
async fn export_plan_ics(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    labels: PlanIcsLabels,
    lang: UiLang,
) -> Res<Option<String>> {
    let kb = state.app()?;
    let name = format!("katabox-plan-{}.ics", chrono_free_today());
    let Some(path) = pick_file(app, "Calendar", &["ics"], Some(name)).await? else {
        return Ok(None);
    };
    kb.export_plan_ics(&path, &labels, lang).await?;
    Ok(path.file_name().map(|n| n.to_string_lossy().into_owned()))
}

// --- Kata drills (expansion M1, ADR 0033) ---------------------------------------------

/// Today's daily kata, the patterns and lists a kata can start from, and the running one.
#[tauri::command]
#[specta::specta]
async fn kata_options(state: State<'_, AppState>, today: String, lang: UiLang) -> Res<KataOptions> {
    state.app()?.kata_options(&today, lang).await
}

#[tauri::command]
#[specta::specta]
async fn start_kata(state: State<'_, AppState>, start: KataStart, lang: UiLang) -> Res<KataView> {
    state.app()?.start_kata(&start, lang).await
}

/// The running kata, if any (ended first once it expired).
#[tauri::command]
#[specta::specta]
async fn kata_state(state: State<'_, AppState>, lang: UiLang) -> Res<Option<KataView>> {
    state.app()?.kata_state(lang).await
}

/// The workspace opened `problem` in the running kata: its clock starts (once).
#[tauri::command]
#[specta::specta]
async fn kata_open(state: State<'_, AppState>, problem: String) -> Res<KataAttemptRow> {
    state.app()?.kata_open(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn end_kata(state: State<'_, AppState>, lang: UiLang) -> Res<Option<KataView>> {
    state.app()?.end_kata(lang).await
}

/// Personal bests, the rusty list, the kata streak and the latest sessions.
#[tauri::command]
#[specta::specta]
async fn kata_overview(
    state: State<'_, AppState>,
    today: String,
    lang: UiLang,
) -> Res<KataOverview> {
    state.app()?.kata_overview(&today, lang).await
}

#[tauri::command]
#[specta::specta]
async fn accepted_solution(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
) -> Res<Option<AcceptedSolution>> {
    state.app()?.accepted_solution(&problem, language).await
}

#[tauri::command]
#[specta::specta]
async fn solved_languages(state: State<'_, AppState>, problem: String) -> Res<Vec<Language>> {
    state.app()?.solved_languages(&problem).await
}

#[tauri::command]
#[specta::specta]
async fn solved_by_language(state: State<'_, AppState>) -> Res<Vec<LanguageCount>> {
    state.app()?.solved_by_language().await
}

/// A file path from a native dialog, opened on a blocking thread (`None`: cancelled).
async fn pick_path(app: tauri::AppHandle, save: bool) -> Res<Option<PathBuf>> {
    let name = save.then(|| format!("katabox-progress-{}.kbx.json", chrono_free_today()));
    pick_file(app, "KataBox progress", &["json"], name).await
}

/// A native Open dialog (`save_as: None`) or Save dialog (`Some(default name)`) with one
/// filter, on a blocking thread (`None`: cancelled). The webview has no dialog
/// permission: dialogs are opened here only.
async fn pick_file(
    app: tauri::AppHandle,
    filter: &'static str,
    extensions: &'static [&'static str],
    save_as: Option<String>,
) -> Res<Option<PathBuf>> {
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let dialog = app.dialog().file().add_filter(filter, extensions);
        match save_as {
            Some(name) => dialog.set_file_name(name).blocking_save_file(),
            None => dialog.blocking_pick_file(),
        }
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    picked
        .map(|p| {
            p.into_path()
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
        })
        .transpose()
}

// --- Problem packs (expansion M11, ADR 0038) ----------------------------------------

/// Settings → Packs → Import: a `.kbpack` from a native Open dialog, opened and checked
/// (nothing is installed yet). `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn import_pack_preview(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<kb_app::packs::PackPreview>> {
    let Some(file) = pick_file(app, "KataBox pack", &["kbpack"], None).await? else {
        return Ok(None);
    };
    Ok(Some(state.app()?.import_pack_preview(&file).await?))
}

#[tauri::command]
#[specta::specta]
async fn import_pack_apply(
    state: State<'_, AppState>,
    token: u64,
) -> Res<kb_store::packs::PackRow> {
    state.app()?.import_pack_apply(token).await
}

#[tauri::command]
#[specta::specta]
async fn import_pack_cancel(state: State<'_, AppState>, token: u64) -> Res<()> {
    state.app()?.import_pack_cancel(token);
    Ok(())
}

#[tauri::command]
#[specta::specta]
async fn packs(state: State<'_, AppState>) -> Res<Vec<kb_store::packs::PackRow>> {
    state.app()?.packs().await
}

#[tauri::command]
#[specta::specta]
async fn uninstall_pack(state: State<'_, AppState>, id: String) -> Res<()> {
    state.app()?.uninstall_pack(&id).await
}

/// Packs take effect on the next start: restart the app now.
#[tauri::command]
#[specta::specta]
fn restart_app(app: tauri::AppHandle) {
    app.restart();
}

// --- Classroom mode (expansion M12, ADR 0039) ----------------------------------------

#[tauri::command]
#[specta::specta]
async fn assignments(
    state: State<'_, AppState>,
    lang: UiLang,
) -> Res<Vec<kb_app::classroom::AssignmentView>> {
    state.app()?.assignments(lang).await
}

#[tauri::command]
#[specta::specta]
async fn assignment(
    state: State<'_, AppState>,
    id: String,
    lang: UiLang,
) -> Res<kb_app::classroom::AssignmentView> {
    state.app()?.assignment(&id, lang).await
}

#[tauri::command]
#[specta::specta]
async fn start_assignment(
    state: State<'_, AppState>,
    id: String,
    lang: UiLang,
) -> Res<kb_app::classroom::AssignmentView> {
    state.app()?.start_assignment(&id, lang).await
}

#[tauri::command]
#[specta::specta]
async fn finish_assignment(
    state: State<'_, AppState>,
    id: String,
    lang: UiLang,
) -> Res<kb_app::classroom::AssignmentView> {
    state.app()?.finish_assignment(&id, lang).await
}

/// The results file exactly as it would be saved (shown before saving).
#[tauri::command]
#[specta::specta]
async fn assignment_results(
    state: State<'_, AppState>,
    id: String,
    student: String,
    include_code: bool,
) -> Res<kb_app::classroom::ResultsFile> {
    state
        .app()?
        .assignment_results(&id, &student, include_code)
        .await
}

/// A Save dialog, then the results file. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn save_assignment_results(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    student: String,
    include_code: bool,
) -> Res<Option<kb_app::classroom::ResultsFile>> {
    let kb = state.app()?;
    // Check first, so a bad name fails before the dialog opens.
    kb.assignment_results(&id, &student, include_code).await?;
    let name = format!("katabox-results-{id}-{}.json", chrono_free_today());
    let Some(path) = pick_file(app, "KataBox results", &["json"], Some(name)).await? else {
        return Ok(None);
    };
    kb.save_assignment_results(&id, &student, include_code, &path)
        .await
        .map(Some)
}

/// Teacher: results files from a native Open dialog (several at once). `None` when
/// cancelled.
#[tauri::command]
#[specta::specta]
async fn import_class_results(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<kb_app::classroom::ClassImport>> {
    use tauri_plugin_dialog::DialogExt;
    let kb = state.app()?;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("KataBox results", &["json"])
            .blocking_pick_files()
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(files) = picked else {
        return Ok(None);
    };
    let paths = files
        .into_iter()
        .map(|p| {
            p.into_path()
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
        })
        .collect::<Res<Vec<PathBuf>>>()?;
    kb.import_class_results(&paths).await.map(Some)
}

#[tauri::command]
#[specta::specta]
async fn class_results(state: State<'_, AppState>) -> Res<Vec<kb_app::classroom::ClassAssignment>> {
    state.app()?.class_results().await
}

/// A Save dialog, then one assignment's CSV. `false` when cancelled.
#[tauri::command]
#[specta::specta]
async fn save_class_csv(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    assignment: String,
) -> Res<bool> {
    let kb = state.app()?;
    let name = format!("katabox-class-{assignment}.csv");
    let Some(path) = pick_file(app, "CSV", &["csv"], Some(name)).await? else {
        return Ok(false);
    };
    kb.save_class_csv(&assignment, &path).await?;
    Ok(true)
}

// --- In-app problem editor (expansion M13, ADR 0040) ----------------------------------

#[tauri::command]
#[specta::specta]
async fn authoring_drafts(state: State<'_, AppState>) -> Res<Vec<kb_app::authoring::DraftSummary>> {
    state.app()?.authoring_drafts().await
}

#[tauri::command]
#[specta::specta]
async fn authoring_load(
    state: State<'_, AppState>,
    id: String,
) -> Res<kb_app::authoring::ProblemDraft> {
    state.app()?.authoring_load(&id).await
}

#[tauri::command]
#[specta::specta]
async fn authoring_new(
    state: State<'_, AppState>,
    id: String,
) -> Res<kb_app::authoring::ProblemDraft> {
    state.app()?.authoring_new(&id).await
}

#[tauri::command]
#[specta::specta]
async fn authoring_save(
    state: State<'_, AppState>,
    draft: kb_app::authoring::ProblemDraft,
) -> Res<Vec<kb_app::authoring::DraftIssue>> {
    state.app()?.authoring_save(&draft).await
}

#[tauri::command]
#[specta::specta]
async fn authoring_issues(
    state: State<'_, AppState>,
    id: String,
) -> Res<Vec<kb_app::authoring::DraftIssue>> {
    state.app()?.authoring_issues(&id).await
}

#[tauri::command]
#[specta::specta]
async fn authoring_delete(state: State<'_, AppState>, id: String) -> Res<()> {
    state.app()?.authoring_delete(&id).await
}

#[tauri::command]
#[specta::specta]
async fn authoring_check(state: State<'_, AppState>, id: String) -> Res<Report> {
    state.app()?.authoring_check(&id).await
}

#[tauri::command]
#[specta::specta]
async fn authoring_starter(
    state: State<'_, AppState>,
    draft: kb_app::authoring::ProblemDraft,
) -> Res<String> {
    state.app()?.authoring_starter(&draft)
}

#[tauri::command]
#[specta::specta]
async fn authoring_patterns(state: State<'_, AppState>) -> Res<Vec<String>> {
    Ok(state.app()?.authoring_patterns())
}

/// A Save dialog, then the drafts as one pack (opened again with the import checks).
/// `None` when cancelled; otherwise the pack's SHA-256.
#[tauri::command]
#[specta::specta]
async fn authoring_export(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    ids: Vec<String>,
    head: kb_app::authoring::PackHead,
) -> Res<Option<String>> {
    let kb = state.app()?;
    if !kb_app::authoring::valid_pack_id(&head.id) {
        return Err(AppError::new(
            AppErrorCode::InvalidInput,
            "pack id: 3-20 lowercase letters and digits, starting with a letter",
        ));
    }
    let name = format!("{}.kbpack", head.id);
    let Some(path) = pick_file(app, "KataBox pack", &["kbpack"], Some(name)).await? else {
        return Ok(None);
    };
    kb.authoring_export(&ids, &head, &path).await.map(Some)
}

// --- Focus sessions and backups (expansion M10, ADR 0037) ----------------------------

#[tauri::command]
#[specta::specta]
async fn focus_current(state: State<'_, AppState>) -> Res<Option<kb_app::focus::FocusCurrent>> {
    state.app()?.focus_current().await
}

#[tauri::command]
#[specta::specta]
async fn focus_start(
    state: State<'_, AppState>,
    work_min: u32,
    break_min: u32,
) -> Res<kb_app::focus::FocusCurrent> {
    state.app()?.focus_start(work_min, break_min).await
}

#[tauri::command]
#[specta::specta]
async fn focus_stop(state: State<'_, AppState>) -> Res<Option<kb_store::focus::FocusSessionRow>> {
    state.app()?.focus_stop().await
}

#[tauri::command]
#[specta::specta]
async fn focus_sessions(state: State<'_, AppState>) -> Res<Vec<kb_store::focus::FocusSessionRow>> {
    state.app()?.focus_sessions().await
}

#[tauri::command]
#[specta::specta]
async fn backup_status(state: State<'_, AppState>) -> Res<kb_app::backup::BackupStatus> {
    state.app()?.backup_status().await
}

#[tauri::command]
#[specta::specta]
async fn set_backup_options(
    state: State<'_, AppState>,
    every_days: u32,
    keep: u32,
    on_exit: bool,
) -> Res<kb_app::backup::BackupStatus> {
    state
        .app()?
        .set_backup_options(every_days, keep, on_exit)
        .await
}

#[tauri::command]
#[specta::specta]
async fn backup_now(state: State<'_, AppState>) -> Res<kb_app::backup::BackupStatus> {
    state.app()?.backup_now().await
}

/// Settings → Data: choose the backup folder in a native dialog (opened here; the webview
/// has no dialog permission). `None` (cancelled) leaves it unchanged.
#[tauri::command]
#[specta::specta]
async fn choose_backup_folder(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<kb_app::backup::BackupStatus>> {
    use tauri_plugin_dialog::DialogExt;
    let picked =
        tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
            .await
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(folder) = picked else {
        return Ok(None);
    };
    let folder = folder
        .into_path()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    Ok(Some(state.app()?.set_backup_folder(Some(&folder)).await?))
}

/// Turn backups off (the files already written stay).
#[tauri::command]
#[specta::specta]
async fn clear_backup_folder(state: State<'_, AppState>) -> Res<kb_app::backup::BackupStatus> {
    state.app()?.set_backup_folder(None).await
}

/// Today's UTC date for the default file name (the name is only a suggestion).
fn chrono_free_today() -> String {
    let days = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() / 86_400);
    kb_core::Day::from_days(i64::try_from(days).unwrap_or(0)).to_string()
}

/// Settings → Data → Export: a Save dialog, then every record to one `.kbx.json`
/// file. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn export_progress(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<TransferCounts>> {
    let kb = state.app()?;
    let Some(path) = pick_path(app, true).await? else {
        return Ok(None);
    };
    kb.export_to(&path).await.map(Some)
}

/// Settings → Data → Import: an Open dialog, then the file is read and checked and kept
/// pending. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn import_preview(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<ImportPreview>> {
    let kb = state.app()?;
    let Some(path) = pick_path(app, false).await? else {
        return Ok(None);
    };
    kb.import_preview_from(&path).await.map(Some)
}

/// Merge the pending import (newer records win).
#[tauri::command]
#[specta::specta]
async fn import_apply(state: State<'_, AppState>, id: u32) -> Res<ImportResult> {
    state.app()?.import_apply(id).await
}

#[tauri::command]
#[specta::specta]
async fn import_cancel(state: State<'_, AppState>, id: u32) -> Res<()> {
    state.app()?.import_cancel(id);
    Ok(())
}

// --- Debugger (ADR 0022): replay runs in the sandbox, one session at a time ----------

/// Languages the debugger supports.
#[tauri::command]
#[specta::specta]
fn debug_languages() -> Vec<Language> {
    kb_app::debug::languages()
}

/// Record one test and stop at its first breakpoint (or show the result).
#[tauri::command]
#[specta::specta]
async fn debug_start(state: State<'_, AppState>, start: DebugStart) -> Res<DebugView> {
    state.app()?.debug_start(start).await
}

/// Debug-run the problem's reference solution on one test (ADR 0043): the same sandboxed
/// debug harness and session as `debug_start`; pauses at the reference's first body line.
#[tauri::command]
#[specta::specta]
async fn debug_reference(state: State<'_, AppState>, reference: DebugReference) -> Res<DebugView> {
    state.app()?.debug_reference(reference).await
}

/// Open the UI's channel for `katabox://` links (ADR 0044); a link that arrived before is
/// sent at once. Called once per page load; a reload replaces the channel.
#[tauri::command]
#[specta::specta]
fn links_subscribe(
    links: State<'_, links::Links>,
    on_link: Channel<kb_app::links::LinkTarget>,
) -> Res<()> {
    links.subscribe(on_link);
    Ok(())
}

/// The reference source, read-only, for the side-by-side trace (B1; ADR 0043): locked like
/// `debug_reference`.
#[tauri::command]
#[specta::specta]
async fn debug_reference_source(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
) -> Res<String> {
    state.app()?.debug_reference_source(problem, language).await
}

#[tauri::command]
#[specta::specta]
async fn debug_action(
    state: State<'_, AppState>,
    session: u32,
    action: DebugAction,
) -> Res<DebugView> {
    state.app()?.debug_action(session, action).await
}

#[tauri::command]
#[specta::specta]
async fn debug_set_breakpoints(
    state: State<'_, AppState>,
    session: u32,
    lines: Vec<u32>,
) -> Res<()> {
    state.app()?.debug_set_breakpoints(session, lines)
}

/// Show the current step again with another frame, expansions or watches.
#[tauri::command]
#[specta::specta]
async fn debug_inspect(
    state: State<'_, AppState>,
    session: u32,
    inspect: DebugInspect,
) -> Res<DebugView> {
    state.app()?.debug_inspect(session, inspect).await
}

/// Evaluate a console expression in a frame at the current step (never changes the run).
#[tauri::command]
#[specta::specta]
async fn debug_evaluate(
    state: State<'_, AppState>,
    session: u32,
    frame: u32,
    expr: String,
) -> Res<EvalResult> {
    state.app()?.debug_evaluate(session, frame, expr).await
}

#[tauri::command]
#[specta::specta]
async fn debug_end(state: State<'_, AppState>, session: u32) -> Res<()> {
    state.app()?.debug_end(session);
    Ok(())
}

/// This machine's calibration (ADR 0017), if it was measured.
#[tauri::command]
#[specta::specta]
async fn calibration(state: State<'_, AppState>) -> Res<Option<kb_app::CalibrationInfo>> {
    Ok(state.app()?.calibration())
}

/// Measure this machine again; the judge's limits follow the new factor.
#[tauri::command]
#[specta::specta]
async fn recalibrate(state: State<'_, AppState>) -> Res<kb_app::CalibrationInfo> {
    state.app()?.recalibrate().await
}

/// Start a language server for `language` on `problem`, replacing the language's previous
/// session (ADR 0014). Server messages and status changes stream over `on_event`.
#[tauri::command]
#[specta::specta]
async fn lsp_connect(
    state: State<'_, AppState>,
    problem: String,
    language: Language,
    text: String,
    on_event: Channel<kb_bridge::LspEvent>,
) -> Res<kb_bridge::LspConnection> {
    let send = move |e| {
        let _ = on_event.send(e);
    };
    state
        .app()?
        .lsp_connect(&problem, language, &text, send)
        .await
}

/// Relay a JSON-RPC message from the editor's client of `session` to its language server.
#[tauri::command]
#[specta::specta]
async fn lsp_send(
    state: State<'_, AppState>,
    language: Language,
    session: u32,
    message: String,
) -> Res<()> {
    state.app()?.lsp_send(language, session, message).await
}

/// Stop `session`'s language server (the editor closed).
#[tauri::command]
#[specta::specta]
async fn lsp_disconnect(state: State<'_, AppState>, language: Language, session: u32) -> Res<()> {
    state.app()?.lsp_disconnect(language, session).await;
    Ok(())
}

/// Install state of every language, with sizes and free disk space (ADR 0015).
#[tauri::command]
#[specta::specta]
async fn languages(state: State<'_, AppState>) -> Res<LanguagesInfo> {
    Ok(state.app()?.languages())
}

/// Download and install languages; progress goes to `on_event`. Installing again after a
/// failure or a cancel resumes the downloads.
#[tauri::command]
#[specta::specta]
async fn install_languages(
    state: State<'_, AppState>,
    languages: Vec<Language>,
    on_event: Channel<kb_toolchain::InstallEvent>,
) -> Res<()> {
    let send = move |e| {
        let _ = on_event.send(e);
    };
    state.app()?.install_languages(&languages, send).await
}

#[tauri::command]
#[specta::specta]
async fn cancel_install(state: State<'_, AppState>) -> Res<()> {
    state.app()?.cancel_install();
    Ok(())
}

#[tauri::command]
#[specta::specta]
async fn uninstall_language(state: State<'_, AppState>, language: Language) -> Res<()> {
    state.app()?.uninstall_language(language).await
}

// --- AI tutor (ADRs 0045-0048) ---------------------------------------------------------
// Off until the user picks a provider. Only `ai_run`, `ai_followup` and `test_ai_connection`
// make a network request, and only when the user starts one. The key goes UI → keychain once
// (`set_ai_key`); no command ever returns it.

#[tauri::command]
#[specta::specta]
async fn ai_config(state: State<'_, AppState>) -> Res<AiConfig> {
    state.app()?.ai_config().await
}

#[tauri::command]
#[specta::specta]
async fn set_ai_config(state: State<'_, AppState>, input: AiConfigInput) -> Res<AiConfig> {
    state.app()?.set_ai_config(input).await
}

/// Development builds with the dev data folder only: the fake provider's scenario.
#[tauri::command]
#[specta::specta]
async fn set_ai_fake(state: State<'_, AppState>, scenario: Option<String>) -> Res<AiConfig> {
    state.app()?.set_ai_fake(scenario).await
}

#[tauri::command]
#[specta::specta]
async fn set_ai_key(state: State<'_, AppState>, key: String) -> Res<AiConfig> {
    state.app()?.set_ai_key(key).await
}

#[tauri::command]
#[specta::specta]
async fn remove_ai_key(state: State<'_, AppState>) -> Res<AiConfig> {
    state.app()?.remove_ai_key().await
}

/// Whether KataBox Arch has an Anthropic key saved here (never the key).
#[tauri::command]
#[specta::specta]
async fn ai_arch_key_status(state: State<'_, AppState>) -> Res<bool> {
    state.app()?.ai_arch_key_status()
}

#[tauri::command]
#[specta::specta]
async fn use_arch_key(state: State<'_, AppState>) -> Res<AiConfig> {
    state.app()?.use_arch_key().await
}

#[tauri::command]
#[specta::specta]
async fn reset_ai_previews(state: State<'_, AppState>) -> Res<AiConfig> {
    state.app()?.reset_ai_previews().await
}

#[tauri::command]
#[specta::specta]
async fn test_ai_connection(state: State<'_, AppState>) -> Res<AiConnection> {
    state.app()?.test_ai_connection().await
}

/// Exactly what a request would send. Makes no request.
#[tauri::command]
#[specta::specta]
async fn ai_preview(state: State<'_, AppState>, request: AiRequest) -> Res<AiPreview> {
    state.app()?.ai_preview(request).await
}

#[tauri::command]
#[specta::specta]
async fn ai_run(
    state: State<'_, AppState>,
    request: AiRequest,
    request_id: u32,
    force: bool,
) -> Res<AiOutcome> {
    state.app()?.ai_run(request, request_id, force).await
}

#[tauri::command]
#[specta::specta]
async fn ai_cancel(state: State<'_, AppState>, request_id: u32) -> Res<()> {
    state.app()?.ai_cancel(request_id);
    Ok(())
}

#[tauri::command]
#[specta::specta]
async fn ai_latest(
    state: State<'_, AppState>,
    feature: AiFeature,
    problem_id: String,
    code: String,
) -> Res<Option<AiOutcome>> {
    state.app()?.ai_latest(feature, problem_id, code).await
}

#[tauri::command]
#[specta::specta]
async fn ai_show_anyway(state: State<'_, AppState>, response_id: i64) -> Res<AiOutcome> {
    state.app()?.ai_show_anyway(response_id).await
}

#[tauri::command]
#[specta::specta]
async fn ai_thread(
    state: State<'_, AppState>,
    response_id: i64,
    question: u32,
) -> Res<Vec<AiTurn>> {
    state.app()?.ai_thread(response_id, question).await
}

#[tauri::command]
#[specta::specta]
async fn ai_followup(
    state: State<'_, AppState>,
    request: AiFollowupRequest,
    request_id: u32,
) -> Res<AiTurn> {
    state.app()?.ai_followup(request, request_id).await
}

#[tauri::command]
#[specta::specta]
async fn ai_usage(state: State<'_, AppState>) -> Res<Vec<AiUsage>> {
    state.app()?.ai_usage().await
}

#[tauri::command]
#[specta::specta]
async fn clear_ai_history(state: State<'_, AppState>) -> Res<()> {
    state.app()?.clear_ai_history().await
}

#[tauri::command]
#[specta::specta]
async fn ai_assisted(state: State<'_, AppState>) -> Res<Vec<AiAssisted>> {
    state.app()?.ai_assisted().await
}

#[tauri::command]
#[specta::specta]
async fn ai_nudges_left(state: State<'_, AppState>, problem_id: String) -> Res<AiNudges> {
    state.app()?.ai_nudges_left(problem_id).await
}

// --- The AI interviewer (ADR 0048) --------------------------------------------------------
// Only `ai_interview_turn` and `ai_interview_debrief` make a network request, when the user
// starts one ("Begin", "Send", "Continue", "Get the debrief").

#[tauri::command]
#[specta::specta]
async fn ai_interview_attach(state: State<'_, AppState>, lang: String) -> Res<AiInterviewView> {
    state.app()?.ai_interview_attach(lang).await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_current(state: State<'_, AppState>) -> Res<Option<AiInterviewView>> {
    state.app()?.ai_interview_current().await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_for_session(
    state: State<'_, AppState>,
    session_id: i64,
) -> Res<Option<AiInterviewView>> {
    state.app()?.ai_interview_for_session(session_id).await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_sessions(state: State<'_, AppState>) -> Res<Vec<i64>> {
    state.app()?.ai_interview_sessions().await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_move_on(state: State<'_, AppState>) -> Res<AiInterviewView> {
    state.app()?.ai_interview_move_on().await
}

/// Exactly what the next interviewer turn would send. Makes no request.
#[tauri::command]
#[specta::specta]
async fn ai_interview_preview(
    state: State<'_, AppState>,
    request: AiInterviewTurnRequest,
) -> Res<AiPreview> {
    state.app()?.ai_interview_preview(request).await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_turn(
    state: State<'_, AppState>,
    request: AiInterviewTurnRequest,
    request_id: u32,
) -> Res<AiInterviewOutcome> {
    state.app()?.ai_interview_turn(request, request_id).await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_debrief(
    state: State<'_, AppState>,
    session_id: i64,
    content_lang: UiLang,
    request_id: u32,
) -> Res<AiInterviewView> {
    state
        .app()?
        .ai_interview_debrief(session_id, content_lang, request_id)
        .await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_show_debrief(
    state: State<'_, AppState>,
    session_id: i64,
) -> Res<AiInterviewView> {
    state.app()?.ai_interview_show_debrief(session_id).await
}

/// Every command, for the invoke handler and the TypeScript bindings.
fn specta_builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new().commands(tauri_specta::collect_commands![
        app_info,
        shrink,
        cancel_shrink,
        diagnostics,
        third_party_notices,
        reset_window,
        app_ready,
        activity,
        solved_breakdown,
        review_summary,
        continue_item,
        list_problems,
        get_problem,
        learn_catalog,
        learn_paths,
        learn_by_pattern,
        learn_states,
        placement_problems,
        finish_onboarding,
        topic_to_review,
        learn_topic,
        search_learn,
        editorial,
        last_language,
        get_stub,
        load_draft,
        save_draft,
        run,
        submit,
        profile_solution,
        list_submissions,
        get_submission,
        list_snapshots,
        restore_snapshot,
        get_note,
        set_note,
        unlock_hint,
        unlocked_hints,
        get_setting,
        set_setting,
        calibration,
        recalibrate,
        patterns,
        next_problem,
        daily_problem,
        streak,
        reviews_due,
        review_state,
        review_snooze,
        review_remove,
        review_add,
        lists,
        create_list,
        rename_list,
        delete_list,
        add_to_list,
        remove_from_list,
        reorder_list,
        lists_with,
        mark_opened,
        start_interview,
        interview_active,
        end_interview,
        interviews,
        check_custom,
        stress_test,
        cancel_stress,
        stress_brute,
        save_stress_brute,
        import_pack_preview,
        import_pack_apply,
        import_pack_cancel,
        packs,
        uninstall_pack,
        restart_app,
        assignments,
        assignment,
        start_assignment,
        finish_assignment,
        assignment_results,
        save_assignment_results,
        import_class_results,
        class_results,
        save_class_csv,
        authoring_drafts,
        authoring_load,
        authoring_new,
        authoring_save,
        authoring_issues,
        authoring_delete,
        authoring_check,
        authoring_patterns,
        authoring_starter,
        authoring_export,
        focus_current,
        focus_start,
        focus_stop,
        focus_sessions,
        backup_status,
        set_backup_options,
        backup_now,
        choose_backup_folder,
        clear_backup_folder,
        reading_sets,
        reading_set,
        reading_answers,
        reading_links,
        answer_reading,
        snippets,
        save_snippet,
        delete_snippet,
        search_all,
        journal_overview,
        submission_mistake,
        set_submission_mistake,
        tag_shrunk,
        reflection,
        set_reflection,
        ratings,
        plan_view,
        create_plan,
        set_plan_item,
        reschedule_plan_item,
        archive_plan,
        export_plan_ics,
        kata_options,
        start_kata,
        kata_state,
        kata_open,
        end_kata,
        kata_overview,
        accepted_solution,
        solved_languages,
        solved_by_language,
        export_progress,
        import_preview,
        import_apply,
        import_cancel,
        debug_languages,
        debug_start,
        debug_reference,
        debug_reference_source,
        links_subscribe,
        debug_action,
        debug_set_breakpoints,
        debug_inspect,
        debug_evaluate,
        debug_end,
        lsp_connect,
        lsp_send,
        lsp_disconnect,
        languages,
        install_languages,
        cancel_install,
        uninstall_language,
        ai_config,
        set_ai_config,
        set_ai_fake,
        set_ai_key,
        remove_ai_key,
        ai_arch_key_status,
        use_arch_key,
        reset_ai_previews,
        test_ai_connection,
        ai_preview,
        ai_run,
        ai_cancel,
        ai_latest,
        ai_show_anyway,
        ai_thread,
        ai_followup,
        ai_usage,
        clear_ai_history,
        ai_assisted,
        ai_nudges_left,
        ai_interview_attach,
        ai_interview_current,
        ai_interview_for_session,
        ai_interview_sessions,
        ai_interview_move_on,
        ai_interview_preview,
        ai_interview_turn,
        ai_interview_debrief,
        ai_interview_show_debrief,
    ])
}

const BINDINGS: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../src/bindings.ts");

/// Write `apps/desktop/src/bindings.ts` (`cargo run -p katabox-desktop --bin
/// export-bindings`; debug builds of the app also do it at startup). The file is checked
/// in and CI's `pnpm build` typechecks it.
pub fn export_bindings() {
    export_bindings_from(&specta_builder());
}

fn export_bindings_from(builder: &tauri_specta::Builder<tauri::Wry>) {
    let ts = specta_typescript::Typescript::default()
        .header(
            "// Generated by tauri-specta from apps/desktop/src-tauri/src/lib.rs. Do not edit.\n\
             // Regenerate: cargo run -p katabox-desktop --features bindings --bin export-bindings\n\
             // @ts-nocheck",
        )
        // Times (ms, us) and ids are 64-bit in Rust but far below 2^53 (ADR 0011).
        .bigint(specta_typescript::BigIntExportBehavior::Number);
    builder
        .export(ts, BINDINGS)
        .expect("failed to export TypeScript bindings");
}

/// Open the stores and pick the sandbox root, from Tauri's standard folders.
/// Debug builds keep their data in `<identifier>-dev` folders, so development and
/// testing never touch the user's real user.db (ADR 0012).
fn data_folder(dir: PathBuf) -> PathBuf {
    if cfg!(debug_assertions) {
        let mut name = dir.file_name().unwrap_or_default().to_os_string();
        name.push("-dev");
        dir.with_file_name(name)
    } else {
        dir
    }
}

/// `katabox-desktop.exe --uninstall-cleanup`, run by the NSIS and MSI uninstallers (ADR 0021):
/// revoke the sandbox's folder grants and delete the AppContainer profile through
/// kb-runner's cleanup. Never deletes files; exits 0 when there is nothing to clean.
pub fn uninstall_cleanup() -> std::process::ExitCode {
    // KataBox Preview shares the AppContainer profile with the real app, so it must not
    // delete it. Its installer never asks for this either.
    if cfg!(feature = "preview") {
        return std::process::ExitCode::SUCCESS;
    }
    // Tauri's app_data_dir and app_local_data_dir: `<data dir>/<identifier>`.
    let id = env!("KATABOX_IDENTIFIER");
    let (Some(roaming), Some(local)) = (dirs::data_dir(), dirs::data_local_dir()) else {
        return std::process::ExitCode::SUCCESS;
    };
    let user_db = data_folder(roaming.join(id)).join("user.db");
    let local = data_folder(local.join(id));
    match tauri::async_runtime::block_on(kb_app::uninstall::cleanup_sandbox(&local, &user_db)) {
        Ok(_) => std::process::ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("KataBox cleanup: {e}");
            std::process::ExitCode::FAILURE
        }
    }
}

fn open_app(handle: &tauri::AppHandle) -> Res<App> {
    let internal =
        |what: &str, e: tauri::Error| AppError::new(AppErrorCode::Internal, format!("{what}: {e}"));
    let path = handle.path();
    let dev_data = cfg!(debug_assertions);
    let paths = AppPaths {
        content_db: path
            .resolve("content.db", BaseDirectory::Resource)
            .map_err(|e| internal("content.db resource", e))?,
        user_db: data_folder(
            path.app_data_dir()
                .map_err(|e| internal("app data folder", e))?,
        )
        .join("user.db"),
        local_data_dir: data_folder(
            path.app_local_data_dir()
                .map_err(|e| internal("app local data folder", e))?,
        ),
        dev_data,
        // Development builds use the fetch script's root when nothing else is set.
        // (`<repo>/apps/desktop/src-tauri` → `<repo>/target/katabox`.)
        dev_root: cfg!(debug_assertions)
            .then(|| Path::new(env!("CARGO_MANIFEST_DIR")).ancestors().nth(3))
            .flatten()
            .map(|repo| repo.join("target").join("katabox")),
    };
    let mut app = tauri::async_runtime::block_on(App::open(&paths))?;
    // The AI tutor's keys live in the OS keychain (ADR 0046); nothing reads them until the
    // user starts a request.
    app.use_system_keychain();
    Ok(app)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run_app() {
    #[cfg(target_os = "linux")]
    if let Ok(exe) = std::env::current_exe() {
        kb_runner::set_helper_path(exe);
    }

    let builder = specta_builder();
    #[cfg(debug_assertions)]
    export_bindings_from(&builder);

    let app = tauri::Builder::default()
        // First: a second launch (e.g. a katabox:// link, ADR 0044) hands its command line to
        // the running app and exits.
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            links::deliver(app, argv);
            links::focus_main(app);
        }))
        // File pickers for Export/Import, used only from Rust commands (ADR 0020): no
        // dialog permission is granted to the webview.
        .plugin(tauri_plugin_dialog::init());
    // Auto-update is prepared but off (ADR 0021): only a build with `--features updater`
    // (and tauri.updater.conf.json's key and endpoint) registers the plugin.
    #[cfg(feature = "updater")]
    let app = app.plugin(tauri_plugin_updater::Builder::new().build());
    app.invoke_handler(builder.invoke_handler())
        .setup(|app| {
            let state = open_app(app.handle());
            if let Err(e) = &state {
                eprintln!("KataBox could not start: {e}");
            }
            // A backup when one is due (expansion M10), in the background.
            app.manage(AppState(state));
            // A katabox:// link on the first launch's command line (ADR 0044), kept until the
            // UI subscribes.
            app.manage(links::Links::default());
            links::deliver(app.handle(), std::env::args());
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Some(s) = handle.try_state::<AppState>()
                    && let Ok(a) = s.app()
                {
                    a.backup_if_due(false).await;
                }
            });
            // The main window starts hidden: place it where it was; it is shown when the UI
            // calls `app_ready` (or by the splash failsafe), ADR 0041.
            app.manage(window_state::Saved::default());
            if let Some(window) = app.get_webview_window("main") {
                window_state::place(&window);
                window_state::watch(&window);
            }
            splash::start(app.handle());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building KataBox")
        .run(|handle, event| {
            // Stop language servers cleanly on exit (their Job Objects would kill them anyway).
            if let tauri::RunEvent::Exit = event
                && let Some(state) = handle.try_state::<AppState>()
                && let Ok(app) = state.app()
            {
                tauri::async_runtime::block_on(app.lsp_shutdown());
                // The exit backup, when that option is on (expansion M10); at most 5 s so
                // closing never hangs.
                tauri::async_runtime::block_on(app.backup_on_exit());
            }
        });
}

#[cfg(test)]
#[path = "../build_identifier.rs"]
mod build_identifier;

#[cfg(test)]
mod tests {
    use super::build_identifier::identifier;

    const CONF: &str = include_str!("../tauri.conf.json");
    const PREVIEW: &str = include_str!("../tauri.preview.conf.json");
    const UPDATER: &str = include_str!("../tauri.updater.conf.json");

    #[test]
    fn the_overlay_decides_the_identifier() {
        assert_eq!(identifier(CONF, None).unwrap(), "dev.katabox.app");
        assert_eq!(
            identifier(CONF, Some(PREVIEW)).unwrap(),
            "dev.katabox.preview"
        );
        // An overlay without an identifier keeps the real one.
        assert_eq!(identifier(CONF, Some(UPDATER)).unwrap(), "dev.katabox.app");
        assert!(identifier(CONF, Some("not json")).is_err());
        assert!(identifier(CONF, Some(r#"{"identifier": ""}"#)).is_err());
        assert!(identifier("{}", None).is_err());
    }

    #[test]
    fn this_build_knows_its_own_identifier() {
        let overlay = option_env!("TAURI_CONFIG");
        assert_eq!(
            env!("KATABOX_IDENTIFIER"),
            identifier(CONF, overlay).unwrap()
        );
    }
}
