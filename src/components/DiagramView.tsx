import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { commit, commitAndLabel, isEmptyDiagram, paletteTypeFor, START_CHOICES, startDiagram } from "../lib/actions";
import { updateNote } from "../lib/plantuml/notes";
import { ContextMenu, type MenuEntry } from "./ContextMenu";
import { makePlaceSpec } from "./placeInteractions";
import { canCopy, canPaste, copyItems, cutItems, duplicateItems, pasteItems } from "./clipboardActions";
import { buildDiagramMenu } from "./diagramMenu";
import { revealLine } from "../lib/editorBridge";
import { deleteMany } from "../lib/plantuml/batch";
import { addRelation, deployBaseName, directionOf, moveMember, moveMemberTo, setArrowDirection, moveMemberToEntity, renameEntity, updateMember, updateRelation } from "../lib/plantuml/classEdits";
import type { ClassModel, Package } from "../lib/plantuml/classModel";
import { entityPackage, isWithin, moveToPackage, packageAt, renamePackage } from "../lib/plantuml/packageEdits";
import { boxAt, updateBox } from "../lib/plantuml/boxEdits";
import { boxOf, PARTICIPANT_LABELS, type SeqBox } from "../lib/plantuml/sequenceModel";
import type { EditResult, Selection } from "../lib/plantuml/lineEdits";
import { moveMessage, moveParticipant, moveParticipantsTo, moveParticipantTo, renameParticipant, updateFragment, updateMessage } from "../lib/plantuml/sequenceEdits";
import type { SequenceModel } from "../lib/plantuml/sequenceModel";
import { buildHitMap, selectionKey } from "../lib/plantuml/svgMap";
import type { DiagramInfo } from "../lib/useDiagram";
import { selKey, useApp } from "../store";
import { t, useT } from "../lib/i18n";
import { Preview, type CanvasRect, type ConnectSpec, type DragSpec, type Hit, type PreviewCtx } from "./Preview";
import { classHandles } from "./classInteractions";
import { activationAt, messageSlotAt, sequenceConnect, sequenceHandles, sequenceMessageDrag, sequenceMessagesMove, sequenceMessagesPreview } from "./sequenceInteractions";

export { commit };

/** Source line that best represents a selection (for "show in code"). */
export function selectionLine(info: DiagramInfo, sel: Selection | null): number | null {
  if (!sel) return null;
  const m = info.model;
  switch (sel.type) {
    case "entity":
      return m && m.type !== "sequence" ? m.entities.find((e) => e.id === sel.id)?.line ?? null : null;
    case "participant":
      return m?.type === "sequence" ? m.participants.find((p) => p.id === sel.id)?.line ?? null : null;
    default:
      return sel.line;
  }
}

/** Deletes every selected item (falls back to the primary selection). */
/**
 * Arrow keys: participants left/right, messages and members up/down, and the
 * direction of a relation (where its target is placed).
 */
function moveByKey(info: DiagramInfo, sel: Selection, key: string): EditResult | null {
  const m = info.model;
  if (!m) return null;
  const dir = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
  const vertical = key === "ArrowUp" || key === "ArrowDown";
  if (m.type === "sequence") {
    if (sel.type === "participant" && !vertical) {
      const p = m.participants.find((x) => x.id === sel.id);
      return p ? moveParticipant(m, p, dir) : null;
    }
    if (sel.type === "message" && vertical) {
      const msg = m.messages.find((x) => x.line === sel.line);
      return msg ? moveMessage(m, info.lines, msg, dir) : null;
    }
    return null;
  }
  if (sel.type === "member" && vertical) {
    const e = m.entities.find((x) => x.id === sel.id);
    const member = e && [...e.members, ...e.extMembers].find((x) => x.line === sel.line);
    if (!e || !member) return null;
    const r = moveMember(info.lines, e, member, dir);
    const list = e.members.includes(member) ? e.members : e.extMembers;
    const other = list[list.indexOf(member) + dir];
    return r.edits.length && other ? { ...r, select: { type: "member", id: e.id, line: other.line } } : r;
  }
  if (sel.type === "relation") {
    const r = m.relations.find((x) => x.line === sel.line);
    const d = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const)[key as "ArrowUp"];
    return r && d ? updateRelation(r, { arrow: setArrowDirection(r.arrow, d) }) : null;
  }
  return null;
}

export function deleteSelection(info: DiagramInfo, sel: Selection | null): boolean {
  const { multi } = useApp.getState();
  const targets = multi.length > 1 ? multi : sel ? [sel] : [];
  if (!targets.length) return false;
  const result = deleteMany(info.model, targets, info.lines);
  if (!result.edits.length) return false;
  commit(result);
  useApp.getState().select(null);
  return true;
}

interface InlineEdit {
  sel: Selection;
  value: string;
  rect: CanvasRect;
}

function findMember(model: ClassModel, sel: Extract<Selection, { type: "member" }>) {
  const e = model.entities.find((x) => x.id === sel.id);
  const m = e && [...e.members, ...e.extMembers].find((x) => x.line === sel.line);
  return e && m ? { e, m } : null;
}

function inlineValue(info: DiagramInfo, sel: Selection): string | null {
  const m = info.model;
  if (sel.type === "entity" && m && m.type !== "sequence") return m.entities.find((e) => e.id === sel.id)?.display ?? null;
  if (sel.type === "member" && m && m.type !== "sequence") return findMember(m, sel)?.m.text ?? null;
  if (sel.type === "relation" && m && m.type !== "sequence") return m.relations.find((r) => r.line === sel.line)?.label ?? "";
  if (sel.type === "participant" && m?.type === "sequence") return m.participants.find((p) => p.id === sel.id)?.display ?? null;
  if (sel.type === "message" && m?.type === "sequence") return m.messages.find((x) => x.line === sel.line)?.label ?? "";
  if (sel.type === "note") return m?.notes.find((n) => n.line === sel.line)?.text ?? null;
  if (sel.type === "fragment" && m?.type === "sequence") return m.fragments.find((f) => f.line === sel.line)?.label ?? null;
  if (sel.type === "package" && m && m.type !== "sequence") return packageAt(m, sel.line)?.display ?? null;
  if (sel.type === "package" && m?.type === "sequence") return boxAt(m, sel.line)?.title ?? null;
  if (sel.type === "line") return info.lines[sel.line] ?? null;
  return null;
}

function commitInline(info: DiagramInfo, sel: Selection, value: string) {
  const m = info.model;
  if (sel.type === "entity" && m && m.type !== "sequence") {
    const e = m.entities.find((x) => x.id === sel.id);
    if (e) commit(renameEntity(m, info.lines, e, value));
  } else if (sel.type === "member" && m && m.type !== "sequence") {
    const found = findMember(m, sel);
    if (found && value.trim()) commit({ ...updateMember(info.lines, found.e, found.m, value.trim()), select: sel });
  } else if (sel.type === "relation" && m && m.type !== "sequence") {
    const r = m.relations.find((x) => x.line === sel.line);
    if (r) commit(updateRelation(r, { label: value.trim() }));
  } else if (sel.type === "participant" && m?.type === "sequence") {
    const p = m.participants.find((x) => x.id === sel.id);
    if (p) commit(renameParticipant(m, info.lines, p, value));
  } else if (sel.type === "message" && m?.type === "sequence") {
    const msg = m.messages.find((x) => x.line === sel.line);
    if (msg) commit(updateMessage(msg, { label: value.trim() }));
  } else if (sel.type === "fragment" && m?.type === "sequence") {
    const f = m.fragments.find((x) => x.line === sel.line);
    if (f) commit(updateFragment(f, { label: value.trim() }));
  } else if (sel.type === "package" && m?.type === "sequence") {
    const b = boxAt(m, sel.line);
    if (b && value.trim()) commit(updateBox(b, { title: value.trim() }));
  } else if (sel.type === "package" && m && m.type !== "sequence") {
    const p = packageAt(m, sel.line);
    if (p) commit(renamePackage(m, p, value));
  } else if (sel.type === "note") {
    const n = m?.notes.find((x) => x.line === sel.line);
    if (n) commit(updateNote(n, { text: value.trim() || t("src.note") }));
  } else if (sel.type === "line") {
    commit({ edits: [{ kind: "replace", line: sel.line, text: value }], select: sel });
  }
}

const center = (r: CanvasRect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Index among `others` (sorted by position) at which a point lands. */
function slotIndex(positions: number[], value: number): number {
  let i = 0;
  while (i < positions.length && positions[i] < value) i++;
  return i;
}

/** Drag & drop semantics per diagram type (draw.io-like reordering). */
/** The dragged item and everything selected with it (when it is part of a multi-selection). */
function dragGroup(s: Selection): Selection[] {
  const multi = useApp.getState().multi;
  return multi.length > 1 && multi.some((m) => selKey(m) === selKey(s)) ? multi : [s];
}

function makeDragSpec(info: DiagramInfo): DragSpec | null {
  const model = info.model;
  if (!model) return null;
  const ghostText = (s: Selection, el: Element) => {
    const n = dragGroup(s).length;
    return n > 1 ? t("drag.items", { count: n }) : (el.textContent ?? "").trim().slice(0, 40);
  };

  if (model.type === "sequence") {
    const headRect = (ctx: PreviewCtx, id: string) => {
      const rects = ctx.rectsOf(`participant:${id}`);
      return rects.sort((a, b) => a.y - b.y)[0];
    };
    /** Participants that move together with `id` (the multi-selection it is part of). */
    const movingIds = (id: string) => new Set(dragGroup({ type: "participant", id }).filter((x) => x.type === "participant").map((x) => (x as { id: string }).id));
    const participantSlots = (ctx: PreviewCtx, id: string) =>
      model.participants
        .filter((p) => !movingIds(id).has(p.id))
        .map((p) => ({ p, r: headRect(ctx, p.id) }))
        .filter((x): x is { p: (typeof model.participants)[number]; r: CanvasRect } => !!x.r)
        .sort((a, b) => center(a.r).x - center(b.r).x);
    const messageDrag = sequenceMessageDrag(model, info.lines);
    /** Box (group) whose frame contains the point; null = outside every box. */
    const boxUnder = (ctx: PreviewCtx, pt: { x: number; y: number }): SeqBox | null => {
      let best: SeqBox | null = null;
      let bestW = Infinity;
      for (const b of model.boxes) {
        const r = ctx.rectsOf(`package:${b.line}`)[0];
        if (r && pt.x >= r.x && pt.x <= r.x + r.w && r.w < bestW) {
          best = b;
          bestW = r.w;
        }
      }
      return best;
    };

    return {
      // Participants are moved by their head / foot box (the dashed lifeline draws messages).
      canDrag: (s, el) => s.type === "message" || (s.type === "participant" && !!el?.closest("g.participant-head, g.participant-tail")),
      ghostText,
      preview: (s, p, ctx) => {
        if (s.type === "participant") {
          const slots = participantSlots(ctx, s.id);
          const idx = slotIndex(slots.map((x) => center(x.r).x), p.x);
          const left = slots[idx - 1]?.r;
          const right = slots[idx]?.r;
          const x = left && right ? (left.x + left.w + right.x) / 2 : left ? left.x + left.w + 12 : right ? right.x - 12 : p.x;
          const part = model.participants.find((q) => q.id === s.id);
          const target = boxUnder(ctx, p);
          const current = part ? boxOf(model, part) : null;
          const where = target !== current ? (target ? t("drag.intoGroup", { name: target.title || t("src.group") }) : t("drag.outOfGroup")) : "";
          const n = movingIds(s.id).size;
          const label = t("drag.toPosition", { where, n: idx + 1 }) + (n > 1 ? ` (${t("drag.items", { count: n })})` : "");
          return { kind: "line", x1: x, y1: ctx.paper.y + 6, x2: x, y2: ctx.paper.y + ctx.paper.h - 6, label };
        }
        // A provisional arrow between the message's own participants (one per message for a multi-selection).
        if (s.type === "message") {
          const lines = dragGroup(s).filter((x) => x.type === "message").map((x) => (x as { line: number }).line);
          return lines.length > 1 ? sequenceMessagesPreview(model, lines, p, ctx) : messageDrag.preview(s, p, ctx);
        }
        return null;
      },
      drop: (s, p, ctx) => {
        if (s.type === "participant") {
          const part = model.participants.find((x) => x.id === s.id);
          const slots = participantSlots(ctx, s.id);
          const index = slotIndex(slots.map((x) => center(x.r).x), p.x);
          const box = model.boxes.length ? boxUnder(ctx, p) : undefined;
          const ids = movingIds(s.id);
          if (ids.size > 1) commit(moveParticipantsTo(model, model.participants.filter((q) => ids.has(q.id)), index, box));
          else if (part) commit(moveParticipantTo(model, part, index, box));
        } else if (s.type === "message") {
          const lines = dragGroup(s).filter((x) => x.type === "message").map((x) => (x as { line: number }).line);
          if (lines.length > 1) {
            const r = sequenceMessagesMove(model, info.lines, lines, p, ctx);
            if (r?.edits.length) {
              commit(r);
              useApp.getState().setMulti(r.selectAll);
            }
          } else messageDrag.drop(s, p, ctx);
        }
      },
    };
  }

  // Class / object diagrams: members can be reordered or moved to another class.
  const targetEntity = (ctx: PreviewCtx) => {
    const u = ctx.under?.sel;
    if (!u) return null;
    const id = u.type === "entity" || u.type === "member" ? u.id : null;
    return id ? model.entities.find((e) => e.id === id) ?? null : null;
  };
  const memberSlots = (ctx: PreviewCtx, entityId: string, excludeLine: number) => {
    const e = model.entities.find((x) => x.id === entityId);
    if (!e) return [];
    return e.members
      .filter((m) => m.line !== excludeLine)
      .map((m) => ({ m, r: ctx.rectsOf(`member:${m.line}`)[0] }))
      .filter((x): x is { m: (typeof e.members)[number]; r: CanvasRect } => !!x.r);
  };

  // Classes and packages can be dropped into a package (or out of all of them).
  const packageUnder = (ctx: PreviewCtx, pt: { x: number; y: number }, exclude?: Package): Package | null => {
    let best: Package | null = null;
    let bestArea = Infinity;
    for (const pkg of model.packages) {
      if (exclude && isWithin(pkg, exclude)) continue;
      const r = ctx.rectsOf(`package:${pkg.line}`)[0];
      if (!r || pt.x < r.x || pt.x > r.x + r.w || pt.y < r.y || pt.y > r.y + r.h) continue;
      if (r.w * r.h < bestArea) {
        best = pkg;
        bestArea = r.w * r.h;
      }
    }
    return best;
  };
  /** Where the dragged elements / packages (with the rest of the selection) would go. */
  const packageDrop = (s: Selection, pt: { x: number; y: number }, ctx: PreviewCtx) => {
    const group = dragGroup(s).filter((x) => x.type === "entity" || x.type === "package");
    const items = group.length ? group : [s];
    const parentOf = (x: Selection) => {
      const pkg = x.type === "package" ? packageAt(model, x.line) : undefined;
      const e = x.type === "entity" ? model.entities.find((y) => y.id === x.id) : undefined;
      return pkg ? packageAt(model, pkg.parent ?? -1) ?? null : e ? entityPackage(model, e) : undefined;
    };
    const dragged = s.type === "package" ? packageAt(model, s.line) : undefined;
    if (parentOf(s) === undefined) return null;
    const target = packageUnder(ctx, pt, dragged);
    // A package can not go into itself (or anything inside it).
    if (target && items.some((x) => x.type === "package" && isWithin(target, packageAt(model, x.line)!))) return null;
    return items.every((x) => parentOf(x) === target) ? null : { target, items };
  };

  return {
    canDrag: (s) => s.type === "member" || s.type === "entity" || s.type === "package",
    ghostText,
    preview: (s, p, ctx) => {
      if (s.type === "entity" || s.type === "package") {
        const drop = packageDrop(s, p, ctx);
        if (!drop) return null;
        const r = drop.target ? ctx.rectsOf(`package:${drop.target.line}`)[0] : ctx.paper;
        const where = drop.target ? t("drag.moveInto", { name: drop.target.display }) : t("drag.outOfPackage");
        return { kind: "box", ...r, label: drop.items.length > 1 ? `${where} (${t("drag.items", { count: drop.items.length })})` : where };
      }
      if (s.type !== "member") return null;
      const target = targetEntity(ctx);
      if (!target) return null;
      const entityRect = ctx.rectsOf(`entity:${target.id}`)[0];
      if (!entityRect) return null;
      const slots = memberSlots(ctx, target.id, s.line);
      if (!slots.length) return { kind: "box", ...entityRect, label: target.id === s.id ? undefined : t("drag.moveTo", { name: target.display }) };
      const idx = slotIndex(slots.map((x) => center(x.r).y), p.y);
      const above = slots[idx - 1]?.r;
      const below = slots[idx]?.r;
      const y = above && below ? (above.y + above.h + below.y) / 2 : above ? above.y + above.h + 1 : below!.y - 1;
      return {
        kind: "line",
        x1: entityRect.x + 4,
        y1: y,
        x2: entityRect.x + entityRect.w - 4,
        y2: y,
        label: target.id === s.id ? undefined : t("drag.moveTo", { name: target.display }),
      };
    },
    drop: (s, p, ctx) => {
      if (s.type === "entity" || s.type === "package") {
        const drop = packageDrop(s, p, ctx);
        if (drop) {
          commit(moveToPackage(model, info.lines, drop.items, drop.target));
          const entities = drop.items.filter((x) => x.type === "entity");
          if (drop.items.length > 1 && entities.length) useApp.getState().setMulti(entities);
        }
        return;
      }
      if (s.type !== "member") return;
      const from = model.entities.find((e) => e.id === s.id);
      const member = from && [...from.members, ...from.extMembers].find((m) => m.line === s.line);
      const target = targetEntity(ctx);
      if (!from || !member || !target) return;
      const slots = memberSlots(ctx, target.id, s.line);
      const idx = slotIndex(slots.map((x) => center(x.r).y), p.y);
      if (target.id === from.id) commit(moveMemberTo(info.lines, from, member, idx));
      else commit(moveMemberToEntity(model, from, member, target, idx));
    },
  };
}

export function DiagramView({ info }: { info: DiagramInfo }) {
  const t = useT();
  const mode = useApp((s) => s.mode);
  const svg = useApp((s) => s.render.svg);
  const lineOffset = useApp((s) => s.render.lineOffset);
  const engineError = useApp((s) => s.render.engineError);
  const multi = useApp((s) => s.multi);
  const selection = useApp((s) => s.selection);
  const select = useApp((s) => s.select);
  const toggleSelect = useApp((s) => s.toggleSelect);
  const setMulti = useApp((s) => s.setMulti);
  const tool = useApp((s) => s.tool);
  const setTool = useApp((s) => s.setTool);
  const [inline, setInline] = useState<InlineEdit | null>(null);
  const [menu, setMenu] = useState<null | { x: number; y: number; entries: MenuEntry[] }>(null);
  const paletteChoice = useApp((s) => s.paletteType);
  const empty = isEmptyDiagram(info);

  const visual = mode === "visual";
  const interactive = visual || mode === "split";

  const { model, block, lines } = info;
  const buildMap = useCallback(
    (el: SVGSVGElement) => buildHitMap(el, model, { block, lineOffset, lines }),
    [model, block, lineOffset, lines],
  );

  const onHit = useCallback(
    (hit: Hit | null, opts: { additive: boolean }) => {
      setInline(null);
      if (hit && opts.additive && visual) {
        // Ctrl+click on a member adds its class rather than the single member line.
        toggleSelect(hit.sel.type === "member" ? { type: "entity", id: hit.sel.id } : hit.sel);
        return;
      }
      select(hit?.sel ?? null);
      if (hit && mode === "split") {
        const line = selectionLine(info, hit.sel);
        if (line !== null) revealLine(line, false);
      }
    },
    [select, toggleSelect, mode, info, visual],
  );

  const onMarquee = useCallback(
    (sels: Selection[], additive: boolean) => {
      if (!additive) return setMulti(sels);
      const cur = useApp.getState().multi;
      const keys = new Set(cur.map(selKey));
      setMulti([...cur, ...sels.filter((s) => !keys.has(selKey(s)))]);
    },
    [setMulti],
  );

  const openInline = useCallback(
    (sel: Selection, el: Element, canvas: HTMLElement) => {
      const value = inlineValue(info, sel);
      if (value === null) return;
      const label = el.tagName.toLowerCase() === "text" ? el : el.querySelector("text") ?? (el.nextElementSibling?.tagName.toLowerCase() === "text" ? el.nextElementSibling : null);
      const r = (sel.type === "package" ? label ?? el : el).getBoundingClientRect();
      const c = canvas.getBoundingClientRect();
      setInline({ sel, value, rect: { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height } });
    },
    [info],
  );

  const onDoubleHit = useCallback(
    (hit: Hit, canvas: HTMLElement) => {
      if (!visual) return;
      select(hit.sel);
      openInline(hit.sel, hit.el, canvas);
    },
    [visual, select, openInline],
  );

  const connect = useMemo((): ConnectSpec | null => {
    if (!visual || tool.kind === "select") return null;
    if (tool.kind === "relation" && model && model.type !== "sequence") {
      const cm = model as ClassModel;
      const entityOf = (s: Selection | null) => (s && (s.type === "entity" || s.type === "member") ? s.id : null);
      return {
        accepts: (s: Selection) => entityOf(s) !== null,
        onConnect: (a, b, start, end) => {
          const from = entityOf(a);
          const to = entityOf(b);
          // Drawn to the right: the target is placed to the right, and so on.
          if (from && to) commitAndLabel(addRelation(cm, from, to, tool.relation, directionOf(end.x - start.x, end.y - start.y)));
          // One drawing, then back to selecting (unless the tool was locked with a double-click).
          if (!tool.sticky) setTool({ kind: "select" });
        },
      };
    }
    // Sequence: the message is inserted at the height where it was drawn.
    if (tool.kind === "message" && model?.type === "sequence") {
      const spec = sequenceConnect(model as SequenceModel, info.lines, tool.arrow);
      return {
        ...spec,
        onConnect: (...args) => {
          spec.onConnect(...args);
          if (!tool.sticky) setTool({ kind: "select" });
        },
      };
    }
    return null;
  }, [visual, tool, model, info.lines, setTool]);
  const connectSeed = useMemo((): Selection | null => (tool.kind === "relation" && tool.from ? { type: "entity", id: tool.from } : null), [tool]);

  const drag = useMemo(() => (visual && tool.kind === "select" ? makeDragSpec(info) : null), [visual, tool, info]);
  const handles = useMemo(() => {
    if (!visual || tool.kind !== "select" || !model) return null;
    return model.type === "sequence" ? sequenceHandles(model as SequenceModel, info.lines) : classHandles(model as ClassModel);
  }, [visual, tool, model, info.lines]);
  const place = useMemo(() => (visual ? makePlaceSpec(info, paletteTypeFor(info, paletteChoice)) : null), [visual, info, paletteChoice]);
  // Double-click on empty space: a new element right there (a participant at that position in sequences).
  const onDoubleEmpty = useCallback(
    (p: { x: number; y: number }, ctx: PreviewCtx) => {
      if (!place || !model || tool.kind !== "select") return;
      if (model.type === "sequence") place.drop({ kind: "participant", participant: "participant", label: PARTICIPANT_LABELS.participant }, p, ctx);
      else if (model.type === "deployment") place.drop({ kind: "entity", keyword: "rectangle", base: deployBaseName("rectangle"), label: "" }, p, ctx);
      else if (model.type === "object") place.drop({ kind: "entity", keyword: "object", base: "obj", label: "" }, p, ctx);
      else place.drop({ kind: "entity", keyword: "class", base: "Class", label: "" }, p, ctx);
    },
    [place, model, tool],
  );
  const handleOwnerTypes: Selection["type"][] = ["message", "relation", "entity", "member", "participant"];

  // Keyboard shortcuts for the visual editor.
  const infoRef = useRef(info);
  infoRef.current = info;
  useEffect(() => {
    if (!visual) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, .cm-editor, .modal")) return;
      const cur = infoRef.current;
      const sel = useApp.getState().selection;
      if ((e.key === "Delete" || e.key === "Backspace") && sel) {
        e.preventDefault();
        deleteSelection(cur, sel);
      } else if (e.key === "Escape") {
        if (useApp.getState().tool.kind !== "select") setTool({ kind: "select" });
        else select(null);
        setInline(null);
      } else if (e.key === "F2" && sel) {
        e.preventDefault();
        const el = document.querySelector(".preview-paper .tr-selected");
        const canvas = document.querySelector(".preview-canvas") as HTMLElement | null;
        if (el && canvas) openInline(sel, el, canvas);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        const m = cur.model;
        if (m?.type === "sequence") setMulti(m.participants.map((p) => ({ type: "participant", id: p.id })));
        else if (m) setMulti(m.entities.map((x) => ({ type: "entity", id: x.id })));
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && ["c", "x", "v", "d"].includes(e.key.toLowerCase())) {
        const k = e.key.toLowerCase();
        if (k === "v") {
          if (!canPaste(cur)) return;
          e.preventDefault();
          pasteItems(cur);
        } else {
          if (!canCopy(cur)) return;
          e.preventDefault();
          if (k === "c") copyItems(cur);
          else if (k === "x") cutItems(cur);
          else duplicateItems(cur);
        }
      } else if (e.key.startsWith("Arrow") && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && sel) {
        // Only when it moves something: otherwise the keys keep scrolling the diagram.
        const r = moveByKey(cur, sel, e.key);
        if (r) {
          e.preventDefault();
          if (r.edits.length) commit(r);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visual, setTool, select, setMulti, openInline]);

  useEffect(() => setInline(null), [mode]);

  // A line was just drawn: once it is on the diagram (rendered and selected), edit its label.
  const pendingLabel = useApp((s) => s.pendingLabel);
  useEffect(() => {
    if (!pendingLabel) return;
    if (!visual) return useApp.getState().setPendingLabel(null);
    let tries = 0;
    const timer = setInterval(() => {
      const app = useApp.getState();
      const el = document.querySelector(".preview-paper .tr-selected");
      const canvas = document.querySelector(".preview-canvas") as HTMLElement | null;
      const ready = !app.render.pending && app.selection && selKey(app.selection) === selKey(pendingLabel) && inlineValue(info, pendingLabel) !== null;
      if (ready && el && canvas) {
        clearInterval(timer);
        app.setPendingLabel(null);
        openInline(pendingLabel, el, canvas);
      } else if (++tries > 40) {
        clearInterval(timer);
        app.setPendingLabel(null);
      }
    }, 50);
    return () => clearInterval(timer);
  }, [pendingLabel, visual, info, openInline]);

  /** Opens the inline editor on whatever element is drawn for `sel`. */
  const renameSel = useCallback(
    (sel: Selection) => {
      select(sel);
      setTimeout(() => {
        const key = selectionKey(sel);
        const el = document.querySelector(".preview-paper .tr-selected");
        const canvas = document.querySelector(".preview-canvas") as HTMLElement | null;
        if (el && canvas && key) openInline(sel, el, canvas);
      }, 30);
    },
    [select, openInline],
  );

  const onContext = useCallback(
    (hit: Hit | null, x: number, y: number, ctx: PreviewCtx, point: { x: number; y: number }) => {
      if (!visual) return;
      setInline(null);
      const cur = useApp.getState().multi;
      if (hit && !cur.some((m) => selKey(m) === selKey(hit.sel))) select(hit.sel);
      if (!hit && cur.length) select(null);
      const noteSlot = info.model?.type === "sequence" ? messageSlotAt(info.model, ctx, point.y) : undefined;
      // Right-click on a lifeline / bar (not the head or foot box): where a bar could start or end.
      const activation =
        info.model?.type === "sequence" && hit?.sel.type === "participant" && !hit.el.closest("g.participant-head, g.participant-tail")
          ? activationAt(info.model, info.lines, ctx, hit.sel.id, point.y)
          : undefined;
      const entries = buildDiagramMenu(info, paletteTypeFor(info, paletteChoice), hit?.sel ?? null, { rename: renameSel, noteSlot, activation });
      setMenu({ x, y, entries });
    },
    [visual, info, paletteChoice, select, renameSel],
  );

  const overlay = inline ? (
    <InlineEditor
      key={selectionKey(inline.sel)}
      edit={inline}
      onDone={(value) => {
        if (value !== null && value !== inline.value) commitInline(info, inline.sel, value);
        setInline(null);
      }}
    />
  ) : null;

  let hint: string | null = null;
  if (visual && connect && tool.kind !== "select") {
    hint =
      tool.kind === "relation" && tool.from
        ? t("hint.relationTo")
        : t("hint.compose", { what: t(tool.kind === "relation" ? "hint.relation" : "hint.message"), how: t(tool.sticky ? "hint.sticky" : "hint.once") });
  }

  return (
    <div className="diagram-view">
      {hint && <div className="tool-hint">{hint}</div>}
      {engineError && (
        <div className="engine-error">
          <strong>{t("engine.errorTitle")}</strong>
          <span>{engineError}</span>
        </div>
      )}
      <Preview
        svg={empty ? "" : svg}
        buildMap={interactive ? buildMap : undefined}
        selectedKeys={multi.map(selKey)}
        interactive={interactive}
        marquee={visual && tool.kind === "select"}
        onHit={onHit}
        onMarquee={onMarquee}
        onDoubleHit={onDoubleHit}
        onDoubleEmpty={onDoubleEmpty}
        connect={connect}
        connectSeed={connectSeed}
        drag={drag}
        place={place}
        handles={handles}
        handleFallback={selection && handleOwnerTypes.includes(selection.type) && multi.length <= 1 ? selection : null}
        bandHitTypes={model?.type === "sequence" ? ["message", "participant"] : model ? ["package"] : undefined}
        overlay={overlay}
        onContext={onContext}
        emptyMessage={engineError || empty ? null : <span>{t("status.rendering")}</span>}
      />
      {empty && !engineError && mode !== "code" && <StartScreen info={info} />}
      {menu && <ContextMenu x={menu.x} y={menu.y} entries={menu.entries} onClose={() => setMenu(null)} />}
    </div>
  );
}

function InlineEditor({ edit, onDone }: { edit: InlineEdit; onDone: (v: string | null) => void }) {
  const [value, setValue] = useState(edit.value);
  const done = useRef(false);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  // Pressing anywhere else (e.g. grabbing a handle) confirms and closes the editor, so it never covers the diagram.
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.(".inline-editor")) finish(valueRef.current);
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const multiline = edit.sel.type === "note";
  const width = Math.max(multiline ? 220 : 160, edit.rect.w + 24);
  const common = {
    className: `inline-editor ${multiline ? "multiline" : ""}`,
    autoFocus: true,
    value,
    spellCheck: false,
    onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => e.target.select(),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(e.target.value),
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onBlur: () => finish(value),
    onKeyDown: (e: React.KeyboardEvent) => {
      e.stopPropagation();
      // Notes: Enter confirms, Shift+Enter adds a line.
      if (e.key === "Enter" && !(multiline && e.shiftKey)) {
        e.preventDefault();
        finish(value);
      }
      if (e.key === "Escape") finish(null);
    },
  };
  if (multiline) {
    const rows = Math.min(8, Math.max(2, value.split("\n").length));
    return <textarea {...common} rows={rows} style={{ left: edit.rect.x + edit.rect.w / 2 - width / 2, top: edit.rect.y, width }} />;
  }
  return <input {...common} style={{ left: edit.rect.x + edit.rect.w / 2 - width / 2, top: edit.rect.y + edit.rect.h / 2 - 16, width }} />;
}

/** Start screen for an empty diagram: pick what to draw. */
function StartScreen({ info }: { info: DiagramInfo }) {
  const t = useT();
  const [beforeCode, rest = ""] = t("start.foot").split("{code}");
  const [between, afterSample = ""] = rest.split("{sample}");
  return (
    <div className="start-screen">
      <div className="start-card">
        <h2>{t("start.title")}</h2>
        <p>{t("start.lead")}</p>
        <div className="start-grid">
          {START_CHOICES.map((c) => (
            <button key={c.type} className="start-choice" onClick={() => startDiagram(info, c.type)}>
              <b>{t(c.label)}</b>
              <span>{t(c.hint)}</span>
            </button>
          ))}
        </div>
        <p className="start-foot">
          {beforeCode}
          <kbd className="kbd">Ctrl+3</kbd>
          {between}
          <kbd className="kbd">Ctrl+N</kbd>
          {afterSample}
        </p>
      </div>
    </div>
  );
}
