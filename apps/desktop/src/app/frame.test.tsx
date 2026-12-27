// The frame (ADR 0052): the side menu's words and order, which item is lit at every address
// (the old addresses too), Search with its footer, the badge, and the timers.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const menu = () => screen.findByRole("navigation", { name: "Main navigation" });

describe("side menu", () => {
  useFakeApi();

  it("has its words in order, with Search and Settings at the bottom", async () => {
    renderApp("/");
    const nav = await menu();
    const all = within(nav).getAllByRole("link").map((l) => l.textContent);
    expect(all.filter((x) => x !== "Smoke (dev)")).toEqual(["Home", "Learn", "Problems", "Practice", "Progress", "Settings"]);
    const search = within(nav).getByRole("button", { name: "Search" });
    const settings = within(nav).getByRole("link", { name: "Settings" });
    expect(search.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector("header[class*=border-b]")).toBeNull();
  });

  it.each([
    ["/", "Home"],
    ["/learn", "Learn"],
    ["/learn/sorting/bubble-sort", "Learn"],
    ["/library", "Problems"],
    ["/library?difficulty=easy", "Problems"],
    ["/problems/two-sum", "Problems"],
    ["/create", "Problems"],
    ["/practice", "Practice"],
    ["/kata", "Practice"],
    ["/interview", "Practice"],
    ["/classroom", "Practice"],
    ["/progress?tab=plan", "Progress"],
    ["/settings?section=editor", "Settings"],
    ["/help", "Settings"],
  ])("%s works and lights %s", async (path, name) => {
    const { history } = renderApp(path);
    const nav = await menu();
    await waitFor(() => expect(within(nav).getByRole("link", { name })).toHaveAttribute("aria-current", "page"));
    expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(history.location.pathname).toBe(path.split("?")[0]);
    await waitFor(() => expect(document.querySelector("main#main")!.textContent!.trim().length).toBeGreaterThan(20));
  });

  it("Search opens the palette; its footer leads to the full-text search", async () => {
    const { user } = renderApp("/");
    await user.click(await screen.findByTestId("menu-search"));
    expect(await screen.findByRole("combobox")).toHaveFocus();
    // Every page is there, also the ones behind Practice.
    for (const name of ["Problems", "Practice", "Kata", "Interview", "Classroom"]) {
      expect(screen.getByRole("option", { name })).toBeInTheDocument();
    }
    await user.click(screen.getByTestId("palette-search-all"));
    expect(await screen.findByRole("dialog", { name: "Search everything" })).toBeInTheDocument();
  });

  it("the DEV DATA badge sits in the menu and explains itself", async () => {
    setFakeApi({});
    renderApp("/");
    const badge = await within(await menu()).findByTestId("dev-data-badge");
    expect(badge).toHaveTextContent("DEV DATA");
    expect(badge).toHaveAttribute("tabindex", "0");
  });
});

describe("Practice", () => {
  useFakeApi();

  it("leads to Kata, Interview and Classroom, and has the focus timer", async () => {
    const { user, history } = renderApp("/practice");
    expect(await screen.findByRole("heading", { level: 1, name: "Practice" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Lengths and past rounds" }));
    expect(await screen.findByTestId("focus-card")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(await screen.findByTestId("interview-setup")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Open: Classroom" })).toHaveAttribute("href", "/classroom");
    await user.click(screen.getByRole("link", { name: "Bests and past katas" }));
    await waitFor(() => expect(history.location.pathname).toBe("/kata"));
  });
});
