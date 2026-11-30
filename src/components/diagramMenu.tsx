/** Context menu entries for the diagram canvas (per selection type). */
import { ArrowDown, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUp, Code2, FolderInput, FolderOutput, FolderPlus, Maximize, MousePointerSquareDashed, Pencil, Plus, StickyNote, Trash2, X } from "lucide-react";
import { addNoteFor, commit, commitAndFocus, modelFor } from "../lib/actions";
import { revealLine } from "../lib/editorBridge";
import { colorMany } from "../lib/plantuml/batch";
import {
  addEntity,
  addMember,
  RELATION_LABELS,
  relationType,
  reverseRelation,
  setRelationType,
  type RelationType,
} from "../lib/plantuml/classEdits";
import type { ClassModel } from "../lib/plantuml/classModel";
import {
  addEntityToPackage,
  addPackage,
  deletePackageWithContents,
  entityPackage,
  moveToPackage,
  PACKAGE_KINDS,
  packageAt,
  packageTree,
  updatePackage,
  wrapInPackage,
} from "../lib/plantuml/packageEdits";
import type { DiagramType } from "../lib/plantuml/detect";
import type { Selection } from "../lib/plantuml/lineEdits";
import {
  addMessage,
  addParticipant,
  addElse,
  FRAGMENT_DEFAULT_LABEL,
  FRAGMENT_LABELS,
  moveMessage,
  updateFragment,
  wrapMessages,
  type MessageSlot,
  moveParticipant,
  updateMessage,
  wrapInFragment,
  type FragmentKind,
} from "../lib/plantuml/sequenceEdits";
import { boxOf, type SequenceModel } from "../lib/plantuml/sequenceModel";
import { addBox, addParticipantToBox, boxAt, moveToBox, updateBox, wrapInBox } from "../lib/plantuml/boxEdits";
import type { DiagramInfo } from "../lib/useDiagram";
import { selKey, useApp } from "../store";
import type { MenuEntry } from "./ContextMenu";
import { deleteSelection, selectionLine } from "./DiagramView";

const item = (label: string, onSelect: () => void, extra: Partial<Extract<MenuEntry, { kind: "item" }>> = {}): MenuEntry => ({ kind: "item", label, onSelect, ...extra });
const sep: MenuEntry = { kind: "separator" };

interface Helpers {
  /** Opens the inline editor for the given selection. */
  rename: (sel: Selection) => void;
  /** Sequence diagrams: height (slot) of the right-click, used to place notes. */
  noteSlot?: MessageSlot;
}

export function buildDiagramMenu(info: DiagramInfo, type: DiagramType, sel: Selection | null, helpers: Helpers): MenuEntry[] {
  const app = useApp.getState();
  const model = info.model ?? modelFor(info, type);
  const showInCode = (s: Selection): MenuEntry[] => {
    const line = selectionLine(info, s);
    return line === null
      ? []
      : [
          item("コードで表示", () => {
            app.setMode("split");
            setTimeout(() => revealLine(line), 0);
          }, { icon: <Code2 size={14} /> }),
        ];
  };
  const del = (s: Selection | null, label = "削除"): MenuEntry => item(label, () => deleteSelection(info, s), { icon: <Trash2 size={14} />, hint: "Delete", danger: true });

  // Several items selected and the click was on one of them.
  if (sel && app.multi.length > 1 && app.multi.some((m) => selKey(m) === selKey(sel))) {
    const msgLines = app.multi.filter((m) => m.type === "message").map((m) => (m as { line: number }).line);
    const wrap: MenuEntry[] =
      model?.type === "sequence" && msgLines.length
        ? [
            { kind: "header", label: `メッセージ ${msgLines.length} 件をフラグメントで囲む` },
            ...(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) =>
              item(FRAGMENT_LABELS[k], () => commit(wrapMessages(model as SequenceModel, info.lines, msgLines, k, FRAGMENT_DEFAULT_LABEL[k]))),
            ),
          ]
        : [];
    const boxes = app.multi.filter((m) => m.type === "entity" || m.type === "package");
    const parts = app.multi.filter((m) => m.type === "participant").map((m) => (m as { id: string }).id);
    const pack: MenuEntry[] =
      model && model.type !== "sequence" && boxes.length
        ? [item("新しいパッケージで囲む", () => commitAndFocus(wrapInPackage(model, info.lines, boxes)), { icon: <FolderPlus size={14} /> })]
        : model?.type === "sequence" && parts.length
          ? [item(`参加者 ${parts.length} 人を新しいグループで囲む`, () => commitAndFocus(wrapInBox(model as SequenceModel, parts)), { icon: <FolderPlus size={14} /> })]
          : [];
    return [
      { kind: "header", label: `${app.multi.length} 個を選択中` },
      ...wrap,
      ...pack,
      { kind: "swatches", label: "色をまとめて変更", onPick: (c) => commit(colorMany(model, app.multi, c)) },
      sep,
      del(null),
    ];
  }

  if (!sel) {
    const entries: MenuEntry[] = [];
    if ((type === "class" || type === "object") && model && model.type !== "sequence") {
      const cm = model as ClassModel;
      if (type === "class") {
        entries.push(item("クラスを追加", () => commitAndFocus(addEntity(cm, "class", "Class")), { icon: <Plus size={14} /> }));
        entries.push(item("インタフェースを追加", () => commitAndFocus(addEntity(cm, "interface", "Interface")), { icon: <Plus size={14} /> }));
      } else {
        entries.push(item("オブジェクトを追加", () => commitAndFocus(addEntity(cm, "object", "obj")), { icon: <Plus size={14} /> }));
      }
      entries.push(item("パッケージを追加", () => commitAndFocus(addPackage(cm)), { icon: <FolderPlus size={14} /> }));
    } else if (type === "sequence" && model?.type === "sequence") {
      entries.push(item("参加者を追加", () => commitAndFocus(addParticipant(model, "participant", "参加者")), { icon: <Plus size={14} /> }));
      entries.push(item("アクターを追加", () => commitAndFocus(addParticipant(model, "actor", "アクター")), { icon: <Plus size={14} /> }));
      entries.push(item("グループ (box) を追加", () => commitAndFocus(addBox(model)), { icon: <FolderPlus size={14} /> }));
    }
    entries.push(item(type === "sequence" ? "ここにノートを追加" : "ノートを追加", () => addNoteFor(info, type, null, { slot: helpers.noteSlot }), { icon: <StickyNote size={14} /> }));
    entries.push(sep);
    entries.push(item("すべて選択", () => selectAll(info), { icon: <MousePointerSquareDashed size={14} />, hint: "Ctrl+A" }));
    entries.push(item("全体を表示", () => app.requestFit(), { icon: <Maximize size={14} />, hint: "Ctrl+Shift+F" }));
    return entries;
  }

  switch (sel.type) {
    case "entity": {
      if (!model || model.type === "sequence") break;
      const e = model.entities.find((x) => x.id === sel.id);
      if (!e) break;
      const isObject = model.type === "object" || e.kind === "object" || e.kind === "map";
      return [
        { kind: "header", label: e.display },
        item("名前を変更", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        ...(isObject
          ? [item("フィールドを追加", () => commit(addMember(model, e, e.kind === "map" ? "キー => 値" : "属性 = 値")), { icon: <Plus size={14} /> })]
          : e.kind === "enum"
            ? [item("値を追加", () => commit(addMember(model, e, "VALUE")), { icon: <Plus size={14} /> })]
            : [
                item("属性を追加", () => commit(addMember(model, e, "+属性 : 型")), { icon: <Plus size={14} /> }),
                item("操作を追加", () => commit(addMember(model, e, "+操作() : void")), { icon: <Plus size={14} /> }),
              ]),
        item("ノートを付ける", () => addNoteFor(info, type, sel), { icon: <StickyNote size={14} /> }),
        item("ここから関係を引く", () => app.setTool({ kind: "relation", relation: "association", from: e.id }), { icon: <ArrowRight size={14} /> }),
        ...packageEntries(info, model, sel, entityPackage(model, e)),
        { kind: "swatches", label: "背景色", onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...showInCode(sel),
        del(sel, `「${e.display}」を削除`),
      ];
    }
    case "member": {
      // The member's own actions, followed by the actions of its class.
      const memberEntries: MenuEntry[] = [
        { kind: "header", label: "メンバー" },
        item("メンバーを編集", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        item("メンバーを削除", () => deleteSelection(info, sel), { icon: <Trash2 size={14} />, danger: true }),
        sep,
      ];
      const classEntries = buildDiagramMenu(info, type, { type: "entity", id: sel.id }, helpers);
      return [...memberEntries, ...classEntries];
    }
    case "relation": {
      if (!model || model.type === "sequence") break;
      const r = model.relations.find((x) => x.line === sel.line);
      if (!r) break;
      const current = relationType(r.arrow);
      return [
        { kind: "header", label: `${r.from} → ${r.to}` },
        item("ラベルを編集", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        item("向きを反転", () => commit(reverseRelation(r)), { icon: <ArrowLeftRight size={14} /> }),
        { kind: "header", label: "種類" },
        ...(Object.keys(RELATION_LABELS) as RelationType[]).map((t) =>
          item(RELATION_LABELS[t], () => commit(setRelationType(r, t)), { checked: t === current }),
        ),
        { kind: "swatches", label: "線の色", onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...showInCode(sel),
        del(sel),
      ];
    }
    case "participant": {
      if (model?.type !== "sequence") break;
      const sm = model as SequenceModel;
      const p = sm.participants.find((x) => x.id === sel.id);
      if (!p) break;
      const others = sm.participants.filter((q) => q.id !== p.id);
      return [
        { kind: "header", label: p.display },
        item("名前を変更", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        item("ここにノートを付ける", () => addNoteFor(info, type, sel, { slot: helpers.noteSlot }), { icon: <StickyNote size={14} /> }),
        item("左へ移動", () => commit(moveParticipant(sm, p, -1)), { icon: <ArrowLeft size={14} /> }),
        item("右へ移動", () => commit(moveParticipant(sm, p, 1)), { icon: <ArrowRight size={14} /> }),
        ...groupEntries(sm, p),
        ...(others.length ? [{ kind: "header", label: "メッセージを送る" } as MenuEntry] : []),
        ...others.map((q) => item(`→ ${q.display}`, () => commit(addMessage(sm, p.id, q.id)))),
        item("↻ 自分へ", () => commit(addMessage(sm, p.id, p.id))),
        { kind: "swatches", label: "色", onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...showInCode(sel),
        del(sel),
      ];
    }
    case "message": {
      if (model?.type !== "sequence") break;
      const sm = model as SequenceModel;
      const m = sm.messages.find((x) => x.line === sel.line);
      if (!m) break;
      return [
        item("ラベルを編集", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        ...(m.kind === "message" ? [item("向きを反転", () => commit(updateMessage(m, { from: m.to, to: m.from })), { icon: <ArrowLeftRight size={14} /> })] : []),
        item("上へ移動", () => commit(moveMessage(sm, info.lines, m, -1)), { icon: <ArrowUp size={14} /> }),
        item("下へ移動", () => commit(moveMessage(sm, info.lines, m, 1)), { icon: <ArrowDown size={14} /> }),
        item("このメッセージにノートを付ける", () => addNoteFor(info, type, sel), { icon: <StickyNote size={14} /> }),
        { kind: "header", label: "フラグメントで囲む" },
        ...(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) =>
          item(FRAGMENT_LABELS[k], () => commit(wrapInFragment(info.lines, m.line, m.line, k, k === "loop" ? "繰り返し" : "条件"))),
        ),
        { kind: "swatches", label: "線の色", onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...showInCode(sel),
        del(sel),
      ];
    }
    case "note":
      return [
        item("内容を編集", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        { kind: "swatches", label: "背景色", onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...showInCode(sel),
        del(sel),
      ];
    case "package": {
      if (model?.type === "sequence") {
        const sm = model as SequenceModel;
        const b = boxAt(sm, sel.line);
        if (!b) break;
        return [
          { kind: "header", label: b.title || "グループ" },
          item("名前を変更", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
          item("参加者を追加", () => commitAndFocus(addParticipantToBox(sm, b)), { icon: <Plus size={14} /> }),
          { kind: "swatches", label: "背景色", onPick: (c) => commit(updateBox(b, { color: c })) },
          sep,
          ...showInCode(sel),
          item("枠を外す (参加者は残す)", () => deleteSelection(info, sel), { icon: <X size={14} />, hint: "Delete" }),
        ];
      }
      if (!model) break;
      const p = packageAt(model, sel.line);
      if (!p) break;
      const isObject = model.type === "object";
      return [
        { kind: "header", label: p.display },
        item("名前を変更", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        isObject
          ? item("オブジェクトを追加", () => commitAndFocus(addEntityToPackage(model, p, "object", "obj")), { icon: <Plus size={14} /> })
          : item("クラスを追加", () => commitAndFocus(addEntityToPackage(model, p, "class", "Class")), { icon: <Plus size={14} /> }),
        ...packageEntries(info, model, sel, packageAt(model, p.parent ?? -1) ?? null),
        { kind: "header", label: "種類" },
        ...PACKAGE_KINDS.map((k) => item(k.label, () => commit(updatePackage(p, { keyword: k.keyword })), { checked: k.keyword === p.keyword.toLowerCase() })),
        { kind: "swatches", label: "背景色", onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...showInCode(sel),
        item("枠を外す (中身は残す)", () => deleteSelection(info, sel), { icon: <X size={14} />, hint: "Delete" }),
        item("中身ごと削除", () => {
          commit(deletePackageWithContents(model, p));
          app.select(null);
        }, { icon: <Trash2 size={14} />, danger: true }),
      ];
    }
    case "fragment": {
      if (model?.type !== "sequence") break;
      const f = (model as SequenceModel).fragments.find((x) => x.line === sel.line);
      if (!f) break;
      return [
        { kind: "header", label: `${f.keyword} ${f.label}`.trim() },
        item("ラベルを編集", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        ...(f.keyword === "alt" || f.keyword === "par" ? [item("else を追加", () => commit(addElse(f)), { icon: <Plus size={14} /> })] : []),
        { kind: "header", label: "種類" },
        ...(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) =>
          item(FRAGMENT_LABELS[k], () => commit(updateFragment(f, { keyword: k })), { checked: k === f.keyword }),
        ),
        sep,
        ...showInCode(sel),
        item("枠を外す (中のメッセージは残す)", () => deleteSelection(info, sel), { icon: <Trash2 size={14} />, hint: "Delete", danger: true }),
      ];
    }
    case "line":
      return [item("この行を編集", () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }), ...showInCode(sel), sep, del(sel)];
  }
  return [del(sel)];
}

/** Sequence: wrap a participant in a new group (box), move it to another group, take it out. */
function groupEntries(model: SequenceModel, p: SequenceModel["participants"][number]): MenuEntry[] {
  const current = boxOf(model, p);
  const targets = model.boxes.filter((b) => b !== current);
  return [
    item("新しいグループで囲む", () => commitAndFocus(wrapInBox(model, [p.id])), { icon: <FolderPlus size={14} /> }),
    ...(current ? [item(`「${current.title || "グループ"}」から出す`, () => commit(moveToBox(model, p, null)), { icon: <FolderOutput size={14} /> })] : []),
    ...(targets.length ? [{ kind: "header", label: "グループへ移動" } as MenuEntry] : []),
    ...targets.map((b) => item(b.title || "(名前なし)", () => commit(moveToBox(model, p, b)), { icon: <FolderInput size={14} /> })),
  ];
}

/** Wrap in a new package / move into another package / take out of the current one. */
function packageEntries(info: DiagramInfo, model: ClassModel, sel: Selection, current: ReturnType<typeof packageAt> | null): MenuEntry[] {
  const self = sel.type === "package" ? packageAt(model, sel.line) : undefined;
  const targets = packageTree(model).filter(({ p }) => p !== current && !(self && p.line >= self.line && p.endLine <= self.endLine));
  return [
    item("新しいパッケージで囲む", () => commitAndFocus(wrapInPackage(model, info.lines, [sel])), { icon: <FolderPlus size={14} /> }),
    ...(current ? [item(`「${current.display}」から出す`, () => commit(moveToPackage(model, info.lines, [sel], packageAt(model, current.parent ?? -1) ?? null)), { icon: <FolderOutput size={14} /> })] : []),
    ...(targets.length ? [{ kind: "header", label: "パッケージへ移動" } as MenuEntry] : []),
    ...targets.map(({ p, depth }) => item(`${"　".repeat(depth)}${p.display}`, () => commit(moveToPackage(model, info.lines, [sel], p)), { icon: <FolderInput size={14} /> })),
  ];
}

export function selectAll(info: DiagramInfo) {
  const m = info.model;
  const app = useApp.getState();
  if (m?.type === "sequence") app.setMulti(m.participants.map((p) => ({ type: "participant", id: p.id })));
  else if (m) app.setMulti(m.entities.map((x) => ({ type: "entity", id: x.id })));
}
