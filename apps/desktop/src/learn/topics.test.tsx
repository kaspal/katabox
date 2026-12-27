// All topics, the topic chooser and the open list (ADR 0052), through the whole app with the
// fake backend; and what every topic's preview needs.
import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { apiModule, setFakeApi, useFakeApi } from "@/test/mockApi";
import { topicFile } from "@/test/fakeLearn";
import { blurbOf } from "./blurb";
import { parseTopicsSearch } from "./topicsSearch";
import { TRACERS } from "./tracers";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const rows = () => within(screen.getByTestId("topics")).getAllByRole("option");
const names = () => rows().map((r) => r.dataset.topic);

describe("All topics", () => {
  useFakeApi();

  it("lists a subject with each topic's state, and previews the chosen one with its own scene", async () => {
    const fake = setFakeApi({ rustyTopics: ["bubble-sort"] });
    await fake.api.setSetting("learn.viewed", ["bubble-sort", "insertion-sort"]);
    await fake.api.setSetting("learn.lessons", { "quick-sort": { step: 1, done: false } });
    renderApp("/learn/topics?subject=sorting");
    await screen.findByTestId("topics");
    await waitFor(() => expect(rows().map((r) => within(r).getAllByRole("img")[0]!.getAttribute("aria-label"))).toEqual(["Getting rusty", "Watched", "Started, Not watched yet"]));
    // The one left half way is chosen, and its button goes on from there.
    const preview = await screen.findByTestId("topic-preview");
    expect(preview).toHaveAttribute("data-topic", "quick-sort");
    await waitFor(() => expect(within(preview).getByTestId("showcase")).toHaveAttribute("data-step"));
    expect(within(preview).getByText(/^Started, step 2 of/)).toBeInTheDocument();
    expect(await within(preview).findByText(/^Quick sort picks one value, the pivot, and partitions the range/)).toBeInTheDocument();
    expect(within(await within(preview).findByTestId("topic-traits")).getByText("Not stable")).toBeInTheDocument();
    expect(within(preview).getByTestId("open-topic")).toHaveTextContent("Go on from step 2");
    expect(within(preview).getByRole("link", { name: "Theory" })).toHaveAttribute("href", "/learn/sorting/quick-sort?tab=theory");
  });

  it("arrow keys move, Enter opens, and Back returns to the same place and filter", async () => {
    const { user, history } = renderApp("/learn/topics?subject=sorting&show=problems");
    await screen.findByTestId("topics");
    await waitFor(() => expect(names()).toEqual(["bubble-sort", "quick-sort"]));
    act(() => rows()[0]!.focus());
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(rows()[1]).toHaveAttribute("aria-selected", "true"));
    expect(rows()[1]).toHaveFocus();
    await user.keyboard("{Enter}");
    await screen.findByRole("heading", { level: 1, name: "Quick Sort" });
    act(() => history.back());
    await screen.findByTestId("topics");
    await waitFor(() => expect(names()).toEqual(["bubble-sort", "quick-sort"]));
    expect(rows()[1]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "With problems" })).toHaveAttribute("aria-pressed", "true");
  });

  it("filters, searches, and shows a path in its order; an empty filter says so", async () => {
    const { user } = renderApp("/learn/topics?subject=sorting&show=rusty");
    expect(await screen.findByText("Nothing here is getting rusty.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show all topics here" }));
    await waitFor(() => expect(names()).toHaveLength(3));
    await user.click(screen.getByRole("button", { name: /^Start here/ }));
    expect(await screen.findByRole("heading", { level: 2, name: "Start here" })).toBeInTheDocument();
    expect(names()).toEqual(["bubble-sort", "insertion-sort", "quick-sort"]);
    await user.type(screen.getByRole("searchbox", { name: "Search topics" }), "inser");
    expect(await screen.findByRole("heading", { level: 2, name: /^Results for/ })).toBeInTheDocument();
    await waitFor(() => expect(names()).toEqual(["insertion-sort"]));
  });

  it("subjects without topics are not buttons, and the reading sets are a group of their own", async () => {
    const { user } = renderApp("/learn/topics");
    const groups = await screen.findByRole("navigation", { name: "Subjects and paths" });
    await within(groups).findByText("Graphs");
    expect(within(groups).queryByRole("button", { name: /Graphs/ })).toBeNull();
    expect(within(groups).getAllByText("Coming soon")).toHaveLength(2);
    await user.click(within(groups).getByRole("button", { name: /^Reading exercises/ }));
    expect(within(await screen.findByTestId("reading-sets")).getByText("Print basics").closest("a")).toHaveAttribute("href", "/learn/reading/print-basics");
  });

  it("keeps only what it knows from the address", () => {
    expect(parseTopicsSearch({ subject: "sorting", path: "../x", read: "yes", q: 12, show: "all", topic: "lcs", other: 1 })).toEqual({ subject: "sorting", path: undefined, read: undefined, q: "12", show: undefined, topic: "lcs" });
  });
});

describe("the topic chooser", () => {
  const fake = useFakeApi();
  async function open() {
    await apiModule.api.setSetting("learn.lessons", { "insertion-sort": { step: 6, done: true } });
    const app = renderApp("/learn/sorting/insertion-sort");
    await screen.findByRole("heading", { level: 1, name: "Insertion Sort" });
    return app;
  }

  it("opens from the name on the current topic, shows the next one's preview, and opens it", async () => {
    const { user } = await open();
    const name = screen.getByTestId("topic-name");
    await user.click(name);
    const dialog = await screen.findByRole("dialog", { name: "Choose another topic" });
    const row = (id: string) => dialog.querySelector<HTMLElement>(`[data-topic="${id}"][role=option]`)!;
    expect(row("insertion-sort")).toHaveFocus();
    expect(within(row("insertion-sort")).getByText("You are here")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    expect(row("quick-sort")).toHaveFocus();
    expect(within(dialog).getByTestId("topic-preview")).toHaveAttribute("data-topic", "quick-sort");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(name).toHaveFocus();
    await user.click(name);
    await screen.findByRole("dialog");
    await user.keyboard("{ArrowUp}{Enter}");
    await screen.findByRole("heading", { level: 1, name: "Bubble Sort" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the arrows beside the name follow the subject's order", async () => {
    const { user } = await open();
    expect(screen.getByRole("link", { name: "Previous: Bubble Sort" })).toHaveAttribute("href", "/learn/sorting/bubble-sort");
    await user.click(screen.getByRole("link", { name: "Next: Quick Sort" }));
    await screen.findByRole("heading", { level: 1, name: "Quick Sort" });
    expect(screen.getByRole("button", { name: "This is the last topic of the subject" })).toBeDisabled();
  });

  it("the list starts closed; kept open it filters, stays open on the next topic, and is remembered", async () => {
    const { user } = await open();
    expect(screen.queryByTestId("topic-list")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    await user.click(screen.getByTestId("topic-name"));
    await user.click(await screen.findByRole("button", { name: "Keep the list open" }));
    const list = await screen.findByTestId("topic-list");
    // The run goes on where it was.
    expect(screen.getByTestId("step-label")).toHaveTextContent(/^2 \//);
    expect(vi.mocked(fake().api.setSetting).mock.calls.filter(([k]) => k === "learn.layout").at(-1)?.[1]).toMatchObject({ list: true });
    expect(within(list).getByRole("link", { name: /^Insertion Sort/ })).toHaveAttribute("aria-current", "page");
    expect(within(list).getByRole("img", { name: "Lesson done" })).toBeInTheDocument();
    await user.type(within(list).getByRole("textbox", { name: "Filter topics" }), "bub");
    expect(within(list).queryByRole("link", { name: /^Quick Sort/ })).toBeNull();
    await user.click(within(list).getByRole("link", { name: /^Bubble Sort/ }));
    await screen.findByRole("heading", { level: 1, name: "Bubble Sort" });
    await user.click(within(await screen.findByTestId("topic-list")).getByRole("button", { name: "Hide" }));
    expect(screen.queryByTestId("topic-list")).toBeNull();
  });
});

describe("every topic's words for the pictures", () => {
  it.each(Object.values(TRACERS).map((d) => [d.id, d.subject] as const))("%s has a short text without Markdown, in both languages", (id, subject) => {
    for (const file of ["theory.md", "theory.es.md"]) {
      const text = blurbOf(topicFile(subject, id, file));
      expect(text.length).toBeGreaterThan(30);
      expect(text.length).toBeLessThan(400);
      expect(text).not.toMatch(/\*\*|`|\$|\]\(|^#|^\||\n/);
      expect(text).toMatch(/[.!?:]$/);
    }
  });
});
