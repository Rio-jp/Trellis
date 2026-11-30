// Collects the signed installers of `tauri build` and writes the updater manifest
// (latest.json) that installed apps download to check for a new version.
//
//   node scripts/updater-manifest.mjs --repo Rio-jp/Trellis --notes notes.md --out release-assets
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, def) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : def);
const repo = arg("--repo");
const out = resolve(root, arg("--out", "release-assets"));
const notesFile = arg("--notes");
const bundle = resolve(root, arg("--bundle", "src-tauri/target/release/bundle"));
if (!repo) throw new Error("--repo <owner/name> is required");

const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const tag = `v${version}`;
const notes = notesFile ? readFileSync(resolve(root, notesFile), "utf8").trim() : "";

/** The installer of a bundle kind for this version, with its updater signature. */
function find(kind, suffix) {
  const dir = join(bundle, kind);
  if (!existsSync(dir)) return null;
  const name = readdirSync(dir).find((f) => f.includes(`_${version}_`) && f.endsWith(suffix));
  if (!name) return null;
  const sig = join(dir, `${name}.sig`);
  if (!existsSync(sig)) throw new Error(`${name}.sig がありません (TAURI_SIGNING_PRIVATE_KEY を設定してビルドしてください)`);
  return { name, path: join(dir, name), signature: readFileSync(sig, "utf8").trim() };
}

const nsis = find("nsis", "-setup.exe");
const msi = find("msi", ".msi");
if (!nsis) throw new Error(`NSIS インストーラ (${version}) が ${bundle} にありません`);

mkdirSync(out, { recursive: true });
const url = (name) => `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(name)}`;
const platforms = {};
for (const [key, item] of [
  ["windows-x86_64", nsis],
  ["windows-x86_64-nsis", nsis],
  ["windows-x86_64-msi", msi],
]) {
  if (!item) continue;
  platforms[key] = { signature: item.signature, url: url(item.name) };
}
for (const item of [nsis, msi]) if (item) copyFileSync(item.path, join(out, item.name));

const manifest = { version, notes, pub_date: new Date().toISOString(), platforms };
writeFileSync(join(out, "latest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${out}: ${readdirSync(out).join(", ")}`);
