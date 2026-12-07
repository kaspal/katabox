//! The AI interviewer (ADR 0048) on top of a mock interview (ADR 0020).
//!
//! The session stays a classic one: its problems, timer, locks and scorecard are untouched. An
//! `ai_interviews` row attached to it adds the interviewer:
//! - **The clock leads.** Each problem has a slot of the session (the last one runs to the
//!   deadline) and five phases at 15/20/45/10/10 % of the slot, on fixed boundaries. "Move on"
//!   only moves forward: to the next phase early, or after the last phase to the next problem
//!   (which then starts early and keeps the time it gained).
//! - **Each turn** sends the problem, this problem's transcript, the full current code, what
//!   changed, the verdict the candidate saw (hidden tests redacted) and the clock. Never hints,
//!   the editorial, a reference or another problem. At most 40 interviewer turns per problem.
//! - **The spoiler filter** runs on every turn: a held turn is not shown or stored (the
//!   candidate's words are), and its tokens still count.
//! - **The debrief** comes after the session ends: phase notes, a rubric (an opinion, shown
//!   apart from the judge's results), strengths and validated links. A held debrief shows only
//!   after "Show anyway", which marks the still-locked problems assisted.
//!
//! The interviewer never changes a verdict, score, streak or "solved". Tutor commands stay
//! locked for the session's problems (`ensure_unlocked`): only these commands talk about them.

use kb_core::{Language, Report};
use kb_store::{AiInterviewUpdate, NewAiInterviewTurn, SessionRow, UiLang};
use kb_tutor::contract::{AiOutput, Ctx, DebriefOut, InterviewTurnOut, LineRange, Phase, caps};
use kb_tutor::payload::{
    self, CodeView, DebriefProblem, InterviewState, LinkCatalogue, PayloadInput, ProblemText,
    PublicTest, Source, Turn,
};
use kb_tutor::{Feature, TutorError, price, run, spoiler};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::ai::{
    AI_LANGS, AiCut, AiPreview, MAX_CODE_BYTES, MAX_CODE_LINES, ai_error, cap_value, code_language,
    invalid, question_ok, tokens,
};
use crate::{App, AppError, AppErrorCode, Result};

/// The most rows an interview's transcript may hold (the table's CHECK allows 170).
const MAX_ROWS: usize = 168;

// --- The clock (pure) -------------------------------------------------------------------

/// One problem's place in the interview, as stored in `ai_interviews.state`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Slot {
    pub problem_id: String,
    /// When the interviewer began it (UTC ms); None until it is the current problem.
    pub started_at: Option<i64>,
    /// "Move on" pushed the phase at least this far.
    pub moved_to: Option<Phase>,
    /// The language of the code the interviewer last saw.
    pub language: Option<Language>,
}

/// `ai_interviews.state`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Clock {
    pub current: usize,
    pub slots: Vec<Slot>,
    /// The debrief is stored but held back by the spoiler filter.
    #[serde(default)]
    pub debrief_held: bool,
}

fn rank(p: Phase) -> usize {
    Phase::ALL.iter().position(|x| *x == p).unwrap_or(0)
}

/// Cumulative end of each phase, in percent of the slot: 15, 35, 80, 90, 100.
fn cumulative(p: Phase) -> i64 {
    Phase::ALL
        .iter()
        .take(rank(p) + 1)
        .map(|x| i64::from(x.percent()))
        .sum()
}

impl Clock {
    pub fn new(problems: &[String], started_at: i64) -> Clock {
        Clock {
            current: 0,
            slots: problems
                .iter()
                .enumerate()
                .map(|(i, id)| Slot {
                    problem_id: id.clone(),
                    started_at: (i == 0).then_some(started_at),
                    moved_to: None,
                    language: None,
                })
                .collect(),
            debrief_held: false,
        }
    }

    /// When problem `i`'s slot ends: equal shares of the session, the last one at the deadline.
    pub fn slot_end(&self, s: &SessionRow, i: usize) -> i64 {
        let n = self.slots.len().max(1) as i64;
        let deadline = s.started_at + s.duration_s * 1000;
        if i + 1 >= self.slots.len() {
            deadline
        } else {
            s.started_at + (i as i64 + 1) * s.duration_s * 1000 / n
        }
    }

    /// Moves to the next problem when the current slot's time is up.
    pub fn advance(&mut self, s: &SessionRow, now: i64) {
        while self.current + 1 < self.slots.len() && now >= self.slot_end(s, self.current) {
            let end = self.slot_end(s, self.current);
            self.current += 1;
            let slot = &mut self.slots[self.current];
            slot.started_at = Some(slot.started_at.unwrap_or(end).min(end));
        }
    }

    /// Problem `i`'s phase at `now`: the clock's, or further if "Move on" said so.
    pub fn phase(&self, s: &SessionRow, i: usize, now: i64) -> Phase {
        let slot = &self.slots[i];
        let Some(start) = slot.started_at else {
            return Phase::Clarify;
        };
        let len = (self.slot_end(s, i) - start).max(1);
        let pct = ((now - start).max(0) * 100) / len;
        let by_clock = Phase::ALL
            .into_iter()
            .find(|p| pct < cumulative(*p))
            .unwrap_or(Phase::Complexity);
        match slot.moved_to {
            Some(m) if rank(m) > rank(by_clock) => m,
            _ => by_clock,
        }
    }

    /// When problem `i`'s phase `p` ends on the clock.
    pub fn phase_end(&self, s: &SessionRow, i: usize, p: Phase) -> i64 {
        let end = self.slot_end(s, i);
        let start = self.slots[i].started_at.unwrap_or(end);
        start + (end - start) * cumulative(p) / 100
    }

    /// "Move on": the next phase, or after the last phase the next problem.
    pub fn move_on(&mut self, s: &SessionRow, now: i64) -> std::result::Result<(), &'static str> {
        self.advance(s, now);
        let i = self.current;
        match self.phase(s, i, now).next() {
            Some(next) => {
                self.slots[i].moved_to = Some(next);
                Ok(())
            }
            None if i + 1 < self.slots.len() => {
                self.current += 1;
                self.slots[self.current].started_at = Some(now);
                Ok(())
            }
            None => Err("this is the last phase of the last problem: end the interview"),
        }
    }
}

// --- Types the UI sees ------------------------------------------------------------------

/// One problem of an AI interview.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiInterviewProblem {
    pub problem_id: String,
    /// UTC ms; None until the interviewer reaches it.
    pub started_at: Option<i64>,
    pub ends_at: i64,
    pub phase: Phase,
    pub phase_ends_at: i64,
    /// Interviewer turns used (at most 40).
    pub turns_used: u32,
}

/// One line of the transcript.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiInterviewTurn {
    pub n: i64,
    pub ai: bool,
    pub problem_id: String,
    pub phase: Phase,
    /// The candidate's words, or what the interviewer said.
    pub text: String,
    /// Lines the interviewer pointed at (in the code it saw then).
    pub highlight: Vec<LineRange>,
    /// The interviewer thinks this problem's interview is over.
    pub done: bool,
    pub created_at: i64,
}

/// An AI interview: the clock, the transcript and, after the session, the debrief.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiInterviewView {
    pub id: i64,
    pub session_id: i64,
    pub provider: String,
    pub model: String,
    /// The session is still running.
    pub running: bool,
    /// Index of the current problem.
    pub current: u32,
    pub problems: Vec<AiInterviewProblem>,
    pub turns: Vec<AiInterviewTurn>,
    pub debrief: Option<DebriefOut>,
    /// The debrief was held back by the spoiler filter ("Show anyway" reveals it).
    pub debrief_held: bool,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub cost_usd: Option<f64>,
}

/// What the last interviewer request did.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiInterviewOutcome {
    pub view: AiInterviewView,
    /// The interviewer's reply was held back by the spoiler filter.
    pub held: Option<AiCut>,
}

/// One interviewer turn: the candidate's words (none for "Begin" or "Continue"), the editor's
/// code and the verdict the candidate saw last.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiInterviewTurnRequest {
    pub problem_id: String,
    pub language: Language,
    pub script_mode: bool,
    pub code: String,
    /// The answer language: en, es or pt-BR.
    pub lang: String,
    pub content_lang: UiLang,
    pub text: Option<String>,
    /// A Submit of this session (read from user.db).
    pub submission_id: Option<i64>,
    /// A Run's report, as the Results pane has it. Hidden details are dropped in Rust.
    pub run: Option<Report>,
}

/// A turn's payload, before sending.
struct PreparedTurn {
    input: PayloadInput,
    ctx: Ctx,
    session: SessionRow,
    row: kb_store::AiInterviewRow,
    clock: Clock,
    phase: Phase,
    text: Option<String>,
    language: Language,
}

fn parse_phase(s: Option<&str>) -> Phase {
    s.and_then(Phase::parse).unwrap_or(Phase::Clarify)
}

fn no_interview() -> AppError {
    AppError::new(
        AppErrorCode::NotFound,
        "no mock interview with an AI interviewer is running",
    )
}

impl App {
    fn clock_of(row: &kb_store::AiInterviewRow, s: &SessionRow) -> Clock {
        serde_json::from_str::<Clock>(&row.state)
            .ok()
            .filter(|c| {
                c.slots.len() == s.problem_ids.len()
                    && c.current < c.slots.len()
                    && c.slots
                        .iter()
                        .zip(&s.problem_ids)
                        .all(|(a, b)| &a.problem_id == b)
            })
            .unwrap_or_else(|| Clock::new(&s.problem_ids, s.started_at))
    }

    async fn save_clock(&self, id: i64, clock: &Clock) -> Result<()> {
        let state = serde_json::to_string(clock)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        self.store
            .user
            .update_ai_interview(
                id,
                &AiInterviewUpdate {
                    state: Some(&state),
                    ..Default::default()
                },
            )
            .await?;
        Ok(())
    }

    fn interview_turn_view(t: &kb_store::AiTurnRow) -> AiInterviewTurn {
        let mut v = AiInterviewTurn {
            n: t.n,
            ai: t.role == "ai",
            problem_id: t.problem_id.clone().unwrap_or_default(),
            phase: parse_phase(t.phase.as_deref()),
            text: t.text.clone(),
            highlight: Vec::new(),
            done: false,
            created_at: t.created_at,
        };
        if v.ai {
            match serde_json::from_str::<InterviewTurnOut>(&t.text) {
                Ok(o) => {
                    v.text = o.say;
                    v.highlight = o.highlight;
                    v.done = o.done;
                }
                Err(_) => v.text = String::new(),
            }
        }
        v
    }

    async fn interview_view(
        &self,
        row: &kb_store::AiInterviewRow,
        s: &SessionRow,
        running: bool,
    ) -> Result<AiInterviewView> {
        let now = self.now_ms();
        let mut clock = Self::clock_of(row, s);
        if running {
            clock.advance(s, now);
        }
        let turns: Vec<AiInterviewTurn> = self
            .store
            .user
            .ai_interview_turns(row.id)
            .await?
            .iter()
            .map(Self::interview_turn_view)
            .collect();
        let problems = clock
            .slots
            .iter()
            .enumerate()
            .map(|(i, slot)| {
                let phase = clock.phase(s, i, now);
                AiInterviewProblem {
                    problem_id: slot.problem_id.clone(),
                    started_at: slot.started_at,
                    ends_at: clock.slot_end(s, i),
                    phase,
                    phase_ends_at: clock.phase_end(s, i, phase),
                    turns_used: u32::try_from(
                        turns
                            .iter()
                            .filter(|t| t.ai && t.problem_id == slot.problem_id)
                            .count(),
                    )
                    .unwrap_or(u32::MAX),
                }
            })
            .collect();
        let debrief = if clock.debrief_held {
            None
        } else {
            row.debrief
                .as_deref()
                .and_then(|d| serde_json::from_str::<DebriefOut>(d).ok())
        };
        Ok(AiInterviewView {
            id: row.id,
            session_id: row.session_id,
            provider: row.provider.clone(),
            model: row.model.clone(),
            running,
            current: u32::try_from(clock.current).unwrap_or(0),
            problems,
            turns,
            debrief,
            debrief_held: clock.debrief_held,
            input_tokens: row.input_tokens,
            output_tokens: row.output_tokens,
            cost_usd: price::cost(
                &row.model,
                crate::ai::unsigned(row.input_tokens),
                crate::ai::unsigned(row.output_tokens),
            ),
        })
    }

    /// The running session and its interviewer, if it has one.
    async fn running_ai_interview(&self) -> Result<Option<(SessionRow, kb_store::AiInterviewRow)>> {
        let Some(s) = self.running_session().await? else {
            return Ok(None);
        };
        Ok(self
            .store
            .user
            .ai_interview_for_session(s.id)
            .await?
            .map(|r| (s, r)))
    }

    /// Adds the AI interviewer to the session that just started (setup's "AI interviewer").
    /// Makes no request; "Begin" sends the first turn. Idempotent.
    pub async fn ai_interview_attach(&self, lang: String) -> Result<AiInterviewView> {
        if !AI_LANGS.contains(&lang.as_str()) {
            return Err(invalid("unknown answer language"));
        }
        let s = self
            .running_session()
            .await?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, "no mock interview is running"))?;
        if let Some(row) = self.store.user.ai_interview_for_session(s.id).await? {
            return self.interview_view(&row, &s, true).await;
        }
        // Configured (a key is needed only to send).
        let (_, provider, model) = self.ai_provider(false).await?;
        let id = self
            .store
            .user
            .create_ai_interview(s.id, &provider, &model, &lang, self.now_ms())
            .await?;
        let clock = Clock::new(&s.problem_ids, s.started_at);
        self.save_clock(id, &clock).await?;
        let row = self
            .store
            .user
            .ai_interview(id)
            .await?
            .ok_or_else(no_interview)?;
        self.interview_view(&row, &s, true).await
    }

    /// The running AI interview, if any.
    pub async fn ai_interview_current(&self) -> Result<Option<AiInterviewView>> {
        match self.running_ai_interview().await? {
            Some((s, row)) => Ok(Some(self.interview_view(&row, &s, true).await?)),
            None => Ok(None),
        }
    }

    /// A past (or running) session's AI interview, if it had one.
    pub async fn ai_interview_for_session(
        &self,
        session_id: i64,
    ) -> Result<Option<AiInterviewView>> {
        let Some(row) = self.store.user.ai_interview_for_session(session_id).await? else {
            return Ok(None);
        };
        let running = self.running_session().await?;
        let s = match &running {
            Some(s) if s.id == session_id => s.clone(),
            _ => self
                .store
                .user
                .sessions()
                .await?
                .into_iter()
                .find(|s| s.id == session_id)
                .ok_or_else(no_interview)?,
        };
        let is_running = running.is_some_and(|r| r.id == session_id);
        Ok(Some(self.interview_view(&row, &s, is_running).await?))
    }

    /// The sessions that had an AI interviewer (History labels them).
    pub async fn ai_interview_sessions(&self) -> Result<Vec<i64>> {
        Ok(self
            .store
            .user
            .ai_interviews()
            .await?
            .iter()
            .map(|r| r.session_id)
            .collect())
    }

    /// "Move on": the next phase, or the next problem after the last phase.
    pub async fn ai_interview_move_on(&self) -> Result<AiInterviewView> {
        let (s, row) = self
            .running_ai_interview()
            .await?
            .ok_or_else(no_interview)?;
        let mut clock = Self::clock_of(&row, &s);
        clock.move_on(&s, self.now_ms()).map_err(invalid)?;
        self.save_clock(row.id, &clock).await?;
        let row = self
            .store
            .user
            .ai_interview(row.id)
            .await?
            .ok_or_else(no_interview)?;
        self.interview_view(&row, &s, true).await
    }

    /// Gathers one turn's inputs from trusted sources and checks the interview's rules.
    async fn prepare_turn(&self, req: &AiInterviewTurnRequest) -> Result<PreparedTurn> {
        if !AI_LANGS.contains(&req.lang.as_str()) {
            return Err(invalid("unknown answer language"));
        }
        let (session, row) = self
            .running_ai_interview()
            .await?
            .ok_or_else(no_interview)?;
        let now = self.now_ms();
        let mut clock = Self::clock_of(&row, &session);
        clock.advance(&session, now);
        let i = clock.current;
        let id = req.problem_id.as_str();
        if clock.slots[i].problem_id != id {
            return Err(invalid("the interviewer is on the other problem"));
        }
        if !session.languages.contains(&req.language) {
            return Err(invalid("that language is not part of this interview"));
        }
        if req.script_mode && req.language != Language::TypeScript {
            return Err(invalid("the JavaScript mode is for the TypeScript entry"));
        }
        let text = match req.text.as_deref().map(str::trim) {
            Some(t) if !question_ok(t) => {
                return Err(invalid("the answer is empty, too long or not text"));
            }
            Some(t) => Some(t.to_string()),
            None => None,
        };
        if req.code.len() > MAX_CODE_BYTES || req.code.lines().count() > MAX_CODE_LINES {
            return Err(invalid("the code is too large to send"));
        }
        let stored = self.store.user.ai_interview_turns(row.id).await?;
        let mine: Vec<&kb_store::AiTurnRow> = stored
            .iter()
            .filter(|t| t.problem_id.as_deref() == Some(id))
            .collect();
        let asked = mine.iter().filter(|t| t.role == "ai").count();
        if asked >= caps::INTERVIEW_TURNS || stored.len() + 2 > MAX_ROWS {
            return Err(AppError::new(
                AppErrorCode::AiTurnLimit,
                "the interviewer has asked all its questions on this problem",
            ));
        }

        let view = self.store.content.get_problem(id, req.content_lang).await?;
        // The verdict as the candidate saw it: a Submit of this session, or a Run.
        let verdict = match (req.submission_id, &req.run) {
            (Some(sub_id), _) => {
                let sub = self.store.user.get_submission(sub_id).await?;
                if sub.summary.problem_id != id || sub.summary.created_at < session.started_at {
                    return Err(invalid("that submission is not part of this interview"));
                }
                let mut report: Report = serde_json::from_value(sub.report).map_err(|e| {
                    AppError::new(AppErrorCode::Store, format!("submission report: {e}"))
                })?;
                report.redact_hidden();
                Some(Self::verdict_view(
                    "submission",
                    &report,
                    &view.public_tests,
                ))
            }
            (None, Some(run)) => {
                let mut report = run.clone();
                report.redact_hidden();
                Some(Self::verdict_view("run", &report, &view.public_tests))
            }
            (None, None) => None,
        };
        let starter = self.get_stub(id, req.language).await?;
        let code = CodeView {
            language: code_language(req.language, req.script_mode),
            code: req.code.clone(),
        };
        let problem = ProblemText {
            problem_id: id.into(),
            title: view.title.clone(),
            statement: view.statement.clone(),
            mode: serde_json::to_value(view.mode)
                .ok()
                .and_then(|v| v.as_str().map(str::to_owned))
                .unwrap_or_else(|| "function".into()),
            starter,
            source: match &view.pack {
                Some(p) => Source::Pack(p.clone()),
                None => Source::App,
            },
        };
        let phase = clock.phase(&session, i, now);
        let previous_code = mine
            .iter()
            .rev()
            .find(|t| t.role == "ai")
            .and_then(|t| t.code.clone());
        let mut thread: Vec<Turn> = mine
            .iter()
            .map(|t| Turn {
                ai: t.role == "ai",
                text: t.text.clone(),
            })
            .collect();
        if let Some(t) = &text {
            thread.push(Turn {
                ai: false,
                text: t.clone(),
            });
        }
        let ctx = Ctx {
            lines: code.lines(),
            ..Default::default()
        };
        let mut input = PayloadInput::new(Feature::InterviewTurn, &req.lang, problem, code);
        // No hints, no editorial, no reference: the session locks them (ADR 0020).
        input.public_tests = view
            .public_tests
            .iter()
            .map(|t| PublicTest {
                index: t.index,
                input: cap_value(&Value::Object(t.input.clone())),
                expected: cap_value(&t.output),
            })
            .collect();
        input.verdict = verdict;
        input.thread = thread;
        input.interview = Some(InterviewState {
            problem_no: u32::try_from(i + 1).unwrap_or(1),
            problems: u32::try_from(clock.slots.len()).unwrap_or(1),
            phase,
            phase_left_s: (clock.phase_end(&session, i, phase) - now) / 1000,
            problem_left_s: (clock.slot_end(&session, i) - now) / 1000,
            turns_used: asked,
            previous_code,
        });
        Ok(PreparedTurn {
            input,
            ctx,
            session,
            row,
            clock,
            phase,
            text,
            language: req.language,
        })
    }

    /// Exactly what the next interviewer turn would send ("Begin" shows it when previews are
    /// on). Makes no request.
    pub async fn ai_interview_preview(&self, req: AiInterviewTurnRequest) -> Result<AiPreview> {
        let p = self.prepare_turn(&req).await?;
        let (prov, provider, model) = self.ai_provider(false).await?;
        let built = payload::build(&p.input);
        let body = prov.encode(&built.request);
        let est = payload::estimate_tokens(&body);
        let max_out = built.request.max_tokens;
        Ok(AiPreview {
            feature: Feature::InterviewTurn,
            endpoint: kb_tutor::http::display_endpoint(&prov.endpoint()),
            est_input_tokens: u32::try_from(est).unwrap_or(u32::MAX),
            max_output_tokens: max_out,
            est_cost_usd: if provider == "anthropic" {
                price::cost(&model, est, max_out.into())
            } else {
                None
            },
            provider,
            model,
            body,
            cached: false,
            unlocked: false,
        })
    }

    /// One interviewer turn. Only the user starts this ("Begin", "Send", "Continue").
    pub async fn ai_interview_turn(
        &self,
        req: AiInterviewTurnRequest,
        request_id: u32,
    ) -> Result<AiInterviewOutcome> {
        let p = self.prepare_turn(&req).await?;
        let (prov, provider, model) = self.ai_provider(true).await?;
        let built = payload::build(&p.input);
        let cancel = self.begin(request_id)?;
        let result = run::complete_validated(prov.as_ref(), &built.request, &p.ctx, cancel).await;
        self.end(request_id);
        let done = result.map_err(ai_error)?;
        let (input_tokens, output_tokens) = (
            tokens(done.usage.input_tokens),
            tokens(done.usage.output_tokens),
        );
        self.store
            .user
            .add_ai_usage(&provider, &model, input_tokens, output_tokens)
            .await?;
        let AiOutput::InterviewTurn(out) = done.output else {
            return Err(ai_error(TutorError::InvalidOutput {
                reason: "not an interview turn".into(),
            }));
        };
        // The session's problems are locked: every turn passes the spoiler filter.
        let id = p.input.problem.problem_id.clone();
        let sources = self.store.content.spoiler_solutions(&id).await?;
        let solutions = spoiler::Solutions::new(sources.iter().map(String::as_str));
        let cut = spoiler::check(
            &[out.say.as_str()],
            p.language == Language::Sql,
            &solutions,
            &p.input.code.code,
        )
        .map(|c| match c {
            spoiler::Cut::CodeBlock { .. } => AiCut::CodeBlock,
            spoiler::Cut::Similar { .. } => AiCut::Similar,
        });

        let phase = p.phase.id();
        let code_hash = p.input.code.hash();
        if let Some(t) = &p.text {
            self.store
                .user
                .push_ai_interview_turn(
                    p.row.id,
                    &NewAiInterviewTurn {
                        problem_id: &id,
                        role: "user",
                        phase,
                        text: t,
                        highlight: "[]",
                        code_hash: Some(&code_hash),
                        code: Some(&p.input.code.code),
                    },
                )
                .await?;
        }
        if cut.is_none() {
            let text = serde_json::to_string(&out)
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
            let highlight = serde_json::to_string(&out.highlight)
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
            self.store
                .user
                .push_ai_interview_turn(
                    p.row.id,
                    &NewAiInterviewTurn {
                        problem_id: &id,
                        role: "ai",
                        phase,
                        text: &text,
                        highlight: &highlight,
                        code_hash: Some(&code_hash),
                        code: Some(&p.input.code.code),
                    },
                )
                .await?;
        }
        let mut clock = p.clock;
        clock.slots[clock.current].language = Some(p.language);
        let state = serde_json::to_string(&clock)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        self.store
            .user
            .update_ai_interview(
                p.row.id,
                &AiInterviewUpdate {
                    state: Some(&state),
                    add_input_tokens: input_tokens,
                    add_output_tokens: output_tokens,
                    ..Default::default()
                },
            )
            .await?;
        let row = self
            .store
            .user
            .ai_interview(p.row.id)
            .await?
            .ok_or_else(no_interview)?;
        let running = self
            .running_session()
            .await?
            .is_some_and(|r| r.id == p.session.id);
        Ok(AiInterviewOutcome {
            view: self.interview_view(&row, &p.session, running).await?,
            held: cut,
        })
    }

    /// The code and verdict a debrief describes for one problem: the session's last Submit, or
    /// the code the interviewer saw last, or the starter.
    async fn debrief_problem(
        &self,
        s: &SessionRow,
        ended: i64,
        slot: &Slot,
        turns: &[kb_store::AiTurnRow],
        lang: UiLang,
    ) -> Result<(DebriefProblem, bool)> {
        let id = slot.problem_id.as_str();
        let view = self.store.content.get_problem(id, lang).await?;
        let subs = self.store.user.list_submissions(id).await?;
        let last = subs
            .iter()
            .filter(|x| x.created_at >= s.started_at && x.created_at <= ended)
            .max_by_key(|x| (x.created_at, x.id));
        let fallback = slot
            .language
            .or_else(|| s.languages.first().copied())
            .unwrap_or(Language::Python);
        let (code, language, verdict) = match last {
            Some(x) => {
                let sub = self.store.user.get_submission(x.id).await?;
                (sub.code, x.language, x.verdict.code().to_string())
            }
            None => {
                let seen = turns
                    .iter()
                    .rev()
                    .find(|t| t.problem_id.as_deref() == Some(id) && t.code.is_some())
                    .and_then(|t| t.code.clone());
                let code = match seen {
                    Some(c) => c,
                    None => self.get_stub(id, fallback).await?,
                };
                (code, fallback, "not_submitted".to_string())
            }
        };
        let starter = self.get_stub(id, language).await.unwrap_or_default();
        let problem = ProblemText {
            problem_id: id.into(),
            title: view.title.clone(),
            statement: view.statement.clone(),
            mode: serde_json::to_value(view.mode)
                .ok()
                .and_then(|v| v.as_str().map(str::to_owned))
                .unwrap_or_else(|| "function".into()),
            starter,
            source: match &view.pack {
                Some(p) => Source::Pack(p.clone()),
                None => Source::App,
            },
        };
        let unlocked = self.problem_unlocked(id).await?;
        Ok((
            DebriefProblem {
                problem,
                code: CodeView {
                    language: code_language(language, false),
                    code,
                },
                verdict,
            },
            unlocked,
        ))
    }

    /// The debrief after the session: asked once, then stored. Only the user starts this.
    pub async fn ai_interview_debrief(
        &self,
        session_id: i64,
        content_lang: UiLang,
        request_id: u32,
    ) -> Result<AiInterviewView> {
        if self
            .running_session()
            .await?
            .is_some_and(|r| r.id == session_id)
        {
            return Err(invalid("the debrief comes after the interview ends"));
        }
        let row = self
            .store
            .user
            .ai_interview_for_session(session_id)
            .await?
            .ok_or_else(no_interview)?;
        let s = self
            .store
            .user
            .sessions()
            .await?
            .into_iter()
            .find(|s| s.id == session_id)
            .ok_or_else(no_interview)?;
        if row.debrief.is_some() {
            return self.interview_view(&row, &s, false).await;
        }
        let ended = s.ended_at.unwrap_or_else(|| self.now_ms());
        let mut clock = Self::clock_of(&row, &s);
        let turns = self.store.user.ai_interview_turns(row.id).await?;
        let mut problems = Vec::new();
        let mut locked = Vec::new();
        let mut links = LinkCatalogue::default();
        for slot in &clock.slots {
            let (d, unlocked) = self
                .debrief_problem(&s, ended, slot, &turns, content_lang)
                .await?;
            if !unlocked {
                locked.push((
                    slot.problem_id.clone(),
                    d.code.code.clone(),
                    d.code.language == "sql",
                ));
            }
            let view = self
                .store
                .content
                .get_problem(&slot.problem_id, content_lang)
                .await?;
            let l = self.link_catalogue(&view, content_lang).await?;
            links.learn.extend(l.learn);
            links.patterns.extend(l.patterns);
            links.problems.extend(l.problems);
            problems.push(d);
        }
        links.learn.sort();
        links.learn.dedup();
        links.patterns.sort();
        links.patterns.dedup();
        links.problems.sort();
        links.problems.dedup();
        let first = problems
            .first()
            .cloned()
            .ok_or_else(|| invalid("the interview has no problems"))?;
        let ctx = Ctx {
            lines: u32::MAX,
            learn: links.learn.iter().map(|(id, _)| id.clone()).collect(),
            patterns: links.patterns.iter().cloned().collect(),
            problems: links.problems.iter().map(|(id, _)| id.clone()).collect(),
            interview_problems: s.problem_ids.clone(),
            ..Default::default()
        };
        let mut input = PayloadInput::new(Feature::Debrief, &row.lang, first.problem, first.code);
        input.debrief = problems;
        input.thread = turns
            .iter()
            .map(|t| Turn {
                ai: t.role == "ai",
                text: t.text.clone(),
            })
            .collect();
        input.links = links;
        let (prov, provider, model) = self.ai_provider(true).await?;
        let built = payload::build(&input);
        let cancel = self.begin(request_id)?;
        let result = run::complete_validated(prov.as_ref(), &built.request, &ctx, cancel).await;
        self.end(request_id);
        let done = result.map_err(ai_error)?;
        let (input_tokens, output_tokens) = (
            tokens(done.usage.input_tokens),
            tokens(done.usage.output_tokens),
        );
        self.store
            .user
            .add_ai_usage(&provider, &model, input_tokens, output_tokens)
            .await?;
        let AiOutput::Debrief(out) = &done.output else {
            return Err(ai_error(TutorError::InvalidOutput {
                reason: "not a debrief".into(),
            }));
        };
        // Problems still locked after the session: the debrief passes the spoiler filter.
        let texts = done.output.texts();
        let mut held = false;
        for (id, own, sql) in &locked {
            let sources = self.store.content.spoiler_solutions(id).await?;
            let solutions = spoiler::Solutions::new(sources.iter().map(String::as_str));
            if spoiler::check(&texts, *sql, &solutions, own).is_some() {
                held = true;
            }
        }
        clock.debrief_held = held;
        let state = serde_json::to_string(&clock)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let debrief = serde_json::to_string(out)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        self.store
            .user
            .update_ai_interview(
                row.id,
                &AiInterviewUpdate {
                    state: Some(&state),
                    ended_at: Some(ended),
                    debrief: Some(&debrief),
                    add_input_tokens: input_tokens,
                    add_output_tokens: output_tokens,
                },
            )
            .await?;
        let row = self
            .store
            .user
            .ai_interview(row.id)
            .await?
            .ok_or_else(no_interview)?;
        self.interview_view(&row, &s, false).await
    }

    /// "Show anyway" for a held debrief (after the UI's confirmation): shows it and marks the
    /// session's still-locked problems assisted. Never changes solved, streaks or verdicts.
    pub async fn ai_interview_show_debrief(&self, session_id: i64) -> Result<AiInterviewView> {
        let row = self
            .store
            .user
            .ai_interview_for_session(session_id)
            .await?
            .ok_or_else(no_interview)?;
        let s = self
            .store
            .user
            .sessions()
            .await?
            .into_iter()
            .find(|s| s.id == session_id)
            .ok_or_else(no_interview)?;
        let mut clock = Self::clock_of(&row, &s);
        if clock.debrief_held {
            for id in &s.problem_ids {
                if !self.problem_unlocked(id).await? {
                    self.store
                        .user
                        .mark_ai_assisted(id, Feature::Debrief.id())
                        .await?;
                }
            }
            clock.debrief_held = false;
            self.save_clock(row.id, &clock).await?;
        }
        let row = self
            .store
            .user
            .ai_interview(row.id)
            .await?
            .ok_or_else(no_interview)?;
        self.interview_view(&row, &s, false).await
    }
}

#[cfg(test)]
#[path = "ai_interview_tests.rs"]
mod app_tests;

#[cfg(test)]
mod tests {
    use super::*;

    const MIN: i64 = 60_000;

    fn session(minutes: i64) -> SessionRow {
        SessionRow {
            id: 1,
            started_at: 1_000_000,
            duration_s: minutes * 60,
            problem_ids: vec!["a".into(), "b".into()],
            languages: vec![Language::Python],
            mix: "easy+medium".into(),
            ended_at: None,
            results: None,
        }
    }

    #[test]
    fn the_clock_splits_a_45_minute_session_into_phases() {
        let s = session(45);
        let c = Clock::new(&s.problem_ids, s.started_at);
        let t0 = s.started_at;
        // 22.5 minutes per problem: clarify 15 % (3.375 min), approach to 35 %, code to 80 %.
        assert_eq!(c.slot_end(&s, 0), t0 + 45 * MIN / 2);
        assert_eq!(c.slot_end(&s, 1), t0 + 45 * MIN);
        assert_eq!(c.phase(&s, 0, t0), Phase::Clarify);
        assert_eq!(c.phase(&s, 0, t0 + 3 * MIN), Phase::Clarify);
        assert_eq!(c.phase(&s, 0, t0 + 4 * MIN), Phase::Approach);
        assert_eq!(c.phase(&s, 0, t0 + 8 * MIN), Phase::Code);
        assert_eq!(c.phase(&s, 0, t0 + 18 * MIN + 30_000), Phase::Test);
        assert_eq!(c.phase(&s, 0, t0 + 21 * MIN), Phase::Complexity);
        assert_eq!(
            c.phase_end(&s, 0, Phase::Clarify),
            t0 + 45 * MIN / 2 * 15 / 100
        );
        // Problem b has not started.
        assert_eq!(c.phase(&s, 1, t0), Phase::Clarify);
        assert_eq!(c.slots[1].started_at, None);
    }

    #[test]
    fn the_clock_advances_to_the_next_problem_on_time() {
        let s = session(30);
        let mut c = Clock::new(&s.problem_ids, s.started_at);
        c.advance(&s, s.started_at + 14 * MIN);
        assert_eq!(c.current, 0);
        c.advance(&s, s.started_at + 16 * MIN);
        assert_eq!(c.current, 1);
        assert_eq!(c.slots[1].started_at, Some(s.started_at + 15 * MIN));
        // The last problem never advances further.
        c.advance(&s, s.started_at + 99 * MIN);
        assert_eq!(c.current, 1);
    }

    #[test]
    fn move_on_goes_forward_only_and_the_clock_still_leads() {
        let s = session(60);
        let t0 = s.started_at;
        let mut c = Clock::new(&s.problem_ids, t0);
        c.move_on(&s, t0 + MIN).unwrap();
        assert_eq!(c.phase(&s, 0, t0 + MIN), Phase::Approach);
        c.move_on(&s, t0 + 2 * MIN).unwrap();
        assert_eq!(c.phase(&s, 0, t0 + 2 * MIN), Phase::Code);
        // The clock passing the mark wins: test at 80 % of 30 minutes.
        assert_eq!(c.phase(&s, 0, t0 + 25 * MIN), Phase::Test);
        c.move_on(&s, t0 + 25 * MIN).unwrap();
        assert_eq!(c.phase(&s, 0, t0 + 25 * MIN), Phase::Complexity);
        // After the last phase: the next problem starts now and keeps the time it gained.
        c.move_on(&s, t0 + 26 * MIN).unwrap();
        assert_eq!(c.current, 1);
        assert_eq!(c.slots[1].started_at, Some(t0 + 26 * MIN));
        assert_eq!(c.phase(&s, 1, t0 + 26 * MIN), Phase::Clarify);
        assert_eq!(c.slot_end(&s, 1), t0 + 60 * MIN);
        // Last phase of the last problem: nothing to move on to.
        let mut end = c.clone();
        end.slots[1].moved_to = Some(Phase::Complexity);
        assert!(end.move_on(&s, t0 + 27 * MIN).is_err());
    }

    #[test]
    fn the_stored_state_round_trips() {
        let s = session(45);
        let mut c = Clock::new(&s.problem_ids, s.started_at);
        c.move_on(&s, s.started_at + MIN).unwrap();
        c.slots[0].language = Some(Language::Rust);
        let json = serde_json::to_string(&c).unwrap();
        assert_eq!(serde_json::from_str::<Clock>(&json).unwrap(), c);
        // Older state without the debrief flag.
        let v: Value = serde_json::json!({"current": 0, "slots": []});
        assert!(!serde_json::from_value::<Clock>(v).unwrap().debrief_held);
    }
}
