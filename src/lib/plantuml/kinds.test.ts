// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { findBlocks } from "./blocks";
import { parseSequenceModel } from "./sequenceModel";
import { buildHitMap, sanitizeSvg } from "./svgMap";

const SRC = `@startuml
participant 参加者
actor アクター
boundary 境界
control 制御
entity エンティティ
database データベース
collections コレクション
queue キュー
参加者 -> キュー : m1
制御 -> 境界 : m2
@enduml`;

describe("all participant kinds with Japanese names", () => {
  it("maps head, tail and lifeline of every participant", () => {
    const block = findBlocks(SRC)[0];
    const model = parseSequenceModel(SRC, block);
    const svg = sanitizeSvg(readFileSync(resolve(__dirname, "__fixtures__", "seq-kinds.svg"), "utf-8"))!;
    document.body.replaceChildren(svg);
    const map = buildHitMap(svg, model, { block, lineOffset: 0, lines: SRC.split("\n") });
    const counts = Object.fromEntries(model.participants.map((p) => [p.id, map.byKey.get(`participant:${p.id}`)?.length ?? 0]));
    expect(counts).toEqual({ 参加者: 3, アクター: 3, 境界: 3, 制御: 3, エンティティ: 3, データベース: 3, コレクション: 3, キュー: 3 });
    // Heads are mapped to the right participant (in display order).
    const heads = [...svg.querySelectorAll("g.participant-head")].map((g) => map.targets.get(g));
    expect(heads.map((s) => (s && s.type === "participant" ? s.id : null))).toEqual(model.participants.map((p) => p.id));
  });
});
