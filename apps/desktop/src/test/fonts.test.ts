// The CSP allows fonts from the app's own files only (`font-src 'self'`): a font the build
// writes into the style sheet as a data: URL never loads, and KaTeX's large brackets were
// drawn with a fallback. Vite inlines any file under 4 KB unless the config says otherwise.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const FONTS = path.resolve(import.meta.dirname, "../../node_modules/katex/dist/fonts");

it("no font is written into the style sheet, where the CSP would block it", async () => {
  // Named by its extension: `tsc -b` may leave an old vite.config.js beside it.
  const file = "../../vite.config.ts";
  const { default: config } = (await import(/* @vite-ignore */ file)) as { default: unknown };
  const csp = readFileSync(path.resolve(import.meta.dirname, "../../src-tauri/tauri.conf.json"), "utf8");
  expect(csp).toContain("font-src 'self';");
  const build = (config as (env: { mode: string; command: "build" }) => { build: { assetsInlineLimit: (file: string) => boolean | undefined } })({ mode: "production", command: "build" }).build;
  const files = readdirSync(FONTS).map((f) => path.join(FONTS, f));
  // The fault needs a small font to be there at all.
  expect(files.some((f) => statSync(f).size < 4096)).toBe(true);
  for (const f of files) expect(build.assetsInlineLimit(f), f).toBe(false);
  expect(build.assetsInlineLimit("icon.svg")).toBeUndefined();
});
