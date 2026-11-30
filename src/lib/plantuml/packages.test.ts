// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { findBlocks } from "./blocks";
import { deleteMany } from "./batch";
import { parseClassModel } from "./classModel";
import { applyLineEditsToText, type EditResult } from "./lineEdits";
import {
  addEntityToPackage,
  addPackage,
  deletePackageWithContents,
  entityPackage,
  moveToPackage,
  packageAt,
  renamePackage,
  updatePackage,
  wrapInPackage,
} from "./packageEdits";
import { buildHitMap, sanitizeSvg } from "./svgMap";

const SRC = `@startuml
package 業務 {
  class A {
    +x : int
  }
  package "内側" as In #lightblue {
    class C
  }
}
folder F {
  class D
}
class B
A --> B
C --> D
@enduml`;

const model = (src = SRC) => parseClassModel(src, findBlocks(src)[0], "class");
const apply = (r: EditResult, src = SRC) => applyLineEditsToText(src, r.edits);
const ent = (id: string, src = SRC) => model(src).entities.find((e) => e.id === id)!;

describe("packages", () => {
  it("parses packages with nesting, aliases and keywords", () => {
    const m = model();
    expect(m.packages.map((p) => [p.id, p.display, p.keyword, p.line, p.endLine, p.parent])).toEqual([
      ["業務", "業務", "package", 1, 8, null],
      ["In", "内側", "package", 5, 7, 1],
      ["F", "F", "folder", 9, 11, null],
    ]);
    expect(m.entities.map((e) => e.id).sort()).toEqual(["A", "B", "C", "D"]);
    expect(entityPackage(m, ent("C"))?.id).toBe("In");
    expect(entityPackage(m, ent("B"))).toBeNull();
  });

  it("does not turn package-to-package relations into classes", () => {
    const src = "@startuml\npackage P {\n  class A\n}\npackage Q {\n  class B\n}\nP ..> Q\n@enduml";
    expect(model(src).entities.map((e) => e.id)).toEqual(["A", "B"]);
  });

  it("moves a class into a package, keeping earlier references after it", () => {
    const m = model();
    const out = apply(moveToPackage(m, SRC.split("\n"), [{ type: "entity", id: "B" }], packageAt(m, 9)!));
    expect(out).toContain("folder F {\n  class D\n  class B\n}");
    expect(out).not.toMatch(/^class B$/m);
    // The relations used to come before nothing; they stay after the folder.
    expect(out.indexOf("A --> B")).toBeGreaterThan(out.indexOf("  class B"));
  });

  it("relocates references that precede the new declaration", () => {
    const src = "@startuml\nclass B\nA --> B\npackage P {\n  class C\n}\nclass A {\n  +x : int\n}\n@enduml";
    const m = model(src);
    const out = apply(moveToPackage(m, src.split("\n"), [{ type: "entity", id: "A" }], m.packages[0]), src);
    expect(out).toBe("@startuml\nclass B\npackage P {\n  class C\n  class A {\n    +x : int\n  }\n}\nA --> B\n@enduml");
  });

  it("moves a class out of nested packages to the top level", () => {
    const m = model();
    const r = moveToPackage(m, SRC.split("\n"), [{ type: "entity", id: "C" }], null);
    const out = apply(r);
    expect(out).toContain('  package "内側" as In #lightblue {\n  }\n}\nclass C\nfolder F');
    expect(r.select).toEqual({ type: "entity", id: "C" });
  });

  it("moves a package into another one and refuses to nest it in itself", () => {
    const m = model();
    const lines = SRC.split("\n");
    const out = apply(moveToPackage(m, lines, [{ type: "package", line: 9 }], packageAt(m, 5)!));
    expect(out).toContain('  package "内側" as In #lightblue {\n    class C\n    folder F {\n      class D\n    }\n  }');
    expect(moveToPackage(m, lines, [{ type: "package", line: 1 }], packageAt(m, 5)!).edits).toEqual([]);
    // Already there: nothing to do.
    expect(moveToPackage(m, lines, [{ type: "entity", id: "D" }], packageAt(m, 9)!).edits).toEqual([]);
  });

  it("wraps selected classes in a new package before their references", () => {
    const src = "@startuml\nclass A\nA --> B\nclass B {\n  +y : int\n}\n@enduml";
    const m = model(src);
    const r = wrapInPackage(m, src.split("\n"), [{ type: "entity", id: "A" }, { type: "entity", id: "B" }]);
    expect(apply(r, src)).toBe("@startuml\npackage パッケージ {\n  class A\n  class B {\n    +y : int\n  }\n}\nA --> B\n@enduml");
    expect(r.select).toEqual({ type: "package", line: 1 });
  });

  it("declares classes that are only used by relations when wrapping them", () => {
    const src = "@startuml\nA --> B\n@enduml";
    const out = apply(wrapInPackage(model(src), src.split("\n"), [{ type: "entity", id: "B" }]), src);
    expect(out).toBe("@startuml\npackage パッケージ {\n  class B\n}\nA --> B\n@enduml");
  });

  it("removes only the frame on Delete", () => {
    const m = model();
    const out = apply(deleteMany(m, [{ type: "package", line: 1 }], SRC.split("\n")));
    expect(out).toContain('@startuml\nclass A {\n  +x : int\n}\npackage "内側" as In #lightblue {\n  class C\n}\nfolder F');
  });

  it("deletes a package with its contents and their relations", () => {
    const m = model();
    const out = apply(deletePackageWithContents(m, packageAt(m, 1)!));
    expect(out).toBe("@startuml\nfolder F {\n  class D\n}\nclass B\n@enduml");
  });

  it("renames, restyles and changes the kind", () => {
    const src = "@startuml\npackage P {\n  class A\n}\nP ..> Q\npackage Q {\n  class B\n}\n@enduml";
    const m = model(src);
    expect(apply(renamePackage(m, m.packages[0], "業務 層"), src)).toContain('package "業務 層" {\n  class A\n}\n"業務 層" ..> Q');
    expect(apply(updatePackage(m.packages[0], { keyword: "folder", color: "#FFE0B2", stereotype: "Layer" }), src)).toContain("folder P <<Layer>> #FFE0B2 {");
    const aliased = model();
    expect(apply(renamePackage(aliased, packageAt(aliased, 5)!, "中"))).toContain('package "中" as In #lightblue {');
  });

  it("adds packages and classes inside them", () => {
    const m = model();
    expect(apply(addPackage(m))).toContain("C --> D\npackage パッケージ {\n  class Class {\n  }\n}\n@enduml");
    expect(apply(addEntityToPackage(m, packageAt(m, 5)!, "class", "Class"))).toContain("    class C\n    class Class {\n    }\n  }");
  });

  it("maps package clusters of the real SVG", () => {
    const svg = sanitizeSvg(readFileSync(resolve(__dirname, "__fixtures__", "cls-packages.svg"), "utf-8"))!;
    const block = findBlocks(SRC)[0];
    const map = buildHitMap(svg, model(), { block, lineOffset: 1, lines: SRC.split("\n") });
    expect(["package:1", "package:5", "package:9"].map((k) => map.byKey.get(k)?.[0]?.getAttribute("data-entity"))).toEqual(["..", "In", "F"]);
    expect(map.byKey.get("entity:C")).toHaveLength(1);
  });
});
