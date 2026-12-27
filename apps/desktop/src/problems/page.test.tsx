import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { useFakeApi } from "@/test/mockApi";
import { firstParagraph } from "./ProblemPreview";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const titles = () =>
  screen
    .queryAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("gridcell")[1].textContent);

describe("Problems", () => {
  const fake = useFakeApi();

  it("lists problems with status, difficulty and pattern labels", async () => {
    renderApp("/library");
    expect((await screen.findAllByText("Two Sum")).length).toBeGreaterThan(0);
    expect(titles()).toEqual(["Two Sum", "Valid Brackets", "Longest Window", "Merge Meetings"]);
    expect(screen.getByText("4 problems")).toBeInTheDocument();
    const first = screen.getAllByRole("row")[1];
    expect(within(first).getByRole("img", { name: "Solved" })).toBeInTheDocument();
    expect(within(first).getByText("Easy")).toBeInTheDocument();
    expect(within(first).getByText("Arrays & hashing")).toBeInTheDocument();
  });

  it("filters by difficulty", async () => {
    const { user } = renderApp("/library");
    await screen.findAllByText("Two Sum");
    await user.click(screen.getByRole("button", { name: "Medium" }));
    await waitFor(() => expect(titles()).toEqual(["Longest Window"]));
    expect(screen.getByText("1 problem")).toBeInTheDocument();
    const lastCall = vi.mocked(fake().api.listProblems).mock.calls.at(-1)?.[0];
    expect(lastCall).toMatchObject({ difficulty: "medium", lang: "en" });
  });

  it("restores status and tag filters from the URL", async () => {
    renderApp("/library?status=todo&tag=array");
    await waitFor(() => expect(titles()).toEqual(["Merge Meetings"]));
  });

  it("searches after a debounce and shows the empty state", async () => {
    const { user } = renderApp("/library");
    await screen.findAllByText("Two Sum");
    const search = screen.getByRole("searchbox", { name: "Search problems" });
    await user.type(search, "brackets");
    await waitFor(() => expect(titles()).toEqual(["Valid Brackets"]));
    const queries = vi
      .mocked(fake().api.listProblems)
      .mock.calls.map(([f]) => f.query)
      .filter(Boolean);
    expect(queries).toEqual(["brackets"]); // debounced: one search, not one per key

    await user.clear(search);
    await user.type(search, "zzz");
    expect(await screen.findByText("No problems match these filters.")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);
    await waitFor(() => expect(titles()).toHaveLength(4));
  });

  it("moves with the arrow keys and opens with Enter", async () => {
    const { user } = renderApp("/library");
    await screen.findAllByText("Two Sum");
    const grid = screen.getByRole("grid", { name: "Problems" });
    grid.focus();
    expect(grid).toHaveAttribute("aria-activedescendant", "problem-row-two-sum");
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowUp}");
    expect(grid).toHaveAttribute("aria-activedescendant", "problem-row-valid-brackets");
    await user.keyboard("{End}");
    expect(grid).toHaveAttribute("aria-activedescendant", "problem-row-merge-meetings");
    await user.keyboard("{Home}{ArrowDown}{Enter}");
    expect(await screen.findByRole("heading", { name: "Valid Brackets" })).toBeInTheDocument();
    expect(await screen.findByTestId("workspace")).toBeInTheDocument();
  });

  it("goes from the search box to the results with Down", async () => {
    const { user } = renderApp("/library");
    await screen.findAllByText("Two Sum");
    await user.keyboard("/");
    await user.keyboard("valid{ArrowDown}");
    expect(screen.getByRole("grid", { name: "Problems" })).toHaveFocus();
    await waitFor(() => expect(titles()).toEqual(["Valid Brackets"]));
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("heading", { name: "Valid Brackets" })).toBeInTheDocument();
  });

  it("sorts by title, both ways, from the Sort menu", async () => {
    const { user } = renderApp("/library");
    await screen.findAllByText("Two Sum");
    await user.click(screen.getByRole("button", { name: "Sort: Number" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Title" }));
    await waitFor(() =>
      expect(titles()).toEqual(["Longest Window", "Merge Meetings", "Two Sum", "Valid Brackets"]),
    );
    await user.click(screen.getByRole("button", { name: "Sort: Title" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Last to first" }));
    await waitFor(() => expect(titles()[0]).toBe("Valid Brackets"));
  });
});

describe("Problems: Learn links for a pattern", () => {
  useFakeApi();

  it("links the Learn topics of the chosen pattern", async () => {
    renderApp("/library?pattern=arrays-hashing");
    const links = await screen.findByTestId("learn-links-arrays-hashing");
    expect(within(links).getByRole("link", { name: "Bubble Sort" })).toHaveAttribute("href", "/learn/sorting/bubble-sort");
    expect(within(links).getByRole("link", { name: "Quick Sort" })).toBeInTheDocument();
  });
});

describe("Problems: filters", () => {
  const fake = useFakeApi({ withProgram: true, withSql: true });

  it("not solved and rusty; every other active filter is a chip that can be removed", async () => {
    vi.mocked(fake().api.kataOverview).mockResolvedValue({
      bests: [{ problem_id: "two-sum", title: "Two Sum", difficulty: "easy", best_time_ms: 400_000, fewest_submits: 1 }],
      rusty: [{ problem_id: "two-sum", title: "Two Sum", difficulty: "easy", pattern: "arrays-hashing", rusty: 80, days: 40 }],
      streak: 0,
      sessions: [],
    } as never);
    const { user } = renderApp("/library?mode=function&tag=array");
    await waitFor(() => expect(titles()).toEqual(["Two Sum", "Merge Meetings"]));
    await user.click(screen.getByRole("button", { name: "Not solved" }));
    await waitFor(() => expect(titles()).toEqual(["Merge Meetings"]));
    await user.click(screen.getByRole("button", { name: "Rusty" }));
    await waitFor(() => expect(titles()).toEqual(["Two Sum"]));
    expect(screen.getByText("Best 6:40")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Rusty" }));
    await user.click(screen.getByRole("button", { name: "Remove the filter Array" }));
    await user.click(screen.getByRole("button", { name: "Remove the filter Function" }));
    await waitFor(() => expect(titles()).toHaveLength(6));
  });

  it("More filters has the kind of problem, the task and every status", async () => {
    const { user } = renderApp("/library");
    await screen.findAllByText("Two Sum");
    await user.click(screen.getByRole("button", { name: "More filters" }));
    expect(screen.getAllByRole("menuitemradio").map((x) => x.textContent)).toEqual([
      "Any", "Function", "Program", "SQL", "Any", "Write the solution", "Fix the bug", "Any", "Not solved", "To do", "Attempted", "Solved", "Rusty",
    ]);
    await user.click(screen.getByRole("menuitemradio", { name: "Program" }));
    await waitFor(() => expect(titles()).toEqual([expect.stringContaining("Line Sum")]));
    expect(screen.getByRole("button", { name: "More filters: 1" })).toBeInTheDocument();
  });

  it("Surprise me opens a problem of the list that is not solved", async () => {
    const { user, history } = renderApp("/library?difficulty=easy&mode=function");
    await waitFor(() => expect(titles()).toEqual(["Two Sum", "Valid Brackets"]));
    await user.click(screen.getByRole("button", { name: "Surprise me" }));
    await waitFor(() => expect(history.location.pathname).toBe("/problems/valid-brackets"));
  });

  it("Surprise me has nothing to open when all are solved", async () => {
    renderApp("/library?status=solved");
    await waitFor(() => expect(titles()).toEqual(["Two Sum"]));
    expect(screen.getByRole("button", { name: "Surprise me" })).toBeDisabled();
  });
});

describe("Problems: the preview", () => {
  const fake = useFakeApi({ withProgram: true, withSql: true });
  const preview = () => within(screen.getByTestId("problem-preview"));

  it("shows the example as a picture, the text, the values, the lessons and what you did", async () => {
    renderApp("/library?mode=function");
    await waitFor(() => expect(preview().getByTestId("example-picture")).toHaveAttribute("data-drawn"));
    expect(preview().getByRole("heading", { name: "Two Sum" })).toBeInTheDocument();
    expect(preview().getByTestId("preview-text").textContent).not.toBe("");
    expect(preview().getByTestId("example-text")).toHaveTextContent("nums");
    expect(within(preview().getByTestId("preview-topics")).getByRole("link", { name: "Bubble Sort" })).toHaveAttribute("href", "/learn/sorting/bubble-sort");
    expect(preview().getByText("Solved")).toBeInTheDocument();
    expect(preview().getByRole("link", { name: "Solve it again" })).toHaveAttribute("href", "/problems/two-sum");
    expect(preview().getByLabelText("Tag")).toHaveTextContent("Array");
  });

  it("follows the arrow keys and asks for a problem only once the list rests", async () => {
    const { user } = renderApp("/library");
    await screen.findAllByText("Two Sum");
    await waitFor(() => expect(fake().api.getProblem).toHaveBeenCalledTimes(1));
    screen.getByRole("grid", { name: "Problems" }).focus();
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    const last = screen.getByTestId("problem-preview").dataset.problem;
    await waitFor(() => expect(fake().api.getProblem).toHaveBeenCalledTimes(2));
    expect(vi.mocked(fake().api.getProblem).mock.calls[1]![0]).toBe(last);
  });

  it("an SQL example is its tables, a program its input and output", async () => {
    const { user } = renderApp("/library?mode=sql");
    await waitFor(() => expect(preview().getAllByRole("table").length).toBeGreaterThan(1));
    expect(preview().getByTestId("example-picture")).not.toHaveAttribute("data-drawn");
    await user.click(screen.getByRole("button", { name: "SQL" }));
    await user.click(await screen.findByText("Line Sum"));
    await waitFor(() => expect(preview().getByRole("group", { name: "Example 1" })).toHaveTextContent("Output"));
  });

  it("adds to the reviews and to a list from the preview", async () => {
    const { user } = renderApp("/library");
    await waitFor(() => expect(preview().getByRole("button", { name: "Review in 3 days" })).toBeEnabled());
    await user.click(preview().getByRole("button", { name: "Review in 3 days" }));
    expect(await preview().findByText("In your reviews")).toBeInTheDocument();
    await user.click(preview().getByRole("button", { name: "Add to list" }));
    expect(await screen.findByRole("menuitem", { name: /New list/ })).toBeInTheDocument();
  });

  it("takes the first paragraph as plain text", () => {
    expect(firstParagraph("A shop's `ledger` has **lines**.\n\n### Example 1\n\nx")).toBe("A shop's ledger has lines.");
  });
});
