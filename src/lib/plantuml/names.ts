/** Helpers shared by the diagram models to read and write PlantUML identifiers. */

export const ID_CHARS = String.raw`[\p{L}\p{N}_.$]`;
export const ID_RE = new RegExp(`^${ID_CHARS}+$`, "u");

/** Quote a name if it cannot be written bare. */
export function quoteName(name: string): string {
  return ID_RE.test(name) ? name : `"${name.replace(/"/g, "'")}"`;
}

export function unquote(s: string): string {
  const t = s.trim();
  return t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1) : t;
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface NameDecl {
  /** Identifier used to reference the element (alias, or the name itself). */
  id: string;
  /** Text shown in the diagram. */
  display: string;
  /** Whether an `as` alias is used. */
  aliased: boolean;
  /** Generic parameters immediately following the name, e.g. "<T>". */
  generics: string;
  /** `<<stereotype>>` content (without brackets), joined by ", ". */
  stereotype: string;
  /** Color spec such as "#LightBlue" (first one only). */
  color: string;
  /** Unparsed remainder (extends, implements, order, ...), trimmed. */
  extra: string;
  /** Trailing `{` / `{}` if present. */
  brace: "" | "{" | "{}";
}

/**
 * Parses the part of a declaration after its keyword, e.g.
 * `"Long name" as L <<entity>> #pink {`.
 */
export function parseNameDecl(rest: string): NameDecl {
  let s = rest.trim();
  let brace: NameDecl["brace"] = "";
  if (/\{\s*\}\s*$/.test(s)) {
    brace = "{}";
    s = s.replace(/\{\s*\}\s*$/, "").trim();
  } else if (/\{\s*$/.test(s)) {
    brace = "{";
    s = s.replace(/\{\s*$/, "").trim();
  }

  let id = "";
  let display = "";
  let aliased = false;
  let generics = "";

  const takeName = (): string => {
    if (s.startsWith('"')) {
      const end = s.indexOf('"', 1);
      const v = end > 0 ? s.slice(1, end) : s.slice(1);
      s = end > 0 ? s.slice(end + 1).trimStart() : "";
      return v;
    }
    const m = /^[^\s<{#"]+/.exec(s);
    const v = m ? m[0] : "";
    s = s.slice(v.length);
    return v;
  };
  const takeGenerics = () => {
    if (!s.startsWith("<") || s.startsWith("<<")) return;
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "<") depth++;
      else if (s[i] === ">") depth--;
      if (depth === 0) {
        generics = s.slice(0, i + 1);
        s = s.slice(i + 1);
        return;
      }
    }
  };

  const first = takeName();
  takeGenerics();
  s = s.trimStart();
  const asMatch = /^as\s+/i.exec(s);
  if (asMatch) {
    s = s.slice(asMatch[0].length);
    const secondQuoted = s.startsWith('"');
    const second = takeName();
    takeGenerics();
    aliased = true;
    // `"Long" as L` and `Long as L`: L is the id. Only `L as "Long"` puts the id first.
    if (!secondQuoted) {
      display = first;
      id = second;
    } else {
      id = first;
      display = second;
    }
  } else {
    id = first;
    display = first;
  }

  const stereos: string[] = [];
  s = s.replace(/<<\s*([^>]*?)\s*>>/g, (_m, g1: string) => {
    stereos.push(g1);
    return " ";
  });
  let color = "";
  s = s.replace(/(^|\s)(#[^\s{]+)/, (_m, pre: string, c: string) => {
    color = c;
    return pre;
  });

  return {
    id,
    display,
    aliased,
    generics,
    stereotype: stereos.join(", "),
    color,
    extra: s.replace(/\s+/g, " ").trim(),
    brace,
  };
}

/** Builds the declaration text after the keyword. */
export function formatNameDecl(d: NameDecl): string {
  let out: string;
  if (d.aliased && d.display !== d.id) {
    const id = ID_RE.test(d.id) ? d.id : d.id.replace(/[^\p{L}\p{N}_.$]/gu, "_");
    out = `"${d.display.replace(/"/g, "'")}" as ${id}`;
  } else {
    out = quoteName(d.id);
  }
  out += d.generics;
  if (d.stereotype.trim()) {
    out += " " + d.stereotype.split(",").map((s) => `<<${s.trim()}>>`).filter((s) => s !== "<<>>").join(" ");
  }
  if (d.color.trim()) out += " " + (d.color.startsWith("#") ? d.color : `#${d.color}`);
  if (d.extra) out += " " + d.extra;
  if (d.brace) out += " " + d.brace;
  return out;
}

/** Name as one line of UI text: PlantUML's `\n` line breaks become spaces. */
export function plainLabel(name: string): string {
  return name.replace(/\\n/g, " ");
}

export function indentOf(line: string): string {
  return /^\s*/.exec(line)?.[0] ?? "";
}

/** Generates `${base}${n}` not present in `taken`. */
export function uniqueName(base: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  if (!set.has(base)) return base;
  for (let i = 2; ; i++) if (!set.has(`${base}${i}`)) return `${base}${i}`;
}

/** Replaces whole-word references of `oldId` with `newId` in a single line. */
export function renameInLine(line: string, oldId: string, newId: string): string {
  const quoted = new RegExp(`"${escapeRegExp(oldId)}"`, "g");
  const bare = new RegExp(`(^|[^\\p{L}\\p{N}_.$"])${escapeRegExp(oldId)}(?=$|[^\\p{L}\\p{N}_.$"])`, "gu");
  const target = quoteName(newId);
  return line.replace(quoted, target).replace(bare, (_m, pre: string) => pre + target);
}
