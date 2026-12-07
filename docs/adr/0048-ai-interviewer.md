# 48. The AI interviewer

Date: 2026-12-07 · Status: proposed (feat/ai-interview; builds on ADRs 0020 and 0045–0047)

## Context
A mock interview (ADR 0020) gives two never-opened problems, a wall clock and locked help, but nobody asks
questions. KataBox Arch's interviewer showed that an AI can play the interviewer. Its review also found two bugs:
- the model's sense of the phase drifted from the clock;
- there were two Submit buttons.

## Decision
- **Opt-in on top of a classic session.**
  - Setup offers **Classic** (the default) or **AI interviewer**, and only when the tutor is set up.
  - The AI interviewer is an `ai_interviews` row attached to the session (`ai_interview_attach`). Attaching makes
    no request.
  - The session's problems, timer, locks and scorecard are unchanged. With AI off nothing changes, and the
    interview tests pass unchanged.
- **The clock leads** (`kb-app/src/ai_interview.rs`, pure and unit tested):
  - **Slots:** each problem gets an equal slot of the session, and the last one runs to the deadline.
  - **Phases:** five phases on fixed boundaries of the slot: clarify 15%, approach 20%, code 45%, test 10%,
    complexity and follow-up 10%.
  - **"Move on"** only moves forward: to the next phase early, or after the last phase to the next problem. That
    problem then starts early and keeps the time it gained.
  - **The current phase** is the clock's, or the phase "Move on" reached, whichever is later.
  - The app tells the model the phase every turn. The model's own `phase` field is ignored.
- **A turn** (`ai_interview_turn`) sends:
  - the problem statement, the starter and the public tests;
  - this problem's transcript;
  - the **full current code** with numbered lines, plus which lines changed since the interviewer's last turn;
  - the verdict the candidate saw last. A Submit must belong to this session, and hidden details are dropped for
    Runs and Submits alike;
  - the clock.

  It never sends hints, the editorial, a reference, notes or the other problem. The interviewer can only point
  at lines (`highlight`), never edit or run code.
- **Consent:** "Begin" is the consent. The first turn honours the preview switch (`ai_interview_preview`), and
  later turns go out directly.
- **Limits:** at most 40 interviewer turns per problem (`ai_turn_limit`), and answers of at most 1000 characters.
- **Spoilers:** every turn passes the spoiler filter, because the problems are always locked during the session.
  - A held reply is not shown or stored. The candidate's words are stored, and the tokens are counted.
  - The UI says so, and "Continue" asks again.
- **One Submit.** The toolbar Submit is hidden on a session problem while the AI interviewer runs. The
  interviewer's tab has the session's Submit, which goes through the same judge path. The keyboard shortcut
  still submits.
- **The tutor stays locked.** `ensure_unlocked` still refuses every tutor command on the session's problems. Only
  the interviewer commands talk about them, and only for the running session's current problem.
- **The debrief** (`ai_interview_debrief`):
  - It is asked once, on a click, after the session ends, and then stored.
  - It has no preview (D-T29): the user starts it, and it carries only what the turns already sent.
  - It sends the problems, each one's final code (the session's last Submit, else the code the interviewer saw
    last, else the starter) with the verdict as the user saw it, the transcript, and validated link targets.
  - It returns:
    - per-problem phase notes;
    - a rubric of communication, problem solving, code quality, testing and complexity analysis, each 1–5;
    - strengths;
    - what to practise next.
  - The UI shows it beside the judge's scorecard, in a separate dashed box labelled as the AI's opinion that
    never changes verdicts or score.
  - **A held debrief:** a debrief that trips the spoiler filter for a still-locked problem is stored but held.
    "Show anyway" (after a confirmation) shows it and marks those problems assisted.
- **History:** Progress › History labels sessions that had an interviewer "AI interview", and shows the debrief
  inside the session's details.
- **Storage:** migration `0014_ai.sql` already has `ai_interviews` and `ai_interview_turns`. The clock lives in
  `ai_interviews.state` as JSON.

## Consequences
- An AI interview costs tokens for each turn, and every turn resends the code and the transcript. With 40 turns
  per problem the cost is bounded, and Settings shows it.
- The rubric is an opinion and can be wrong. It is labelled that way, and it never feeds the scorecard, streaks
  or "solved".
- **Not in export v3 (decision D-T27):** interview transcripts stay on this computer, and an imported session
  shows as classic. Adding them needs session matching on import and its own validation.
