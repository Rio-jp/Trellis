// Downloads the PlantUML engine (MIT build) into src-tauri/resources/ and verifies its SHA-256.
// The jar is bundled with the app so that Trellis renders fully offline.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = "1.2025.10";
const URL = `https://github.com/plantuml/plantuml/releases/download/v${VERSION}/plantuml-mit-${VERSION}.jar`;
const SHA256 = "a0e2f8f176e812fe1118246e4ffbf2d9c2bf2a0977024b3d533459f5e2df838c";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const target = resolve(root, "src-tauri", "resources", "plantuml.jar");

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

if (existsSync(target) && sha256(readFileSync(target)) === SHA256) {
  console.log(`[trellis] PlantUML ${VERSION} already present: ${target}`);
  process.exit(0);
}

console.log(`[trellis] Downloading PlantUML ${VERSION} ...`);
const res = await fetch(URL, { redirect: "follow" });
if (!res.ok) {
  console.error(`[trellis] Download failed: HTTP ${res.status}`);
  process.exit(1);
}
const buf = Buffer.from(await res.arrayBuffer());
const actual = sha256(buf);
if (actual !== SHA256) {
  console.error(`[trellis] SHA-256 mismatch!\n  expected ${SHA256}\n  actual   ${actual}`);
  process.exit(1);
}
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, buf);
console.log(`[trellis] Saved ${target} (${(buf.length / 1024 / 1024).toFixed(1)} MB)`);
