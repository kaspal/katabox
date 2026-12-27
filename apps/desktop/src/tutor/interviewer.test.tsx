// The AI interviewer (ADR 0048, AI-5) on the scripted fake: setup only offers it when the tutor
// is set up; Begin honours the preview; the clock-led phase, Move on, the one Submit, held
// replies, and the debrief beside the scorecard (and in History).
import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import type { InterviewView } from "@/bindings";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { AI_ON } from "@/test/fakeAi";
import { vi } from "vitest";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

function running(): InterviewView {
  const now = Date.now();
  return {
    id: 7,
    started_at: now - 30_000,
    ends_at: now + 45 * 60_000,
    duration_s: 2700,
    remaining_s: 2700,
    mix: "easy+medium",
    languages: ["python"],
    problems: [
      { id: "valid-brackets", title: "Valid Brackets", difficulty: "easy", pattern: "stack", rank: 2, mode: "function", tags: [], status: null, fix: false, pack: null },
      { id: "merge-meetings", title: "Merge Meetings", difficulty: "medium", pattern: "intervals", rank: 4, mode: "function", tags: [], status: null, fix: false, pack: null },
    ],
  };
}

async function editor() {
  await waitFor(() => expect(document.querySelector("[data-testid=code-editor] .cm-editor")).not.toBeNull());
  return EditorView.findFromDOM(document.querySelector("[data-testid=code-editor] .cm-editor") as HTMLElement)!;
}

describe("AI interviewer setup", () => {
  useFakeApi();

  it("is not offered while the tutor is off: setup stays classic", async () => {
    const fake = setFakeApi();
    const { user } = renderApp("/interview");
    const setup = await screen.findByTestId("interview-setup");
    expect(within(setup).queryByTestId("interviewer-choice")).toBeNull();
    await user.click(within(setup).getByRole("button", { name: /^Start \d+ minutes$/ }));
    await screen.findByTestId("interview-running");
    expect(fake.api.aiInterviewAttach).not.toHaveBeenCalled();
    expect(screen.queryByTestId("interview-ai-label")).toBeNull();
  });

  it("offers the clock (the default) or the AI interviewer, and attaches it without a request", async () => {
    const fake = setFakeApi({ ai: { config: AI_ON } });
    const { user } = renderApp("/interview");
    const setup = await screen.findByTestId("interview-setup");
    const choice = await within(setup).findByTestId("interviewer-choice");
    expect(within(choice).getByRole("radio", { name: "The clock" })).toBeChecked();
    await user.click(within(choice).getByRole("radio", { name: "AI interviewer" }));
    expect(setup).toHaveTextContent("Nothing is sent until you press Begin.");
    await user.click(within(setup).getByRole("button", { name: /^Start \d+ minutes$/ }));
    await waitFor(() => expect(fake.api.aiInterviewAttach).toHaveBeenCalledWith("en"));
    expect(await screen.findByTestId("interview-ai-label")).toHaveTextContent("AI interviewer");
    expect(fake.api.aiInterviewTurn).not.toHaveBeenCalled();
  });
});

describe("AI interviewer in the workspace", () => {
  useFakeApi();

  async function open(previewSkip = false) {
    const fake = setFakeApi({ interview: running(), lastLanguage: "python", ai: { config: { ...AI_ON, preview_skip: previewSkip } } });
    await fake.api.aiInterviewAttach("en");
    const r = renderApp("/problems/valid-brackets");
    await editor();
    return { ...r, fake };
  }

  it("docks the interviewer, hides the toolbar Submit, and Begin shows the preview first", async () => {
    const { user, fake } = await open();
    const tab = await screen.findByRole("tab", { name: "Interviewer" });
    await waitFor(() => expect(tab).toHaveAttribute("data-state", "active"));
    expect(screen.queryByRole("tab", { name: "Tutor" })).toBeNull();
    // One Submit: the session's, in the interviewer's tab.
    const panel = await screen.findByTestId("interviewer");
    expect(screen.getAllByRole("button", { name: /^Submit/ })).toEqual([within(panel).getByTestId("interviewer-submit")]);
    expect(panel).toHaveTextContent("Interviewer · problem 1 of 2");
    expect(within(panel).getByTestId("interviewer-phase")).toHaveTextContent(/Phase: Clarify · \d+:\d\d left · Questions 0\/40/);

    await user.click(within(panel).getByTestId("interviewer-begin"));
    const preview = await screen.findByTestId("tutor-preview");
    expect(fake.api.aiInterviewTurn).not.toHaveBeenCalled();
    await user.click(within(preview).getByRole("button", { name: /Send/ }));
    await waitFor(() => expect(fake.api.aiInterviewTurn).toHaveBeenCalledTimes(1));
    const first = fake.ai.interviewTurns[0];
    expect(first.text).toBeNull();
    expect(first.problem_id).toBe("valid-brackets");
    expect(first.code).toBe("# stub for python\n"); // the editor's current code
    expect(await within(panel).findByTestId("interviewer-transcript")).toHaveTextContent("what are the inputs");

    // Later turns go straight out: Begin was the consent.
    await user.type(within(panel).getByTestId("interviewer-input"), "Can the string be empty?");
    await user.click(within(panel).getByTestId("interviewer-send"));
    await waitFor(() => expect(fake.api.aiInterviewTurn).toHaveBeenCalledTimes(2));
    expect(fake.api.aiInterviewPreview).toHaveBeenCalledTimes(1);
    expect(fake.ai.interviewTurns[1].text).toBe("Can the string be empty?");
    const transcript = within(panel).getByTestId("interviewer-transcript");
    await waitFor(() => expect(transcript.querySelectorAll("li")).toHaveLength(3));
    expect(transcript.querySelectorAll("li")[1]).toHaveAttribute("data-role", "user");
    // The interviewer pointed at lines 1-2.
    expect(within(transcript).getByRole("button", { name: /lines 1–2/i })).toBeInTheDocument();
  });

  it("moves on through the phases, then to the other problem", async () => {
    const { user } = await open(true);
    const panel = await screen.findByTestId("interviewer");
    await user.click(within(panel).getByTestId("interviewer-begin"));
    const move = await within(panel).findByTestId("interviewer-move-on");
    expect(move).toHaveTextContent("Move on");
    await user.click(move);
    await waitFor(() => expect(within(panel).getByTestId("interviewer-phase")).toHaveTextContent("Phase: Approach"));
    for (const p of ["Code", "Test", "Complexity and follow-up"]) {
      await user.click(within(panel).getByTestId("interviewer-move-on"));
      await waitFor(() => expect(within(panel).getByTestId("interviewer-phase")).toHaveTextContent(`Phase: ${p}`));
    }
    expect(within(panel).getByTestId("interviewer-move-on")).toHaveTextContent("Next problem");
    await user.click(within(panel).getByTestId("interviewer-move-on"));
    const elsewhere = await within(panel).findByTestId("interviewer-elsewhere");
    expect(elsewhere).toHaveTextContent("The interviewer is on the other problem: Merge Meetings");
  });

  it("says when a reply was held back, and shows errors by code", async () => {
    const { user, fake } = await open(true);
    const panel = await screen.findByTestId("interviewer");
    await user.click(within(panel).getByTestId("interviewer-begin"));
    await within(panel).findByTestId("interviewer-input");
    fake.ai.interviewHeld = true;
    await user.click(within(panel).getByTestId("interviewer-continue"));
    expect(await within(panel).findByTestId("interviewer-held")).toHaveTextContent("held back");
    fake.ai.next = { code: "ai_turn_limit", message: "full" };
    await user.click(within(panel).getByTestId("interviewer-continue"));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("The interviewer has asked all its questions on this problem.");
  });
});

describe("AI interviewer debrief", () => {
  useFakeApi();

  it("asks for the debrief after the session, beside the scorecard, and History labels it", async () => {
    const fake = setFakeApi({ interview: running(), ai: { config: { ...AI_ON, preview_skip: true } } });
    await fake.api.aiInterviewAttach("en");
    const { user } = renderApp("/interview");
    const run = await screen.findByTestId("interview-running");
    await user.click(within(run).getByRole("button", { name: "End interview" }));
    await within(await screen.findByTestId("interview-result")).findByTestId("scorecard");
    const debrief = await within(screen.getByTestId("interview-result")).findByTestId("interview-debrief");
    expect(debrief).toHaveTextContent("It never changes your verdicts or score above.");
    expect(fake.api.aiInterviewDebrief).not.toHaveBeenCalled();
    await user.click(within(debrief).getByTestId("debrief-ask"));
    await waitFor(() => expect(fake.api.aiInterviewDebrief).toHaveBeenCalledWith(7, "en", expect.any(Number)));
    const body = await within(debrief).findByTestId("debrief");
    expect(within(body).getByTestId("debrief-rubric")).toHaveTextContent("Communication");
    expect(body).toHaveTextContent("Rubric · AI opinion (not your verdict)");
    expect(body).toHaveTextContent("Valid Brackets");
    expect(body).toHaveTextContent("Approach: Reached a stack idea quickly.");
    expect(body).toHaveTextContent("Asked about empty input first.");

    await user.click(screen.getByRole("link", { name: /Progress/ }));
    await user.click(await screen.findByRole("tab", { name: "History" }));
    expect(await screen.findByTestId("history-ai-interview")).toHaveTextContent("AI interview");
  });
});
