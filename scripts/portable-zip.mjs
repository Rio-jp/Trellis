// Packs the portable edition (no installer) from the output of `tauri build`:
//   Trellis_<version>_x64-portable.zip
//     Trellis.exe, plantuml.jar, jre/, LICENSE.txt, THIRD_PARTY_NOTICES.md, trellis.portable
// The `trellis.portable` marker makes the app keep its data in `data/` next to the
// executable and offer the download page instead of self-updating.
//
//   node scripts/portable-zip.mjs --out release-assets
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const arg = (name, def) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : def);
const out = resolve(root, arg("--out", "release-assets"));
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const release = join(root, "src-tauri", "target", "release");
const resources = join(root, "src-tauri", "resources");

const exe = join(release, "trellis.exe");
for (const p of [exe, join(resources, "plantuml.jar"), join(resources, "jre", "bin", "java.exe")]) {
  if (!existsSync(p)) throw new Error(`${p} is missing (run tauri build with the bundled Java first)`);
}

const name = `Trellis_${version}_x64-portable`;
const stage = join(root, "src-tauri", "target", "portable", "Trellis");
rmSync(join(root, "src-tauri", "target", "portable"), { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
copyFileSync(exe, join(stage, "Trellis.exe"));
copyFileSync(join(resources, "plantuml.jar"), join(stage, "plantuml.jar"));
cpSync(join(resources, "jre"), join(stage, "jre"), { recursive: true });
copyFileSync(join(root, "LICENSE"), join(stage, "LICENSE.txt"));
copyFileSync(join(root, "THIRD_PARTY_NOTICES.md"), join(stage, "THIRD_PARTY_NOTICES.md"));
writeFileSync(
  join(stage, "trellis.portable"),
  [
    "This file marks the portable edition of Trellis.",
    "Settings and open tabs are kept in the data folder next to Trellis.exe.",
    "To update, download the new zip from https://github.com/Rio-jp/Trellis/releases/latest",
    "and replace the files (keep the data folder).",
    "",
    "Trellis のポータブル版であることを示すファイルです。",
    "設定や開いていたタブは Trellis.exe と同じ場所の data フォルダに保存されます。",
    "更新するときは新しい zip をダウンロードし、data フォルダを残してファイルを置き換えてください。",
    "",
  ].join("\r\n"),
);

mkdirSync(out, { recursive: true });
const zip = join(out, `${name}.zip`);
rmSync(zip, { force: true });
// Windows' bundled bsdtar writes zip archives (-a picks the format from the extension).
const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\Windows", "System32", "tar.exe") : "tar";
execFileSync(tar, ["-a", "-c", "-f", zip, "-C", join(stage, ".."), "Trellis"], { stdio: "inherit" });
console.log(`[trellis] Saved ${zip}`);
