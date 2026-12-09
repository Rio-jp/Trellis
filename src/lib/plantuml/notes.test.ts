// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { findBlocks } from "./blocks";
import { parseClassModel } from "./classModel";
import { applyLineEditsToText } from "./lineEdits";
import { addNote, deleteNote, parseNotes, updateNote } from "./notes";
import { parseSequenceModel } from "./sequenceModel";
import { buildHitMap, sanitizeSvg } from "./svgMap";

const CLS = `@startuml
class A
class B
A --> B
note right of A : 右のメモ
note "浮いたメモ" as N1
N1 .. B
note top of B
  複数行の
  メモ
end note
@enduml`;

const SEQ = `@startuml
participant A
participant B
A -> B : hi
note right of A : 右メモ
note over A, B
  重ねたメモ
end note
note across : 横断メモ
@enduml`;

const lines = (s: string) => s.split("\n");
const fixture = (n: string) => readFileSync(resolve(__dirname, "__fixtures__", n), "utf-8");

describe("notes", () => {
  it("parses all note forms", () => {
    const notes = parseNotes(lines(CLS), findBlocks(CLS)[0]);
    expect(notes.map((n) => [n.line, n.endLine, n.position, n.target, n.alias, n.text])).toEqual([
      [4, 4, "right", "A", "", "右のメモ"],
      [5, 5, "floating", "", "N1", "浮いたメモ"],
      [7, 10, "top", "B", "", "複数行の\nメモ"],
    ]);
    const seq = parseNotes(lines(SEQ), findBlocks(SEQ)[0]);
    expect(seq.map((n) => [n.position, n.target, n.text])).toEqual([
      ["right", "A", "右メモ"],
      ["over", "A, B", "重ねたメモ"],
      ["across", "", "横断メモ"],
    ]);
  });

  it("does not treat floating note aliases as classes", () => {
    const m = parseClassModel(CLS, findBlocks(CLS)[0], "class");
    expect(m.entities.map((e) => e.id)).toEqual(["A", "B"]);
    expect(m.notes).toHaveLength(3);
  });

  it("updates text (single <-> multi line), position and target", () => {
    const [right, , multi] = parseNotes(lines(CLS), findBlocks(CLS)[0]);
    expect(applyLineEditsToText(CLS, updateNote(right, { text: "一行目\n二行目" }).edits)).toContain("note right of A\n  一行目\n  二行目\nend note\nnote \"浮いたメモ\"");
    expect(applyLineEditsToText(CLS, updateNote(multi, { text: "短い", position: "bottom" }).edits)).toContain("note bottom of B : 短い\n@enduml");
    expect(applyLineEditsToText(CLS, updateNote(right, { target: "" }).edits)).toContain('note "右のメモ" as N1');
    expect(applyLineEditsToText(CLS, deleteNote(multi).edits)).not.toContain("複数行");
  });

  it("adds attached, floating and sequence-wide notes", () => {
    const notes = parseNotes(lines(CLS), findBlocks(CLS)[0]);
    expect(applyLineEditsToText(CLS, addNote(11, notes, { target: "B" }).edits)).toContain("note right of B : メモ\n@enduml");
    expect(applyLineEditsToText(CLS, addNote(11, notes, {}).edits)).toContain('note "メモ" as N2\n@enduml');
    expect(applyLineEditsToText(SEQ, addNote(9, [], { sequence: true }).edits)).toContain("note across : メモ\n@enduml");
  });

  it("maps notes in real class and sequence SVG", () => {
    const cb = findBlocks(CLS)[0];
    const svg1 = sanitizeSvg(fixture("cls-notes.svg"))!;
    document.body.replaceChildren(svg1);
    const map1 = buildHitMap(svg1, parseClassModel(CLS, cb, "class"), { block: cb, lineOffset: 1, lines: lines(CLS) });
    for (const line of [4, 5, 7]) expect(map1.byKey.has(`note:${line}`), `class note ${line}`).toBe(true);
    expect(map1.byKey.has("entity:A")).toBe(true);

    const sb = findBlocks(SEQ)[0];
    const svg2 = sanitizeSvg(fixture("seq-notes.svg"))!;
    document.body.replaceChildren(svg2);
    const map2 = buildHitMap(svg2, parseSequenceModel(SEQ, sb), { block: sb, lineOffset: 0, lines: lines(SEQ) });
    for (const line of [4, 5, 8]) expect(map2.byKey.has(`note:${line}`), `sequence note ${line}`).toBe(true);
  });
});

describe("sequence notes stay where they belong", () => {
  it("adds a note attached to a message, keeps it on edits", () => {
    const out = applyLineEditsToText(SEQ, addNote(4, [], { onMessage: true }).edits);
    expect(out).toContain("A -> B : hi\nnote right : メモ\nnote right of A");
    const notes = parseNotes(out.split("\n"), findBlocks(out)[0]);
    const msgNote = notes[0];
    expect(msgNote).toMatchObject({ position: "right", target: "", text: "メモ" });
    // Editing text/color keeps it attached to the message.
    expect(applyLineEditsToText(out, updateNote(msgNote, { text: "説明" }, { sequence: true }).edits)).toContain("A -> B : hi\nnote right : 説明");
    expect(applyLineEditsToText(out, updateNote(msgNote, { position: "left" }, { sequence: true }).edits)).toContain("note left : メモ");
  });

  it("keeps targetless notes targetless when the text is edited", () => {
    const edit = (src: string, text: string) => {
      const note = parseNotes(src.split("\n"), findBlocks(src)[0])[0];
      return applyLineEditsToText(src, updateNote(note, { text }, { sequence: true }).edits);
    };
    const wrap = (line: string) => `@startuml\nA -> B : hi\n${line}\n@enduml`;
    expect(edit(wrap("note bottom : いい"), "変更")).toContain("hi\nnote bottom : 変更\n@enduml");
    expect(edit(wrap("note top : x"), "変更")).toContain("hi\nnote top : 変更\n@enduml");
    expect(edit(wrap("note right : x"), "変更")).toContain("hi\nnote right : 変更\n@enduml");
    expect(edit(wrap("note bottom : x"), "一\n二")).toContain("hi\nnote bottom\n  一\n  二\nend note\n@enduml");
    expect(edit(wrap("note right of A : x"), "変更")).toContain("hi\nnote right of A : 変更\n@enduml");
  });
});
