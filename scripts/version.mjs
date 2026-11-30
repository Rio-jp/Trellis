// Version and release-notes helper (see CONTRIBUTING.md "Versions and the changelog").
//
//   node scripts/version.mjs check                 versions agree + both changelogs have a section for it
//   node scripts/version.mjs bump <x.y.z>          sets the version everywhere and adds changelog sections
//   node scripts/version.mjs notes [x.y.z] [--lang en|ja] [--format release|update]
//        --lang en|ja        one language only
//        --format release    GitHub release notes (default): English, then Japanese
//        --format update     in-app update notes (latest.json): Japanese, the "### English" marker, English.
//                            Japanese comes first so that versions before 0.3.0 (Japanese only) show it
//                            normally; newer apps split at the marker and show the user's language.
//   node scripts/version.mjs current               prints the version
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const file = (p) => resolve(root, p);
const read = (p) => readFileSync(file(p), "utf8");
const SEMVER = /^\d+\.\d+\.\d+$/;

/** Every place that carries the app version. */
const SOURCES = [
  {
    path: "package.json",
    get: (s) => JSON.parse(s).version,
    set: (s, v) => s.replace(/("version":\s*")[^"]+(")/, `$1${v}$2`),
  },
  {
    path: "package-lock.json",
    get: (s) => {
      const j = JSON.parse(s);
      return j.version === j.packages?.[""]?.version ? j.version : `${j.version} / ${j.packages?.[""]?.version}`;
    },
    // The root entry and packages[""] (the first two "version" fields).
    set: (s, v) => {
      let n = 0;
      return s.replace(/("version":\s*")[^"]+(")/g, (m, a, b) => (n++ < 2 ? `${a}${v}${b}` : m));
    },
  },
  {
    path: "src-tauri/tauri.conf.json",
    get: (s) => JSON.parse(s).version,
    set: (s, v) => s.replace(/("version":\s*")[^"]+(")/, `$1${v}$2`),
  },
  {
    path: "src-tauri/Cargo.toml",
    get: (s) => /^\[package\][\s\S]*?^version\s*=\s*"([^"]+)"/m.exec(s)?.[1],
    set: (s, v) => s.replace(/^(\[package\][\s\S]*?^version\s*=\s*")[^"]+(")/m, `$1${v}$2`),
  },
  {
    path: "src-tauri/Cargo.lock",
    get: (s) => /name = "trellis"\nversion = "([^"]+)"/.exec(s)?.[1],
    set: (s, v) => s.replace(/(name = "trellis"\nversion = ")[^"]+(")/, `$1${v}$2`),
  },
];

/** Changelogs: the English one is primary; every version needs a section in each. */
const CHANGELOGS = [
  { path: "CHANGELOG.md", lang: "en", headings: ["Added", "Improved", "Fixed"] },
  { path: "CHANGELOG.ja.md", lang: "ja", headings: ["追加", "改善", "修正"] },
];

/** Separates the Japanese and English parts of the in-app update notes (see src/lib/updater.ts). */
export const UPDATE_NOTES_MARKER = "### English";

/** Body of the `## [version]` section of the changelog (without its heading). */
export function notesFor(changelog, version) {
  const lines = changelog.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((l) => new RegExp(`^##\\s*\\[${version.replace(/\./g, "\\.")}\\]`).test(l));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && /^##\s/.test(l));
  if (end < 0) end = lines.length;
  return lines.slice(start + 1, end).join("\n").trim();
}

function versions() {
  return SOURCES.map((s) => ({ path: s.path, version: s.get(read(s.path)) }));
}

function fail(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const cmd = args[0];
const positional = args.slice(1).filter((a, i, all) => !a.startsWith("--") && !(i > 0 && all[i - 1].startsWith("--")));
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const current = () => versions()[0].version;

if (cmd === "check") {
  const all = versions();
  const v = all[0].version;
  const wrong = all.filter((x) => x.version !== v);
  if (wrong.length) fail(`Versions differ (${v}):\n${wrong.map((x) => `  ${x.path}: ${x.version}`).join("\n")}\n→ run: node scripts/version.mjs bump ${v}`);
  if (!SEMVER.test(v)) fail(`The version must be x.y.z: ${v}`);
  for (const { path } of CHANGELOGS) {
    const notes = notesFor(read(path), v);
    if (notes === null) fail(`${path} has no "## [${v}]" section`);
    if (!/^[ \t]*-[ \t]+\S/m.test(notes)) fail(`${path} "## [${v}]" has no "- …" items`);
    if (/^[ \t]*-[ \t]*$/m.test(notes)) fail(`${path} "## [${v}]" has an empty "- " item`);
    if (notes.split("\n").some((l) => l.trim() === UPDATE_NOTES_MARKER)) fail(`${path} "## [${v}]" must not contain the line "${UPDATE_NOTES_MARKER}"`);
  }
  console.log(`✔ version ${v} (${all.map((x) => x.path).join(", ")}) / ${CHANGELOGS.map((x) => x.path).join(", ")} OK`);
} else if (cmd === "bump") {
  const next = positional[0];
  if (!next || !SEMVER.test(next)) fail("usage: node scripts/version.mjs bump <x.y.z>");
  for (const s of SOURCES) writeFileSync(file(s.path), s.set(read(s.path), next));
  const date = new Date().toISOString().slice(0, 10);
  for (const { path, headings } of CHANGELOGS) {
    const log = read(path);
    if (notesFor(log, next) !== null) continue;
    const section = `## [${next}] - ${date}\n\n${headings.map((h) => `### ${h}\n\n- \n\n`).join("")}`;
    const at = log.search(/^##\s/m);
    writeFileSync(file(path), at < 0 ? `${log.trimEnd()}\n\n${section}` : log.slice(0, at) + section + log.slice(at));
    console.log(`Added ## [${next}] to ${path}. Fill in the changes and remove empty headings.`);
  }
  console.log(`Version set to ${next}: ${SOURCES.map((s) => s.path).join(", ")}`);
} else if (cmd === "notes") {
  const v = positional[0] ?? current();
  const notes = {};
  for (const { path, lang } of CHANGELOGS) {
    notes[lang] = notesFor(read(path), v);
    if (notes[lang] === null) fail(`${path} has no "## [${v}]" section`);
  }
  const lang = option("--lang");
  const format = option("--format") ?? "release";
  let out;
  if (lang) {
    if (!(lang in notes)) fail(`unknown language: ${lang}`);
    out = notes[lang];
  } else if (format === "update") {
    out = `${notes.ja}\n\n${UPDATE_NOTES_MARKER}\n\n${notes.en}`;
  } else if (format === "release") {
    out = `${notes.en}\n\n---\n\n<details><summary>日本語</summary>\n\n${notes.ja}\n\n</details>`;
  } else {
    fail(`unknown format: ${format}`);
  }
  process.stdout.write(`${out}\n`);
} else if (cmd === "current") {
  process.stdout.write(`${current()}\n`);
} else {
  fail("usage: node scripts/version.mjs <check | bump <x.y.z> | notes [x.y.z] [--lang en|ja] [--format release|update] | current>");
}
