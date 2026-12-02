import type { EditResult, LineEdit, Selection } from "./lineEdits";
import { localized, t } from "../i18n";
import { escapeRegExp, formatNameDecl, parseNameDecl, quoteName, renameInLine, uniqueName, unquote, type NameDecl } from "./names";
import { updateNote } from "./notes";
import { boxOf, type Fragment, type Message, type Participant, type SeqBox, type SequenceModel } from "./sequenceModel";

export type MessageStyle = "sync" | "async" | "reply" | "lost" | "bidirectional" | "dotted-async";

export const MESSAGE_STYLES: Array<{ style: MessageStyle; arrow: string; label: string }> = [
  { style: "sync", arrow: "->", get label() { return t("messageStyle.sync"); } },
  { style: "async", arrow: "->>", get label() { return t("messageStyle.async"); } },
  { style: "reply", arrow: "-->", get label() { return t("messageStyle.reply"); } },
  { style: "dotted-async", arrow: "-->>", get label() { return t("messageStyle.dotted-async"); } },
  { style: "lost", arrow: "->x", get label() { return t("messageStyle.lost"); } },
  { style: "bidirectional", arrow: "<->", get label() { return t("messageStyle.bidirectional"); } },
];

function sideName(id: string): string {
  return id === "[" || id === "]" || id === "?" ? id : quoteName(id);
}

export function formatMessage(m: Pick<Message, "from" | "to" | "arrow" | "label" | "activation" | "indent">): string {
  // External endpoints must touch the arrow: `[-> B`, `A ->]` (PlantUML rejects `[ -> B`).
  const left = m.from === "[" || m.from === "?" ? `${m.from}${m.arrow}` : `${sideName(m.from)} ${m.arrow}`;
  const right = m.to === "]" || m.to === "?" ? `${m.to}` : ` ${sideName(m.to)}`;
  let s = `${m.indent}${left}${right}`;
  if (m.activation) s += ` ${m.activation}`;
  if (m.label) s += ` : ${m.label}`;
  return s;
}

function formatParticipant(p: Participant, decl: NameDecl, kind = p.kind): string {
  return `${p.indent}${kind} ${formatNameDecl({ ...decl, brace: "" })}`;
}

export function addParticipant(model: SequenceModel, kind: string, baseName: string): EditResult {
  const base = baseName.replace(/[^\p{L}\p{N}_]/gu, "") || "Participant";
  const name = uniqueName(base, model.participants.map((p) => p.id));
  return {
    edits: [{ kind: "insert", before: model.declInsertLine, lines: [`${kind} ${quoteName(name)}`] }],
    select: { type: "participant", id: name },
  };
}

export interface ParticipantPatch {
  kind?: string;
  display?: string;
  stereotype?: string;
  color?: string;
}

export function updateParticipant(model: SequenceModel, p: Participant, patch: ParticipantPatch): EditResult {
  const decl: NameDecl = { ...p.decl };
  if (patch.stereotype !== undefined) decl.stereotype = patch.stereotype;
  if (patch.color !== undefined) decl.color = patch.color;
  if (patch.display !== undefined) {
    decl.display = patch.display;
    decl.aliased = patch.display !== decl.id;
  }
  const kind = patch.kind ?? p.kind;
  if (p.implicit) {
    // Declare it right before its first usage so the display order is kept.
    const before = Math.min(p.firstLine, model.insertLine);
    return {
      edits: [{ kind: "insert", before, lines: [formatParticipant({ ...p, indent: "" }, decl, kind)] }],
      select: { type: "participant", id: p.id },
    };
  }
  return { edits: [{ kind: "replace", line: p.line, text: formatParticipant(p, decl, kind) }], select: { type: "participant", id: p.id } };
}

export function renameParticipant(
  model: SequenceModel,
  lines: string[],
  p: Participant,
  newName: string,
  opts: { idOnly?: boolean } = {},
): EditResult {
  const name = newName.trim();
  if (!name || name === p.id) return { edits: [] };
  if (p.decl.aliased && !opts.idOnly) return updateParticipant(model, p, { display: name });
  const edits: LineEdit[] = [];
  const touched = new Set<number>();
  if (!p.implicit) {
    const decl = p.decl.aliased ? { ...p.decl, id: name } : { ...p.decl, id: name, display: name };
    edits.push({ kind: "replace", line: p.line, text: formatParticipant(p, decl) });
    touched.add(p.line);
  }
  for (const m of model.messages) {
    if (m.kind !== "message" || touched.has(m.line)) continue;
    if (m.from === p.id || m.to === p.id) {
      edits.push({
        kind: "replace",
        line: m.line,
        text: formatMessage({ ...m, from: m.from === p.id ? name : m.from, to: m.to === p.id ? name : m.to }),
      });
      touched.add(m.line);
    }
  }
  // Activation lines and notes that mention the participant.
  const re = /^\s*(activate|deactivate|destroy|note\s+(left|right|over)\s+of|note\s+over|ref\s+over)\b/i;
  for (let i = model.block.start; i <= model.block.end; i++) {
    if (!touched.has(i) && re.test(lines[i] ?? "")) {
      const next = renameInLine(lines[i], p.id, name);
      if (next !== lines[i]) edits.push({ kind: "replace", line: i, text: next });
    }
  }
  return { edits, select: { type: "participant", id: name } };
}

export function deleteParticipant(model: SequenceModel, p: Participant, lines: string[] = []): EditResult {
  const del = new Set<number>();
  const extra: LineEdit[] = [];
  if (!p.implicit) del.add(p.line);
  for (const m of model.messages) {
    if (m.kind !== "message" || (m.from !== p.id && m.to !== p.id)) continue;
    del.add(m.line);
    // A note attached to a removed message would otherwise stick to another one.
    const note = messageNote(model, lines, m);
    if (note) for (let i = note.line; i <= note.endLine; i++) del.add(i);
  }
  // Notes on the participant: removed, or the participant is dropped from "note over A, B".
  for (const n of model.notes) {
    const targets = n.target.split(",").map((t) => unquote(t.trim())).filter(Boolean);
    if (!targets.includes(p.id)) continue;
    const rest = targets.filter((t) => t !== p.id);
    if (rest.length) extra.push(...updateNote(n, { target: rest.map(quoteName).join(", ") }, { sequence: true }).edits);
    else for (let i = n.line; i <= n.endLine; i++) del.add(i);
  }
  // activate / deactivate / destroy / create lines that name the participant.
  const re = new RegExp(`^\\s*(activate|deactivate|destroy|create)\\s+("?)${escapeRegExp(p.id)}\\2\\s*(#\\S+)?\\s*$`, "i");
  for (let i = model.block.start; i <= model.block.end; i++) if (re.test(lines[i] ?? "")) del.add(i);
  return { edits: [...[...del].sort((a, b) => a - b).map((line) => ({ kind: "delete" as const, line, endLine: line })), ...extra] };
}

/** Moves a participant left/right by rewriting all declarations in display order. */
export function moveParticipant(model: SequenceModel, p: Participant, dir: -1 | 1): EditResult {
  const idx = model.participants.indexOf(p);
  const j = idx + dir;
  if (idx < 0 || j < 0 || j >= model.participants.length) return { edits: [] };
  return moveParticipantTo(model, p, j);
}

export function addMessage(model: SequenceModel, from: string, to: string, arrow = "->", afterLine?: number): EditResult {
  const before = afterLine !== undefined ? afterLine + 1 : model.insertLine;
  const label = from === to ? t("src.selfMessage") : t("src.message");
  return {
    edits: [{ kind: "insert", before, lines: [formatMessage({ from, to, arrow, label, activation: "", indent: "" })] }],
    select: { type: "message", line: before },
  };
}

export function updateMessage(m: Message, patch: Partial<Message>): EditResult {
  const next = { ...m, ...patch };
  const text = m.kind === "return" ? `${m.indent}return ${next.label}`.trimEnd() : formatMessage(next);
  return { edits: [{ kind: "replace", line: m.line, text }], select: { type: "message", line: m.line } };
}

export function deleteMessage(m: Message): EditResult {
  return { edits: [{ kind: "delete", line: m.line, endLine: m.line }] };
}

export function moveMessage(model: SequenceModel, lines: string[], m: Message, dir: -1 | 1): EditResult {
  const idx = model.messages.indexOf(m);
  const other = model.messages[idx + dir];
  if (!other) return { edits: [] };
  return {
    edits: [
      { kind: "replace", line: m.line, text: lines[other.line] },
      { kind: "replace", line: other.line, text: lines[m.line] },
    ],
    select: { type: "message", line: other.line },
  };
}

export type FragmentKind = "alt" | "opt" | "loop" | "par" | "break" | "critical" | "group";

export const FRAGMENT_LABELS: Readonly<Record<FragmentKind, string>> = localized({
  alt: "fragment.alt",
  opt: "fragment.opt",
  loop: "fragment.loop",
  par: "fragment.par",
  break: "fragment.break",
  critical: "fragment.critical",
  group: "fragment.group",
});

/** Wraps the given message lines (inclusive range) with a combined fragment. */
export function wrapInFragment(lines: string[], from: number, to: number, kind: FragmentKind, label: string): EditResult {
  const indent = /^\s*/.exec(lines[from] ?? "")?.[0] ?? "";
  const edits: LineEdit[] = [
    { kind: "insert", before: from, lines: [`${indent}${kind} ${label}`.trimEnd()] },
  ];
  for (let i = from; i <= to; i++) edits.push({ kind: "replace", line: i, text: "  " + lines[i] });
  const tail = kind === "alt" ? [`${indent}else ${t("src.else")}`, `${indent}end`] : [`${indent}end`];
  edits.push({ kind: "insert", before: to + 1, lines: tail });
  return { edits, select: { type: "message", line: from + 1 } };
}

export function insertStatement(model: SequenceModel, stmt: string[], afterLine?: number): EditResult {
  const before = afterLine !== undefined ? afterLine + 1 : model.insertLine;
  return { edits: [{ kind: "insert", before, lines: stmt }], select: { type: "line", line: before } };
}

/** A participant and the box it should be declared in (null = none). */
export interface Placement {
  p: Participant;
  box: SeqBox | null;
}

export function formatBox(b: Pick<SeqBox, "title" | "color">, indent = ""): string {
  const title = b.title ? ` "${b.title.replace(/"/g, "'")}"` : "";
  const color = b.color ? ` ${b.color.startsWith("#") ? b.color : `#${b.color}`}` : "";
  return `${indent}box${title}${color}`;
}

/**
 * Rewrites every participant declaration (and the boxes around them) at the top of
 * the diagram in the given order. Members of a box are kept together at the position
 * of its first member. Returns the edits and the new line of each written box.
 */
export function writeDeclarations(model: SequenceModel, order: Placement[]): { edits: LineEdit[]; boxLines: Map<SeqBox, number> } {
  const edits: LineEdit[] = [];
  for (const q of model.participants) if (!q.implicit) edits.push({ kind: "delete", line: q.line, endLine: q.line });
  for (const b of model.boxes) edits.push({ kind: "delete", line: b.line, endLine: b.line }, { kind: "delete", line: b.endLine, endLine: b.endLine });
  const groups: Array<{ box: SeqBox | null; members: Participant[] }> = [];
  for (const { p, box } of order) {
    const g = box && groups.find((x) => x.box === box);
    if (g) g.members.push(p);
    else groups.push({ box, members: [p] });
  }
  const out: string[] = [];
  const offsets = new Map<SeqBox, number>();
  for (const g of groups) {
    if (g.box) {
      offsets.set(g.box, out.length);
      out.push(formatBox(g.box));
    }
    for (const q of g.members) out.push(formatParticipant({ ...q, indent: g.box ? "  " : "" }, q.decl));
    if (g.box) out.push("end box");
  }
  edits.push({ kind: "insert", before: model.headerEnd, lines: out });
  const shift = edits.reduce((n, e) => (e.kind === "delete" && e.line < model.headerEnd ? n + 1 : n), 0);
  const boxLines = new Map([...offsets].map(([b, o]) => [b, model.headerEnd - shift + o]));
  return { edits, boxLines };
}

/**
 * Moves a participant to a display index by rewriting the declarations in order.
 * `box` decides the box it ends up in; by default it joins the box it is dropped
 * inside (both neighbours in the same box) or stays in its own box when next to it.
 */
export function moveParticipantTo(model: SequenceModel, p: Participant, index: number, box?: SeqBox | null): EditResult {
  const rest = model.participants.filter((q) => q !== p);
  const target = Math.max(0, Math.min(index, rest.length));
  const order = [...rest.slice(0, target), p, ...rest.slice(target)];
  const current = boxOf(model, p);
  let next: SeqBox | null;
  if (box !== undefined) next = box;
  else {
    const left = rest[target - 1] ? boxOf(model, rest[target - 1]) : null;
    const right = rest[target] ? boxOf(model, rest[target]) : null;
    next = left && left === right ? left : current && (current === left || current === right) ? current : null;
  }
  if (next === current && order.every((q, i) => q === model.participants[i])) return { edits: [] };
  const { edits } = writeDeclarations(
    model,
    order.map((q) => ({ p: q, box: q === p ? next : boxOf(model, q) })),
  );
  return { edits, select: { type: "participant", id: p.id } };
}

/**
 * Adds a participant at display position `index` (e.g. where it was dropped).
 * `box` decides its box; by default it joins the box both neighbours are in.
 */
export function addParticipantAt(model: SequenceModel, kind: string, baseName: string, index: number, box?: SeqBox | null): EditResult {
  const base = baseName.replace(/[^\p{L}\p{N}_]/gu, "") || "Participant";
  const name = uniqueName(base, model.participants.map((p) => p.id));
  const target = Math.max(0, Math.min(index, model.participants.length));
  if (target >= model.participants.length && box === undefined) return addParticipant(model, kind, baseName);
  const p: Participant = { id: name, display: name, kind, decl: parseNameDecl(quoteName(name)), line: -1, firstLine: -1, implicit: false, indent: "" };
  const order = [...model.participants.slice(0, target), p, ...model.participants.slice(target)];
  let next: SeqBox | null;
  if (box !== undefined) next = box;
  else {
    const left = order[target - 1] ? boxOf(model, order[target - 1]) : null;
    const right = order[target + 1] ? boxOf(model, order[target + 1]) : null;
    next = left && left === right ? left : null;
  }
  const { edits } = writeDeclarations(
    model,
    order.map((q) => ({ p: q, box: q === p ? next : boxOf(model, q) })),
  );
  return { edits, select: { type: "participant", id: name } };
}

/** Moves a message so that it becomes the `index`-th message (0-based, among the others). */
export function moveMessageTo(model: SequenceModel, lines: string[], m: Message, index: number): EditResult {
  const rest = model.messages.filter((x) => x !== m);
  const target = Math.max(0, Math.min(index, rest.length));
  const current = model.messages.indexOf(m);
  if (target === current) return { edits: [] };
  // Insert right after the message that ends up above (keeps it inside the same
  // fragment as that message); only the first position goes before the next one.
  const anchor = target === 0 ? rest[0] : rest[target - 1];
  if (!anchor) return { edits: [] };
  const before = target === 0 ? anchor.line : anchor.line + 1;
  const indent = /^\s*/.exec(lines[anchor.line] ?? "")?.[0] ?? "";
  const text = indent + (lines[m.line] ?? "").trimStart();
  // Line number of the moved message in the resulting document.
  const newLine = before > m.line ? before - 1 : before;
  return {
    edits: [
      { kind: "delete", line: m.line, endLine: m.line },
      { kind: "insert", before, lines: [text] },
    ],
    select: { type: "message", line: newLine },
  };
}

/** Sets the color of a sequence arrow: `->` becomes `-[#red]>`. */
export function setSeqArrowColor(arrow: string, color: string): string {
  const plain = arrow.replace(/\[[^\]]*\]/, "");
  const c = color.trim();
  if (!c) return plain;
  const i = plain.indexOf("-");
  if (i < 0) return plain;
  return `${plain.slice(0, i + 1)}[${c.startsWith("#") ? c : "#" + c}]${plain.slice(i + 1)}`;
}

/**
 * Where a message goes among `others` (messages sorted top to bottom):
 * after `others[index - 1]` or, when `before` is set, right before `others[index]`.
 * The choice matters next to fragments (`alt`/`loop`/...): "after" stays in the
 * fragment of the message above, "before" joins the one below.
 */
export interface MessageSlot {
  index: number;
  before: boolean;
}

/** Picks a slot from the vertical position `y` and the arrow positions of `others`. */
export function slotFromY(ys: number[], y: number): MessageSlot {
  let index = 0;
  while (index < ys.length && ys[index] < y) index++;
  if (index === 0) return { index: 0, before: true };
  if (index === ys.length) return { index, before: false };
  const prev = ys[index - 1];
  const next = ys[index];
  return { index, before: y - prev > next - y };
}

/** Line before which a statement is inserted for a slot. */
export function slotInsertLine(model: SequenceModel, others: Message[], slot: MessageSlot, lines?: string[]): number {
  if (!others.length) return model.insertLine;
  if (slot.before && others[slot.index]) return others[slot.index].line;
  const above = others[slot.index - 1];
  if (!above) return others[0].line;
  return afterMessageExtras(model, above.line, lines);
}

/**
 * First line after a message and the lines that belong to it: `activate` /
 * `deactivate` / `destroy` and a note attached to the message (`note right : …`).
 */
function afterMessageExtras(model: SequenceModel, messageLine: number, lines?: string[]): number {
  let i = messageLine + 1;
  for (;;) {
    const note = model.notes.find((n) => n.line === i && !n.target && (n.position === "left" || n.position === "right"));
    if (note) {
      i = note.endLine + 1;
      continue;
    }
    if (lines && /^\s*(activate|deactivate|destroy)\b/i.test(lines[i] ?? "")) {
      i++;
      continue;
    }
    return i;
  }
}

/** Adds a message at a slot (e.g. where the user drew it). */
export function addMessageAt(model: SequenceModel, from: string, to: string, arrow: string, slot: MessageSlot, lines: string[]): EditResult {
  const others = model.messages;
  const before = slotInsertLine(model, others, slot, lines);
  const neighbour = slot.before ? others[slot.index] : others[slot.index - 1];
  const indent = neighbour ? /^\s*/.exec(lines[neighbour.line] ?? "")?.[0] ?? "" : "";
  const label = from === to ? t("src.selfMessage") : t("src.message");
  return {
    edits: [{ kind: "insert", before, lines: [formatMessage({ from, to, arrow, label, activation: "", indent })] }],
    select: { type: "message", line: before },
  };
}

/** Moves a message to a slot among the other messages. */
export function moveMessageToSlot(model: SequenceModel, lines: string[], m: Message, slot: MessageSlot): EditResult {
  const others = model.messages.filter((x) => x !== m);
  // Dropped at the top while already being the first message: nothing to do.
  if (slot.index === 0 && model.messages.indexOf(m) === 0) return { edits: [] };
  const before = slotInsertLine(model, others, slot, lines);
  if (before === m.line || before === m.line + 1) return { edits: [] };
  const neighbour = slot.before ? others[slot.index] : others[slot.index - 1];
  const indent = neighbour ? /^\s*/.exec(lines[neighbour.line] ?? "")?.[0] ?? "" : "";
  const text = indent + (lines[m.line] ?? "").trimStart();
  const newLine = before > m.line ? before - 1 : before;
  return {
    edits: [
      { kind: "delete", line: m.line, endLine: m.line },
      { kind: "insert", before, lines: [text] },
    ],
    select: { type: "message", line: newLine },
  };
}

/** Moves several messages together (in their order) to a slot among the other messages. */
export function moveMessagesToSlot(model: SequenceModel, lines: string[], ms: Message[], slot: MessageSlot): EditResult & { selectAll: Selection[] } {
  const moving = [...ms].sort((a, b) => a.line - b.line);
  const set = new Set(moving);
  const others = model.messages.filter((x) => !set.has(x));
  const before = slotInsertLine(model, others, slot, lines);
  const neighbour = slot.before ? others[slot.index] : others[slot.index - 1];
  const indent = neighbour ? /^\s*/.exec(lines[neighbour.line] ?? "")?.[0] ?? "" : /^\s*/.exec(lines[moving[0].line] ?? "")?.[0] ?? "";
  const first = before - moving.filter((m) => m.line < before).length;
  // Already there (a contiguous block dropped onto itself).
  const contiguous = moving.every((m, i) => i === 0 || m.line === moving[i - 1].line + 1);
  if (contiguous && first === moving[0].line) return { edits: [], selectAll: [] };
  const selectAll: Selection[] = moving.map((_, i) => ({ type: "message", line: first + i }));
  return {
    edits: [
      ...moving.map((m): LineEdit => ({ kind: "delete", line: m.line, endLine: m.line })),
      { kind: "insert", before, lines: moving.map((m) => indent + (lines[m.line] ?? "").trimStart()) },
    ],
    select: selectAll[selectAll.length - 1],
    selectAll,
  };
}

/** Moves several participants together (in their display order) to position `index` among the others. */
export function moveParticipantsTo(model: SequenceModel, ps: Participant[], index: number, box?: SeqBox | null): EditResult {
  const moving = model.participants.filter((p) => ps.includes(p));
  const rest = model.participants.filter((p) => !ps.includes(p));
  const target = Math.max(0, Math.min(index, rest.length));
  const order = [...rest.slice(0, target), ...moving, ...rest.slice(target)];
  if (box === undefined && order.every((q, i) => q === model.participants[i])) return { edits: [] };
  const { edits } = writeDeclarations(
    model,
    order.map((q) => ({ p: q, box: moving.includes(q) && box !== undefined ? box : boxOf(model, q) })),
  );
  return { edits, select: { type: "participant", id: moving[moving.length - 1].id } };
}

/**
 * Expands a line range so it never cuts a fragment (`alt ... end`) in half:
 * a fragment that starts or ends inside the range is included completely.
 */
export function fragmentSafeRange(model: SequenceModel, from: number, to: number): [number, number] {
  let [a, b] = [from, to];
  for (let changed = true; changed; ) {
    changed = false;
    for (const f of model.fragments) {
      const startIn = f.line >= a && f.line <= b;
      const endIn = f.endLine >= a && f.endLine <= b;
      if (startIn !== endIn) {
        const na = Math.min(a, f.line);
        const nb = Math.max(b, f.endLine);
        if (na !== a || nb !== b) {
          [a, b] = [na, nb];
          changed = true;
        }
      }
    }
  }
  return [a, b];
}

/** Wraps several messages (from the first to the last selected) in a combined fragment. */
export function wrapMessages(model: SequenceModel, lines: string[], messageLines: number[], kind: FragmentKind, label: string): EditResult {
  if (!messageLines.length) return { edits: [] };
  const [from, to] = fragmentSafeRange(model, Math.min(...messageLines), Math.max(...messageLines));
  return wrapInFragment(lines, from, to, kind, label);
}

/** A new combined fragment around one message (alt / par get a second branch). */
export function fragmentSkeleton(kind: FragmentKind, a: string, b: string): string[] {
  if (kind === "alt" || kind === "par") {
    return [`${kind} ${t("src.condition")}`, `  ${a} -> ${b} : ${t("src.fragmentStep1")}`, `else ${t("src.else")}`, `  ${a} -> ${b} : ${t("src.fragmentStep2")}`, "end"];
  }
  return [`${kind} ${kind === "loop" ? t("src.loopCondition") : t("src.condition")}`, `  ${a} -> ${b} : ${t("src.fragmentStep")}`, "end"];
}

/** Default label written after the fragment keyword (in the UI language). */
export const FRAGMENT_DEFAULT_LABEL: Readonly<Record<FragmentKind, string>> = localized({
  alt: "src.condition",
  opt: "src.condition",
  loop: "src.loopCondition",
  par: "",
  break: "src.condition",
  critical: "",
  group: "src.group",
});

/**
 * Removes a fragment's frame (`loop`/`alt`/... , its `else` lines and `end`)
 * while keeping everything inside; the content is de-indented one level.
 */
export function unwrapFragment(lines: string[], f: Fragment): EditResult {
  const frame = new Set([f.line, f.endLine, ...f.elses.map((e) => e.line)]);
  const edits: LineEdit[] = [];
  for (const line of frame) edits.push({ kind: "delete", line, endLine: line });
  const inner = f.indent + "  ";
  for (let i = f.line + 1; i < f.endLine; i++) {
    if (frame.has(i)) continue;
    const text = lines[i] ?? "";
    if (text.startsWith(inner)) edits.push({ kind: "replace", line: i, text: f.indent + text.slice(inner.length) });
  }
  return { edits };
}

export function updateFragment(f: Fragment, patch: { keyword?: string; label?: string }): EditResult {
  const keyword = patch.keyword ?? f.keyword;
  const label = patch.label ?? f.label;
  const edits: LineEdit[] = [{ kind: "replace", line: f.line, text: `${f.indent}${keyword} ${label}`.trimEnd() }];
  // Only alt/par have `else` branches: switching to another kind drops the `else` lines
  // (the messages of every branch stay).
  if (keyword !== "alt" && keyword !== "par") for (const e of f.elses) edits.push({ kind: "delete", line: e.line, endLine: e.line });
  return { edits, select: { type: "fragment", line: f.line } };
}

/** Adds an `else` branch at the end of an alt/par fragment. */
export function addElse(f: Fragment, label = t("src.else")): EditResult {
  return { edits: [{ kind: "insert", before: f.endLine, lines: [`${f.indent}else ${label}`.trimEnd()] }], select: { type: "fragment", line: f.line } };
}

/** The note attached to a message (`note right : …` right after it, activation lines aside). */
export function messageNote(model: SequenceModel, lines: string[], m: Message) {
  let i = m.line + 1;
  while (/^\s*(activate|deactivate|destroy)\b/i.test(lines[i] ?? "")) i++;
  return model.notes.find((n) => n.line === i && !n.target && (n.position === "left" || n.position === "right"));
}
