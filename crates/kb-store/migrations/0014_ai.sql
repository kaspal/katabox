-- user.db migration 14 (1.0.0-beta.5, ADRs 0045–0048): the AI tutor. Add-only. Released
-- migrations are never edited; add a new file. Times are INTEGER milliseconds since the Unix
-- epoch, UTC.
--
-- No API key is ever stored here: keys live in the OS keychain (ADR 0046). These rows hold only
-- validated model output, the user's own follow-up and interview words, token counts, nudge
-- counts and "assisted" marks. Nothing here changes a verdict, a submission, "solved" or a streak.

-- Tutor answers, cached per (prompt version, provider, model, code hash, problem, verdict,
-- language, feature, context): `cache_key` is the sha256 of those parts. `filtered` = 1 when the
-- spoiler filter held the answer back (it is shown only after "Show anyway").
CREATE TABLE ai_responses (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    cache_key      TEXT NOT NULL UNIQUE,
    feature        TEXT NOT NULL CHECK (feature IN ('nudge', 'why', 'explain', 'explain_editorial', 'review')),
    provider       TEXT NOT NULL,
    model          TEXT NOT NULL,
    prompt_version INTEGER NOT NULL,
    problem_id     TEXT NOT NULL,
    language       TEXT NOT NULL,
    code_hash      TEXT NOT NULL,
    verdict_ref    TEXT,
    lang           TEXT NOT NULL,
    output         TEXT NOT NULL,
    filtered       INTEGER NOT NULL DEFAULT 0 CHECK (filtered IN (0, 1)),
    input_tokens   INTEGER NOT NULL DEFAULT 0,
    output_tokens  INTEGER NOT NULL DEFAULT 0,
    created_at     INTEGER NOT NULL
) STRICT;
CREATE INDEX ai_responses_latest ON ai_responses (problem_id, feature, code_hash, created_at);

-- A "What if…" thread on one of a review's three questions: at most six turns.
CREATE TABLE ai_threads (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    response_id INTEGER NOT NULL REFERENCES ai_responses (id) ON DELETE CASCADE,
    question    INTEGER NOT NULL CHECK (question BETWEEN 0 AND 2),
    created_at  INTEGER NOT NULL,
    UNIQUE (response_id, question)
) STRICT;

CREATE TABLE ai_thread_turns (
    thread_id  INTEGER NOT NULL REFERENCES ai_threads (id) ON DELETE CASCADE,
    n          INTEGER NOT NULL CHECK (n BETWEEN 1 AND 6),
    role       TEXT NOT NULL CHECK (role IN ('user', 'ai')),
    text       TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (thread_id, n)
) STRICT;

-- AI interviews, on top of a mock interview session (ADR 0020): the same problems, locks,
-- Submit and scoring. `state` is JSON: per problem, the phase "Move on" marks. The debrief is the
-- validated output JSON.
CREATE TABLE ai_interviews (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id    INTEGER NOT NULL UNIQUE,
    provider      TEXT NOT NULL,
    model         TEXT NOT NULL,
    lang          TEXT NOT NULL,
    started_at    INTEGER NOT NULL,
    ended_at      INTEGER,
    state         TEXT NOT NULL DEFAULT '{}',
    debrief       TEXT,
    input_tokens  INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0
) STRICT;

-- Two problems of at most 40 interviewer turns, plus the candidate's answers.
CREATE TABLE ai_interview_turns (
    interview_id INTEGER NOT NULL REFERENCES ai_interviews (id) ON DELETE CASCADE,
    n            INTEGER NOT NULL CHECK (n BETWEEN 1 AND 170),
    problem_id   TEXT NOT NULL,
    role         TEXT NOT NULL CHECK (role IN ('user', 'ai')),
    phase        TEXT NOT NULL,
    text         TEXT NOT NULL,
    highlight    TEXT NOT NULL DEFAULT '[]',
    code_hash    TEXT,
    code         TEXT,
    created_at   INTEGER NOT NULL,
    PRIMARY KEY (interview_id, n)
) STRICT;

-- Tokens used so far, per provider and model (Settings › AI; per machine, never exported).
CREATE TABLE ai_usage (
    provider      TEXT NOT NULL,
    model         TEXT NOT NULL,
    requests      INTEGER NOT NULL DEFAULT 0,
    input_tokens  INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (provider, model)
) STRICT;

-- Nudges asked per problem and hint level (0 to 3 tiers unlocked): at most 3 per level.
CREATE TABLE ai_nudges (
    problem_id TEXT NOT NULL,
    tier       INTEGER NOT NULL CHECK (tier BETWEEN 0 AND 9),
    count      INTEGER NOT NULL CHECK (count BETWEEN 0 AND 3),
    PRIMARY KEY (problem_id, tier)
) STRICT;

-- Problems where the user chose "Show anyway" on an answer the spoiler filter held back. A
-- label only: it never changes "solved", streaks or reviews.
CREATE TABLE ai_assisted (
    problem_id TEXT PRIMARY KEY NOT NULL,
    feature    TEXT NOT NULL,
    marked_at  INTEGER NOT NULL
) STRICT;
