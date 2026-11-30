/** A single `@startxxx ... @endxxx` diagram inside a document. Lines are 0-based and inclusive. */
export interface Block {
  start: number;
  end: number;
  /** Diagram family from the @start keyword, e.g. "uml", "mindmap", "gantt". */
  kind: string;
  /** True when the document has no @start line and the whole text is the diagram. */
  bare: boolean;
  /** Optional title from `@startuml name`. */
  name: string;
  text: string;
}

const START_RE = /^\s*@start([a-z]+)\b\s*(.*)$/i;
const END_RE = /^\s*@end([a-z]+)\b/i;

export function findBlocks(text: string): Block[] {
  const lines = text.split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = START_RE.exec(lines[i]);
    if (!m) {
      i++;
      continue;
    }
    const start = i;
    let end = lines.length - 1;
    for (let j = i + 1; j < lines.length; j++) {
      if (END_RE.test(lines[j])) {
        end = j;
        break;
      }
      if (START_RE.test(lines[j])) {
        end = j - 1;
        break;
      }
    }
    blocks.push({
      start,
      end,
      kind: m[1].toLowerCase(),
      bare: false,
      name: m[2].trim(),
      text: lines.slice(start, end + 1).join("\n"),
    });
    i = end + 1;
  }
  if (blocks.length === 0) {
    blocks.push({ start: 0, end: lines.length - 1, kind: "uml", bare: true, name: "", text });
  }
  return blocks;
}

export function blockIndexAtLine(blocks: Block[], line: number): number {
  const idx = blocks.findIndex((b) => line >= b.start && line <= b.end);
  if (idx >= 0) return idx;
  // Between blocks: pick the previous one.
  for (let i = blocks.length - 1; i >= 0; i--) if (blocks[i].start <= line) return i;
  return 0;
}

/**
 * Line (0-based, absolute) where new statements should be inserted:
 * just before `@enduml`, or the end of the document for bare blocks.
 */
export function blockInsertLine(block: Block, lines: string[]): number {
  if (!block.bare && END_RE.test(lines[block.end] ?? "")) return block.end;
  let end = block.end;
  while (end > block.start && (lines[end] ?? "").trim() === "") end--;
  return end + 1;
}

/** First line after `@startuml` and any leading header directives (theme, skinparam, ...). */
export function blockHeaderEnd(block: Block, lines: string[]): number {
  let i = block.bare ? block.start : block.start + 1;
  const last = blockInsertLine(block, lines);
  while (i < last) {
    const t = lines[i].trim();
    if (
      t === "" ||
      t.startsWith("'") ||
      /^!(theme|pragma|include|define)\b/i.test(t) ||
      /^(skinparam|hide|show|left to right direction|top to bottom direction|title|autonumber|scale|allowmixing|set\s)/i.test(t)
    ) {
      if (/^skinparam\b.*\{\s*$/i.test(t)) {
        while (i < last && !/^\s*\}/.test(lines[i])) i++;
      }
      i++;
      continue;
    }
    break;
  }
  return i;
}
