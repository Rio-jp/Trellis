/**
 * Boxes in sequence diagrams (`box "業務層" #color … end box`): group participants,
 * e.g. to show which package / layer each class belongs to.
 */
import { t } from "../i18n";
import type { EditResult, LineEdit } from "./lineEdits";
import { indentOf, quoteName, uniqueName } from "./names";
import { boxOf, type Participant, type SeqBox, type SequenceModel } from "./sequenceModel";
import { formatBox, writeDeclarations, type Placement } from "./sequenceEdits";

export function boxAt(model: SequenceModel, line: number): SeqBox | undefined {
  return model.boxes.find((b) => b.line === line);
}

/** Participants declared directly in the box, in display order. */
export function boxMembers(model: SequenceModel, box: SeqBox): Participant[] {
  return model.participants.filter((p) => boxOf(model, p) === box);
}

function newBox(model: SequenceModel, title?: string): SeqBox {
  const name = title ?? uniqueName(t("src.group"), model.boxes.map((b) => b.title));
  return { title: name, color: "", line: -1, endLine: -1, indent: "", parent: null };
}

/** Wraps the participants in a new box placed where the first of them is shown. */
export function wrapInBox(model: SequenceModel, ids: string[], title?: string): EditResult {
  const picked = model.participants.filter((p) => ids.includes(p.id));
  if (!picked.length) return { edits: [] };
  const box = newBox(model, title);
  const first = model.participants.indexOf(picked[0]);
  const rest = model.participants.filter((p) => !picked.includes(p));
  const order: Placement[] = [
    ...rest.slice(0, first).map((p) => ({ p, box: boxOf(model, p) })),
    ...picked.map((p) => ({ p, box })),
    ...rest.slice(first).map((p) => ({ p, box: boxOf(model, p) })),
  ];
  const { edits, boxLines } = writeDeclarations(model, order);
  const line = boxLines.get(box);
  return { edits, select: line !== undefined ? { type: "package", line } : { type: "participant", id: picked[0].id } };
}

/** Moves a participant into a box (next to its last member) or out of its box (null). */
export function moveToBox(model: SequenceModel, p: Participant, box: SeqBox | null): EditResult {
  const current = boxOf(model, p);
  if (current === box) return { edits: [] };
  const rest = model.participants.filter((q) => q !== p);
  // Next to the target box, or right after the box it leaves.
  const anchorBox = box ?? current;
  const members = anchorBox ? rest.filter((q) => boxOf(model, q) === anchorBox) : [];
  const at = members.length ? rest.indexOf(members[members.length - 1]) + 1 : rest.length;
  const order: Placement[] = [...rest.slice(0, at), p, ...rest.slice(at)].map((q) => ({ p: q, box: q === p ? box : boxOf(model, q) }));
  return { edits: writeDeclarations(model, order).edits, select: { type: "participant", id: p.id } };
}

export function updateBox(box: SeqBox, patch: { title?: string; color?: string }): EditResult {
  const next = { title: patch.title ?? box.title, color: patch.color ?? box.color };
  return { edits: [{ kind: "replace", line: box.line, text: formatBox(next, box.indent) }], select: { type: "package", line: box.line } };
}

/** Removes only the box: its participants stay where they are. */
export function unwrapBox(lines: string[], box: SeqBox): EditResult {
  const edits: LineEdit[] = [
    { kind: "delete", line: box.line, endLine: box.line },
    { kind: "delete", line: box.endLine, endLine: box.endLine },
  ];
  const firstInner = lines.slice(box.line + 1, box.endLine).find((l) => l.trim());
  const inner = firstInner ? indentOf(firstInner) : "";
  if (inner.length > box.indent.length) {
    for (let i = box.line + 1; i < box.endLine; i++) {
      const text = lines[i] ?? "";
      if (text.startsWith(inner)) edits.push({ kind: "replace", line: i, text: box.indent + text.slice(inner.length) });
    }
  }
  return { edits };
}

/** A new box holding one new participant (an empty box is not drawn). */
export function addBox(model: SequenceModel, kind = "participant", baseName = t("src.participant")): EditResult {
  const title = uniqueName(t("src.group"), model.boxes.map((b) => b.title));
  const name = uniqueName(baseName, model.participants.map((p) => p.id));
  // Not inside another box.
  let before = model.declInsertLine;
  for (const b of model.boxes) if (before > b.line && before <= b.endLine) before = b.endLine + 1;
  return {
    edits: [{ kind: "insert", before, lines: [formatBox({ title, color: "" }), `  ${kind} ${quoteName(name)}`, "end box"] }],
    select: { type: "package", line: before },
  };
}

/** Adds a participant at the end of the box. */
export function addParticipantToBox(model: SequenceModel, box: SeqBox, kind = "participant", baseName = t("src.participant")): EditResult {
  const name = uniqueName(baseName, model.participants.map((p) => p.id));
  return { edits: [{ kind: "insert", before: box.endLine, lines: [`${box.indent}  ${kind} ${quoteName(name)}`] }], select: { type: "participant", id: name } };
}
