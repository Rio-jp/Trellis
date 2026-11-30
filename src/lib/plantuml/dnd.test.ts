import { describe, expect, it } from "vitest";
import { colorMany, deleteMany } from "./batch";
import { addEntity, updateEntity } from "./classEdits";
import { findBlocks } from "./blocks";
import { moveMemberTo, moveMemberToEntity } from "./classEdits";
import { parseClassModel } from "./classModel";
import { applyLineEditsToText } from "./lineEdits";
import { addElse, formatMessage, addMessageAt, fragmentSafeRange, unwrapFragment, updateFragment, moveMessageTo, moveMessageToSlot, moveParticipantTo, setSeqArrowColor, slotFromY, wrapMessages } from "./sequenceEdits";
import { parseSequenceModel } from "./sequenceModel";

const CLS = `@startuml
class A {
  +a1
  +a2
  +a3
}
class B {
  +b1
}
class C
A --> B
B --> C
@enduml`;

const SEQ = `@startuml
participant X
participant Y
participant Z
X -> Y : m0
alt ok
  Y -> Z : m1
end
Z --> X : m2
@enduml`;

const cls = () => parseClassModel(CLS, findBlocks(CLS)[0], "class");
const seq = () => parseSequenceModel(SEQ, findBlocks(SEQ)[0]);
const lines = (s: string) => s.split("\n");

describe("drag & drop edits", () => {
  it("reorders members within a class", () => {
    const m = cls();
    const a = m.entities[0];
    const r = moveMemberTo(lines(CLS), a, a.members[2], 0);
    expect(applyLineEditsToText(CLS, r.edits)).toContain("class A {\n  +a3\n  +a1\n  +a2\n}");
    expect(r.select).toEqual({ type: "member", id: "A", line: 2 });
    const down = moveMemberTo(lines(CLS), a, a.members[0], 2);
    expect(applyLineEditsToText(CLS, down.edits)).toContain("class A {\n  +a2\n  +a3\n  +a1\n}");
    expect(down.select).toEqual({ type: "member", id: "A", line: 4 });
  });

  it("moves a member to another class", () => {
    const m = cls();
    const [a, b, c] = m.entities;
    expect(applyLineEditsToText(CLS, moveMemberToEntity(m, a, a.members[1], b, 0).edits)).toContain("class B {\n  +a2\n  +b1\n}");
    const out = applyLineEditsToText(CLS, moveMemberToEntity(m, a, a.members[0], c).edits);
    expect(out).toContain("class C {\n  +a1\n}");
    expect(out).toContain("class A {\n  +a2\n  +a3\n}");
  });

  it("reorders participants", () => {
    const m = seq();
    const out = applyLineEditsToText(SEQ, moveParticipantTo(m, m.participants[2], 0).edits);
    expect(out.split("\n").slice(1, 4)).toEqual(["participant Z", "participant X", "participant Y"]);
    expect(moveParticipantTo(m, m.participants[1], 1).edits).toEqual([]);
  });

  it("reorders messages, adopting the destination indentation", () => {
    const m = seq();
    const up = moveMessageTo(m, lines(SEQ), m.messages[2], 0);
    expect(applyLineEditsToText(SEQ, up.edits)).toContain("participant Z\nZ --> X : m2\nX -> Y : m0");
    expect(up.select).toEqual({ type: "message", line: 4 });
    const into = moveMessageTo(m, lines(SEQ), m.messages[0], 1);
    expect(applyLineEditsToText(SEQ, into.edits)).toContain("alt ok\n  Y -> Z : m1\n  X -> Y : m0\nend");
  });

  it("colors arrows", () => {
    expect(setSeqArrowColor("->", "red")).toBe("-[#red]>");
    expect(setSeqArrowColor("-->", "#00F")).toBe("-[#00F]->");
    expect(setSeqArrowColor("-[#red]>>", "")).toBe("->>");
  });

  it("applies batch color and delete", () => {
    const m = cls();
    const out = applyLineEditsToText(CLS, colorMany(m, [{ type: "entity", id: "A" }, { type: "entity", id: "B" }, { type: "relation", line: 10 }], "#FFE0B2").edits);
    expect(out).toContain("class A #FFE0B2 {");
    expect(out).toContain("class B #FFE0B2 {");
    expect(out).toContain("A -[#FFE0B2]-> B");
    const del = applyLineEditsToText(CLS, deleteMany(m, [{ type: "entity", id: "A" }, { type: "entity", id: "B" }]).edits);
    expect(del).toBe("@startuml\nclass C\n@enduml");
  });
});

describe("sequence slots", () => {
  // SEQ: 4 X->Y m0 | 5 alt ok | 6   Y->Z m1 | 7 end | 8 Z-->X m2
  it("picks after/before by distance", () => {
    expect(slotFromY([10, 50, 90], 5)).toEqual({ index: 0, before: true });
    expect(slotFromY([10, 50, 90], 20)).toEqual({ index: 1, before: false });
    expect(slotFromY([10, 50, 90], 45)).toEqual({ index: 1, before: true });
    expect(slotFromY([10, 50, 90], 99)).toEqual({ index: 3, before: false });
  });

  it("adds a drawn message inside or outside a fragment", () => {
    const m = seq();
    const inside = applyLineEditsToText(SEQ, addMessageAt(m, "X", "Z", "->", { index: 2, before: false }, lines(SEQ)).edits);
    expect(inside).toContain("  Y -> Z : m1\n  X -> Z : メッセージ\nend");
    const outside = applyLineEditsToText(SEQ, addMessageAt(m, "X", "Z", "->", { index: 2, before: true }, lines(SEQ)).edits);
    expect(outside).toContain("end\nX -> Z : メッセージ\nZ --> X : m2");
    const top = applyLineEditsToText(SEQ, addMessageAt(m, "Z", "X", "->>", { index: 0, before: true }, lines(SEQ)).edits);
    expect(top).toContain("participant Z\nZ ->> X : メッセージ\nX -> Y : m0");
  });

  it("moves a message to a slot", () => {
    const m = seq();
    // m2 to just below m1 (inside alt)
    const r = moveMessageToSlot(m, lines(SEQ), m.messages[2], { index: 2, before: false });
    expect(applyLineEditsToText(SEQ, r.edits)).toContain("  Y -> Z : m1\n  Z --> X : m2\nend\n@enduml");
    // no-op when dropped where it already is
    expect(moveMessageToSlot(m, lines(SEQ), m.messages[0], { index: 0, before: true }).edits).toEqual([]);
  });
});

describe("wrapping several messages", () => {
  // SEQ: 4 X->Y m0 | 5 alt ok | 6   Y->Z m1 | 7 end | 8 Z-->X m2
  it("wraps the range of selected messages", () => {
    const m = seq();
    const out = applyLineEditsToText(SEQ, wrapMessages(m, lines(SEQ), [8, 4], "loop", "繰り返し").edits);
    expect(out).toContain("participant Z\nloop 繰り返し\n  X -> Y : m0\n  alt ok\n    Y -> Z : m1\n  end\n  Z --> X : m2\nend\n@enduml");
  });

  it("never cuts a fragment in half", () => {
    const m = seq();
    // m0 and m1 selected: m1 is inside alt, so the whole alt is included.
    expect(fragmentSafeRange(m, 4, 6)).toEqual([4, 7]);
    const out = applyLineEditsToText(SEQ, wrapMessages(m, lines(SEQ), [4, 6], "opt", "条件").edits);
    expect(out).toContain("opt 条件\n  X -> Y : m0\n  alt ok\n    Y -> Z : m1\n  end\nend\nZ --> X : m2");
  });
});

describe("inserting after a message keeps its activation and note together", () => {
  const SRC = `@startuml
A -> B : call
activate B
note right : 呼び出し
B --> A : done
@enduml`;
  it("skips activate lines and message notes", () => {
    const m = parseSequenceModel(SRC, findBlocks(SRC)[0]);
    const out = applyLineEditsToText(SRC, addMessageAt(m, "A", "B", "->", { index: 1, before: false }, SRC.split("\n")).edits);
    expect(out).toContain("activate B\nnote right : 呼び出し\nA -> B : メッセージ\nB --> A : done");
  });
});

describe("removing a fragment keeps its content", () => {
  const SRC = `@startuml
A -> B : m0
loop 繰り返し
  A -> B : m1
  alt 成功
    B --> A : ok
  else 失敗
    B --> A : ng
  end
end
@enduml`;
  const model = () => parseSequenceModel(SRC, findBlocks(SRC)[0]);

  it("parses else branches per fragment", () => {
    const [loop, alt] = model().fragments;
    expect(loop).toMatchObject({ keyword: "loop", line: 2, endLine: 9, elses: [] });
    expect(alt).toMatchObject({ keyword: "alt", line: 4, endLine: 8, elses: [{ line: 6, label: "失敗" }] });
  });

  it("unwraps the outer loop without touching messages or the inner alt", () => {
    const [loop] = model().fragments;
    expect(applyLineEditsToText(SRC, unwrapFragment(SRC.split("\n"), loop).edits)).toBe(`@startuml
A -> B : m0
A -> B : m1
alt 成功
  B --> A : ok
else 失敗
  B --> A : ng
end
@enduml`);
  });

  it("unwraps an alt with its else, keeping both branches", () => {
    const [, alt] = model().fragments;
    expect(applyLineEditsToText(SRC, unwrapFragment(SRC.split("\n"), alt).edits)).toBe(`@startuml
A -> B : m0
loop 繰り返し
  A -> B : m1
  B --> A : ok
  B --> A : ng
end
@enduml`);
  });

  it("changes kind and label, adds else", () => {
    const [loop, alt] = model().fragments;
    expect(applyLineEditsToText(SRC, updateFragment(loop, { keyword: "opt", label: "条件あり" }).edits)).toContain("opt 条件あり\n  A -> B : m1");
    expect(applyLineEditsToText(SRC, updateFragment(alt, { keyword: "opt" }).edits)).toContain("  opt 成功\n    B --> A : ok\n    B --> A : ng\n  end");
    expect(applyLineEditsToText(SRC, addElse(loop).edits)).toContain("  end\nelse それ以外\nend\n@enduml");
  });
});

describe("deleting an element also removes what refers to it", () => {
  it("class: attached notes go too", () => {
    const SRC = "@startuml\nclass A\nclass B\nnote right of A\n  説明\nend note\nnote left of B : b\nA --> B\n@enduml";
    const m = parseClassModel(SRC, findBlocks(SRC)[0], "class");
    const out = applyLineEditsToText(SRC, deleteMany(m, [{ type: "entity", id: "A" }], SRC.split("\n")).edits);
    expect(out).toBe("@startuml\nclass B\nnote left of B : b\n@enduml");
  });

  it("sequence: notes, shared notes, activations and message notes", () => {
    const SRC = "@startuml\nparticipant A\nparticipant B\nparticipant C\nA -> B : m\nactivate B\nnote right : 説明\nnote over B, C : 共有\nnote right of B : b\nB -> C : n\ndeactivate B\n@enduml";
    const m = parseSequenceModel(SRC, findBlocks(SRC)[0]);
    const out = applyLineEditsToText(SRC, deleteMany(m, [{ type: "participant", id: "B" }], SRC.split("\n")).edits);
    expect(out).toBe("@startuml\nparticipant A\nparticipant C\nnote over C : 共有\n@enduml");
    const out2 = applyLineEditsToText(SRC, deleteMany(m, [{ type: "message", line: 4 }], SRC.split("\n")).edits);
    expect(out2).not.toContain("説明");
    expect(out2).toContain("activate B");
  });

  it("object: a new map has an entry (valid PlantUML)", () => {
    const SRC = "@startuml\nobject o\n@enduml";
    const m = parseClassModel(SRC, findBlocks(SRC)[0], "object");
    expect(applyLineEditsToText(SRC, addEntity(m, "map", "obj").edits)).toContain("map obj {\n  キー => 値\n}");
  });
});

describe("kind changes and external endpoints stay valid", () => {
  it("object <-> map converts fields", () => {
    const SRC = '@startuml\nobject o {\n  name = "Taro"\n  age = 3\n}\nobject p\n@enduml';
    const m = parseClassModel(SRC, findBlocks(SRC)[0], "object");
    const asMap = applyLineEditsToText(SRC, updateEntity(m, m.entities[0], { keyword: "map" }).edits);
    expect(asMap).toContain('map o {\n  name => "Taro"\n  age => 3\n}');
    expect(applyLineEditsToText(SRC, updateEntity(m, m.entities[1], { keyword: "map" }).edits)).toContain("map p {\n  キー => 値\n}");
    const mm = parseClassModel(asMap, findBlocks(asMap)[0], "object");
    expect(applyLineEditsToText(asMap, updateEntity(mm, mm.entities[0], { keyword: "object" }).edits)).toContain('object o {\n  name = "Taro"');
  });

  it("writes external endpoints without spaces", () => {
    expect(formatMessage({ from: "[", to: "B", arrow: "->", label: "x", activation: "", indent: "" })).toBe("[-> B : x");
    expect(formatMessage({ from: "A", to: "]", arrow: "->", label: "", activation: "", indent: "" })).toBe("A ->]");
  });
});
