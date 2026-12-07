// The AI tutor's half of the fake API (ADR 0045): a scripted provider for UI tests. Nothing
// here touches the network; tests set `ai.next` (an outcome or an AppError) and `ai.gate` (to
// hold a request in its loading state) and read `ai.calls` to see what was asked.
import { vi } from "vitest";
import type {
  AiAssisted,
  AiConfig,
  AiConfigInput,
  AiFeature,
  AiFollowupRequest,
  AiInterviewTurnRequest,
  AiInterviewView,
  AiNudges,
  AiOutcome,
  AiOutput,
  AiPreview,
  AiRequest,
  AiTurn,
  AiUsage,
  AppError,
  DebriefOut,
  InterviewView,
} from "@/bindings";

export const AI_OFF: AiConfig = {
  provider: null,
  model: "claude-sonnet-5-5",
  base_url: null,
  connect_timeout_s: 10,
  total_timeout_s: 90,
  preview_skip: false,
  has_key: false,
  keychain_available: true,
  fake: null,
  fake_scenarios: ["ok", "filtered", "invalid", "rate_limited"],
  models: [
    { id: "claude-sonnet-5-5", hint: "balanced", input_usd: 3, output_usd: 15 },
    { id: "claude-haiku-5-5", hint: "cheapest", input_usd: 1, output_usd: 5 },
    { id: "claude-opus-5-5", hint: "deepest", input_usd: 5, output_usd: 25 },
  ],
  servers: [
    { id: "ollama", base_url: "http://localhost:11434/v1" },
    { id: "lm-studio", base_url: "http://localhost:1234/v1" },
    { id: "openai", base_url: "https://api.openai.com/v1" },
  ],
};

/** A configured Anthropic tutor with a key in the keychain. */
export const AI_ON: AiConfig = { ...AI_OFF, provider: "anthropic", has_key: true };

export const NUDGE_OUT: AiOutput = {
  feature: "nudge",
  output: {
    nudge: "You look up each number's partner after storing it.",
    question: "What happens when the partner is the number itself?",
    lines: [{ from: 3, to: 4 }],
  },
};

export const WHY_OUT: AiOutput = {
  feature: "why",
  output: {
    explanation: "The loop stores the current index before it checks for the complement.",
    suspects: [
      { lines: { from: 3, to: 3 }, why: "The store happens first." },
      { lines: { from: 5, to: 6 }, why: "The check can find the same index." },
    ],
    question: "Which should come first: the lookup or the store?",
  },
};

/** Steps over the 8-line test draft; line 8 never runs in the fake debugger's trace. */
export const EXPLAIN_OUT: AiOutput = {
  feature: "explain",
  output: {
    overview: "The code looks up each number's partner in a map of the numbers seen so far.",
    steps: [
      { text: "The function takes the numbers and the target.", lines: { from: 1, to: 1 } },
      { text: "`seen` maps each number to its index.", lines: { from: 2, to: 2 } },
      { text: "The loop stores the number, then looks for its partner.", lines: { from: 6, to: 7 } },
      { text: "No pair: an empty list.", lines: { from: 8, to: 8 } },
    ],
  },
};

export const EDITORIAL_OUT: AiOutput = {
  feature: "explain_editorial",
  output: {
    answer: ['A map answers "have I seen the partner?" in constant time:', "", "```python", "if need in seen:", "    return [seen[need], i]", "```"].join("\n"),
  },
};

/** A review that reads O(n²) from the code (the fake profiler measures O(n)). */
export const REVIEW_OUT: AiOutput = {
  feature: "review",
  output: {
    summary: "A correct one-pass solution with a map.",
    strengths: ["One pass over the input.", "Clear names."],
    issues: [
      { title: "Index stored first", detail: "Storing before the lookup is fine here, but fragile.", severity: "medium", category: "robustness", lines: [{ from: 7, to: 7 }] },
      { title: "Type hints", detail: "Add the return type.", severity: "low", category: "idiom" },
    ],
    complexity: { time: "O(n^2)", space: "O(n)", note: "One map of at most n entries." },
    rubric: {
      complexity: { score: 4, why: "Linear time." },
      readability: { score: 5, why: "Short and clear." },
      robustness: { score: 3, why: "Relies on one pair existing." },
      idiom: { score: 4, why: "Uses enumerate." },
    },
    alternatives: [{ title: "Sort and two pointers", detail: "O(n log n) time, O(1) extra space after sorting indices." }],
    links: [
      { text: "Hash maps", target: { type: "learn", subject: "foundations", topic: "hash-map" } },
      { text: "The harder variant", target: { type: "problem", id: "longest-window" } },
    ],
    followups: ["What if the input were sorted?", "What if the numbers arrived as a stream?", "What if memory were tight?"],
  },
};

let created = 1_700_000_000_000;

export function outcome(output: AiOutput | null, extra: Partial<AiOutcome> = {}): AiOutcome {
  return {
    response_id: 1,
    cached: false,
    output,
    filtered: null,
    provider: "anthropic",
    model: "claude-sonnet-5-5",
    input_tokens: 1200,
    output_tokens: 180,
    cost_usd: 0.0063,
    created_at: created++,
    code_hash: "0".repeat(64),
    ...extra,
  };
}

const OUTPUT: Partial<Record<AiFeature, AiOutput>> = {
  nudge: NUDGE_OUT,
  why: WHY_OUT,
  explain: EXPLAIN_OUT,
  explain_editorial: EDITORIAL_OUT,
  review: REVIEW_OUT,
};

/** "Explain a selection" answers with one step inside the selection, like the real contract. */
function scripted(request: AiRequest): AiOutput | null {
  const out = OUTPUT[request.feature] ?? null;
  if (out?.feature === "explain" && request.selection) {
    return { feature: "explain", output: { overview: "Just these lines.", steps: [{ text: "They store the number.", lines: request.selection }] } };
  }
  return out;
}

export const DEBRIEF_OUT: DebriefOut = {
  problems: [
    { problem_id: "valid-brackets", phases: [{ phase: "approach", note: "Reached a stack idea quickly." }] },
    { problem_id: "merge-meetings", phases: [{ phase: "test", note: "Tested only the given example." }] },
  ],
  rubric: {
    communication: { score: 4, why: "Explained each step." },
    problem_solving: { score: 3, why: "Needed a nudge on sorting." },
    code_quality: { score: 4, why: "Clear names." },
    testing: { score: 2, why: "Few edge cases." },
    complexity_analysis: { score: 3, why: "Time right, space missed." },
  },
  strengths: ["Asked about empty input first."],
  practise: [{ text: "Sorting intervals", target: { type: "pattern", id: "intervals" } }],
};

const INTERVIEWER_SAYS = [
  "Before any code: what are the inputs, and what happens on an empty string?",
  "How would you approach it?",
  "Go ahead and code it.",
];

/** `session`: the fake's running mock interview, for the AI interviewer. */
export function createFakeAi(
  opts: { config?: Partial<AiConfig>; archKey?: boolean; nudges?: Partial<AiNudges> } = {},
  session: () => InterviewView | null = () => null,
) {
  const ai = {
    config: { ...AI_OFF, ...opts.config } as AiConfig,
    archKey: opts.archKey ?? false,
    /** The next aiRun answer; null: the feature's scripted output. */
    next: null as AiOutcome | AppError | null,
    /** Held until resolved: keeps aiRun (and the preview) loading. */
    gate: null as Promise<void> | null,
    nudges: { level: 0, used: 0, left: 3, hint_tiers: 3, ...opts.nudges } as AiNudges,
    usage: [] as AiUsage[],
    assisted: [] as AiAssisted[],
    latest: new Map<string, AiOutcome>(),
    calls: [] as { request: AiRequest; force: boolean }[],
    /** "What if…" threads by `response:question`, and the code each review was about. */
    threads: new Map<string, AiTurn[]>(),
    reviewed: new Map<number, string>(),
    followups: [] as AiFollowupRequest[],
    cancelled: [] as number[],
    key: null as string | null,
    /** The running AI interview, past ones by session id, and the turns asked. */
    interview: null as AiInterviewView | null,
    interviews: new Map<number, AiInterviewView>(),
    interviewTurns: [] as AiInterviewTurnRequest[],
    /** The next interviewer reply is held back by the spoiler filter. */
    interviewHeld: false,
  };
  let nextResponse = 1;
  const isError = (x: AiOutcome | AppError): x is AppError => "code" in x;
  const cancels = new Map<number, (e: AppError) => void>();

  const methods = {
    aiConfig: vi.fn(async () => ai.config),
    setAiConfig: vi.fn(async (input: AiConfigInput) => {
      ai.config = { ...ai.config, ...input };
      return ai.config;
    }),
    setAiFake: vi.fn(async (scenario: string | null) => {
      ai.config = { ...ai.config, fake: scenario };
      return ai.config;
    }),
    setAiKey: vi.fn(async (key: string) => {
      ai.key = key;
      ai.config = { ...ai.config, has_key: true };
      return ai.config;
    }),
    removeAiKey: vi.fn(async () => {
      ai.key = null;
      ai.config = { ...ai.config, has_key: false };
      return ai.config;
    }),
    aiArchKeyStatus: vi.fn(async () => ai.archKey),
    useArchKey: vi.fn(async () => {
      ai.config = { ...ai.config, has_key: true };
      return ai.config;
    }),
    resetAiPreviews: vi.fn(async () => {
      ai.config = { ...ai.config, preview_skip: false };
      return ai.config;
    }),
    testAiConnection: vi.fn(async () => ({ endpoint: "https://api.anthropic.com", models: ["claude-sonnet-5-5"] })),
    aiPreview: vi.fn(async (request: AiRequest): Promise<AiPreview> => {
      if (ai.next && isError(ai.next) && ai.next.code.startsWith("ai_not")) throw ai.next;
      return {
        feature: request.feature,
        provider: ai.config.provider ?? "fake",
        model: ai.config.model,
        endpoint: "https://api.anthropic.com/v1/messages",
        body: JSON.stringify({ model: ai.config.model, messages: [{ role: "user", content: request.code }] }, null, 2),
        est_input_tokens: 1200,
        max_output_tokens: 800,
        est_cost_usd: 0.0156,
        cached: ai.latest.has(`${request.feature}:${request.problem_id}`),
        unlocked: false,
      };
    }),
    aiRun: vi.fn(async (request: AiRequest, requestId: number, force: boolean): Promise<AiOutcome> => {
      ai.calls.push({ request, force });
      if (ai.gate) {
        const gate = ai.gate;
        await new Promise<void>((resolve, reject) => {
          cancels.set(requestId, reject);
          void gate.then(() => resolve());
        });
        cancels.delete(requestId);
      }
      const next = ai.next;
      ai.next = null;
      if (next && isError(next)) throw next;
      const out = next ?? outcome(scripted(request));
      const answer = { ...out, response_id: nextResponse++ };
      if (request.feature === "review") ai.reviewed.set(answer.response_id, request.code);
      ai.latest.set(`${request.feature}:${request.problem_id}`, answer);
      if (request.feature === "nudge" && answer.output) {
        ai.nudges = { ...ai.nudges, used: ai.nudges.used + 1, left: Math.max(0, ai.nudges.left - 1) };
      }
      return answer;
    }),
    aiCancel: vi.fn(async (requestId: number) => {
      ai.cancelled.push(requestId);
      cancels.get(requestId)?.({ code: "ai_cancelled", message: "cancelled" } as AppError);
      return null;
    }),
    aiLatest: vi.fn(async (feature: AiFeature, problemId: string) => {
      const o = ai.latest.get(`${feature}:${problemId}`);
      return o ? { ...o, cached: true } : null;
    }),
    aiShowAnyway: vi.fn(async (responseId: number): Promise<AiOutcome> => {
      const o = [...ai.latest.values()].find((x) => x.response_id === responseId) ?? outcome(NUDGE_OUT);
      ai.assisted.push({ problem_id: "two-sum", feature: "nudge", marked_at: Date.now() });
      return { ...o, filtered: null, output: o.output ?? NUDGE_OUT };
    }),
    aiThread: vi.fn(async (responseId: number, question: number): Promise<AiTurn[]> => ai.threads.get(`${responseId}:${question}`) ?? []),
    aiFollowup: vi.fn(async (f: AiFollowupRequest): Promise<AiTurn> => {
      ai.followups.push(f);
      // Like Rust: the request must carry the reviewed code, and a thread holds six turns.
      if (ai.reviewed.get(f.response_id) !== f.request.code) throw { code: "invalid_input", message: "the code changed since the review" };
      const key = `${f.response_id}:${f.question}`;
      const turns = ai.threads.get(key) ?? [];
      if (turns.length + 2 > 6) throw { code: "invalid_input", message: "this thread is full" };
      const answer: AiTurn = { ai: true, text: `Then line 3 changes (answer ${turns.length / 2 + 1}).`, lines: [{ from: 3, to: 3 }], created_at: Date.now() };
      ai.threads.set(key, [...turns, { ai: false, text: f.text, lines: [], created_at: Date.now() }, answer]);
      return answer;
    }),
    aiUsage: vi.fn(async () => ai.usage),
    clearAiHistory: vi.fn(async () => {
      ai.latest.clear();
      ai.assisted = [];
      return null;
    }),
    aiAssisted: vi.fn(async () => ai.assisted),
    aiNudgesLeft: vi.fn(async () => ai.nudges),
    // The AI interviewer (ADR 0048), mimicking Rust's rules loosely.
    aiInterviewAttach: vi.fn(async (): Promise<AiInterviewView> => {
      const s = session();
      if (!s) throw { code: "not_found", message: "no mock interview is running" };
      if (ai.config.provider === null && ai.config.fake === null) throw { code: "ai_not_configured", message: "off" };
      const slot = (s.ends_at - s.started_at) / s.problems.length;
      ai.interview = {
        id: s.id,
        session_id: s.id,
        provider: ai.config.provider ?? "fake",
        model: ai.config.model,
        running: true,
        current: 0,
        problems: s.problems.map((p, i) => ({
          problem_id: p.id,
          started_at: i === 0 ? s.started_at : null,
          ends_at: s.started_at + slot * (i + 1),
          phase: "clarify",
          phase_ends_at: s.started_at + slot * 0.15,
          turns_used: 0,
        })),
        turns: [],
        debrief: null,
        debrief_held: false,
        input_tokens: 0,
        output_tokens: 0,
        cost_usd: null,
      };
      ai.interviews.set(s.id, ai.interview);
      return ai.interview;
    }),
    aiInterviewCurrent: vi.fn(async () => (session() ? ai.interview : null)),
    aiInterviewForSession: vi.fn(async (sessionId: number) => ai.interviews.get(sessionId) ?? null),
    aiInterviewSessions: vi.fn(async () => [...ai.interviews.keys()]),
    aiInterviewMoveOn: vi.fn(async (): Promise<AiInterviewView> => {
      const v = ai.interview;
      if (!v) throw { code: "not_found", message: "no interview" };
      const order = ["clarify", "approach", "code", "test", "complexity"] as const;
      const p = v.problems[v.current];
      const i = order.indexOf(p.phase);
      ai.interview =
        i < order.length - 1
          ? { ...v, problems: v.problems.map((x, k) => (k === v.current ? { ...x, phase: order[i + 1] } : x)) }
          : { ...v, current: v.current + 1, problems: v.problems.map((x, k) => (k === v.current + 1 ? { ...x, started_at: Date.now() } : x)) };
      ai.interviews.set(v.session_id, ai.interview);
      return ai.interview;
    }),
    aiInterviewPreview: vi.fn(async (request: AiInterviewTurnRequest): Promise<AiPreview> => ({
      feature: "interview_turn",
      provider: ai.config.provider ?? "fake",
      model: ai.config.model,
      endpoint: "https://api.anthropic.com/v1/messages",
      body: JSON.stringify({ messages: [{ role: "user", content: request.code }] }, null, 2),
      est_input_tokens: 900,
      max_output_tokens: 600,
      est_cost_usd: 0.008,
      cached: false,
      unlocked: false,
    })),
    aiInterviewTurn: vi.fn(async (request: AiInterviewTurnRequest) => {
      ai.interviewTurns.push(request);
      const v = ai.interview;
      if (!v) throw { code: "not_found", message: "no interview" };
      if (v.problems[v.current].problem_id !== request.problem_id) throw { code: "invalid_input", message: "the interviewer is on the other problem" };
      const next = ai.next;
      ai.next = null;
      if (next && isError(next)) throw next;
      const held = ai.interviewHeld;
      ai.interviewHeld = false;
      const p = v.problems[v.current];
      const turns = [...v.turns];
      const now = Date.now();
      if (request.text) turns.push({ n: turns.length + 1, ai: false, problem_id: p.problem_id, phase: p.phase, text: request.text, highlight: [], done: false, created_at: now });
      if (!held) {
        turns.push({
          n: turns.length + 1,
          ai: true,
          problem_id: p.problem_id,
          phase: p.phase,
          text: INTERVIEWER_SAYS[Math.min(p.turns_used, INTERVIEWER_SAYS.length - 1)],
          highlight: p.turns_used === 1 ? [{ from: 1, to: 2 }] : [],
          done: false,
          created_at: now,
        });
      }
      ai.interview = {
        ...v,
        turns,
        input_tokens: v.input_tokens + 900,
        output_tokens: v.output_tokens + 60,
        problems: v.problems.map((x, k) => (k === v.current && !held ? { ...x, turns_used: x.turns_used + 1 } : x)),
      };
      ai.interviews.set(v.session_id, ai.interview);
      return { view: ai.interview, held: held ? ("similar" as const) : null };
    }),
    aiInterviewDebrief: vi.fn(async (sessionId: number): Promise<AiInterviewView> => {
      const v = ai.interviews.get(sessionId);
      if (!v) throw { code: "not_found", message: "no interview" };
      const next = ai.next;
      ai.next = null;
      if (next && isError(next)) throw next;
      const done = { ...v, running: false, debrief: DEBRIEF_OUT };
      ai.interviews.set(sessionId, done);
      return done;
    }),
    aiInterviewShowDebrief: vi.fn(async (sessionId: number): Promise<AiInterviewView> => {
      const v = ai.interviews.get(sessionId)!;
      const shown = { ...v, debrief_held: false, debrief: DEBRIEF_OUT };
      ai.interviews.set(sessionId, shown);
      return shown;
    }),
  };
  return { ai, methods };
}
