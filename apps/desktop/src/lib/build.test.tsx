import { expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { useFakeApi } from "@/test/mockApi";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const build = vi.hoisted(() => ({ PREVIEW: false }));
vi.mock("@/lib/build", () => build);
useFakeApi();

it("shows the PREVIEW badge in KataBox Preview only", async () => {
  const { unmount } = renderApp("/settings");
  await screen.findByRole("heading", { name: "Settings" });
  expect(screen.queryByTestId("preview-badge")).toBeNull();
  unmount();
  build.PREVIEW = true;
  renderApp("/settings");
  expect(await screen.findByTestId("preview-badge")).toHaveTextContent("PREVIEW");
});

it("shows its own version in Settings › About", async () => {
  build.PREVIEW = true;
  const { user } = renderApp("/settings");
  await user.click(await screen.findByRole("tab", { name: "About" }));
  expect(await screen.findByText(__APP_VERSION__)).toBeInTheDocument();
});
