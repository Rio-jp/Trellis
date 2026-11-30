import { addPackage, wrapInPackage } from "../lib/plantuml/packageEdits";
import { addBox, wrapInBox } from "../lib/plantuml/boxEdits";
import { MousePointer2, Search, StickyNote, X } from "lucide-react";
import { useMemo, useState } from "react";
import { addNoteFor, commit, commitAndFocus, modelFor, paletteTypeFor, UML_PALETTE_TYPES } from "../lib/actions";
import { blockInsertLine } from "../lib/plantuml/blocks";
import { addEntity, CLASS_KINDS, OBJECT_KINDS, RELATION_LABELS, type RelationType } from "../lib/plantuml/classEdits";
import type { ClassModel } from "../lib/plantuml/classModel";
import { DIAGRAM_LABELS, type DiagramType } from "../lib/plantuml/detect";
import { addParticipant, FRAGMENT_DEFAULT_LABEL, insertStatement, MESSAGE_STYLES, wrapMessages, type FragmentKind } from "../lib/plantuml/sequenceEdits";
import { PARTICIPANT_KINDS, PARTICIPANT_LABELS, type SequenceModel } from "../lib/plantuml/sequenceModel";
import { snippetsFor } from "../lib/plantuml/snippets";
import type { DiagramInfo } from "../lib/useDiagram";
import { useApp, type Tool } from "../store";
import { RelationGlyph, ShapeGlyph } from "./glyphs";

interface Item {
  key: string;
  label: string;
  section: string;
  glyph: React.ReactNode;
  /** Extra words for search. */
  keywords?: string;
  tool?: Tool;
  run?: () => void;
}

const CLASS_RELATIONS: RelationType[] = ["association", "directed", "inheritance", "realization", "dependency", "aggregation", "composition"];
const OBJECT_RELATIONS: RelationType[] = ["association", "directed", "aggregation", "composition", "dependency"];
const FRAGMENTS: Array<{ kind: FragmentKind; label: string }> = [
  { kind: "alt", label: "条件分岐 alt" },
  { kind: "opt", label: "オプション opt" },
  { kind: "loop", label: "繰り返し loop" },
  { kind: "par", label: "並列 par" },
  { kind: "group", label: "グループ" },
];

const text = (s: string) => <span className="arrow-text">{s}</span>;

function sameTool(a: Tool, b: Tool) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Inserts lines before @enduml (or after the selected line) and selects them. */
function insertLines(info: DiagramInfo, lines: string[], afterLine?: number) {
  const before = afterLine !== undefined ? afterLine + 1 : blockInsertLine(info.block, info.lines);
  commit({ edits: [{ kind: "insert", before, lines }], select: { type: "line", line: before } });
}

function buildItems(info: DiagramInfo, type: DiagramType): Item[] {
  const sel = useApp.getState().selection;
  const items: Item[] = [];
  const note = (): Item => ({
    key: "note",
    label: "ノート",
    section: "共通",
    glyph: <StickyNote size={17} />,
    keywords: "note メモ 注釈 コメント",
    run: () => addNoteFor(info, type, useApp.getState().selection),
  });

  if (type === "class" || type === "object") {
    const model = modelFor(info, type) as ClassModel;
    const kinds = type === "class" ? CLASS_KINDS.slice(0, 6) : OBJECT_KINDS;
    for (const k of kinds) {
      const base = type === "class" ? (k.kind === "interface" ? "Interface" : k.kind === "enum" ? "Enum" : "Class") : "obj";
      items.push({ key: `add-${k.kind}`, label: k.label, section: "要素", glyph: <ShapeGlyph kind={k.kind} />, keywords: k.keyword, run: () => commitAndFocus(addEntity(model, k.keyword, base)) });
    }
    for (const r of type === "class" ? CLASS_RELATIONS : OBJECT_RELATIONS) {
      items.push({ key: `rel-${r}`, label: RELATION_LABELS[r], section: "関係 (ドラッグで接続)", glyph: <RelationGlyph type={r} />, keywords: r, tool: { kind: "relation", relation: r } });
    }
    items.push(note());
    items.push({ key: "package", label: "パッケージ", section: "共通", glyph: text("▭"), keywords: "package namespace グループ", run: () => {
        // Wraps the selected classes; otherwise a new package with one class (an empty one is not drawn).
        const app = useApp.getState();
        const sels = (app.multi.length ? app.multi : app.selection ? [app.selection] : []).filter((x) => x.type === "entity" || x.type === "package");
        commitAndFocus(sels.length ? wrapInPackage(model, info.lines, sels) : addPackage(model));
      } });
  } else if (type === "sequence") {
    const model = modelFor(info, type) as SequenceModel;
    const afterLine = sel?.type === "message" ? sel.line : undefined;
    for (const k of PARTICIPANT_KINDS) {
      items.push({ key: `p-${k}`, label: PARTICIPANT_LABELS[k], section: "参加者", glyph: <ShapeGlyph kind={k} />, keywords: k, run: () => commitAndFocus(addParticipant(model, k, PARTICIPANT_LABELS[k])) });
    }
    items.push({
      key: "box",
      label: "グループ",
      section: "参加者",
      glyph: text("▭"),
      keywords: "box グループ パッケージ 層 package",
      run: () => {
        // Wraps the selected participants; otherwise a new group with one participant.
        const app = useApp.getState();
        const ids = (app.multi.length ? app.multi : app.selection ? [app.selection] : []).filter((x) => x.type === "participant").map((x) => (x as { id: string }).id);
        commitAndFocus(ids.length ? wrapInBox(model, ids) : addBox(model));
      },
    });
    for (const m of MESSAGE_STYLES) {
      items.push({ key: `m-${m.style}`, label: m.label.split(/\s+/)[0], section: "メッセージ (ドラッグで接続)", glyph: text(m.arrow), keywords: m.arrow, tool: { kind: "message", arrow: m.arrow } });
    }
    const [a, b] = [model.participants[0]?.id ?? "A", model.participants[1]?.id ?? model.participants[0]?.id ?? "B"];
    for (const f of FRAGMENTS) {
      items.push({
        key: `f-${f.kind}`,
        label: f.label,
        section: "複合フラグメント",
        glyph: text(f.kind),
        keywords: f.kind,
        run: () => {
          // Wrap the selected message(s), or insert a skeleton.
          const selected = useApp.getState().multi.filter((x) => x.type === "message").map((x) => (x as { line: number }).line);
          if (selected.length) commit(wrapMessages(model, info.lines, selected, f.kind, FRAGMENT_DEFAULT_LABEL[f.kind]));
          else
            insertLines(
              info,
              f.kind === "alt" || f.kind === "par"
                ? [`${f.kind} 条件`, `  ${a} -> ${b} : 処理1`, "else それ以外", `  ${a} -> ${b} : 処理2`, "end"]
                : [`${f.kind} ${f.kind === "loop" ? "繰り返し" : "条件"}`, `  ${a} -> ${b} : 処理`, "end"],
            );
        },
      });
    }
    items.push(note());
    items.push({ key: "divider", label: "区切り線", section: "共通", glyph: text("=="), keywords: "divider ==", run: () => commit(insertStatement(model, ["== 区切り =="], afterLine)) });
    items.push({ key: "delay", label: "遅延", section: "共通", glyph: text("…"), keywords: "delay ...", run: () => commit(insertStatement(model, ["... しばらくして ..."], afterLine)) });
    items.push({ key: "space", label: "余白", section: "共通", glyph: text("|||"), keywords: "space", run: () => commit(insertStatement(model, ["|||"], afterLine)) });
    items.push({ key: "ref", label: "参照 ref", section: "共通", glyph: text("ref"), keywords: "ref 参照", run: () => commit(insertStatement(model, [`ref over ${a}, ${b} : 別の図を参照`], afterLine)) });
  } else {
    for (const s of snippetsFor(type)) {
      items.push({
        key: `s-${s.label}`,
        label: s.label,
        section: s.label === "ノート" || s.label === "タイトル" || s.label === "コメント" || s.label === "凡例" ? "共通" : "要素",
        glyph: text("+"),
        keywords: s.text,
        run: () => insertLines(info, s.text.replace("$0", "").split("\n")),
      });
    }
    return items;
  }
  items.push({ key: "legend", label: "凡例", section: "共通", glyph: text("☰"), keywords: "legend", run: () => insertLines(info, ["legend right", "  凡例", "endlegend"]) });
  items.push({ key: "comment", label: "コメント", section: "共通", glyph: text("'"), keywords: "comment", run: () => insertLines(info, ["' コメント"]) });
  return items;
}

export function Palette({ info }: { info: DiagramInfo }) {
  const chosen = useApp((s) => s.paletteType);
  const setPaletteType = useApp((s) => s.setPaletteType);
  const tool = useApp((s) => s.tool);
  const setTool = useApp((s) => s.setTool);
  const selection = useApp((s) => s.selection);
  const [query, setQuery] = useState("");
  const type = paletteTypeFor(info, chosen);

  // Rebuilt when the document or selection changes (actions read the latest model).
  const items = useMemo(() => buildItems(info, type), [info, type, selection]);
  const q = query.trim().toLowerCase();
  const visible = q ? items.filter((it) => `${it.label} ${it.keywords ?? ""} ${it.section}`.toLowerCase().includes(q)) : items;
  const sections = [...new Set(visible.map((i) => i.section))];

  return (
    <aside className="palette">
      <div className="palette-head">
        {info.block.kind === "uml" ? (
          <select className="input palette-type" value={type} onChange={(e) => setPaletteType(e.target.value as DiagramType)} title="パレットに表示する図の種類">
            {UML_PALETTE_TYPES.map((t) => (
              <option key={t} value={t}>
                {DIAGRAM_LABELS[t]}
              </option>
            ))}
          </select>
        ) : (
          <div className="palette-type static">{DIAGRAM_LABELS[type]}</div>
        )}
        <div className="palette-search">
          <Search size={13} />
          <input value={query} placeholder="部品を検索" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQuery("")} />
          {query && (
            <button className="mini-btn" onClick={() => setQuery("")} title="クリア">
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="palette-section">
        <div className="palette-grid">
          <button type="button" className={`palette-item ${tool.kind === "select" ? "active" : ""}`} onClick={() => setTool({ kind: "select" })} title="選択 (Esc)">
            <span className="palette-glyph">
              <MousePointer2 size={16} />
            </span>
            <span className="palette-label">選択</span>
          </button>
        </div>
      </div>

      {sections.map((section) => (
        <div className="palette-section" key={section}>
          <div className="palette-title">{section}</div>
          <div className="palette-grid">
            {visible
              .filter((i) => i.section === section)
              .map((it) => {
                const active = !!it.tool && sameTool(tool, it.tool);
                return (
                  <button
                    key={it.key}
                    type="button"
                    className={`palette-item ${active ? "active" : ""}`}
                    title={it.tool ? `${it.label}: 要素から要素へドラッグして接続` : `${it.label}を追加`}
                    onClick={() => {
                      if (it.tool) setTool(active ? { kind: "select" } : it.tool);
                      else it.run?.();
                    }}
                  >
                    <span className="palette-glyph">{it.glyph}</span>
                    <span className="palette-label">{it.label}</span>
                  </button>
                );
              })}
          </div>
        </div>
      ))}
      {visible.length === 0 && <div className="palette-empty">「{query}」に一致する部品はありません</div>}
      {(selection?.type === "entity" || selection?.type === "participant") && (
        <div className="palette-tip">ノートは選択中の「{selection.id}」に付きます</div>
      )}
    </aside>
  );
}
