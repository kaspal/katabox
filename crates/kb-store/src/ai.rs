//! The AI tutor's history (migration 0014, ADRs 0045–0048): cached answers, "What if…" threads,
//! AI interviews with their turns, the token counter, nudge counts and "assisted" marks. No API
//! key is ever stored. Adapted from KataBox Arch's `ka-store` AI module.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::sqlite::SqliteRow;
use sqlx::{Row, SqliteConnection};

use crate::transfer::{ExportData, MergeStats, has, row_exists};
use crate::user::UserDb;
use crate::{Result, now_ms};

/// A cached answer as exported (`katabox-export/v3`): keyed by its cache key.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiResponseExport {
    pub cache_key: String,
    pub feature: String,
    pub provider: String,
    pub model: String,
    pub prompt_version: i64,
    pub problem_id: String,
    pub language: String,
    pub code_hash: String,
    pub verdict_ref: Option<String>,
    pub lang: String,
    pub output: String,
    pub filtered: bool,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub created_at: i64,
}

/// One turn of an exported thread.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiThreadTurnExport {
    pub n: i64,
    pub role: String,
    pub text: String,
    pub created_at: i64,
}

/// A "What if…" thread as exported: its review's cache key and question.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiThreadExport {
    pub cache_key: String,
    pub question: i64,
    pub turns: Vec<AiThreadTurnExport>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiNudgeExport {
    pub problem_id: String,
    pub tier: i64,
    pub count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiAssistedExport {
    pub problem_id: String,
    pub feature: String,
    pub marked_at: i64,
}

/// How many imported AI records already exist here.
pub(crate) async fn ai_conflicts(p: &sqlx::SqlitePool, d: &ExportData) -> Result<u64> {
    let mut n = 0u64;
    for r in &d.ai_responses {
        n += u64::from(
            has(
                p,
                "SELECT 1 FROM ai_responses WHERE cache_key = ?",
                &[&r.cache_key],
            )
            .await?,
        );
    }
    for r in &d.ai_nudges {
        let tier = r.tier.to_string();
        n += u64::from(
            has(
                p,
                "SELECT 1 FROM ai_nudges WHERE problem_id = ? AND tier = ?",
                &[&r.problem_id, &tier],
            )
            .await?,
        );
    }
    for r in &d.ai_assisted {
        n += u64::from(
            has(
                p,
                "SELECT 1 FROM ai_assisted WHERE problem_id = ?",
                &[&r.problem_id],
            )
            .await?,
        );
    }
    Ok(n)
}

/// Merges the AI sections inside the import's transaction. Answers: the newer row wins on a
/// cache-key clash. Threads: turns this database lacks are added (a thread only grows). Nudge
/// counts: the larger wins. Assisted marks: the earlier wins.
pub(crate) async fn ai_merge(
    c: &mut SqliteConnection,
    d: &ExportData,
    stats: &mut HashMap<&'static str, MergeStats>,
) -> Result<()> {
    for r in &d.ai_responses {
        let existed = row_exists(
            c,
            "SELECT 1 FROM ai_responses WHERE cache_key = ?",
            &[&r.cache_key],
        )
        .await?;
        let n = sqlx::query(
            "INSERT INTO ai_responses (cache_key, feature, provider, model, prompt_version, problem_id, language, code_hash, verdict_ref, lang, output, filtered, input_tokens, output_tokens, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (cache_key) DO UPDATE SET output = excluded.output, filtered = excluded.filtered,
               input_tokens = excluded.input_tokens, output_tokens = excluded.output_tokens, created_at = excluded.created_at
             WHERE excluded.created_at > ai_responses.created_at",
        )
        .bind(&r.cache_key)
        .bind(&r.feature)
        .bind(&r.provider)
        .bind(&r.model)
        .bind(r.prompt_version)
        .bind(&r.problem_id)
        .bind(&r.language)
        .bind(&r.code_hash)
        .bind(&r.verdict_ref)
        .bind(&r.lang)
        .bind(&r.output)
        .bind(i64::from(r.filtered))
        .bind(r.input_tokens)
        .bind(r.output_tokens)
        .bind(r.created_at)
        .execute(&mut *c)
        .await?
        .rows_affected();
        stats.entry("ai_responses").or_default().count(n, existed);
    }
    for t in &d.ai_threads {
        let Some(response): Option<i64> =
            sqlx::query_scalar("SELECT id FROM ai_responses WHERE cache_key = ?")
                .bind(&t.cache_key)
                .fetch_optional(&mut *c)
                .await?
        else {
            continue;
        };
        let existed = row_exists(
            c,
            "SELECT 1 FROM ai_threads WHERE response_id = ? AND question = ?",
            &[&response.to_string(), &t.question.to_string()],
        )
        .await?;
        sqlx::query(
            "INSERT OR IGNORE INTO ai_threads (response_id, question, created_at) VALUES (?, ?, ?)",
        )
        .bind(response)
        .bind(t.question)
        .bind(t.turns.first().map_or(0, |x| x.created_at))
        .execute(&mut *c)
        .await?;
        let thread: i64 =
            sqlx::query_scalar("SELECT id FROM ai_threads WHERE response_id = ? AND question = ?")
                .bind(response)
                .bind(t.question)
                .fetch_one(&mut *c)
                .await?;
        let mut added = 0u64;
        for turn in &t.turns {
            added += sqlx::query(
                "INSERT OR IGNORE INTO ai_thread_turns (thread_id, n, role, text, created_at) VALUES (?, ?, ?, ?, ?)",
            )
            .bind(thread)
            .bind(turn.n)
            .bind(&turn.role)
            .bind(&turn.text)
            .bind(turn.created_at)
            .execute(&mut *c)
            .await?
            .rows_affected();
        }
        stats.entry("ai_threads").or_default().count(added, existed);
    }
    for r in &d.ai_nudges {
        let existed = row_exists(
            c,
            "SELECT 1 FROM ai_nudges WHERE problem_id = ? AND tier = ?",
            &[&r.problem_id, &r.tier.to_string()],
        )
        .await?;
        let n = sqlx::query(
            "INSERT INTO ai_nudges (problem_id, tier, count) VALUES (?, ?, ?)
             ON CONFLICT (problem_id, tier) DO UPDATE SET count = excluded.count
             WHERE excluded.count > ai_nudges.count",
        )
        .bind(&r.problem_id)
        .bind(r.tier)
        .bind(r.count)
        .execute(&mut *c)
        .await?
        .rows_affected();
        stats.entry("ai_nudges").or_default().count(n, existed);
    }
    for r in &d.ai_assisted {
        let existed = row_exists(
            c,
            "SELECT 1 FROM ai_assisted WHERE problem_id = ?",
            &[&r.problem_id],
        )
        .await?;
        let n = sqlx::query(
            "INSERT INTO ai_assisted (problem_id, feature, marked_at) VALUES (?, ?, ?)
             ON CONFLICT (problem_id) DO UPDATE SET feature = excluded.feature, marked_at = excluded.marked_at
             WHERE excluded.marked_at < ai_assisted.marked_at",
        )
        .bind(&r.problem_id)
        .bind(&r.feature)
        .bind(r.marked_at)
        .execute(&mut *c)
        .await?
        .rows_affected();
        stats.entry("ai_assisted").or_default().count(n, existed);
    }
    Ok(())
}

/// A cached tutor answer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiResponseRow {
    pub id: i64,
    pub cache_key: String,
    pub feature: String,
    pub provider: String,
    pub model: String,
    pub prompt_version: i64,
    pub problem_id: String,
    pub language: String,
    pub code_hash: String,
    pub verdict_ref: Option<String>,
    pub lang: String,
    /// Validated output JSON.
    pub output: String,
    /// The spoiler filter held it back.
    pub filtered: bool,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub created_at: i64,
}

/// A new answer to cache (everything but the id and time).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewAiResponse<'a> {
    pub cache_key: &'a str,
    pub feature: &'a str,
    pub provider: &'a str,
    pub model: &'a str,
    pub prompt_version: i64,
    pub problem_id: &'a str,
    pub language: &'a str,
    pub code_hash: &'a str,
    pub verdict_ref: Option<&'a str>,
    pub lang: &'a str,
    pub output: &'a str,
    pub filtered: bool,
    pub input_tokens: i64,
    pub output_tokens: i64,
}

/// One turn of a thread or an interview.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiTurnRow {
    pub n: i64,
    /// `user` or `ai`.
    pub role: String,
    /// The user's words, or the model's validated JSON.
    pub text: String,
    pub created_at: i64,
    /// Interviews only.
    pub problem_id: Option<String>,
    pub phase: Option<String>,
    pub highlight: Option<String>,
    pub code_hash: Option<String>,
    pub code: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiInterviewRow {
    pub id: i64,
    pub session_id: i64,
    pub provider: String,
    pub model: String,
    pub lang: String,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    /// JSON: per problem, the phase "Move on" marks.
    pub state: String,
    pub debrief: Option<String>,
    pub input_tokens: i64,
    pub output_tokens: i64,
}

/// Changes to an interview after a turn, a "Move on" or the end.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct AiInterviewUpdate<'a> {
    pub state: Option<&'a str>,
    pub ended_at: Option<i64>,
    pub debrief: Option<&'a str>,
    pub add_input_tokens: i64,
    pub add_output_tokens: i64,
}

/// A new interview turn.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewAiInterviewTurn<'a> {
    pub problem_id: &'a str,
    pub role: &'a str,
    pub phase: &'a str,
    pub text: &'a str,
    pub highlight: &'a str,
    pub code_hash: Option<&'a str>,
    pub code: Option<&'a str>,
}

/// Tokens used so far with one provider and model.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiUsageRow {
    pub provider: String,
    pub model: String,
    pub requests: i64,
    pub input_tokens: i64,
    pub output_tokens: i64,
}

/// A problem marked "assisted".
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiAssistedRow {
    pub problem_id: String,
    pub feature: String,
    pub marked_at: i64,
}

/// Nudges asked for one problem at one hint level.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiNudgeRow {
    pub problem_id: String,
    pub tier: i64,
    pub count: i64,
}

const RESPONSE_COLS: &str = "id, cache_key, feature, provider, model, prompt_version, problem_id, language, code_hash, verdict_ref, lang, output, filtered, input_tokens, output_tokens, created_at";
const INTERVIEW_COLS: &str = "id, session_id, provider, model, lang, started_at, ended_at, state, debrief, input_tokens, output_tokens";

fn response(r: &SqliteRow) -> Result<AiResponseRow> {
    Ok(AiResponseRow {
        id: r.try_get("id")?,
        cache_key: r.try_get("cache_key")?,
        feature: r.try_get("feature")?,
        provider: r.try_get("provider")?,
        model: r.try_get("model")?,
        prompt_version: r.try_get("prompt_version")?,
        problem_id: r.try_get("problem_id")?,
        language: r.try_get("language")?,
        code_hash: r.try_get("code_hash")?,
        verdict_ref: r.try_get("verdict_ref")?,
        lang: r.try_get("lang")?,
        output: r.try_get("output")?,
        filtered: r.try_get::<i64, _>("filtered")? != 0,
        input_tokens: r.try_get("input_tokens")?,
        output_tokens: r.try_get("output_tokens")?,
        created_at: r.try_get("created_at")?,
    })
}

fn interview(r: &SqliteRow) -> Result<AiInterviewRow> {
    Ok(AiInterviewRow {
        id: r.try_get("id")?,
        session_id: r.try_get("session_id")?,
        provider: r.try_get("provider")?,
        model: r.try_get("model")?,
        lang: r.try_get("lang")?,
        started_at: r.try_get("started_at")?,
        ended_at: r.try_get("ended_at")?,
        state: r.try_get("state")?,
        debrief: r.try_get("debrief")?,
        input_tokens: r.try_get("input_tokens")?,
        output_tokens: r.try_get("output_tokens")?,
    })
}

impl UserDb {
    /// Fills the export's AI sections (never the token counter).
    pub(crate) async fn ai_export(&self, d: &mut ExportData) -> Result<()> {
        d.ai_responses = self
            .ai_responses()
            .await?
            .into_iter()
            .map(|r| AiResponseExport {
                cache_key: r.cache_key,
                feature: r.feature,
                provider: r.provider,
                model: r.model,
                prompt_version: r.prompt_version,
                problem_id: r.problem_id,
                language: r.language,
                code_hash: r.code_hash,
                verdict_ref: r.verdict_ref,
                lang: r.lang,
                output: r.output,
                filtered: r.filtered,
                input_tokens: r.input_tokens,
                output_tokens: r.output_tokens,
                created_at: r.created_at,
            })
            .collect();
        let mut threads: Vec<AiThreadExport> = Vec::new();
        for (key, question, t) in self.ai_all_thread_turns().await? {
            let turn = AiThreadTurnExport {
                n: t.n,
                role: t.role,
                text: t.text,
                created_at: t.created_at,
            };
            match threads.last_mut() {
                Some(last) if last.cache_key == key && last.question == question => {
                    last.turns.push(turn);
                }
                _ => threads.push(AiThreadExport {
                    cache_key: key,
                    question,
                    turns: vec![turn],
                }),
            }
        }
        d.ai_threads = threads;
        d.ai_nudges = self
            .ai_nudges()
            .await?
            .into_iter()
            .map(|n| AiNudgeExport {
                problem_id: n.problem_id,
                tier: n.tier,
                count: n.count,
            })
            .collect();
        d.ai_assisted = self
            .ai_assisted()
            .await?
            .into_iter()
            .map(|a| AiAssistedExport {
                problem_id: a.problem_id,
                feature: a.feature,
                marked_at: a.marked_at,
            })
            .collect();
        Ok(())
    }

    pub async fn ai_response_by_key(&self, cache_key: &str) -> Result<Option<AiResponseRow>> {
        let row = sqlx::query(sqlx::AssertSqlSafe(format!(
            "SELECT {RESPONSE_COLS} FROM ai_responses WHERE cache_key = ?"
        )))
        .bind(cache_key)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(response).transpose()
    }

    pub async fn ai_response(&self, id: i64) -> Result<Option<AiResponseRow>> {
        let row = sqlx::query(sqlx::AssertSqlSafe(format!(
            "SELECT {RESPONSE_COLS} FROM ai_responses WHERE id = ?"
        )))
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(response).transpose()
    }

    /// The newest answer of a feature for this problem and code.
    pub async fn ai_latest_response(
        &self,
        feature: &str,
        problem_id: &str,
        code_hash: &str,
    ) -> Result<Option<AiResponseRow>> {
        let row = sqlx::query(sqlx::AssertSqlSafe(format!(
            "SELECT {RESPONSE_COLS} FROM ai_responses WHERE feature = ? AND problem_id = ? AND code_hash = ?
             ORDER BY created_at DESC, id DESC LIMIT 1"
        )))
        .bind(feature)
        .bind(problem_id)
        .bind(code_hash)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(response).transpose()
    }

    /// Every cached answer, oldest first (the export).
    pub async fn ai_responses(&self) -> Result<Vec<AiResponseRow>> {
        let rows = sqlx::query(sqlx::AssertSqlSafe(format!(
            "SELECT {RESPONSE_COLS} FROM ai_responses ORDER BY id"
        )))
        .fetch_all(&self.pool)
        .await?;
        rows.iter().map(response).collect()
    }

    /// Caches an answer. "Ask again" replaces the row with the same key (keeping its id) and
    /// drops its threads, which were about the old questions.
    pub async fn put_ai_response(&self, r: &NewAiResponse<'_>) -> Result<i64> {
        let mut tx = self.pool.begin().await?;
        let old: Option<i64> =
            sqlx::query_scalar("SELECT id FROM ai_responses WHERE cache_key = ?")
                .bind(r.cache_key)
                .fetch_optional(&mut *tx)
                .await?;
        let id = match old {
            Some(id) => {
                sqlx::query("DELETE FROM ai_threads WHERE response_id = ?")
                    .bind(id)
                    .execute(&mut *tx)
                    .await?;
                sqlx::query(
                    "UPDATE ai_responses SET output = ?, filtered = ?, input_tokens = ?, output_tokens = ?, created_at = ? WHERE id = ?",
                )
                .bind(r.output)
                .bind(i64::from(r.filtered))
                .bind(r.input_tokens)
                .bind(r.output_tokens)
                .bind(now_ms())
                .bind(id)
                .execute(&mut *tx)
                .await?;
                id
            }
            None => sqlx::query(
                "INSERT INTO ai_responses (cache_key, feature, provider, model, prompt_version, problem_id, language, code_hash, verdict_ref, lang, output, filtered, input_tokens, output_tokens, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(r.cache_key)
            .bind(r.feature)
            .bind(r.provider)
            .bind(r.model)
            .bind(r.prompt_version)
            .bind(r.problem_id)
            .bind(r.language)
            .bind(r.code_hash)
            .bind(r.verdict_ref)
            .bind(r.lang)
            .bind(r.output)
            .bind(i64::from(r.filtered))
            .bind(r.input_tokens)
            .bind(r.output_tokens)
            .bind(now_ms())
            .execute(&mut *tx)
            .await?
            .last_insert_rowid(),
        };
        tx.commit().await?;
        Ok(id)
    }

    /// Imports an answer as it was exported (keeps its time; the newer row wins on a key clash).
    pub async fn import_ai_response(&self, r: &AiResponseRow) -> Result<()> {
        sqlx::query(
            "INSERT INTO ai_responses (cache_key, feature, provider, model, prompt_version, problem_id, language, code_hash, verdict_ref, lang, output, filtered, input_tokens, output_tokens, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (cache_key) DO UPDATE SET output = excluded.output, filtered = excluded.filtered,
               input_tokens = excluded.input_tokens, output_tokens = excluded.output_tokens, created_at = excluded.created_at
             WHERE excluded.created_at > ai_responses.created_at",
        )
        .bind(&r.cache_key)
        .bind(&r.feature)
        .bind(&r.provider)
        .bind(&r.model)
        .bind(r.prompt_version)
        .bind(&r.problem_id)
        .bind(&r.language)
        .bind(&r.code_hash)
        .bind(&r.verdict_ref)
        .bind(&r.lang)
        .bind(&r.output)
        .bind(i64::from(r.filtered))
        .bind(r.input_tokens)
        .bind(r.output_tokens)
        .bind(r.created_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// A thread's turns, oldest first (empty when it hasn't started).
    pub async fn ai_thread_turns(&self, response_id: i64, question: i64) -> Result<Vec<AiTurnRow>> {
        let rows = sqlx::query(
            "SELECT t.n, t.role, t.text, t.created_at FROM ai_thread_turns t JOIN ai_threads h ON h.id = t.thread_id
             WHERE h.response_id = ? AND h.question = ? ORDER BY t.n",
        )
        .bind(response_id)
        .bind(question)
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|r| {
                Ok(AiTurnRow {
                    n: r.try_get("n")?,
                    role: r.try_get("role")?,
                    text: r.try_get("text")?,
                    created_at: r.try_get("created_at")?,
                    problem_id: None,
                    phase: None,
                    highlight: None,
                    code_hash: None,
                    code: None,
                })
            })
            .collect()
    }

    /// Every thread turn with its answer's cache key and question (the export).
    pub async fn ai_all_thread_turns(&self) -> Result<Vec<(String, i64, AiTurnRow)>> {
        let rows = sqlx::query(
            "SELECT r.cache_key, h.question, t.n, t.role, t.text, t.created_at FROM ai_thread_turns t
             JOIN ai_threads h ON h.id = t.thread_id JOIN ai_responses r ON r.id = h.response_id
             ORDER BY r.id, h.question, t.n",
        )
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|r| {
                Ok((
                    r.try_get("cache_key")?,
                    r.try_get("question")?,
                    AiTurnRow {
                        n: r.try_get("n")?,
                        role: r.try_get("role")?,
                        text: r.try_get("text")?,
                        created_at: r.try_get("created_at")?,
                        problem_id: None,
                        phase: None,
                        highlight: None,
                        code_hash: None,
                        code: None,
                    },
                ))
            })
            .collect()
    }

    /// Appends turns to a thread (creating it), in one transaction. The table's check refuses a
    /// seventh turn; callers check the cap first.
    pub async fn push_ai_thread_turns(
        &self,
        response_id: i64,
        question: i64,
        turns: &[(&str, &str)],
    ) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "INSERT OR IGNORE INTO ai_threads (response_id, question, created_at) VALUES (?, ?, ?)",
        )
        .bind(response_id)
        .bind(question)
        .bind(now_ms())
        .execute(&mut *tx)
        .await?;
        let thread: i64 =
            sqlx::query_scalar("SELECT id FROM ai_threads WHERE response_id = ? AND question = ?")
                .bind(response_id)
                .bind(question)
                .fetch_one(&mut *tx)
                .await?;
        let mut n: i64 = sqlx::query_scalar(
            "SELECT COALESCE(MAX(n), 0) FROM ai_thread_turns WHERE thread_id = ?",
        )
        .bind(thread)
        .fetch_one(&mut *tx)
        .await?;
        for (role, text) in turns {
            n += 1;
            sqlx::query("INSERT INTO ai_thread_turns (thread_id, n, role, text, created_at) VALUES (?, ?, ?, ?, ?)")
                .bind(thread)
                .bind(n)
                .bind(role)
                .bind(text)
                .bind(now_ms())
                .execute(&mut *tx)
                .await?;
        }
        tx.commit().await?;
        Ok(())
    }

    pub async fn create_ai_interview(
        &self,
        session_id: i64,
        provider: &str,
        model: &str,
        lang: &str,
        started_at: i64,
    ) -> Result<i64> {
        let r = sqlx::query("INSERT INTO ai_interviews (session_id, provider, model, lang, started_at) VALUES (?, ?, ?, ?, ?)")
            .bind(session_id)
            .bind(provider)
            .bind(model)
            .bind(lang)
            .bind(started_at)
            .execute(&self.pool)
            .await?;
        Ok(r.last_insert_rowid())
    }

    pub async fn ai_interview(&self, id: i64) -> Result<Option<AiInterviewRow>> {
        let row = sqlx::query(sqlx::AssertSqlSafe(format!(
            "SELECT {INTERVIEW_COLS} FROM ai_interviews WHERE id = ?"
        )))
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(interview).transpose()
    }

    pub async fn ai_interview_for_session(
        &self,
        session_id: i64,
    ) -> Result<Option<AiInterviewRow>> {
        let row = sqlx::query(sqlx::AssertSqlSafe(format!(
            "SELECT {INTERVIEW_COLS} FROM ai_interviews WHERE session_id = ?"
        )))
        .bind(session_id)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(interview).transpose()
    }

    /// Every AI interview, newest first.
    pub async fn ai_interviews(&self) -> Result<Vec<AiInterviewRow>> {
        let rows = sqlx::query(sqlx::AssertSqlSafe(format!(
            "SELECT {INTERVIEW_COLS} FROM ai_interviews ORDER BY started_at DESC, id DESC"
        )))
        .fetch_all(&self.pool)
        .await?;
        rows.iter().map(interview).collect()
    }

    pub async fn update_ai_interview(&self, id: i64, u: &AiInterviewUpdate<'_>) -> Result<()> {
        sqlx::query(
            "UPDATE ai_interviews SET state = COALESCE(?, state), ended_at = COALESCE(?, ended_at), debrief = COALESCE(?, debrief),
             input_tokens = input_tokens + ?, output_tokens = output_tokens + ? WHERE id = ?",
        )
        .bind(u.state)
        .bind(u.ended_at)
        .bind(u.debrief)
        .bind(u.add_input_tokens)
        .bind(u.add_output_tokens)
        .bind(id)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn ai_interview_turns(&self, id: i64) -> Result<Vec<AiTurnRow>> {
        let rows = sqlx::query(
            "SELECT n, problem_id, role, phase, text, highlight, code_hash, code, created_at FROM ai_interview_turns WHERE interview_id = ? ORDER BY n",
        )
        .bind(id)
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|r| {
                Ok(AiTurnRow {
                    n: r.try_get("n")?,
                    role: r.try_get("role")?,
                    text: r.try_get("text")?,
                    created_at: r.try_get("created_at")?,
                    problem_id: r.try_get("problem_id")?,
                    phase: r.try_get("phase")?,
                    highlight: r.try_get("highlight")?,
                    code_hash: r.try_get("code_hash")?,
                    code: r.try_get("code")?,
                })
            })
            .collect()
    }

    /// Appends one interview turn and returns its number.
    pub async fn push_ai_interview_turn(&self, id: i64, t: &NewAiInterviewTurn<'_>) -> Result<i64> {
        let mut tx = self.pool.begin().await?;
        let n: i64 = sqlx::query_scalar(
            "SELECT COALESCE(MAX(n), 0) + 1 FROM ai_interview_turns WHERE interview_id = ?",
        )
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;
        sqlx::query(
            "INSERT INTO ai_interview_turns (interview_id, n, problem_id, role, phase, text, highlight, code_hash, code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(id)
        .bind(n)
        .bind(t.problem_id)
        .bind(t.role)
        .bind(t.phase)
        .bind(t.text)
        .bind(t.highlight)
        .bind(t.code_hash)
        .bind(t.code)
        .bind(now_ms())
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
        Ok(n)
    }

    /// Adds one request's tokens to the running counter.
    pub async fn add_ai_usage(
        &self,
        provider: &str,
        model: &str,
        input_tokens: i64,
        output_tokens: i64,
    ) -> Result<()> {
        sqlx::query(
            "INSERT INTO ai_usage (provider, model, requests, input_tokens, output_tokens) VALUES (?, ?, 1, ?, ?)
             ON CONFLICT (provider, model) DO UPDATE SET requests = requests + 1,
               input_tokens = input_tokens + excluded.input_tokens, output_tokens = output_tokens + excluded.output_tokens",
        )
        .bind(provider)
        .bind(model)
        .bind(input_tokens)
        .bind(output_tokens)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn ai_usage(&self) -> Result<Vec<AiUsageRow>> {
        let rows = sqlx::query("SELECT provider, model, requests, input_tokens, output_tokens FROM ai_usage ORDER BY provider, model")
            .fetch_all(&self.pool)
            .await?;
        rows.iter()
            .map(|r| {
                Ok(AiUsageRow {
                    provider: r.try_get("provider")?,
                    model: r.try_get("model")?,
                    requests: r.try_get("requests")?,
                    input_tokens: r.try_get("input_tokens")?,
                    output_tokens: r.try_get("output_tokens")?,
                })
            })
            .collect()
    }

    /// Nudges asked for `problem` at hint level `tier`.
    pub async fn ai_nudge_count(&self, problem: &str, tier: i64) -> Result<i64> {
        Ok(
            sqlx::query_scalar("SELECT count FROM ai_nudges WHERE problem_id = ? AND tier = ?")
                .bind(problem)
                .bind(tier)
                .fetch_optional(&self.pool)
                .await?
                .unwrap_or(0),
        )
    }

    /// Counts one more nudge (the table refuses a fourth at the same level).
    pub async fn add_ai_nudge(&self, problem: &str, tier: i64) -> Result<()> {
        sqlx::query(
            "INSERT INTO ai_nudges (problem_id, tier, count) VALUES (?, ?, 1)
             ON CONFLICT (problem_id, tier) DO UPDATE SET count = count + 1",
        )
        .bind(problem)
        .bind(tier)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn ai_nudges(&self) -> Result<Vec<AiNudgeRow>> {
        let rows =
            sqlx::query("SELECT problem_id, tier, count FROM ai_nudges ORDER BY problem_id, tier")
                .fetch_all(&self.pool)
                .await?;
        rows.iter()
            .map(|r| {
                Ok(AiNudgeRow {
                    problem_id: r.try_get("problem_id")?,
                    tier: r.try_get("tier")?,
                    count: r.try_get("count")?,
                })
            })
            .collect()
    }

    /// Imports a nudge count, keeping the larger one.
    pub async fn import_ai_nudge(&self, n: &AiNudgeRow) -> Result<()> {
        sqlx::query(
            "INSERT INTO ai_nudges (problem_id, tier, count) VALUES (?, ?, ?)
             ON CONFLICT (problem_id, tier) DO UPDATE SET count = MAX(count, excluded.count)",
        )
        .bind(&n.problem_id)
        .bind(n.tier)
        .bind(n.count)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Marks a problem "assisted" (the first mark is kept).
    pub async fn mark_ai_assisted(&self, problem: &str, feature: &str) -> Result<()> {
        sqlx::query(
            "INSERT OR IGNORE INTO ai_assisted (problem_id, feature, marked_at) VALUES (?, ?, ?)",
        )
        .bind(problem)
        .bind(feature)
        .bind(now_ms())
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Imports a mark, keeping the earlier one.
    pub async fn import_ai_assisted(&self, a: &AiAssistedRow) -> Result<()> {
        sqlx::query(
            "INSERT INTO ai_assisted (problem_id, feature, marked_at) VALUES (?, ?, ?)
             ON CONFLICT (problem_id) DO UPDATE SET feature = excluded.feature, marked_at = excluded.marked_at
             WHERE excluded.marked_at < ai_assisted.marked_at",
        )
        .bind(&a.problem_id)
        .bind(&a.feature)
        .bind(a.marked_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn ai_assisted(&self) -> Result<Vec<AiAssistedRow>> {
        let rows = sqlx::query(
            "SELECT problem_id, feature, marked_at FROM ai_assisted ORDER BY problem_id",
        )
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|r| {
                Ok(AiAssistedRow {
                    problem_id: r.try_get("problem_id")?,
                    feature: r.try_get("feature")?,
                    marked_at: r.try_get("marked_at")?,
                })
            })
            .collect()
    }

    /// Clear AI history: answers, threads and interviews. The token counter stays (it's what was
    /// spent, not history), and so do the nudge counts and "assisted" marks (they're part of the
    /// problem's record), and the key, in the keychain.
    pub async fn clear_ai_history(&self) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        for t in [
            "ai_thread_turns",
            "ai_threads",
            "ai_responses",
            "ai_interview_turns",
            "ai_interviews",
        ] {
            sqlx::query(sqlx::AssertSqlSafe(format!("DELETE FROM {t}")))
                .execute(&mut *tx)
                .await?;
        }
        tx.commit().await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use crate::testutil::temp_dir;
    use crate::user::UserDb;

    use super::*;

    async fn db() -> UserDb {
        UserDb::open(&temp_dir("ai").join("user.db")).await.unwrap()
    }

    fn new<'a>(key: &'a str, output: &'a str) -> NewAiResponse<'a> {
        NewAiResponse {
            cache_key: key,
            feature: "review",
            provider: "anthropic",
            model: "claude-sonnet-5-5",
            prompt_version: 1,
            problem_id: "budget-pair",
            language: "python",
            code_hash: "h",
            verdict_ref: Some("submission:1"),
            lang: "en",
            output,
            filtered: false,
            input_tokens: 10,
            output_tokens: 5,
        }
    }

    #[tokio::test]
    async fn answers_cache_and_ask_again_replaces_in_place() {
        let db = db().await;
        let id = db.put_ai_response(&new("k", "{\"v\":1}")).await.unwrap();
        db.push_ai_thread_turns(id, 0, &[("user", "Why?"), ("ai", "{\"answer\":\"x\"}")])
            .await
            .unwrap();
        assert_eq!(db.ai_thread_turns(id, 0).await.unwrap().len(), 2);
        assert_eq!(db.ai_all_thread_turns().await.unwrap().len(), 2);
        let again = db
            .put_ai_response(&NewAiResponse {
                filtered: true,
                ..new("k", "{\"v\":2}")
            })
            .await
            .unwrap();
        assert_eq!(again, id);
        let row = db.ai_response_by_key("k").await.unwrap().unwrap();
        assert_eq!((row.output.as_str(), row.filtered), ("{\"v\":2}", true));
        assert!(db.ai_thread_turns(id, 0).await.unwrap().is_empty());
        let latest = db
            .ai_latest_response("review", "budget-pair", "h")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(latest.id, id);
        assert!(
            db.ai_latest_response("review", "two-sum", "h")
                .await
                .unwrap()
                .is_none()
        );
    }

    #[tokio::test]
    async fn the_feature_list_is_closed() {
        let db = db().await;
        let bad = NewAiResponse {
            feature: "solve_it_for_me",
            ..new("k", "{}")
        };
        assert!(db.put_ai_response(&bad).await.is_err());
    }

    #[tokio::test]
    async fn a_thread_holds_at_most_six_turns() {
        let db = db().await;
        let id = db.put_ai_response(&new("k", "{}")).await.unwrap();
        for _ in 0..3 {
            db.push_ai_thread_turns(id, 1, &[("user", "q"), ("ai", "{}")])
                .await
                .unwrap();
        }
        assert!(
            db.push_ai_thread_turns(id, 1, &[("user", "q7")])
                .await
                .is_err()
        );
        assert_eq!(db.ai_thread_turns(id, 1).await.unwrap().len(), 6);
    }

    #[tokio::test]
    async fn nudges_stop_at_three_per_level_and_marks_keep_the_first() {
        let db = db().await;
        for _ in 0..3 {
            db.add_ai_nudge("budget-pair", 0).await.unwrap();
        }
        assert_eq!(db.ai_nudge_count("budget-pair", 0).await.unwrap(), 3);
        assert!(db.add_ai_nudge("budget-pair", 0).await.is_err());
        assert_eq!(db.ai_nudge_count("budget-pair", 1).await.unwrap(), 0);
        db.mark_ai_assisted("budget-pair", "nudge").await.unwrap();
        db.mark_ai_assisted("budget-pair", "why").await.unwrap();
        let a = db.ai_assisted().await.unwrap();
        assert_eq!((a.len(), a[0].feature.as_str()), (1, "nudge"));
    }

    #[tokio::test]
    async fn interviews_turns_usage_and_clear() {
        let db = db().await;
        let iv = db
            .create_ai_interview(7, "anthropic", "claude-haiku-5-5", "es", 1000)
            .await
            .unwrap();
        let turn = |role: &'static str, text: &'static str| NewAiInterviewTurn {
            problem_id: "budget-pair",
            role,
            phase: "clarify",
            text,
            highlight: "[]",
            code_hash: Some("h"),
            code: Some("x = 1"),
        };
        assert_eq!(
            db.push_ai_interview_turn(iv, &turn("ai", "{\"say\":\"Hola\"}"))
                .await
                .unwrap(),
            1
        );
        assert_eq!(
            db.push_ai_interview_turn(iv, &turn("user", "Entradas"))
                .await
                .unwrap(),
            2
        );
        db.update_ai_interview(
            iv,
            &AiInterviewUpdate {
                state: Some("{\"budget-pair\":[1]}"),
                add_input_tokens: 100,
                ..Default::default()
            },
        )
        .await
        .unwrap();
        db.update_ai_interview(
            iv,
            &AiInterviewUpdate {
                add_input_tokens: 50,
                ended_at: Some(9),
                ..Default::default()
            },
        )
        .await
        .unwrap();
        let row = db.ai_interview_for_session(7).await.unwrap().unwrap();
        assert_eq!(
            (row.state.as_str(), row.input_tokens, row.ended_at),
            ("{\"budget-pair\":[1]}", 150, Some(9))
        );
        assert_eq!(
            db.ai_interview_turns(iv).await.unwrap()[1].code.as_deref(),
            Some("x = 1")
        );
        db.add_ai_usage("anthropic", "m", 10, 2).await.unwrap();
        db.add_ai_usage("anthropic", "m", 5, 1).await.unwrap();
        let u = db.ai_usage().await.unwrap();
        assert_eq!(
            (u[0].requests, u[0].input_tokens, u[0].output_tokens),
            (2, 15, 3)
        );
        db.put_ai_response(&new("k", "{}")).await.unwrap();
        db.add_ai_nudge("budget-pair", 0).await.unwrap();
        db.mark_ai_assisted("budget-pair", "nudge").await.unwrap();
        db.clear_ai_history().await.unwrap();
        assert!(db.ai_interviews().await.unwrap().is_empty());
        assert!(db.ai_response_by_key("k").await.unwrap().is_none());
        assert_eq!(db.ai_usage().await.unwrap().len(), 1, "the counter stays");
        assert_eq!(db.ai_nudges().await.unwrap().len(), 1, "nudge counts stay");
        assert_eq!(db.ai_assisted().await.unwrap().len(), 1, "marks stay");
    }
}
