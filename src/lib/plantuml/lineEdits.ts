/** Line-based edits against the current document (0-based line numbers of the *original* text). */
export type LineEdit =
  | { kind: "replace"; line: number; text: string }
  | { kind: "delete"; line: number; endLine: number }
  | { kind: "insert"; before: number; lines: string[] };

export interface EditResult {
  edits: LineEdit[];
  /** Optional selection to apply after the edit. */
  select?: Selection;
}

export type Selection =
  | { type: "entity"; id: string }
  | { type: "relation"; line: number }
  | { type: "participant"; id: string }
  | { type: "message"; line: number }
  | { type: "member"; id: string; line: number }
  | { type: "note"; line: number }
  | { type: "fragment"; line: number }
  | { type: "package"; line: number }
  | { type: "line"; line: number };

/** Applies line edits to a plain string (used by tests and for previews). */
export function applyLineEditsToText(text: string, edits: LineEdit[]): string {
  const lines = text.split("\n");
  const deleted = new Set<number>();
  const replaced = new Map<number, string>();
  const inserts = new Map<number, string[]>();
  for (const e of edits) {
    if (e.kind === "replace") replaced.set(e.line, e.text);
    else if (e.kind === "delete") for (let i = e.line; i <= e.endLine; i++) deleted.add(i);
    else inserts.set(e.before, [...(inserts.get(e.before) ?? []), ...e.lines]);
  }
  const out: string[] = [];
  for (let i = 0; i <= lines.length; i++) {
    const ins = inserts.get(i);
    if (ins) out.push(...ins);
    if (i === lines.length) break;
    if (deleted.has(i)) continue;
    out.push(replaced.has(i) ? replaced.get(i)! : lines[i]);
  }
  return out.join("\n");
}
