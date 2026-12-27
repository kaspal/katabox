// Review my solution and "What if…" threads (ADR 0045, AI-4), on the scripted fake provider.
import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { makeReport } from "@/test/fakeApi";
import { AI_ON } from "@/test/fakeAi";
import { sameComplexity } from "@/tutor/ReviewAnswer";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const DRAFT = [
  "def two_sum(nums, target):",
  "    seen = {}",
  "    for i, n in enumerate(nums):",
  "        need = target - n",
  "        if need in seen:",
  "            return [seen[need], i]",
  "        seen[n] = i",
  "    return []",
  "",
].join("\n");

async function open(accepted: boolean) {
  const fake = setFakeApi({ lastLanguage: "python", drafts: { "two-sum:python": DRAFT }, ai: { config: { ...AI_ON, preview_skip: true } } });
  if (accepted) {
    fake.submissions.push({
      id: 99,
      problem_id: "two-sum",
      language: "python",
      verdict: "accepted",
      time_us: 1,
      memory_kb: 1,
      created_at: Date.now() - 1000,
      code: DRAFT,
      report: makeReport("accepted"),
    });
  }
  const r = renderApp("/problems/two-sum");
  await screen.findByRole("heading", { name: "Two Sum" });
  const host = await screen.findByTestId("code-editor");
  await waitFor(() => expect(host.querySelector(".cm-editor")).not.toBeNull());
  const view = EditorView.findFromDOM(host.querySelector(".cm-editor") as HTMLElement)!;
  await waitFor(() => expect(view.state.doc.toString()).toBe(DRAFT));
  return { ...r, fake, view };
}

describe("Review my solution", () => {
  useFakeApi();

  it("waits for an Accepted submission, then reviews this session's Submit", async () => {
    const { user, fake } = await open(false);
    await user.click(await screen.findByRole("tab", { name: "Tutor" }));
    const ask = await screen.findByTestId("tutor-review-ask");
    expect(ask).toBeDisabled();
    expect(screen.getByTestId("tutor-review")).toHaveTextContent("Submit an Accepted solution first.");

    fake.state.nextReport = makeReport("accepted");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(fake.api.submit).toHaveBeenCalled());
    await user.click(await screen.findByRole("tab", { name: "Tutor" }));
    await waitFor(() => expect(screen.getByTestId("tutor-review-ask")).toBeEnabled());
    await user.click(screen.getByTestId("tutor-pick-review"));
    await user.click(screen.getByTestId("tutor-review-ask"));
    const answer = await screen.findByTestId("tutor-review-answer");

    const sent = fake.ai.calls[0].request;
    expect(sent.feature).toBe("review");
    expect(sent.submission_id).toBe(fake.submissions[0].id);
    expect(sent.code).toBe(DRAFT);
    expect(sent.complexity).toBeNull();

    expect(answer).toHaveTextContent("A correct one-pass solution with a map.");
    expect(answer).toHaveTextContent("One pass over the input.");
    const issues = within(answer).getByTestId("tutor-review-issues");
    expect(issues.querySelector("[data-severity=medium]")).toHaveTextContent("Worth fixing");
    expect(issues.querySelector("[data-severity=medium]")).toHaveTextContent("Robustness");
    expect(issues.querySelector("[data-severity=low]")).toHaveTextContent("Minor");
    expect(issues.querySelector("[data-severity=high]")).toBeNull();
    expect(within(issues).getByRole("button", { name: "Show line 7 in the editor" })).toBeInTheDocument();
    const rubric = within(answer).getByTestId("tutor-review-rubric");
    expect(rubric).toHaveTextContent("AI opinion (not your verdict)");
    expect(rubric).toHaveTextContent("Readability");
    expect(rubric).toHaveTextContent("5/5");
    // Not measured: no profiler line, no disagreement.
    expect(screen.queryByTestId("tutor-review-profiler")).toBeNull();
    expect(answer).toHaveTextContent("Sort and two pointers");
    const links = within(answer).getByTestId("tutor-review-links");
    expect(within(links).getByRole("link", { name: "Hash maps" })).toHaveAttribute("href", "/learn/foundations/hash-map");
    expect(within(links).getByRole("link", { name: "The harder variant" })).toHaveAttribute("href", "/problems/longest-window");
    expect(within(answer).getAllByTestId("tutor-followup")).toHaveLength(3);
  });

  it("sets the AI's reading beside the measured estimate, and says when they disagree", async () => {
    const { user, fake } = await open(false);
    fake.state.nextReport = makeReport("accepted");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await user.click(await screen.findByRole("button", { name: "Complexity" }));
    await screen.findByText("Estimated: O(n)");
    await user.click(screen.getByRole("tab", { name: "Tutor" }));
    await waitFor(() => expect(screen.getByTestId("tutor-review-ask")).toBeEnabled());
    await user.click(screen.getByTestId("tutor-pick-review"));
    await user.click(screen.getByTestId("tutor-review-ask"));
    await screen.findByTestId("tutor-review-answer");
    expect(fake.ai.calls[0].request.complexity).toBe("linear");
    expect(screen.getByTestId("tutor-review-profiler")).toHaveTextContent("O(n)");
    expect(screen.getByTestId("tutor-review-disagree")).toHaveTextContent("The AI reads O(n^2) from the code, but the complexity estimate measured O(n)");
  });

  it("reviews the newest Accepted submission from before, and its saved review comes back", async () => {
    const { user, fake } = await open(true);
    await user.click(await screen.findByRole("tab", { name: "Tutor" }));
    await waitFor(() => expect(screen.getByTestId("tutor-review-ask")).toBeEnabled());
    await user.click(screen.getByTestId("tutor-pick-review"));
    await user.click(screen.getByTestId("tutor-review-ask"));
    await screen.findByTestId("tutor-review-answer");
    expect(fake.ai.calls[0].request).toMatchObject({ submission_id: 99, code: DRAFT });
    expect(fake.api.aiLatest).toHaveBeenCalledWith("review", "two-sum", DRAFT);
  });
});

describe("What if… threads", () => {
  useFakeApi();

  async function reviewed() {
    const r = await open(true);
    await r.user.click(await screen.findByRole("tab", { name: "Tutor" }));
    await waitFor(() => expect(screen.getByTestId("tutor-review-ask")).toBeEnabled());
    await r.user.click(screen.getByTestId("tutor-pick-review"));
    await r.user.click(screen.getByTestId("tutor-review-ask"));
    await screen.findByTestId("tutor-review-answer");
    return r;
  }

  it("holds three questions and their answers, then says the thread is full", async () => {
    const { user, fake } = await reviewed();
    const first = screen.getAllByTestId("tutor-followup")[0];
    expect(first).toHaveTextContent("What if the input were sorted?");
    await user.click(within(first).getByRole("button", { name: "Ask" }));
    for (let i = 1; i <= 3; i++) {
      await user.type(within(first).getByLabelText("Your follow-up question"), `Question ${i}`);
      await user.click(within(first).getByRole("button", { name: "Send" }));
      await within(first).findByText(`Then line 3 changes (answer ${i}).`);
    }
    const thread = within(first).getByTestId("tutor-thread");
    expect(thread.querySelectorAll("[data-role=user]")).toHaveLength(3);
    expect(thread.querySelectorAll("[data-role=ai]")).toHaveLength(3);
    expect(within(first).getByTestId("tutor-thread-full")).toHaveTextContent("This thread is full");
    expect(within(first).queryByLabelText("Your follow-up question")).toBeNull();
    expect(fake.ai.followups[0]).toMatchObject({ question: 0, text: "Question 1", request: { feature: "review", code: DRAFT, submission_id: 99 } });
  });

  it("turns follow-ups off once the code changes (the review is stale)", async () => {
    const { user, view, fake } = await reviewed();
    act(() => view.dispatch({ changes: { from: view.state.doc.length, insert: "# changed\n" } }));
    await screen.findByTestId("tutor-review-stale");
    const first = screen.getAllByTestId("tutor-followup")[0];
    await user.click(within(first).getByRole("button", { name: "Ask" }));
    expect(within(first).getByTestId("tutor-thread-stale")).toHaveTextContent("Your code changed since this review");
    expect(within(first).queryByLabelText("Your follow-up question")).toBeNull();
    expect(fake.api.aiFollowup).not.toHaveBeenCalled();
  });
});

describe("Complexity comparison", () => {
  it("treats spellings of the same class as equal", () => {
    expect(sameComplexity("O(n)", "linear")).toBe(true);
    expect(sameComplexity("O(N log N)", "linearithmic")).toBe(true);
    expect(sameComplexity("O(n^2)", "quadratic")).toBe(true);
    expect(sameComplexity("O(n**2)", "quadratic")).toBe(true);
    expect(sameComplexity("O(n^2)", "linear")).toBe(false);
  });
});
