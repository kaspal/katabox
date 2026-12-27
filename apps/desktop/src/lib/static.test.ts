// Checks that need no rendering: i18n key parity, error-code mapping, token contrast.
import { describe, expect, it } from "vitest";
import i18next from "i18next";
import en from "@/i18n/locales/en.json";
import es from "@/i18n/locales/es.json";
import ptBR from "@/i18n/locales/pt-BR.json";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describeError, describeMessage } from "@/lib/errors";
import { resources } from "@/i18n";
import { FAMILIES as ALL_FAMILIES, THEMES as CANVAS } from "@katabox/stage/canvas";

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

const LOCALES = [
  ["en", en],
  ["es", es],
  ["pt-BR", ptBR],
] as const;

function value(res: object, key: string): unknown {
  return key.split(".").reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], res);
}

/** `{{name}}` placeholders and `$t(...)` references, sorted. */
function variables(text: string): string[] {
  return [...text.matchAll(/\{\{\s*([\w.]+)[^}]*\}\}|\$t\(([^)]*)\)/g)].map((m) => m[1] ?? `$t(${m[2]})`).sort();
}

describe("i18n resources", () => {
  it("English, Spanish and Portuguese have the same keys", () => {
    expect(keys(es).sort()).toEqual(keys(en).sort());
    expect(keys(ptBR).sort()).toEqual(keys(en).sort());
  });

  it("no translation is empty", () => {
    for (const [lang, res] of LOCALES) {
      const empty = keys(res).filter((k) => {
        const v = value(res, k);
        return typeof v !== "string" || v.trim() === "";
      });
      expect(empty, lang).toEqual([]);
    }
  });

  it("every translation keeps the English placeholders (expansion M14)", () => {
    for (const [lang, res] of LOCALES) {
      const differ = keys(en).filter((k) => {
        const v = value(res, k);
        return typeof v === "string" && variables(v).join("|") !== variables(value(en, k) as string).join("|");
      });
      expect(differ, lang).toEqual([]);
    }
  });
});

describe("generated shadcn components", () => {
  it("import cn from our utils, never the unrelated npm package \"cn\"", () => {
    const dir = path.resolve(process.cwd(), "src/components/ui");
    const bad = readdirSync(dir).filter((f) => readFileSync(path.join(dir, f), "utf8").includes('from "cn"'));
    expect(bad).toEqual([]);
  });
});

// ADR 0049: the canvas stage is the one way to draw. The stage package's SVG entries are for
// its own pictures (the splash, the README), never for the app.
it("nothing in the app draws with the SVG stage", () => {
  const dir = path.resolve(process.cwd(), "src");
  const bad = readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && /from "@katabox\/stage(?!\/canvas")/.test(readFileSync(path.join(dir, f), "utf8")));
  expect(bad).toEqual([]);
});

describe("error and message codes", () => {
  const i18n = i18next.createInstance();
  void i18n.init({ resources, lng: "es", fallbackLng: "en", initAsync: false });

  it("maps known codes to the UI language and keeps the detail", () => {
    const d = describeError(i18n, { code: "judge_busy", message: "a Run is in progress" });
    expect(d).toEqual({ summary: "Ya hay una ejecución en curso.", detail: "a Run is in progress" });
  });

  it("falls back to the English text for unknown codes", () => {
    expect(describeError(i18n, { code: "brand_new", message: "Something new" })).toEqual({
      summary: "Something new",
    });
    expect(describeMessage(i18n, { code: "exception", text: "Traceback…" })).toBe(
      "La función lanzó un error.",
    );
    expect(describeMessage(i18n, { code: "brand_new" as never, text: "English text" })).toBe(
      "English text",
    );
  });

  it("treats anything else as a generic error", () => {
    expect(describeError(i18n, new Error("boom"))).toEqual({
      summary: "Algo salió mal.",
      detail: "boom",
    });
  });
});

// --- WCAG contrast of the design tokens -----------------------------------------------

// Vitest runs from apps/desktop (jsdom has no file: import.meta.url).
const tokensCss = readFileSync(path.resolve(process.cwd(), "src/styles/tokens.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = tokensCss.indexOf(`${selector} {`);
  const body = tokensCss.slice(start, tokensCss.indexOf("\n}", start));
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const TEXT_ON = ["background", "card", "muted", "accent", "popover"];
const SEMANTIC = [
  "foreground",
  "muted-foreground",
  "primary",
  "verdict-accepted",
  "verdict-wrong",
  "verdict-error",
  "verdict-limit",
  "difficulty-easy",
  "difficulty-medium",
  "difficulty-hard",
  "status-solved",
  "status-attempted",
  "destructive",
  "syntax-keyword",
  "syntax-string",
  "syntax-number",
  "syntax-comment",
  "syntax-function",
  "syntax-type",
  "syntax-variable",
  "syntax-operator",
  "syntax-invalid",
];

// The five app themes (ADR 0042): Paper (:root), Ink (.dark), Blueprint (.dark.blueprint),
// Paper-HC (.hc) and Ink-HC (.dark.hc).
const PAPER = block(":root");
const INK = { ...PAPER, ...block(".dark") };
/** The colour families that exist as tokens too; `slab` and `slate` are the stage's own. */
const FAMILIES = ALL_FAMILIES.filter((f) => f !== "slab" && f !== "slate");
const BLUEPRINT = { ...INK, ...block(".dark.blueprint") };
const PAPER_HC = { ...PAPER, ...block(".hc") };
const INK_HC = { ...INK, ...block(".dark.hc") };
const THEMES: [string, Record<string, string>][] = [
  ["Paper", PAPER],
  ["Ink", INK],
  ["Blueprint", BLUEPRINT],
  ["Paper-HC", PAPER_HC],
  ["Ink-HC", INK_HC],
];

// Editor colour themes (editor.theme): every syntax colour, the gutter text and the current
// line on the theme's own editor surface. `paper` and `ink` keep one surface in every app
// theme; `high-ink` and `dusk` have a light and a dark variant.
const EDITOR_TEXT = [...SEMANTIC.filter((k) => k.startsWith("syntax-")), "muted-foreground", "foreground"];
const EDITOR_CASES: [string, Record<string, string>][] = [
  ["paper", block(".cm-theme-paper")],
  ["ink", block(".cm-theme-ink")],
  ...["high-ink", "dusk"].flatMap((id): [string, Record<string, string>][] => [
    [`${id} light`, block(`.cm-theme-${id}`)],
    [`${id} dark`, { ...block(`.cm-theme-${id}`), ...block(`.dark .cm-theme-${id}`) }],
  ]),
];
describe.each(EDITOR_CASES)("editor theme %s contrast (WCAG AA)", (_, t) => {
  it.each(EDITOR_TEXT)("%s is ≥ 4.5:1 on the editor surface", (fg) => {
    expect(t[fg], fg).toBeDefined();
    expect(contrast(t[fg], t.card), `${fg} on card`).toBeGreaterThanOrEqual(4.5);
  });
});
it("the stage editors keep the current line readable", () => {
  for (const id of ["paper", "ink"]) {
    const t = block(`.cm-theme-${id}`);
    expect(contrast(t.foreground, t["viz-code-line"]), id).toBeGreaterThanOrEqual(4.5);
  }
});

// High contrast (ui.contrast): text tokens reach 7:1 (WCAG AAA) on every surface; the
// semantic colours keep AA; borders, inputs, outlines and the focus ring reach 3:1.
const HC_TEXT = ["foreground", "muted-foreground", "primary", "card-foreground", "popover-foreground", "accent-foreground"];
describe.each([
  ["Paper-HC", PAPER_HC],
  ["Ink-HC", INK_HC],
])("%s (WCAG AAA text)", (_, t) => {
  it.each(HC_TEXT)("%s text is ≥ 7:1 on every surface", (fg) => {
    for (const bg of TEXT_ON) {
      expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(7);
    }
  });
  it("borders, inputs, outlines and the focus ring are ≥ 3:1 on the surfaces", () => {
    for (const line of ["border", "input", "ring", "ol"]) {
      for (const bg of ["background", "card"]) {
        expect(contrast(t[line], t[bg]), `${line} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
    }
    expect(contrast(t["primary-foreground"], t.primary)).toBeGreaterThanOrEqual(7);
  });
});

describe.each(THEMES)("%s theme contrast (WCAG AA)", (_, t) => {
  it.each(SEMANTIC)("%s text is ≥ 4.5:1 on every surface", (fg) => {
    for (const bg of [...TEXT_ON, "panel2"]) {
      expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("filled colors keep their text readable", () => {
    expect(contrast(t["primary-foreground"], t.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["destructive-foreground"], t.destructive)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["dev-badge-foreground"], t["dev-badge"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["on-ok"], t.ok), "on-ok").toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["on-bad"], t.bad), "on-bad").toBeGreaterThanOrEqual(3);
    expect(contrast(t.foreground, t["accent-soft"]), "text on the selected row").toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.foreground, t.chip), "text on chips").toBeGreaterThanOrEqual(4.5);
  });

  it("the interface's soft fills, links and chosen parts read (ADR 0052)", () => {
    const pairs: [string, string[]][] = [
      ["link", ["background", "card", "accent", "chip"]],
      ["muted-foreground", ["chip", "rail"]],
      ["foreground", ["chip-hover", "rail"]],
      ["selected-foreground", ["accent-soft"]],
      ["pick-foreground", ["pick"]],
      ["verdict-accepted", ["ok-soft"]],
      ["verdict-error", ["warn-soft"]],
      ["verdict-wrong", ["bad-soft"]],
      ["fire", ["background", "card"]],
      ["foreground", ["ok-soft", "warn-soft", "bad-soft", "violet-soft"]],
    ];
    for (const [fg, on] of pairs) for (const bg of on) {
      expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("solid pieces: the ink outline stands out (≥ 3:1)", () => {
    for (const bg of ["background", "card", "panel2", "chip"]) {
      expect(contrast(t.ol, t[bg]), `ol on ${bg}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("stage families: text on fills reads, marks stand out (≥ 4.5:1 / ≥ 3:1)", () => {
    for (const f of FAMILIES) {
      for (const shade of ["top", "base"]) {
        expect(contrast(t["on-fam"], t[`fam-${f}-${shade}`]), `on-fam on ${f}-${shade}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const bg of ["background", "card"]) {
        expect(contrast(t[`fam-${f}-mark`], t[bg]), `${f}-mark on ${bg}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("heatmap levels grow in contrast and the busiest stands out (≥ 3:1, WCAG 1.4.11)", () => {
    const levels = [0, 1, 2, 3, 4].map((i) => contrast(t[`heat-${i}`], t.card));
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i], `heat-${i} vs heat-${i - 1}`).toBeGreaterThan(levels[i - 1]);
    }
    expect(levels[4]).toBeGreaterThanOrEqual(3);
  });

  it("the complexity chart's lines stand out (≥ 3:1, WCAG 1.4.11)", () => {
    for (const line of ["chart-you", "chart-ref"]) {
      for (const bg of ["background", "card"]) {
        expect(contrast(t[line], t[bg]), `${line} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("what the visualizer and the code of a topic mark in their text reads (ADR 0027, 0029)", () => {
    for (const bg of ["background", "card"]) {
      for (const text of ["viz-pointer", "viz-changed"]) {
        expect(contrast(t[text], t[bg]), `${text} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(t.foreground, t["viz-code-line"])).toBeGreaterThanOrEqual(4.5);
  });

  it("the focus ring stands out (≥ 3:1)", () => {
    for (const bg of ["background", "card"]) {
      expect(contrast(t.ring, t[bg]), `ring on ${bg}`).toBeGreaterThanOrEqual(3);
    }
  });
});

// The canvas stage (ADR 0049) cannot read CSS tokens, so its colours exist twice.
describe("canvas stage themes", () => {
  const hex = (c: readonly number[]) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  it.each([
    ["blueprint", BLUEPRINT],
    ["paper-hc", PAPER_HC],
    ["ink-hc", INK_HC],
  ] as const)("%s is tokens.css", (id, t) => {
    const c = CANVAS[id];
    // Ink-HC has two lighter sides, so that text on them reaches 7:1.
    const own = id === "ink-hc" ? ["violet", "red"] : [];
    for (const f of FAMILIES) {
      const [top, base, side, line] = c.fam[f];
      expect([hex(top), hex(side)], f).toEqual([t[`fam-${f}-top`], t[`fam-${f}-side`]]);
      if (!own.includes(f)) expect(hex(base), f).toBe(t[`fam-${f}-base`]);
      expect(hex(line), `${f} outline`).toBe(id === "blueprint" ? t[`fam-${f}-mark`] : t.ol);
    }
    expect([hex(c.bg), hex(c.ink), hex(c.muted)]).toEqual([t.background, t.foreground, t["muted-foreground"]]);
  });
  // Paper and Ink keep the shades approved with the proof: each is closest to its own token.
  it.each([
    ["paper", PAPER],
    ["ink", INK],
  ] as const)("%s has the hues of tokens.css", (id, t) => {
    const parts = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
    for (const f of FAMILIES) {
      const mine = CANVAS[id].fam[f][1];
      const far = (g: string) => Math.hypot(...parts(t[`fam-${g}-base`]).map((v, k) => v - mine[k]));
      expect([...FAMILIES].sort((a, b) => far(a) - far(b))[0], f).toBe(f);
    }
    expect(contrast(hex(CANVAS[id].bg), t.background)).toBeLessThan(1.05);
  });
});
