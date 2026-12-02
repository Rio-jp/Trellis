// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { findBlocks } from "./blocks";
import { deleteMany } from "./batch";
import { addBox, addParticipantToBox, boxAt, boxMembers, moveToBox, unwrapBox, updateBox, wrapInBox } from "./boxEdits";
import { applyLineEditsToText, type EditResult } from "./lineEdits";
import { addParticipantAt, fragmentSkeleton, moveMessagesToSlot, moveParticipant, moveParticipantsTo, moveParticipantTo } from "./sequenceEdits";
import { boxOf, parseSequenceModel } from "./sequenceModel";
import { buildHitMap, sanitizeSvg } from "./svgMap";

const SRC = `@startuml
actor 利用者
box "業務層" #LightBlue
  participant 注文サービス
  participant 在庫 as Stock
end box
box インフラ
  database DB
end box
利用者 -> 注文サービス : 注文
注文サービス -> Stock : 引当
Stock -> DB : 更新
@enduml`;

const model = (src = SRC) => parseSequenceModel(src, findBlocks(src)[0]);
const apply = (r: EditResult, src = SRC) => applyLineEditsToText(src, r.edits);
const part = (m: ReturnType<typeof model>, id: string) => m.participants.find((p) => p.id === id)!;

describe("sequence boxes", () => {
  it("parses boxes and their members", () => {
    const m = model();
    expect(m.boxes.map((b) => [b.title, b.color, b.line, b.endLine])).toEqual([
      ["業務層", "#LightBlue", 2, 5],
      ["インフラ", "", 6, 8],
    ]);
    expect(boxMembers(m, m.boxes[0]).map((p) => p.id)).toEqual(["注文サービス", "Stock"]);
    expect(boxOf(m, m.participants[0])).toBeNull();
  });

  it("does not treat `end box` as the end of a fragment", () => {
    const src = "@startuml\nbox G\n  participant A\nend box\nloop 3回\n  A -> B\nend\n@enduml";
    const m = model(src);
    expect(m.fragments.map((f) => [f.keyword, f.line, f.endLine])).toEqual([["loop", 4, 6]]);
    expect(m.boxes).toHaveLength(1);
  });

  it("keeps boxes when reordering participants", () => {
    const m = model();
    // Swap the two members inside the box.
    expect(apply(moveParticipant(m, part(m, "Stock"), -1))).toContain('actor 利用者\nbox "業務層" #LightBlue\n  participant "在庫" as Stock\n  participant 注文サービス\nend box\nbox "インフラ"\n  database DB\nend box');
    // Dropped between two members of a box: joins it.
    expect(apply(moveParticipantTo(m, part(m, "利用者"), 1))).toContain('box "業務層" #LightBlue\n  participant 注文サービス\n  actor 利用者\n  participant "在庫" as Stock\nend box');
    // Moved to the far right, next to nothing of its box: leaves it.
    expect(apply(moveParticipantTo(m, part(m, "注文サービス"), 3))).toContain('box "インフラ"\n  database DB\nend box\nparticipant 注文サービス');
  });

  it("wraps participants in a new box where the first one is shown", () => {
    const m = model();
    const r = wrapInBox(m, ["利用者"]);
    expect(apply(r)).toMatch(/^@startuml\nbox "グループ"\n {2}actor 利用者\nend box\nbox "業務層"/);
    expect(r.select).toEqual({ type: "package", line: 1 });
    // Participants used only by messages get a declaration.
    const src = "@startuml\nA -> B : x\nB -> C\n@enduml";
    expect(apply(wrapInBox(model(src), ["B", "C"], "サーバ"), src)).toBe('@startuml\nparticipant A\nbox "サーバ"\n  participant B\n  participant C\nend box\nA -> B : x\nB -> C\n@enduml');
  });

  it("moves a participant into and out of a box", () => {
    const m = model();
    expect(apply(moveToBox(m, part(m, "利用者"), m.boxes[1]))).toContain('box "インフラ"\n  database DB\n  actor 利用者\nend box');
    expect(apply(moveToBox(m, part(m, "注文サービス"), null))).toContain('box "業務層" #LightBlue\n  participant "在庫" as Stock\nend box\nparticipant 注文サービス\nbox "インフラ"');
    expect(moveToBox(m, part(m, "DB"), m.boxes[1]).edits).toEqual([]);
  });

  it("removes only the box on Delete, renames and recolors it", () => {
    const m = model();
    expect(apply(deleteMany(m, [{ type: "package", line: 2 }], SRC.split("\n")))).toContain("actor 利用者\nparticipant 注文サービス\nparticipant 在庫 as Stock\nbox インフラ");
    expect(apply(unwrapBox(SRC.split("\n"), m.boxes[1]))).toContain("end box\ndatabase DB\n利用者 ->");
    expect(apply(updateBox(m.boxes[1], { title: "基盤 層", color: "#FFE0B2" }))).toContain('box "基盤 層" #FFE0B2\n  database DB');
  });

  it("adds boxes and participants inside them", () => {
    const m = model();
    expect(apply(addBox(m))).toContain('end box\nbox "グループ"\n  participant 参加者\nend box\n利用者 ->');
    expect(apply(addParticipantToBox(m, boxAt(m, 6)!, "queue", "キュー"))).toContain("  database DB\n  queue キュー\nend box");
  });

  it("maps box rects and titles of the real SVG", () => {
    const svg = sanitizeSvg(readFileSync(resolve(__dirname, "__fixtures__", "seq-boxes.svg"), "utf-8"))!;
    const map = buildHitMap(svg, model(), { block: findBlocks(SRC)[0], lineOffset: 1, lines: SRC.split("\n") });
    expect(map.byKey.get("package:2")?.map((e) => e.tagName)).toEqual(["rect", "text"]);
    expect(map.byKey.get("package:6")?.[1]?.textContent).toBe("インフラ");
    // Only the title is a click target (the rect spans the whole height).
    const rect = map.byKey.get("package:2")![0];
    expect(map.targets.has(rect)).toBe(false);
  });
});

describe("adding a participant where it is dropped", () => {
  const order = (src: string) => model(src).participants.map((p) => p.id);

  it("goes in at the dropped position, joining the group it lands in", () => {
    const m = model();
    // Between 利用者 and the first group member: outside the group.
    const first = apply(addParticipantAt(m, "participant", "参加者", 1));
    expect(order(first)).toEqual(["利用者", "参加者", "注文サービス", "Stock", "DB"]);
    expect(boxOf(model(first), part(model(first), "参加者"))).toBeNull();
    // Between two members of 業務層: inside it.
    const inside = apply(addParticipantAt(m, "control", "制御", 2));
    expect(order(inside)).toEqual(["利用者", "注文サービス", "制御", "Stock", "DB"]);
    expect(boxOf(model(inside), part(model(inside), "制御"))?.title).toBe("業務層");
    expect(inside).toContain("  control 制御");
    // Explicit group (dropped inside the インフラ frame).
    const infra = apply(addParticipantAt(m, "database", "DB", 5, m.boxes[1]));
    expect(boxOf(model(infra), part(model(infra), "DB2"))?.title).toBe("インフラ");
  });

  it("is appended like a click when dropped after the last participant", () => {
    const m = model();
    expect(order(apply(addParticipantAt(m, "actor", "アクター", 9)))).toEqual(["利用者", "注文サービス", "Stock", "DB", "アクター"]);
  });

  it("builds fragment skeletons with two branches for alt / par", () => {
    expect(fragmentSkeleton("loop", "A", "B")).toHaveLength(3);
    expect(fragmentSkeleton("alt", "A", "B").filter((l) => l.startsWith("else"))).toHaveLength(1);
  });
});

describe("moving several selected items together", () => {
  it("moves participants as a block, keeping their order", () => {
    const m = model();
    // Dropped at the right end, outside every group (Stock leaves 業務層).
    const out = apply(moveParticipantsTo(m, [part(m, "利用者"), part(m, "Stock")], 4, null));
    expect(model(out).participants.map((p) => p.id)).toEqual(["注文サービス", "DB", "利用者", "Stock"]);
    // Without a group given, each keeps its group (members of a group stay together).
    const kept = apply(moveParticipantsTo(m, [part(m, "利用者")], 4));
    expect(model(kept).participants.map((p) => p.id)).toEqual(["注文サービス", "Stock", "DB", "利用者"]);
  });

  it("moves messages as a block to a slot among the others", () => {
    const m = model();
    const lines = SRC.split("\n");
    // 注文 and 引当 go after 更新 (the only other message).
    const r = moveMessagesToSlot(m, lines, m.messages.slice(0, 2), { index: 1, before: false });
    const out = apply(r);
    expect(model(out).messages.map((x) => x.label)).toEqual(["更新", "注文", "引当"]);
    expect(r.selectAll.map((x) => (x as { line: number }).line).map((l) => out.split("\n")[l])).toEqual(["利用者 -> 注文サービス : 注文", "注文サービス -> Stock : 引当"]);
    // Dropped where they already are: nothing changes.
    expect(moveMessagesToSlot(m, lines, m.messages.slice(0, 2), { index: 0, before: true }).edits).toEqual([]);
  });
});

