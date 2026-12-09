import {
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FolderOpen,
  HelpCircle,
  ImageDown,
  MousePointerClick,
  Palette as PaletteIcon,
  Plus,
  Redo2,
  Save,
  Settings,
  Undo2,
} from "lucide-react";
import { editorRedo, editorUndo, insertAtCursor, applyEdit } from "../lib/editorBridge";
import { copyImage, exportPng, exportSvg, openFile, openPath, saveFile } from "../lib/fileOps";
import { blockInsertLine } from "../lib/plantuml/blocks";
import { DIAGRAM_LABELS } from "../lib/plantuml/detect";
import { snippetLines, snippetsFor, type Snippet } from "../lib/plantuml/snippets";
import { paletteTypeFor } from "../lib/actions";
import { useT } from "../lib/i18n";
import type { DiagramInfo } from "../lib/useDiagram";
import { MODES, useApp, type Mode } from "../store";
import { IconButton, Menu } from "./ui";

const MODE_ICONS: Record<Mode, React.ReactNode> = {
  preview: <Eye size={15} />,
  split: <Columns2 size={15} />,
  code: <Code2 size={15} />,
  visual: <MousePointerClick size={15} />,
};

export function TopBar({ info }: { info: DiagramInfo }) {
  const t = useT();
  const mode = useApp((s) => s.mode);
  const setMode = useApp((s) => s.setMode);
  const setDialog = useApp((s) => s.setDialog);
  const recent = useApp((s) => s.recent);
  const stylePanelOpen = useApp((s) => s.stylePanelOpen);
  const toggleStylePanel = useApp((s) => s.toggleStylePanel);
  const setActiveBlock = useApp((s) => s.setActiveBlock);
  const hasSvg = useApp((s) => !!s.render.svg);
  const paletteChoice = useApp((s) => s.paletteType);

  const insert = (s: Snippet) => {
    if (mode === "code" || mode === "split") {
      insertAtCursor(s.text);
    } else {
      const line = blockInsertLine(info.block, info.lines);
      applyEdit({ edits: [{ kind: "insert", before: line, lines: snippetLines(s) }], select: { type: "line", line } });
    }
  };

  return (
    <header className="topbar">
      <div className="brand" title={t("top.brand")}>
        <TrellisMark />
        <span>Trellis</span>
      </div>

      <div className="toolbar-group">
        <IconButton title={t("top.new")} onClick={() => setDialog("new")}>
          <FilePlus2 size={17} />
        </IconButton>
        <IconButton title={t("top.open")} onClick={openFile}>
          <FolderOpen size={17} />
        </IconButton>
        {recent.length > 0 && (
          <Menu
            title={t("top.recent")}
            button={<span className="caret">▾</span>}
            items={recent.map((p) => ({
              label: p.split(/[\\/]/).pop() ?? p,
              hint: p,
              onSelect: () => openPath(p),
            }))}
          />
        )}
        <IconButton title={t("top.save")} onClick={() => saveFile()}>
          <Save size={17} />
        </IconButton>
        <Menu
          title={t("top.export")}
          button={<Download size={17} />}
          items={[
            { label: t("top.saveAs"), hint: "Ctrl+Shift+S", onSelect: () => saveFile(true) },
            { separator: true, label: "", onSelect: () => {} },
            { label: t("top.exportSvg"), icon: <ImageDown size={14} />, onSelect: exportSvg, disabled: !hasSvg },
            { label: t("top.exportPng"), icon: <ImageDown size={14} />, onSelect: exportPng, disabled: !hasSvg },
            { label: t("top.copyImage"), hint: "Ctrl+Shift+C", icon: <Copy size={14} />, onSelect: copyImage, disabled: !hasSvg },
          ]}
        />
      </div>

      <div className="toolbar-group">
        <IconButton title={t("top.undo")} onClick={editorUndo}>
          <Undo2 size={17} />
        </IconButton>
        <IconButton title={t("top.redo")} onClick={editorRedo}>
          <Redo2 size={17} />
        </IconButton>
        <Menu
          title={t("top.insertTitle")}
          button={
            <>
              <Plus size={17} />
              <span className="icon-btn-label">{t("top.insert")}</span>
            </>
          }
          items={snippetsFor(paletteTypeFor(info, paletteChoice)).map((s) => ({ label: s.label, hint: s.text.split("\n")[0].replace("$0", "…"), onSelect: () => insert(s) }))}
        />
      </div>

      <nav className="mode-switch" role="tablist" aria-label={t("top.modes")}>
        {MODES.map((m) => (
          <button
            key={m.mode}
            role="tab"
            aria-selected={mode === m.mode}
            className={`mode-btn ${mode === m.mode ? "active" : ""}`}
            title={`${t(m.label)} (${m.shortcut})`}
            onClick={() => setMode(m.mode)}
          >
            {MODE_ICONS[m.mode]}
            <span>{t(m.label)}</span>
          </button>
        ))}
      </nav>

      <div className="toolbar-group right">
        {info.blocks.length > 1 && (
          <select className="input page-select" value={info.blockIndex} onChange={(e) => setActiveBlock(Number(e.target.value))} title={t("top.page")}>
            {info.blocks.map((b, i) => (
              <option key={i} value={i}>
                {t("top.pageN", { n: i + 1 })}
                {b.name ? `: ${b.name}` : ""} ({b.kind})
              </option>
            ))}
          </select>
        )}
        <span className="type-badge" title={t("top.typeBadge")}>
          {DIAGRAM_LABELS[info.type]}
        </span>
        {mode !== "visual" && (
          <IconButton title={t("top.style")} active={stylePanelOpen} onClick={toggleStylePanel}>
            <PaletteIcon size={17} />
          </IconButton>
        )}
        <IconButton title={t("top.settings")} onClick={() => setDialog("settings")}>
          <Settings size={17} />
        </IconButton>
        <IconButton title={t("top.help")} onClick={() => setDialog("help")}>
          <HelpCircle size={17} />
        </IconButton>
      </div>
    </header>
  );
}

export function TrellisMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="7" fill="var(--brand-bg)" />
      <g stroke="var(--brand-lattice)" strokeWidth="1.8" strokeLinecap="round">
        <path d="M6 26L26 6M6 16L16 6M16 26L26 16M6 6L26 26M16 6L26 16M6 16L16 26" />
      </g>
      <path d="M9 28C10 22 15 21 15 17S20 10 25 6" fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="25" cy="6" r="2" fill="#f2b84b" />
    </svg>
  );
}
