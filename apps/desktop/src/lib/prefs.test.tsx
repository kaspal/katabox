import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { media } from "@/test/setup";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

describe("UI language", () => {
  const fake = useFakeApi();

  it("switches to Spanish, persists it and refetches titles in Spanish", async () => {
    const { user } = renderApp("/settings");
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Español" }));
    expect(await screen.findByRole("heading", { name: "Ajustes" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("es");
    expect(fake().api.setSetting).toHaveBeenCalledWith("ui_lang", "es");
    expect(localStorage.getItem("katabox.ui_lang")).toBe("es");

    await user.click(screen.getByRole("link", { name: "Problemas" }));
    const list = within(await screen.findByRole("grid"));
    expect(await list.findByText("Suma de dos")).toBeInTheDocument();
    expect(list.getByText("Arreglos y hashing")).toBeInTheDocument();
  });

  it("starts in the language stored in user.db", async () => {
    setFakeApi({ settings: { ui_lang: "es" } });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Inicio" })).toBeInTheDocument();
  });
});

describe("Theme", () => {
  const fake = useFakeApi();

  it("switches to Ink, Blueprint and back to system, following the OS", async () => {
    const { user } = renderApp("/settings");
    await screen.findByRole("heading", { name: "Settings" });
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.dataset.theme).toBe("paper");

    await user.click(screen.getByRole("radio", { name: "Ink" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.dataset.theme).toBe("ink");
    expect(fake().api.setSetting).toHaveBeenCalledWith("theme", "ink");
    expect(localStorage.getItem("katabox.theme")).toBe("ink");

    await user.click(screen.getByRole("radio", { name: "Blueprint" }));
    expect(document.documentElement).toHaveClass("dark", "blueprint");
    expect(document.documentElement.dataset.theme).toBe("blueprint");

    await user.click(within(screen.getByTestId("theme-picker")).getByRole("radio", { name: "Follow the system" }));
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement).not.toHaveClass("blueprint");
    // The OS switches to dark while "Follow the system" is selected: Ink.
    act(() => {
      media.dark = true;
      media.listeners.forEach((cb) => cb());
    });
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.dataset.theme).toBe("ink");
  });

  it("applies the theme stored in user.db", async () => {
    setFakeApi({ settings: { theme: "blueprint" } });
    renderApp("/");
    await waitFor(() => expect(document.documentElement).toHaveClass("dark", "blueprint"));
  });

  it("reads the themes stored before the stage ones as their twins (dark is Ink)", async () => {
    setFakeApi({ settings: { theme: "dark" } });
    renderApp("/");
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("ink"));
    expect(document.documentElement).not.toHaveClass("blueprint");
  });

  it("motion off stops motion and looping (ADR 0042)", async () => {
    const { user } = renderApp("/settings");
    await screen.findByRole("heading", { name: "Settings" });
    await user.click(screen.getByRole("radio", { name: "Off" }));
    expect(document.documentElement).toHaveClass("reduce-motion", "motion-off");
    expect(fake().api.setSetting).toHaveBeenCalledWith("ui.motion", "off");
    await user.click(screen.getByRole("radio", { name: "Reduce" }));
    expect(document.documentElement).toHaveClass("reduce-motion");
    expect(document.documentElement).not.toHaveClass("motion-off");
  });

  it("saves the visualizations default", async () => {
    const { user } = renderApp("/settings");
    await screen.findByRole("heading", { name: "Settings" });
    await user.click(screen.getByRole("radio", { name: "Remember per topic" }));
    expect(fake().api.setSetting).toHaveBeenCalledWith("practice.visualizations", "remember");
  });

  it("shows the DEV DATA badge and app info", async () => {
    const { user } = renderApp("/settings?section=about");
    expect(await screen.findByTestId("dev-data-badge")).toHaveTextContent("DEV DATA");
    expect(await screen.findByText("C:\\data\\dev.katabox.app-dev")).toBeInTheDocument();
    // Settings → Languages and runtimes: three installed, Rust not.
    await user.click(screen.getByRole("tab", { name: "Languages and runtimes" }));
    expect(await screen.findAllByText("Installed")).toHaveLength(3);
    expect(screen.getByTestId("language-rust")).not.toHaveAttribute("data-installed");
  });
});
