/**
 * Structural model of class, object and deployment diagrams, parsed from source
 * lines so that visual edits can be written back as precise line edits.
 *
 * Deployment diagrams (system / software configuration) reuse the same shape:
 * elements without a body (`node`, `rectangle`, `database` …) are entities and
 * elements with a `{ … }` body are packages (containers).
 */
import { blockHeaderEnd, blockInsertLine, type Block } from "./blocks";
import { indentOf, parseNameDecl, unquote, type NameDecl } from "./names";
import { parseNotes, type Note } from "./notes";

export interface Member {
  text: string;
  line: number;
}

export interface Entity {
  id: string;
  display: string;
  /** Normalised kind, e.g. "class", "abstract", "interface", "enum", "object", "map". */
  kind: string;
  /** Keyword as written in the source, e.g. "abstract class". */
  keyword: string;
  decl: NameDecl;
  line: number;
  endLine: number;
  /** Has a `{ ... }` body spanning several lines. */
  hasBody: boolean;
  /** `class A {}` / `class A { x }` on a single line. */
  inlineBody: boolean;
  members: Member[];
  /** Members declared as `A : member`. */
  extMembers: Member[];
  /** Referenced only by relations (no declaration). */
  implicit: boolean;
  indent: string;
}

export interface Relation {
  from: string;
  to: string;
  arrow: string;
  fromCard: string;
  toCard: string;
  label: string;
  line: number;
  indent: string;
}

/** A `package X { … }` (or namespace / folder / frame / …) block grouping classes. */
export interface Package {
  id: string;
  display: string;
  /** Keyword as written, e.g. "package", "namespace", "folder". */
  keyword: string;
  decl: NameDecl;
  line: number;
  /** Line of the closing `}`. */
  endLine: number;
  indent: string;
  /** Line of the enclosing package, if nested. */
  parent: number | null;
}

export const PACKAGE_RE = /^(\s*)(package|namespace|folder|frame|node|rectangle|cloud|database)\s+(.+?)\s*\{\s*$/i;

/** Element keywords of deployment (description) diagrams. */
export const DEPLOY_KEYWORDS = [
  "actor", "agent", "artifact", "boundary", "card", "circle", "cloud", "collections", "component", "control",
  "database", "entity", "file", "folder", "frame", "hexagon", "interface", "label", "node", "package", "person",
  "queue", "rectangle", "stack", "storage", "usecase",
];
const DEPLOY_DECL_RE = new RegExp(String.raw`^(\s*)(${DEPLOY_KEYWORDS.join("|")})\s+(.+?)\s*$`, "i");

export type ClassModelType = "class" | "object" | "deployment";

export interface ClassModel {
  type: ClassModelType;
  entities: Entity[];
  relations: Relation[];
  packages: Package[];
  notes: Note[];
  block: Block;
  /** Insert new statements before this line. */
  insertLine: number;
  headerEnd: number;
}

const DECL_RE =
  /^(\s*)(abstract\s+class|abstract|class|interface|enum|annotation|entity|object|map|struct|record|protocol|exception|metaclass|stereotype|json|circle|diamond|dataclass)\s+(.+?)\s*$/i;

const NAME = String.raw`(?:"([^"]+)"|([\p{L}\p{N}_.$]+(?:<[^>]*>)?))`;
const CARD = String.raw`(?:"([^"]*)"\s*)?`;
const ARROW = String.raw`((?:<\||<|\*|o|#|x|\}|\+|\^)?[-.]+(?:(?:up|down|left|right)(?=\[))?(?:\[[^\]]*\])?(?:(?:up|down|left|right|le|ri|do|u|d|l|r)[-.]+)?[-.]*(?:\|>|>|\*|o|#|x|\{|\+|\^)?)`;
export const RELATION_RE = new RegExp(
  String.raw`^(\s*)${NAME}\s*${CARD}${ARROW}\s*${CARD}${NAME}\s*(?::\s*(.*))?$`,
  "u",
);
const EXT_MEMBER_RE = new RegExp(String.raw`^(\s*)${NAME}\s*:\s*(.*)$`, "u");

function normaliseKind(keyword: string): string {
  const k = keyword.toLowerCase().replace(/\s+/g, " ");
  if (k === "abstract class") return "abstract";
  return k;
}

function stripGenerics(id: string): string {
  return id.replace(/<.*$/, "");
}

/** Matches an arrow-ish token only (the middle must be at least `--`/`..` or contain a head). */
function isPlausibleArrow(arrow: string): boolean {
  const body = arrow.replace(/\[[^\]]*\]/g, "");
  // `-right-` (a plain line with a direction) counts as `--`.
  const line = body.replace(/(up|down|left|right)/gi, "");
  return /[-.]{2}/.test(line) || /[<>|*o#x{}+^]/.test(body.replace(/[-.]/g, "").replace(/(up|down|left|right)/gi, ""));
}

/** Keyword written for an element that is only used by relations. */
function implicitKeyword(type: ClassModelType): string {
  return type === "object" ? "object" : type === "deployment" ? "rectangle" : "class";
}

export function parseClassModel(text: string, block: Block, type: ClassModelType): ClassModel {
  const lines = text.split("\n");
  const entities: Entity[] = [];
  const relations: Relation[] = [];
  const byId = new Map<string, Entity>();
  const ext: Array<{ id: string; member: Member }> = [];
  const packages: Package[] = [];
  /** Open `{` blocks reached by the main loop (null = not a package, e.g. `together {`). */
  const open: Array<Package | null> = [];

  const first = block.bare ? block.start : block.start + 1;
  const last = blockInsertLine(block, lines);

  for (let i = first; i < last; i++) {
    const raw = lines[i];
    const t = raw.trim();
    if (!t || t.startsWith("'")) continue;
    if (t.startsWith("/'")) {
      while (i < last && !lines[i].includes("'/")) i++;
      continue;
    }
    if (/^note\b/i.test(t) && !/:/.test(t) && !/^note\s+".*"\s+as\s+/i.test(t)) {
      while (i < last && !/^\s*end\s*note\b/i.test(lines[i])) i++;
      continue;
    }
    if (/^(skinparam|<style>|legend|title|header|footer)\b.*$/i.test(t) && (/\{\s*$/.test(t) || /^<style>/i.test(t) || /^(legend|title|header|footer)(\s+(left|right|top|bottom|center))*\s*$/i.test(t))) {
      const endRe = /^<style>/i.test(t)
        ? /^\s*<\/style>/i
        : /\{\s*$/.test(t)
          ? /^\s*\}/
          : new RegExp(`^\\s*end\\s*${t.split(/\s/)[0]}`, "i");
      while (i < last && !endRe.test(lines[i])) i++;
      continue;
    }

    const deploy = type === "deployment" ? DEPLOY_DECL_RE.exec(raw) : null;
    if (deploy) {
      const nd = parseNameDecl(deploy[3]);
      if (nd.brace === "{") {
        const parent = [...open].reverse().find((p) => p) ?? null;
        const p: Package = { id: nd.id, display: nd.display, keyword: deploy[2], decl: nd, line: i, endLine: -1, indent: deploy[1], parent: parent?.line ?? null };
        open.push(p);
        packages.push(p);
        continue;
      }
      // `node N [ … ]` spans several lines.
      let endLine = i;
      if (/\[\s*$/.test(deploy[3]) && !/\]/.test(deploy[3])) {
        while (endLine < last - 1 && !/^\s*\]/.test(lines[endLine])) endLine++;
      }
      const existing = byId.get(nd.id);
      const entity: Entity = {
        id: nd.id,
        display: nd.display,
        kind: deploy[2].toLowerCase(),
        keyword: deploy[2],
        decl: nd,
        line: i,
        endLine,
        hasBody: false,
        inlineBody: nd.brace === "{}",
        members: [],
        extMembers: existing?.extMembers ?? [],
        implicit: false,
        indent: deploy[1],
      };
      if (existing && existing.implicit) Object.assign(existing, entity);
      else if (!existing) {
        entities.push(entity);
        byId.set(nd.id, entity);
      }
      i = endLine;
      continue;
    }

    const decl = DECL_RE.exec(raw);
    if (decl) {
      const keyword = decl[2];
      const nd = parseNameDecl(decl[3]);
      const id = stripGenerics(nd.id);
      let endLine = i;
      const members: Member[] = [];
      let hasBody = false;
      let inlineBody = false;
      if (nd.brace === "{}") {
        inlineBody = true;
      } else if (nd.brace === "{") {
        hasBody = true;
        let depth = 1;
        let j = i + 1;
        for (; j < last; j++) {
          const lt = lines[j];
          depth += (lt.match(/\{/g)?.length ?? 0) - (lt.match(/\}/g)?.length ?? 0);
          if (depth <= 0 && /^\s*\}/.test(lt)) break;
          const mt = lt.trim();
          if (mt && !mt.startsWith("'")) members.push({ text: mt, line: j });
        }
        endLine = Math.min(j, last - 1);
      } else if (/\{.*\}\s*$/.test(decl[3])) {
        inlineBody = true;
      }
      const existing = byId.get(id);
      const entity: Entity = {
        id,
        display: nd.display,
        kind: normaliseKind(keyword),
        keyword,
        decl: nd,
        line: i,
        endLine,
        hasBody,
        inlineBody,
        members,
        extMembers: existing?.extMembers ?? [],
        implicit: false,
        indent: decl[1],
      };
      if (existing && existing.implicit) {
        Object.assign(existing, entity);
      } else if (!existing) {
        entities.push(entity);
        byId.set(id, entity);
      }
      i = endLine;
      continue;
    }

    const pkg = PACKAGE_RE.exec(raw);
    if (pkg) {
      const nd = parseNameDecl(`${pkg[3]} {`);
      const parent = [...open].reverse().find((p) => p) ?? null;
      const p: Package = { id: nd.id, display: nd.display, keyword: pkg[2], decl: nd, line: i, endLine: -1, indent: pkg[1], parent: parent?.line ?? null };
      open.push(p);
      packages.push(p);
      continue;
    }
    if (t.startsWith("}")) {
      const p = open.pop();
      if (p) p.endLine = i;
      continue;
    }
    if (/\{\s*$/.test(t) && /^together\b/i.test(t)) {
      open.push(null);
      continue;
    }
    if (/^(package|namespace|together|rectangle|frame|folder|node|cloud)\b/i.test(t)) continue;
    if (/^(hide|show|skinparam|left to right|top to bottom|!|@|scale|title|caption|legend|set\b|remove|restore|allowmixing)/i.test(t)) continue;

    const rel = RELATION_RE.exec(raw);
    if (rel && isPlausibleArrow(rel[5])) {
      const from = stripGenerics(rel[2] ?? rel[3]);
      const to = stripGenerics(rel[7] ?? rel[8]);
      relations.push({
        from,
        to,
        arrow: rel[5],
        fromCard: rel[4] ?? "",
        toCard: rel[6] ?? "",
        label: (rel[9] ?? "").trim(),
        line: i,
        indent: rel[1],
      });
      for (const id of [from, to]) {
        if (!byId.has(id)) {
          const implicit: Entity = {
            id,
            display: id,
            kind: implicitKeyword(type),
            keyword: implicitKeyword(type),
            decl: parseNameDecl(id),
            line: i,
            endLine: i,
            hasBody: false,
            inlineBody: false,
            members: [],
            extMembers: [],
            implicit: true,
            indent: "",
          };
          entities.push(implicit);
          byId.set(id, implicit);
        }
      }
      continue;
    }

    const em = EXT_MEMBER_RE.exec(raw);
    if (em) {
      const id = stripGenerics(em[2] ?? em[3]);
      ext.push({ id, member: { text: em[4].trim(), line: i } });
    }
  }

  for (const { id, member } of ext) {
    const e = byId.get(id);
    if (e) e.extMembers.push(member);
  }

  // Floating notes (`note "x" as N1`) linked with `N1 .. A` are not classes.
  const notes = parseNotes(lines, block);
  const noteAliases = new Set(notes.map((n) => n.alias).filter(Boolean));
  // Relations between packages (`P1 ..> P2`) do not make classes either.
  const closed = packages.filter((p) => p.endLine >= 0);
  const packageIds = new Set(closed.map((p) => p.id));
  const realEntities = entities.filter((e) => !(e.implicit && (noteAliases.has(e.id) || packageIds.has(e.id))));

  return {
    type,
    entities: realEntities,
    relations,
    packages: closed,
    notes,
    block,
    insertLine: last,
    headerEnd: blockHeaderEnd(block, lines),
  };
}

export function findEntity(model: ClassModel, idOrName: string): Entity | undefined {
  const name = unquote(idOrName);
  return (
    model.entities.find((e) => e.id === name) ??
    model.entities.find((e) => e.display === name) ??
    // Qualified names from packages: "pkg.Foo" / "pkg::Foo"
    model.entities.find((e) => name.endsWith(`.${e.id}`) || name.endsWith(`::${e.id}`))
  );
}

export { indentOf };
