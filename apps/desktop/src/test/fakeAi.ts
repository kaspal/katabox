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
  AiNudges,
  AiOutcome,
  AiOutput,
  AiPreview,
  AiRequest,
  AiTurn,
  AiUsage,
  AppError,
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

export function createFakeAi(opts: { config?: Partial<AiConfig>; archKey?: boolean; nudges?: Partial<AiNudges> } = {}) {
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
  };
  return { ai, methods };
}
