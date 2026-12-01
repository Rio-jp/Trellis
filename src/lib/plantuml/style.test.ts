import { describe, expect, it } from "vitest";
import { findBlocks } from "./blocks";
import { injectDirectives, STYLE_OPTIONS, styleDirectives, writeStyle } from "./style";
import { applyLineEditsToText } from "./lineEdits";

const SRC = "@startuml\nskinparam linetype ortho\nclass A\n@enduml";

describe("remembered styles", () => {
  const block = findBlocks(SRC)[0];
  const lines = SRC.split("\n");

  it("builds directives for the diagram type, theme first, file settings win", () => {
    const prefs = { handwritten: "true", linetype: "polyline", theme: "plain", title: "x", autonumber: "true" };
    expect(styleDirectives("class", "uml", prefs, lines, block)).toEqual(["!theme plain", "!option handwritten true"]);
  });

  it("injects after @startuml or at the top of bare text", () => {
    expect(injectDirectives("@startuml\nA -> B\n@enduml", false, ["autonumber"])).toBe("@startuml\nautonumber\nA -> B\n@enduml");
    expect(injectDirectives("A -> B", true, ["autonumber"])).toBe("autonumber\nA -> B");
  });

  it("writes handwritten with the non-deprecated !option syntax", () => {
    const opt = STYLE_OPTIONS.find((o) => o.key === "handwritten")!;
    expect(applyLineEditsToText(SRC, writeStyle(lines, block, opt, "true"))).toContain("!option handwritten true");
    const legacy = "@startuml\nskinparam handwritten true\n@enduml";
    expect(applyLineEditsToText(legacy, writeStyle(legacy.split("\n"), findBlocks(legacy)[0], opt, "true"))).toBe("@startuml\n!option handwritten true\n@enduml");
  });

  it("sets the package shape and the class border color", () => {
    const shape = STYLE_OPTIONS.find((o) => o.key === "packageStyle")!;
    expect(shape.choices!.map((c) => c.value)).toContain("rectangle");
    expect(applyLineEditsToText(SRC, writeStyle(lines, block, shape, "rectangle"))).toContain("skinparam packageStyle rectangle");
    const border = STYLE_OPTIONS.find((o) => o.key === "classBorder")!;
    expect(applyLineEditsToText(SRC, writeStyle(lines, block, border, "#7777CC"))).toContain("skinparam ClassBorderColor #7777CC");
  });
});
