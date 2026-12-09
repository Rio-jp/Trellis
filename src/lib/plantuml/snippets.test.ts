// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang, type Lang } from "../i18n";
import type { DiagramType } from "./detect";
import { snippetLines, snippetsFor } from "./snippets";

const TYPES: DiagramType[] = [
  "sequence", "class", "object", "usecase", "activity", "component", "deployment", "state", "timing", "er", "mindmap",
  "wbs", "gantt", "json", "yaml", "salt", "nwdiag", "chronology", "ebnf", "regex", "math", "other",
];
const LANGS: Lang[] = ["ja", "en"];

const initialLang = getLang();
afterEach(() => setLang(initialLang));

function lines(type: DiagramType, lang: Lang, label: string): string[] {
  setLang(lang);
  const s = snippetsFor(type).find((x) => x.label === label);
  if (!s) throw new Error(`no snippet ${label} for ${type}`);
  return snippetLines(s);
}

describe("snippetLines", () => {
  it("puts fill at $0, or nothing without one", () => {
    expect(snippetLines({ label: "x", text: "actor $0", fill: "アクター" })).toEqual(["actor アクター"]);
    expect(snippetLines({ label: "x", text: "A --> B$0" })).toEqual(["A --> B"]);
    expect(snippetLines({ label: "x", text: "a\n$0\nb", fill: "m" })).toEqual(["a", "m", "b"]);
  });
});

describe("snippetsFor notes", () => {
  it("usecase note is filled in", () => {
    expect(lines("usecase", "ja", "ノート")).toEqual(['note "メモ" as N1']);
    expect(lines("usecase", "en", "Note")).toEqual(['note "Note" as N1']);
  });

  it("activity note is the floating form", () => {
    expect(lines("activity", "ja", "ノート")).toEqual(["floating note right: メモ"]);
    expect(lines("activity", "en", "Note")).toEqual(["floating note right: Note"]);
  });

  it("types without a working note form do not offer one", () => {
    for (const lang of LANGS) {
      setLang(lang);
      for (const type of ["mindmap", "gantt", "wbs", "timing"] as DiagramType[]) {
        expect(snippetsFor(type).some((s) => /note/.test(s.text) && s.common)).toBe(false);
      }
    }
  });
});

describe("snippetsFor inserted as whole lines", () => {
  it("never leaves an empty slot or a bare keyword", () => {
    for (const lang of LANGS) {
      setLang(lang);
      for (const type of TYPES) {
        for (const s of snippetsFor(type)) {
          const text = snippetLines(s).join("\n");
          const where = `${lang}/${type}/${s.label}`;
          expect(text, where).not.toContain("$0");
          expect(text, where).not.toMatch(/""/);
          expect(text, where).not.toMatch(/\[\s*\]/);
          expect(text, where).not.toMatch(/\(\s*\)\s*$/m); // `() "name"` (interface) has a name after it
          for (const line of snippetLines(s)) {
            expect(line, where).not.toMatch(/^\s*(actor|participant|database|state|title|node|cloud|artifact|usecase|class|interface|enum|object|map|package|partition|activate|deactivate|\*+|-|\|\|?)\s*$/);
            expect(line, where).not.toMatch(/(-->|\.>|<\.|:|\bas)\s*$/);
          }
        }
      }
    }
  });
});
