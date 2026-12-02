// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { colorMany } from "./batch";
import { findBlocks } from "./blocks";
import {
  addEntity,
  addRelation,
  arrowColor,
  arrowDirection,
  directionOf,
  reverseRelation,
  setArrowDirection,
  parseColorSpec,
  patchColorSpec,
  relationType,
  setArrowColor,
  setRelationType,
  updateEntity,
} from "./classEdits";
import { parseClassModel } from "./classModel";
import { detectDiagramType } from "./detect";
import { applyLineEditsToText, type EditResult } from "./lineEdits";
import { addEntityToPackage, addPackage, moveToPackage, wrapInPackage } from "./packageEdits";
import { buildHitMap, sanitizeSvg } from "./svgMap";
import { getTemplates } from "./templates";

const SYSTEM = getTemplates("ja").find((t) => t.id === "system-config")!.source;
const SOFTWARE = getTemplates("ja").find((t) => t.id === "software-config")!.source;

const model = (src: string) => parseClassModel(src, findBlocks(src)[0], "deployment");
const apply = (src: string, r: EditResult) => applyLineEditsToText(src, r.edits);

describe("deployment (system / software configuration) diagrams", () => {
  it("detects the configuration templates as deployment diagrams", () => {
    for (const lang of ["ja", "en"] as const) {
      for (const id of ["system-config", "software-config", "deployment", "deployment-cloud"]) {
        const tpl = getTemplates(lang).find((t) => t.id === id)!;
        expect(detectDiagramType(findBlocks(tpl.source)[0]), `${lang} ${id}`).toBe("deployment");
      }
    }
    // A use case diagram with a system boundary stays a use case diagram.
    const usecase = `@startuml\nactor 利用者\nrectangle システム {\n  usecase "注文" as UC1\n  usecase "支払" as UC2\n}\n利用者 --> UC1\n@enduml`;
    expect(detectDiagramType(findBlocks(usecase)[0])).toBe("usecase");
  });

  it("parses elements, nested frames and arrows (with colors)", () => {
    const m = model(SYSTEM);
    expect(m.entities.map((e) => [e.id, e.keyword])).toEqual([
      ["PC", "actor"],
      ["Phone", "actor"],
      ["Internet", "cloud"],
      ["Web", "node"],
      ["AP", "node"],
      ["DB", "database"],
      ["Mail", "rectangle"],
    ]);
    expect(m.entities.find((e) => e.id === "PC")!.display).toBe("PC\\n（ブラウザ）");
    expect(m.packages.map((p) => [p.id, p.display])).toEqual([
      ["Users", "利用者"],
      ["DC", "データセンター"],
      ["Scope", "開発範囲"],
    ]);
    const scope = m.packages.find((p) => p.id === "Scope")!;
    expect(scope.parent).toBe(m.packages.find((p) => p.id === "DC")!.line);
    expect(parseColorSpec(scope.decl.color)).toMatchObject({ back: "", line: "#red", lineStyle: "dashed" });
    expect(m.relations.map((r) => [r.from, r.arrow, r.to, r.label])).toEqual([
      ["PC", "-->", "Internet", "HTTPS"],
      ["Phone", "-->", "Internet", "HTTPS"],
      ["Internet", "-->", "Web", "HTTPS"],
      ["Web", "<-[#blue]->", "AP", "社内LAN"],
      ["AP", "<-[#blue]->", "DB", "社内LAN"],
      ["AP", "..>", "Mail", "SMTP"],
    ]);
    // Nothing from the legend becomes an element.
    expect(m.entities.some((e) => /凡例|LAN/.test(e.id))).toBe(false);
  });

  it("parses files, components, databases and clouds", () => {
    const m = model(SOFTWARE);
    expect(m.entities.map((e) => `${e.keyword}:${e.id}`)).toEqual(["component:App", "component:Lib", "file:Config", "file:Log", "database:DB", "cloud:Api"]);
    expect(m.packages.map((p) => p.id)).toEqual(["Server", "OS"]);
    expect(relationType(m.relations.find((r) => r.to === "DB")!.arrow)).toBe("bidirectionalDotted");
  });

  it("switches arrow kinds and colors without losing the direction", () => {
    const SRC = "@startuml\nnode A\nnode B\nnode C\nA <-right-> B : UDP\nB <-[#green]right-> C : EtherCAT\n@enduml";
    const m = model(SRC);
    const [udp, ethercat] = m.relations;
    expect(m.relations.map((r) => r.arrow)).toEqual(["<-right->", "<-[#green]right->"]);
    expect(relationType(udp.arrow)).toBe("bidirectional");
    expect(relationType(ethercat.arrow)).toBe("bidirectional");
    expect(apply(SRC, setRelationType(udp, "bidirectionalDotted"))).toContain("A <.right.> B : UDP");
    expect(apply(SRC, setRelationType(ethercat, "directed"))).toContain("B -[#green]right-> C : EtherCAT");
    expect(arrowColor(ethercat.arrow)).toBe("#green");
    // A colored arrow with a direction is still read back as a relation.
    const red = setArrowColor(udp.arrow, "red");
    const again = model(SRC.replace("A <-right-> B", `A ${red} B`));
    expect(again.relations[0]).toMatchObject({ from: "A", to: "B", arrow: red });
  });

  it("adds elements, frames and two-way arrows as single lines", () => {
    setLang("ja");
    const m = model(SYSTEM);
    const added = apply(SYSTEM, addEntity(m, "node", "ノード"));
    expect(added).toMatch(/endlegend\nnode ノード\n@enduml/);
    expect(apply(SYSTEM, addRelation(m, "Web", "DB", "bidirectional"))).toContain("Web <--> DB");
    const frame = apply(SYSTEM, addPackage(m));
    expect(frame).toContain("rectangle グループ {\n  rectangle 要素\n}");
    const dc = m.packages.find((p) => p.id === "DC")!;
    const inDc = apply(SYSTEM, addEntityToPackage(m, dc, "database", "データベース"));
    expect(inDc).toContain("  database データベース\n}");
    expect(model(inDc).entities.map((e) => e.id)).toContain("データベース");
  });

  it("wraps elements in a rectangle frame and moves them between frames", () => {
    setLang("ja");
    const m = model(SYSTEM);
    const wrapped = apply(SYSTEM, wrapInPackage(m, SYSTEM.split("\n"), [{ type: "entity", id: "Mail" }]));
    expect(wrapped).toMatch(/rectangle グループ \{\n {2}rectangle "メール配信サービス" as Mail #F5F5F5\n\}/);
    const moved = apply(SYSTEM, moveToPackage(m, SYSTEM.split("\n"), [{ type: "entity", id: "DB" }], m.packages.find((p) => p.id === "Scope")!));
    const after = model(moved);
    const db = after.entities.find((e) => e.id === "DB")!;
    expect(after.packages.find((p) => db.line > p.line && db.line < p.endLine && p.id === "Scope")).toBeTruthy();
    expect(after.relations).toHaveLength(6);
  });

  it("edits the background and keeps a dashed border (and the other way round)", () => {
    expect(patchColorSpec("#line:red;line.dashed", { back: "#FFFFFF" })).toBe("#FFFFFF;line:red;line.dashed");
    expect(patchColorSpec("#DAE8FC;line:6C8EBF", { lineStyle: "dashed" })).toBe("#DAE8FC;line:6C8EBF;line.dashed");
    expect(patchColorSpec("#pink", { back: "" })).toBe("");
    expect(parseColorSpec("#back:pink;text:blue;line.bold")).toMatchObject({ back: "#pink", text: "#blue", lineStyle: "bold" });

    const m = model(SYSTEM);
    const scope = m.packages.find((p) => p.id === "Scope")!;
    expect(apply(SYSTEM, colorMany(m, [{ type: "package", line: scope.line }], "#FFF2CC"))).toContain('rectangle "開発範囲" as Scope #FFF2CC;line:red;line.dashed {');
    const web = m.entities.find((e) => e.id === "Web")!;
    expect(apply(SYSTEM, updateEntity(m, web, { display: "Webサーバ\\n(nginx)" }))).toContain('    node "Webサーバ\\n(nginx)" as Web #FFFFFF');
  });

  it("maps elements, frames and arrows in the rendered SVG", () => {
    const m = model(SYSTEM);
    const block = findBlocks(SYSTEM)[0];
    const svg = sanitizeSvg(readFileSync(resolve(__dirname, "__fixtures__", "deploy-system.svg"), "utf-8"))!;
    document.body.replaceChildren(svg);
    const map = buildHitMap(svg, m, { block, lineOffset: 0, lines: SYSTEM.split("\n") });
    for (const e of m.entities) expect(map.byKey.get(`entity:${e.id}`)?.length, e.id).toBe(1);
    for (const p of m.packages) expect(map.byKey.get(`package:${p.line}`)?.length, p.id).toBe(1);
    for (const r of m.relations) expect(map.byKey.get(`relation:${r.line}`)?.length, `${r.from}-${r.to}`).toBe(1);
  });
});

describe("border color and style of classes and packages", () => {
  const SRC = `@startuml
package Base #FFFFFF;line:blue {
  class Widget #lightblue
}
class Subject
Subject ..> Widget
@enduml`;
  const cls = () => parseClassModel(SRC, findBlocks(SRC)[0], "class");

  it("changes only the border of a class, keeping its background", () => {
    const m = cls();
    const w = m.entities.find((e) => e.id === "Widget")!;
    const out = apply(SRC, updateEntity(m, w, { color: patchColorSpec(w.decl.color, { line: "#red", lineStyle: "dashed" }) }));
    expect(out).toContain("  class Widget #lightblue;line:red;line.dashed");
    expect(cls().entities).toHaveLength(2);
    const s = m.entities.find((e) => e.id === "Subject")!;
    expect(apply(SRC, updateEntity(m, s, { color: patchColorSpec(s.decl.color, { line: "#7777CC" }) }))).toContain("class Subject #line:7777CC");
  });

  it("reads and keeps a package border when its background changes", () => {
    const m = cls();
    expect(parseColorSpec(m.packages[0].decl.color)).toMatchObject({ back: "#FFFFFF", line: "#blue" });
    expect(apply(SRC, colorMany(m, [{ type: "package", line: m.packages[0].line }], "#EEEEEE"))).toContain("package Base #EEEEEE;line:blue {");
  });
});

describe("placing the target with the direction a line is drawn in", () => {
  const SRC = "@startuml\nnode A\nnode B\nA -[#green]-> B : x\n@enduml";
  const m = () => parseClassModel(SRC, findBlocks(SRC)[0], "deployment");

  it("writes, reads and clears the direction keeping heads, line style and color", () => {
    expect(setArrowDirection("-->", "right")).toBe("-right->");
    expect(setArrowDirection("..>", "down")).toBe(".down.>");
    expect(setArrowDirection("<|--", "up")).toBe("<|-up-");
    expect(setArrowDirection("-[#green]->", "left")).toBe("-[#green]left->");
    expect(setArrowDirection("-right->", "")).toBe("-->");
    for (const a of ["-right->", "-r->", "-[#red]right->", ".right.>"]) expect(arrowDirection(a), a).toBe("right");
    expect(arrowDirection("-->")).toBe("");
    expect(directionOf(40, 5)).toBe("right");
    expect(directionOf(-3, -50)).toBe("up");
  });

  it("adds a relation in the drawn direction, still read back as a relation", () => {
    const added = apply(SRC, addRelation(m(), "B", "A", "bidirectional", "down"));
    expect(added).toContain("B <-down-> A");
    const again = parseClassModel(added, findBlocks(added)[0], "deployment");
    expect(again.relations.map((r) => arrowDirection(r.arrow))).toEqual(["", "down"]);
  });

  it("reads a plain line with a direction as a relation", () => {
    const src = "@startuml\nclass A\nclass B\nA -right- B\nA .down. B\n@enduml";
    const rels = parseClassModel(src, findBlocks(src)[0], "class").relations;
    expect(rels.map((r) => [r.arrow, arrowDirection(r.arrow)])).toEqual([
      ["-right-", "right"],
      [".down.", "down"],
    ]);
  });

  it("keeps the layout when a relation is reversed", () => {
    const src = SRC.replace("A -[#green]-> B", "A -[#green]right-> B");
    const r = parseClassModel(src, findBlocks(src)[0], "deployment").relations[0];
    expect(apply(src, reverseRelation(r))).toContain("B -[#green]left-> A : x");
  });
});

