import { blockHeaderEnd, blockInsertLine, type Block } from "./blocks";
import { localized } from "../i18n";
import { parseNameDecl, type NameDecl } from "./names";
import { parseNotes, type Note } from "./notes";

export const PARTICIPANT_KINDS = [
  "participant",
  "actor",
  "boundary",
  "control",
  "entity",
  "database",
  "collections",
  "queue",
] as const;

export const PARTICIPANT_LABELS: Readonly<Record<string, string>> = localized({
  participant: "participantKind.participant",
  actor: "participantKind.actor",
  boundary: "participantKind.boundary",
  control: "participantKind.control",
  entity: "participantKind.entity",
  database: "participantKind.database",
  collections: "participantKind.collections",
  queue: "participantKind.queue",
});

export interface Participant {
  id: string;
  display: string;
  kind: string;
  decl: NameDecl;
  /** Declaration line, or first usage line for implicit participants. */
  line: number;
  /** First appearance (declaration or usage); defines the display order. */
  firstLine: number;
  implicit: boolean;
  indent: string;
}

export interface Message {
  from: string;
  to: string;
  arrow: string;
  label: string;
  /** `++`, `--`, `**`, `!!` activation shorthand. */
  activation: string;
  line: number;
  kind: "message" | "return";
  indent: string;
}

export interface Fragment {
  keyword: string;
  label: string;
  line: number;
  endLine: number;
  /** `else` lines that belong directly to this fragment. */
  elses: Array<{ line: number; label: string }>;
  indent: string;
}

/** `box "title" #color … end box`: groups participants (e.g. by package / layer). */
export interface SeqBox {
  title: string;
  color: string;
  line: number;
  /** Line of `end box`. */
  endLine: number;
  indent: string;
  /** Line of the enclosing box, if nested. */
  parent: number | null;
}

export interface SequenceModel {
  type: "sequence";
  participants: Participant[];
  messages: Message[];
  fragments: Fragment[];
  boxes: SeqBox[];
  notes: Note[];
  block: Block;
  insertLine: number;
  headerEnd: number;
  /** Line after the last participant declaration (or headerEnd). */
  declInsertLine: number;
}

const DECL_RE = new RegExp(`^(\\s*)(?:create\\s+)?(${PARTICIPANT_KINDS.join("|")})\\s+(.+?)\\s*$`, "i");
const SIDE = String.raw`(?:"([^"]+)"|([\p{L}\p{N}_.$@]+)|(\[|\]|\?))`;
const SEQ_ARROW = String.raw`([ox]?(?:<<?|\\\\?|\/\/?)?-(?:\[[^\]]*\])?-?(?:>>?|\\\\?|\/\/?)?[ox]?)`;
export const MESSAGE_RE = new RegExp(
  String.raw`^(\s*)${SIDE}\s*${SEQ_ARROW}\s*${SIDE}\s*(\+\+|--|\*\*|!!)?\s*(?::\s?(.*))?$`,
  "u",
);
const FRAGMENT_RE = /^\s*(alt|opt|loop|par|break|critical|group)\b\s*(.*)$/i;
const BOX_RE = /^(\s*)box\b\s*(.*?)\s*$/i;

/** `"title" #color`, `title #color`, `#color` or nothing. */
export function parseBoxLabel(rest: string): { title: string; color: string } {
  let s = rest.trim();
  let color = "";
  const c = /(^|\s)(#[^\s"]+)\s*$/.exec(s);
  if (c) {
    color = c[2];
    s = s.slice(0, c.index).trim();
  }
  return { title: s.startsWith('"') && s.endsWith('"') && s.length >= 2 ? s.slice(1, -1) : s, color };
}

/** Box a participant is declared in (innermost), or null. */
export function boxOf(model: SequenceModel, p: Participant): SeqBox | null {
  if (p.implicit) return null;
  let best: SeqBox | null = null;
  for (const b of model.boxes) if (p.line > b.line && p.line < b.endLine && (!best || b.line > best.line)) best = b;
  return best;
}

/** Boxes PlantUML actually draws (the ones with at least one participant), in source order. */
export function drawnBoxes(model: SequenceModel): SeqBox[] {
  return model.boxes.filter((b) => model.participants.some((p) => !p.implicit && p.line > b.line && p.line < b.endLine));
}

export function parseSequenceModel(text: string, block: Block): SequenceModel {
  const lines = text.split("\n");
  const participants: Participant[] = [];
  const byId = new Map<string, Participant>();
  const messages: Message[] = [];
  const fragments: Fragment[] = [];
  const openFragments: Fragment[] = [];
  const boxes: SeqBox[] = [];
  const openBoxes: SeqBox[] = [];

  const first = block.bare ? block.start : block.start + 1;
  const last = blockInsertLine(block, lines);
  const headerEnd = blockHeaderEnd(block, lines);
  let declInsertLine = headerEnd;

  const touch = (id: string, line: number) => {
    if (!id || id === "[" || id === "]" || id === "?" || byId.has(id)) return;
    const p: Participant = {
      id,
      display: id,
      kind: "participant",
      decl: parseNameDecl(id),
      line,
      firstLine: line,
      implicit: true,
      indent: "",
    };
    participants.push(p);
    byId.set(id, p);
  };

  for (let i = first; i < last; i++) {
    const raw = lines[i];
    const t = raw.trim();
    if (!t || t.startsWith("'")) continue;
    if (t.startsWith("/'")) {
      while (i < last && !lines[i].includes("'/")) i++;
      continue;
    }
    // Multi-line notes / refs / styles.
    if (/^(note|hnote|rnote)\b/i.test(t) && !/:/.test(t)) {
      while (i < last && !/^\s*end\s*(note|hnote|rnote)\b/i.test(lines[i])) i++;
      continue;
    }
    if (/^ref\s+over\b/i.test(t) && !/:/.test(t)) {
      while (i < last && !/^\s*end\s*ref\b/i.test(lines[i])) i++;
      continue;
    }
    if (/^<style>/i.test(t)) {
      while (i < last && !/^\s*<\/style>/i.test(lines[i])) i++;
      continue;
    }
    if (/^skinparam\b.*\{\s*$/i.test(t)) {
      while (i < last && !/^\s*\}/.test(lines[i])) i++;
      continue;
    }

    const box = BOX_RE.exec(raw);
    if (box && !MESSAGE_RE.test(raw)) {
      const b: SeqBox = { ...parseBoxLabel(box[2]), line: i, endLine: -1, indent: box[1], parent: openBoxes[openBoxes.length - 1]?.line ?? null };
      openBoxes.push(b);
      boxes.push(b);
      continue;
    }
    if (/^end\s*box\b/i.test(t)) {
      const b = openBoxes.pop();
      if (b) b.endLine = i;
      continue;
    }

    const decl = DECL_RE.exec(raw);
    if (decl) {
      const nd = parseNameDecl(decl[3]);
      const existing = byId.get(nd.id);
      const p: Participant = {
        id: nd.id,
        display: nd.display,
        kind: decl[2].toLowerCase(),
        decl: nd,
        line: i,
        firstLine: i,
        implicit: false,
        indent: decl[1],
      };
      if (existing) {
        if (existing.implicit) Object.assign(existing, p, { firstLine: existing.firstLine });
      } else {
        participants.push(p);
        byId.set(p.id, p);
      }
      declInsertLine = i + 1;
      continue;
    }

    const frag = FRAGMENT_RE.exec(raw);
    if (frag) {
      const f: Fragment = { keyword: frag[1].toLowerCase(), label: frag[2], line: i, endLine: i, elses: [], indent: /^\s*/.exec(raw)?.[0] ?? "" };
      openFragments.push(f);
      fragments.push(f);
      continue;
    }
    const elseMatch = /^\s*else\b\s*(.*)$/i.exec(raw);
    if (elseMatch) {
      openFragments[openFragments.length - 1]?.elses.push({ line: i, label: elseMatch[1] });
      continue;
    }
    if (/^end\b/i.test(t) && !/^end\s*(note|ref|legend)/i.test(t)) {
      const f = openFragments.pop();
      if (f) f.endLine = i;
      continue;
    }

    const ret = /^(\s*)return\b\s*(.*)$/i.exec(raw);
    if (ret) {
      messages.push({ from: "", to: "", arrow: "-->", label: ret[2], activation: "", line: i, kind: "return", indent: ret[1] });
      continue;
    }

    const m = MESSAGE_RE.exec(raw);
    if (m && m[5].includes("-")) {
      const from = m[2] ?? m[3] ?? m[4];
      const to = m[6] ?? m[7] ?? m[8];
      touch(from, i);
      touch(to, i);
      messages.push({
        from,
        to,
        arrow: m[5],
        label: (m[10] ?? "").trim(),
        activation: m[9] ?? "",
        line: i,
        kind: "message",
        indent: m[1],
      });
    }
  }

  // Display order follows the first appearance in the source.
  participants.sort((a, b) => a.firstLine - b.firstLine);

  return {
    type: "sequence",
    participants,
    messages,
    fragments,
    boxes: boxes.filter((b) => b.endLine >= 0),
    notes: parseNotes(lines, block),
    block,
    insertLine: last,
    headerEnd,
    declInsertLine,
  };
}
