import type { ChangeSpec, Text } from "@codemirror/state";
import type { LineEdit } from "./lineEdits";

/** Converts line edits into CodeMirror change specs (same semantics as `applyLineEditsToText`). */
export function lineEditsToChanges(doc: Text, edits: LineEdit[]): ChangeSpec[] {
  const specs: Array<{ from: number; to?: number; insert?: string; order: number }> = [];
  let order = 0;
  for (const e of edits) {
    if (e.kind === "replace") {
      if (e.line < 0 || e.line >= doc.lines) continue;
      const l = doc.line(e.line + 1);
      specs.push({ from: l.from, to: l.to, insert: e.text, order: order++ });
    } else if (e.kind === "delete") {
      if (e.line < 0 || e.line >= doc.lines) continue;
      const a = doc.line(e.line + 1);
      const b = doc.line(Math.min(e.endLine, doc.lines - 1) + 1);
      if (b.number < doc.lines) specs.push({ from: a.from, to: doc.line(b.number + 1).from, order: order++ });
      else if (a.number > 1) specs.push({ from: doc.line(a.number - 1).to, to: b.to, order: order++ });
      else specs.push({ from: a.from, to: b.to, order: order++ });
    } else {
      const text = e.lines.join("\n");
      if (e.before < doc.lines) specs.push({ from: doc.line(e.before + 1).from, insert: text + "\n", order: order++ });
      else specs.push({ from: doc.length, insert: (doc.length ? "\n" : "") + text, order: order++ });
    }
  }
  // Insertions must precede replacements starting at the same position.
  specs.sort((x, y) => x.from - y.from || (x.to === undefined ? -1 : 0) - (y.to === undefined ? -1 : 0) || x.order - y.order);
  return specs.map(({ from, to, insert }) => ({ from, to, insert }));
}
