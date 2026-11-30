import { describe, expect, it } from "vitest";
import { findBlocks } from "./blocks";
import {
  addMember,
  addRelation,
  deleteEntity,
  relationType,
  renameEntity,
  reverseRelation,
  setArrowColor,
  setRelationType,
  splitArrow,
  updateEntity,
} from "./classEdits";
import { parseClassModel } from "./classModel";
import { detectDiagramType } from "./detect";
import { applyLineEditsToText } from "./lineEdits";
import { parseNameDecl, formatNameDecl } from "./names";
import {
  addMessage,
  deleteParticipant,
  moveParticipant,
  renameParticipant,
  updateParticipant,
  wrapInFragment,
} from "./sequenceEdits";
import { parseSequenceModel } from "./sequenceModel";

const CLASS_SRC = `@startuml
title Zoo
class Animal <<Entity>> #pink {
  +name : String
  +speak() : void
}
abstract class "Big Cat" as Cat
interface Pet
Animal <|-- Cat
Cat ..|> Pet : implements
Animal "1" *-- "many" Leg : has
Animal : +age : int
@enduml
`;

const SEQ_SRC = `@startuml
actor User
participant "Web Server" as Web
User -> Web : request
Web -> DB : query
DB --> Web : rows
return done
Web --> User : response
@enduml
`;

function classModel(src = CLASS_SRC) {
  const block = findBlocks(src)[0];
  return { model: parseClassModel(src, block, "class"), lines: src.split("\n") };
}

function seqModel(src = SEQ_SRC) {
  const block = findBlocks(src)[0];
  return { model: parseSequenceModel(src, block), lines: src.split("\n") };
}

describe("blocks & detection", () => {
  it("splits multiple diagrams", () => {
    const blocks = findBlocks("@startuml\nA -> B\n@enduml\n\n@startmindmap\n* a\n@endmindmap\n");
    expect(blocks.map((b) => [b.kind, b.start, b.end])).toEqual([
      ["uml", 0, 2],
      ["mindmap", 4, 6],
    ]);
  });
  it("treats text without @start as a bare block", () => {
    const b = findBlocks("A -> B")[0];
    expect(b.bare).toBe(true);
  });
  it("detects diagram types", () => {
    const t = (s: string) => detectDiagramType(findBlocks(s)[0]);
    expect(t(CLASS_SRC)).toBe("class");
    expect(t(SEQ_SRC)).toBe("sequence");
    expect(t("@startuml\nAlice -> Bob : hi\n@enduml")).toBe("sequence");
    expect(t("@startuml\nobject o1\nobject o2\no1 --> o2\n@enduml")).toBe("object");
    expect(t("@startuml\nstart\n:step;\nstop\n@enduml")).toBe("activity");
    expect(t("@startuml\n[*] --> Idle\nstate Idle\n@enduml")).toBe("state");
    expect(t("@startmindmap\n* a\n@endmindmap")).toBe("mindmap");
    expect(t("@startgantt\n[x] lasts 2 days\n@endgantt")).toBe("gantt");
  });
});

describe("name declarations", () => {
  it("parses quoted display with alias", () => {
    const d = parseNameDecl(`"Web Server" as Web <<svc>> #LightBlue`);
    expect(d).toMatchObject({ id: "Web", display: "Web Server", aliased: true, stereotype: "svc", color: "#LightBlue" });
  });
  it("parses generics and braces", () => {
    const d = parseNameDecl(`List<T> extends Base {`);
    expect(d).toMatchObject({ id: "List", generics: "<T>", extra: "extends Base", brace: "{" });
    expect(formatNameDecl(d)).toBe("List<T> extends Base {");
  });
});

describe("class model", () => {
  it("parses entities, members and relations", () => {
    const { model } = classModel();
    const ids = model.entities.map((e) => e.id);
    expect(ids).toEqual(["Animal", "Cat", "Pet", "Leg"]);
    const animal = model.entities[0];
    expect(animal.members.map((m) => m.text)).toEqual(["+name : String", "+speak() : void"]);
    expect(animal.extMembers.map((m) => m.text)).toEqual(["+age : int"]);
    expect(animal.decl.stereotype).toBe("Entity");
    expect(model.entities[1]).toMatchObject({ kind: "abstract", display: "Big Cat" });
    expect(model.entities[3].implicit).toBe(true);
    expect(model.relations.map((r) => [r.from, r.arrow, r.to, r.label, r.fromCard, r.toCard])).toEqual([
      ["Animal", "<|--", "Cat", "", "", ""],
      ["Cat", "..|>", "Pet", "implements", "", ""],
      ["Animal", "*--", "Leg", "has", "1", "many"],
    ]);
  });

  it("classifies arrows", () => {
    expect(relationType("<|--")).toBe("inheritance");
    expect(relationType("..|>")).toBe("realization");
    expect(relationType("*--")).toBe("composition");
    expect(relationType("--o")).toBe("aggregation");
    expect(relationType("..>")).toBe("dependency");
    expect(relationType("-->")).toBe("directed");
    expect(relationType("--")).toBe("association");
    expect(relationType("-[#red]->")).toBe("directed");
    expect(splitArrow("-up->")).toEqual({ left: "", body: "-up-", right: ">" });
  });

  it("adds a member to a class with a body", () => {
    const { model } = classModel();
    const r = addMember(model, model.entities[0], "+run() : void");
    const out = applyLineEditsToText(CLASS_SRC, r.edits);
    expect(out).toContain("  +speak() : void\n  +run() : void\n}");
  });

  it("adds a member to a class without a body", () => {
    const { model } = classModel();
    const pet = model.entities.find((e) => e.id === "Pet")!;
    const out = applyLineEditsToText(CLASS_SRC, addMember(model, pet, "+pet()").edits);
    expect(out).toContain("interface Pet {\n  +pet()\n}");
  });

  it("renames an entity everywhere", () => {
    const { model, lines } = classModel();
    const out = applyLineEditsToText(CLASS_SRC, renameEntity(model, lines, model.entities[0], "Creature").edits);
    expect(out).toContain("class Creature <<Entity>> #pink {");
    expect(out).toContain("Creature <|-- Cat");
    expect(out).toContain(`Creature "1" *-- "many" Leg : has`);
    expect(out).toContain("Creature : +age : int");
  });

  it("changes display name of aliased entity only", () => {
    const { model, lines } = classModel();
    const out = applyLineEditsToText(CLASS_SRC, renameEntity(model, lines, model.entities[1], "Lion").edits);
    expect(out).toContain(`abstract class "Lion" as Cat`);
    expect(out).toContain("Animal <|-- Cat");
  });

  it("updates kind, stereotype and color", () => {
    const { model } = classModel();
    const out = applyLineEditsToText(
      CLASS_SRC,
      updateEntity(model, model.entities[0], { keyword: "abstract class", stereotype: "", color: "#LightGreen" }).edits,
    );
    expect(out).toContain("abstract class Animal #LightGreen {");
  });

  it("deletes an entity with its relations and external members", () => {
    const { model } = classModel();
    const out = applyLineEditsToText(CLASS_SRC, deleteEntity(model, model.entities[0]).edits);
    expect(out).not.toMatch(/Animal/);
    expect(out).toContain("Cat ..|> Pet");
  });

  it("adds, retypes, recolors and reverses relations", () => {
    const { model } = classModel();
    expect(applyLineEditsToText(CLASS_SRC, addRelation(model, "Pet", "Leg", "dependency").edits)).toContain("Pet ..> Leg\n@enduml");
    const rel = model.relations[0];
    expect(applyLineEditsToText(CLASS_SRC, setRelationType(rel, "composition").edits)).toContain("Animal *-- Cat");
    expect(applyLineEditsToText(CLASS_SRC, setRelationType(model.relations[1], "dependency").edits)).toContain("Cat ..> Pet : implements");
    expect(applyLineEditsToText(CLASS_SRC, reverseRelation(model.relations[2]).edits)).toContain(`Leg "many" *-- "1" Animal : has`);
    expect(setArrowColor("-->", "red")).toBe("-[#red]->");
    expect(setArrowColor("-[#red]->", "")).toBe("-->");
  });
});

describe("object model", () => {
  it("parses objects and fields", () => {
    const src = `@startuml\nobject user {\n  name = "Taro"\n}\nmap cfg {\n  a => 1\n}\nuser --> cfg\n@enduml`;
    const model = parseClassModel(src, findBlocks(src)[0], "object");
    expect(model.entities.map((e) => [e.id, e.kind, e.members.length])).toEqual([
      ["user", "object", 1],
      ["cfg", "map", 1],
    ]);
    expect(model.relations).toHaveLength(1);
  });
});

describe("sequence model", () => {
  it("parses participants and messages in display order", () => {
    const { model } = seqModel();
    expect(model.participants.map((p) => [p.id, p.kind, p.implicit])).toEqual([
      ["User", "actor", false],
      ["Web", "participant", false],
      ["DB", "participant", true],
    ]);
    expect(model.participants[1].display).toBe("Web Server");
    expect(model.messages.map((m) => [m.kind, m.from, m.arrow, m.to, m.label])).toEqual([
      ["message", "User", "->", "Web", "request"],
      ["message", "Web", "->", "DB", "query"],
      ["message", "DB", "-->", "Web", "rows"],
      ["return", "", "-->", "", "done"],
      ["message", "Web", "-->", "User", "response"],
    ]);
  });

  it("handles special arrows and unicode names", () => {
    const src = "@startuml\n利用者 ->> サーバ ++ : 送信\n[-> A\nA ->x ]\nA -[#red]> B\n@enduml";
    const { model } = seqModel(src);
    expect(model.messages.map((m) => [m.from, m.arrow, m.to, m.activation])).toEqual([
      ["利用者", "->>", "サーバ", "++"],
      ["[", "->", "A", ""],
      ["A", "->x", "]", ""],
      ["A", "-[#red]>", "B", ""],
    ]);
  });

  it("renames a participant in messages", () => {
    const { model, lines } = seqModel();
    const out = applyLineEditsToText(SEQ_SRC, renameParticipant(model, lines, model.participants[2], "Database").edits);
    expect(out).toContain("Web -> Database : query");
    expect(out).toContain("Database --> Web : rows");
  });

  it("declares implicit participants when edited", () => {
    const { model } = seqModel();
    const out = applyLineEditsToText(SEQ_SRC, updateParticipant(model, model.participants[2], { kind: "database" }).edits);
    expect(out).toContain("User -> Web : request\ndatabase DB\nWeb -> DB : query");
  });

  it("reorders participants", () => {
    const { model } = seqModel();
    const out = applyLineEditsToText(SEQ_SRC, moveParticipant(model, model.participants[2], -1).edits);
    expect(out.split("\n").slice(1, 4)).toEqual(["actor User", "participant DB", `participant "Web Server" as Web`]);
  });

  it("deletes a participant with its messages", () => {
    const { model } = seqModel();
    const out = applyLineEditsToText(SEQ_SRC, deleteParticipant(model, model.participants[2]).edits);
    expect(out).not.toContain("DB");
  });

  it("adds messages and wraps fragments", () => {
    const { model, lines } = seqModel();
    expect(applyLineEditsToText(SEQ_SRC, addMessage(model, "User", "Web", "->>", 3).edits)).toContain(
      "User -> Web : request\nUser ->> Web : メッセージ\n",
    );
    const out = applyLineEditsToText(SEQ_SRC, wrapInFragment(lines, 4, 5, "loop", "10回").edits);
    expect(out).toContain("loop 10回\n  Web -> DB : query\n  DB --> Web : rows\nend");
  });
});

describe("alias-aware renames", () => {
  it("renames only the alias of an aliased class", () => {
    const { model, lines } = classModel();
    const out = applyLineEditsToText(CLASS_SRC, renameEntity(model, lines, model.entities[1], "BigCat", { idOnly: true }).edits);
    expect(out).toContain(`abstract class "Big Cat" as BigCat`);
    expect(out).toContain("Animal <|-- BigCat");
    expect(out).toContain("BigCat ..|> Pet : implements");
  });
  it("renames only the alias of an aliased participant", () => {
    const { model, lines } = seqModel();
    const out = applyLineEditsToText(SEQ_SRC, renameParticipant(model, lines, model.participants[1], "Srv", { idOnly: true }).edits);
    expect(out).toContain(`participant "Web Server" as Srv`);
    expect(out).toContain("User -> Srv : request");
  });
});
