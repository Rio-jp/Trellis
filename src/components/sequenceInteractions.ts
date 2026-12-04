/**
 * Sequence-diagram canvas interactions:
 *  - drawing a message inserts it at the height where it was drawn,
 *  - moving a message previews it as a provisional arrow between its participants,
 *  - the ends of a message carry ● handles that re-attach it to another participant,
 *  - hovering a lifeline shows a connection point at the pointer's height: drag it to
 *    another lifeline to add a message at that height (no palette tool needed),
 *  - the top and bottom of an activation bar carry grips: drag them up or down to make
 *    the bar start / end at another message.
 */
import { t } from "../lib/i18n";
import { commit, commitAndLabel } from "../lib/actions";
import type { Selection } from "../lib/plantuml/lineEdits";
import { activationSpans, canMoveEdge, edgeRange, moveActivationEdge, type ActivationSpan } from "../lib/plantuml/activations";
import { addMessageAt, moveMessagesToSlot, moveMessageToSlot, slotFromY, updateMessage, type MessageSlot } from "../lib/plantuml/sequenceEdits";
import type { Message, SequenceModel } from "../lib/plantuml/sequenceModel";
import type { CanvasRect, ConnectSpec, DragSpec, DropIndicator, Handle, HandleSpec, PreviewCtx } from "./Preview";

interface ArrowGeom {
  fromX: number;
  toX: number;
  y1: number;
  y2: number;
  self: boolean;
}

/** Horizontal center of a participant's lifeline (its header box). */
function lifelineX(ctx: PreviewCtx, id: string): number | null {
  const rects = ctx.rectsOf(`participant:${id}`);
  if (!rects.length) return null;
  const head = [...rects].sort((a, b) => a.y - b.y)[0];
  return head.x + head.w / 2;
}

function lifelines(ctx: PreviewCtx, model: SequenceModel): Array<{ id: string; x: number }> {
  return model.participants.map((p) => ({ id: p.id, x: lifelineX(ctx, p.id) })).filter((l): l is { id: string; x: number } => l.x !== null);
}

/** Participant whose lifeline is closest to x. */
function nearestParticipant(ctx: PreviewCtx, model: SequenceModel, x: number): { id: string; x: number } | null {
  let best: { id: string; x: number } | null = null;
  for (const l of lifelines(ctx, model)) if (!best || Math.abs(l.x - x) < Math.abs(best.x - x)) best = l;
  return best;
}

/** Geometry of a drawn message arrow (canvas coordinates). */
function arrowGeom(ctx: PreviewCtx, m: Message): ArrowGeom | null {
  const g = ctx.elsOf(`message:${m.line}`)[0];
  if (!g) return null;
  const lines = Array.from(g.querySelectorAll("line"));
  if (!lines.length) return null;
  if (lines.length === 1) {
    const r = ctx.rectOf(lines[0]);
    const y = r.y + r.h / 2;
    const head = g.querySelector("polygon");
    const hr = head ? ctx.rectOf(head) : null;
    const headRight = !hr || Math.abs(hr.x + hr.w / 2 - (r.x + r.w)) < Math.abs(hr.x + hr.w / 2 - r.x);
    return headRight ? { fromX: r.x, toX: r.x + r.w, y1: y, y2: y, self: false } : { fromX: r.x + r.w, toX: r.x, y1: y, y2: y, self: false };
  }
  // Self message: drawn as a loop of three segments.
  const rs = lines.map((l) => ctx.rectOf(l));
  const left = Math.min(...rs.map((r) => r.x));
  const top = Math.min(...rs.map((r) => r.y));
  const bottom = Math.max(...rs.map((r) => r.y + r.h));
  return { fromX: left, toX: left, y1: top, y2: bottom, self: true };
}

function arrowYs(ctx: PreviewCtx, msgs: Message[]): Array<{ m: Message; y: number }> {
  return msgs
    .map((m) => {
      const g = arrowGeom(ctx, m);
      return g ? { m, y: (g.y1 + g.y2) / 2 } : null;
    })
    .filter((x): x is { m: Message; y: number } => !!x);
}

/** Y where a slot sits visually (for the provisional arrow). */
function slotY(ys: number[], slot: MessageSlot, fallback: number): number {
  if (!ys.length) return fallback;
  if (slot.index === 0) return ys[0] - 16;
  if (slot.index >= ys.length) return ys[ys.length - 1] + 18;
  const prev = ys[slot.index - 1];
  const next = ys[slot.index];
  return slot.before ? next - Math.min(12, (next - prev) / 3) : prev + Math.min(12, (next - prev) / 3);
}

const isDashed = (arrow: string) => /--/.test(arrow.replace(/\[[^\]]*\]/g, ""));
const displayOf = (model: SequenceModel, id: string) => model.participants.find((p) => p.id === id)?.display ?? id;

function provisional(model: SequenceModel, fromId: string, toId: string, x1: number, x2: number, y: number, arrow: string, label: string): DropIndicator {
  const self = fromId === toId;
  return {
    kind: "arrow",
    x1,
    y1: y,
    x2: self ? x1 : x2,
    y2: y,
    self,
    dashed: isDashed(arrow),
    label: label || `${displayOf(model, fromId)} → ${displayOf(model, toId)}`,
  };
}

/** Draw a new message from a lifeline: inserted at the height where the drag started. */
export function sequenceConnect(model: SequenceModel, lines: string[], arrow: string): ConnectSpec {
  return {
    accepts: (s: Selection) => s.type === "participant",
    preview: (from, start, p, ctx) => {
      if (from.type !== "participant") return null;
      const x1 = lifelineX(ctx, from.id);
      const target = nearestParticipant(ctx, model, p.x);
      if (x1 === null || !target) return null;
      return provisional(model, from.id, target.id, x1, target.x, start.y, arrow, "");
    },
    onConnect: (from, _to, start, end, ctx) => {
      if (from.type !== "participant") return;
      const target = nearestParticipant(ctx, model, end.x);
      if (!target) return;
      const slot = slotFromY(
        arrowYs(ctx, model.messages).map((x) => x.y),
        start.y,
      );
      commitAndLabel(addMessageAt(model, from.id, target.id, arrow, slot, lines));
    },
  };
}

/** Moving a message: a provisional arrow between its own participants shows where it lands. */
export function sequenceMessageDrag(model: SequenceModel, lines: string[]): Pick<DragSpec, "preview" | "drop"> {
  const prepare = (line: number, y: number, ctx: PreviewCtx) => {
    const m = model.messages.find((x) => x.line === line);
    if (!m) return null;
    const geom = arrowGeom(ctx, m);
    const ys = arrowYs(
      ctx,
      model.messages.filter((x) => x !== m),
    ).map((x) => x.y);
    const slot = slotFromY(ys, y);
    return { m, geom, ys, slot };
  };
  return {
    preview: (s, p, ctx) => {
      if (s.type !== "message") return null;
      const r = prepare(s.line, p.y, ctx);
      if (!r?.geom) return null;
      const y = slotY(r.ys, r.slot, p.y);
      if (r.m.kind === "return") return { kind: "arrow", x1: r.geom.fromX, y1: y, x2: r.geom.toX, y2: y, dashed: true, label: `return ${r.m.label}` };
      return provisional(model, r.m.from, r.m.to, r.geom.fromX, r.geom.toX, y, r.m.arrow, r.m.label);
    },
    drop: (s, p, ctx) => {
      if (s.type !== "message") return;
      const r = prepare(s.line, p.y, ctx);
      if (r) commit(moveMessageToSlot(model, lines, r.m, r.slot));
    },
  };
}

/** Preview of several selected messages moved together: one provisional arrow per message, stacked at the slot. */
export function sequenceMessagesPreview(model: SequenceModel, messageLines: number[], p: { x: number; y: number }, ctx: PreviewCtx): DropIndicator | null {
  const set = new Set(messageLines);
  const moving = model.messages.filter((m) => set.has(m.line));
  if (!moving.length) return null;
  const ys = arrowYs(
    ctx,
    model.messages.filter((m) => !set.has(m.line)),
  ).map((x) => x.y);
  const y0 = slotY(ys, slotFromY(ys, p.y), p.y);
  const items = moving
    .map((m, i) => {
      const g = arrowGeom(ctx, m);
      if (!g) return null;
      const a = provisional(model, m.from, m.to, g.fromX, g.toX, y0 + i * 18, m.kind === "return" ? "--" : m.arrow, m.label);
      return a.kind === "arrow" ? { x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2, dashed: a.dashed, self: a.self, label: a.label } : null;
    })
    .filter((a): a is NonNullable<typeof a> => !!a);
  return items.length ? { kind: "arrows", items, label: t("drag.items", { count: moving.length }) } : null;
}

/** Several selected messages moved together to the height p.y (slot among the others). */
export function sequenceMessagesMove(model: SequenceModel, lines: string[], messageLines: number[], p: { x: number; y: number }, ctx: PreviewCtx) {
  const set = new Set(messageLines);
  const moving = model.messages.filter((m) => set.has(m.line));
  if (!moving.length) return null;
  const ys = arrowYs(
    ctx,
    model.messages.filter((m) => !set.has(m.line)),
  ).map((x) => x.y);
  return moveMessagesToSlot(model, lines, moving, slotFromY(ys, p.y));
}

/** Activation bars of a participant paired with where they are drawn (null when they can't be paired). */
function barsOf(ctx: PreviewCtx, spans: ActivationSpan[], id: string): Array<{ span: ActivationSpan; rect: CanvasRect }> | null {
  const own = spans.filter((s) => s.participant === id);
  const rects = ctx.rectsOf(`activation:${id}`);
  if (!own.length || rects.length !== own.length) return null;
  return own.map((span, i) => ({ span, rect: rects[i] }));
}

/** ● handles on both ends of a message (drag sideways to re-attach), connection points on participants and grips on activation bars. */
export function sequenceHandles(model: SequenceModel, lines: string[]): HandleSpec {
  const special = (id: string) => id === "[" || id === "]" || id === "?";
  const find = (s: Selection) => (s.type === "message" ? model.messages.find((x) => x.line === s.line && x.kind === "message") : undefined);
  const participantOf = (s: Selection) => (s.type === "participant" ? model.participants.find((p) => p.id === s.id) : undefined);
  /** The point's id carries the height it was grabbed at (`msg@240`). */
  const heightOf = (handle: string) => Number(handle.slice(4));
  let spanCache: ActivationSpan[] | null | undefined;
  const spans = () => (spanCache === undefined ? (spanCache = activationSpans(model, lines)) : spanCache) ?? [];
  /** Grip ids: `bar:<participant bar index>:start|end`. */
  const barHandle = (s: Selection, handle: string, ctx: PreviewCtx) => {
    const part = participantOf(s);
    const m = /^bar:(\d+):(start|end)$/.exec(handle);
    if (!part || !m) return null;
    const bar = barsOf(ctx, spans(), part.id)?.[Number(m[1])];
    return bar ? { ...bar, edge: m[2] as "start" | "end" } : null;
  };
  /** Message a dragged bar edge snaps to (nearest arrow within the allowed range). */
  const snap = (bar: NonNullable<ReturnType<typeof barHandle>>, y: number, ctx: PreviewCtx) => {
    const range = edgeRange(model, spans(), bar.span, bar.edge);
    let best: { at: number; y: number } | null = null;
    for (let i = range.min; i <= range.max; i++) {
      const g = arrowGeom(ctx, model.messages[i]);
      if (!g) continue;
      const gy = bar.edge === "start" ? g.y1 : g.y2;
      if (!best || Math.abs(gy - y) < Math.abs(best.y - y)) best = { at: i, y: gy };
    }
    return best;
  };
  /** New message from `from` at height y, dropped at p: to the nearest lifeline. */
  const newMessage = (from: string, y: number, p: { x: number; y: number }, ctx: PreviewCtx) => {
    const x1 = lifelineX(ctx, from);
    const target = nearestParticipant(ctx, model, p.x);
    if (x1 === null || !target) return null;
    // Above the first arrow / below the last one the message still lands in a valid slot.
    const ys = arrowYs(ctx, model.messages).map((x) => x.y);
    return { x1, target, y, slot: slotFromY(ys, y) };
  };
  return {
    followsPointer: (s) => s.type === "participant",
    handlesFor: (s, ctx): Handle[] => {
      const part = participantOf(s);
      if (part) {
        // Grips on the top and bottom of each activation bar (also while the participant is selected).
        const grips: Handle[] = [];
        (barsOf(ctx, spans(), part.id) ?? []).forEach(({ span, rect }, i) => {
          const x = rect.x + rect.w / 2;
          if (canMoveEdge(span, "start")) grips.push({ id: `bar:${i}:start`, x, y: rect.y, title: t("handle.activationStart"), variant: "bar" });
          if (canMoveEdge(span, "end")) grips.push({ id: `bar:${i}:end`, x, y: rect.y + rect.h, title: t("handle.activationEnd"), variant: "bar" });
        });
        // Connection point only on the dashed lifeline (not the head / foot boxes), at the pointer's height.
        const p = ctx.pointer;
        const el = ctx.under?.el;
        if (!p || !el || el.closest("g.participant-head, g.participant-tail")) return grips;
        const life = [...ctx.rectsOf(`participant:${part.id}`)].sort((a, b) => b.h - a.h)[0];
        const x = lifelineX(ctx, part.id);
        if (!life || x === null) return grips;
        const y = Math.round(Math.min(Math.max(p.y, life.y), life.y + life.h));
        // Near a grip, the grip wins (both would sit on the same spot).
        if (grips.some((g) => Math.abs(g.y - y) < 9)) return grips;
        return [...grips, { id: `msg@${y}`, x, y, title: t("handle.newMessage"), variant: "connect" }];
      }
      const m = find(s);
      if (!m || special(m.from) || special(m.to)) return [];
      const g = arrowGeom(ctx, m);
      if (!g) return [];
      return [
        { id: "from", x: g.fromX, y: g.y1, title: t("handle.messageFrom") },
        { id: "to", x: g.toX, y: g.y2, title: t("handle.messageTo") },
      ];
    },
    preview: (s, handle, p, ctx) => {
      const bar = barHandle(s, handle, ctx);
      if (bar) {
        const to = snap(bar, p.y, ctx);
        if (!to) return null;
        const top = bar.edge === "start" ? to.y : bar.rect.y;
        const bottom = bar.edge === "end" ? to.y : bar.rect.y + bar.rect.h;
        return { kind: "box", x: bar.rect.x - 2, y: Math.min(top, bottom), w: bar.rect.w + 4, h: Math.max(Math.abs(bottom - top), 4) };
      }
      const part = participantOf(s);
      if (part) {
        const n = newMessage(part.id, heightOf(handle), p, ctx);
        return n ? provisional(model, part.id, n.target.id, n.x1, n.target.x, n.y, "->", "") : null;
      }
      const m = find(s);
      const g = m && arrowGeom(ctx, m);
      const target = nearestParticipant(ctx, model, p.x);
      if (!m || !g || !target) return null;
      const from = handle === "from" ? target.id : m.from;
      const to = handle === "to" ? target.id : m.to;
      const fromX = handle === "from" ? target.x : lifelineX(ctx, m.from) ?? g.fromX;
      const toX = handle === "to" ? target.x : lifelineX(ctx, m.to) ?? g.toX;
      return provisional(model, from, to, fromX, toX, g.self ? g.y1 : g.y1, m.arrow, `${displayOf(model, from)} → ${displayOf(model, to)}`);
    },
    drop: (s, handle, p, ctx) => {
      const bar = barHandle(s, handle, ctx);
      if (bar) {
        const to = snap(bar, p.y, ctx);
        const r = to && moveActivationEdge(model, lines, bar.span, bar.edge, to.at);
        if (r?.edits.length) commit(r);
        return;
      }
      const part = participantOf(s);
      if (part) {
        const n = newMessage(part.id, heightOf(handle), p, ctx);
        if (n) commitAndLabel(addMessageAt(model, part.id, n.target.id, "->", n.slot, lines));
        return;
      }
      const m = find(s);
      const target = nearestParticipant(ctx, model, p.x);
      if (!m || !target) return;
      const patch = handle === "from" ? { from: target.id } : { to: target.id };
      if ((handle === "from" ? m.from : m.to) !== target.id) commit(updateMessage(m, patch));
    },
  };
}

/**
 * Where a right-click on a lifeline at canvas height y lands: the message it is drawn at
 * (the last arrow at or above y, 0 above all of them) and the activation bar containing y, if any.
 */
export function activationAt(model: SequenceModel, lines: string[], ctx: PreviewCtx, participantId: string, y: number): { at: number; span?: ActivationSpan } {
  let at = 0;
  model.messages.forEach((m, i) => {
    const g = arrowGeom(ctx, m);
    if (g && (g.y1 + g.y2) / 2 <= y) at = i;
  });
  const bar = barsOf(ctx, activationSpans(model, lines) ?? [], participantId)?.find((b) => y >= b.rect.y && y <= b.rect.y + b.rect.h);
  return { at, span: bar?.span };
}

/** Slot among all messages at canvas height y (e.g. where the user right-clicked). */
export function messageSlotAt(model: SequenceModel, ctx: PreviewCtx, y: number): MessageSlot {
  return slotFromY(
    arrowYs(ctx, model.messages).map((x) => x.y),
    y,
  );
}
