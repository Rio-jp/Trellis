/** Notes (`note right of X : ...`, `note as N ... end note`, ...) shared by class, object and sequence diagrams. */
import { blockInsertLine, type Block } from "./blocks";
import type { EditResult } from "./lineEdits";
import { quoteName } from "./names";
import { localized, t } from "../i18n";

export type NotePosition = "left" | "right" | "top" | "bottom" | "over" | "across" | "link" | "floating";

export interface Note {
  line: number;
  endLine: number;
  position: NotePosition;
  /** Attached element(s), e.g. "A" or "A, B" (over). Empty for floating notes. */
  target: string;
  /** Alias of a floating note (`note "x" as N1`). */
  alias: string;
  text: string;
  color: string;
  keyword: string;
  indent: string;
}

export const NOTE_POSITION_LABELS: Readonly<Record<NotePosition, string>> = localized({
  left: "notePosition.left",
  right: "notePosition.right",
  top: "notePosition.top",
  bottom: "notePosition.bottom",
  over: "notePosition.over",
  across: "notePosition.across",
  link: "notePosition.link",
  floating: "notePosition.floating",
});

const KW = "(note|hnote|rnote)";
const SINGLE_ATTACHED = new RegExp(`^(\\s*)${KW}\\s+(left|right|top|bottom|over)(?:\\s+of)?\\s*([^:#]*?)\\s*(#\\S+)?\\s*:\\s?(.*)$`, "i");
const MULTI_ATTACHED = new RegExp(`^(\\s*)${KW}\\s+(left|right|top|bottom|over)(?:\\s+of)?\\s*([^:#]*?)\\s*(#\\S+)?\\s*$`, "i");
const SINGLE_SPECIAL = new RegExp(`^(\\s*)${KW}\\s+(on\\s+link|across)\\s*(#\\S+)?\\s*:\\s?(.*)$`, "i");
const MULTI_SPECIAL = new RegExp(`^(\\s*)${KW}\\s+(on\\s+link|across)\\s*(#\\S+)?\\s*$`, "i");
const SINGLE_FLOAT = /^(\s*)(note)\s+"((?:[^"\\]|\\.)*)"\s+as\s+([\p{L}\p{N}_.$]+)\s*(#\S+)?\s*$/iu;
const MULTI_FLOAT = /^(\s*)(note)\s+as\s+([\p{L}\p{N}_.$]+)\s*(#\S+)?\s*$/iu;
const END_NOTE = /^\s*end\s*(note|hnote|rnote)\b/i;

/** PlantUML writes line breaks inside single-line notes as `\n`. */
function unescapeText(s: string): string {
  return s.replace(/\\n/g, "\n");
}

function escapeText(s: string): string {
  return s.replace(/\n/g, "\\n");
}

function specialPosition(word: string): NotePosition {
  return /link/i.test(word) ? "link" : "across";
}

export function parseNotes(lines: string[], block: Block): Note[] {
  const notes: Note[] = [];
  const first = block.bare ? block.start : block.start + 1;
  const last = blockInsertLine(block, lines);
  const takeBody = (start: number): { end: number; text: string } => {
    let j = start + 1;
    const body: string[] = [];
    while (j < last && !END_NOTE.test(lines[j])) body.push(lines[j++].trim());
    return { end: Math.min(j, last - 1), text: body.join("\n") };
  };
  for (let i = first; i < last; i++) {
    const raw = lines[i];
    let m: RegExpExecArray | null;
    if ((m = SINGLE_ATTACHED.exec(raw))) {
      notes.push({ line: i, endLine: i, position: m[3].toLowerCase() as NotePosition, target: m[4].trim(), alias: "", text: unescapeText(m[6]), color: m[5] ?? "", keyword: m[2], indent: m[1] });
    } else if ((m = MULTI_ATTACHED.exec(raw))) {
      const { end, text } = takeBody(i);
      notes.push({ line: i, endLine: end, position: m[3].toLowerCase() as NotePosition, target: m[4].trim(), alias: "", text, color: m[5] ?? "", keyword: m[2], indent: m[1] });
      i = end;
    } else if ((m = SINGLE_SPECIAL.exec(raw))) {
      notes.push({ line: i, endLine: i, position: specialPosition(m[3]), target: "", alias: "", text: unescapeText(m[5]), color: m[4] ?? "", keyword: m[2], indent: m[1] });
    } else if ((m = MULTI_SPECIAL.exec(raw))) {
      const { end, text } = takeBody(i);
      notes.push({ line: i, endLine: end, position: specialPosition(m[3]), target: "", alias: "", text, color: m[4] ?? "", keyword: m[2], indent: m[1] });
      i = end;
    } else if ((m = SINGLE_FLOAT.exec(raw))) {
      notes.push({ line: i, endLine: i, position: "floating", target: "", alias: m[4], text: unescapeText(m[3]), color: m[5] ?? "", keyword: "note", indent: m[1] });
    } else if ((m = MULTI_FLOAT.exec(raw))) {
      const { end, text } = takeBody(i);
      notes.push({ line: i, endLine: end, position: "floating", target: "", alias: m[3], text, color: m[4] ?? "", keyword: "note", indent: m[1] });
      i = end;
    }
  }
  return notes;
}

/** Source lines for a note (single line when possible). */
export function formatNote(n: Pick<Note, "position" | "target" | "alias" | "text" | "color" | "keyword" | "indent">): string[] {
  const color = n.color ? ` ${n.color.startsWith("#") ? n.color : "#" + n.color}` : "";
  const multiline = n.text.includes("\n");
  const ind = n.indent;
  const body = n.text.split("\n").map((l) => `${ind}  ${l}`);
  if (n.position === "floating") {
    const alias = n.alias || "N1";
    return multiline ? [`${ind}note as ${alias}${color}`, ...body, `${ind}end note`] : [`${ind}note "${n.text.replace(/"/g, "'")}" as ${alias}${color}`];
  }
  const kw = n.keyword || "note";
  // A note without a target (`note right`, `note bottom`, `note over`, ...) attaches to the
  // preceding element/message, so neither " of" nor a target is written.
  const head =
    n.position === "link"
      ? `${kw} on link`
      : n.position === "across"
        ? `${kw} across`
        : !n.target && (n.position === "left" || n.position === "right" || n.position === "top" || n.position === "bottom" || n.position === "over")
          ? `${kw} ${n.position}`
          : `${kw} ${n.position}${n.position === "over" ? "" : " of"} ${n.target}`;
  return multiline ? [`${ind}${head}${color}`, ...body, `${ind}end note`] : [`${ind}${head}${color} : ${escapeText(n.text)}`];
}

export function updateNote(note: Note, patch: Partial<Note>, opts: { sequence?: boolean } = {}): EditResult {
  const next = { ...note, ...patch };
  // A note without a target: in sequence diagrams left/right attach it to the preceding
  // message; everything else becomes a floating note. Only re-evaluated when the
  // position or target is being changed.
  if ((patch.position !== undefined || patch.target !== undefined) && !next.target) {
    const messageNote = opts.sequence && (next.position === "left" || next.position === "right");
    if (!messageNote && next.position !== "floating" && next.position !== "link" && next.position !== "across") next.position = "floating";
  }
  if (next.position === "floating" && !next.alias) next.alias = "N1";
  return {
    edits: [
      { kind: "delete", line: note.line, endLine: note.endLine },
      { kind: "insert", before: note.line, lines: formatNote(next) },
    ],
    select: { type: "note", line: note.line },
  };
}

export function deleteNote(note: Note): EditResult {
  return { edits: [{ kind: "delete", line: note.line, endLine: note.endLine }] };
}

/**
 * Adds a note. Attached to `target` when given, otherwise a floating note
 * (class/object) or a note spanning the diagram (sequence).
 */
export function addNote(
  insertLine: number,
  existing: Note[],
  opts: { target?: string; position?: NotePosition; text?: string; sequence?: boolean; onMessage?: boolean },
): EditResult {
  const text = opts.text ?? t("src.note");
  let lines: string[];
  if (opts.onMessage) {
    // Inserted right after a message: `note right : …` is attached to that message.
    lines = formatNote({ position: opts.position ?? "right", target: "", alias: "", text, color: "", keyword: "note", indent: "" });
  } else if (opts.target) {
    const position = opts.position ?? "right";
    lines = formatNote({ position, target: quoteName(opts.target), alias: "", text, color: "", keyword: "note", indent: "" });
  } else if (opts.sequence) {
    lines = formatNote({ position: "across", target: "", alias: "", text, color: "", keyword: "note", indent: "" });
  } else {
    const taken = new Set(existing.map((n) => n.alias));
    let i = 1;
    while (taken.has(`N${i}`)) i++;
    const alias = `N${i}`;
    lines = formatNote({ position: "floating", target: "", alias, text, color: "", keyword: "note", indent: "" });
  }
  return { edits: [{ kind: "insert", before: insertLine, lines }], select: { type: "note", line: insertLine } };
}
