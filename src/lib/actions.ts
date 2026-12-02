/**
 * User-level actions shared by the palette, the empty-diagram start screen
 * and the context menu.
 */
import { applyEdit } from "./editorBridge";
import { blockInsertLine } from "./plantuml/blocks";
import { parseClassModel } from "./plantuml/classModel";
import type { DiagramType } from "./plantuml/detect";
import type { EditResult, Selection } from "./plantuml/lineEdits";
import { addNote } from "./plantuml/notes";
import { slotInsertLine, type MessageSlot } from "./plantuml/sequenceEdits";
import { parseSequenceModel } from "./plantuml/sequenceModel";
import type { VisualModel } from "./plantuml/svgMap";
import { getTemplates } from "./plantuml/templates";
import { getLang, type Lang, type MessageKey } from "./i18n";
import type { DiagramInfo } from "./useDiagram";
import { selKey, useApp } from "../store";

/** Diagram types that can share one `@startuml` block (palette can switch between them). */
export const UML_PALETTE_TYPES: DiagramType[] = ["class", "object", "sequence", "usecase", "activity", "state", "component", "deployment", "er", "timing"];

export function commit(result: EditResult) {
  if (result.edits.length) applyEdit(result);
}

/** Draws a relation / message and opens its label editor on the diagram right away. */
export function commitAndLabel(result: EditResult) {
  commit(result);
  if (result.edits.length && result.select) useApp.getState().setPendingLabel(result.select);
}

/** Adds an element and puts the caret in its name field once. */
export function commitAndFocus(result: EditResult) {
  commit(result);
  if (result.select) useApp.getState().requestFocus(selKey(result.select));
}

/** Palette type: chosen by the user, otherwise the detected type (class for an empty diagram). */
export function paletteTypeFor(info: DiagramInfo, chosen: DiagramType | null): DiagramType {
  if (info.block.kind !== "uml") return info.type;
  if (chosen && UML_PALETTE_TYPES.includes(chosen)) return chosen;
  return info.type === "other" ? "class" : info.type;
}

/** The detected model, or one parsed as `type` so elements can be added to an empty/other diagram. */
export function modelFor(info: DiagramInfo, type: DiagramType): VisualModel | null {
  // Class and object models are interchangeable for adding elements.
  const family = (x: string) => (x === "object" ? "class" : x);
  if (info.model && family(info.model.type) === family(type)) return info.model;
  const text = info.lines.join("\n");
  if (type === "class" || type === "object" || type === "deployment") return parseClassModel(text, info.block, type);
  if (type === "sequence") return parseSequenceModel(text, info.block);
  return null;
}

/** True when the diagram has no statements yet (only @start/@end, blanks and comments). */
export function isEmptyDiagram(info: DiagramInfo): boolean {
  const first = info.block.bare ? info.block.start : info.block.start + 1;
  const last = blockInsertLine(info.block, info.lines);
  for (let i = first; i < last; i++) {
    const t = info.lines[i].trim();
    if (t && !t.startsWith("'") && !/^(skinparam|!theme|!option|!pragma|title|hide|show)\b/i.test(t)) return false;
  }
  return true;
}

/** Starting content per diagram type, in the UI language. */
const STARTERS: Record<Lang, Partial<Record<DiagramType, string[]>>> = {
  ja: {
    class: ["class クラス1 {", "  +属性 : 型", "  +操作() : void", "}"],
    object: ["object オブジェクト1 {", "  属性 = 値", "}"],
    sequence: ["actor ユーザー", "participant システム", "ユーザー -> システム : リクエスト", "システム --> ユーザー : レスポンス"],
    usecase: ["left to right direction", "actor 利用者", 'usecase "ユースケース" as UC1', "利用者 --> UC1"],
    activity: ["start", ":処理;", "stop"],
    state: ["[*] --> 状態1", "状態1 --> [*]"],
    component: ["[コンポーネントA] --> [コンポーネントB]"],
    deployment: ['node "サーバ" as server', 'database "DB" as db', "server --> db"],
    er: ["entity テーブル {", "  * id : number <<PK>>", "  --", "  名前 : text", "}"],
    timing: ['robust "状態" as S', "@0", "S is 待機", "@10", "S is 処理中"],
  },
  en: {
    class: ["class Class1 {", "  +attribute : Type", "  +operation() : void", "}"],
    object: ["object object1 {", "  field = value", "}"],
    sequence: ["actor User", "participant System", "User -> System : Request", "System --> User : Response"],
    usecase: ["left to right direction", "actor User", 'usecase "Use case" as UC1', "User --> UC1"],
    activity: ["start", ":Do something;", "stop"],
    state: ["[*] --> State1", "State1 --> [*]"],
    component: ["[Component A] --> [Component B]"],
    deployment: ['node "Server" as server', 'database "DB" as db', "server --> db"],
    er: ["entity Table {", "  * id : number <<PK>>", "  --", "  name : text", "}"],
    timing: ['robust "State" as S', "@0", "S is Idle", "@10", "S is Busy"],
  },
};

/** `label` / `hint` are message keys. */
export const START_CHOICES: Array<{ type: DiagramType; label: MessageKey; hint: MessageKey }> = [
  { type: "class", label: "diagram.class", hint: "start.hint.class" },
  { type: "sequence", label: "diagram.sequence", hint: "start.hint.sequence" },
  { type: "object", label: "diagram.object", hint: "start.hint.object" },
  { type: "usecase", label: "diagram.usecase", hint: "start.hint.usecase" },
  { type: "activity", label: "diagram.activity", hint: "start.hint.activity" },
  { type: "state", label: "diagram.state", hint: "start.hint.state" },
  { type: "component", label: "diagram.component", hint: "start.hint.component" },
  { type: "deployment", label: "diagram.deployment", hint: "start.hint.deployment" },
  { type: "er", label: "diagram.er", hint: "start.hint.er" },
  { type: "mindmap", label: "diagram.mindmap", hint: "start.hint.mindmap" },
  { type: "gantt", label: "diagram.gantt", hint: "start.hint.gantt" },
];

/** Fills an empty diagram with a small starting point of the chosen type. */
export function startDiagram(info: DiagramInfo, type: DiagramType) {
  const app = useApp.getState();
  const starter = STARTERS[getLang()][type];
  if (starter && (info.block.kind === "uml" || info.block.bare)) {
    commit({ edits: [{ kind: "insert", before: blockInsertLine(info.block, info.lines), lines: starter }] });
  } else {
    // Other families need their own @startxxx block: replace the empty block with the sample.
    const t = getTemplates().find((x) => x.type === type);
    if (!t) return;
    commit({
      edits: [
        { kind: "delete", line: info.block.start, endLine: info.block.end },
        { kind: "insert", before: info.block.start, lines: t.source.trimEnd().split("\n") },
      ],
    });
  }
  app.setPaletteType(type);
  app.requestFit();
}

/**
 * Adds a note attached to the selected element, or a free-standing note.
 *
 * Sequence diagrams draw notes in source order (= time), so the note is placed
 * where it belongs: right after a selected message (attached to it), or at the
 * height given by `slot` (e.g. where the user right-clicked), otherwise near the top.
 */
export function addNoteFor(info: DiagramInfo, type: DiagramType, sel: Selection | null, opts: { slot?: MessageSlot } = {}) {
  const model = modelFor(info, type);
  const notes = model?.notes ?? [];
  const endLine = blockInsertLine(info.block, info.lines);

  if (type === "sequence" && model?.type === "sequence") {
    if (sel?.type === "message") {
      const m = model.messages.find((x) => x.line === sel.line);
      if (m) return commitAndFocus(addNote(m.line + 1, notes, { onMessage: true }));
    }
    const at = opts.slot ? slotInsertLine(model, model.messages, opts.slot, info.lines) : null;
    if (sel?.type === "participant") {
      return commitAndFocus(addNote(at ?? model.declInsertLine, notes, { target: sel.id, position: "right" }));
    }
    return commitAndFocus(addNote(at ?? endLine, notes, { sequence: true }));
  }

  let target: string | undefined;
  if (sel?.type === "entity" || sel?.type === "participant" || sel?.type === "member") target = sel.id;
  commitAndFocus(addNote(endLine, notes, { target }));
}
