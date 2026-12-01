/**
 * Packages (package / namespace / folder / frame …) in class and object diagrams:
 * create, rename, restyle, move classes in and out, wrap a selection, remove the frame.
 *
 * PlantUML resolves a name to the first declaration it meets: a relation that
 * mentions `A` *before* `package P { class A }` creates a second, top-level `A`.
 * Moves therefore keep every reference after the declaration it refers to.
 */
import { deleteEntity, deployBaseName, formatRelation } from "./classEdits";
import type { ClassModel, Entity, Package } from "./classModel";
import type { EditResult, LineEdit, Selection } from "./lineEdits";
import { t } from "../i18n";
import { formatNameDecl, indentOf, quoteName, uniqueName, unquote, type NameDecl } from "./names";

export const PACKAGE_KINDS: Array<{ keyword: string; label: string }> = [
  { keyword: "package", get label() { return t("packageKind.package"); } },
  { keyword: "namespace", get label() { return t("packageKind.namespace"); } },
  { keyword: "folder", get label() { return t("packageKind.folder"); } },
  { keyword: "frame", get label() { return t("packageKind.frame"); } },
  { keyword: "node", get label() { return t("packageKind.node"); } },
  { keyword: "rectangle", get label() { return t("packageKind.rectangle"); } },
  { keyword: "cloud", get label() { return t("packageKind.cloud"); } },
  { keyword: "database", get label() { return t("packageKind.database"); } },
];

/** Containers (frames) of deployment diagrams. */
export const DEPLOY_PACKAGE_KINDS: Array<{ keyword: string; label: string }> = [
  { keyword: "rectangle", get label() { return t("deployKind.rectangle"); } },
  { keyword: "node", get label() { return t("packageKind.node"); } },
  { keyword: "package", get label() { return t("packageKind.package"); } },
  { keyword: "frame", get label() { return t("packageKind.frame"); } },
  { keyword: "folder", get label() { return t("packageKind.folder"); } },
  { keyword: "cloud", get label() { return t("packageKind.cloud"); } },
  { keyword: "database", get label() { return t("packageKind.database"); } },
  { keyword: "component", get label() { return t("deployKind.component"); } },
];

export function packageKindsFor(modelType: ClassModel["type"]) {
  return modelType === "deployment" ? DEPLOY_PACKAGE_KINDS : PACKAGE_KINDS;
}

/** Keyword and name of a new package (deployment diagrams: a rectangle named "グループ" / "Group"). */
function newPackage(model: ClassModel): { keyword: string; base: string } {
  return model.type === "deployment" ? { keyword: "rectangle", base: t("src.group") } : { keyword: "package", base: t("src.package") };
}

const INDENT = "  ";

export function packageAt(model: ClassModel, line: number): Package | undefined {
  return model.packages.find((p) => p.line === line);
}

/** Innermost package whose body contains `line`. */
export function packageOf(model: ClassModel, line: number): Package | null {
  let best: Package | null = null;
  for (const p of model.packages) if (line > p.line && line < p.endLine && (!best || p.line > best.line)) best = p;
  return best;
}

/** Package a class is declared in (null = top level or not declared). */
export function entityPackage(model: ClassModel, e: Entity): Package | null {
  return e.implicit ? null : packageOf(model, e.line);
}

function outermost(model: ClassModel, p: Package): Package {
  let cur = p;
  for (let up = packageAt(model, cur.parent ?? -1); up; up = packageAt(model, up.parent ?? -1)) cur = up;
  return cur;
}

/** Packages in source order with their nesting depth (for pickers). */
export function packageTree(model: ClassModel): Array<{ p: Package; depth: number }> {
  return model.packages.map((p) => {
    let depth = 0;
    for (let up = packageAt(model, p.parent ?? -1); up; up = packageAt(model, up.parent ?? -1)) depth++;
    return { p, depth };
  });
}

/** Classes declared directly in the package (or anywhere inside it with `deep`). */
export function packageEntities(model: ClassModel, p: Package, deep = false): Entity[] {
  return model.entities.filter((e) => !e.implicit && e.line > p.line && e.line < p.endLine && (deep || packageOf(model, e.line) === p));
}

/** Whether `inner` is `outer` itself or nested in it. */
export function isWithin(inner: Package, outer: Package): boolean {
  return inner.line >= outer.line && inner.endLine <= outer.endLine;
}

function reindent(text: string, from: string, to: string): string {
  if (!text.trim()) return "";
  return text.startsWith(from) ? to + text.slice(from.length) : to + text.trimStart();
}

/** A declaration that moves as a unit. */
interface Block {
  start: number;
  end: number;
  indent: string;
  /** Text to write instead of moving lines (classes only used by relations). */
  synth?: string;
  /** Classes declared in the block. */
  ids: string[];
  pkg?: Package;
}

function blocksOf(model: ClassModel, sels: Selection[]): Block[] {
  const out: Block[] = [];
  for (const s of sels) {
    if (s.type === "entity" || s.type === "member") {
      const e = model.entities.find((x) => x.id === s.id);
      if (!e || out.some((b) => b.ids.includes(e.id) && !b.pkg)) continue;
      out.push(e.implicit ? { start: -1, end: -1, indent: "", synth: `${e.keyword} ${quoteName(e.id)}`, ids: [e.id] } : { start: e.line, end: e.endLine, indent: e.indent, ids: [e.id] });
    } else if (s.type === "package") {
      const p = packageAt(model, s.line);
      if (p && !out.some((b) => b.pkg === p)) out.push({ start: p.line, end: p.endLine, indent: p.indent, ids: packageEntities(model, p, true).map((e) => e.id), pkg: p });
    }
  }
  // Something inside a moved package travels with it.
  return out
    .filter((b) => !out.some((o) => o !== b && o.pkg && b.start > o.start && b.end <= o.end))
    .sort((a, b) => (a.start < 0 ? Infinity : a.start) - (b.start < 0 ? Infinity : b.start));
}

/** Line ranges that mention one of the classes (relations, `A : member`, attached notes). */
function references(model: ClassModel, ids: Set<string>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const r of model.relations) if (ids.has(r.from) || ids.has(r.to)) out.push([r.line, r.line]);
  for (const e of model.entities) if (ids.has(e.id)) for (const m of e.extMembers) out.push([m.line, m.line]);
  for (const n of model.notes) if (n.target && n.target.split(",").some((t) => ids.has(unquote(t.trim())))) out.push([n.line, n.endLine]);
  const seen = new Set<number>();
  return out.filter(([s]) => !seen.has(s) && seen.add(s)).sort((a, b) => a[0] - b[0]);
}

/**
 * Moves classes / packages into `target` (null = out to the top level).
 * Nothing happens for items already directly in the target.
 */
export function moveToPackage(model: ClassModel, lines: string[], sels: Selection[], target: Package | null): EditResult {
  const all = blocksOf(model, sels);
  if (target && all.some((b) => b.pkg && isWithin(target, b.pkg))) return { edits: [] };
  const moving = all.filter((b) => (b.start < 0 ? target !== null : packageOf(model, b.start) !== target));
  if (!moving.length) return { edits: [] };

  const indent = target ? target.indent + INDENT : "";
  let before: number;
  if (target) before = target.endLine;
  else before = Math.max(...moving.map((b) => outermost(model, packageOf(model, b.start)!).endLine + 1));

  const edits: LineEdit[] = [];
  const written: string[] = [];
  let selectOffset = -1;
  for (const b of moving) {
    if (b.pkg && selectOffset < 0) selectOffset = written.length;
    if (b.start < 0) {
      written.push(indent + b.synth);
      continue;
    }
    for (let i = b.start; i <= b.end; i++) written.push(reindent(lines[i] ?? "", b.indent, indent));
    edits.push({ kind: "delete", line: b.start, endLine: b.end });
  }
  edits.push({ kind: "insert", before, lines: written });

  // References that would now come before the declaration (or sit in another package) follow it.
  const inMoved = (l: number) => moving.some((b) => b.start >= 0 && l >= b.start && l <= b.end);
  const refs = references(model, new Set(moving.flatMap((b) => b.ids))).filter(([s]) => s < before && !inMoved(s) && packageOf(model, s) !== target);
  if (refs.length) {
    const after = target ? outermost(model, target).endLine + 1 : before;
    const moved: string[] = [];
    for (const [s, e] of refs) {
      const base = indentOf(lines[s] ?? "");
      for (let i = s; i <= e; i++) moved.push(reindent(lines[i] ?? "", base, ""));
      edits.push({ kind: "delete", line: s, endLine: e });
    }
    edits.push({ kind: "insert", before: after, lines: moved });
  }

  // Selection in the edited document.
  const deletedBefore = (at: number) => edits.reduce((n, e) => (e.kind === "delete" && e.line < at ? n + Math.min(e.endLine, at - 1) - e.line + 1 : n), 0);
  const first = moving[0];
  const select: Selection | undefined =
    selectOffset >= 0 ? { type: "package", line: before - deletedBefore(before) + selectOffset } : first.ids[0] ? { type: "entity", id: first.ids[0] } : undefined;
  return { edits, select };
}

/** Wraps the selected classes (and packages) in a new package at the top level. */
export function wrapInPackage(model: ClassModel, lines: string[], sels: Selection[], keyword = newPackage(model).keyword): EditResult {
  const blocks = blocksOf(model, sels);
  if (!blocks.length) return { edits: [] };
  const ids = new Set(blocks.flatMap((b) => b.ids));
  // Before every declaration and every reference, so that names resolve to the package.
  const starts = [...blocks.filter((b) => b.start >= 0).map((b) => b.start), ...references(model, ids).map(([s]) => s)];
  let at = starts.length ? Math.min(...starts) : model.insertLine;
  const parent = packageOf(model, at);
  if (parent) at = outermost(model, parent).line;

  const name = uniqueName(newPackage(model).base, [...model.packages.map((p) => p.id), ...model.entities.map((e) => e.id)]);
  const body: string[] = [];
  const edits: LineEdit[] = [];
  for (const b of blocks) {
    if (b.start < 0) {
      body.push(INDENT + b.synth);
      continue;
    }
    for (let i = b.start; i <= b.end; i++) body.push(reindent(lines[i] ?? "", b.indent, INDENT));
    edits.push({ kind: "delete", line: b.start, endLine: b.end });
  }
  edits.push({ kind: "insert", before: at, lines: [`${keyword} ${quoteName(name)} {`, ...body, "}"] });
  return { edits, select: { type: "package", line: at } };
}

/** New package holding one new class (PlantUML does not draw an empty package). */
export function addPackage(model: ClassModel): EditResult {
  const taken = [...model.packages.map((p) => p.id), ...model.entities.map((e) => e.id)];
  const { keyword, base } = newPackage(model);
  const name = uniqueName(base, taken);
  const inner =
    model.type === "object"
      ? [`${INDENT}object ${quoteName(uniqueName("obj", taken))}`]
      : model.type === "deployment"
        ? [`${INDENT}rectangle ${quoteName(uniqueName(deployBaseName("rectangle"), [...taken, name]))}`]
        : [`${INDENT}class ${quoteName(uniqueName("Class", taken))} {`, `${INDENT}}`];
  return {
    edits: [{ kind: "insert", before: model.insertLine, lines: [`${keyword} ${quoteName(name)} {`, ...inner, "}"] }],
    select: { type: "package", line: model.insertLine },
  };
}

/** Adds a class (or object) inside the package. */
export function addEntityToPackage(model: ClassModel, p: Package, keyword: string, baseName: string): EditResult {
  const name = uniqueName(baseName, [...model.entities.map((e) => e.id), ...model.packages.map((x) => x.id)]);
  const indent = p.indent + INDENT;
  const lines = keyword === "object" || model.type === "deployment" ? [`${indent}${keyword} ${quoteName(name)}`] : [`${indent}${keyword} ${quoteName(name)} {`, `${indent}}`];
  return { edits: [{ kind: "insert", before: p.endLine, lines }], select: { type: "entity", id: name } };
}

export interface PackagePatch {
  keyword?: string;
  display?: string;
  stereotype?: string;
  color?: string;
}

function packageLine(p: Package, decl: NameDecl, keyword = p.keyword): string {
  return `${p.indent}${keyword} ${formatNameDecl({ ...decl, brace: "{" })}`;
}

export function updatePackage(p: Package, patch: PackagePatch): EditResult {
  const decl: NameDecl = { ...p.decl };
  if (patch.stereotype !== undefined) decl.stereotype = patch.stereotype;
  if (patch.color !== undefined) decl.color = patch.color;
  if (patch.display !== undefined && patch.display !== p.display) {
    decl.display = patch.display;
    decl.aliased = patch.display !== decl.id;
  }
  return { edits: [{ kind: "replace", line: p.line, text: packageLine(p, decl, patch.keyword) }], select: { type: "package", line: p.line } };
}

/** Renames the package (its label when it has an alias, otherwise its name and relations to it). */
export function renamePackage(model: ClassModel, p: Package, newName: string): EditResult {
  const name = newName.trim();
  if (!name || name === p.display) return { edits: [] };
  if (p.decl.aliased) return updatePackage(p, { display: name });
  const edits: LineEdit[] = [{ kind: "replace", line: p.line, text: packageLine(p, { ...p.decl, id: name, display: name }) }];
  for (const r of model.relations) {
    if (r.from === p.id || r.to === p.id) {
      edits.push({ kind: "replace", line: r.line, text: formatRelation({ ...r, from: r.from === p.id ? name : r.from, to: r.to === p.id ? name : r.to }) });
    }
  }
  return { edits, select: { type: "package", line: p.line } };
}

/** Removes only the frame: the classes inside move up one level. */
export function unwrapPackage(lines: string[], p: Package): EditResult {
  const edits: LineEdit[] = [
    { kind: "delete", line: p.line, endLine: p.line },
    { kind: "delete", line: p.endLine, endLine: p.endLine },
  ];
  const firstInner = lines.slice(p.line + 1, p.endLine).find((l) => l.trim());
  const inner = firstInner ? indentOf(firstInner) : p.indent + INDENT;
  if (inner.length > p.indent.length) {
    for (let i = p.line + 1; i < p.endLine; i++) {
      const text = lines[i] ?? "";
      if (text.startsWith(inner)) edits.push({ kind: "replace", line: i, text: p.indent + text.slice(inner.length) });
    }
  }
  return { edits };
}

/** Deletes the package with everything in it (and relations / notes of those classes). */
export function deletePackageWithContents(model: ClassModel, p: Package): EditResult {
  const del = new Set<number>();
  for (let i = p.line; i <= p.endLine; i++) del.add(i);
  for (const e of packageEntities(model, p, true)) {
    for (const edit of deleteEntity(model, e).edits) if (edit.kind === "delete") for (let i = edit.line; i <= edit.endLine; i++) del.add(i);
  }
  for (const r of model.relations) if (r.from === p.id || r.to === p.id) del.add(r.line);
  return { edits: [...del].sort((a, b) => a - b).map((line) => ({ kind: "delete", line, endLine: line })) };
}
