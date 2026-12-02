import { describe, expect, it } from "vitest";
import { findBlocks } from "./blocks";
import { parseClassModel } from "./classModel";
import { copySelection, pasteClip } from "./clipboard";
import { applyLineEditsToText } from "./lineEdits";
import { parseSequenceModel } from "./sequenceModel";

const CLS = `@startuml
package 業務 {
  class 書籍 {
    +ISBN : String
  }
}
class 会員
会員 --> 書籍 : 借りる
@enduml`;

const SEQ = `@startuml
actor 利用者
participant Web
利用者 -> Web : ログイン
Web --> 利用者 : 結果
@enduml`;

const cls = (src = CLS) => parseClassModel(src, findBlocks(src)[0], "class");
const seq = (src = SEQ) => parseSequenceModel(src, findBlocks(src)[0]);

describe("copy and paste", () => {
  it("duplicates classes with their members and the relations between them, under new names", () => {
    const m = cls();
    const data = copySelection(m, CLS.split("\n"), [
      { type: "entity", id: "書籍" },
      { type: "entity", id: "会員" },
    ])!;
    expect(data.family).toBe("class");
    const r = pasteClip(m, CLS.split("\n"), data, null)!;
    const out = applyLineEditsToText(CLS, r.edits);
    expect(out).toContain("class 書籍2 {\n  +ISBN : String\n}\nclass 会員2\n会員2 --> 書籍2 : 借りる\n@enduml");
    expect(r.selectAll).toEqual([
      { type: "entity", id: "書籍2" },
      { type: "entity", id: "会員2" },
    ]);
    // The original relation is untouched and the result parses with both copies.
    const after = cls(out);
    expect(after.relations.map((x) => `${x.from}>${x.to}`)).toEqual(["会員>書籍", "会員2>書籍2"]);
  });

  it("pastes into the selected package (indented), relations after it", () => {
    const m = cls();
    const data = copySelection(m, CLS.split("\n"), [{ type: "entity", id: "会員" }])!;
    const out = applyLineEditsToText(CLS, pasteClip(m, CLS.split("\n"), data, { type: "package", line: 1 })!.edits);
    expect(out).toContain("  }\n  class 会員2\n}");
  });

  it("copies participants and messages of a sequence diagram", () => {
    const m = seq();
    const lines = SEQ.split("\n");
    const data = copySelection(m, lines, [
      { type: "participant", id: "Web" },
      { type: "message", line: 3 },
    ])!;
    const r = pasteClip(m, lines, data, { type: "message", line: 3 })!;
    const out = applyLineEditsToText(SEQ, r.edits);
    expect(out).toBe(`@startuml
actor 利用者
participant Web
participant Web2
利用者 -> Web : ログイン
利用者 -> Web2 : ログイン
Web --> 利用者 : 結果
@enduml`);
    expect(r.selectAll).toEqual([
      { type: "participant", id: "Web2" },
      { type: "message", line: 5 },
    ]);
  });

  it("does not paste across diagram families", () => {
    const data = copySelection(seq(), SEQ.split("\n"), [{ type: "participant", id: "Web" }])!;
    expect(pasteClip(cls(), CLS.split("\n"), data, null)).toBeNull();
  });
});
