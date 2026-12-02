import { addPackage, wrapInPackage } from "../lib/plantuml/packageEdits";
import { addBox, wrapInBox } from "../lib/plantuml/boxEdits";
import { Lock, MousePointer2, Search, StickyNote, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { addNoteFor, commit, commitAndFocus, modelFor, paletteTypeFor, UML_PALETTE_TYPES } from "../lib/actions";
import { blockInsertLine } from "../lib/plantuml/blocks";
import { addEntity, CLASS_KINDS, DEPLOY_KINDS, deployBaseName, OBJECT_KINDS, relationLabel, relationTypesFor } from "../lib/plantuml/classEdits";
import type { ClassModel } from "../lib/plantuml/classModel";
import { DIAGRAM_LABELS, type DiagramType } from "../lib/plantuml/detect";
import { addParticipant, FRAGMENT_DEFAULT_LABEL, fragmentSkeleton, insertStatement, MESSAGE_STYLES, wrapMessages, type FragmentKind } from "../lib/plantuml/sequenceEdits";
import { PARTICIPANT_KINDS, PARTICIPANT_LABELS, type SequenceModel } from "../lib/plantuml/sequenceModel";
import { snippetsFor } from "../lib/plantuml/snippets";
import type { DiagramInfo } from "../lib/useDiagram";
import { useApp, type PlaceItem, type Tool } from "../store";
import { MessageGlyph, RelationGlyph, ShapeGlyph } from "./glyphs";
import { t, useLang, useT, type MessageKey } from "../lib/i18n";

interface Item {
  key: string;
  label: string;
  section: string;
  glyph: React.ReactNode;
  /** Extra words for search. */
  keywords?: string;
  tool?: Tool;
  run?: () => void;
  /** Can be dragged onto the diagram and is added where it is dropped. */
  place?: PlaceItem;
}

const FRAGMENTS: Array<{ kind: FragmentKind; label: MessageKey }> = [
  { kind: "alt", label: "palette.fragment.alt" },
  { kind: "opt", label: "palette.fragment.opt" },
  { kind: "loop", label: "palette.fragment.loop" },
  { kind: "par", label: "palette.fragment.par" },
  { kind: "group", label: "palette.fragment.group" },
];

const text = (s: string) => <span className="arrow-text">{s}</span>;

/** Same tool, whether locked (sticky) or not. */
function sameTool(a: Tool, b: Tool) {
  const plain = (x: Tool) => JSON.stringify({ ...x, sticky: undefined });
  return plain(a) === plain(b);
}

/** Inserts lines before @enduml (or after the selected line) and selects them. */
function insertLines(info: DiagramInfo, lines: string[], afterLine?: number) {
  const before = afterLine !== undefined ? afterLine + 1 : blockInsertLine(info.block, info.lines);
  commit({ edits: [{ kind: "insert", before, lines }], select: { type: "line", line: before } });
}

function buildItems(info: DiagramInfo, type: DiagramType): Item[] {
  const sel = useApp.getState().selection;
  const items: Item[] = [];
  const note = (): Item => ({
    key: "note",
    label: t("palette.note"),
    section: t("palette.section.common"),
    glyph: <StickyNote size={17} />,
    keywords: t("palette.noteKeywords"),
    run: () => addNoteFor(info, type, useApp.getState().selection),
    place: { kind: "note", label: t("palette.note") },
  });

  if (type === "class" || type === "object" || type === "deployment") {
    const model = modelFor(info, type) as ClassModel;
    const kinds = type === "class" ? CLASS_KINDS.slice(0, 6) : type === "deployment" ? DEPLOY_KINDS.slice(0, 10) : OBJECT_KINDS;
    for (const k of kinds) {
      const base = type === "class" ? (k.kind === "interface" ? "Interface" : k.kind === "enum" ? "Enum" : "Class") : type === "deployment" ? deployBaseName(k.keyword) : "obj";
      items.push({
        key: `add-${k.kind}`,
        label: k.label,
        section: t("palette.section.elements"),
        glyph: <ShapeGlyph kind={k.kind} />,
        keywords: k.keyword,
        run: () => commitAndFocus(addEntity(model, k.keyword, base)),
        place: { kind: "entity", keyword: k.keyword, base, label: k.label },
      });
    }
    for (const r of relationTypesFor(model.type)) {
      items.push({ key: `rel-${r}`, label: relationLabel(model.type, r), section: t("palette.section.relations"), glyph: <RelationGlyph type={r} />, keywords: r, tool: { kind: "relation", relation: r } });
    }
    items.push(note());
    const isDeploy = type === "deployment";
    items.push({ key: "package", label: isDeploy ? t("palette.frame") : t("palette.package"), section: t("palette.section.common"), glyph: text("▭"), keywords: isDeploy ? t("palette.frameKeywords") : t("palette.packageKeywords"), run: () => {
        // Wraps the selected classes; otherwise a new package with one class (an empty one is not drawn).
        const app = useApp.getState();
        const sels = (app.multi.length ? app.multi : app.selection ? [app.selection] : []).filter((x) => x.type === "entity" || x.type === "package");
        commitAndFocus(sels.length ? wrapInPackage(model, info.lines, sels) : addPackage(model));
      }, place: { kind: "package", label: isDeploy ? t("palette.frame") : t("palette.package") } });
  } else if (type === "sequence") {
    const model = modelFor(info, type) as SequenceModel;
    const afterLine = sel?.type === "message" ? sel.line : undefined;
    for (const k of PARTICIPANT_KINDS) {
      items.push({
        key: `p-${k}`,
        label: PARTICIPANT_LABELS[k],
        section: t("palette.section.participants"),
        glyph: <ShapeGlyph kind={k} />,
        keywords: k,
        run: () => commitAndFocus(addParticipant(model, k, PARTICIPANT_LABELS[k])),
        place: { kind: "participant", participant: k, label: PARTICIPANT_LABELS[k] },
      });
    }
    items.push({
      key: "box",
      label: t("palette.group"),
      section: t("palette.section.participants"),
      glyph: text("▭"),
      keywords: t("palette.boxKeywords"),
      run: () => {
        // Wraps the selected participants; otherwise a new group with one participant.
        const app = useApp.getState();
        const ids = (app.multi.length ? app.multi : app.selection ? [app.selection] : []).filter((x) => x.type === "participant").map((x) => (x as { id: string }).id);
        commitAndFocus(ids.length ? wrapInBox(model, ids) : addBox(model));
      },
    });
    for (const m of MESSAGE_STYLES) {
      items.push({ key: `m-${m.style}`, label: m.label, section: t("palette.section.messages"), glyph: <MessageGlyph arrow={m.arrow} w={26} />, keywords: m.arrow, tool: { kind: "message", arrow: m.arrow } });
    }
    const [a, b] = [model.participants[0]?.id ?? "A", model.participants[1]?.id ?? model.participants[0]?.id ?? "B"];
    for (const f of FRAGMENTS) {
      items.push({
        key: `f-${f.kind}`,
        label: t(f.label),
        section: t("palette.section.fragments"),
        glyph: text(f.kind),
        keywords: f.kind,
        place: { kind: "fragment", fragment: f.kind, label: t(f.label) },
        run: () => {
          // Wrap the selected message(s), or insert a skeleton.
          const selected = useApp.getState().multi.filter((x) => x.type === "message").map((x) => (x as { line: number }).line);
          if (selected.length) commit(wrapMessages(model, info.lines, selected, f.kind, FRAGMENT_DEFAULT_LABEL[f.kind]));
          else insertLines(info, fragmentSkeleton(f.kind, a, b));
        },
      });
    }
    items.push(note());
    items.push({ key: "divider", label: t("palette.divider"), section: t("palette.section.common"), glyph: text("=="), keywords: "divider ==", run: () => commit(insertStatement(model, [`== ${t("src.divider")} ==`], afterLine)) });
    items.push({ key: "delay", label: t("palette.delay"), section: t("palette.section.common"), glyph: text("…"), keywords: "delay ...", run: () => commit(insertStatement(model, [`... ${t("src.delay")} ...`], afterLine)) });
    items.push({ key: "space", label: t("palette.space"), section: t("palette.section.common"), glyph: text("|||"), keywords: "space", run: () => commit(insertStatement(model, ["|||"], afterLine)) });
    items.push({ key: "ref", label: t("palette.ref"), section: t("palette.section.common"), glyph: text("ref"), keywords: t("palette.refKeywords"), run: () => commit(insertStatement(model, [`ref over ${a}, ${b} : ${t("src.refOther")}`], afterLine)) });
  } else {
    for (const s of snippetsFor(type)) {
      items.push({
        key: `s-${s.label}`,
        label: s.label,
        section: s.common ? t("palette.section.common") : t("palette.section.elements"),
        glyph: text("+"),
        keywords: s.text,
        run: () => insertLines(info, s.text.replace("$0", "").split("\n")),
      });
    }
    return items;
  }
  items.push({ key: "legend", label: t("palette.legend"), section: t("palette.section.common"), glyph: text("☰"), keywords: "legend", run: () => insertLines(info, ["legend right", `  ${t("src.legend")}`, "endlegend"]) });
  items.push({ key: "comment", label: t("palette.comment"), section: t("palette.section.common"), glyph: text("'"), keywords: "comment", run: () => insertLines(info, [`' ${t("src.comment")}`]) });
  return items;
}

const DRAG_THRESHOLD = 5;

/**
 * Dragging a palette part onto the diagram (pointer events: HTML5 drag and drop does
 * not work in Tauri on Windows). Returns the pointer-down handler, the ghost to draw,
 * and whether the click that may follow a drag should be ignored.
 */
function usePaletteDrag() {
  const setPlacing = useApp((s) => s.setPlacing);
  const [ghost, setGhost] = useState<null | { x: number; y: number; label: string }>(null);
  const suppressClick = useRef(false);
  const onPointerDown = (item: Item) => (e: React.PointerEvent) => {
    if (!item.place || e.button !== 0) return;
    const place = item.place;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < DRAG_THRESHOLD) return;
      if (!dragging) {
        dragging = true;
        suppressClick.current = true;
        setPlacing(place);
      }
      // Over the diagram, the diagram draws its own ghost (with where the part goes).
      const overDiagram = !!(document.elementFromPoint(ev.clientX, ev.clientY) as Element | null)?.closest(".preview-scroll");
      setGhost(overDiagram ? null : { x: ev.clientX, y: ev.clientY, label: place.label });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setGhost(null);
      // The diagram handles the drop on this same event; clear afterwards (dropped elsewhere = nothing added).
      setTimeout(() => {
        if (dragging) setPlacing(null);
        suppressClick.current = false;
      }, 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return { onPointerDown, ghost, suppressClick };
}

export function Palette({ info }: { info: DiagramInfo }) {
  const t = useT();
  const lang = useLang();
  const chosen = useApp((s) => s.paletteType);
  const setPaletteType = useApp((s) => s.setPaletteType);
  const tool = useApp((s) => s.tool);
  const setTool = useApp((s) => s.setTool);
  const selection = useApp((s) => s.selection);
  const [query, setQuery] = useState("");
  const type = paletteTypeFor(info, chosen);
  const drag = usePaletteDrag();

  // Rebuilt when the document or selection changes (actions read the latest model).
  const items = useMemo(() => buildItems(info, type), [info, type, selection, lang]);
  const q = query.trim().toLowerCase();
  const visible = q ? items.filter((it) => `${it.label} ${it.keywords ?? ""} ${it.section}`.toLowerCase().includes(q)) : items;
  const sections = [...new Set(visible.map((i) => i.section))];

  return (
    <aside className="palette">
      <div className="palette-head">
        {info.block.kind === "uml" ? (
          <select className="input palette-type" value={type} onChange={(e) => setPaletteType(e.target.value as DiagramType)} title={t("palette.typeTitle")}>
            {UML_PALETTE_TYPES.map((x) => (
              <option key={x} value={x}>
                {DIAGRAM_LABELS[x]}
              </option>
            ))}
          </select>
        ) : (
          <div className="palette-type static">{DIAGRAM_LABELS[type]}</div>
        )}
        <div className="palette-search">
          <Search size={13} />
          <input value={query} placeholder={t("palette.search")} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQuery("")} />
          {query && (
            <button className="mini-btn" onClick={() => setQuery("")} title={t("palette.clear")}>
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="palette-section">
        <div className="palette-grid">
          <button type="button" className={`palette-item ${tool.kind === "select" ? "active" : ""}`} onClick={() => setTool({ kind: "select" })} title={t("palette.selectTitle")}>
            <span className="palette-glyph">
              <MousePointer2 size={16} />
            </span>
            <span className="palette-label">{t("palette.select")}</span>
          </button>
        </div>
      </div>

      {sections.map((section) => (
        <div className="palette-section" key={section}>
          <div className="palette-title">{section}</div>
          <div className="palette-grid">
            {visible
              .filter((i) => i.section === section)
              .map((it) => {
                const active = !!it.tool && sameTool(tool, it.tool);
                return (
                  <button
                    key={it.key}
                    type="button"
                    className={`palette-item ${active ? "active" : ""}`}
                    title={it.tool ? t("palette.connectTitle", { label: it.label }) : t("palette.addTitle", { label: it.label })}
                    onPointerDown={drag.onPointerDown(it)}
                    onClick={(e) => {
                      if (drag.suppressClick.current) return;
                      if (it.tool) {
                        // Click: draw once. Double-click: keep the tool for several drawings.
                        if (e.detail >= 2) setTool({ ...it.tool, sticky: true } as Tool);
                        else setTool(active ? { kind: "select" } : it.tool);
                      } else it.run?.();
                    }}
                  >
                    <span className="palette-glyph">{it.glyph}</span>
                    {active && "sticky" in tool && tool.sticky && <Lock className="palette-lock" size={10} />}
                    <span className="palette-label">{it.label}</span>
                  </button>
                );
              })}
          </div>
        </div>
      ))}
      {visible.length === 0 && <div className="palette-empty">{t("palette.noMatch", { query })}</div>}
      {drag.ghost && (
        <div className="palette-ghost" style={{ left: drag.ghost.x + 12, top: drag.ghost.y + 10 }}>
          + {drag.ghost.label}
        </div>
      )}
      {selection?.type === "entity" || selection?.type === "participant" ? (
        <div className="palette-tip">{t("palette.noteTip", { id: selection.id })}</div>
      ) : (
        items.some((i) => i.place) && <div className="palette-tip">{t("palette.dragTip")}</div>
      )}
    </aside>
  );
}
