// The Tutor tab (ADR 0045, AI-2): every state the plan names, on the scripted fake provider.
// Nothing here reaches a network; the fake API answers in-process.
import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import type { AppError, InterviewView } from "@/bindings";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { makeReport } from "@/test/fakeApi";
import { AI_ON, NUDGE_OUT, outcome } from "@/test/fakeAi";
import { unnamed } from "@/test/a11y";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

async function openTutor(path = "/problems/two-sum") {
  const r = renderApp(path);
  await screen.findByRole("heading", { name: "Two Sum" });
  await waitFor(() => expect(document.querySelector("[data-testid=code-editor] .cm-editor")).not.toBeNull());
  await r.user.click(await screen.findByRole("tab", { name: "Tutor" }));
  return r;
}

const on = (extra: Partial<typeof AI_ON> = {}) => ({ config: { ...AI_ON, ...extra } });
const err = (code: string, message = code) => ({ code, message }) as AppError;

describe("Tutor tab: off and locked", () => {
  useFakeApi();

  it("is off by default and links to Settings › AI tutor", async () => {
    const fake = setFakeApi({ lastLanguage: "python" });
    const { user, history } = await openTutor();
    const setup = await screen.findByTestId("tutor-setup");
    expect(setup).toHaveTextContent("The AI tutor is off.");
    expect(fake.api.aiPreview).not.toHaveBeenCalled();
    expect(fake.api.aiLatest).not.toHaveBeenCalled();
    await user.click(within(setup).getByRole("link", { name: /Set up the tutor/ }));
    await waitFor(() => expect(history.location.pathname).toBe("/settings"));
    expect(await screen.findByText("What is sent, and to whom")).toBeInTheDocument();
  });

  it("is locked during a mock interview on this problem", async () => {
    const now = Date.now();
    const interview: InterviewView = {
      id: 1,
      started_at: now - 60_000,
      ends_at: now + 30 * 60_000,
      duration_s: 2700,
      remaining_s: 1800,
      mix: "medium+hard",
      languages: ["python"],
      problems: [
        { id: "valid-brackets", title: "Valid Brackets", difficulty: "medium", pattern: "stack", rank: 2, mode: "function", tags: [], status: null, fix: false, pack: null },
      ],
    };
    const fake = setFakeApi({ lastLanguage: "python", interview, ai: on() });
    const r = renderApp("/problems/valid-brackets");
    await screen.findByTestId("interview-locked").catch(() => null);
    await r.user.click(await screen.findByRole("tab", { name: "Tutor" }));
    expect(await screen.findByTestId("tutor-locked")).toHaveTextContent("The tutor is off during a mock interview.");
    expect(screen.queryByTestId("tutor-nudge-ask")).toBeNull();
    expect(fake.api.aiNudgesLeft).not.toHaveBeenCalled();
  });
});

describe("Tutor tab: Give me a nudge", () => {
  useFakeApi();

  it("previews first; Cancel sends nothing; Send shows the nudge with its lines", async () => {
    const draft = ["def two_sum(nums, target):", "    seen = {}", "    for i, n in enumerate(nums):", "    return []", ""].join("\n");
    const fake = setFakeApi({ lastLanguage: "python", ai: on(), drafts: { "two-sum:python": draft } });
    const { user } = await openTutor();
    await user.click(await screen.findByTestId("tutor-nudge-ask"));
    const dialog = await screen.findByRole("dialog", { name: "Send this to the AI?" });
    expect(within(dialog).getByTestId("tutor-preview-endpoint")).toHaveTextContent("POST https://api.anthropic.com/v1/messages");
    expect(within(dialog).getByTestId("tutor-preview-tokens")).toHaveTextContent("about 1,200 tokens in, up to 800 out");
    expect(within(dialog).getByText(/Hidden tests are never sent/)).toBeInTheDocument();
    expect(unnamed(dialog)).toEqual([]);

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fake.api.aiRun).not.toHaveBeenCalled();

    await user.click(screen.getByTestId("tutor-nudge-ask"));
    await user.click(await screen.findByRole("button", { name: "Send" }));
    const answer = await screen.findByTestId("tutor-nudge-answer");
    expect(answer).toHaveTextContent("partner after storing it");
    expect(answer).toHaveTextContent("What happens when the partner is the number itself?");
    expect(within(answer).getByRole("button", { name: "Show lines 3–4 in the editor" })).toBeInTheDocument();
    expect(answer).toHaveTextContent("claude-sonnet-5-5 · 1,200 in / 180 out tokens");
    expect(fake.api.aiRun).toHaveBeenCalledTimes(1);
    expect(fake.ai.calls[0].request).toMatchObject({ feature: "nudge", problem_id: "two-sum", language: "python", run: null });
    // The answer highlights its lines in the editor.
    await waitFor(() => expect(document.querySelectorAll(".cm-tutor-line")).toHaveLength(2));
    expect(await screen.findByTestId("tutor-nudges-left")).toHaveTextContent("2 nudges left at this hint level.");
  });

  it("shows loading with a Cancel that ends the request", async () => {
    const fake = setFakeApi({ lastLanguage: "python", ai: on({ preview_skip: true }) });
    let open!: () => void;
    fake.ai.gate = new Promise((r) => (open = r));
    const { user } = await openTutor();
    await user.click(await screen.findByTestId("tutor-nudge-ask"));
    expect(await screen.findByTestId("tutor-loading")).toHaveTextContent("Waiting for the answer…");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("tutor-nudge-ask")).toBeDisabled();
    await user.click(screen.getByTestId("tutor-cancel"));
    await waitFor(() => expect(screen.queryByTestId("tutor-loading")).toBeNull());
    expect(fake.api.aiCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("tutor-error")).toBeNull();
    expect(screen.getByTestId("tutor-nudge-ask")).toBeEnabled();
    act(() => open());
  });

  it("stops at 3 nudges per hint level and suggests the next hint", async () => {
    const fake = setFakeApi({ lastLanguage: "python", ai: { ...on(), nudges: { level: 0, used: 3, left: 0 } } });
    const { user } = await openTutor();
    expect(await screen.findByText("No nudges left at this level. Try hint 1.")).toBeInTheDocument();
    expect(screen.getByTestId("tutor-nudge-ask")).toBeDisabled();
    await user.click(screen.getByTestId("tutor-open-hints"));
    expect(screen.getByRole("tab", { name: "Hints" })).toHaveAttribute("aria-selected", "true");
    expect(fake.api.aiPreview).not.toHaveBeenCalled();
  });

  it("with every hint open and no nudges left, says so without a hint link", async () => {
    setFakeApi({ lastLanguage: "python", ai: { ...on(), nudges: { level: 3, used: 3, left: 0 } } });
    await openTutor();
    expect(await screen.findByText("No nudges left. Reread the hints or the statement.")).toBeInTheDocument();
    expect(screen.queryByTestId("tutor-open-hints")).toBeNull();
  });

  it("shows a saved answer as cached; Ask again sends a forced request", async () => {
    const fake = setFakeApi({ lastLanguage: "python", ai: on({ preview_skip: true }) });
    fake.ai.latest.set("nudge:two-sum", outcome(NUDGE_OUT, { response_id: 7 }));
    const { user } = await openTutor();
    const answer = await screen.findByTestId("tutor-nudge-answer");
    expect(answer).toHaveTextContent("saved answer");
    expect(fake.api.aiRun).not.toHaveBeenCalled();
    await user.click(within(answer).getByRole("button", { name: "Ask again" }));
    await waitFor(() => expect(fake.api.aiRun).toHaveBeenCalledTimes(1));
    expect(fake.ai.calls[0].force).toBe(true);
    await waitFor(() => expect(screen.getByTestId("tutor-nudge-answer")).not.toHaveTextContent("saved answer"));
  });

  it("holds back a spoiler; Show anyway asks first, then shows it", async () => {
    const fake = setFakeApi({ lastLanguage: "python", ai: on({ preview_skip: true }) });
    fake.ai.next = outcome(null, { filtered: "code_block", response_id: 1 });
    const { user } = await openTutor();
    await user.click(await screen.findByTestId("tutor-nudge-ask"));
    const held = await screen.findByTestId("tutor-held");
    expect(held).toHaveTextContent("looks like a solution, so it was held back");
    expect(screen.queryByTestId("tutor-nudge-answer")).toBeNull();
    await user.click(within(held).getByTestId("tutor-show-anyway"));
    const confirm = await screen.findByRole("dialog", { name: "Show the held-back answer?" });
    expect(confirm).toHaveTextContent("marked as solved with help");
    await user.click(within(confirm).getByRole("button", { name: "Show it" }));
    expect(await screen.findByTestId("tutor-nudge-answer")).toHaveTextContent("partner after storing it");
    expect(fake.api.aiShowAnyway).toHaveBeenCalledWith(1);
  });

  it("says when the answer went stale because the code changed", async () => {
    const fake = setFakeApi({ lastLanguage: "python", ai: on({ preview_skip: true }) });
    const { user } = await openTutor();
    await user.click(await screen.findByTestId("tutor-nudge-ask"));
    await screen.findByTestId("tutor-nudge-answer");
    const { EditorView } = await import("@codemirror/view");
    const v = EditorView.findFromDOM(document.querySelector("[data-testid=code-editor] .cm-editor") as HTMLElement)!;
    act(() => v.dispatch({ changes: { from: v.state.doc.length, insert: "\n# more\n" } }));
    await waitFor(() => expect(screen.getByTestId("tutor-nudge-answer")).toHaveTextContent("your code changed since"));
    expect(fake.api.aiRun).toHaveBeenCalledTimes(1);
  });
});

describe("Tutor tab: errors", () => {
  useFakeApi();

  const cases: { code: string; message?: string; text: RegExp; settings: boolean; retry: boolean; extra?: RegExp }[] = [
    { code: "ai_no_key", text: /No API key is saved/, settings: true, retry: false },
    { code: "ai_bad_key", text: /refused the API key/, settings: true, retry: false },
    { code: "ai_bad_request", text: /Check the model name/, settings: true, retry: false },
    { code: "ai_url_not_allowed", text: /Use https/, settings: true, retry: false },
    { code: "ai_keychain", text: /keychain could not/, settings: true, retry: false },
    { code: "ai_rate_limited", message: "12", text: /rate limit/, settings: false, retry: true, extra: /try again in 12 seconds/i },
    { code: "ai_server", text: /provider had a problem/, settings: false, retry: true },
    { code: "ai_timeout", text: /took too long/, settings: false, retry: true },
    { code: "ai_unreachable", text: /Could not reach the AI provider/, settings: false, retry: true },
    { code: "ai_unreachable_local", text: /server on this computer is not running/, settings: false, retry: true },
    { code: "ai_invalid_output", text: /could not be read/, settings: false, retry: true, extra: /larger model/ },
    { code: "ai_nudge_limit", text: /No nudges left/, settings: false, retry: false },
  ];

  it.each(cases)("$code: its text and next step", async ({ code, message, text, settings, retry, extra }) => {
    const fake = setFakeApi({ lastLanguage: "python", ai: on({ preview_skip: true }) });
    fake.ai.next = err(code, message);
    const { user } = await openTutor();
    await user.click(await screen.findByTestId("tutor-nudge-ask"));
    const box = await screen.findByTestId("tutor-error");
    expect(box).toHaveAttribute("data-code", code);
    expect(box).toHaveTextContent(text);
    if (extra) expect(box).toHaveTextContent(extra);
    expect(within(box).queryByRole("link", { name: /Open Settings/ }) !== null).toBe(settings);
    expect(within(box).queryByRole("button", { name: /Try again/ }) !== null).toBe(retry);
    if (retry) {
      await user.click(within(box).getByRole("button", { name: /Try again/ }));
      expect(await screen.findByTestId("tutor-nudge-answer")).toBeInTheDocument();
    }
  });
});

describe("Tutor tab: Why is this failing?", () => {
  useFakeApi();

  it("is off until a non-Accepted result, then sends the Run's report and shows the suspects", async () => {
    const fake = setFakeApi({ lastLanguage: "python", ai: on({ preview_skip: true }) });
    fake.state.nextReport = makeReport("wrong_answer");
    const { user } = await openTutor();
    const ask = await screen.findByTestId("tutor-why-ask");
    expect(ask).toBeDisabled();
    expect(screen.getByTestId("tutor-why")).toHaveTextContent("Run or submit first");
    await user.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByTestId("first-failure");
    await user.click(screen.getByRole("tab", { name: "Tutor" }));
    await waitFor(() => expect(screen.getByTestId("tutor-why-ask")).toBeEnabled());
    await user.click(screen.getByTestId("tutor-pick-why"));
    await user.click(screen.getByTestId("tutor-why-ask"));
    const answer = await screen.findByTestId("tutor-why-answer");
    const suspects = within(answer).getByRole("list", { name: "Lines to look at" });
    expect(within(suspects).getAllByRole("listitem")).toHaveLength(2);
    expect(within(suspects).getByRole("button", { name: "Show lines 5–6 in the editor" })).toBeInTheDocument();
    expect(within(suspects).getByRole("button", { name: "Show line 3 in the editor" })).toHaveTextContent("Line 3");
    expect(answer).toHaveTextContent("Which should come first: the lookup or the store?");
    const sent = fake.ai.calls[0].request;
    expect(sent.feature).toBe("why");
    expect(sent.run?.verdict).toBe("wrong_answer");
    expect(sent.submission_id).toBeNull();
  });

  it("stays off after an Accepted run", async () => {
    const fake = setFakeApi({ lastLanguage: "python", ai: on({ preview_skip: true }) });
    fake.state.nextReport = makeReport("accepted");
    const { user } = await openTutor();
    await user.click(screen.getByRole("button", { name: "Run" }));
    await user.click(await screen.findByRole("tab", { name: "Tutor" }));
    expect(await screen.findByTestId("tutor-why-ask")).toBeDisabled();
  });
});

describe("Tutor tab: accessibility", () => {
  useFakeApi();

  it("names every control and reaches the ask button from the keyboard", async () => {
    setFakeApi({ lastLanguage: "python", ai: on() });
    const { user } = await openTutor();
    const panel = await screen.findByTestId("tutor-panel");
    await screen.findByTestId("tutor-nudges-left");
    expect(unnamed(panel)).toEqual([]);
    expect(screen.getByTestId("tutor-note")).toHaveTextContent("it can be wrong");
    screen.getByRole("tab", { name: "Tutor" }).focus();
    let reached = false;
    for (let i = 0; i < 12 && !reached; i++) {
      await user.tab();
      reached = document.activeElement === screen.getByTestId("tutor-nudge-ask");
    }
    expect(reached).toBe(true);
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("dialog", { name: "Send this to the AI?" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("Settings › AI tutor", () => {
  useFakeApi();

  it("is off by default with the privacy note and the billing line", async () => {
    renderApp("/settings?section=tutor");
    expect(await screen.findByText("What is sent, and to whom")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Off" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/your code/)).toBeInTheDocument();
    expect(screen.getByText(/never its input or output/)).toBeInTheDocument();
    expect(screen.getByText(/separately from any Claude subscription/)).toBeInTheDocument();
  });

  it("turns Anthropic on and stores a key that is never shown again", async () => {
    const fake = setFakeApi();
    const { user } = renderApp("/settings?section=tutor");
    await user.click(await screen.findByRole("radio", { name: "Anthropic" }));
    await waitFor(() => expect(fake.api.setAiConfig).toHaveBeenCalledWith(expect.objectContaining({ provider: "anthropic" })));
    await user.click(await screen.findByRole("button", { name: "Set key" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("API key"), "sk-ant-test");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.api.setAiKey).toHaveBeenCalledWith("sk-ant-test"));
    expect(await screen.findByText("Stored in your system keychain")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("sk-ant-test");
    expect(screen.getByRole("button", { name: "Replace key" })).toBeInTheDocument();
  });

  it("offers Arch's key only when Arch has one", async () => {
    const without = setFakeApi({ ai: { config: { ...AI_ON, has_key: false } } });
    const first = renderApp("/settings?section=tutor");
    await screen.findByRole("button", { name: "Set key" });
    await waitFor(() => expect(without.api.aiArchKeyStatus).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Use the key saved in KataBox Arch" })).toBeNull();
    first.unmount();

    const withArch = setFakeApi({ ai: { config: { ...AI_ON, has_key: false }, archKey: true } });
    const { user } = renderApp("/settings?section=tutor");
    await user.click(await screen.findByRole("button", { name: "Use the key saved in KataBox Arch" }));
    await waitFor(() => expect(withArch.api.useArchKey).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Stored in your system keychain")).toBeInTheDocument();
  });

  it("tests the connection and clears the history on request", async () => {
    const fake = setFakeApi({ ai: on() });
    const { user } = renderApp("/settings?section=tutor");
    await user.click(await screen.findByRole("button", { name: "Test connection" }));
    expect(await screen.findByText("Connected to https://api.anthropic.com: 1 model available.")).toBeInTheDocument();
    const ask = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    await user.click(screen.getByRole("button", { name: "Clear AI history" }));
    expect(fake.api.clearAiHistory).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Clear AI history" }));
    await waitFor(() => expect(fake.api.clearAiHistory).toHaveBeenCalledTimes(1));
    expect(ask).toHaveBeenCalledWith(expect.stringContaining("Your key, the token counter, nudge counts and \"With help\" marks stay"));
    expect(await screen.findByText("Tutor history cleared.")).toBeInTheDocument();
    ask.mockRestore();
  });
});
