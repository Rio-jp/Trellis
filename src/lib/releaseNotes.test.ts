import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { pickReleaseNotes } from "./releaseNotes";

describe("pickReleaseNotes", () => {
  const body = "### 追加\n\n- 日本語の項目\n\n### English\n\n### Added\n\n- English item\n";

  it("picks the user's language", () => {
    expect(pickReleaseNotes(body, "ja")).toBe("### 追加\n\n- 日本語の項目");
    expect(pickReleaseNotes(body, "en")).toBe("### Added\n\n- English item");
  });

  it("shows notes without the marker as they are", () => {
    expect(pickReleaseNotes("### 修正\n\n- x\n", "en")).toBe("### 修正\n\n- x");
  });

  it("matches what the release workflow writes", () => {
    const update = execFileSync("node", ["scripts/version.mjs", "notes", "--format", "update"], { encoding: "utf8" });
    const ja = execFileSync("node", ["scripts/version.mjs", "notes", "--lang", "ja"], { encoding: "utf8" });
    const en = execFileSync("node", ["scripts/version.mjs", "notes", "--lang", "en"], { encoding: "utf8" });
    expect(pickReleaseNotes(update, "ja")).toBe(ja.trim());
    expect(pickReleaseNotes(update, "en")).toBe(en.trim());
  });
});
