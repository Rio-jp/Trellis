/**
 * Maps elements of a PlantUML SVG back to model items / source lines.
 *
 * PlantUML annotates its SVG groups with `class="entity|link|participant|message"`
 * and `data-qualified-name`, `data-entity-1/2(-uid)`, `data-participant-1/2`,
 * `data-uid` and `data-source-line` attributes. We use names first, then
 * source lines, then document order as fallbacks.
 */
import type { Block } from "./blocks";
import type { ClassModel } from "./classModel";
import type { Selection } from "./lineEdits";
import type { Note } from "./notes";
import { drawnBoxes, type SequenceModel } from "./sequenceModel";

export type VisualModel = ClassModel | SequenceModel;

export interface HitMap {
  targets: Map<Element, Selection>;
  byKey: Map<string, Element[]>;
}

export function selectionKey(s: Selection): string {
  switch (s.type) {
    case "entity":
    case "participant":
      return `${s.type}:${s.id}`;
    case "member":
      return `member:${s.line}`;
    default:
      return `${s.type}:${s.line}`;
  }
}

interface Ctx {
  block: Block;
  lineOffset: number;
  lines: string[];
}

function attr(el: Element, name: string): string | null {
  const v = el.getAttribute(name);
  return v === null || v === "" ? null : v;
}

function sourceLine(el: Element, ctx: Ctx, delta: number): number | null {
  const v = attr(el, "data-source-line");
  if (v === null) return null;
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return null;
  const line = ctx.block.start + n - ctx.lineOffset + delta;
  return line >= ctx.block.start && line <= ctx.block.end ? line : null;
}

function add(map: HitMap, el: Element, sel: Selection) {
  map.targets.set(el, sel);
  const key = selectionKey(sel);
  const list = map.byKey.get(key);
  if (list) list.push(el);
  else map.byKey.set(key, [el]);
}

/**
 * PlantUML writes names into data-* attributes after replacing every character
 * outside ASCII `[-\w ]` with "." (so "資料" becomes ".."). Compare accordingly.
 */
export function sanitizeName(name: string): string {
  return name.replace(/[^-\w ]/g, ".");
}

function nameMatches(id: string, display: string, attrValue: string | null): boolean {
  if (attrValue === null) return true;
  const sid = sanitizeName(id);
  // Package-qualified names ("pkg.Foo"): the prefix must be a real name, not only
  // the dots PlantUML writes for non-ASCII characters ("......" is not "x.xx").
  const qualified = attrValue.endsWith(`.${sid}`) && /[^.]/.test(attrValue.slice(0, attrValue.length - sid.length - 1));
  return id === attrValue || display === attrValue || sid === attrValue || qualified || attrValue.endsWith(`::${id}`);
}

/** Picks the n-th candidate for a repeated (ambiguous) sanitized name. */
class OrdinalPicker<T> {
  private seen = new Map<string, number>();
  pick(key: string, candidates: T[]): T | undefined {
    const n = this.seen.get(key) ?? 0;
    this.seen.set(key, n + 1);
    return candidates[Math.min(n, candidates.length - 1)];
  }
}

/** Visible text of a member: PlantUML draws the visibility as an icon and drops modifiers. */
export function memberDisplayText(text: string): string {
  return text
    .replace(/\{(static|abstract|classifier|field|method)\}/gi, "")
    .replace(/^\s*[+\-#~]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function mapMembers(g: Element, e: ClassModel["entities"][number], map: HitMap) {
  const members = [...e.members, ...e.extMembers].filter((m) => !/^(--|\.\.|==|__)/.test(m.text.trim()));
  if (!members.length) return;
  const used = new Set<number>();
  g.querySelectorAll("text").forEach((t) => {
    const shown = (t.textContent ?? "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
    if (!shown) return;
    const m = members.find((x) => !used.has(x.line) && memberDisplayText(x.text) === shown);
    if (!m) return;
    used.add(m.line);
    add(map, t, { type: "member", id: e.id, line: m.line });
  });
}

function mapClass(svg: SVGSVGElement, model: ClassModel, ctx: Ctx, map: HitMap) {
  const deltas = new Map<number, number>();
  const used = new Set<string>();
  const picker = new OrdinalPicker<(typeof model.entities)[number]>();

  svg.querySelectorAll("g.entity, g[data-entity], g[data-qualified-name]").forEach((g) => {
    if (g.classList.contains("link") || g.classList.contains("cluster")) return;
    const name = attr(g, "data-qualified-name") ?? attr(g, "data-entity");
    const line = sourceLine(g, ctx, 0);
    // Notes are drawn as entities too; their source line identifies them.
    const note = line !== null ? model.notes.find((n) => n.line === line) : undefined;
    if (note && !(name && model.entities.some((e) => e.id === name))) {
      add(map, g, { type: "note", line: note.line });
      return;
    }
    const unused = model.entities.filter((e) => !used.has(e.id));
    const byName = unused.filter((e) => nameMatches(e.id, e.display, name));
    const exact = name ? byName.filter((e) => e.id === name) : [];
    const byLine = line !== null ? byName.filter((e) => e.line === line) : [];
    const e = exact[0] ?? byLine[0] ?? (byName.length === 1 ? byName[0] : picker.pick(name ?? "", byName));
    if (!e) return;
    used.add(e.id);
    add(map, g, { type: "entity", id: e.id });
    mapMembers(g, e, map);
    if (line !== null && !e.implicit) deltas.set(e.line - line, (deltas.get(e.line - line) ?? 0) + 1);
  });

  const usedRel = new Set<number>();
  const links = Array.from(svg.querySelectorAll("g.link"));
  const nameOf = (id: string) => model.entities.find((e) => e.id === id)?.display ?? id;
  const ends = (id: string, v: string | null) => nameMatches(id, nameOf(id), v);
  links.forEach((g, index) => {
    const a = attr(g, "data-entity-1");
    const b = attr(g, "data-entity-2");
    const free = model.relations.filter((r) => !usedRel.has(r.line));
    let rel = free.find((r) => (ends(r.from, a) && ends(r.to, b)) || (ends(r.from, b) && ends(r.to, a)));
    if (!rel) {
      const line = sourceLine(g, ctx, 0);
      rel = free.find((r) => r.line === line);
    }
    if (!rel && links.length === model.relations.length) rel = model.relations[index];
    if (rel && !usedRel.has(rel.line)) {
      usedRel.add(rel.line);
      add(map, g, { type: "relation", line: rel.line });
    }
  });

  // Packages are drawn as clusters (source line first, then name, then order).
  const usedPkg = new Set<number>();
  const pkgPicker = new OrdinalPicker<ClassModel["packages"][number]>();
  svg.querySelectorAll("g.cluster").forEach((g) => {
    const name = attr(g, "data-qualified-name") ?? attr(g, "data-entity");
    const line = sourceLine(g, ctx, 0);
    const free = model.packages.filter((p) => !usedPkg.has(p.line));
    const byName = free.filter((p) => nameMatches(p.id, p.display, name));
    const p = free.find((x) => x.line === line) ?? (byName.length === 1 ? byName[0] : pkgPicker.pick(name ?? "", byName));
    if (!p) return;
    usedPkg.add(p.line);
    add(map, g, { type: "package", line: p.line });
  });

  return mostCommon(deltas);
}

function mapSequence(svg: SVGSVGElement, model: SequenceModel, map: HitMap) {
  // Heads, tails and lifelines each appear once per participant, in display order.
  const pickers = new Map<string, OrdinalPicker<(typeof model.participants)[number]>>();
  svg.querySelectorAll("g[class*='participant']").forEach((g) => {
    const name = attr(g, "data-qualified-name") ?? attr(g, "data-participant");
    const part = Array.from(g.classList).find((c) => c.startsWith("participant-")) ?? "participant";
    const candidates = model.participants.filter((p) => nameMatches(p.id, p.display, name));
    if (!pickers.has(part)) pickers.set(part, new OrdinalPicker());
    const p = candidates.length === 1 ? candidates[0] : pickers.get(part)!.pick(name ?? "", candidates);
    if (p) add(map, g, { type: "participant", id: p.id });
  });

  mapFragments(svg, model, map);
  mapBoxes(svg, model, map);

  // Lifelines: unnamed <g><title/><rect transparent/><line dashed/></g>, one per participant in display order.
  const lifelines = Array.from(svg.querySelectorAll("g")).filter((g) => {
    const first = g.firstElementChild;
    return first?.tagName.toLowerCase() === "title" && !g.getAttribute("class") && /dasharray/.test(g.querySelector("line")?.getAttribute("style") ?? "");
  });
  if (lifelines.length === model.participants.length) {
    lifelines.forEach((g, i) => add(map, g, { type: "participant", id: model.participants[i].id }));
    mapActivations(svg, model, map, lifelines);
  }

  const matches = (id: string, v: string) => {
    if (id === "[" || id === "]" || id === "?") return true;
    const p = model.participants.find((q) => q.id === id);
    return nameMatches(id, p?.display ?? id, v);
  };
  const groups = Array.from(svg.querySelectorAll("g.message"));
  let ptr = 0;
  for (const g of groups) {
    const a = attr(g, "data-participant-1");
    const b = attr(g, "data-participant-2");
    let idx = -1;
    if (a && b) {
      for (let i = ptr; i < model.messages.length; i++) {
        const m = model.messages[i];
        if (m.kind === "return" || (matches(m.from, a) && matches(m.to, b)) || (matches(m.from, b) && matches(m.to, a))) {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0 && ptr < model.messages.length) idx = ptr;
    if (idx < 0) break;
    add(map, g, { type: "message", line: model.messages[idx].line });
    ptr = idx + 1;
  }
}

/**
 * Activation bars: unnamed <g><title/><rect/></g>, drawn twice (below and above the
 * lifelines). The title is the sanitized display name, so a bar belongs to the
 * nearest lifeline instead. Each bar maps to its participant, and
 * `activation:<id>` lists every bar of a participant once, top to bottom.
 */
function mapActivations(svg: SVGSVGElement, model: SequenceModel, map: HitMap, lifelines: Element[]) {
  const xs = lifelines.map((g) => Number(g.querySelector("line")?.getAttribute("x1")));
  const bars = new Map<string, Map<string, { el: Element; x: number; y: number }>>();
  svg.querySelectorAll("g").forEach((g) => {
    if (g.getAttribute("class") || g.children.length !== 2 || g.firstElementChild?.tagName.toLowerCase() !== "title") return;
    const rect = g.children[1];
    if (rect.tagName.toLowerCase() !== "rect" || rect.getAttribute("fill-opacity") !== null) return;
    const x = Number(rect.getAttribute("x"));
    const y = Number(rect.getAttribute("y"));
    const cx = x + Number(rect.getAttribute("width")) / 2;
    let best = 0;
    xs.forEach((lx, i) => {
      if (Math.abs(lx - cx) < Math.abs(xs[best] - cx)) best = i;
    });
    const id = model.participants[best].id;
    // Hit target only: a bar is not part of the participant's outline (marquee, highlight).
    map.targets.set(g, { type: "participant", id });
    if (!bars.has(id)) bars.set(id, new Map());
    // The copy drawn last (on top) is the one under the pointer.
    bars.get(id)!.set(`${x}|${y}`, { el: g, x, y });
  });
  for (const [id, list] of bars) {
    map.byKey.set(
      `activation:${id}`,
      [...list.values()].sort((a, b) => a.y - b.y || a.x - b.x).map((b) => b.el),
    );
  }
}

function mostCommon(m: Map<number, number>): number {
  let best = 0;
  let count = 0;
  for (const [k, v] of m) if (v > count) [best, count] = [k, v];
  return best;
}

/** Elements that carry a source line or whose text appears in the source. */
function mapGeneric(svg: SVGSVGElement, ctx: Ctx, map: HitMap, delta: number, notes: Note[]) {
  // Text of a note maps to the whole note; any other text to its source line.
  const toSel = (line: number): Selection => {
    const n = notes.find((x) => line >= x.line && line <= x.endLine);
    return n ? { type: "note", line: n.line } : { type: "line", line };
  };
  const isMapped = (el: Element) => {
    for (let cur: Element | null = el; cur && cur !== svg; cur = cur.parentElement) if (map.targets.has(cur)) return true;
    return false;
  };
  svg.querySelectorAll("[data-source-line]").forEach((el) => {
    if (isMapped(el)) return;
    const line = sourceLine(el, ctx, delta);
    if (line !== null) add(map, el, toSel(line));
  });

  const first = ctx.block.bare ? ctx.block.start : ctx.block.start + 1;
  const searchLine = (text: string): number | null => {
    for (let i = first; i <= ctx.block.end; i++) if (ctx.lines[i]?.includes(text)) return i;
    return null;
  };
  svg.querySelectorAll("text").forEach((el) => {
    if (isMapped(el)) return;
    const text = (el.textContent ?? "").replace(/ /g, " ").trim();
    if (!text) return;
    const line = searchLine(text);
    if (line !== null) add(map, el, toSel(line));
  });
}

export function buildHitMap(svg: SVGSVGElement, model: VisualModel | null, ctx: Ctx): HitMap {
  const map: HitMap = { targets: new Map(), byKey: new Map() };
  let delta = 0;
  if (model && model.type !== "sequence") delta = mapClass(svg, model, ctx, map);
  else if (model?.type === "sequence") mapSequence(svg, model, map);
  mapGeneric(svg, ctx, map, delta, model?.notes ?? []);
  return map;
}

/** Finds the mapped element for an event target (closest mapped ancestor). */
export function hitTest(map: HitMap, target: EventTarget | null, root: Element): { el: Element; sel: Selection } | null {
  for (let cur = target as Element | null; cur && cur !== root; cur = cur.parentElement) {
    const sel = map.targets.get(cur);
    if (sel) return { el: cur, sel };
  }
  return null;
}

/** Elements that can run code, embed other documents, or change attributes over time. */
const UNSAFE_SVG_ELEMENTS = "script, foreignObject, iframe, embed, object, set, animate, animateMotion, animateTransform, discard";

/**
 * Makes untrusted SVG markup (a diagram may come from any file) safe to insert into the app:
 * removes scripts and event handlers, and every link that could navigate the app window or
 * load an external resource. Only same-document references (`#id`) and inline `data:`
 * images are kept. Links written in the diagram (`[[https://...]]`) stay visible as text
 * but are not clickable.
 */
export function sanitizeSvg(markup: string): SVGSVGElement | null {
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== "svg") return null;
  svg.querySelectorAll(UNSAFE_SVG_ELEMENTS).forEach((n) => n.remove());
  const walker = doc.createTreeWalker(svg, NodeFilter.SHOW_ELEMENT);
  for (let n = walker.currentNode as Element | null; n; n = walker.nextNode() as Element | null) {
    for (const a of Array.from(n.attributes)) {
      if (/^on/i.test(a.name)) n.removeAttribute(a.name);
      else if (/href$/i.test(a.name) && !isSafeSvgReference(n.localName, a.value)) n.removeAttribute(a.name);
      else if (/^target$/i.test(a.name)) n.removeAttribute(a.name);
    }
  }
  return document.importNode(svg, true) as unknown as SVGSVGElement;
}

/** Whether an href value in diagram SVG is safe to keep (see `sanitizeSvg`). */
export function isSafeSvgReference(element: string, value: string): boolean {
  const v = value.trim();
  if (v.startsWith("#")) return true;
  return element === "image" && /^data:image\/(png|jpeg|gif|webp)[;,]/i.test(v);
}

/**
 * Combined fragments (loop/alt/...) are not grouped in the SVG: each is a tab
 * <path>, a frame <rect fill="none"> and bold <text>s, in source order. `else`
 * separators are a dashed <line> followed by a bold <text>.
 */
/**
 * Boxes (`box … end box`) are the plain rects (+ bold title) drawn before the
 * participants, in source order. Only the title is clickable: the rect spans the
 * whole height and would otherwise swallow clicks meant for messages.
 */
function mapBoxes(svg: SVGSVGElement, model: SequenceModel, map: HitMap) {
  const boxes = drawnBoxes(model);
  const root = svg.querySelector("g");
  if (!boxes.length || !root) return;
  const found: Array<{ rect: Element; title?: Element }> = [];
  for (const el of Array.from(root.children)) {
    const tag = el.tagName.toLowerCase();
    if (tag === "g") break;
    if (tag === "rect" && /stroke-width:\s*0\.5/.test(el.getAttribute("style") ?? "")) found.push({ rect: el });
    else if (tag === "text" && el.getAttribute("font-weight") === "bold" && found.length && !found[found.length - 1].title) found[found.length - 1].title = el;
  }
  if (found.length !== boxes.length) return;
  found.forEach((f, i) => {
    const sel: Selection = { type: "package", line: boxes[i].line };
    const key = selectionKey(sel);
    map.byKey.set(key, [...(map.byKey.get(key) ?? []), f.rect]);
    if (f.title) add(map, f.title, sel);
  });
}

function mapFragments(svg: SVGSVGElement, model: SequenceModel, map: HitMap) {
  const frames: Array<{ els: Element[]; y: number; h: number }> = [];
  svg.querySelectorAll("path").forEach((path) => {
    const rect = path.nextElementSibling;
    if (!rect || rect.tagName.toLowerCase() !== "rect" || rect.getAttribute("fill") !== "none") return;
    if (!/stroke-width:\s*1\.5/.test(rect.getAttribute("style") ?? "")) return;
    const els: Element[] = [path, rect];
    for (let t = rect.nextElementSibling; t && t.tagName.toLowerCase() === "text" && t.getAttribute("font-weight") === "bold"; t = t.nextElementSibling) {
      els.push(t);
    }
    frames.push({ els, y: Number(rect.getAttribute("y")), h: Number(rect.getAttribute("height")) });
  });
  if (frames.length !== model.fragments.length) return;
  frames.forEach((f, i) => f.els.forEach((el) => add(map, el, { type: "fragment", line: model.fragments[i].line })));

  svg.querySelectorAll("line").forEach((line) => {
    if (!/stroke-dasharray:\s*2,\s*2/.test(line.getAttribute("style") ?? "") || line.closest("g.message")) return;
    const y = Number(line.getAttribute("y1"));
    const owner = frames
      .map((f, i) => ({ f, i }))
      .filter(({ f }) => y > f.y && y < f.y + f.h)
      .sort((a, b) => a.f.h - b.f.h)[0];
    if (!owner) return;
    const sel: Selection = { type: "fragment", line: model.fragments[owner.i].line };
    add(map, line, sel);
    const label = line.nextElementSibling;
    if (label?.tagName.toLowerCase() === "text" && label.getAttribute("font-weight") === "bold") add(map, label, sel);
  });
}
