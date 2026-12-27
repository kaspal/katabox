// Where the header has no room, what is used less is in "More": the same things, none lost.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const media = window.matchMedia;

describe("the solve page's header in a narrow window", () => {
  useFakeApi();
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ ...media(q), matches: q === "(max-width: 1559px)" })) as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = media;
  });

  it("keeps lists, the review and JS / TS one click away", async () => {
    const fake = setFakeApi({ lastLanguage: "typescript" });
    const { user } = renderApp("/problems/two-sum");
    await screen.findByTestId("code-editor");
    // Always in view: the layouts, focus mode, the language, Run and Submit.
    expect(screen.getAllByRole("radio", { name: /Text and code|Code and picture|Only code/ })).toHaveLength(3);
    for (const name of [/^Focus mode/, "Run", "Submit"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Language" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add to list" })).toBeNull();
    await user.click(screen.getByTestId("solve-more"));
    expect(await screen.findByRole("menuitem", { name: "Add to list" })).toBeInTheDocument();
    expect(screen.getAllByRole("menuitemradio")).toHaveLength(2);
    await user.click(screen.getByRole("menuitem", { name: "Review in 3 days" }));
    await waitFor(() => expect(fake.api.addReview).toHaveBeenCalled());
    await user.click(screen.getByTestId("solve-more"));
    expect(await screen.findByTestId("review-queued")).toHaveTextContent(/^Review on /);
  });
});
