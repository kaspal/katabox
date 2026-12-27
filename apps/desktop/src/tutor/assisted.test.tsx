// "With help" (ADR 0045): after "Show anyway", a label in the problem list, History and
// Progress. It never changes solved status.
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { PROBLEMS } from "@/test/fakeApi";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

describe("Assisted label", () => {
  useFakeApi();

  const marked = () => {
    const fake = setFakeApi({ lastLanguage: "python" });
    fake.ai.assisted.push({ problem_id: "two-sum", feature: "nudge", marked_at: Date.now() });
    return fake;
  };

  it("shows in the problem list next to the problem's title only", async () => {
    marked();
    renderApp("/library");
    const row = (await within(await screen.findByRole("grid")).findByText(PROBLEMS.find((p) => p.id === "two-sum")!.title.en)).closest("[role=row]") as HTMLElement;
    expect(within(row).getByTestId("assisted-label")).toHaveTextContent("With help");
    expect(within(screen.getByRole("grid")).getAllByTestId("assisted-label")).toHaveLength(1);
  });

  it("shows in the problem's History with a short note", async () => {
    const fake = marked();
    fake.snapshots.push({ id: 1, problem_id: "two-sum", language: "python", code: "x", source: "run", verdict: "wrong_answer", created_at: Date.now() });
    const { user } = renderApp("/problems/two-sum");
    await screen.findByRole("heading", { name: "Two Sum" });
    await user.click(screen.getByRole("tab", { name: "History" }));
    expect(await screen.findByTestId("history-assisted")).toHaveTextContent("You saw a held-back tutor answer");
  });

  it("is counted on Progress, and absent when nothing is marked", async () => {
    marked();
    const first = renderApp("/progress");
    expect(await screen.findByTestId("stat-assisted")).toHaveTextContent("1 problem where you saw a held-back tutor answer");
    first.unmount();
    setFakeApi();
    renderApp("/progress");
    await screen.findByTestId("stat-solved");
    expect(screen.queryByTestId("stat-assisted")).toBeNull();
  });
});
