// The Practice page (ADR 0052): each card in each of its states.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import type { AssignmentView, InterviewView, KataView } from "@/bindings";
import { towerOf } from "@/pages/Practice";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const problem = (id: string, title: string) => ({ id, title, difficulty: "easy" as const, pattern: "stack", rank: 1, mode: "function" as const, tags: [], status: null, fix: false, pack: null });
const kata = (solved: number, ended = false): KataView => ({
  started_at: Date.now() - 60_000, day: "2026-12-27", kind: "daily", source: null, duration_s: 900, ended_at: ended ? Date.now() : null, expires_at: Date.now() + 3_600_000, solved,
  problems: ["two-sum", "valid-brackets"].map((id, i) => ({
    id, title: id, difficulty: "easy", pattern: "stack", best_time_ms: null,
    attempt: i < solved ? { session_started_at: 1, problem_id: id, started_at: 1, submits: 1, verdict: "accepted", solved_at: 2, time_ms: 1000, language: "python", code: null } : null,
  })),
});
const card = (id: string) => screen.findByTestId(id);

describe("the Practice page", () => {
  useFakeApi();

  it("before the first solve every card says what to do first", async () => {
    const fake = setFakeApi();
    vi.mocked(fake.api.kataOptions).mockResolvedValue({ daily: [], daily_session: null, patterns: [], lists: [], running: null });
    renderApp("/practice");
    const daily = await card("kata-daily");
    expect(await within(daily).findByRole("link", { name: "Find a problem" })).toHaveAttribute("href", "/library");
    expect(within(daily).queryByTestId("kata-streak")).toBeNull();
    // No kata can start: its menus are off.
    for (const name of ["Kata from a pattern", "Kata from a list"]) expect(screen.getByRole("button", { name })).toBeDisabled();
    expect(await card("practice-rusty")).toHaveTextContent("Problems you solved show here");
    expect(await within(await card("practice-reviews")).findByText("Nothing due today.")).toBeInTheDocument();
    expect(await within(await card("practice-plan")).findByRole("link", { name: "Make a plan" })).toHaveAttribute("href", expect.stringContaining("/progress"));
    const room = await card("practice-classroom");
    expect(await within(room).findByRole("button", { name: "Import a file" })).toBeEnabled();
    expect(within(room).getByRole("link", { name: "Open: Classroom" })).toHaveAttribute("href", "/classroom");
  });

  it("starts the daily kata and opens its first problem", async () => {
    const fake = setFakeApi({ lastLanguage: "python" });
    const { user, history } = renderApp("/practice");
    const daily = await card("kata-daily");
    expect(await within(daily).findByText(/from memory: Two Sum/)).toBeInTheDocument();
    await user.click(within(daily).getByRole("button", { name: "Start the kata" }));
    expect(fake.api.startKata).toHaveBeenCalledWith(expect.objectContaining({ kind: "daily", source: null }), "en");
    await waitFor(() => expect(history.location.pathname).toBe("/problems/two-sum"));
  });

  it("goes on with a running kata at its first open problem, and starts no other", async () => {
    setFakeApi({ kata: kata(1) });
    renderApp("/practice");
    const daily = await card("kata-daily");
    expect(await within(daily).findByTestId("kata-running")).toHaveTextContent("1 of 2 solved so far.");
    expect(within(daily).getByTestId("kata-clock")).toBeInTheDocument();
    expect(within(daily).getByRole("link", { name: "Continue" })).toHaveAttribute("href", expect.stringContaining("/problems/valid-brackets?kata="));
    expect(within(daily).queryByRole("button", { name: "Start the kata" })).toBeNull();
    expect(screen.getByRole("button", { name: "Kata from a pattern" })).toBeDisabled();
  });

  it("says when today's kata is done, and starts one from a pattern", async () => {
    const fake = setFakeApi({ lastLanguage: "python" });
    vi.mocked(fake.api.kataOptions).mockResolvedValue({ daily: [problem("two-sum", "Two Sum")], daily_session: kata(1, true), patterns: [{ id: "stack", name: null, solved: 3 }], lists: [], running: null });
    const { user } = renderApp("/practice");
    expect(await screen.findByTestId("kata-daily-done")).toHaveTextContent("Today's kata is done: 1 of 2 solved.");
    await user.click(screen.getByRole("button", { name: "Kata from a list" }));
    expect(await screen.findByRole("menuitem", { name: "Open your lists" })).toHaveAttribute("href", expect.stringContaining("view=lists"));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Kata from a pattern" }));
    await user.click(await screen.findByRole("menuitem", { name: /3 solved/ }));
    expect(fake.api.startKata).toHaveBeenCalledWith(expect.objectContaining({ kind: "pattern", source: "stack" }), "en");
  });

  it("sets up an interview in several languages, and shows the running one", async () => {
    const fake = setFakeApi();
    const { user } = renderApp("/practice");
    const setup = await card("interview-setup");
    const box = (name: string) => within(setup).getByRole("checkbox", { name });
    expect(box("Python")).toBeChecked();
    await user.click(box("Rust"));
    await user.click(box("PHP"));
    await user.click(box("PHP"));
    await user.click(within(setup).getByRole("radio", { name: "60 min" }));
    await user.click(within(setup).getByRole("button", { name: "Start 60 minutes" }));
    expect(fake.api.startInterview).toHaveBeenCalledWith({ duration_min: 60, mix: "easy+medium", languages: ["python", "rust"] }, "en");
    const run = await card("interview-running");
    expect(within(run).getByRole("link", { name: "Open the interview" })).toHaveAttribute("href", "/interview");
    expect(screen.queryByTestId("interview-setup")).toBeNull();
  });

  it("needs a language to start an interview", async () => {
    setFakeApi();
    const { user } = renderApp("/practice");
    const setup = await card("interview-setup");
    await user.click(within(setup).getByRole("checkbox", { name: "Python" }));
    expect(within(setup).getByRole("button", { name: /^Start/ })).toBeDisabled();
    expect(setup).toHaveTextContent("Choose at least one language.");
  });

  it("shows a running interview's problems and time", async () => {
    const view: InterviewView = { id: 1, started_at: Date.now(), ends_at: Date.now() + 600_000, duration_s: 2700, remaining_s: 600, mix: "easy+medium", languages: ["python"], problems: [problem("valid-brackets", "Valid Brackets")] };
    setFakeApi({ interview: view });
    renderApp("/practice");
    const run = await card("interview-running");
    expect(run).toHaveTextContent(/10:00|9:59/);
    expect(within(run).getByRole("link", { name: "Valid Brackets" })).toHaveAttribute("href", "/problems/valid-brackets");
  });

  it("lists the rusty problems, lower the longer ago", async () => {
    const heights = [41, 28, 21, 9, 3].map((d) => towerOf(d).height);
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
    expect(towerOf(null).height).toBeLessThanOrEqual(towerOf(400).height);
    expect([41, 14, 3].map((d) => towerOf(d).tone)).toEqual(["far", "mid", "near"]);
    const fake = setFakeApi();
    vi.mocked(fake.api.kataOverview).mockResolvedValue({ bests: [], streak: 4, sessions: [], rusty: [{ problem_id: "two-sum", title: "Two Sum", pattern: "stack", rusty: 80, days: 41 } as never] });
    renderApp("/practice");
    const link = await within(await card("practice-rusty")).findByRole("link", { name: /Two Sum/ });
    expect(link).toHaveTextContent("41 days ago");
    expect(link).toHaveAttribute("href", "/problems/two-sum");
    expect(await screen.findByTestId("kata-streak")).toHaveTextContent("4 days in a row");
  });

  it("opens the first review, and can put one off or remove it", async () => {
    const fake = setFakeApi({ reviewsDue: ["two-sum", "valid-brackets"] });
    const { user } = renderApp("/practice");
    const box = await card("practice-reviews");
    expect(await within(box).findByText("2 due today.")).toBeInTheDocument();
    expect(within(box).getByRole("link", { name: "Review now" }).getAttribute("href")).toMatch(/\/problems\/.+review=true/);
    await user.click(within(box).getByRole("button", { name: "More review actions" }));
    await user.click(await screen.findByRole("menuitem", { name: /^Remove.*: Two Sum$/ }));
    await waitFor(() => expect(fake.state.reviews.has("two-sum")).toBe(false));
  });

  it("starts and stops a focus round; its lengths and past rounds are one click away", async () => {
    const fake = setFakeApi();
    const { user } = renderApp("/practice");
    const box = await card("practice-focus");
    expect(box).toHaveTextContent("25 minutes of work, 5 minutes of rest.");
    await user.click(within(box).getByRole("button", { name: "Lengths and past rounds" }));
    expect(await screen.findByTestId("focus-card")).toHaveTextContent("No focus sessions yet.");
    await user.keyboard("{Escape}");
    await user.click(within(box).getByRole("button", { name: "Start a round" }));
    expect(fake.api.focusStart).toHaveBeenCalledWith(25, 5);
    expect(await within(box).findByTestId("practice-focus-running")).toHaveTextContent(/2[45]:\d\d/);
    await user.click(within(box).getByRole("button", { name: "Stop" }));
    expect(await within(box).findByRole("button", { name: "Start a round" })).toBeInTheDocument();
  });

  it("shows an assignment that runs, or how many wait", async () => {
    const a = { id: "w", meta: { id: "w", title: "Week 1", due: "2027-01-10", languages: ["python"], time_limit_min: 60, hints: false, problems: [] }, state: "running", started_at: Date.now(), ends_at: Date.now() + 600_000, problems: [] } as unknown as AssignmentView;
    const fake = setFakeApi();
    vi.mocked(fake.api.assignments).mockResolvedValue([a]);
    const { unmount } = renderApp("/practice");
    expect(await within(await card("practice-classroom")).findByText("Week 1")).toBeInTheDocument();
    unmount();
    vi.mocked(fake.api.assignments).mockResolvedValue([{ ...a, state: "not_started", ends_at: null }]);
    renderApp("/practice");
    expect(await within(await card("practice-classroom")).findByText("1 assignment to start.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import a file" })).toBeNull();
  });

  it("an import started here reports on the classroom's page", async () => {
    const fake = setFakeApi();
    vi.mocked(fake.api.importClassResults).mockResolvedValue({ added: 1, duplicates: 0, edited: 0, refused: [["bad.json", "not a results file"]] });
    const { user, history } = renderApp("/practice");
    await user.click(await within(await card("practice-classroom")).findByRole("button", { name: "Import a file" }));
    await waitFor(() => expect(history.location.pathname).toBe("/classroom"));
    expect(await screen.findByTestId("class-import-result")).toHaveTextContent("not a results file");
  });
});
