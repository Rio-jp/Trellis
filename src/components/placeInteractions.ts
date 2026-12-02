/**
 * Dragging a part from the palette onto the diagram (draw.io-like): it is added
 * where it is dropped.
 *  - sequence: a participant goes in at that horizontal position (and into the
 *    group it is dropped in); a fragment wraps the message it is dropped on or is
 *    inserted at that height; a note attaches to the participant / message under it,
 *  - class / object / deployment: an element or frame goes into the package / frame
 *    it is dropped in; a note attaches to the element under it.
 */
import { addNoteFor, commit, commitAndFocus } from "../lib/actions";
import { t } from "../lib/i18n";
import { addEntity } from "../lib/plantuml/classEdits";
import type { ClassModel, Package } from "../lib/plantuml/classModel";
import type { DiagramType } from "../lib/plantuml/detect";
import { addEntityToPackage, addPackage } from "../lib/plantuml/packageEdits";
import { addParticipantAt, fragmentSkeleton, FRAGMENT_DEFAULT_LABEL, slotInsertLine, wrapMessages } from "../lib/plantuml/sequenceEdits";
import type { SeqBox, SequenceModel } from "../lib/plantuml/sequenceModel";
import type { DiagramInfo } from "../lib/useDiagram";
import type { CanvasRect, DropIndicator, PlaceSpec, PreviewCtx } from "./Preview";
import { messageSlotAt } from "./sequenceInteractions";

type Point = { x: number; y: number };

const inside = (p: Point, r: CanvasRect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const cx = (r: CanvasRect) => r.x + r.w / 2;

/** Smallest package / frame containing the point. */
function packageUnder(model: ClassModel, ctx: PreviewCtx, p: Point): Package | null {
  let best: Package | null = null;
  let bestArea = Infinity;
  for (const pkg of model.packages) {
    const r = ctx.rectsOf(`package:${pkg.line}`)[0];
    if (r && inside(p, r) && r.w * r.h < bestArea) {
      best = pkg;
      bestArea = r.w * r.h;
    }
  }
  return best;
}

function classPlace(info: DiagramInfo, type: DiagramType, model: ClassModel): PlaceSpec {
  const entityUnder = (ctx: PreviewCtx) => {
    const u = ctx.under?.sel;
    return u && (u.type === "entity" || u.type === "member") ? model.entities.find((e) => e.id === u.id) ?? null : null;
  };
  return {
    preview: (item, p, ctx): DropIndicator | null => {
      if (item.kind === "note") {
        const e = entityUnder(ctx);
        const r = e ? ctx.rectsOf(`entity:${e.id}`)[0] : null;
        return r ? { kind: "box", ...r, label: t("place.noteOn", { name: e!.display }) } : { kind: "box", ...ctx.paper, label: t("place.here") };
      }
      if (item.kind !== "entity" && item.kind !== "package") return null;
      const pkg = item.kind === "entity" ? packageUnder(model, ctx, p) : null;
      const r = pkg ? ctx.rectsOf(`package:${pkg.line}`)[0] : ctx.paper;
      return { kind: "box", ...r, label: pkg ? t("place.into", { name: pkg.display }) : t("place.here") };
    },
    drop: (item, p, ctx) => {
      if (item.kind === "note") {
        const e = entityUnder(ctx);
        addNoteFor(info, type, e ? { type: "entity", id: e.id } : null);
      } else if (item.kind === "entity") {
        const pkg = packageUnder(model, ctx, p);
        commitAndFocus(pkg ? addEntityToPackage(model, pkg, item.keyword, item.base) : addEntity(model, item.keyword, item.base));
      } else if (item.kind === "package") {
        commitAndFocus(addPackage(model));
      }
    },
  };
}

function sequencePlace(info: DiagramInfo, model: SequenceModel): PlaceSpec {
  const heads = (ctx: PreviewCtx) =>
    model.participants
      .map((p) => ({ p, r: [...ctx.rectsOf(`participant:${p.id}`)].sort((a, b) => a.y - b.y)[0] }))
      .filter((x): x is { p: (typeof model.participants)[number]; r: CanvasRect } => !!x.r)
      .sort((a, b) => cx(a.r) - cx(b.r));
  const indexAt = (ctx: PreviewCtx, x: number) => heads(ctx).filter((h) => cx(h.r) < x).length;
  const boxUnder = (ctx: PreviewCtx, p: Point): SeqBox | null => {
    let best: SeqBox | null = null;
    let bestW = Infinity;
    for (const b of model.boxes) {
      const r = ctx.rectsOf(`package:${b.line}`)[0];
      if (r && p.x >= r.x && p.x <= r.x + r.w && r.w < bestW) {
        best = b;
        bestW = r.w;
      }
    }
    return best;
  };
  const messageUnder = (ctx: PreviewCtx) => {
    const u = ctx.under?.sel;
    return u?.type === "message" ? model.messages.find((m) => m.line === u.line) ?? null : null;
  };
  const across = (ctx: PreviewCtx, y: number, label: string): DropIndicator => ({ kind: "line", x1: ctx.paper.x + 8, y1: y, x2: ctx.paper.x + ctx.paper.w - 8, y2: y, label });

  return {
    preview: (item, p, ctx): DropIndicator | null => {
      if (item.kind === "participant") {
        const hs = heads(ctx);
        const idx = indexAt(ctx, p.x);
        const left = hs[idx - 1]?.r;
        const right = hs[idx]?.r;
        const x = left && right ? (left.x + left.w + right.x) / 2 : left ? left.x + left.w + 12 : right ? right.x - 12 : p.x;
        const box = model.boxes.length ? boxUnder(ctx, p) : null;
        const label = box ? t("place.intoGroup", { name: box.title || t("src.group"), n: idx + 1 }) : t("place.position", { n: idx + 1 });
        return { kind: "line", x1: x, y1: ctx.paper.y + 6, x2: x, y2: ctx.paper.y + ctx.paper.h - 6, label };
      }
      const m = messageUnder(ctx);
      if (item.kind === "fragment" && m) {
        const r = ctx.rectsOf(`message:${m.line}`)[0];
        if (r) return { kind: "box", x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12, label: t("place.wrap", { kind: item.fragment }) };
      }
      if (item.kind === "note") {
        const u = ctx.under?.sel;
        if (m) return across(ctx, p.y, t("place.noteOnMessage"));
        if (u?.type === "participant") return across(ctx, p.y, t("place.noteOn", { name: model.participants.find((x) => x.id === u.id)?.display ?? u.id }));
        return across(ctx, p.y, t("place.here"));
      }
      if (item.kind === "fragment") return across(ctx, p.y, t("place.here"));
      return null;
    },
    drop: (item, p, ctx) => {
      if (item.kind === "participant") {
        const box = model.boxes.length ? boxUnder(ctx, p) : undefined;
        commitAndFocus(addParticipantAt(model, item.participant, item.label, indexAt(ctx, p.x), box));
        return;
      }
      const m = messageUnder(ctx);
      const slot = messageSlotAt(model, ctx, p.y);
      if (item.kind === "fragment") {
        if (m) return commit(wrapMessages(model, info.lines, [m.line], item.fragment, FRAGMENT_DEFAULT_LABEL[item.fragment]));
        const [a, b] = [model.participants[0]?.id ?? "A", model.participants[1]?.id ?? model.participants[0]?.id ?? "B"];
        const before = slotInsertLine(model, model.messages, slot, info.lines);
        commit({ edits: [{ kind: "insert", before, lines: fragmentSkeleton(item.fragment, a, b) }], select: { type: "fragment", line: before } });
        return;
      }
      if (item.kind === "note") {
        const u = ctx.under?.sel;
        const sel = m ? { type: "message" as const, line: m.line } : u?.type === "participant" ? u : null;
        addNoteFor(info, "sequence", sel, { slot });
      }
    },
  };
}

/** How palette parts are placed on this diagram (null: no placing, e.g. diagrams without direct editing). */
export function makePlaceSpec(info: DiagramInfo, type: DiagramType): PlaceSpec | null {
  const model = info.model;
  if (!model) return null;
  if (model.type === "sequence") return sequencePlace(info, model);
  return classPlace(info, type, model);
}
