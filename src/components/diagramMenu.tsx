/** Context menu entries for the diagram canvas (per selection type). */
import { ClipboardPaste, Copy, CopyPlus } from "lucide-react";
import { canCopy, canPaste, copyItems, duplicateItems, pasteItems } from "./clipboardActions";
import { ArrowDown, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUp, Code2, FolderInput, FolderOutput, FolderPlus, Maximize, MousePointerSquareDashed, Pencil, Plus, StickyNote, Trash2, X } from "lucide-react";
import { addNoteFor, commit, commitAndFocus, modelFor } from "../lib/actions";
import { revealLine } from "../lib/editorBridge";
import { t } from "../lib/i18n";
import { colorMany } from "../lib/plantuml/batch";
import {
  addEntity,
  addMember,
  arrowDirection,
  defaultRelation,
  DIRECTION_LABELS,
  DIRECTIONS,
  setArrowDirection,
  updateRelation,
  DEPLOY_KINDS,
  deployBaseName,
  relationLabel,
  relationType,
  relationTypesFor,
  reverseRelation,
  setRelationType,
} from "../lib/plantuml/classEdits";
import type { ClassModel } from "../lib/plantuml/classModel";
import {
  addEntityToPackage,
  addPackage,
  deletePackageWithContents,
  entityPackage,
  moveToPackage,
  packageAt,
  packageKindsFor,
  packageTree,
  updatePackage,
  wrapInPackage,
} from "../lib/plantuml/packageEdits";
import type { DiagramType } from "../lib/plantuml/detect";
import type { Selection } from "../lib/plantuml/lineEdits";
import { plainLabel } from "../lib/plantuml/names";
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
import { activationSpans, addActivation, canAddActivation, canMoveEdge, edgeRange, moveActivationEdge, removeActivation, type ActivationSpan } from "../lib/plantuml/activations";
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
  /** Sequence diagrams: right-click on a lifeline / bar: the message it is level with and the bar under it. */
  activation?: { at: number; span?: ActivationSpan };
}

/** Copy / duplicate of the clicked item(s). */
function clipEntries(info: DiagramInfo, sels: Selection[]): MenuEntry[] {
  if (!canCopy(info, sels)) return [];
  return [
    item(t("menu.copy"), () => copyItems(info, sels), { icon: <Copy size={14} />, hint: "Ctrl+C" }),
    item(t("menu.duplicate"), () => duplicateItems(info, sels), { icon: <CopyPlus size={14} />, hint: "Ctrl+D" }),
  ];
}

export function buildDiagramMenu(info: DiagramInfo, type: DiagramType, sel: Selection | null, helpers: Helpers): MenuEntry[] {
  const app = useApp.getState();
  const model = info.model ?? modelFor(info, type);
  const showInCode = (s: Selection): MenuEntry[] => {
    const line = selectionLine(info, s);
    return line === null
      ? []
      : [
          item(t("menu.showInCode"), () => {
            app.setMode("split");
            setTimeout(() => revealLine(line), 0);
          }, { icon: <Code2 size={14} /> }),
        ];
  };
  const del = (s: Selection | null, label = t("menu.delete")): MenuEntry => item(label, () => deleteSelection(info, s), { icon: <Trash2 size={14} />, hint: "Delete", danger: true });

  // Several items selected and the click was on one of them.
  if (sel && app.multi.length > 1 && app.multi.some((m) => selKey(m) === selKey(sel))) {
    const msgLines = app.multi.filter((m) => m.type === "message").map((m) => (m as { line: number }).line);
    const wrap: MenuEntry[] =
      model?.type === "sequence" && msgLines.length
        ? [
            { kind: "header", label: t("menu.wrapMessages", { count: msgLines.length }) },
            ...(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) =>
              item(FRAGMENT_LABELS[k], () => commit(wrapMessages(model as SequenceModel, info.lines, msgLines, k, FRAGMENT_DEFAULT_LABEL[k]))),
            ),
          ]
        : [];
    const boxes = app.multi.filter((m) => m.type === "entity" || m.type === "package");
    const parts = app.multi.filter((m) => m.type === "participant").map((m) => (m as { id: string }).id);
    const pack: MenuEntry[] =
      model && model.type !== "sequence" && boxes.length
        ? [item(t(model.type === "deployment" ? "menu.wrapInNewFrame" : "menu.wrapInNewPackage"), () => commitAndFocus(wrapInPackage(model, info.lines, boxes)), { icon: <FolderPlus size={14} /> })]
        : model?.type === "sequence" && parts.length
          ? [item(t("menu.wrapParticipants", { count: parts.length }), () => commitAndFocus(wrapInBox(model as SequenceModel, parts)), { icon: <FolderPlus size={14} /> })]
          : [];
    return [
      { kind: "header", label: t("menu.selectedCount", { count: app.multi.length }) },
      ...wrap,
      ...pack,
      { kind: "swatches", label: t("menu.colorAll"), onPick: (c) => commit(colorMany(model, app.multi, c)) },
      sep,
      ...clipEntries(info, app.multi),
      del(null),
    ];
  }

  if (!sel) {
    const entries: MenuEntry[] = [];
    if (type === "deployment" && model && model.type === "deployment") {
      for (const k of DEPLOY_KINDS.slice(0, 4)) {
        entries.push(item(t("menu.addKind", { kind: k.label }), () => commitAndFocus(addEntity(model, k.keyword, deployBaseName(k.keyword))), { icon: <Plus size={14} /> }));
      }
      entries.push(item(t("menu.addFrame"), () => commitAndFocus(addPackage(model)), { icon: <FolderPlus size={14} /> }));
    } else if ((type === "class" || type === "object") && model && model.type !== "sequence") {
      const cm = model as ClassModel;
      if (type === "class") {
        entries.push(item(t("menu.addClass"), () => commitAndFocus(addEntity(cm, "class", "Class")), { icon: <Plus size={14} /> }));
        entries.push(item(t("menu.addInterface"), () => commitAndFocus(addEntity(cm, "interface", "Interface")), { icon: <Plus size={14} /> }));
      } else {
        entries.push(item(t("menu.addObject"), () => commitAndFocus(addEntity(cm, "object", "obj")), { icon: <Plus size={14} /> }));
      }
      entries.push(item(t("menu.addPackage"), () => commitAndFocus(addPackage(cm)), { icon: <FolderPlus size={14} /> }));
    } else if (type === "sequence" && model?.type === "sequence") {
      entries.push(item(t("menu.addParticipant"), () => commitAndFocus(addParticipant(model, "participant", t("src.participant"))), { icon: <Plus size={14} /> }));
      entries.push(item(t("menu.addActor"), () => commitAndFocus(addParticipant(model, "actor", t("src.actor"))), { icon: <Plus size={14} /> }));
      entries.push(item(t("menu.addBox"), () => commitAndFocus(addBox(model)), { icon: <FolderPlus size={14} /> }));
    }
    entries.push(item(type === "sequence" ? t("menu.addNoteHere") : t("menu.addNote"), () => addNoteFor(info, type, null, { slot: helpers.noteSlot }), { icon: <StickyNote size={14} /> }));
    entries.push(sep);
    if (canPaste(info)) entries.push(item(t("menu.paste"), () => pasteItems(info), { icon: <ClipboardPaste size={14} />, hint: "Ctrl+V" }));
    entries.push(item(t("menu.selectAll"), () => selectAll(info), { icon: <MousePointerSquareDashed size={14} />, hint: "Ctrl+A" }));
    entries.push(item(t("menu.fit"), () => app.requestFit(), { icon: <Maximize size={14} />, hint: "Ctrl+Shift+F" }));
    return entries;
  }

  switch (sel.type) {
    case "entity": {
      if (!model || model.type === "sequence") break;
      const e = model.entities.find((x) => x.id === sel.id);
      if (!e) break;
      const isObject = model.type === "object" || e.kind === "object" || e.kind === "map";
      return [
        { kind: "header", label: plainLabel(e.display) },
        item(t("menu.rename"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        ...(model.type === "deployment"
          ? []
          : isObject
          ? [item(t("menu.addField"), () => commit(addMember(model, e, e.kind === "map" ? t("src.mapEntry") : t("src.objectField"))), { icon: <Plus size={14} /> })]
          : e.kind === "enum"
            ? [item(t("menu.addValue"), () => commit(addMember(model, e, "VALUE")), { icon: <Plus size={14} /> })]
            : [
                item(t("menu.addAttribute"), () => commit(addMember(model, e, t("src.attribute"))), { icon: <Plus size={14} /> }),
                item(t("menu.addOperation"), () => commit(addMember(model, e, t("src.operation"))), { icon: <Plus size={14} /> }),
              ]),
        item(t("menu.attachNote"), () => addNoteFor(info, type, sel), { icon: <StickyNote size={14} /> }),
        item(t("menu.drawRelation"), () => app.setTool({ kind: "relation", relation: defaultRelation(model.type), from: e.id }), { icon: <ArrowRight size={14} /> }),
        ...packageEntries(info, model, sel, entityPackage(model, e)),
        { kind: "swatches", label: t("menu.background"), onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...clipEntries(info, [sel]),
        ...showInCode(sel),
        del(sel, t("menu.deleteNamed", { name: plainLabel(e.display) })),
      ];
    }
    case "member": {
      // The member's own actions, followed by the actions of its class.
      const memberEntries: MenuEntry[] = [
        { kind: "header", label: t("menu.member") },
        item(t("menu.editMember"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        item(t("menu.deleteMember"), () => deleteSelection(info, sel), { icon: <Trash2 size={14} />, danger: true }),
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
        item(t("menu.editLabel"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        item(t("menu.reverse"), () => commit(reverseRelation(r)), { icon: <ArrowLeftRight size={14} /> }),
        { kind: "header", label: t("menu.kind") },
        ...relationTypesFor(model.type).map((t) => item(relationLabel(model.type, t), () => commit(setRelationType(r, t)), { checked: t === current })),
        { kind: "header", label: t("menu.direction") },
        ...DIRECTIONS.map((d) =>
          item(DIRECTION_LABELS[d], () => commit(updateRelation(r, { arrow: setArrowDirection(r.arrow, d) })), { checked: d === arrowDirection(r.arrow) }),
        ),
        { kind: "swatches", label: t("menu.lineColor"), onPick: (c) => commit(colorMany(model, [sel], c)) },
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
        item(t("menu.rename"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        item(t("menu.attachNoteHere"), () => addNoteFor(info, type, sel, { slot: helpers.noteSlot }), { icon: <StickyNote size={14} /> }),
        item(t("menu.moveLeft"), () => commit(moveParticipant(sm, p, -1)), { icon: <ArrowLeft size={14} /> }),
        item(t("menu.moveRight"), () => commit(moveParticipant(sm, p, 1)), { icon: <ArrowRight size={14} /> }),
        ...groupEntries(sm, p),
        ...(others.length ? [{ kind: "header", label: t("menu.sendMessage") } as MenuEntry] : []),
        ...others.map((q) => item(`→ ${q.display}`, () => commit(addMessage(sm, p.id, q.id)))),
        item(t("menu.toSelf"), () => commit(addMessage(sm, p.id, p.id))),
        ...(helpers.activation ? activationEntries(sm, info.lines, p.id, helpers.activation) : []),
        { kind: "swatches", label: t("menu.color"), onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...clipEntries(info, [sel]),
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
        item(t("menu.editLabel"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        ...(m.kind === "message" ? [item(t("menu.reverse"), () => commit(updateMessage(m, { from: m.to, to: m.from })), { icon: <ArrowLeftRight size={14} /> })] : []),
        item(t("menu.moveUp"), () => commit(moveMessage(sm, info.lines, m, -1)), { icon: <ArrowUp size={14} /> }),
        item(t("menu.moveDown"), () => commit(moveMessage(sm, info.lines, m, 1)), { icon: <ArrowDown size={14} /> }),
        item(t("menu.attachNoteToMessage"), () => addNoteFor(info, type, sel), { icon: <StickyNote size={14} /> }),
        { kind: "header", label: t("menu.wrapInFragment") },
        ...(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) =>
          item(FRAGMENT_LABELS[k], () => commit(wrapInFragment(info.lines, m.line, m.line, k, k === "loop" ? t("src.loopCondition") : t("src.condition")))),
        ),
        { kind: "swatches", label: t("menu.lineColor"), onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...clipEntries(info, [sel]),
        ...showInCode(sel),
        del(sel),
      ];
    }
    case "note":
      return [
        item(t("menu.editNote"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        { kind: "swatches", label: t("menu.background"), onPick: (c) => commit(colorMany(model, [sel], c)) },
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
          { kind: "header", label: b.title || t("src.group") },
          item(t("menu.rename"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
          item(t("menu.addParticipant"), () => commitAndFocus(addParticipantToBox(sm, b)), { icon: <Plus size={14} /> }),
          { kind: "swatches", label: t("menu.background"), onPick: (c) => commit(updateBox(b, { color: c })) },
          sep,
          ...showInCode(sel),
          item(t("menu.unwrapBox"), () => deleteSelection(info, sel), { icon: <X size={14} />, hint: "Delete" }),
        ];
      }
      if (!model) break;
      const p = packageAt(model, sel.line);
      if (!p) break;
      const isObject = model.type === "object";
      return [
        { kind: "header", label: plainLabel(p.display) },
        item(t("menu.rename"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        ...(model.type === "deployment"
          ? DEPLOY_KINDS.slice(0, 4).map((k) => item(t("menu.addKind", { kind: k.label }), () => commitAndFocus(addEntityToPackage(model, p, k.keyword, deployBaseName(k.keyword))), { icon: <Plus size={14} /> }))
          : [
              isObject
                ? item(t("menu.addObject"), () => commitAndFocus(addEntityToPackage(model, p, "object", "obj")), { icon: <Plus size={14} /> })
                : item(t("menu.addClass"), () => commitAndFocus(addEntityToPackage(model, p, "class", "Class")), { icon: <Plus size={14} /> }),
            ]),
        ...packageEntries(info, model, sel, packageAt(model, p.parent ?? -1) ?? null),
        { kind: "header", label: t("menu.kind") },
        ...packageKindsFor(model.type).map((k) => item(k.label, () => commit(updatePackage(p, { keyword: k.keyword })), { checked: k.keyword === p.keyword.toLowerCase() })),
        { kind: "swatches", label: t("menu.background"), onPick: (c) => commit(colorMany(model, [sel], c)) },
        sep,
        ...showInCode(sel),
        item(t("menu.unwrapPackage"), () => deleteSelection(info, sel), { icon: <X size={14} />, hint: "Delete" }),
        item(t("menu.deleteWithContents"), () => {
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
        item(t("menu.editLabel"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }),
        ...(f.keyword === "alt" || f.keyword === "par" ? [item(t("menu.addElse"), () => commit(addElse(f)), { icon: <Plus size={14} /> })] : []),
        { kind: "header", label: t("menu.kind") },
        ...(Object.keys(FRAGMENT_LABELS) as FragmentKind[]).map((k) =>
          item(FRAGMENT_LABELS[k], () => commit(updateFragment(f, { keyword: k })), { checked: k === f.keyword }),
        ),
        sep,
        ...showInCode(sel),
        item(t("menu.unwrapFragment"), () => deleteSelection(info, sel), { icon: <Trash2 size={14} />, hint: "Delete", danger: true }),
      ];
    }
    case "line":
      return [item(t("menu.editLine"), () => helpers.rename(sel), { icon: <Pencil size={14} />, hint: "F2" }), ...showInCode(sel), sep, del(sel)];
  }
  return [del(sel)];
}

/** Sequence: bar actions of a right-click on a lifeline / bar (start one here, end it here, remove it). */
function activationEntries(model: SequenceModel, lines: string[], id: string, act: NonNullable<Helpers["activation"]>): MenuEntry[] {
  const spans = activationSpans(model, lines);
  if (!spans) return [];
  const header: MenuEntry = { kind: "header", label: t("insp.activation") };
  const span = act.span;
  if (!span) return canAddActivation(model, lines, id, act.at) ? [header, item(t("menu.startActivation"), () => commit(addActivation(model, lines, id, act.at)))] : [];
  const range = edgeRange(model, spans, span, "end");
  const entries: MenuEntry[] = [];
  if (canMoveEdge(span, "end") && act.at >= range.min && act.at <= range.max && span.end?.at !== act.at) {
    entries.push(item(t("menu.endActivationHere"), () => commit(moveActivationEdge(model, lines, span, "end", act.at))));
  }
  if (!span.end || canMoveEdge(span, "end")) entries.push(item(t("menu.removeActivation"), () => commit(removeActivation(model, lines, span))));
  return entries.length ? [header, ...entries] : [];
}

/** Sequence: wrap a participant in a new group (box), move it to another group, take it out. */
function groupEntries(model: SequenceModel, p: SequenceModel["participants"][number]): MenuEntry[] {
  const current = boxOf(model, p);
  const targets = model.boxes.filter((b) => b !== current);
  return [
    item(t("menu.wrapInNewGroup"), () => commitAndFocus(wrapInBox(model, [p.id])), { icon: <FolderPlus size={14} /> }),
    ...(current ? [item(t("menu.takeOutOf", { name: current.title || t("src.group") }), () => commit(moveToBox(model, p, null)), { icon: <FolderOutput size={14} /> })] : []),
    ...(targets.length ? [{ kind: "header", label: t("menu.moveToGroup") } as MenuEntry] : []),
    ...targets.map((b) => item(b.title || t("menu.unnamed"), () => commit(moveToBox(model, p, b)), { icon: <FolderInput size={14} /> })),
  ];
}

/** Wrap in a new package / move into another package / take out of the current one. */
function packageEntries(info: DiagramInfo, model: ClassModel, sel: Selection, current: ReturnType<typeof packageAt> | null): MenuEntry[] {
  const self = sel.type === "package" ? packageAt(model, sel.line) : undefined;
  const targets = packageTree(model).filter(({ p }) => p !== current && !(self && p.line >= self.line && p.endLine <= self.endLine));
  const deploy = model.type === "deployment";
  return [
    item(t(deploy ? "menu.wrapInNewFrame" : "menu.wrapInNewPackage"), () => commitAndFocus(wrapInPackage(model, info.lines, [sel])), { icon: <FolderPlus size={14} /> }),
    ...(current ? [item(t("menu.takeOutOf", { name: plainLabel(current.display) }), () => commit(moveToPackage(model, info.lines, [sel], packageAt(model, current.parent ?? -1) ?? null)), { icon: <FolderOutput size={14} /> })] : []),
    ...(targets.length ? [{ kind: "header", label: t(deploy ? "menu.moveToFrame" : "menu.moveToPackage") } as MenuEntry] : []),
    ...targets.map(({ p, depth }) => item(`${"　".repeat(depth)}${plainLabel(p.display)}`, () => commit(moveToPackage(model, info.lines, [sel], p)), { icon: <FolderInput size={14} /> })),
  ];
}

export function selectAll(info: DiagramInfo) {
  const m = info.model;
  const app = useApp.getState();
  if (m?.type === "sequence") app.setMulti(m.participants.map((p) => ({ type: "participant", id: p.id })));
  else if (m) app.setMulti(m.entities.map((x) => ({ type: "entity", id: x.id })));
}
