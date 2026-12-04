/**
 * Activation bars of a sequence diagram (the thin boxes on a lifeline).
 *
 * A bar starts with `activate X` or `A -> X ++` and ends with `deactivate X`,
 * `X -> A --`, `return`, or `destroy X` / `!!`. Each edge is drawn at the height
 * of the last message before it, so moving an edge means moving that statement
 * to just after another message.
 */
import { findBlocks } from "./blocks";
import { applyLineEditsToText, type EditResult, type LineEdit } from "./lineEdits";
import { quoteName, unquote } from "./names";
import { formatMessage } from "./sequenceEdits";
import { parseSequenceModel, type Message, type SequenceModel } from "./sequenceModel";

export interface ActivationEdge {
  line: number;
  /** `line`: activate / deactivate statement; `shorthand`: `++` / `--` on a message; `return` / `destroy`: cannot be moved. */
  kind: "line" | "shorthand" | "return" | "destroy";
  /** Index of the message the edge is drawn at (-1: before any message). */
  at: number;
}

export interface ActivationSpan {
  participant: string;
  start: ActivationEdge;
  /** null: still open at the end of the diagram. */
  end: ActivationEdge | null;
}

const ACT_RE = /^\s*(activate|deactivate|destroy)\s+(.+?)\s*(#\S+)?\s*$/i;

/**
 * Bars in the order PlantUML draws them (by participant, then by start).
 * Returns null when bars are created implicitly (`autoactivate on`).
 */
export function activationSpans(model: SequenceModel, lines: string[]): ActivationSpan[] | null {
  const byLine = new Map(model.messages.map((m, i) => [m.line, i]));
  const idOf = (name: string) => {
    const n = unquote(name);
    return model.participants.find((p) => p.id === n)?.id ?? model.participants.find((p) => p.display === n)?.id ?? n;
  };
  const inNote = (i: number) => model.notes.some((n) => i > n.line && i <= n.endLine);
  const spans: ActivationSpan[] = [];
  /** Open bars, most recent last (`return` closes the last one). */
  const open: ActivationSpan[] = [];
  const close = (id: string, edge: ActivationEdge) => {
    for (let k = open.length - 1; k >= 0; k--) {
      if (open[k].participant !== id) continue;
      open[k].end = edge;
      open.splice(k, 1);
      return;
    }
  };
  let at = -1;
  const first = model.block.bare ? model.block.start : model.block.start + 1;
  for (let i = first; i <= model.block.end && i < lines.length; i++) {
    if (/^\s*autoactivate\s+on\b/i.test(lines[i])) return null;
    const mi = byLine.get(i);
    if (mi !== undefined) {
      at = mi;
      const m = model.messages[mi];
      if (m.kind === "return") {
        const top = open.pop();
        if (top) top.end = { line: i, kind: "return", at };
        continue;
      }
      if (m.activation === "--") close(m.from, { line: i, kind: "shorthand", at });
      else if (m.activation === "!!") close(m.to, { line: i, kind: "destroy", at });
      else if (m.activation === "++") {
        const s: ActivationSpan = { participant: m.to, start: { line: i, kind: "shorthand", at }, end: null };
        spans.push(s);
        open.push(s);
      }
      continue;
    }
    if (inNote(i)) continue;
    const a = ACT_RE.exec(lines[i]);
    if (!a) continue;
    const id = idOf(a[2]);
    const kw = a[1].toLowerCase();
    if (kw === "activate") {
      const s: ActivationSpan = { participant: id, start: { line: i, kind: "line", at }, end: null };
      spans.push(s);
      open.push(s);
    } else close(id, { line: i, kind: kw === "destroy" ? "destroy" : "line", at });
  }
  const order = new Map(model.participants.map((p, i) => [p.id, i]));
  return spans
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (order.get(a.s.participant) ?? 1e9) - (order.get(b.s.participant) ?? 1e9) || a.i - b.i)
    .map((x) => x.s);
}

/** Whether an edge of a bar can be dragged (`return` and destroy ends cannot). */
export function canMoveEdge(span: ActivationSpan, edge: "start" | "end"): boolean {
  if (edge === "start") return span.start.kind === "line" || span.start.kind === "shorthand";
  return !span.end || span.end.kind === "line" || span.end.kind === "shorthand";
}

/**
 * Messages (indices, inclusive) an edge can be moved to without crossing another
 * edge of a bar on the same lifeline (nested bars stay nested).
 */
export function edgeRange(model: SequenceModel, spans: ActivationSpan[], span: ActivationSpan, edge: "start" | "end"): { min: number; max: number } {
  const events = spans
    .filter((s) => s.participant === span.participant)
    .flatMap((s) => [
      { s, edge: "start" as const, line: s.start.line, at: s.start.at },
      { s, edge: "end" as const, line: s.end?.line ?? Number.POSITIVE_INFINITY, at: s.end?.at ?? Number.POSITIVE_INFINITY },
    ])
    .sort((a, b) => a.line - b.line || (a.edge === "start" ? -1 : 1));
  const k = events.findIndex((e) => e.s.start.line === span.start.line && e.edge === edge);
  const prev = events[k - 1];
  const next = events[k + 1];
  const last = model.messages.length - 1;
  return {
    min: Math.max(0, prev ? prev.at + 1 : 0),
    max: Math.min(last, next && Number.isFinite(next.at) ? next.at - 1 : last),
  };
}

/** First line after a message and the note attached to it. */
function afterMessage(model: SequenceModel, m: Message): number {
  let i = m.line + 1;
  for (;;) {
    const note = model.notes.find((n) => n.line === i && !n.target && (n.position === "left" || n.position === "right"));
    if (!note) return i;
    i = note.endLine + 1;
  }
}

/** Moves the start or end of a bar so that it is drawn at message `at`. */
export function moveActivationEdge(model: SequenceModel, lines: string[], span: ActivationSpan, edge: "start" | "end", at: number): EditResult {
  const cur = edge === "start" ? span.start : span.end;
  const target = model.messages[at];
  if (!target || !canMoveEdge(span, edge) || cur?.at === at) return { edits: [] };
  const range = edgeRange(model, activationSpans(model, lines) ?? [], span, edge);
  if (at < range.min || at > range.max) return { edits: [] };
  const edits: LineEdit[] = [];
  const replaced = new Map<number, Message>();
  const message = (line: number) => replaced.get(line) ?? model.messages.find((m) => m.line === line)!;

  // Remove the old edge.
  if (cur?.kind === "line") edits.push({ kind: "delete", line: cur.line, endLine: cur.line });
  else if (cur?.kind === "shorthand") replaced.set(cur.line, { ...message(cur.line), activation: "" });

  // Add the new one: `++` / `--` on the message when it fits, else an activate / deactivate line.
  const id = span.participant;
  const fits = target.kind === "message" && !message(target.line).activation && (edge === "start" ? target.to === id : target.from === id);
  if (fits && (cur ?? span.start).kind !== "line") {
    replaced.set(target.line, { ...message(target.line), activation: edge === "start" ? "++" : "--" });
  } else {
    const indent = /^\s*/.exec(lines[target.line] ?? "")?.[0] ?? "";
    edits.push({ kind: "insert", before: afterMessage(model, target), lines: [`${indent}${edge === "start" ? "activate" : "deactivate"} ${quoteName(id)}`] });
  }
  for (const [line, m] of replaced) edits.push({ kind: "replace", line, text: formatMessage(m) });
  return { edits, select: { type: "participant", id } };
}

/** First line after a message, its note and the activate / deactivate / destroy lines that follow it. */
function afterExtras(model: SequenceModel, lines: string[], m: Message): number {
  let i = afterMessage(model, m);
  while (/^\s*(activate|deactivate|destroy)\b/i.test(lines[i] ?? "")) i = afterMessage(model, { ...m, line: i });
  return i;
}

const spanKeys = (spans: ActivationSpan[]) => spans.map((s) => `${s.participant}|${s.start.at}|${s.end?.at ?? "open"}`).sort();

/**
 * Adds a new bar of `id` from message `at` to the next message (open when `at` is the last one).
 * The result is re-parsed; when the bars would not pair as intended, nothing is changed.
 */
export function addActivation(model: SequenceModel, lines: string[], id: string, at: number): EditResult {
  const first = model.messages[at];
  const before = activationSpans(model, lines);
  if (!first || !before) return { edits: [] };
  const edits: LineEdit[] = [];
  const replaced = new Map<number, Message>();
  const indentOf = (m: Message) => /^\s*/.exec(lines[m.line] ?? "")?.[0] ?? "";
  // Start: after the lines of message `at` (so it follows a bar that ends there); `++` only when nothing follows it.
  const startAfter = afterExtras(model, lines, first);
  if (first.kind === "message" && !first.activation && first.to === id && startAfter === afterMessage(model, first)) {
    replaced.set(first.line, { ...first, activation: "++" });
  } else {
    edits.push({ kind: "insert", before: startAfter, lines: [`${indentOf(first)}activate ${quoteName(id)}`] });
  }
  // End: at the next message, before any activate / deactivate lines there.
  const next = model.messages[at + 1];
  if (next) {
    if (next.kind === "message" && !next.activation && next.from === id) replaced.set(next.line, { ...next, activation: "--" });
    else edits.push({ kind: "insert", before: afterMessage(model, next), lines: [`${indentOf(next)}deactivate ${quoteName(id)}`] });
  }
  for (const [line, m] of replaced) edits.push({ kind: "replace", line, text: formatMessage(m) });

  // Simulate: the old bars plus exactly the new one.
  try {
    const text = applyLineEditsToText(lines.join("\n"), edits);
    const block = findBlocks(text).find((b) => b.start === model.block.start);
    if (!block) return { edits: [] };
    const after = parseSequenceModel(text, block);
    const spans = activationSpans(after, text.split("\n"));
    if (!spans) return { edits: [] };
    const expected = [...spanKeys(before), `${id}|${at}|${next ? at + 1 : "open"}`].sort();
    if (JSON.stringify(spanKeys(spans)) !== JSON.stringify(expected)) return { edits: [] };
  } catch {
    return { edits: [] };
  }
  return { edits, select: { type: "participant", id } };
}

/** Whether a bar can be added at message `at` without confusing the existing ones. */
export function canAddActivation(model: SequenceModel, lines: string[], id: string, at: number): boolean {
  return addActivation(model, lines, id, at).edits.length > 0;
}

/** Removes a bar: deletes its activate / deactivate lines and strips `++` / `--` from its messages. */
export function removeActivation(model: SequenceModel, _lines: string[], span: ActivationSpan): EditResult {
  if (span.end && !canMoveEdge(span, "end")) return { edits: [] };
  const edits: LineEdit[] = [];
  const replaced = new Map<number, Message>();
  for (const edge of [span.start, span.end]) {
    if (!edge) continue;
    if (edge.kind === "line") edits.push({ kind: "delete", line: edge.line, endLine: edge.line });
    else if (edge.kind === "shorthand") {
      const m = replaced.get(edge.line) ?? model.messages.find((x) => x.line === edge.line);
      if (m) replaced.set(edge.line, { ...m, activation: "" });
    }
  }
  for (const [line, m] of replaced) edits.push({ kind: "replace", line, text: formatMessage(m) });
  return { edits, select: { type: "participant", id: span.participant } };
}

/**
 * PlantUML rejects a destroyed participant that is still used further down
 * (messages, activate ...), so `!!` is offered only when the receiver is not.
 */
export function usedAfter(model: SequenceModel, lines: string[], msg: Message): boolean {
  return (
    model.messages.some((x) => x.line > msg.line && (x.from === msg.to || x.to === msg.to)) ||
    lines.slice(msg.line + 1).some((l) => /^\s*(activate|deactivate|destroy)\s+(\S+)/i.exec(l)?.[2]?.replace(/"/g, "") === msg.to)
  );
}
