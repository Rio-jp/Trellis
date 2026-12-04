import { describe, expect, it } from "vitest";
import { activationSpans, addActivation, canAddActivation, canMoveEdge, edgeRange, moveActivationEdge, removeActivation, usedAfter } from "./activations";
import { findBlocks } from "./blocks";
import { applyLineEditsToText } from "./lineEdits";
import { parseSequenceModel } from "./sequenceModel";

// Messages: 0 one, 1 two, 2 inner, 3 back, 4 back2, 5 done, 6 again
const SRC = `@startuml
participant A
participant "Web app" as B
participant C
A -> B : one
activate B
B -> C ++ : two
C -> C ++ : inner
C --> B -- : back
C --> B -- : back2
B --> A : done
deactivate B
A -> C : again
@enduml`;

const parse = (src = SRC) => {
  const model = parseSequenceModel(src, findBlocks(src)[0]);
  return { model, lines: src.split("\n") };
};
const move = (src: string, i: number, edge: "start" | "end", at: number) => {
  const { model, lines } = parse(src);
  const span = activationSpans(model, lines)![i];
  return applyLineEditsToText(src, moveActivationEdge(model, lines, span, edge, at).edits);
};

describe("activation bars", () => {
  it("pairs starts and ends (lines, shorthands, nesting), ordered by participant then start", () => {
    const { model, lines } = parse();
    const spans = activationSpans(model, lines)!;
    expect(spans.map((s) => [s.participant, s.start.at, s.end?.at])).toEqual([
      ["B", 0, 5],
      ["C", 1, 4],
      ["C", 2, 3],
    ]);
    expect(spans[0].start.kind).toBe("line");
    expect(spans[1].end?.kind).toBe("shorthand");
  });

  it("return closes the last bar and cannot be dragged", () => {
    const src = "@startuml\nA -> B ++ : call\nreturn ok\n@enduml";
    const { model, lines } = parse(src);
    const [s] = activationSpans(model, lines)!;
    expect(s.end?.kind).toBe("return");
    expect(canMoveEdge(s, "end")).toBe(false);
    expect(canMoveEdge(s, "start")).toBe(true);
  });

  it("is not available with autoactivate", () => {
    const src = "@startuml\nautoactivate on\nA -> B : call\n@enduml";
    const { model, lines } = parse(src);
    expect(activationSpans(model, lines)).toBeNull();
  });

  it("moving the end of an activate/deactivate bar moves the deactivate line", () => {
    const out = move(SRC, 0, "end", 6);
    expect(out).toContain("A -> C : again\ndeactivate B\n@enduml");
    expect(out).toContain("B --> A : done\nA -> C");
  });

  it("keeps nested bars nested", () => {
    const { model, lines } = parse();
    const spans = activationSpans(model, lines)!;
    // The outer bar of C cannot end above the inner one ("back").
    expect(edgeRange(model, spans, spans[1], "end")).toEqual({ min: 4, max: 6 });
    expect(edgeRange(model, spans, spans[2], "start")).toEqual({ min: 2, max: 2 });
    expect(moveActivationEdge(model, lines, spans[1], "end", 3).edits).toEqual([]);
  });

  it("moving a shorthand end to a message from another participant writes a deactivate line", () => {
    const out = move(SRC, 1, "end", 6);
    expect(out).toContain("C --> B : back2");
    expect(out).toContain("A -> C : again\ndeactivate C\n@enduml");
  });

  it("moving a shorthand start onto a message to the participant keeps ++", () => {
    const src = "@startuml\nA -> B : one\nA -> B ++ : two\nB --> A -- : done\n@enduml";
    expect(move(src, 0, "start", 0)).toBe("@startuml\nA -> B ++ : one\nA -> B : two\nB --> A -- : done\n@enduml");
  });

  it("a bar written with activate lines stays with lines", () => {
    const src = "@startuml\nA -> B : one\nA -> B : two\nactivate B\nB --> A : done\ndeactivate B\n@enduml";
    expect(move(src, 0, "start", 0)).toBe("@startuml\nA -> B : one\nactivate B\nA -> B : two\nB --> A : done\ndeactivate B\n@enduml");
  });

  it("an open bar gets its end after the chosen message (and its note)", () => {
    const src = "@startuml\nA -> B : one\nactivate B\nB -> A : two\nnote right : memo\nA -> B : three\n@enduml";
    expect(move(src, 0, "end", 1)).toBe("@startuml\nA -> B : one\nactivate B\nB -> A : two\nnote right : memo\ndeactivate B\nA -> B : three\n@enduml");
  });

  it("uses the participant's id (alias) and never ends a bar before it starts", () => {
    const src = '@startuml\nparticipant "Web app" as W\nA -> W : one\nactivate W\nA -> W : two\n@enduml';
    const { model, lines } = parse(src);
    const [s] = activationSpans(model, lines)!;
    expect(s.participant).toBe("W");
    expect(move(src, 0, "end", 1)).toContain("A -> W : two\ndeactivate W\n@enduml");
    expect(moveActivationEdge(model, lines, s, "end", 0).edits).toEqual([]);
  });

  it("destroy (!!) is blocked while the receiver is used further down", () => {
    const { model, lines } = parse();
    expect(usedAfter(model, lines, model.messages[0])).toBe(true);
    expect(usedAfter(model, lines, model.messages[6])).toBe(false);
  });

  const add = (src: string, id: string, at: number) => {
    const { model, lines } = parse(src);
    return applyLineEditsToText(src, addActivation(model, lines, id, at).edits);
  };
  const remove = (src: string, i: number) => {
    const { model, lines } = parse(src);
    return applyLineEditsToText(src, removeActivation(model, lines, activationSpans(model, lines)![i]).edits);
  };

  it("addActivation uses ++ / -- when the messages fit", () => {
    const src = "@startuml\nA -> B : one\nB --> A : two\nA -> B : three\n@enduml";
    expect(add(src, "B", 0)).toBe("@startuml\nA -> B ++ : one\nB --> A -- : two\nA -> B : three\n@enduml");
  });

  it("addActivation falls back to activate / deactivate lines (after an attached note)", () => {
    const src = "@startuml\nA -> B : one\nnote right : memo\nA -> C : two\nB -> A : three\n@enduml";
    expect(add(src, "A", 1)).toBe("@startuml\nA -> B : one\nnote right : memo\nA -> C : two\nactivate A\nB -> A : three\ndeactivate A\n@enduml");
    expect(add(src, "C", 0)).toBe("@startuml\nA -> B : one\nnote right : memo\nactivate C\nA -> C : two\ndeactivate C\nB -> A : three\n@enduml");
  });

  it("addActivation on the last message leaves the bar open", () => {
    const src = "@startuml\nA -> B : one\nA -> B : two\n@enduml";
    expect(add(src, "B", 1)).toBe("@startuml\nA -> B : one\nA -> B ++ : two\n@enduml");
  });

  it("removeActivation deletes activate / deactivate lines", () => {
    const src = "@startuml\nA -> B : one\nactivate B\nB --> A : two\ndeactivate B\n@enduml";
    expect(remove(src, 0)).toBe("@startuml\nA -> B : one\nB --> A : two\n@enduml");
  });

  it("removeActivation strips ++ / -- and leaves other bars alone", () => {
    const src = "@startuml\nA -> B ++ : one\nB -> C ++ : two\nC --> B -- : three\nB --> A -- : four\n@enduml";
    expect(remove(src, 0)).toBe("@startuml\nA -> B : one\nB -> C ++ : two\nC --> B -- : three\nB --> A : four\n@enduml");
  });

  const spansOf = (text: string) => {
    const { model, lines } = parse(text);
    return activationSpans(model, lines)!.map((s) => [s.participant, s.start.at, s.end?.at ?? null]).sort((a, b) => String(a).localeCompare(String(b)));
  };

  it("addActivation after a bar that ends at the same message keeps the pairing", () => {
    const src = "@startuml\nA -> B : one\nactivate B\nB --> A : two\ndeactivate B\nA -> B : three\n@enduml";
    const out = add(src, "B", 1);
    expect(out).toBe("@startuml\nA -> B : one\nactivate B\nB --> A : two\ndeactivate B\nactivate B\nA -> B : three\ndeactivate B\n@enduml");
    expect(spansOf(out)).toEqual([["B", 0, 1], ["B", 1, 2]]);
  });

  it("addActivation never mispairs when the next message starts another bar", () => {
    const src = "@startuml\nA -> B : one\nB -> C : two\nA -> B ++ : three\nB --> A -- : four\n@enduml";
    const { model, lines } = parse(src);
    const r = addActivation(model, lines, "B", 1);
    if (r.edits.length) expect(spansOf(applyLineEditsToText(src, r.edits))).toEqual(expect.arrayContaining([["B", 1, 2], ["B", 2, 3]]));
    else expect(canAddActivation(model, lines, "B", 1)).toBe(false);
  });

  it("addActivation puts the deactivate before an activate line of the next message", () => {
    const src = "@startuml\nA -> B : one\nB -> C : two\nA -> B : three\nactivate B\nB --> A : four\ndeactivate B\n@enduml";
    const out = add(src, "B", 1);
    expect(out.indexOf("deactivate B")).toBeLessThan(out.indexOf("activate B\nB --> A"));
    expect(spansOf(out)).toEqual([["B", 1, 2], ["B", 2, 3]]);
  });

  it("removeActivation does nothing for a bar closed by return", () => {
    const src = "@startuml\nA -> B ++ : call\nreturn ok\n@enduml";
    expect(remove(src, 0)).toBe(src);
  });
});
