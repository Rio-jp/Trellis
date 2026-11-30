import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { lineEditsToChanges } from "./cmEdits";
import { applyLineEditsToText, type LineEdit } from "./lineEdits";

function viaCodeMirror(text: string, edits: LineEdit[]): string {
  const state = EditorState.create({ doc: text });
  return state.update({ changes: lineEditsToChanges(state.doc, edits) }).state.doc.toString();
}

const DOC = "a\nb\nc\nd";

const CASES: Array<[string, LineEdit[]]> = [
  ["replace", [{ kind: "replace", line: 1, text: "B" }]],
  ["delete middle", [{ kind: "delete", line: 1, endLine: 2 }]],
  ["delete last", [{ kind: "delete", line: 3, endLine: 3 }]],
  ["delete first", [{ kind: "delete", line: 0, endLine: 0 }]],
  ["insert middle", [{ kind: "insert", before: 2, lines: ["x", "y"] }]],
  ["insert end", [{ kind: "insert", before: 4, lines: ["z"] }]],
  [
    "insert + replace same line",
    [
      { kind: "insert", before: 1, lines: ["loop"] },
      { kind: "replace", line: 1, text: "  b" },
      { kind: "replace", line: 2, text: "  c" },
      { kind: "insert", before: 3, lines: ["end"] },
    ],
  ],
  [
    "swap lines",
    [
      { kind: "replace", line: 0, text: "b" },
      { kind: "replace", line: 1, text: "a" },
    ],
  ],
  [
    "delete + insert at top",
    [
      { kind: "delete", line: 1, endLine: 1 },
      { kind: "delete", line: 3, endLine: 3 },
      { kind: "insert", before: 0, lines: ["d", "b"] },
    ],
  ],
];

describe("lineEditsToChanges", () => {
  for (const [name, edits] of CASES) {
    it(name, () => {
      expect(viaCodeMirror(DOC, edits)).toBe(applyLineEditsToText(DOC, edits));
    });
  }
});
