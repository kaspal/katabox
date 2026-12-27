//! Progress export and import (ADR 0020): one `.kbx.json` file, format
//! `katabox-export/v3` (v1 and v2 files still import; expansion M0, AI tutor ADR 0045). Import is strict — size cap, exact format, no unknown fields,
//! every value checked — and merges by key, keeping the newer record. Nothing in a file
//! is ever executed: code is stored as text.

use std::path::Path;

use kb_core::Day;
use kb_store::ExportData;
use serde::{Deserialize, Serialize};

use crate::{App, AppError, AppErrorCode, CALIBRATION_SETTING, Result, SANDBOX_ROOT_SETTING};

/// The format every export writes. v2 added the expansion's record kinds and v3 the AI
/// tutor's, each an optional (`serde(default)`) section of [`ExportData`].
pub const EXPORT_FORMAT: &str = "katabox-export/v3";
/// The expansion's format: still imported, as long as it holds none of v3's sections.
pub const EXPORT_FORMAT_V2: &str = "katabox-export/v2";
/// The previous format: still imported, as long as it holds none of v2's sections.
pub const EXPORT_FORMAT_V1: &str = "katabox-export/v1";
/// Largest file Import reads.
pub const IMPORT_MAX_BYTES: u64 = 64 * 1024 * 1024;
const MAX_ROWS: usize = 200_000;
const MAX_CODE: usize = 1024 * 1024;
const MAX_NOTE: usize = 256 * 1024;
const MAX_REPORT: usize = 4 * 1024 * 1024;

/// Settings that stay on this machine.
fn machine_setting(key: &str) -> bool {
    key == kb_store::INSTALL_ID_SETTING || key == CALIBRATION_SETTING || key == SANDBOX_ROOT_SETTING
}

/// Learn progress travels with an export (ADR 0029); the Learn page layout and speed
/// stay on this machine.
const LEARN_SETTINGS: [&str; 4] = [
    "learn.viewed",
    "learn.last",
    kb_store::LESSONS_SETTING,
    kb_store::WATCHED_SETTING,
];

/// Appearance preferences that travel with an export (features-content M11).
const UI_SETTINGS: [&str; 2] = ["ui.contrast", "ui.motion"];

/// Settings an import may write.
fn importable_setting(key: &str) -> bool {
    ["editor.", "workspace.", "practice.", "focus."]
        .iter()
        .any(|p| key.starts_with(p) && key.len() <= 64)
        // The running focus session stays on this machine (expansion M10).
        && key != crate::focus::CURRENT
        || key == "ui_lang"
        // The content language when the UI is in a language content doesn't come in
        // (expansion M14).
        || key == "content_lang"
        || key == "theme"
        || LEARN_SETTINGS.contains(&key)
        || UI_SETTINGS.contains(&key)
}

/// Settings an export leaves out: machine-specific ones, and any an import would refuse
/// (so an export always imports).
fn unexported_setting(key: &str) -> bool {
    machine_setting(key) || !importable_setting(key)
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct ExportFile {
    format: String,
    /// UTC milliseconds.
    exported_at: i64,
    app_version: String,
    data: ExportData,
}

/// How many records of each kind a file holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TransferCounts {
    pub statuses: u32,
    pub submissions: u32,
    pub snapshots: u32,
    pub notes: u32,
    pub drafts: u32,
    pub hint_unlocks: u32,
    pub opens: u32,
    pub reviews: u32,
    pub daily_picks: u32,
    pub lists: u32,
    pub interviews: u32,
    pub settings: u32,
    pub kata_sessions: u32,
    pub kata_attempts: u32,
    pub study_plans: u32,
    pub plan_items: u32,
    pub mistakes: u32,
    pub reflections: u32,
    pub snippets: u32,
    pub reading_answers: u32,
    pub stress_brutes: u32,
    pub focus_sessions: u32,
    pub ai_responses: u32,
    pub ai_threads: u32,
    pub ai_nudges: u32,
    pub ai_assisted: u32,
}

fn counts(d: &ExportData) -> TransferCounts {
    let n = |v: usize| u32::try_from(v).unwrap_or(u32::MAX);
    TransferCounts {
        statuses: n(d.statuses.len()),
        submissions: n(d.submissions.len()),
        snapshots: n(d.snapshots.len()),
        notes: n(d.notes.len()),
        drafts: n(d.drafts.len()),
        hint_unlocks: n(d.hint_unlocks.len()),
        opens: n(d.opens.len()),
        reviews: n(d.reviews.len()),
        daily_picks: n(d.daily_picks.len()),
        lists: n(d.lists.len()),
        interviews: n(d.interviews.len()),
        settings: n(d.settings.len()),
        kata_sessions: n(d.kata_sessions.len()),
        kata_attempts: n(d.kata_attempts.len()),
        study_plans: n(d.study_plans.len()),
        plan_items: n(d.plan_items.len()),
        mistakes: n(d.mistakes.len()),
        reflections: n(d.reflections.len()),
        snippets: n(d.snippets.len()),
        reading_answers: n(d.reading_answers.len()),
        stress_brutes: n(d.stress_brutes.len()),
        focus_sessions: n(d.focus_sessions.len()),
        ai_responses: n(d.ai_responses.len()),
        ai_threads: n(d.ai_threads.len()),
        ai_nudges: n(d.ai_nudges.len()),
        ai_assisted: n(d.ai_assisted.len()),
    }
}

/// What Import found in a file, before merging.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ImportPreview {
    /// Pass back to `import_apply` / `import_cancel`.
    pub id: u32,
    pub counts: TransferCounts,
    /// Records that already exist here (the newer one will be kept).
    pub conflicts: u32,
    pub exported_at: i64,
    pub app_version: String,
}

/// What Import changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ImportResult {
    pub added: u32,
    pub updated: u32,
    pub unchanged: u32,
}

fn invalid(why: impl Into<String>) -> AppError {
    AppError::new(AppErrorCode::ImportInvalid, why.into())
}

fn check_id(path: &str, id: &str) -> Result<()> {
    let ok = !id.is_empty()
        && id.len() <= 64
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if ok {
        Ok(())
    } else {
        Err(invalid(format!("{path}: bad problem id {id:?}")))
    }
}

fn check_time(path: &str, t: i64) -> Result<()> {
    // 2000-01-01 .. 2200-01-01 in milliseconds.
    if (946_684_800_000..=7_258_118_400_000).contains(&t) {
        Ok(())
    } else {
        Err(invalid(format!("{path}: time out of range")))
    }
}

fn check_len(path: &str, s: &str, max: usize) -> Result<()> {
    if s.len() <= max {
        Ok(())
    } else {
        Err(invalid(format!("{path}: longer than {max} bytes")))
    }
}

fn check_day(path: &str, s: &str) -> Result<()> {
    s.parse::<Day>()
        .map(|_| ())
        .map_err(|e| invalid(format!("{path}: {e}")))
}

const MAX_AI_OUTPUT: usize = 256 * 1024;
const MAX_AI_TURN: usize = 64 * 1024;
const AI_FEATURES: [&str; 5] = ["nudge", "why", "explain", "explain_editorial", "review"];

fn is_hex64(s: &str) -> bool {
    s.len() == 64
        && s.bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// The AI sections (v3): closed lists, lengths, outputs that parse as the contract's shapes,
/// threads that belong to a review in the same file. Fake-provider rows come only from
/// development builds and import only there.
fn validate_ai(d: &ExportData) -> Result<()> {
    use kb_tutor::contract::{AiOutput, FollowupOut};
    let mut keys = std::collections::HashSet::new();
    let mut reviews = std::collections::HashSet::new();
    for (i, r) in d.ai_responses.iter().enumerate() {
        let p = format!("ai_responses[{i}]");
        check_id(&p, &r.problem_id)?;
        check_time(&p, r.created_at)?;
        let provider_ok = matches!(r.provider.as_str(), "anthropic" | "openai-compat")
            || (cfg!(debug_assertions) && r.provider == "fake");
        let language_ok = r.language.parse::<kb_core::Language>().is_ok_and(|l| {
            kb_judge::languages::SUPPORTED.contains(&l) || l == kb_core::Language::Sql
        });
        let verdict_ref_ok = r.verdict_ref.as_deref().is_none_or(|v| {
            v.strip_prefix("submission:")
                .is_some_and(|n| n.parse::<u64>().is_ok())
                || v.strip_prefix("run:").is_some_and(is_hex64)
        });
        let parsed = serde_json::from_str::<AiOutput>(&r.output).ok();
        if !is_hex64(&r.cache_key)
            || !keys.insert(r.cache_key.as_str())
            || !AI_FEATURES.contains(&r.feature.as_str())
            || !provider_ok
            || r.model.is_empty()
            || r.model.len() > 200
            || r.model.chars().any(char::is_control)
            || !(1..=1000).contains(&r.prompt_version)
            || !language_ok
            || !is_hex64(&r.code_hash)
            || !verdict_ref_ok
            || !crate::ai::AI_LANGS.contains(&r.lang.as_str())
            || r.output.len() > MAX_AI_OUTPUT
            || !parsed.is_some_and(|o| o.feature().id() == r.feature)
            || !(0..=1_000_000_000).contains(&r.input_tokens)
            || !(0..=1_000_000_000).contains(&r.output_tokens)
        {
            return Err(invalid(format!("{p}: bad tutor answer")));
        }
        if r.feature == "review" {
            reviews.insert(r.cache_key.as_str());
        }
    }
    let mut threads = std::collections::HashSet::new();
    for (i, t) in d.ai_threads.iter().enumerate() {
        let p = format!("ai_threads[{i}]");
        let shape_ok = reviews.contains(t.cache_key.as_str())
            && (0..=2).contains(&t.question)
            && threads.insert((t.cache_key.as_str(), t.question))
            && !t.turns.is_empty()
            && t.turns.len() <= kb_tutor::contract::caps::THREAD_TURNS;
        if !shape_ok {
            return Err(invalid(format!("{p}: bad thread")));
        }
        for (j, turn) in t.turns.iter().enumerate() {
            let p = format!("{p}.turns[{j}]");
            check_time(&p, turn.created_at)?;
            check_len(&p, &turn.text, MAX_AI_TURN)?;
            // Numbered from 1, the user first, then taking turns.
            let role = if j % 2 == 0 { "user" } else { "ai" };
            let text_ok = if role == "ai" {
                serde_json::from_str::<FollowupOut>(kb_tutor::contract::extract_json(&turn.text))
                    .is_ok()
            } else {
                !turn.text.trim().is_empty()
            };
            if turn.n != i64::try_from(j + 1).unwrap_or(0) || turn.role != role || !text_ok {
                return Err(invalid(format!("{p}: bad turn")));
            }
        }
    }
    let mut nudges = std::collections::HashSet::new();
    for (i, n) in d.ai_nudges.iter().enumerate() {
        let p = format!("ai_nudges[{i}]");
        check_id(&p, &n.problem_id)?;
        if !(0..=10).contains(&n.tier)
            || !(0..=crate::ai::NUDGES_PER_LEVEL).contains(&n.count)
            || !nudges.insert((n.problem_id.as_str(), n.tier))
        {
            return Err(invalid(format!("{p}: bad nudge count")));
        }
    }
    let mut assisted = std::collections::HashSet::new();
    for (i, a) in d.ai_assisted.iter().enumerate() {
        let p = format!("ai_assisted[{i}]");
        check_id(&p, &a.problem_id)?;
        check_time(&p, a.marked_at)?;
        if !AI_FEATURES.contains(&a.feature.as_str()) || !assisted.insert(a.problem_id.as_str()) {
            return Err(invalid(format!("{p}: bad assisted mark")));
        }
    }
    Ok(())
}

/// Every value of a parsed file, checked (types were already checked by serde).
fn validate(f: &ExportFile) -> Result<()> {
    if ![EXPORT_FORMAT, EXPORT_FORMAT_V2, EXPORT_FORMAT_V1].contains(&f.format.as_str()) {
        return Err(invalid(format!(
            "format must be {EXPORT_FORMAT:?}, {EXPORT_FORMAT_V2:?} or {EXPORT_FORMAT_V1:?}, got {:?}",
            f.format
        )));
    }
    if f.format == EXPORT_FORMAT_V1 && !f.data.v2_sections_empty() {
        return Err(invalid(format!("a {EXPORT_FORMAT_V1} file has v2 records")));
    }
    if f.format == EXPORT_FORMAT_V2 && !f.data.v3_sections_empty() {
        return Err(invalid(format!("a {EXPORT_FORMAT_V2} file has v3 records")));
    }
    check_len("app_version", &f.app_version, 64)?;
    let d = &f.data;
    let sizes = [
        d.statuses.len(),
        d.submissions.len(),
        d.snapshots.len(),
        d.notes.len(),
        d.drafts.len(),
        d.hint_unlocks.len(),
        d.opens.len(),
        d.reviews.len(),
        d.daily_picks.len(),
        d.lists.len(),
        d.interviews.len(),
        d.settings.len(),
        d.kata_sessions.len(),
        d.kata_attempts.len(),
        d.study_plans.len(),
        d.plan_items.len(),
        d.mistakes.len(),
        d.reflections.len(),
        d.snippets.len(),
        d.reading_answers.len(),
        d.stress_brutes.len(),
        d.focus_sessions.len(),
        d.ai_responses.len(),
        d.ai_threads.len(),
        d.ai_nudges.len(),
        d.ai_assisted.len(),
    ];
    if sizes.iter().any(|n| *n > MAX_ROWS) {
        return Err(invalid(format!("more than {MAX_ROWS} records of one kind")));
    }
    validate_ai(d)?;
    for (i, r) in d.statuses.iter().enumerate() {
        let p = format!("statuses[{i}]");
        check_id(&p, &r.problem_id)?;
        check_time(&p, r.updated_at)?;
        if let Some(t) = r.first_solved_at {
            check_time(&p, t)?;
        }
    }
    for (i, r) in d.submissions.iter().enumerate() {
        let p = format!("submissions[{i}]");
        check_id(&p, &r.problem_id)?;
        check_len(&p, &r.code, MAX_CODE)?;
        check_time(&p, r.created_at)?;
        if r.time_us < 0 || r.memory_kb < 0 {
            return Err(invalid(format!("{p}: negative time or memory")));
        }
        if !r.report.is_object() || r.report.to_string().len() > MAX_REPORT {
            return Err(invalid(format!(
                "{p}: report must be an object under {MAX_REPORT} bytes"
            )));
        }
    }
    for (i, r) in d.snapshots.iter().enumerate() {
        let p = format!("snapshots[{i}]");
        check_id(&p, &r.problem_id)?;
        check_len(&p, &r.code, MAX_CODE)?;
        check_time(&p, r.created_at)?;
    }
    for (i, r) in d.notes.iter().enumerate() {
        let p = format!("notes[{i}]");
        check_id(&p, &r.problem_id)?;
        check_len(&p, &r.body, MAX_NOTE)?;
        check_time(&p, r.updated_at)?;
    }
    for (i, r) in d.drafts.iter().enumerate() {
        let p = format!("drafts[{i}]");
        check_id(&p, &r.problem_id)?;
        check_len(&p, &r.code, MAX_CODE)?;
        check_time(&p, r.updated_at)?;
    }
    for (i, r) in d.hint_unlocks.iter().enumerate() {
        let p = format!("hint_unlocks[{i}]");
        check_id(&p, &r.problem_id)?;
        check_time(&p, r.unlocked_at)?;
        if !(1..=10).contains(&r.tier) {
            return Err(invalid(format!("{p}: tier out of range")));
        }
    }
    for (i, r) in d.opens.iter().enumerate() {
        let p = format!("opens[{i}]");
        check_id(&p, &r.problem_id)?;
        check_time(&p, r.first_opened_at)?;
        check_time(&p, r.last_opened_at)?;
    }
    for (i, r) in d.reviews.iter().enumerate() {
        let p = format!("reviews[{i}]");
        check_id(&p, &r.problem_id)?;
        check_day(&p, &r.due_on)?;
        check_time(&p, r.created_at)?;
        if !crate::practice::REVIEW_INTERVALS.contains(&r.interval_days) || r.passes > 1000 {
            return Err(invalid(format!("{p}: interval or passes out of range")));
        }
    }
    for (i, r) in d.daily_picks.iter().enumerate() {
        let p = format!("daily_picks[{i}]");
        check_id(&p, &r.problem_id)?;
        check_day(&p, &r.day)?;
        if let Some(t) = r.solved_at {
            check_time(&p, t)?;
        }
    }
    for (i, l) in d.lists.iter().enumerate() {
        let p = format!("lists[{i}]");
        let name = l.name.trim();
        if name.is_empty() || name.chars().count() > crate::practice::LIST_NAME_MAX {
            return Err(invalid(format!("{p}: bad list name")));
        }
        check_time(&p, l.created_at)?;
        if l.items.len() > 10_000 {
            return Err(invalid(format!("{p}: too many items")));
        }
        for (j, item) in l.items.iter().enumerate() {
            check_id(&format!("{p}.items[{j}]"), item)?;
        }
    }
    for (i, s) in d.interviews.iter().enumerate() {
        let p = format!("interviews[{i}]");
        check_time(&p, s.started_at)?;
        if let Some(t) = s.ended_at {
            check_time(&p, t)?;
        }
        if !crate::interview::DURATIONS_MIN
            .iter()
            .any(|m| i64::from(*m) * 60 == s.duration_s)
            || !crate::interview::MIXES.contains(&s.mix.as_str())
            || s.problem_ids.len() != 2
            || s.languages.is_empty()
            || s.languages.len() > 4
        {
            return Err(invalid(format!("{p}: bad session")));
        }
        for id in &s.problem_ids {
            check_id(&p, id)?;
        }
        if let Some(r) = &s.results
            && serde_json::from_value::<crate::interview::InterviewResult>(r.clone()).is_err()
        {
            return Err(invalid(format!("{p}: bad scorecard")));
        }
    }
    for (i, s) in d.settings.iter().enumerate() {
        let p = format!("settings[{i}]");
        if !importable_setting(&s.key) {
            return Err(invalid(format!(
                "{p}: setting {:?} cannot be imported",
                s.key
            )));
        }
        check_time(&p, s.updated_at)?;
        if s.value.to_string().len() > 64 * 1024 {
            return Err(invalid(format!("{p}: value too large")));
        }
        if s.key == kb_store::LESSONS_SETTING && !kb_store::lesson::valid_lessons(&s.value) {
            return Err(invalid(format!("{p}: bad lesson progress")));
        }
        if s.key == kb_store::WATCHED_SETTING && !kb_store::watched::valid_watched(&s.value) {
            return Err(invalid(format!("{p}: bad days of watched topics")));
        }
    }
    for (i, s) in d.kata_sessions.iter().enumerate() {
        let p = format!("kata_sessions[{i}]");
        check_time(&p, s.started_at)?;
        if let Some(t) = s.ended_at {
            check_time(&p, t)?;
        }
        check_day(&p, &s.day)?;
        if s.problem_ids.is_empty()
            || s.problem_ids.len() > crate::kata::SET_KATA_MAX
            || !(0..=86_400).contains(&s.duration_s)
        {
            return Err(invalid(format!("{p}: bad session")));
        }
        for id in &s.problem_ids {
            check_id(&p, id)?;
        }
        if let Some(src) = &s.source {
            check_len(&p, src, 128)?;
        }
    }
    for (i, a) in d.kata_attempts.iter().enumerate() {
        let p = format!("kata_attempts[{i}]");
        check_id(&p, &a.problem_id)?;
        check_time(&p, a.session_started_at)?;
        check_time(&p, a.started_at)?;
        if let Some(t) = a.solved_at {
            check_time(&p, t)?;
        }
        if a.time_ms.is_some_and(|t| t < 0) || a.submits > 100_000 {
            return Err(invalid(format!("{p}: bad attempt")));
        }
        if let Some(code) = &a.code {
            check_len(&p, code, MAX_CODE)?;
        }
    }
    for (i, s) in d.study_plans.iter().enumerate() {
        let p = format!("study_plans[{i}]");
        check_time(&p, s.created_at)?;
        check_day(&p, &s.start_day)?;
        if !(1..=crate::plan::WEEKS_MAX).contains(&s.weeks)
            || !(crate::plan::MINUTES_MIN..=crate::plan::MINUTES_MAX).contains(&s.minutes_per_day)
            || !s.goal.is_object()
            || s.goal.to_string().len() > 64 * 1024
        {
            return Err(invalid(format!("{p}: bad plan")));
        }
    }
    for (i, it) in d.plan_items.iter().enumerate() {
        let p = format!("plan_items[{i}]");
        check_time(&p, it.plan_created_at)?;
        check_time(&p, it.updated_at)?;
        check_day(&p, &it.day)?;
        if crate::plan::PlanItemKind::parse(&it.kind).is_none()
            || !kb_store::plans::PLAN_STATUSES.contains(&it.status.as_str())
            || it.minutes > 24 * 60
            || it.position > 100_000
        {
            return Err(invalid(format!("{p}: bad plan item")));
        }
        if let Some(r) = &it.reference {
            check_id(&p, r)?;
        }
    }
    for (i, m) in d.mistakes.iter().enumerate() {
        let p = format!("mistakes[{i}]");
        check_id(&p, &m.problem_id)?;
        check_time(&p, m.submitted_at)?;
        check_time(&p, m.updated_at)?;
        if m.language.parse::<kb_core::Language>().is_err() || !crate::journal::valid_mistake(m) {
            return Err(invalid(format!("{p}: bad journal entry")));
        }
    }
    for (i, r) in d.reflections.iter().enumerate() {
        let p = format!("reflections[{i}]");
        check_id(&p, &r.problem_id)?;
        check_time(&p, r.updated_at)?;
        if !crate::journal::valid_reflection(r) {
            return Err(invalid(format!("{p}: bad reflection")));
        }
    }
    for (i, s) in d.snippets.iter().enumerate() {
        let p = format!("snippets[{i}]");
        check_time(&p, s.created_at)?;
        check_time(&p, s.updated_at)?;
        let lang_ok = s
            .language
            .parse::<kb_core::Language>()
            .is_ok_and(|l| kb_judge::languages::SUPPORTED.contains(&l));
        if !crate::comforts::valid_uid(&s.uid)
            || !lang_ok
            || crate::comforts::check_snippet(&s.name, &s.tags, &s.body).is_err()
        {
            return Err(invalid(format!("{p}: bad snippet")));
        }
    }
    for (i, a) in d.reading_answers.iter().enumerate() {
        let p = format!("reading_answers[{i}]");
        check_time(&p, a.updated_at)?;
        if let Some(t) = a.correct_at {
            check_time(&p, t)?;
        }
        let id_ok = a.item_id.split_once('/').is_some_and(|(set, n)| {
            !set.is_empty()
                && set.len() <= 64
                && set
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
                && n.parse::<u32>().is_ok_and(|n| (1..=9999).contains(&n))
                && !n.starts_with('0')
        });
        if !id_ok || !(1..=1_000_000).contains(&a.attempts) {
            return Err(invalid(format!("{p}: bad reading answer")));
        }
    }
    for (i, b) in d.stress_brutes.iter().enumerate() {
        let p = format!("stress_brutes[{i}]");
        check_id(&p, &b.problem_id)?;
        check_time(&p, b.updated_at)?;
        let lang_ok = b
            .language
            .parse::<kb_core::Language>()
            .is_ok_and(|l| kb_judge::languages::SUPPORTED.contains(&l));
        if !lang_ok || b.code.len() > crate::stress::MAX_BRUTE_BYTES {
            return Err(invalid(format!("{p}: bad brute-force solution")));
        }
    }
    for (i, f) in d.focus_sessions.iter().enumerate() {
        let p = format!("focus_sessions[{i}]");
        check_time(&p, f.started_at)?;
        check_time(&p, f.ended_at)?;
        if f.ended_at < f.started_at
            || !crate::focus::WORK_MIN.contains(&f.work_min)
            || !crate::focus::BREAK_MIN.contains(&f.break_min)
            || f.cycles > 10_000
        {
            return Err(invalid(format!("{p}: bad focus session")));
        }
    }
    Ok(())
}

/// Read and check a file (no database access).
fn read_export(path: &Path) -> Result<(ExportFile, TransferCounts)> {
    let meta =
        std::fs::metadata(path).map_err(|e| invalid(format!("cannot read the file: {e}")))?;
    if meta.len() > IMPORT_MAX_BYTES {
        return Err(invalid(format!(
            "the file is larger than {} MB",
            IMPORT_MAX_BYTES / 1024 / 1024
        )));
    }
    let bytes = std::fs::read(path).map_err(|e| invalid(format!("cannot read the file: {e}")))?;
    let file: ExportFile = serde_json::from_slice(&bytes)
        .map_err(|e| invalid(format!("not a KataBox export: {e}")))?;
    validate(&file)?;
    let c = counts(&file.data);
    Ok((file, c))
}

/// A file read by `import_preview`, waiting for `import_apply`.
#[derive(Debug)]
pub(crate) struct PendingImport {
    id: u32,
    data: ExportData,
}

impl App {
    /// Write every exportable record to `path` (atomically: a temp file, then rename).
    pub async fn export_to(&self, path: &Path) -> Result<TransferCounts> {
        let data = self.store.user.export_all(unexported_setting).await?;
        let c = counts(&data);
        let file = ExportFile {
            format: EXPORT_FORMAT.into(),
            exported_at: self.now_ms(),
            app_version: env!("CARGO_PKG_VERSION").into(),
            data,
        };
        let json = serde_json::to_vec_pretty(&file)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let tmp = path.with_extension("kbx.json.tmp");
        let io = |e: std::io::Error| {
            AppError::new(
                AppErrorCode::Internal,
                format!("cannot write the export: {e}"),
            )
        };
        std::fs::write(&tmp, json).map_err(io)?;
        std::fs::rename(&tmp, path).map_err(io)?;
        Ok(c)
    }

    /// Read and validate `path`, keep it pending, and say what it would import.
    pub async fn import_preview_from(&self, path: &Path) -> Result<ImportPreview> {
        let (file, c) = read_export(path)?;
        let conflicts = self.store.user.import_conflicts(&file.data).await?;
        let mut pending = self
            .pending_import
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let id = pending.as_ref().map_or(1, |p| p.id.wrapping_add(1).max(1));
        *pending = Some(PendingImport {
            id,
            data: file.data,
        });
        Ok(ImportPreview {
            id,
            counts: c,
            conflicts: u32::try_from(conflicts).unwrap_or(u32::MAX),
            exported_at: file.exported_at,
            app_version: file.app_version,
        })
    }

    /// Merge the pending import `id` (from `import_preview`).
    pub async fn import_apply(&self, id: u32) -> Result<ImportResult> {
        let data = {
            let mut pending = self
                .pending_import
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            match pending.take() {
                Some(p) if p.id == id => p.data,
                other => {
                    *pending = other;
                    return Err(AppError::new(
                        AppErrorCode::NotFound,
                        "no such pending import",
                    ));
                }
            }
        };
        let stats = self.store.user.import_merge(&data).await?;
        self.forget_ratings();
        let mut r = ImportResult::default();
        let n = |v: u64| u32::try_from(v).unwrap_or(u32::MAX);
        for s in stats.values() {
            r.added += n(s.added);
            r.updated += n(s.updated);
            r.unchanged += n(s.unchanged);
        }
        Ok(r)
    }

    pub fn import_cancel(&self, id: u32) {
        let mut pending = self
            .pending_import
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if pending.as_ref().is_some_and(|p| p.id == id) {
            *pending = None;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn setting_rules() {
        for k in ["app.install_id", "judge.calibration", "sandbox_root"] {
            assert!(machine_setting(k), "{k}");
            assert!(!importable_setting(k), "{k}");
        }
        for k in [
            "editor.keymap",
            "workspace.layout",
            "practice.daily",
            "ui_lang",
            "content_lang",
            "theme",
            "learn.viewed",
            "learn.last",
            "learn.lessons",
            "learn.watched_on",
            "ui.contrast",
            "ui.motion",
        ] {
            assert!(importable_setting(k), "{k}");
            assert!(!unexported_setting(k), "{k}");
        }
        for k in [
            "theme2",
            "anything",
            "learn.layout",
            "learn.speed",
            "learn.other",
            "ui.other",
            crate::window::WINDOW_BOUNDS_KEY,
            "progress.tab",
            "settings.section",
        ] {
            assert!(!importable_setting(k), "{k}");
            assert!(
                unexported_setting(k),
                "{k}: an export never holds what import refuses"
            );
        }
    }
}
