// KataBox Preview: a private Windows test build that installs beside the real KataBox and
// shares nothing with it (`pnpm preview:build`). Never publish, tag or sign it.
//
// The names live in apps/desktop/src-tauri/tauri.preview.conf.json; the cargo feature
// `preview` gives it its own keychain entries; VITE_KATABOX_PREVIEW=1 adds the PREVIEW
// badge, the amber logo and its version in Settings › About. The checks below run before the build (on the
// configuration) and after it (on what the build really used); one shared name stops it.
//   node scripts/preview-build.mjs           build and check
//   node scripts/preview-build.mjs --check   check the configuration only
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const tauriDir = path.join(root, "apps/desktop/src-tauri");
const json = (f) => JSON.parse(fs.readFileSync(path.join(tauriDir, f), "utf8"));
const fail = (errors) => {
  if (!errors.length) return;
  for (const e of errors) console.error(`error: ${e}`);
  process.exit(1);
};

/** JSON merge patch (RFC 7396), as Tauri merges a config overlay. */
function merge(base, patch) {
  if (patch === null || typeof patch !== "object" || Array.isArray(patch)) return patch;
  const out = base && typeof base === "object" && !Array.isArray(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = merge(out[k], v);
  }
  return out;
}

const real = json("tauri.conf.json");
const preview = merge(real, json("tauri.preview.conf.json"));
const REAL_EXE = real.mainBinaryName ?? "katabox-desktop";
const REAL_KEYS = /\(false, false\) => "([^"]+)"/.exec(fs.readFileSync(path.join(root, "crates/kb-tutor/src/keys.rs"), "utf8"))?.[1];
const PREVIEW_KEYS = /\(true, _\) => "([^"]+)"/.exec(fs.readFileSync(path.join(root, "crates/kb-tutor/src/keys.rs"), "utf8"))?.[1];

function checkConfig() {
  const errors = [];
  const differs = (what, a, b) => {
    if (!a || !b || a.toLowerCase() === b.toLowerCase()) errors.push(`${what}: "${b}" is not the preview's own name`);
  };
  differs("productName", real.productName, preview.productName);
  differs("identifier", real.identifier, preview.identifier);
  differs("mainBinaryName", REAL_EXE, preview.mainBinaryName);
  differs("version", real.version, preview.version);
  differs("keychain service", REAL_KEYS, PREVIEW_KEYS);
  differs("icon", real.bundle.windows.nsis.installerIcon, preview.bundle.windows.nsis.installerIcon);
  preview.bundle.icon.forEach((icon) => real.bundle.icon.includes(icon) && errors.push(`icon: ${icon} is the real app's`));
  if (preview.bundle.windows.nsis.installerHooks) errors.push("installerHooks: the preview must have none (katabox:// and the sandbox cleanup)");
  if (JSON.stringify(preview.bundle.targets) !== '["nsis"]') errors.push("targets: only nsis (the MSI has its own hooks)");
  // The overlay replaces the whole window list: everything but the title must follow the real app.
  const plain = (c) => JSON.stringify(c.app.windows.map((w) => ({ ...w, title: "" })));
  if (plain(real) !== plain(preview)) errors.push("app.windows: differs from tauri.conf.json in more than the title");
  if (!preview.app.windows.every((w) => w.title === preview.productName)) errors.push("app.windows: a window has another title");
  if (JSON.stringify(real.app.security) !== JSON.stringify(preview.app.security)) errors.push("app.security: the CSP must not change");
  fail(errors);
  console.log(`preview config ok: ${preview.productName}, ${preview.identifier}, ${preview.mainBinaryName}.exe, keys ${PREVIEW_KEYS}, no installer hooks`);
}

/** What the build really used: the generated NSIS script and the executable. */
function checkBuild(started) {
  const target = process.env.CARGO_TARGET_DIR ?? path.join(root, "target");
  const nsi = path.join(target, "release/nsis/x64/installer.nsi");
  const exe = path.join(target, `release/${preview.mainBinaryName}.exe`);
  const setup = path.join(target, `release/bundle/nsis/${preview.productName}_${preview.version}_x64-setup.exe`);
  const errors = [nsi, exe, setup].filter((f) => !fs.existsSync(f) || fs.statSync(f).mtimeMs < started).map((f) => `${f} was not written by this build`);
  fail(errors);
  const script = fs.readFileSync(nsi, "utf8");
  const define = (name) => new RegExp(`^!define ${name} "([^"]*)"`, "m").exec(script)?.[1];
  for (const [name, want] of Object.entries({ PRODUCTNAME: preview.productName, BUNDLEID: preview.identifier, MAINBINARYNAME: preview.mainBinaryName, VERSION: preview.version }))
    if (define(name) !== want) errors.push(`installer.nsi: ${name} is "${define(name)}", expected "${want}"`);
  if (/hooks\.nsh|Software\\Classes\\katabox|uninstall-cleanup/i.test(script)) errors.push("installer.nsi: it contains the real app's hooks");
  const bytes = fs.readFileSync(exe);
  const has = (s) => bytes.includes(Buffer.from(s, "utf8")) || bytes.includes(Buffer.from(s, "utf16le"));
  if (!has(preview.identifier)) errors.push(`${preview.mainBinaryName}.exe does not contain ${preview.identifier}`);
  if (has(real.identifier)) errors.push(`${preview.mainBinaryName}.exe contains the real identifier ${real.identifier}`);
  fail(errors);
  console.log(`preview build ok: ${setup}`);
}

checkConfig();
if (!process.argv.includes("--check")) {
  const env = { ...process.env, VITE_KATABOX_PREVIEW: "1" };
  const run = (cmd) => execSync(cmd, { cwd: root, env, stdio: "inherit" });
  const started = Date.now();
  run("node scripts/gen-notices.mjs");
  run("pnpm --filter @katabox/desktop tauri build --config src-tauri/tauri.preview.conf.json --features preview --bundles nsis");
  checkBuild(started);
}
