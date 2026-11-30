// Version and release-notes helper (see CLAUDE.md "リリースと更新のルール").
//
//   node scripts/version.mjs check            versions agree + CHANGELOG has a section for it
//   node scripts/version.mjs bump <x.y.z>     sets the version everywhere and adds a CHANGELOG section
//   node scripts/version.mjs notes [x.y.z]    prints the CHANGELOG section (release / update notes)
//   node scripts/version.mjs current          prints the version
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

const CHANGELOG = "CHANGELOG.md";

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

const [cmd, arg] = process.argv.slice(2);
const current = () => versions()[0].version;

if (cmd === "check") {
  const all = versions();
  const v = all[0].version;
  const wrong = all.filter((x) => x.version !== v);
  if (wrong.length) fail(`バージョンが一致しません (${v}):\n${wrong.map((x) => `  ${x.path}: ${x.version}`).join("\n")}\n→ node scripts/version.mjs bump ${v} で揃えてください`);
  if (!SEMVER.test(v)) fail(`バージョンは x.y.z 形式にしてください: ${v}`);
  const notes = notesFor(read(CHANGELOG), v);
  if (notes === null) fail(`${CHANGELOG} に "## [${v}]" の節がありません`);
  if (!/^[ \t]*-[ \t]+\S/m.test(notes)) fail(`${CHANGELOG} の "## [${v}]" に変更点 ("- …") がありません`);
  if (/^[ \t]*-[ \t]*$/m.test(notes)) fail(`${CHANGELOG} の "## [${v}]" に空の項目 ("- ") が残っています`);
  console.log(`✔ version ${v} (${all.map((x) => x.path).join(", ")}) / ${CHANGELOG} OK`);
} else if (cmd === "bump") {
  if (!arg || !SEMVER.test(arg)) fail("使い方: node scripts/version.mjs bump <x.y.z>");
  for (const s of SOURCES) writeFileSync(file(s.path), s.set(read(s.path), arg));
  const log = read(CHANGELOG);
  if (notesFor(log, arg) === null) {
    const date = new Date().toISOString().slice(0, 10);
    const section = `## [${arg}] - ${date}\n\n### 追加\n\n- \n\n### 改善\n\n- \n\n### 修正\n\n- \n\n`;
    const at = log.search(/^##\s/m);
    writeFileSync(file(CHANGELOG), at < 0 ? `${log.trimEnd()}\n\n${section}` : log.slice(0, at) + section + log.slice(at));
    console.log(`${CHANGELOG} に ## [${arg}] を追加しました。変更点を書き、空の見出しは消してください。`);
  }
  console.log(`version ${arg} に更新しました: ${SOURCES.map((s) => s.path).join(", ")}`);
} else if (cmd === "notes") {
  const v = arg ?? current();
  const notes = notesFor(read(CHANGELOG), v);
  if (notes === null) fail(`${CHANGELOG} に "## [${v}]" の節がありません`);
  process.stdout.write(`${notes}\n`);
} else if (cmd === "current") {
  process.stdout.write(`${current()}\n`);
} else {
  fail("使い方: node scripts/version.mjs <check | bump <x.y.z> | notes [x.y.z] | current>");
}
