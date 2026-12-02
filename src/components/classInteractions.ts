/**
 * Class/object-diagram canvas interactions (draw.io-like):
 *  - a class shows connection points on its border: drag one onto another class to draw a relation,
 *  - the ends of a relation carry ● handles: drag one onto another class to re-attach it.
 */
import { commit, commitAndLabel } from "../lib/actions";
import { t } from "../lib/i18n";
import { addRelation, defaultRelation, DIRECTION_LABELS, updateRelation, type Direction } from "../lib/plantuml/classEdits";

/** A connection point's side is where the target goes (`new:right` → `-right->`). */
const SIDE: Record<string, Direction> = { "new:top": "up", "new:right": "right", "new:bottom": "down", "new:left": "left" };
import type { ClassModel, Relation } from "../lib/plantuml/classModel";
import type { Selection } from "../lib/plantuml/lineEdits";
import type { CanvasRect, DropIndicator, Handle, HandleSpec, PreviewCtx } from "./Preview";

type Point = { x: number; y: number };

const centerOf = (r: CanvasRect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Distance from a point to a rectangle (0 inside). */
function distToRect(p: Point, r: CanvasRect): number {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

function entityRect(ctx: PreviewCtx, id: string): CanvasRect | null {
  return ctx.rectsOf(`entity:${id}`)[0] ?? null;
}

/** Class (entity) under the pointer, members count as their class. */
function entityUnder(ctx: PreviewCtx): string | null {
  const u = ctx.under?.sel;
  return u && (u.type === "entity" || u.type === "member") ? u.id : null;
}

/** Both end points of a drawn relation, matched to its `from` / `to` classes. */
function relationEnds(ctx: PreviewCtx, rel: Relation): { from: Point; to: Point } | null {
  const g = ctx.elsOf(`relation:${rel.line}`)[0];
  if (!g) return null;
  const paths = Array.from(g.querySelectorAll("path")).filter((p) => p.getAttribute("fill") === "none" || !p.getAttribute("fill"));
  let best: SVGPathElement | null = null;
  let bestLen = -1;
  for (const p of paths) {
    const len = typeof p.getTotalLength === "function" ? p.getTotalLength() : 0;
    if (len > bestLen) {
      best = p;
      bestLen = len;
    }
  }
  const m = best?.getScreenCTM();
  if (!best || !m || bestLen <= 0) return null;
  const toCanvas = (q: DOMPoint) => ctx.toCanvas(q.x * m.a + q.y * m.c + m.e, q.x * m.b + q.y * m.d + m.f);
  // The line stops at the base of an arrowhead / diamond: move the end to its tip.
  const heads = Array.from(g.querySelectorAll("polygon")).map((poly) =>
    (poly.getAttribute("points") ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .reduce<Point[]>((acc, v, i, arr) => (i % 2 === 0 && i + 1 < arr.length ? [...acc, { x: v, y: arr[i + 1] }] : acc), []),
  );
  const tip = (end: DOMPoint, other: DOMPoint): Point => {
    const head = heads.find((pts) => pts.some((q) => Math.hypot(q.x - end.x, q.y - end.y) < 2));
    if (!head) return end;
    return head.reduce((far, q) => (Math.hypot(q.x - other.x, q.y - other.y) > Math.hypot(far.x - other.x, far.y - other.y) ? q : far), head[0]);
  };
  const p0 = best.getPointAtLength(0);
  const p1 = best.getPointAtLength(bestLen);
  const ta = tip(p0, p1);
  const tb = tip(p1, p0);
  const a = toCanvas(new DOMPoint(ta.x, ta.y));
  const b = toCanvas(new DOMPoint(tb.x, tb.y));
  const fr = entityRect(ctx, rel.from);
  const tr = entityRect(ctx, rel.to);
  if (!fr || !tr || rel.from === rel.to) return { from: a, to: b };
  const straight = distToRect(a, fr) + distToRect(b, tr);
  const swapped = distToRect(b, fr) + distToRect(a, tr);
  return straight <= swapped ? { from: a, to: b } : { from: b, to: a };
}

const isDashed = (arrow: string) => /\.\./.test(arrow);

export function classHandles(model: ClassModel): HandleSpec {
  const display = (id: string) => model.entities.find((e) => e.id === id)?.display ?? id;
  const relationOf = (s: Selection) => (s.type === "relation" ? model.relations.find((r) => r.line === s.line) : undefined);
  const entityOf = (s: Selection) => (s.type === "entity" || s.type === "member" ? model.entities.find((e) => e.id === s.id) : undefined);

  const handlesFor = (s: Selection, ctx: PreviewCtx): Handle[] => {
    const rel = relationOf(s);
    if (rel) {
      const ends = relationEnds(ctx, rel);
      if (!ends) return [];
      return [
        { id: "from", ...ends.from, title: t("handle.relationFrom"), variant: "end" },
        { id: "to", ...ends.to, title: t("handle.relationTo"), variant: "end" },
      ];
    }
    const e = entityOf(s);
    const r = e && entityRect(ctx, e.id);
    if (!r) return [];
    const title = t("handle.newRelation");
    return [
      { id: "new:top", x: r.x + r.w / 2, y: r.y, title, variant: "connect" },
      { id: "new:right", x: r.x + r.w, y: r.y + r.h / 2, title, variant: "connect" },
      { id: "new:bottom", x: r.x + r.w / 2, y: r.y + r.h, title, variant: "connect" },
      { id: "new:left", x: r.x, y: r.y + r.h / 2, title, variant: "connect" },
    ];
  };

  /** Where a dragged end lands: the center of the class under the pointer, or the pointer itself. */
  const landing = (p: Point, ctx: PreviewCtx) => {
    const id = entityUnder(ctx);
    const r = id ? entityRect(ctx, id) : null;
    return { id, point: r ? centerOf(r) : p };
  };

  return {
    handlesFor,
    preview: (s, handle, p, ctx): DropIndicator | null => {
      const rel = relationOf(s);
      if (rel) {
        const ends = relationEnds(ctx, rel);
        if (!ends) return null;
        const { id, point } = landing(p, ctx);
        const from = handle === "from" ? id ?? "" : rel.from;
        const to = handle === "to" ? id ?? "" : rel.to;
        const a = handle === "from" ? point : ends.from;
        const b = handle === "to" ? point : ends.to;
        const label = from && to ? `${display(from)} — ${display(to)}` : undefined;
        return { kind: "arrow", x1: a.x, y1: a.y, x2: b.x, y2: b.y, dashed: isDashed(rel.arrow), label };
      }
      const e = entityOf(s);
      const start = e && handlesFor(s, ctx).find((h) => h.id === handle);
      if (!e || !start) return null;
      const { id, point } = landing(p, ctx);
      const target = id && id !== e.id ? id : null;
      const end = target ? point : p;
      const dir = SIDE[handle] ?? "";
      return {
        kind: "arrow",
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y,
        label: target ? t("handle.placeAt", { name: `${display(e.id)} → ${display(target)}`, dir: DIRECTION_LABELS[dir] }) : undefined,
      };
    },
    drop: (s, handle, _p, ctx) => {
      const target = entityUnder(ctx);
      if (!target) return;
      const rel = relationOf(s);
      if (rel) {
        if (handle === "from" && rel.from !== target) commit(updateRelation(rel, { from: target }));
        if (handle === "to" && rel.to !== target) commit(updateRelation(rel, { to: target }));
        return;
      }
      const e = entityOf(s);
      if (e && target !== e.id) commitAndLabel(addRelation(model, e.id, target, defaultRelation(model.type), SIDE[handle] ?? ""));
    },
  };
}
