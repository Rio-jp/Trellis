// Builds the minimal Java runtime bundled with Trellis (src-tauri/resources/jre) with jlink,
// so users do not need to install Java. Requires a JDK 21 (JAVA_HOME or jlink on PATH).
//
//   node scripts/build-jre.mjs            build if missing
//   node scripts/build-jre.mjs --force    rebuild
//   node scripts/build-jre.mjs --optional skip quietly when no JDK is available (local dev)
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

// Found with `jdeps --print-module-deps --ignore-missing-deps plantuml.jar`.
const MODULES = ["java.base", "java.desktop", "java.logging", "java.prefs", "java.scripting", "java.xml"];
const REQUIRED_MAJOR = 21;

const root = resolve(import.meta.dirname, "..");
const out = join(root, "src-tauri", "resources", "jre");
const force = process.argv.includes("--force");
const optional = process.argv.includes("--optional");
const exe = process.platform === "win32" ? ".exe" : "";

if (existsSync(join(out, "bin", `java${exe}`)) && !force) {
  console.log(`[trellis] bundled Java runtime already exists: ${out}`);
  process.exit(0);
}

function findJdkTool(name) {
  const candidates = [];
  if (process.env.JAVA_HOME) candidates.push(join(process.env.JAVA_HOME, "bin", `${name}${exe}`));
  candidates.push(`${name}${exe}`);
  for (const c of candidates) {
    try {
      execFileSync(c, ["--version"], { stdio: "pipe" });
      return c;
    } catch {
      // try the next one
    }
  }
  return null;
}

const jlink = findJdkTool("jlink");
if (!jlink) {
  const msg = `[trellis] jlink not found. Install a JDK ${REQUIRED_MAJOR} and set JAVA_HOME to bundle Java.`;
  if (optional) {
    console.log(`${msg} Skipping (the app will use the Java installed on this PC).`);
    process.exit(0);
  }
  console.error(msg);
  process.exit(1);
}
const version = execFileSync(jlink, ["--version"], { encoding: "utf8" }).trim();
if (Number.parseInt(version, 10) !== REQUIRED_MAJOR) {
  console.error(`[trellis] jlink ${version} found, but JDK ${REQUIRED_MAJOR} is required.`);
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
console.log(`[trellis] Building the bundled Java runtime with jlink ${version} ...`);
execFileSync(
  jlink,
  [
    "--add-modules", MODULES.join(","),
    "--strip-debug",
    "--no-man-pages",
    "--no-header-files",
    "--compress=zip-6",
    "--output", out,
  ],
  { stdio: "inherit" },
);
console.log(`[trellis] Saved ${out}`);
