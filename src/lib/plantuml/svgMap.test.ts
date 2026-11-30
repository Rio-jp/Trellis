// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { findBlocks } from "./blocks";
import { parseClassModel } from "./classModel";
import { parseSequenceModel } from "./sequenceModel";
import { buildHitMap, hitTest, isSafeSvgReference, sanitizeSvg, selectionKey } from "./svgMap";

function svgOf(markup: string): SVGSVGElement {
  const el = sanitizeSvg(markup)!;
  document.body.replaceChildren(el);
  return el;
}

const CLASS_SRC = `@startuml
class "Big Cat" as Cat
class Dog
Cat <|-- Dog : extends
Dog --> Bone
@enduml`;

// Structure follows PlantUML's UGroupType attributes (data-qualified-name, data-uid, data-entity-*-uid).
const CLASS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">
  <g class="entity" data-qualified-name="Cat" data-uid="ent0002" data-source-line="2"><rect/><text>Big Cat</text></g>
  <g class="entity" data-qualified-name="Dog" data-uid="ent0003" data-source-line="3"><rect/><text>Dog</text></g>
  <g class="entity" data-qualified-name="Bone" data-uid="ent0005"><rect/><text>Bone</text></g>
  <g class="link" data-entity-1-uid="ent0002" data-entity-2-uid="ent0003" data-uid="lnk4"><path d="M0 0"/><text>extends</text></g>
  <g class="link" data-entity-1-uid="ent0003" data-entity-2-uid="ent0005" data-uid="lnk6"><path d="M0 0"/></g>
  <text>Title only</text>
  <script>alert(1)</script>
</svg>`;

const SEQ_SRC = `@startuml
participant "Web Server" as Web
User -> Web : request
Web --> User : response
@enduml`;

const SEQ_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">
  <g class="participant participant-head" data-qualified-name="Web"><rect/><text>Web Server</text></g>
  <g class="participant participant-head" data-qualified-name="User"><rect/><text>User</text></g>
  <g class="participant participant-tail" data-qualified-name="Web"><rect/></g>
  <g class="message" data-participant-1="User" data-participant-2="Web"><line/><text>request</text></g>
  <g class="message" data-participant-1="Web" data-participant-2="User"><line/><text>response</text></g>
</svg>`;

describe("svg hit map", () => {
  it("maps class entities and links", () => {
    const block = findBlocks(CLASS_SRC)[0];
    const model = parseClassModel(CLASS_SRC, block, "class");
    const svg = svgOf(CLASS_SVG);
    const map = buildHitMap(svg, model, { block, lineOffset: 1, lines: CLASS_SRC.split("\n") });
    const keys = [...map.targets.values()].map(selectionKey);
    expect(keys).toEqual(expect.arrayContaining(["entity:Cat", "entity:Dog", "entity:Bone", "relation:3", "relation:4"]));
    const text = svg.querySelector("g.link text")!;
    expect(hitTest(map, text, svg)?.sel).toEqual({ type: "relation", line: 3 });
  });

  it("maps sequence participants (head and tail) and messages", () => {
    const block = findBlocks(SEQ_SRC)[0];
    const model = parseSequenceModel(SEQ_SRC, block);
    const svg = svgOf(SEQ_SVG);
    const map = buildHitMap(svg, model, { block, lineOffset: 0, lines: SEQ_SRC.split("\n") });
    expect(map.byKey.get("participant:Web")).toHaveLength(2);
    expect(map.byKey.get("participant:User")).toHaveLength(1);
    expect(map.byKey.has("message:2")).toBe(true);
    expect(map.byKey.has("message:3")).toBe(true);
  });

  it("falls back to text search for other diagrams", () => {
    const src = "@startmindmap\n* Root\n** Child\n@endmindmap";
    const block = findBlocks(src)[0];
    const svg = svgOf(`<svg xmlns="http://www.w3.org/2000/svg"><g><text>Root</text></g><g><text>Child</text></g></svg>`);
    const map = buildHitMap(svg, null, { block, lineOffset: 0, lines: src.split("\n") });
    expect([...map.targets.values()]).toEqual([
      { type: "line", line: 1 },
      { type: "line", line: 2 },
    ]);
  });

  it("strips scripts and event handlers", () => {
    const svg = svgOf(`<svg xmlns="http://www.w3.org/2000/svg"><script>x()</script><a href="javascript:x()"><rect onclick="x()"/></a></svg>`);
    expect(svg.querySelector("script")).toBeNull();
    expect(svg.querySelector("rect")!.getAttribute("onclick")).toBeNull();
    expect(svg.querySelector("a")!.getAttribute("href")).toBeNull();
  });
});

// Real PlantUML 1.2025.10 output (src/lib/plantuml/__fixtures__), rendered with
// "!pragma layout smetana" injected after @startuml (lineOffset = 1).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const fixture = (name: string) => readFileSync(resolve(__dirname, "__fixtures__", name), "utf-8");

const REAL_CLASS_SRC = `@startuml
abstract class 資料 {
  +タイトル : String
  +貸出可能() : bool
}
class 書籍 {
  +ISBN : String
}
class 雑誌
interface 貸出可能
class 会員 {
  +会員番号 : int
}
資料 <|-- 書籍
資料 <|-- 雑誌
書籍 ..|> 貸出可能
会員 "1" o-- "0..*" 資料 : 借りる
@enduml`;

const REAL_SEQ_SRC = `@startuml
actor 利用者
participant "Webアプリ" as Web
database DB
利用者 -> Web : ログイン
Web -> DB : 検索
DB --> Web : 結果
alt 成功
  Web --> 利用者 : トップ
else 失敗
  Web --> 利用者 : エラー
end
@enduml`;

describe("svg hit map (real PlantUML output)", () => {
  it("maps Japanese class names via source lines", () => {
    const block = findBlocks(REAL_CLASS_SRC)[0];
    const model = parseClassModel(REAL_CLASS_SRC, block, "class");
    const svg = svgOf(fixture("cls.svg"));
    const map = buildHitMap(svg, model, { block, lineOffset: 1, lines: REAL_CLASS_SRC.split("\n") });
    for (const id of ["資料", "書籍", "雑誌", "貸出可能", "会員"]) expect(map.byKey.has(`entity:${id}`), id).toBe(true);
    for (const line of [13, 14, 15, 16]) expect(map.byKey.has(`relation:${line}`), `line ${line}`).toBe(true);
  });

  it("maps Japanese participants and all messages", () => {
    const block = findBlocks(REAL_SEQ_SRC)[0];
    const model = parseSequenceModel(REAL_SEQ_SRC, block);
    const svg = svgOf(fixture("seq.svg"));
    const map = buildHitMap(svg, model, { block, lineOffset: 0, lines: REAL_SEQ_SRC.split("\n") });
    expect(map.byKey.get("participant:利用者")?.length).toBe(3); // head, tail, lifeline
    expect(map.byKey.get("participant:Web")?.length).toBe(3);
    expect(map.byKey.get("participant:DB")?.length).toBe(3);
    for (const line of [4, 5, 6, 8, 10]) expect(map.byKey.has(`message:${line}`), `line ${line}`).toBe(true);
  });
});

describe("member hit targets (real PlantUML output)", () => {
  it("maps member texts inside classes", () => {
    const block = findBlocks(REAL_CLASS_SRC)[0];
    const model = parseClassModel(REAL_CLASS_SRC, block, "class");
    const svg = svgOf(fixture("cls.svg"));
    const map = buildHitMap(svg, model, { block, lineOffset: 1, lines: REAL_CLASS_SRC.split("\n") });
    expect(map.byKey.has("member:2")).toBe(true); // +タイトル : String
    expect(map.byKey.has("member:3")).toBe(true); // +貸出可能() : bool
    expect(map.byKey.has("member:6")).toBe(true); // +ISBN : String
    const el = map.byKey.get("member:6")![0];
    expect(hitTest(map, el, svg)?.sel).toEqual({ type: "member", id: "書籍", line: 6 });
  });
});

describe("fragments (real PlantUML output)", () => {
  it("maps tabs, frames, labels and else separators", () => {
    const src = `@startuml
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
    const block = findBlocks(src)[0];
    const model = parseSequenceModel(src, block);
    const svg = svgOf(fixture("seq-fragments.svg"));
    const map = buildHitMap(svg, model, { block, lineOffset: 0, lines: src.split("\n") });
    const loopEls = map.byKey.get("fragment:2") ?? [];
    const altEls = map.byKey.get("fragment:4") ?? [];
    expect(loopEls.map((e) => e.tagName.toLowerCase())).toEqual(["path", "rect", "text", "text"]);
    expect(altEls.map((e) => e.tagName.toLowerCase())).toEqual(["path", "rect", "text", "text", "line", "text"]);
    // Messages are still messages.
    expect(map.byKey.has("message:3")).toBe(true);
  });
});

describe("sanitizeSvg", () => {
  const NS = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';

  it("removes scripts, event handlers and animation elements", () => {
    const el = sanitizeSvg(
      `<svg ${NS}><script>alert(1)</script><g onclick="alert(1)"><text>A</text></g>` +
        `<a href="#x"><set attributeName="href" to="javascript:alert(1)"/><animate attributeName="href" values="https://evil"/></a>` +
        `<foreignObject><div>x</div></foreignObject></svg>`,
    )!;
    expect(el.querySelector("script, set, animate, foreignObject")).toBeNull();
    expect(el.querySelector("g")!.hasAttribute("onclick")).toBe(false);
    expect(el.textContent).toContain("A");
  });

  it("keeps diagram links visible but not navigable", () => {
    const el = sanitizeSvg(
      `<svg ${NS}><a href="https://example.com" xlink:href="https://example.com" target="_top"><text>Docs</text></a>` +
        `<a href="javascript:alert(1)"><text>X</text></a><use href="#shape"/></svg>`,
    )!;
    const links = el.querySelectorAll("a");
    expect(links).toHaveLength(2);
    for (const a of links) {
      expect(a.getAttribute("href")).toBeNull();
      expect(a.getAttributeNS("http://www.w3.org/1999/xlink", "href")).toBeNull();
      expect(a.hasAttribute("target")).toBe(false);
    }
    expect(el.textContent).toContain("Docs");
    expect(el.querySelector("use")!.getAttribute("href")).toBe("#shape");
  });

  it("allows only inline raster images", () => {
    expect(isSafeSvgReference("image", "data:image/png;base64,AAAA")).toBe(true);
    expect(isSafeSvgReference("image", "https://example.com/a.png")).toBe(false);
    expect(isSafeSvgReference("image", "data:image/svg+xml;base64,AAAA")).toBe(false);
    expect(isSafeSvgReference("a", "data:image/png;base64,AAAA")).toBe(false);
    expect(isSafeSvgReference("a", "  #frag")).toBe(true);
  });
});
