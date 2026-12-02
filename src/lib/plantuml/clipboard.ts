/**
 * Copy / paste / duplicate of diagram elements. Copied items are kept as source
 * lines; pasting writes them again under new names (`書籍` → `書籍2`) so they
 * never clash with what is already there.
 *  - class / object / deployment: elements with their members, and the relations
 *    between the copied elements; pasted into the selected package / frame or at the end,
 *  - sequence: participant declarations, and messages (pasted after the selected message).
 */
import { blockInsertLine } from "./blocks";
import type { ClassModel, Package } from "./classModel";
import type { EditResult, Selection } from "./lineEdits";
import { indentOf, renameInLine, uniqueName } from "./names";
import type { SequenceModel } from "./sequenceModel";
import type { VisualModel } from "./svgMap";

export type ClipData =
  | { family: "class"; blocks: Array<{ id: string; lines: string[] }>; relations: string[] }
  | { family: "sequence"; participants: Array<{ id: string; line: string }>; messages: string[] };

const dedent = (lines: string[]) => {
  const base = indentOf(lines[0] ?? "");
  return lines.map((l) => (l.startsWith(base) ? l.slice(base.length) : l.trimStart()));
};

/** What is copied from the selection (null: nothing that can be copied). */
export function copySelection(model: VisualModel | null, lines: string[], sels: Selection[]): ClipData | null {
  if (!model || !sels.length) return null;
  if (model.type === "sequence") {
    const ids = new Set(sels.filter((s) => s.type === "participant").map((s) => (s as { id: string }).id));
    const participants = model.participants.filter((p) => ids.has(p.id) && !p.implicit).map((p) => ({ id: p.id, line: (lines[p.line] ?? "").trim() }));
    const msgLines = new Set(sels.filter((s) => s.type === "message").map((s) => (s as { line: number }).line));
    const messages = model.messages.filter((m) => msgLines.has(m.line)).map((m) => (lines[m.line] ?? "").trim());
    return participants.length || messages.length ? { family: "sequence", participants, messages } : null;
  }
  const ids = new Set(sels.filter((s) => s.type === "entity" || s.type === "member").map((s) => (s as { id: string }).id));
  const entities = model.entities.filter((e) => ids.has(e.id) && !e.implicit);
  if (!entities.length) return null;
  const blocks = entities.map((e) => ({ id: e.id, lines: dedent(lines.slice(e.line, e.endLine + 1)) }));
  const copied = new Set(entities.map((e) => e.id));
  const relations = model.relations.filter((r) => copied.has(r.from) && copied.has(r.to)).map((r) => (lines[r.line] ?? "").trim());
  return { family: "class", blocks, relations };
}

/** The family a model belongs to (what can be pasted into it). */
export function clipFamily(model: VisualModel | null): ClipData["family"] | null {
  return !model ? null : model.type === "sequence" ? "sequence" : "class";
}

/** New names for the copied ids, unique in the diagram. */
function renames(ids: string[], taken: Iterable<string>): Map<string, string> {
  const used = new Set(taken);
  const map = new Map<string, string>();
  for (const id of ids) {
    const next = uniqueName(id, used);
    used.add(next);
    map.set(id, next);
  }
  return map;
}

const applyRenames = (line: string, map: Map<string, string>) => [...map].reduce((l, [from, to]) => renameInLine(l, from, to), line);

export interface PasteResult extends EditResult {
  /** What to select afterwards (all pasted items). */
  selectAll: Selection[];
}

/**
 * Pastes `data` into the model. `selection` decides where: inside the selected
 * package (class family) or after the selected message (sequence).
 */
export function pasteClip(model: VisualModel, lines: string[], data: ClipData, selection: Selection | null): PasteResult | null {
  if (data.family === "sequence") {
    if (model.type !== "sequence") return null;
    return pasteSequence(model, lines, data, selection);
  }
  if (model.type === "sequence") return null;
  return pasteClass(model, data, selection);
}

function pasteClass(model: ClassModel, data: Extract<ClipData, { family: "class" }>, selection: Selection | null): PasteResult {
  const map = renames(
    data.blocks.map((b) => b.id),
    [...model.entities.map((e) => e.id), ...model.packages.map((p) => p.id)],
  );
  const target: Package | undefined = selection?.type === "package" ? model.packages.find((p) => p.line === selection.line) : undefined;
  const indent = target ? target.indent + "  " : "";
  const body = data.blocks.flatMap((b) => b.lines.map((l, i) => indent + (i === 0 ? renameInLine(l, b.id, map.get(b.id)!) : l)));
  // Relations go after the declarations (after the package, so the names resolve to the new copies).
  const relations = data.relations.map((r) => applyRenames(r, map));
  const edits: EditResult["edits"] = target
    ? [{ kind: "insert", before: target.endLine, lines: body }, ...(relations.length ? [{ kind: "insert" as const, before: target.endLine + 1, lines: relations }] : [])]
    : [{ kind: "insert", before: model.insertLine, lines: [...body, ...relations] }];
  const selectAll: Selection[] = [...map.values()].map((id) => ({ type: "entity", id }));
  return { edits, select: selectAll[selectAll.length - 1], selectAll };
}

function pasteSequence(model: SequenceModel, lines: string[], data: Extract<ClipData, { family: "sequence" }>, selection: Selection | null): PasteResult {
  const map = renames(
    data.participants.map((p) => p.id),
    model.participants.map((p) => p.id),
  );
  const edits: EditResult["edits"] = [];
  const selectAll: Selection[] = [];
  if (data.participants.length) {
    edits.push({ kind: "insert", before: model.declInsertLine, lines: data.participants.map((p) => renameInLine(p.line, p.id, map.get(p.id)!)) });
    for (const id of map.values()) selectAll.push({ type: "participant", id });
  }
  if (data.messages.length) {
    const after = selection?.type === "message" ? model.messages.find((m) => m.line === selection.line) : undefined;
    const before = after ? after.line + 1 : blockInsertLine(model.block, lines);
    const indent = after ? indentOf(lines[after.line] ?? "") : "";
    edits.push({ kind: "insert", before, lines: data.messages.map((m) => indent + applyRenames(m, map)) });
    // Line numbers of the pasted messages in the edited document.
    const shift = data.participants.length && model.declInsertLine <= before ? data.participants.length : 0;
    data.messages.forEach((_, i) => selectAll.push({ type: "message", line: before + shift + i }));
  }
  return { edits, select: selectAll[selectAll.length - 1], selectAll };
}
