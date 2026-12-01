/** Operations applied to several selected items at once. */
import { deleteEntity, deleteRelation, patchColorSpec, setArrowColor, updateEntity, updateRelation } from "./classEdits";
import type { EditResult, LineEdit, Selection } from "./lineEdits";
import { deleteMessage, deleteParticipant, messageNote, setSeqArrowColor, unwrapFragment, updateMessage, updateParticipant } from "./sequenceEdits";
import { deleteNote, updateNote } from "./notes";
import { packageAt, unwrapPackage, updatePackage } from "./packageEdits";
import { boxAt, unwrapBox, updateBox } from "./boxEdits";
import type { VisualModel } from "./svgMap";

/** Merges edit results computed against the same document, dropping conflicts. */
export function mergeEdits(results: EditResult[]): EditResult {
  const deleted = new Set<number>();
  for (const r of results) for (const e of r.edits) if (e.kind === "delete") for (let i = e.line; i <= e.endLine; i++) deleted.add(i);
  const replaced = new Map<number, LineEdit>();
  const inserts: LineEdit[] = [];
  for (const r of results) {
    for (const e of r.edits) {
      if (e.kind === "replace" && !deleted.has(e.line)) replaced.set(e.line, e);
      else if (e.kind === "insert") inserts.push(e);
    }
  }
  const deletes: LineEdit[] = [...deleted].sort((a, b) => a - b).map((line) => ({ kind: "delete", line, endLine: line }));
  return { edits: [...deletes, ...replaced.values(), ...inserts] };
}

function deleteOne(model: VisualModel | null, sel: Selection, lines: string[]): EditResult {
  if (model?.type === "sequence") {
    // Removing a fragment (or one of its loop/else/end lines) only removes the frame.
    const line = sel.type === "fragment" || sel.type === "line" ? sel.line : -1;
    const f = model.fragments.find((x) => x.line === line || x.endLine === line || x.elses.some((e) => e.line === line));
    if (f) return unwrapFragment(lines, f);
  }
  if (sel.type === "note") {
    const n = model?.notes.find((x) => x.line === sel.line);
    return n ? deleteNote(n) : { edits: [{ kind: "delete", line: sel.line, endLine: sel.line }] };
  }
  if (sel.type === "line" || sel.type === "member") return { edits: [{ kind: "delete", line: sel.line, endLine: sel.line }] };
  if (!model) return { edits: [] };
  if (model.type === "sequence") {
    if (sel.type === "participant") {
      const p = model.participants.find((x) => x.id === sel.id);
      return p ? deleteParticipant(model, p, lines) : { edits: [] };
    }
    if (sel.type === "message") {
      const m = model.messages.find((x) => x.line === sel.line);
      if (!m) return { edits: [] };
      // A note attached to the message (`note right : …` right after it) goes with it.
      const note = messageNote(model, lines, m);
      return note ? mergeEdits([deleteMessage(m), deleteNote(note)]) : deleteMessage(m);
    }
    if (sel.type === "package") {
      // Only the box goes; its participants stay.
      const b = boxAt(model, sel.line);
      return b ? unwrapBox(lines, b) : { edits: [] };
    }
    return { edits: [] };
  }
  if (sel.type === "entity") {
    const e = model.entities.find((x) => x.id === sel.id);
    return e ? deleteEntity(model, e) : { edits: [] };
  }
  if (sel.type === "relation") {
    const r = model.relations.find((x) => x.line === sel.line);
    return r ? deleteRelation(r) : { edits: [] };
  }
  if (sel.type === "package") {
    // Like a loop frame: only the frame goes, the classes inside stay.
    const p = packageAt(model, sel.line);
    return p ? unwrapPackage(lines, p) : { edits: [] };
  }
  return { edits: [] };
}

export function deleteMany(model: VisualModel | null, sels: Selection[], lines: string[] = []): EditResult {
  return mergeEdits(sels.map((s) => deleteOne(model, s, lines)));
}

/** Background color for elements, line color for relations/messages. */
export function colorMany(model: VisualModel | null, sels: Selection[], color: string): EditResult {
  if (!model) return { edits: [] };
  const results: EditResult[] = [];
  for (const sel of sels) {
    if (sel.type === "note") {
      const n = model.notes.find((x) => x.line === sel.line);
      if (n) results.push(updateNote(n, { color }));
      continue;
    }
    if (model.type === "sequence") {
      if (sel.type === "participant") {
        const p = model.participants.find((x) => x.id === sel.id);
        if (p) results.push(updateParticipant(model, p, { color }));
      } else if (sel.type === "message") {
        const m = model.messages.find((x) => x.line === sel.line);
        if (m && m.kind === "message") results.push(updateMessage(m, { arrow: setSeqArrowColor(m.arrow, color) }));
      } else if (sel.type === "package") {
        const b = boxAt(model, sel.line);
        if (b) results.push(updateBox(b, { color }));
      }
    } else if (sel.type === "entity") {
      const e = model.entities.find((x) => x.id === sel.id);
      // Only the background changes: a border color or a dashed border stays.
      if (e) results.push(updateEntity(model, e, { color: patchColorSpec(e.decl.color, { back: color }) }));
    } else if (sel.type === "relation") {
      const r = model.relations.find((x) => x.line === sel.line);
      if (r) results.push(updateRelation(r, { arrow: setArrowColor(r.arrow, color) }));
    } else if (sel.type === "package") {
      const p = packageAt(model, sel.line);
      if (p) results.push(updatePackage(p, { color: patchColorSpec(p.decl.color, { back: color }) }));
    }
  }
  return mergeEdits(results);
}

export function stereotypeMany(model: VisualModel | null, sels: Selection[], stereotype: string): EditResult {
  if (!model) return { edits: [] };
  const results: EditResult[] = [];
  for (const sel of sels) {
    if (model.type === "sequence" && sel.type === "participant") {
      const p = model.participants.find((x) => x.id === sel.id);
      if (p) results.push(updateParticipant(model, p, { stereotype }));
    } else if (model.type !== "sequence" && sel.type === "entity") {
      const e = model.entities.find((x) => x.id === sel.id);
      if (e) results.push(updateEntity(model, e, { stereotype }));
    }
  }
  return mergeEdits(results);
}
