import type { ClassModel, Entity, Member, Relation } from "./classModel";
import type { EditResult, LineEdit } from "./lineEdits";
import { localized, t } from "../i18n";
import { formatNameDecl, quoteName, renameInLine, uniqueName, unquote, type NameDecl } from "./names";

// ---------------------------------------------------------------- relations

export type RelationType =
  | "association"
  | "directed"
  | "inheritance"
  | "realization"
  | "dependency"
  | "aggregation"
  | "composition";

export const RELATION_LABELS: Readonly<Record<RelationType, string>> = localized({
  association: "relation.association",
  directed: "relation.directed",
  inheritance: "relation.inheritance",
  realization: "relation.realization",
  dependency: "relation.dependency",
  aggregation: "relation.aggregation",
  composition: "relation.composition",
});

/** Heads written on the *right* (`A --|> B`) and on the *left* (`B <|-- A`). */
const RIGHT: Record<RelationType, [string, string]> = {
  association: ["-", ""],
  directed: ["-", ">"],
  inheritance: ["-", "|>"],
  realization: [".", "|>"],
  dependency: [".", ">"],
  aggregation: ["-", "o"],
  composition: ["-", "*"],
};
const LEFT_HEAD: Record<RelationType, string> = {
  association: "",
  directed: "<",
  inheritance: "<|",
  realization: "<|",
  dependency: "<",
  aggregation: "o",
  composition: "*",
};

const LEFT_HEADS = ["<|", "<", "*", "o", "#", "x", "}", "+", "^"];
const RIGHT_HEADS = ["|>", ">", "*", "o", "#", "x", "{", "+", "^"];

export interface ArrowParts {
  left: string;
  body: string;
  right: string;
}

export function splitArrow(arrow: string): ArrowParts {
  let s = arrow;
  let left = "";
  let right = "";
  for (const h of LEFT_HEADS) {
    if (s.startsWith(h) && /[-.]/.test(s[h.length] ?? "")) {
      left = h;
      s = s.slice(h.length);
      break;
    }
  }
  for (const h of RIGHT_HEADS) {
    if (s.endsWith(h) && /[-.\]]/.test(s[s.length - h.length - 1] ?? "")) {
      right = h;
      s = s.slice(0, s.length - h.length);
      break;
    }
  }
  return { left, body: s, right };
}

export function relationType(arrow: string): RelationType {
  const { left, body, right } = splitArrow(arrow);
  const dotted = body.replace(/\[[^\]]*\]/g, "").includes(".");
  const heads = left + right;
  if (heads.includes("|>") || heads.includes("<|")) return dotted ? "realization" : "inheritance";
  if (heads.includes("*")) return "composition";
  if (heads.includes("o")) return "aggregation";
  if (heads.includes(">") || heads.includes("<")) return dotted ? "dependency" : "directed";
  return "association";
}

/** True when the arrow points from the right-hand name to the left-hand one. */
export function isLeftHeaded(arrow: string): boolean {
  const { left, right } = splitArrow(arrow);
  return !!left && !right;
}

function restyleBody(body: string, dotted: boolean): string {
  // Swap line characters outside of `[...]` style brackets.
  return body.replace(/(\[[^\]]*\])|[-.]/g, (_m: string, br: string | undefined) => br ?? (dotted ? "." : "-"));
}

export function arrowFor(type: RelationType, opts: { leftHeaded?: boolean; body?: string } = {}): string {
  const [line, rightHead] = RIGHT[type];
  const dotted = line === ".";
  const body = opts.body ? restyleBody(opts.body, dotted) : dotted ? ".." : "--";
  if (opts.leftHeaded) return LEFT_HEAD[type] + body;
  return body + rightHead;
}

/** Default arrow for a relation created by connecting `from` → `to`. */
export function defaultArrow(type: RelationType): string {
  // "whole o-- part" / "whole *-- part" reads naturally with the head on the left.
  if (type === "aggregation" || type === "composition") return arrowFor(type, { leftHeaded: true });
  return arrowFor(type);
}

export function setArrowColor(arrow: string, color: string): string {
  const { left, body, right } = splitArrow(arrow);
  const plain = body.replace(/\[[^\]]*\]/g, "");
  const ch = plain.includes(".") ? "." : "-";
  const c = color.trim();
  const mid = c ? `${ch}[${c.startsWith("#") ? c : "#" + c}]${ch}` : `${ch}${ch}`;
  // Keep direction keywords (up/down/left/right) if present.
  const dir = /(up|down|left|right)/.exec(plain)?.[1];
  return left + (dir ? `${ch}${dir}${mid.slice(1)}` : mid) + right;
}

export function arrowColor(arrow: string): string {
  return /\[(#[^\],;]+)/.exec(arrow)?.[1] ?? "";
}

export function formatRelation(r: Pick<Relation, "from" | "to" | "arrow" | "fromCard" | "toCard" | "label" | "indent">): string {
  let s = r.indent + quoteName(r.from);
  if (r.fromCard) s += ` "${r.fromCard}"`;
  s += ` ${r.arrow} `;
  if (r.toCard) s += `"${r.toCard}" `;
  s += quoteName(r.to);
  if (r.label) s += ` : ${r.label}`;
  return s;
}

export function updateRelation(rel: Relation, patch: Partial<Relation>): EditResult {
  const next = { ...rel, ...patch };
  return { edits: [{ kind: "replace", line: rel.line, text: formatRelation(next) }], select: { type: "relation", line: rel.line } };
}

export function setRelationType(rel: Relation, type: RelationType): EditResult {
  const { body } = splitArrow(rel.arrow);
  const leftHeaded = isLeftHeaded(rel.arrow) || (relationType(rel.arrow) === "association" && (type === "aggregation" || type === "composition"));
  return updateRelation(rel, { arrow: arrowFor(type, { leftHeaded, body }) });
}

export function reverseRelation(rel: Relation): EditResult {
  return updateRelation(rel, { from: rel.to, to: rel.from, fromCard: rel.toCard, toCard: rel.fromCard });
}

export function addRelation(model: ClassModel, from: string, to: string, type: RelationType): EditResult {
  const line = formatRelation({ from, to, arrow: defaultArrow(type), fromCard: "", toCard: "", label: "", indent: "" });
  return {
    edits: [{ kind: "insert", before: model.insertLine, lines: [line] }],
    select: { type: "relation", line: model.insertLine },
  };
}

export function deleteRelation(rel: Relation): EditResult {
  return { edits: [{ kind: "delete", line: rel.line, endLine: rel.line }] };
}

// ---------------------------------------------------------------- entities

export const CLASS_KINDS: Array<{ kind: string; keyword: string; label: string }> = [
  { kind: "class", keyword: "class", get label() { return t("entityKind.class"); } },
  { kind: "abstract", keyword: "abstract class", get label() { return t("entityKind.abstract"); } },
  { kind: "interface", keyword: "interface", get label() { return t("entityKind.interface"); } },
  { kind: "enum", keyword: "enum", get label() { return t("entityKind.enum"); } },
  { kind: "annotation", keyword: "annotation", get label() { return t("entityKind.annotation"); } },
  { kind: "entity", keyword: "entity", get label() { return t("entityKind.entity"); } },
  { kind: "struct", keyword: "struct", get label() { return t("entityKind.struct"); } },
  { kind: "record", keyword: "record", get label() { return t("entityKind.record"); } },
  { kind: "exception", keyword: "exception", get label() { return t("entityKind.exception"); } },
];

export const OBJECT_KINDS: Array<{ kind: string; keyword: string; label: string }> = [
  { kind: "object", keyword: "object", get label() { return t("entityKind.object"); } },
  { kind: "map", keyword: "map", get label() { return t("entityKind.map"); } },
];

function declText(e: Entity, decl: NameDecl, keyword = e.keyword): string {
  return `${e.indent}${keyword} ${formatNameDecl(decl)}`;
}

export function addEntity(model: ClassModel, keyword: string, baseName: string): EditResult {
  const name = uniqueName(baseName, model.entities.map((e) => e.id));
  const lines = [`${keyword} ${quoteName(name)} {`, `}`];
  // An object may be bare; a map needs at least one entry to be valid PlantUML.
  if (keyword === "object") lines.splice(0, 2, `object ${quoteName(name)}`);
  if (keyword === "map") lines.splice(1, 0, `  ${t("src.mapEntry")}`);
  return {
    edits: [{ kind: "insert", before: model.insertLine, lines }],
    select: { type: "entity", id: name },
  };
}

/** Writes an implicit entity's declaration if needed, returning edits that make `e` explicit. */
function materialise(model: ClassModel, decl: NameDecl, keyword: string): LineEdit[] {
  return [{ kind: "insert", before: model.headerEnd, lines: [`${keyword} ${formatNameDecl({ ...decl, brace: "" })}`] }];
}

export interface EntityPatch {
  keyword?: string;
  display?: string;
  stereotype?: string;
  color?: string;
}

export function updateEntity(model: ClassModel, e: Entity, patch: EntityPatch): EditResult {
  const decl: NameDecl = { ...e.decl };
  if (patch.stereotype !== undefined) decl.stereotype = patch.stereotype;
  if (patch.color !== undefined) decl.color = patch.color;
  if (patch.display !== undefined && patch.display !== e.display) {
    decl.display = patch.display;
    decl.aliased = patch.display !== decl.id;
  }
  const keyword = patch.keyword ?? e.keyword;
  if (e.implicit) return { edits: materialise(model, decl, keyword), select: { type: "entity", id: e.id } };
  const edits: LineEdit[] = [];
  const toMap = keyword.toLowerCase() === "map" && e.kind !== "map";
  const fromMap = e.kind === "map" && keyword.toLowerCase() !== "map";
  if (toMap) {
    // object fields `a = b` become map entries `a => b`; a map needs at least one entry.
    for (const m of e.members) edits.push({ kind: "replace", line: m.line, text: memberAsMapEntry(m.text, e.indent) });
    if (!e.hasBody) {
      decl.brace = "{";
      edits.push({ kind: "insert", before: e.line + 1, lines: [`${e.indent}  ${t("src.mapEntry")}`, `${e.indent}}`] });
    }
  } else if (fromMap) {
    for (const m of e.members) edits.push({ kind: "replace", line: m.line, text: `${e.indent}  ${m.text.replace(/\s*=>\s*/, " = ")}` });
  }
  edits.unshift({ kind: "replace", line: e.line, text: declText(e, decl, keyword) });
  return { edits, select: { type: "entity", id: e.id } };
}

function memberAsMapEntry(text: string, indent: string): string {
  const t = text.trim();
  const m = /^(.*?)\s*=\s*(.*)$/.exec(t);
  if (m && !t.includes("=>")) return `${indent}  ${m[1]} => ${m[2]}`;
  if (t.includes("=>")) return `${indent}  ${t}`;
  // A class-like member without a value: keep its text as the key.
  return `${indent}  ${t.replace(/^[+\-#~]\s*/, "")} => `;
}

/** Renames the identifier used by relations (and the shown name when not aliased). */
export function renameEntity(model: ClassModel, lines: string[], e: Entity, newName: string, opts: { idOnly?: boolean } = {}): EditResult {
  const name = newName.trim();
  if (!name || name === e.id) return { edits: [] };
  if (e.decl.aliased && !opts.idOnly) {
    // Keep the alias, change only the label.
    return updateEntity(model, e, { display: name });
  }
  const edits: LineEdit[] = [];
  const touched = new Set<number>();
  if (!e.implicit) {
    const decl: NameDecl = e.decl.aliased ? { ...e.decl, id: name } : { ...e.decl, id: name, display: name };
    edits.push({ kind: "replace", line: e.line, text: declText(e, decl) });
    touched.add(e.line);
  }
  for (const r of model.relations) {
    if ((r.from === e.id || r.to === e.id) && !touched.has(r.line)) {
      edits.push({
        kind: "replace",
        line: r.line,
        text: formatRelation({ ...r, from: r.from === e.id ? name : r.from, to: r.to === e.id ? name : r.to }),
      });
      touched.add(r.line);
    }
  }
  for (const m of e.extMembers) {
    if (!touched.has(m.line)) {
      edits.push({ kind: "replace", line: m.line, text: renameInLine(lines[m.line], e.id, name) });
      touched.add(m.line);
    }
  }
  return { edits, select: { type: "entity", id: name } };
}

export function deleteEntity(model: ClassModel, e: Entity): EditResult {
  const edits: LineEdit[] = [];
  const del = new Set<number>();
  if (!e.implicit) for (let i = e.line; i <= e.endLine; i++) del.add(i);
  for (const m of e.extMembers) del.add(m.line);
  for (const r of model.relations) if (r.from === e.id || r.to === e.id) del.add(r.line);
  // Notes attached to the element would otherwise refer to an unknown element (PlantUML error).
  for (const n of model.notes) {
    if (unquote(n.target) === e.id) for (let i = n.line; i <= n.endLine; i++) del.add(i);
  }
  for (const line of [...del].sort((a, b) => a - b)) edits.push({ kind: "delete", line, endLine: line });
  return { edits };
}

// ---------------------------------------------------------------- members

export function addMember(model: ClassModel, e: Entity, text: string): EditResult {
  const memberIndent = e.indent + "  ";
  if (e.implicit) {
    const decl = { ...e.decl, brace: "{" as const };
    return {
      edits: [{ kind: "insert", before: model.headerEnd, lines: [`${e.keyword} ${formatNameDecl(decl)}`, `  ${text}`, "}"] }],
      select: { type: "entity", id: e.id },
    };
  }
  if (e.hasBody) {
    return {
      edits: [{ kind: "insert", before: e.endLine, lines: [memberIndent + text] }],
      select: { type: "entity", id: e.id },
    };
  }
  // No body or inline body: rewrite as a multi-line body.
  const inlineMatch = /\{(.*)\}\s*$/.exec(e.decl.extra);
  const inner = inlineMatch?.[1].trim() ?? "";
  const decl: NameDecl = { ...e.decl, extra: e.decl.extra.replace(/\{.*\}\s*$/, "").trim(), brace: "{" };
  const body = [inner, text].filter((s) => !!s).map((s) => memberIndent + s);
  return {
    edits: [
      { kind: "replace", line: e.line, text: declText(e, decl) },
      { kind: "insert", before: e.line + 1, lines: [...body, e.indent + "}"] },
    ],
    select: { type: "entity", id: e.id },
  };
}

export function updateMember(lines: string[], e: Entity, m: Member, text: string): EditResult {
  const raw = lines[m.line];
  const indent = /^\s*/.exec(raw)?.[0] ?? "";
  const isExt = e.extMembers.includes(m);
  const out = isExt ? raw.replace(/:\s*.*$/, `: ${text}`) : indent + text;
  return { edits: [{ kind: "replace", line: m.line, text: out }], select: { type: "entity", id: e.id } };
}

export function deleteMember(e: Entity, m: Member): EditResult {
  return { edits: [{ kind: "delete", line: m.line, endLine: m.line }], select: { type: "entity", id: e.id } };
}

export function moveMember(lines: string[], e: Entity, m: Member, dir: -1 | 1): EditResult {
  const list = e.members.includes(m) ? e.members : e.extMembers;
  const idx = list.indexOf(m);
  const other = list[idx + dir];
  if (!other) return { edits: [] };
  return {
    edits: [
      { kind: "replace", line: m.line, text: lines[other.line] },
      { kind: "replace", line: other.line, text: lines[m.line] },
    ],
    select: { type: "entity", id: e.id },
  };
}

/** Classifies a member line for display. */
export function memberKind(text: string): "method" | "field" | "separator" {
  const t = text.replace(/\{(static|abstract|classifier|field|method)\}/gi, "").trim();
  if (/^(--|\.\.|==|__)/.test(t)) return "separator";
  if (/\(.*\)/.test(t) || /\{method\}/i.test(text)) return "method";
  return "field";
}

/** Moves a member to position `index` within its own list (body or `A : x` members). */
export function moveMemberTo(lines: string[], e: Entity, m: Member, index: number): EditResult {
  const list = e.members.includes(m) ? e.members : e.extMembers;
  const rest = list.filter((x) => x !== m);
  const target = Math.max(0, Math.min(index, rest.length));
  if (target === list.indexOf(m)) return { edits: [] };
  const anchor = rest[target] ?? rest[rest.length - 1];
  if (!anchor) return { edits: [] };
  const before = rest[target] ? anchor.line : anchor.line + 1;
  const indent = /^\s*/.exec(lines[anchor.line] ?? "")?.[0] ?? "";
  const text = indent + (lines[m.line] ?? "").trimStart();
  const newLine = before > m.line ? before - 1 : before;
  return {
    edits: [
      { kind: "delete", line: m.line, endLine: m.line },
      { kind: "insert", before, lines: [text] },
    ],
    select: { type: "member", id: e.id, line: newLine },
  };
}

/** Moves a member into another class (appended, or before the target's `index`-th member). */
export function moveMemberToEntity(model: ClassModel, from: Entity, m: Member, to: Entity, index?: number): EditResult {
  if (from === to) return { edits: [] };
  const remove: LineEdit = { kind: "delete", line: m.line, endLine: m.line };
  if (to.hasBody && index !== undefined && index < to.members.length) {
    const anchor = to.members[index];
    return {
      edits: [remove, { kind: "insert", before: anchor.line, lines: [to.indent + "  " + m.text] }],
      select: { type: "entity", id: to.id },
    };
  }
  const add = addMember(model, to, m.text);
  return { edits: [remove, ...add.edits], select: { type: "entity", id: to.id } };
}
